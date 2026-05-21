"""Ingest test API — run connectors on demand."""
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.core.dependencies import get_current_user
from app.ingest.runner import list_ingest_sources, run_ingest
from app.models.user import User

router = APIRouter()


@router.get("/sources")
async def get_ingest_sources(_user: User = Depends(get_current_user)):
    """List available ingestion connector sources."""
    return {"sources": list_ingest_sources()}


@router.post("/test/{source}")
async def test_ingest(
    source: str,
    dispatch: bool = Query(default=False, description="Enqueue process_signal tasks"),
    _user: User = Depends(get_current_user),
):
    """
    Run a single ingestion connector and return fetch counts.

    Sources: news, cve, cert_in, rbi, shodan, hibp, mca21
    """
    from app.core.config import settings

    api_key = ""
    if source in ("news", "news_feed"):
        api_key = settings.NEWS_API_KEY or ""
    elif source in ("cve", "cve_nvd"):
        api_key = settings.NVD_API_KEY or ""
    elif source == "shodan":
        api_key = settings.SHODAN_API_KEY or ""
    elif source == "hibp":
        api_key = settings.HIBP_API_KEY or ""

    try:
        result = await run_ingest(source, dispatch=dispatch, api_key=api_key)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    return {
        "source": result.source,
        "fetched": result.fetched,
        "normalized": result.normalized,
        "dispatched": result.dispatched,
        "dispatchEnabled": dispatch,
    }
