"""
Reports API.

GET  /reports            — list all reports
GET  /reports/{id}       — get single report
POST /reports/generate/{type} — generate a new report using LLM
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.dependencies import get_current_user
from app.models.alert import Alert
from app.models.report import Report
from app.models.signal import Signal
from app.models.user import User
from app.models.vendor import Vendor
from app.models.workflow import WorkflowItem
from app.schemas.report import ReportResponse

router = APIRouter()

REPORT_TYPES = Literal[
    "portfolio_summary",
    "vendor_risk",
    "letter_of_concern",
    "remediation_ticket",
    "rbi_summary",
    "board_paper",
]


class GenerateReportRequest(BaseModel):
    vendor_id: str | None = None   # required for vendor_risk / letter_of_concern / remediation
    period: str = "Q1 2025"        # e.g. "Q1 2025" or "May 2025"


# ---------------------------------------------------------------------------
# GET /reports
# ---------------------------------------------------------------------------
@router.get("", response_model=list[ReportResponse])
async def list_reports(
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    result = await db.execute(select(Report).order_by(Report.created_at.desc()))
    return [
        ReportResponse(
            id=r.id,
            title=r.title,
            reportType=r.report_type,
            regulation=r.regulation,
            status=r.status,
            generatedAt=r.generated_at.isoformat() if r.generated_at else None,
        )
        for r in result.scalars().all()
    ]


# ---------------------------------------------------------------------------
# GET /reports/{id}
# ---------------------------------------------------------------------------
@router.get("/{report_id}")
async def get_report(
    report_id: str,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    result = await db.execute(select(Report).where(Report.id == report_id))
    report = result.scalar_one_or_none()
    if report is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found")
    return {
        "id": report.id,
        "title": report.title,
        "reportType": report.report_type,
        "regulation": report.regulation,
        "status": report.status,
        "content": report.content,
        "generatedAt": report.generated_at.isoformat() if report.generated_at else None,
    }


# ---------------------------------------------------------------------------
# POST /reports/generate/{type}
# ---------------------------------------------------------------------------
@router.post("/generate/{report_type}")
async def generate_report(
    report_type: str,
    body: GenerateReportRequest,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    """
    Generate a report using LLM (falls back to structured template when no API key).

    Supported report_type values:
      portfolio_summary   — portfolio-level board narrative
      vendor_risk         — per-vendor risk narrative
      letter_of_concern   — formal vendor letter
      remediation_ticket  — internal ticket draft
      rbi_summary         — RBI outsourcing report section
      board_paper         — full board paper narrative
    """
    valid_types = {
        "portfolio_summary", "vendor_risk",
        "letter_of_concern", "remediation_ticket", "rbi_summary", "board_paper",
    }
    if report_type not in valid_types:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unknown report_type '{report_type}'. Valid: {sorted(valid_types)}",
        )

    now = datetime.now(timezone.utc)

    # -----------------------------------------------------------------------
    # 1. Build context from DB data
    # -----------------------------------------------------------------------
    vendors_result = await db.execute(select(Vendor))
    all_vendors = vendors_result.scalars().all()

    vendor: Vendor | None = None
    if body.vendor_id:
        vendor = await db.get(Vendor, body.vendor_id)
        if vendor is None:
            raise HTTPException(status_code=404, detail="Vendor not found")

    # -----------------------------------------------------------------------
    # 2. Try LLM generation, fall back to template
    # -----------------------------------------------------------------------
    content: str
    try:
        content = await _generate_with_llm(
            report_type=report_type,
            vendor=vendor,
            all_vendors=all_vendors,
            db=db,
            period=body.period,
        )
        generated_by = "llm"
    except Exception:
        content = _generate_fallback(
            report_type=report_type,
            vendor=vendor,
            all_vendors=all_vendors,
            period=body.period,
            now=now,
        )
        generated_by = "template"

    # -----------------------------------------------------------------------
    # 3. Persist report to DB
    # -----------------------------------------------------------------------
    title_map = {
        "portfolio_summary": f"Portfolio Risk Summary — {body.period}",
        "vendor_risk": f"Vendor Risk Report — {vendor.name if vendor else 'All'} — {body.period}",
        "letter_of_concern": f"Letter of Concern — {vendor.name if vendor else 'Vendor'} — {now.strftime('%d %b %Y')}",
        "remediation_ticket": f"Remediation Ticket — {vendor.name if vendor else 'Vendor'} — {now.strftime('%d %b %Y')}",
        "rbi_summary": f"RBI Outsourcing Report — {body.period}",
        "board_paper": f"Board Risk Paper — {body.period}",
    }
    regulation_map = {
        "portfolio_summary": "Internal",
        "vendor_risk": "Internal",
        "letter_of_concern": "RBI IT Outsourcing Directions 2023",
        "remediation_ticket": "Internal",
        "rbi_summary": "RBI IT Outsourcing Directions 2023",
        "board_paper": "RBI/CERT-In/DPDP",
    }

    report = Report(
        title=title_map[report_type],
        report_type=report_type,
        regulation=regulation_map[report_type],
        status="generated",
        content=content,
        generated_at=now,
        created_at=now,
    )
    db.add(report)
    await db.commit()
    await db.refresh(report)

    return {
        "id": report.id,
        "title": report.title,
        "reportType": report.report_type,
        "regulation": report.regulation,
        "status": report.status,
        "content": content,
        "generatedBy": generated_by,
        "generatedAt": now.isoformat(),
    }


# ---------------------------------------------------------------------------
# LLM generation
# ---------------------------------------------------------------------------
async def _generate_with_llm(
    report_type: str,
    vendor: Vendor | None,
    all_vendors: list[Vendor],
    db: AsyncSession,
    period: str,
) -> str:
    from app.engine.llm.provider import get_provider_from_settings
    from app.engine.llm.playbook_generator import generate_playbook
    from app.engine.llm.report_narrator import (
        build_portfolio_context,
        build_vendor_context,
        narrate_report,
    )

    provider = get_provider_from_settings()

    playbook_types = {"letter_of_concern", "remediation_ticket", "rbi_summary", "board_paper"}

    if report_type in playbook_types:
        if vendor is None:
            raise ValueError("vendor_id required for this report type")

        vendor_signals_result = await db.execute(
            select(Signal)
            .where(Signal.vendor_id == vendor.id)
            .order_by(Signal.created_at.desc())
            .limit(20)
        )
        signals = vendor_signals_result.scalars().all()

        vendor_data = {
            "vendor_name": vendor.name,
            "tier": vendor.tier,
            "composite_score": vendor.composite_score or 50,
            "previous_score": vendor.previous_score or 50,
            "risk_band": vendor.risk_band or "watch",
            "dimension": signals[0].parsed_dimension if signals else "cybersecurity",
            "incident_summary": signals[0].parsed_summary if signals else "Risk event detected",
        }
        return await generate_playbook(report_type, vendor_data, provider)

    elif report_type == "vendor_risk":
        if vendor is None:
            raise ValueError("vendor_id required for vendor_risk report")

        vendor_signals_result = await db.execute(
            select(Signal)
            .where(Signal.vendor_id == vendor.id)
            .order_by(Signal.created_at.desc())
            .limit(30)
        )
        signals = vendor_signals_result.scalars().all()

        alerts_result = await db.execute(
            select(Alert).where(Alert.vendor_id == vendor.id)
        )
        alerts = [{"status": a.status} for a in alerts_result.scalars().all()]

        workflows_result = await db.execute(
            select(WorkflowItem).where(WorkflowItem.vendor_id == vendor.id)
        )
        workflows = [{"status": w.status} for w in workflows_result.scalars().all()]

        vendor_dict = {
            "name": vendor.name,
            "tier": vendor.tier,
            "composite_score": vendor.composite_score or 50,
            "previous_score": vendor.previous_score or 50,
            "risk_band": vendor.risk_band or "watch",
        }
        signal_dicts = [{"signal_type": s.signal_type, "summary": s.parsed_summary} for s in signals]
        ctx = build_vendor_context(vendor_dict, signal_dicts, workflows, alerts)
        return await narrate_report("vendor_narrative", ctx, provider)

    else:  # portfolio_summary
        vendors_list = [
            {
                "name": v.name,
                "composite_score": v.composite_score or 50,
                "risk_band": v.risk_band or "stable",
                "tier": v.tier,
                "cert_in_clock_active": v.cert_in_clock_active,
            }
            for v in all_vendors
        ]
        alerts_result = await db.execute(select(Alert))
        alerts_list = [{"status": a.status} for a in alerts_result.scalars().all()]

        ctx = build_portfolio_context(vendors_list, alerts_list, period)
        return await narrate_report("portfolio_narrative", ctx, provider)


# ---------------------------------------------------------------------------
# Fallback template (no LLM key needed)
# ---------------------------------------------------------------------------
def _generate_fallback(
    report_type: str,
    vendor: Vendor | None,
    all_vendors: list[Vendor],
    period: str,
    now: datetime,
) -> str:
    date_str = now.strftime("%d %B %Y")
    vendor_name = vendor.name if vendor else "All Vendors"
    total = len(all_vendors)
    critical = sum(1 for v in all_vendors if v.risk_band == "critical")
    high = sum(1 for v in all_vendors if v.risk_band == "high")
    watch = sum(1 for v in all_vendors if v.risk_band == "watch")
    stable = sum(1 for v in all_vendors if v.risk_band == "stable")

    if report_type == "portfolio_summary":
        return f"""THIRD EYE — PORTFOLIO RISK SUMMARY
