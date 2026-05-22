"""
Signal Simulator — injects realistic demo incidents into the DB.

Provides:
  - 6 pre-built, realistic Indian banking vendor risk scenarios
  - `inject_scenario(db, scenario_id)` — injects a specific scenario into DB
  - `preload_demo_incidents(db)` — called on startup to seed 3 incidents

All vendor lookups are proper async DB queries.
No sync engine, no in-memory state.
"""
from __future__ import annotations

import logging
import random
from typing import Optional

from sqlalchemy.ext.asyncio import AsyncSession

from services.workflow.incident_tracker import check_duplicate_incident
from services.workflow.workflow_manager import open_incident

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Scenario definitions
# ---------------------------------------------------------------------------

SCENARIOS: dict[str, dict] = {
    "acme_dark_web": {
        "scenario_id": "acme_dark_web",
        "label": "Acme Payments — Dark Web Credential Dump",
        "vendor_name_hint": ["Acme Payments", "ACME", "acme"],
        "signal_type": "CRITICAL_BREACH",
        "dimension": "cybersecurity",
        "severity": 9,
        "summary": (
            "14,000 employee credentials from Acme Payments Ltd. found on "
            "a dark web forum. Includes plaintext passwords, internal API keys, "
            "and AWS access credentials for production systems."
        ),
        "regulatory_flag": "CERT-In",
        "risk_band": "critical",
        "composite_score": 21,
        "tier": "material",
        "rule_triggers": ["ACTIVATE_CERT_IN_CLOCK", "NOTIFY_CISO", "ESCALATE_CRITICAL"],
    },
    "swift_cvss": {
        "scenario_id": "swift_cvss",
        "label": "SwiftPay Gateway — CVE CVSS 9.8 Unpatched",
        "vendor_name_hint": ["SwiftPay", "Swift Pay", "swiftpay"],
        "signal_type": "VULNERABILITY_CRITICAL",
        "dimension": "cybersecurity",
        "severity": 9,
        "summary": (
            "SwiftPay Gateway is running Apache Log4Shell (CVE-2021-44228, CVSS 9.8). "
            "Patch SLA breach: 47 days overdue. NVD confirms active exploitation in the wild."
        ),
        "regulatory_flag": "RBI-IT",
        "risk_band": "critical",
        "composite_score": 18,
        "tier": "critical",
        "rule_triggers": ["CRITICAL_CVE_UNPATCHED", "NOTIFY_CISO"],
    },
    "fincloud_rbi": {
        "scenario_id": "fincloud_rbi",
        "label": "FinCloud Solutions — RBI Non-Compliance Notice",
        "vendor_name_hint": ["FinCloud", "Fin Cloud", "fincloud"],
        "signal_type": "REGULATORY_NON_COMPLIANCE",
        "dimension": "regulatory",
        "severity": 8,
        "summary": (
            "FinCloud Solutions received an RBI show-cause notice for failure "
            "to maintain DPDP Act data localization requirements. Customer data "
            "processing logs found on Singapore-based servers. Fine of ₹2 Cr possible."
        ),
        "regulatory_flag": "RBI-DPDP",
        "risk_band": "critical",
        "composite_score": 24,
        "tier": "material",
        "rule_triggers": ["REGULATORY_BREACH", "NOTIFY_COMPLIANCE", "ACTIVATE_CERT_IN_CLOCK"],
    },
    "paytrust_liquidity": {
        "scenario_id": "paytrust_liquidity",
        "label": "PayTrust Financial — Liquidity Warning",
        "vendor_name_hint": ["PayTrust", "Pay Trust", "paytrust"],
        "signal_type": "FINANCIAL_DISTRESS",
        "dimension": "financialHealth",
        "severity": 7,
        "summary": (
            "PayTrust Financial Q3 results show: cash reserves fell 68% QoQ, "
            "current ratio 0.71 (below RBI minimum 1.0), three senior finance "
            "executives resigned in the past 30 days. Moody's negative outlook."
        ),
        "regulatory_flag": None,
        "risk_band": "high",
        "composite_score": 32,
        "tier": "material",
        "rule_triggers": ["FINANCIAL_DISTRESS_HIGH"],
    },
    "securenet_operational": {
        "scenario_id": "securenet_operational",
        "label": "SecureNet — 4-Hour Payment Processing Outage",
        "vendor_name_hint": ["SecureNet", "Secure Net", "securenet"],
        "signal_type": "OPERATIONAL_FAILURE",
        "dimension": "operational",
        "severity": 7,
        "summary": (
            "SecureNet's payment processing API experienced a 4-hour outage "
            "impacting 12 bank integrations. SLA of 99.9% uptime breached. "
            "Root cause: unplanned DB schema migration in production. "
            "Third outage in 90 days — contract penalty clause activated."
        ),
        "regulatory_flag": None,
        "risk_band": "high",
        "composite_score": 38,
        "tier": "significant",
        "rule_triggers": ["REPEATED_SLA_BREACH"],
    },
    "databridge_esg": {
        "scenario_id": "databridge_esg",
        "label": "DataBridge Corp — ESG Governance Failure",
        "vendor_name_hint": ["DataBridge", "Data Bridge", "databridge"],
        "signal_type": "ESG_GOVERNANCE",
        "dimension": "esg",
        "severity": 5,
        "summary": (
            "DataBridge Corp named in MCA investigation for undisclosed related-party "
            "transactions. Board independence score 2/10. "
            "Three independent directors resigned citing governance concerns. "
            "ESG score downgraded by CRISIL."
        ),
        "regulatory_flag": "MCA",
        "risk_band": "watch",
        "composite_score": 46,
        "tier": "significant",
        "rule_triggers": ["ESG_GOVERNANCE_FLAG"],
    },
}

