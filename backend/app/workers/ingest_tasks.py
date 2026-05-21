"""Celery tasks for data ingestion from all connector sources."""
from __future__ import annotations

import asyncio
import logging

from app.workers.celery_app import celery_app

logger = logging.getLogger(__name__)


def _run_async(coro):
    loop = asyncio.new_event_loop()
    try:
        return loop.run_until_complete(coro)
    finally:
        loop.close()


def _run_source(source: str) -> int:
    from app.core.config import settings
    from app.ingest.runner import run_ingest

    api_key = ""
    if source in ("news", "news_feed"):
        api_key = getattr(settings, "NEWS_API_KEY", "") or ""
    elif source in ("cve", "cve_nvd"):
        api_key = getattr(settings, "NVD_API_KEY", "") or ""
    elif source == "shodan":
        api_key = getattr(settings, "SHODAN_API_KEY", "") or ""
    elif source == "hibp":
        api_key = getattr(settings, "HIBP_API_KEY", "") or ""

    result = _run_async(run_ingest(source, dispatch=True, api_key=api_key))
    return result.dispatched


@celery_app.task(name="tasks.ingest_news")
def ingest_news():
    return _run_source("news")


@celery_app.task(name="tasks.ingest_cve")
def ingest_cve():
    return _run_source("cve")


@celery_app.task(name="tasks.ingest_cert_in")
def ingest_cert_in():
    return _run_source("cert_in")


@celery_app.task(name="tasks.ingest_rbi_enforcement")
def ingest_rbi_enforcement():
    return _run_source("rbi")


@celery_app.task(name="tasks.ingest_shodan")
def ingest_shodan():
    return _run_source("shodan")


@celery_app.task(name="tasks.ingest_hibp")
def ingest_hibp():
    return _run_source("hibp")


@celery_app.task(name="tasks.ingest_mca21")
def ingest_mca21():
    return _run_source("mca21")
