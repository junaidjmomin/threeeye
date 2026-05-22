"""
Audit Logger — DB-backed, immutable, append-only event trail.

All events are persisted to the `audit_events` table.
Rows are NEVER updated or deleted — only inserted.

Events survive server restarts. RBI audit-defensible.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.audit_event import AuditEvent


async def log_event(
    db: AsyncSession,
    action: str,
    actor: str,
    vendor_id: str,
    vendor_name: str,
    detail: str,
    incident_id: Optional[str] = None,
    signal_type: Optional[str] = None,
    dimension: Optional[str] = None,
    regulatory_flag: Optional[str] = None,
) -> dict:
    """
    Append an immutable audit event to the database.
    Returns the event dict.
    """
    now = datetime.now(timezone.utc)
    event = AuditEvent(
        id=str(uuid.uuid4()),
        incident_id=incident_id,
        action=action,
        actor=actor,
        vendor_id=vendor_id,
        vendor_name=vendor_name,
        detail=detail,
        signal_type=signal_type,
        dimension=dimension,
        regulatory_flag=regulatory_flag,
        timestamp=now,
    )
    db.add(event)
    await db.flush()

    return {
        "id": event.id,
        "incident_id": event.incident_id,
        "action": event.action,
        "actor": event.actor,
        "vendor_id": event.vendor_id,
        "vendor_name": event.vendor_name,
        "detail": event.detail,
        "signal_type": event.signal_type,
        "dimension": event.dimension,
        "regulatory_flag": event.regulatory_flag,
        "timestamp": event.timestamp.isoformat(),
    }


async def get_recent_events(db: AsyncSession, limit: int = 50) -> list[dict]:
    """Return most recent audit events across all vendors."""
    result = await db.execute(
        select(AuditEvent).order_by(desc(AuditEvent.timestamp)).limit(limit)
    )
    return [_row_to_dict(r) for r in result.scalars().all()]


async def get_events_for_vendor(
    db: AsyncSession, vendor_id: str, limit: int = 50
) -> list[dict]:
    """Return audit events for a specific vendor, newest first."""
    result = await db.execute(
        select(AuditEvent)
        .where(AuditEvent.vendor_id == vendor_id)
        .order_by(desc(AuditEvent.timestamp))
        .limit(limit)
    )
    return [_row_to_dict(r) for r in result.scalars().all()]


async def get_events_for_incident(
    db: AsyncSession, incident_id: str
) -> list[dict]:
    """Return all audit events for a specific incident, oldest first."""
    result = await db.execute(
        select(AuditEvent)
        .where(AuditEvent.incident_id == incident_id)
        .order_by(AuditEvent.timestamp)
    )
    return [_row_to_dict(r) for r in result.scalars().all()]


def _row_to_dict(event: AuditEvent) -> dict:
    return {
        "id": event.id,
        "incident_id": event.incident_id,
        "action": event.action,
        "actor": event.actor,
        "vendor_id": event.vendor_id,
        "vendor_name": event.vendor_name,
        "detail": event.detail,
        "signal_type": event.signal_type,
        "dimension": event.dimension,
        "regulatory_flag": event.regulatory_flag,
        "timestamp": event.timestamp.isoformat() if event.timestamp else None,
    }


# ---------------------------------------------------------------------------
# Standard action constants
# ---------------------------------------------------------------------------

class AuditAction:
    SIGNAL_DETECTED          = "SIGNAL_DETECTED"
    SIGNAL_PARSED            = "SIGNAL_PARSED"
    INCIDENT_CREATED         = "INCIDENT_CREATED"
    INCIDENT_CLASSIFIED      = "INCIDENT_CLASSIFIED"
    INCIDENT_ESCALATED       = "INCIDENT_ESCALATED"
    INCIDENT_ASSIGNED        = "INCIDENT_ASSIGNED"
    INCIDENT_UPDATED         = "INCIDENT_UPDATED"
    INCIDENT_MITIGATED       = "INCIDENT_MITIGATED"
    INCIDENT_RESOLVED        = "INCIDENT_RESOLVED"
    INCIDENT_ARCHIVED        = "INCIDENT_ARCHIVED"
    RECOMMENDATION_GENERATED = "RECOMMENDATION_GENERATED"
    SCORE_CHANGED            = "SCORE_CHANGED"
    CERT_IN_CLOCK_ACTIVATED  = "CERT_IN_CLOCK_ACTIVATED"
    RULE_TRIGGERED           = "RULE_TRIGGERED"
    SIMULATION_INJECTED      = "SIMULATION_INJECTED"