# Which scenarios to auto-preload on startup
PRELOAD_SCENARIOS = ["acme_dark_web", "swift_cvss", "fincloud_rbi"]


async def _resolve_vendor_id(db: AsyncSession, name_hints: list[str]) -> Optional[str]:
    """
    Look up a vendor by name hints (case-insensitive prefix match).
    Returns vendor_id string if found, else None.
    """
    from sqlalchemy import func, select
    from app.models.vendor import Vendor

    for hint in name_hints:
        result = await db.execute(
            select(Vendor.id).where(
                func.lower(Vendor.name).contains(hint.lower())
            ).limit(1)
        )
        row = result.scalar_one_or_none()
        if row:
            return str(row)
    return None


async def _get_any_vendor(db: AsyncSession) -> Optional[tuple[str, str]]:
    """Fallback: return (id, name) of the first vendor found in DB."""
    from sqlalchemy import select
    from app.models.vendor import Vendor

    result = await db.execute(select(Vendor.id, Vendor.name).limit(1))
    row = result.first()
    return (str(row.id), row.name) if row else None


async def inject_scenario(
    db: AsyncSession,
    scenario_id: str,
    force: bool = False,
) -> dict:
    """
    Inject a specific scenario as a DB-persisted incident.

    Args:
        db: async session — caller must commit
        scenario_id: key in SCENARIOS dict
        force: if True, inject even if duplicate already exists

    Returns incident dict.
    Raises KeyError if scenario_id not found.
    Raises RuntimeError if no vendors exist in DB.
    """
    scenario = SCENARIOS.get(scenario_id)
    if not scenario:
        raise KeyError(f"Unknown scenario: {scenario_id}. Valid: {list(SCENARIOS)}")

    # Resolve vendor ID
    vendor_id = await _resolve_vendor_id(db, scenario["vendor_name_hint"])

    if vendor_id is None:
        # Fallback to any vendor
        fallback = await _get_any_vendor(db)
        if fallback is None:
            raise RuntimeError(
                "No vendors in database. Seed vendors first before injecting scenarios."
            )
        vendor_id, vendor_name = fallback
        logger.warning(
            "Vendor '%s' not found in DB — using fallback '%s' for scenario %s",
            scenario["vendor_name_hint"][0], vendor_name, scenario_id,
        )
    else:
        # Use the matched vendor name from DB
        from sqlalchemy import select
        from app.models.vendor import Vendor
        row = await db.execute(select(Vendor.name).where(Vendor.id == vendor_id).limit(1))
        vendor_name = row.scalar_one_or_none() or scenario["vendor_name_hint"][0]

    # Idempotency check
    if not force:
        is_dup = await check_duplicate_incident(
            db=db,
            vendor_id=vendor_id,
            signal_type=scenario["signal_type"],
        )
        if is_dup:
            logger.info(
                "Scenario %s already has an active incident for vendor %s — skipping",
                scenario_id, vendor_name,
            )
            return {"skipped": True, "reason": "duplicate_active_incident", "scenario_id": scenario_id}

    # Inject real signal record too
    await _inject_signal_record(db, vendor_id, scenario)

    # Open full incident through workflow manager (LLM → heuristic → DB)
    incident = await open_incident(
        db=db,
        vendor_id=vendor_id,
        vendor_name=vendor_name,
        tier=scenario["tier"],
        composite_score=scenario["composite_score"],
        risk_band=scenario["risk_band"],
        signal_type=scenario["signal_type"],
        dimension=scenario["dimension"],
        severity=scenario["severity"],
        summary=scenario["summary"],
        regulatory_flag=scenario.get("regulatory_flag"),
        rule_triggers=scenario.get("rule_triggers", []),
    )

    logger.info(
        "Scenario '%s' injected: incident=%s vendor=%s",
        scenario_id, incident.get("audit_trail_id"), vendor_name,
    )
    return incident


