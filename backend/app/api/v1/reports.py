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
        # Fetch signals for richer fallback content
        signals_result = await db.execute(
            select(Signal).order_by(Signal.created_at.desc()).limit(200)
        )
        all_signals = signals_result.scalars().all()
        content = _generate_fallback(
            report_type=report_type,
            vendor=vendor,
            all_vendors=all_vendors,
            all_signals=all_signals,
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
        "remediation_ticket": (
            f"Remediation Ticket — {vendor.name if vendor else 'Vendor'} — {now.strftime('%d %b %Y')}"
        ),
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
    from app.engine.llm.playbook_generator import generate_playbook
    from app.engine.llm.provider import get_provider_from_settings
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
    all_signals: list | None = None,
) -> str:
    """Fully data-driven report templates — pure ASCII, renders in any text editor."""
    date_str = now.strftime("%d %B %Y")
    vendor_name = vendor.name if vendor else "All Vendors"
    total = len(all_vendors)
    all_signals = all_signals or []

    def _band_order(v: Vendor) -> int:
        return {"critical": 0, "high": 1, "watch": 2, "stable": 3}.get(v.risk_band or "stable", 3)

    sorted_vendors  = sorted(all_vendors, key=_band_order)
    critical_vendors = [v for v in sorted_vendors if v.risk_band == "critical"]
    high_vendors     = [v for v in sorted_vendors if v.risk_band == "high"]
    watch_vendors    = [v for v in sorted_vendors if v.risk_band == "watch"]
    stable_vendors   = [v for v in sorted_vendors if v.risk_band == "stable"]
    material_vendors = [v for v in sorted_vendors if v.tier in ("critical", "material", "tier_1", "Tier 1")]

    sep1 = "=" * 70
    sep2 = "-" * 70

    # -- PORTFOLIO SUMMARY ----------------------------------------------------
    if report_type == "portfolio_summary":
        lines = [
            "THIRD EYE - PORTFOLIO RISK SUMMARY",
            f"Period    : {period}",
            f"Generated : {date_str}",
            f"Reference : TE-PS-{now.strftime('%Y%m%d-%H%M')}",
            sep1,
            "",
            "EXECUTIVE SUMMARY",
            sep2,
            f"  Vendors under monitoring : {total}",
            f"  Critical risk            : {len(critical_vendors)}",
            f"  High risk                : {len(high_vendors)}",
            f"  Watch                    : {len(watch_vendors)}",
            f"  Stable                   : {len(stable_vendors)}",
            f"  Material outsourcing     : {len(material_vendors)}",
            "",
        ]
        if critical_vendors or high_vendors:
            lines += [sep2, "IMMEDIATE ACTION REQUIRED", sep2]
            for v in critical_vendors + high_vendors:
                delta = (v.composite_score or 50) - (v.previous_score or 50)
                trend = f"({delta:+d})" if delta != 0 else "(no change)"
                lines.append(
                    f"  [{(v.risk_band or '?').upper():<8}]  {v.name:<35}  "
                    f"Score: {str(v.composite_score or 'N/A'):>3}  {trend}"
                )
            lines.append("")

        lines += [sep2, "FULL PORTFOLIO REGISTER", sep2]
        lines.append(f"  {'BAND':<10}  {'VENDOR NAME':<35}  {'SCORE':>5}  TIER")
        lines.append(f"  {'-'*10}  {'-'*35}  {'-'*5}  {'-'*15}")
        for v in sorted_vendors:
            lines.append(
                f"  {(v.risk_band or 'stable').upper():<10}  {v.name:<35}  "
                f"{str(v.composite_score or 'N/A'):>5}  {v.tier or 'N/A'}"
            )
        lines += [
            "",
            sep2, "REGULATORY OBLIGATIONS", sep2,
            "  * RBI IT Outsourcing Directions 2023  - material vendor review due quarterly",
            "  * CERT-In Directions 2022             - 6-hour breach notification for Critical vendors",
            "  * DPDP Act 2023                       - breach notification within 72 hours",
            "",
            sep1,
            "Generated by Third Eye AI Risk Intelligence Platform",
            "Classification: CONFIDENTIAL",
        ]
        return "\n".join(lines)

    # -- VENDOR RISK ----------------------------------------------------------
    elif report_type == "vendor_risk" and vendor:
        vendor_sigs = [s for s in all_signals if str(s.vendor_id) == str(vendor.id)][:10]
        delta = (vendor.composite_score or 50) - (vendor.previous_score or 50)
        trend = (f"DETERIORATING ({delta:+d} pts)" if delta < -5
                 else f"IMPROVING ({delta:+d} pts)" if delta > 5
                 else "STABLE")
        lines = [
            "THIRD EYE - VENDOR RISK REPORT",
            f"Vendor    : {vendor.name}",
            f"Tier      : {vendor.tier or 'N/A'}",
            f"Period    : {period}",
            f"Generated : {date_str}",
            f"Reference : TE-VR-{vendor.id[:8].upper()}-{now.strftime('%Y%m%d')}",
            sep1,
            "",
            "RISK ASSESSMENT", sep2,
            f"  Composite Score  : {vendor.composite_score or 'N/A'} / 100",
            f"  Previous Score   : {vendor.previous_score or 'N/A'} / 100",
            f"  Risk Band        : {(vendor.risk_band or 'unknown').upper()}",
            f"  Trend            : {trend}",
            "",
            "DIMENSION SCORES", sep2,
            f"  {'DIMENSION':<22}  SCORE",
            f"  {'-'*22}  -----",
            f"  {'Cybersecurity':<22}  {vendor.score_cybersecurity or 'N/A'}",
            f"  {'Regulatory':<22}  {vendor.score_regulatory or 'N/A'}",
            f"  {'Operational':<22}  {vendor.score_operational or 'N/A'}",
            f"  {'Financial Health':<22}  {vendor.score_financial_health or 'N/A'}",
            f"  {'Data Privacy':<22}  {vendor.score_data_privacy or 'N/A'}",
            f"  {'Concentration':<22}  {vendor.score_concentration or 'N/A'}",
            f"  {'ESG':<22}  {vendor.score_esg or 'N/A'}",
            "",
        ]
        if vendor_sigs:
            lines += [sep2, "RECENT SIGNALS", sep2]
            for i, s in enumerate(vendor_sigs, 1):
                lines.append(f"  {i}. [{s.signal_type or 'UNKNOWN'}] [{s.parsed_dimension or '?'}]")
                lines.append(f"     {(s.parsed_summary or 'No summary')[:100]}")
            lines.append("")
        lines += [
            sep2, "RECOMMENDED ACTIONS", sep2,
            "  1. Schedule vendor review call within 5 business days",
            "  2. Request evidence of control remediation",
            "  3. Escalate to CISO if score < 40 within next assessment cycle",
            "",
            sep1,
            "Generated by Third Eye AI Risk Intelligence Platform",
        ]
        return "\n".join(lines)

    # -- LETTER OF CONCERN / REMEDIATION TICKET ------------------------------
    elif report_type in ("letter_of_concern", "remediation_ticket") and vendor:
        vendor_sigs = [s for s in all_signals if str(s.vendor_id) == str(vendor.id)][:5]
        doc_type = "LETTER OF CONCERN" if report_type == "letter_of_concern" else "REMEDIATION TICKET"
        ref = (f"TE-{'LOC' if report_type == 'letter_of_concern' else 'RT'}"
               f"-{vendor.id[:8].upper()}-{now.strftime('%Y%m%d')}")
        lines = [
            f"THIRD EYE - {doc_type}",
            sep1,
            f"Date      : {date_str}",
            f"Reference : {ref}",
            f"To        : {vendor.name} - Risk & Compliance Team",
            f"Risk Band : {(vendor.risk_band or 'watch').upper()}",
            f"Score     : {vendor.composite_score or 'N/A'} / 100",
            sep1,
            "",
            f"Dear {vendor.name} Risk & Compliance Team,",
            "",
            "Third Eye Risk Intelligence Platform has flagged your organisation for",
            "elevated risk under our continuous monitoring programme pursuant to:",
            "  - RBI IT Outsourcing Directions 2023 (Section 4.2)",
            "  - CERT-In Directions 2022",
            "",
            "FINDINGS", sep2,
            f"  {'METRIC':<30}  VALUE",
            f"  {'-'*30}  -----",
            f"  {'Composite Risk Score':<30}  {vendor.composite_score or 'N/A'} / 100",
            f"  {'Risk Classification':<30}  {(vendor.risk_band or 'watch').upper()}",
            f"  {'Cybersecurity Score':<30}  {vendor.score_cybersecurity or 'N/A'}",
            f"  {'Regulatory Score':<30}  {vendor.score_regulatory or 'N/A'}",
            f"  {'Data Privacy Score':<30}  {vendor.score_data_privacy or 'N/A'}",
            "",
        ]
        if vendor_sigs:
            lines += ["TRIGGERING SIGNALS", sep2]
            for i, s in enumerate(vendor_sigs, 1):
                lines.append(f"  {i}. [{s.signal_type or 'UNKNOWN'}] {(s.parsed_summary or '')[:100]}")
            lines.append("")
        lines += [
            "REQUIRED ACTIONS", sep2,
            "  1. Acknowledge receipt of this letter within 5 business days",
            "  2. Submit a formal remediation plan within 30 calendar days",
            "  3. Provide evidence of control improvements within 60 days",
            "",
            "Failure to respond may result in escalation to the RBI and/or contract review.",
            "",
            "Sincerely,",
            "Third Eye Risk Intelligence Platform",
            f"Reference: {ref}",
            sep1,
        ]
        return "\n".join(lines)

    # -- RBI SUMMARY / BOARD PAPER --------------------------------------------
    elif report_type in ("rbi_summary", "board_paper"):
        doc_type = ("RBI OUTSOURCING COMPLIANCE REPORT"
                    if report_type == "rbi_summary" else "BOARD RISK PAPER")
        ref = f"TE-{'RBI' if report_type == 'rbi_summary' else 'BP'}-{now.strftime('%Y%m%d-%H%M')}"
        avg_score = int(sum(v.composite_score or 50 for v in all_vendors) / max(total, 1))
        lines = [
            f"THIRD EYE - {doc_type}",
            f"Period    : {period}",
            f"Generated : {date_str}",
            f"Reference : {ref}",
            "Classification: CONFIDENTIAL - BOARD RESTRICTED",
            sep1,
            "",
            "1. REGULATORY FRAMEWORK", sep2,
            "  This report is prepared under the following regulatory obligations:",
            "  * RBI IT Outsourcing Directions 2023",
            "  * CERT-In Directions 2022 (6-hour breach reporting)",
            "  * DPDP Act 2023 (72-hour breach notification)",
            "  * RBI Cybersecurity Framework 2016 (updated 2023)",
            "",
            "2. PORTFOLIO OVERVIEW", sep2,
            f"  {'METRIC':<35}  COUNT",
            f"  {'-'*35}  -----",
            f"  {'Total vendors under monitoring':<35}  {total}",
            f"  {'Material/Critical outsourcing':<35}  {len(material_vendors)}",
            f"  {'Critical-risk vendors':<35}  {len(critical_vendors)}",
            f"  {'High-risk vendors':<35}  {len(high_vendors)}",
            f"  {'Watch vendors':<35}  {len(watch_vendors)}",
            f"  {'Stable vendors':<35}  {len(stable_vendors)}",
            f"  {'Average portfolio score':<35}  {avg_score}",
            "",
        ]
        if material_vendors:
            lines += [
                "3. MATERIAL OUTSOURCING REGISTER (RBI Reg. 4.2)", sep2,
                f"  {'VENDOR NAME':<35}  {'SCORE':>5}  {'BAND':<10}  TIER",
                f"  {'-'*35}  {'-'*5}  {'-'*10}  {'-'*15}",
            ]
            for v in material_vendors:
                lines.append(
                    f"  {v.name:<35}  {str(v.composite_score or 'N/A'):>5}  "
                    f"{(v.risk_band or 'stable').upper():<10}  {v.tier or 'N/A'}"
                )
            lines.append("")

        if critical_vendors or high_vendors:
            lines += ["4. ESCALATED VENDORS - BOARD ATTENTION REQUIRED", sep2]
            for v in critical_vendors + high_vendors:
                lines.append(
                    f"  [{(v.risk_band or '?').upper():<8}]  {v.name:<35}  "
                    f"Score: {v.composite_score or 'N/A'}"
                )
                lines.append(
                    f"    Cyber:{v.score_cybersecurity or 'N/A'}  "
                    f"Reg:{v.score_regulatory or 'N/A'}  "
                    f"Ops:{v.score_operational or 'N/A'}  "
                    f"Finance:{v.score_financial_health or 'N/A'}  "
                    f"Privacy:{v.score_data_privacy or 'N/A'}"
                )
                lines.append("")

        lines += [
            "5. FULL VENDOR RISK REGISTER", sep2,
            f"  {'BAND':<10}  {'VENDOR NAME':<35}  {'SCORE':>5}  TIER",
            f"  {'-'*10}  {'-'*35}  {'-'*5}  {'-'*15}",
        ]
        for v in sorted_vendors:
            lines.append(
                f"  {(v.risk_band or 'stable').upper():<10}  {v.name:<35}  "
                f"{str(v.composite_score or 'N/A'):>5}  {v.tier or 'N/A'}"
            )
        lines += [
            "",
            "6. COMPLIANCE ATTESTATION", sep2,
            "  This report was generated by Third Eye AI Risk Intelligence Platform.",
            "  All scores are computed using a Policy-as-Code rule engine with",
            "  full regulatory citations. Results are subject to human review before",
            "  submission to regulatory bodies.",
            "",
            f"  Report Reference : {ref}",
            f"  Generated        : {date_str}",
            "  Classification   : CONFIDENTIAL - BOARD RESTRICTED",
            sep1,
        ]
        return "\n".join(lines)

    return f"Report generated on {date_str} for {vendor_name} - Period: {period}"