Period: {period}  |  Generated: {date_str}

EXECUTIVE SUMMARY
Portfolio under monitoring: {total} vendors
Risk distribution:
  ⚫ Critical : {critical}
  🔴 High     : {high}
  🟡 Watch    : {watch}
  🟢 Stable   : {stable}

Regulatory exposure: RBI IT Outsourcing Directions 2023 applicable to all material outsourcing arrangements.
CERT-In 6-hour reporting obligation activated for any Critical-band vendor.

ACTION REQUIRED: Review Critical and High vendors immediately. Escalate to CISO and CRO.
"""

    elif report_type == "vendor_risk" and vendor:
        return f"""THIRD EYE — VENDOR RISK REPORT
Vendor : {vendor.name}
Tier   : {vendor.tier}
Period : {period}  |  Generated: {date_str}

COMPOSITE RISK SCORE: {vendor.composite_score or 'N/A'} / 100
Previous Score      : {vendor.previous_score or 'N/A'} / 100
Risk Band           : {(vendor.risk_band or 'unknown').upper()}

DIMENSION SCORES
  Cybersecurity    : {vendor.score_cybersecurity or 'N/A'}
  Regulatory       : {vendor.score_regulatory or 'N/A'}
  Operational      : {vendor.score_operational or 'N/A'}
  Financial Health : {vendor.score_financial_health or 'N/A'}
  Data Privacy     : {vendor.score_data_privacy or 'N/A'}

