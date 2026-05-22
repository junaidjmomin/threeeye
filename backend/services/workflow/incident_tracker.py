"""
Incident Tracker — DB-backed incident lifecycle management.

All operations use the real database via async SQLAlchemy sessions.
Data persists across server restarts.

State machine:
  DETECTED → CLASSIFIED → ESCALATED → ASSIGNED
           → IN_PROGRESS → MITIGATED → RESOLVED → ARCHIVED
"""
from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.incident import Incident

VALID_STATES = {
    "DETECTED", "CLASSIFIED", "ESCALATED", "ASSIGNED",
    "IN_PROGRESS", "MITIGATED", "RESOLVED", "ARCHIVED",
}

STATE_TRANSITIONS: dict[str, set[str]] = {
    "DETECTED":     {"CLASSIFIED", "ESCALATED", "ASSIGNED"},
    "CLASSIFIED":   {"ESCALATED", "ASSIGNED"},
    "ESCALATED":    {"ASSIGNED"},
    "ASSIGNED":     {"IN_PROGRESS"},
    "IN_PROGRESS":  {"MITIGATED", "RESOLVED"},
    "MITIGATED":    {"RESOLVED"},
    "RESOLVED":     {"ARCHIVED"},
    "ARCHIVED":     set(),
}


def _row_to_dict(inc: Incident) -> dict:
    """Convert SQLAlchemy Incident row to serializable dict."""
    return {
        "id": inc.id,
        "audit_trail_id": inc.audit_trail_id,
        "vendor_id": inc.vendor_id,
        "vendor_name": inc.vendor_name,
        "signal_type": inc.signal_type,
        "dimension": inc.dimension,
        "severity": inc.severity,
        "summary": inc.summary,
        "risk_band": inc.risk_band,
        "assigned_to": inc.assigned_to,
        "assigned_role": inc.assigned_role,
        "regulatory_flag": inc.regulatory_flag,
        "state": inc.state,
        "recommendation": json.loads(inc.recommendation_json) if inc.recommendation_json else None,
        "created_at": inc.created_at.isoformat() if inc.created_at else None,
        "updated_at": inc.updated_at.isoformat() if inc.updated_at else None,
        "resolved_at": inc.resolved_at.isoformat() if inc.resolved_at else None,
        "timeline": json.loads(inc.timeline_json) if inc.timeline_json else [],
    }


async def create_incident(
    db: AsyncSession,
    vendor_id: str,
    vendor_name: str,
    signal_type: str,
    dimension: str,
    severity: int,
    summary: str,
    risk_band: str,
    assigned_to: str,
    assigned_role: str,
    audit_trail_id: str,
    recommendation: Optional[dict] = None,
    regulatory_flag: Optional[str] = None,
) -> dict:
    """Create and persist a new incident. Returns the incident dict."""
    now = datetime.now(timezone.utc)
    initial_timeline = [
        {
            "state": "DETECTED",
            "actor": "system",
            "note": f"Signal detected: {signal_type} — {summary[:100]}",
            "timestamp": now.isoformat(),
        }
    ]

    incident = Incident(
        id=str(uuid.uuid4()),
        audit_trail_id=audit_trail_id,
        vendor_id=vendor_id,
        vendor_name=vendor_name,
        signal_type=signal_type,
        dimension=dimension,
        severity=severity,
        summary=summary,
        risk_band=risk_band,
        assigned_to=assigned_to,
        assigned_role=assigned_role,
        regulatory_flag=regulatory_flag,
        state="DETECTED",
        recommendation_json=json.dumps(recommendation) if recommendation else None,
        timeline_json=json.dumps(initial_timeline),
        created_at=now,
        updated_at=now,
    )
    db.add(incident)
    await db.flush()  # get ID without full commit — caller commits
    return _row_to_dict(incident)


async def get_incident(db: AsyncSession, incident_id: str) -> Optional[dict]:
    """Return incident dict by ID, or None."""
    row = await db.get(Incident, incident_id)
    return _row_to_dict(row) if row else None


async def get_incidents_for_vendor(
    db: AsyncSession, vendor_id: str, limit: int = 50
) -> list[dict]:
    """Return incidents for a vendor, newest first."""
    result = await db.execute(
        select(Incident)
        .where(Incident.vendor_id == vendor_id)
        .order_by(desc(Incident.created_at))
        .limit(limit)
    )
    return [_row_to_dict(r) for r in result.scalars().all()]


async def get_all_incidents(db: AsyncSession, limit: int = 100) -> list[dict]:
    """Return all incidents, newest first."""
    result = await db.execute(
        select(Incident).order_by(desc(Incident.created_at)).limit(limit)
    )
    return [_row_to_dict(r) for r in result.scalars().all()]


async def transition_incident(
    db: AsyncSession,
    incident_id: str,
    new_state: str,
    actor: str,
    note: str = "",
) -> Optional[dict]:
    """
    Transition incident to a new state.
    Raises ValueError on invalid transition.
    Returns updated incident dict, or None if not found.
    """
    row = await db.get(Incident, incident_id)
    if row is None:
        return None

    current_state = row.state
    allowed = STATE_TRANSITIONS.get(current_state, set())

    if new_state not in VALID_STATES:
        raise ValueError(f"Invalid state: {new_state}")
    if new_state not in allowed:
        raise ValueError(
            f"Cannot transition {current_state} → {new_state}. Allowed: {allowed}"
        )

    now = datetime.now(timezone.utc)
    row.state = new_state
    row.updated_at = now

    if new_state in ("RESOLVED", "ARCHIVED"):
        row.resolved_at = now

    timeline = json.loads(row.timeline_json) if row.timeline_json else []
    timeline.append({
        "state": new_state,
        "actor": actor,
        "note": note or f"Transitioned to {new_state}",
        "timestamp": now.isoformat(),
    })
    row.timeline_json = json.dumps(timeline)

    await db.flush()
    return _row_to_dict(row)


async def check_duplicate_incident(
    db: AsyncSession,
    vendor_id: str,
    signal_type: str,
    active_only: bool = True,
) -> bool:
    """Return True if a matching incident already exists (for idempotent simulation)."""
    q = select(Incident).where(
        Incident.vendor_id == vendor_id,
        Incident.signal_type == signal_type,
    )
    if active_only:
        q = q.where(
            Incident.state.notin_(["RESOLVED", "ARCHIVED"])
        )
    result = await db.execute(q.limit(1))
    return result.scalar() is not None
