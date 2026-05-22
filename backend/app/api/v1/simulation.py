"""
Simulation API — inject realistic demo incidents into DB.

Endpoints:
  GET  /simulation/scenarios           — list all available scenarios
  POST /simulation/inject/{scenario_id} — inject a specific scenario
  POST /simulation/inject-custom        — inject a custom signal
"""
from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from services.simulation.signal_simulator import (
    inject_scenario,
    list_scenarios,
)

router = APIRouter(tags=["simulation"])


class CustomSignalInput(BaseModel):
    vendor_id: str
    vendor_name: str
    tier: str = "material"
    composite_score: int = 50
    risk_band: str = "high"
    signal_type: str
    dimension: str
    severity: int
    summary: str
    regulatory_flag: Optional[str] = None
    rule_triggers: list[str] = []


@router.get("/scenarios")
def get_scenarios():
    """List all available demo scenarios."""
    return list_scenarios()


@router.post("/inject/{scenario_id}")
async def inject_demo_scenario(
    scenario_id: str,
    force: bool = False,
    db: AsyncSession = Depends(get_db),
):
    """
    Inject a named scenario into the DB as a real incident.
    Set force=true to inject even if a duplicate already exists.
    """
    try:
        result = await inject_scenario(db, scenario_id, force=force)
        # db.commit() is handled by get_db dependency
        return result
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except RuntimeError as e:
        raise HTTPException(status_code=503, detail=str(e))


@router.post("/inject-custom")
async def inject_custom_signal(
    payload: CustomSignalInput,
    db: AsyncSession = Depends(get_db),
):
    """
    Inject a custom signal as a new incident.
    Useful for live demos — lets you type any scenario details.
    """
    from services.workflow.workflow_manager import open_incident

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
    )
    return incident
