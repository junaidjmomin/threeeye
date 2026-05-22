"""
Recommendations + Incidents API — DB-backed CRUD.

Endpoints:
  GET  /recommendations/           — heuristic recommendation for a signal
  GET  /recommendations/incidents  — list all incidents
  GET  /recommendations/incidents/{id} — get one incident
  POST /recommendations/incidents/{id}/transition — change incident state
"""
from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from services.workflow.workflow_manager import (
    get_incident_by_id,
    list_all_incidents,
    list_incidents_for_vendor,
    open_incident,
    update_incident_state,
)

router = APIRouter(tags=["recommendations"])


# ---------------------------------------------------------------------------
# Pydantic schemas
# ---------------------------------------------------------------------------

class SignalInput(BaseModel):
    vendor_id: str
    vendor_name: str
    tier: str = "material"
    composite_score: int = 50
    risk_band: str = "watch"
    signal_type: str
    dimension: str
    severity: int
    summary: str
    regulatory_flag: Optional[str] = None
    rule_triggers: list[str] = []
    vendor_scores: dict = {}


class TransitionInput(BaseModel):
    new_state: str
    actor: str = "analyst"
    note: str = ""


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.post("/generate")
async def generate_recommendation(
    payload: SignalInput,
    db: AsyncSession = Depends(get_db),
):
    """
    Generate recommendation for a signal AND open a new incident in DB.
    Returns the full incident dict with embedded recommendation.
    """
    incident = await open_incident(
        db=db,
        vendor_id=payload.vendor_id,
        vendor_name=payload.vendor_name,
        tier=payload.tier,
        composite_score=payload.composite_score,
        risk_band=payload.risk_band,
        signal_type=payload.signal_type,
        dimension=payload.dimension,
        severity=payload.severity,
        summary=payload.summary,
        regulatory_flag=payload.regulatory_flag,
        rule_triggers=payload.rule_triggers,
        vendor_scores=payload.vendor_scores,
    )
    # db.commit() is handled by get_db dependency
    return incident


@router.get("/incidents")
async def list_incidents(
    vendor_id: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
):
    """List all incidents (or filter by vendor_id)."""
    if vendor_id:
        return await list_incidents_for_vendor(db, vendor_id)
    return await list_all_incidents(db, limit)


@router.get("/incidents/{incident_id}")
async def get_incident(
    incident_id: str,
    db: AsyncSession = Depends(get_db),
):
    """Get a single incident by ID."""
    incident = await get_incident_by_id(db, incident_id)
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")
    return incident


@router.post("/incidents/{incident_id}/transition")
async def transition_incident_state(
    incident_id: str,
    payload: TransitionInput,
    db: AsyncSession = Depends(get_db),
):
    """Transition an incident to a new state."""
    try:
        updated = await update_incident_state(
            db=db,
            incident_id=incident_id,
            new_state=payload.new_state,
            actor=payload.actor,
            note=payload.note,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    if not updated:
        raise HTTPException(status_code=404, detail="Incident not found")
    return updated
