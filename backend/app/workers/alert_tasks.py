"""Celery tasks for alert creation, signal processing, and CERT-In clock management."""
from __future__ import annotations

import asyncio
import logging
import uuid
from datetime import datetime, timezone

from app.workers.celery_app import celery_app

logger = logging.getLogger(__name__)


def _run_async(coro):
    loop = asyncio.new_event_loop()
    try:
        return loop.run_until_complete(coro)
    finally:
        loop.close()


@celery_app.task(name="tasks.process_score_change")
def process_score_change(vendor_id: str, old_score: int, new_score: int):
    _run_async(_process_score_change_async(vendor_id, old_score, new_score))


async def _process_score_change_async(
    vendor_id: str,
    old_score: int,
    new_score: int,
) -> None:
    from app.core.database import AsyncSessionLocal
    from app.models.alert import Alert
    from app.models.vendor import Vendor
    from app.models.workflow import WorkflowItem
    from app.services.scoring_service import compute_risk_band

    old_band = compute_risk_band(old_score)
    new_band = compute_risk_band(new_score)

    if old_band == new_band:
        return

    severity_map = {"critical": "critical", "high": "high", "watch": "medium", "stable": "low"}
    severity = severity_map.get(new_band, "medium")

    async with AsyncSessionLocal() as session:
        vendor = await session.get(Vendor, vendor_id)
        vendor_name = vendor.name if vendor else vendor_id

        alert = Alert(
            vendor_id=vendor_id,
            vendor_name=vendor_name,
            title=f"Risk band change: {old_band.upper()} → {new_band.upper()} for {vendor_name}",
            description=(
                f"Composite score moved from {old_score} ({old_band}) to "
                f"{new_score} ({new_band})."
            ),
            severity=severity,
            status="new",
            created_at=datetime.now(timezone.utc),
        )
        session.add(alert)

        if new_band in ("critical", "high"):
            workflow = WorkflowItem(
                vendor_id=vendor_id,
                vendor_name=vendor_name,
                title=f"Investigate {new_band.upper()} risk: {vendor_name}",
                priority="critical" if new_band == "critical" else "high",
                status="open",
                assigned_to="Vendor Risk Team",
                assigned_role="Vendor Risk",
                audit_trail_id=f"AUD-{uuid.uuid4().hex[:8].upper()}",
                created_at=datetime.now(timezone.utc),
            )
            session.add(workflow)

        await session.commit()

    logger.info("Score change alert for vendor %s: %s→%s", vendor_id, old_band, new_band)


@celery_app.task(name="tasks.process_signal")
def process_signal(signal_data: dict):
    """Parse normalized signal → persist → rescore vendor."""
    _run_async(_process_signal_async(signal_data))


async def _process_signal_async(signal_data: dict) -> None:
    from sqlalchemy import select

    from app.core.config import settings
    from app.core.database import AsyncSessionLocal
    from app.engine.llm.provider import get_provider_from_settings
    from app.engine.llm.signal_parser import parse_signal
    from app.engine.signals.heuristic_parser import parse_signal_heuristic
    from app.models.signal import Signal
    from app.models.vendor import Vendor

    raw_text = signal_data.get("raw_text", "")
    if not raw_text.strip():
        return

    async with AsyncSessionLocal() as session:
        result = await session.execute(select(Vendor.id, Vendor.name))
        vendors = result.fetchall()
        vendor_names = [v.name for v in vendors]
        vendor_by_name = {v.name: str(v.id) for v in vendors}

    vendor_hint = signal_data.get("vendor_hint")
    source = signal_data.get("source", "unknown")
    signal_type_hint = signal_data.get("signal_type_hint", "UNKNOWN")

    parsed = None
    if settings.ANTHROPIC_API_KEY or settings.OPENAI_API_KEY:
        try:
            provider = get_provider_from_settings()
            parsed = await parse_signal(raw_text, vendor_names, provider)
        except Exception as exc:
            logger.warning("LLM parse failed, falling back to heuristic: %s", exc)

    if parsed is None or parsed.confidence < 0.3:
        parsed = parse_signal_heuristic(
            raw_text,
            vendor_names,
            source=source,
            vendor_hint=vendor_hint,
        )

    if not parsed.vendor_name and vendor_hint:
        parsed.vendor_name = vendor_hint if vendor_hint in vendor_names else None

    if not parsed.vendor_name:
        logger.debug("Signal skipped — no vendor match: source=%s", source)
        return

    vendor_id = vendor_by_name.get(parsed.vendor_name)
    if not vendor_id:
        logger.debug("No vendor ID for name: %s", parsed.vendor_name)
        return

    if parsed.signal_type == "UNKNOWN" and signal_type_hint != "UNKNOWN":
        parsed.signal_type = signal_type_hint

    published_at = signal_data.get("published_at")
    if isinstance(published_at, str):
        try:
            published_at = datetime.fromisoformat(published_at.replace("Z", "+00:00"))
        except ValueError:
            published_at = None

    async with AsyncSessionLocal() as session:
        signal = Signal(
            vendor_id=vendor_id,
            source=source,
            source_url=signal_data.get("url"),
            raw_text=raw_text[:4000],
            parsed_dimension=parsed.dimension,
            parsed_severity=parsed.severity,
            parsed_summary=parsed.summary,
            signal_type=parsed.signal_type,
            regulatory_flag=parsed.regulatory_implication,
            confidence=parsed.confidence,
            is_processed=True,
            created_at=datetime.now(timezone.utc),
        )
        session.add(signal)
        await session.commit()

    logger.info(
        "Signal persisted: vendor=%s dim=%s severity=%d",
        parsed.vendor_name,
        parsed.dimension,
        parsed.severity,
    )

    from app.workers.score_tasks import rescore_vendor
    rescore_vendor.delay(vendor_id)


