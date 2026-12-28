from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.dependencies import get_current_user
from app.models.score_audit_log import ScoreAuditLog
from app.models.signal import Signal
from app.models.user import User
from app.models.vendor import Vendor
from app.schemas.analysis import VendorAnalysisResponse
from app.schemas.signal import SignalResponse
from app.schemas.vendor import VendorCreateRequest, VendorResponse, VendorUpdateRequest
from app.services.vendor_analysis_service import analyze_vendor
from app.services.vendor_service import get_all_vendors, get_vendor_by_id, vendor_to_response

router = APIRouter()


@router.get("", response_model=list[VendorResponse])
async def list_vendors(
    band: str | None = None,
    tier: str | None = None,
    search: str | None = None,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    return await get_all_vendors(db, band=band, tier=tier, search=search)


@router.get("/{vendor_id}", response_model=VendorResponse)
async def get_vendor(
    vendor_id: str,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    vendor = await get_vendor_by_id(db, vendor_id)
    if vendor is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vendor not found")
    return vendor


@router.post("", response_model=VendorResponse, status_code=status.HTTP_201_CREATED)
async def create_vendor(
    body: VendorCreateRequest,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    vendor = Vendor(
        name=body.name,
        category=body.category,
        tier=body.tier,
    )
    db.add(vendor)
    await db.flush()
    await db.refresh(vendor)
    return vendor_to_response(vendor)


@router.patch("/{vendor_id}", response_model=VendorResponse)
async def update_vendor(
    vendor_id: str,
    body: VendorUpdateRequest,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    result = await db.execute(select(Vendor).where(Vendor.id == vendor_id))
    vendor = result.scalar_one_or_none()
    if vendor is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vendor not found")

    update_data = body.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(vendor, key, value)
    await db.flush()
    await db.refresh(vendor)
    return vendor_to_response(vendor)


@router.post("/{vendor_id}/rescore", status_code=status.HTTP_202_ACCEPTED)
async def trigger_rescore(
    vendor_id: str,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    """
    Trigger a full AI re-evaluation pipeline for this vendor.

    - If Celery/Redis is available: queues as a Celery task (non-blocking).
    - Otherwise: runs the scoring pipeline as a FastAPI BackgroundTask.

    Always returns 202 Accepted immediately.
    """
    vendor = await get_vendor_by_id(db, vendor_id)
    if vendor is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vendor not found")

    celery_queued = False
    try:
        from kombu import Connection  # type: ignore[import]

        from app.core.config import settings
        broker_url = getattr(settings, "CELERY_BROKER_URL", "redis://localhost:6379/0")
        # Fast probe — 1s timeout so we don't hang on missing Redis
        with Connection(broker_url, connect_timeout=1) as conn:
            conn.ensure_connection(max_retries=1, timeout=1)
        from app.workers.score_tasks import rescore_vendor
        rescore_vendor.delay(str(vendor_id))
        celery_queued = True
    except Exception:
        pass  # Celery/Redis not available → fall through to background task

    if not celery_queued:
        from app.workers.score_tasks import _rescore_vendor_async
        background_tasks.add_task(_rescore_vendor_async, str(vendor_id))

    return {
        "message": "Rescore queued via Celery" if celery_queued else "Rescore running in background",
        "vendorId": str(vendor_id),
        "mode": "celery" if celery_queued else "background",
    }


@router.post("/{vendor_id}/analyze", response_model=VendorAnalysisResponse)
async def analyze_vendor_endpoint(
    vendor_id: str,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    """Live scrape 3 indicators → parse → persist signals → update score."""
    vendor = await get_vendor_by_id(db, vendor_id)
    if vendor is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vendor not found")
    try:
        return await analyze_vendor(db, vendor_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.get("/{vendor_id}/signals", response_model=list[SignalResponse])
async def list_vendor_signals(
    vendor_id: str,
    limit: int = 50,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    vendor = await get_vendor_by_id(db, vendor_id)
    if vendor is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vendor not found")

    result = await db.execute(
        select(Signal)
        .where(Signal.vendor_id == vendor_id)
        .order_by(Signal.created_at.desc())
        .limit(limit)
    )
    signals = result.scalars().all()
    return [
        SignalResponse(
            id=s.id,
            vendorId=s.vendor_id,
            source=s.source,
            sourceUrl=s.source_url,
            rawText=s.raw_text,
            parsedDimension=s.parsed_dimension,
            parsedSeverity=s.parsed_severity,
            parsedSummary=s.parsed_summary,
            signalType=s.signal_type,
            regulatoryFlag=s.regulatory_flag,
            confidence=s.confidence,
            isProcessed=s.is_processed,
            createdAt=s.created_at,
        )
        for s in signals
    ]


@router.get("/{vendor_id}/history")
async def get_vendor_history(
    vendor_id: str,
    limit: int = 50,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(ScoreAuditLog)
        .where(ScoreAuditLog.vendor_id == vendor_id)
        .order_by(ScoreAuditLog.created_at.desc())
        .limit(limit)
    )
    logs = result.scalars().all()
    return [
        {
            "id": log.id,
            "oldComposite": log.old_composite,
            "newComposite": log.new_composite,
            "oldBand": log.old_band,
            "newBand": log.new_band,
            "dimensionAffected": log.dimension_affected,
            "triggerSignal": log.trigger_signal,
            "modelVersion": log.model_version,
            "ruleActivated": log.rule_activated,
            "regulatoryCitation": log.regulatory_citation,
            "recommendedAction": log.recommended_action,
            "actor": log.actor,
            "timestamp": log.created_at.isoformat(),
        }
        for log in logs
    ]
