"""
Signal Feed API — reads from real signals table in DB.

Endpoints:
  GET /signals/feed           — recent signals across all vendors
  GET /signals/vendor/{id}    — signals for a specific vendor
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models.signal import Signal

router = APIRouter(tags=["signals"])


def _signal_to_dict(s: Signal) -> dict:
    return {
        "id": s.id,
        "vendor_id": s.vendor_id,
        "source": s.source,
        "source_url": s.source_url,
        "signal_type": s.signal_type,
        "dimension": s.parsed_dimension,
        "severity": s.parsed_severity,
        "summary": s.parsed_summary,
        "regulatory_flag": s.regulatory_flag,
        "confidence": s.confidence,
        "is_processed": s.is_processed,
        "created_at": s.created_at.isoformat() if s.created_at else None,
    }


@router.get("/feed")
async def get_signal_feed(
    limit: int = Query(50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
):
    """Get recent signals from all vendors, newest first."""
    result = await db.execute(
        select(Signal)
        .order_by(desc(Signal.created_at))
        .limit(limit)
    )
    return [_signal_to_dict(s) for s in result.scalars().all()]


@router.get("/vendor/{vendor_id}")
async def get_vendor_signals(
    vendor_id: str,
    limit: int = Query(30, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    """Get signals for a specific vendor, newest first."""
    result = await db.execute(
        select(Signal)
        .where(Signal.vendor_id == vendor_id)
        .order_by(desc(Signal.created_at))
        .limit(limit)
    )
    return [_signal_to_dict(s) for s in result.scalars().all()]
