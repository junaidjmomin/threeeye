"""Central ingest runner — shared by Celery tasks and test API."""
from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Type

from app.ingest.connectors.base import BaseConnector
from app.ingest.dispatcher import dispatch_batch
from app.ingest.entity_context import VendorEntityRecord
from app.ingest.normalizer import normalize_batch
from app.services.vendor_entity_service import load_entities

logger = logging.getLogger(__name__)

SOURCE_CONNECTORS: dict[str, Type[BaseConnector]] = {}


def _register_connectors() -> None:
    if SOURCE_CONNECTORS:
        return
    from app.ingest.connectors.cert_in import CertInConnector
    from app.ingest.connectors.cve_nvd import CVENVDConnector
    from app.ingest.connectors.hibp import HIBPConnector
    from app.ingest.connectors.mca21 import MCA21Connector
    from app.ingest.connectors.news_feed import NewsFeedConnector
    from app.ingest.connectors.rbi_enforcement import RBIEnforcementConnector
    from app.ingest.connectors.shodan import ShodanConnector

    SOURCE_CONNECTORS.update({
        "news": NewsFeedConnector,
        "news_feed": NewsFeedConnector,
        "cve": CVENVDConnector,
        "cve_nvd": CVENVDConnector,
        "cert_in": CertInConnector,
        "rbi": RBIEnforcementConnector,
        "rbi_enforcement": RBIEnforcementConnector,
        "shodan": ShodanConnector,
        "hibp": HIBPConnector,
        "mca21": MCA21Connector,
    })


@dataclass
class IngestResult:
    source: str
    fetched: int
    normalized: int
    dispatched: int


async def run_ingest(
    source: str,
    *,
    dispatch: bool = True,
    api_key: str = "",
    base_url: str = "",
) -> IngestResult:
    """Run a single connector: fetch → normalize → optional dispatch."""
    from app.core.database import AsyncSessionLocal

    _register_connectors()
    key = source.lower().replace("-", "_")
    connector_cls = SOURCE_CONNECTORS.get(key)
    if connector_cls is None:
        raise ValueError(
            f"Unknown source '{source}'. Valid: {', '.join(sorted(set(SOURCE_CONNECTORS.keys())))}"
        )

    async with AsyncSessionLocal() as session:
        entities = await load_entities(session)

    if not entities:
        logger.info("No vendors in DB — skipping ingest for %s", source)
        return IngestResult(source=key, fetched=0, normalized=0, dispatched=0)

    connector = connector_cls(api_key=api_key, base_url=base_url)
    raw_signals = await connector.fetch(entities)
    normalized = normalize_batch(raw_signals)
    dispatched = dispatch_batch(normalized) if dispatch else 0

    logger.info(
        "%s ingest: fetched=%d normalized=%d dispatched=%d",
        connector.source_name,
        len(raw_signals),
        len(normalized),
        dispatched,
    )
    return IngestResult(
        source=connector.source_name,
        fetched=len(raw_signals),
        normalized=len(normalized),
        dispatched=dispatched,
    )


def entity_display_names(entities: list[VendorEntityRecord]) -> list[str]:
    """Backward-compatible name list for connectors that need plain names."""
    return [e.display_name for e in entities]


def list_ingest_sources() -> list[dict[str, str]]:
    """Return registered connector sources for API/CLI discovery."""
    _register_connectors()
    seen: set[str] = set()
    sources: list[dict[str, str]] = []
    for key, cls in sorted(SOURCE_CONNECTORS.items()):
        name = cls.source_name
        if name in seen:
            continue
        seen.add(name)
        sources.append({"id": key, "sourceName": name})
    return sources