async def _inject_signal_record(db: AsyncSession, vendor_id: str, scenario: dict) -> None:
    """Write a matching Signal row to the signals table for the scenario."""
    from datetime import datetime, timezone
    import uuid
    from app.models.signal import Signal

    signal = Signal(
        id=str(uuid.uuid4()),
        vendor_id=vendor_id,
        source="simulator",
        source_url=None,
        raw_text=scenario["summary"],
        parsed_dimension=scenario["dimension"],
        parsed_severity=scenario["severity"],
        parsed_summary=scenario["summary"],
        signal_type=scenario["signal_type"],
        regulatory_flag=scenario.get("regulatory_flag"),
        confidence=1.0,
        is_processed=True,
        llm_model_used=None,
        created_at=datetime.now(timezone.utc),
    )
    db.add(signal)


async def preload_demo_incidents(db: AsyncSession) -> dict:
    """
    Called on application startup — seeds 3 demo incidents if not already present.
    Safe to call multiple times (idempotent via duplicate check).
    Returns summary of what was injected.
    """
    results = {"injected": [], "skipped": [], "errors": []}

    for scenario_id in PRELOAD_SCENARIOS:
        try:
            result = await inject_scenario(db, scenario_id, force=False)
            if result.get("skipped"):
                results["skipped"].append(scenario_id)
            else:
                results["injected"].append(scenario_id)
        except RuntimeError as e:
            # No vendors in DB yet — skip silently
            logger.info("Preload skipped (%s): %s", scenario_id, e)
            results["skipped"].append(scenario_id)
        except Exception as e:
            logger.error("Preload failed for scenario %s: %s", scenario_id, e)
            results["errors"].append({"scenario_id": scenario_id, "error": str(e)})

    await db.commit()
    logger.info(
        "Demo preload complete: injected=%d skipped=%d errors=%d",
        len(results["injected"]), len(results["skipped"]), len(results["errors"]),
    )
    return results


def list_scenarios() -> list[dict]:
    """Return scenario metadata for the UI simulator panel."""
    return [
        {
            "scenario_id": s["scenario_id"],
            "label": s["label"],
            "signal_type": s["signal_type"],
            "dimension": s["dimension"],
            "severity": s["severity"],
            "risk_band": s["risk_band"],
            "regulatory_flag": s.get("regulatory_flag"),
        }
        for s in SCENARIOS.values()
    ]