RECOMMENDED ACTION: Initiate vendor review. Assign to Risk team within 48 hours.
"""

    elif report_type in ("letter_of_concern", "remediation_ticket") and vendor:
        return f"""THIRD EYE — {'LETTER OF CONCERN' if report_type == 'letter_of_concern' else 'REMEDIATION TICKET'}
Date     : {date_str}
Vendor   : {vendor_name}
Risk Band: {(vendor.risk_band or 'watch').upper()}

Dear {vendor_name} Risk Team,

This letter formally communicates our risk assessment findings for your organisation as a
third-party service provider under RBI IT Outsourcing Directions 2023 (Section 4.2).

Current composite risk score: {vendor.composite_score if vendor else 'N/A'}/100

We require a formal remediation plan within 30 days addressing the identified gaps.

Sincerely,
Third Eye Risk Intelligence Platform
"""

    elif report_type in ("rbi_summary", "board_paper"):
        return f"""THIRD EYE — {'RBI OUTSOURCING REPORT' if report_type == 'rbi_summary' else 'BOARD RISK PAPER'}
Period: {period}  |  Generated: {date_str}

REGULATORY COMPLIANCE SUMMARY
Total vendors monitored  : {total}
Material outsourcing     : {sum(1 for v in all_vendors if v.tier in ('critical', 'material'))}
Critical-risk vendors    : {critical}

This report is prepared in compliance with RBI IT Outsourcing Directions 2023 and
CERT-In Directions 2022. All risk scores are computed by the Third Eye AI engine
using a Policy-as-Code rule framework with full regulatory citations.

[Note: LLM narrative generation requires API key configuration in .env]
"""

    return f"Report generated on {date_str} for {vendor_name} — Period: {period}"