@celery_app.task(name="tasks.run_compliance_rules")
def run_compliance_rules():
    _run_async(_run_compliance_rules_async())


async def _run_compliance_rules_async() -> None:
    from datetime import timedelta

    from sqlalchemy import select

    from app.core.database import AsyncSessionLocal
    from app.engine.rules.engine import RuleEngine
    from app.models.alert import Alert
    from app.models.signal import Signal
    from app.models.vendor import Vendor

    rule_engine = RuleEngine()
    since = datetime.now(timezone.utc) - timedelta(days=1)

    async with AsyncSessionLocal() as session:
        vendor_result = await session.execute(select(Vendor))
        vendors = vendor_result.scalars().all()

        triggered_count = 0
        for vendor in vendors:
            sig_result = await session.execute(
                select(Signal)
                .where(Signal.vendor_id == vendor.id)
                .where(Signal.created_at >= since)
            )
            signals = sig_result.scalars().all()
            signal_dicts = [
                {
                    "parsed_dimension": s.parsed_dimension,
                    "parsed_severity": s.parsed_severity,
                    "signal_type": s.signal_type or "UNKNOWN",
                    "summary": s.parsed_summary,
                }
                for s in signals
            ]

            vendor_data = {
                "tier": vendor.tier,
                "composite_score": vendor.composite_score or 50,
                "cybersecurity": vendor.score_cybersecurity,
                "financialHealth": vendor.score_financial_health,
            }

            results = rule_engine.run_all(vendor_data, signal_dicts)

            for result in results:
                alert = Alert(
                    vendor_id=str(vendor.id),
                    vendor_name=vendor.name,
                    title=f"[Compliance] {result.action} — {vendor.name}",
                    description=f"{result.rationale}\nCitation: {result.citation}",
                    severity="high" if "CERT_IN" in result.action or "BREACH" in result.action else "medium",
                    status="new",
                    created_at=datetime.now(timezone.utc),
                )
                session.add(alert)
                triggered_count += 1

        await session.commit()

    logger.info("Compliance rules: %d triggered", triggered_count)


@celery_app.task(name="tasks.generate_playbook")
def generate_playbook(vendor_id: str, playbook_type: str, incident_summary: str):
    _run_async(_generate_playbook_async(vendor_id, playbook_type, incident_summary))


async def _generate_playbook_async(
    vendor_id: str,
    playbook_type: str,
    incident_summary: str,
) -> None:
    from app.core.config import settings
    from app.core.database import AsyncSessionLocal
    from app.engine.llm.playbook_generator import generate_playbook as gen
    from app.engine.llm.provider import get_provider_from_settings
    from app.models.report import Report
    from app.models.vendor import Vendor

    if not settings.ANTHROPIC_API_KEY and not settings.OPENAI_API_KEY:
        return

    async with AsyncSessionLocal() as session:
        vendor = await session.get(Vendor, vendor_id)
        if not vendor:
            return

        provider = get_provider_from_settings()
        vendor_data = {
            "vendor_name": vendor.name,
            "tier": vendor.tier,
            "composite_score": vendor.composite_score,
            "previous_score": vendor.previous_score,
            "risk_band": vendor.risk_band,
            "incident_summary": incident_summary,
        }
        content = await gen(playbook_type, vendor_data, provider)

        report = Report(
            vendor_id=vendor_id,
            report_type=playbook_type,
            content=content,
            generated_at=datetime.now(timezone.utc),
        )
        session.add(report)
        await session.commit()
