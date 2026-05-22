"""
Audit Trail API — read-only access to persisted audit events.

Endpoints:
  GET /audit/recent          — last N events across all vendors
  GET /audit/vendor/{id}     — events for a specific vendor
  GET /audit/incident/{id}   — events for a specific incident
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from services.workflow.audit_logger import (
    get_events_for_incident,
    get_events_for_vendor,
    get_recent_events,
)

router = APIRouter(tags=["audit"])


@router.get("/recent")
async def get_recent_audit_events(
    limit: int = Query(50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
):
    """Get the most recent audit events across all vendors."""
    return await get_recent_events(db, limit)


@router.get("/vendor/{vendor_id}")
async def get_vendor_audit_trail(
    vendor_id: str,
    limit: int = Query(50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
):
    """Get audit events for a specific vendor."""
    return await get_events_for_vendor(db, vendor_id, limit)


@router.get("/incident/{incident_id}")
async def get_incident_audit_trail(
    incident_id: str,
    db: AsyncSession = Depends(get_db),
):
    """Get all audit events for a specific incident (chronological order)."""
    return await get_events_for_incident(db, incident_id)
