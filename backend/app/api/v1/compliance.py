from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.dependencies import get_current_user
from app.engine.rules.engine import RuleEngine
from app.models.compliance import ComplianceStatus
from app.models.signal import Signal
from app.models.user import User
from app.models.vendor import Vendor
from app.schemas.compliance import ComplianceResponse

router = APIRouter()

# Map rule actions → which regulation they represent
_ACTION_TO_REGULATION: dict[str, str] = {
    "ACTIVATE_CERT_IN_CLOCK":           "CERT-In Directions 2022",
    "CERT_IN_MANDATORY_REPORTING":      "CERT-In Directions 2022",
    "RBI_BOARD_ESCALATION":             "RBI IT Outsourcing Directions 2023",
    "RBI_OUTSOURCING_REVIEW":           "RBI IT Outsourcing Directions 2023",
    "RBI_CYBERSECURITY_ALERT":          "RBI Cybersecurity Framework 2023",
    "DPDP_BREACH_NOTIFICATION":         "DPDP Act 2023",
    "DPDP_PII_EXPOSURE_REVIEW":         "DPDP Act 2023",
    "SEBI_MCA_INVESTIGATION":           "SEBI/MCA21",
}

# Per-regulation scoring weights
_REGULATION_WEIGHTS: dict[str, dict] = {
    "RBI IT Outsourcing Directions 2023": {
        "category": "IT Outsourcing",
        "base_score": 85,
        "penalty_per_trigger": 15,
    },
    "CERT-In Directions 2022": {
        "category": "Incident Reporting",
        "base_score": 90,
        "penalty_per_trigger": 20,
    },
    "DPDP Act 2023": {
        "category": "Data Privacy",
        "base_score": 80,
        "penalty_per_trigger": 18,
    },
    "RBI Cybersecurity Framework 2023": {
        "category": "Cybersecurity",
        "base_score": 88,
        "penalty_per_trigger": 12,
    },
    "SEBI/MCA21": {
        "category": "Financial Compliance",
        "base_score": 92,
        "penalty_per_trigger": 10,
    },
}


@router.get("", response_model=list[ComplianceResponse])
async def list_compliance(
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    result = await db.execute(select(ComplianceStatus))
    return [
        ComplianceResponse(
            regulation=c.regulation,
            category=c.category,
            score=c.score,
            status=c.status,
            lastChecked=str(c.last_checked) if c.last_checked else None,
            gaps=c.gaps or [],
        )
        for c in result.scalars().all()
    ]


@router.post("/refresh", response_model=list[ComplianceResponse])
async def refresh_compliance(
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    """
    Run the Policy-as-Code rule engine across all active vendors.
    Recalculate per-regulation compliance scores and persist to DB.
    Returns the refreshed compliance list.
    """
    # 1. Load all vendors + recent signals
    vendors_result = await db.execute(select(Vendor))
    vendors = vendors_result.scalars().all()

    signals_result = await db.execute(
        select(Signal).order_by(Signal.created_at.desc()).limit(500)
    )
    all_signals = signals_result.scalars().all()

    rule_engine = RuleEngine()

    # 2. Count rule triggers per regulation across all vendors
    trigger_counts: dict[str, int] = {reg: 0 for reg in _REGULATION_WEIGHTS}
    gap_messages: dict[str, list[str]] = {reg: [] for reg in _REGULATION_WEIGHTS}

    for vendor in vendors:
        vendor_data = {
            "id": str(vendor.id),
            "tier": vendor.tier,
            "composite_score": vendor.composite_score or 50,
            "cert_in_clock_active": vendor.cert_in_clock_active,
            "cybersecurity": vendor.score_cybersecurity,
            "regulatory": vendor.score_regulatory,
            "operational": vendor.score_operational,
            "newsLegal": vendor.score_news_legal,
            "financialHealth": vendor.score_financial_health,
            "dataPrivacy": vendor.score_data_privacy,
            "concentration": vendor.score_concentration,
            "esg": vendor.score_esg,
            "fourthParty": vendor.score_fourth_party,
        }
        vendor_signals = [
            {
                "parsed_dimension": s.parsed_dimension,
                "parsed_severity": s.parsed_severity or 5,
                "signal_type": s.signal_type or "UNKNOWN",
                "summary": s.parsed_summary,
            }
            for s in all_signals
            if str(s.vendor_id) == str(vendor.id)
        ]

        triggered = rule_engine.run_all(vendor_data, vendor_signals)
        for r in triggered:
            regulation = _ACTION_TO_REGULATION.get(r.action)
            if regulation and regulation in trigger_counts:
                trigger_counts[regulation] += 1
                gap_msg = f"{vendor.name}: {r.rationale}"
                if gap_msg not in gap_messages[regulation]:
                    gap_messages[regulation].append(gap_msg)

    # 3. Compute scores from real vendor dimension averages + rule trigger penalties
    now = datetime.now(timezone.utc)
    refreshed: list[ComplianceResponse] = []

    # Derive per-regulation baselines from actual vendor dimension scores
    def _avg(values: list) -> int:
        clean = [v for v in values if v is not None]
        return int(sum(clean) / len(clean)) if clean else 50

    reg_baselines: dict[str, int] = {
        "RBI IT Outsourcing Directions 2023":
            _avg([v.score_regulatory for v in vendors]),
        "CERT-In Directions 2022":
            _avg([v.score_cybersecurity for v in vendors]),
        "DPDP Act 2023":
            _avg([v.score_data_privacy for v in vendors]),
        "RBI Cybersecurity Framework 2023":
            _avg([v.score_cybersecurity for v in vendors]),
        "SEBI/MCA21":
            _avg([v.score_financial_health for v in vendors]),
    }

    for regulation, cfg in _REGULATION_WEIGHTS.items():
        triggers = trigger_counts[regulation]
        # Start from real vendor dimension average, apply rule-trigger penalties
        baseline  = reg_baselines.get(regulation, cfg["base_score"])
        new_score = max(0, baseline - triggers * cfg["penalty_per_trigger"])

        if new_score >= 80:
            new_status = "compliant"
        elif new_score >= 60:
            new_status = "at_risk"
        else:
            new_status = "non_compliant"

        gaps = gap_messages[regulation][:5]  # cap at 5 gap messages

        # Upsert: find existing row or create new one
        existing = await db.execute(
            select(ComplianceStatus).where(ComplianceStatus.regulation == regulation)
        )
        row = existing.scalar_one_or_none()

        if row:
            row.score = new_score
            row.status = new_status
            row.gaps = gaps
            row.last_checked = now.date()
            row.updated_at = now
        else:
            row = ComplianceStatus(
                regulation=regulation,
                category=cfg["category"],
                score=new_score,
                status=new_status,
                gaps=gaps,
                last_checked=now.date(),
                updated_at=now,
            )
            db.add(row)

        refreshed.append(ComplianceResponse(
            regulation=regulation,
            category=cfg["category"],
            score=new_score,
            status=new_status,
            lastChecked=now.date().isoformat(),
            gaps=gaps,
        ))

    await db.commit()
    return refreshed
