"""Live vendor analysis — scrape 3 indicators, parse, persist, rescore."""
from __future__ import annotations

import logging
from datetime import datetime, timezone

from sqlalchemy.ext.asyncio import AsyncSession

from app.engine.signals.heuristic_parser import parse_signal_heuristic
from app.ingest.connectors.base import RawSignal
from app.ingest.connectors.cert_in import CertInConnector
from app.ingest.connectors.news_feed import NewsFeedConnector
from app.ingest.connectors.rbi_enforcement import RBIEnforcementConnector
from app.ingest.entity_context import VendorEntityRecord
from app.ingest.normalizer import normalize
from app.models.signal import Signal
from app.models.vendor import Vendor
from app.schemas.analysis import IndicatorResult, ScrapedSignalSummary, VendorAnalysisResponse
from app.services.scoring_service import compute_composite_score, compute_risk_band, dimension_scores_to_kwargs
from app.services.vendor_entity_service import load_entities

logger = logging.getLogger(__name__)

CYBER_QUERY_SUFFIX = " cybersecurity breach vulnerability India"


async def analyze_vendor(session: AsyncSession, vendor_id: str) -> VendorAnalysisResponse:
    vendor = await session.get(Vendor, vendor_id)
    if vendor is None:
        raise ValueError(f"Vendor {vendor_id} not found")

    entities = await load_entities(session)
    entity = next((e for e in entities if e.vendor_id == vendor_id), None)
    if entity is None:
        entity = VendorEntityRecord(
            vendor_id=vendor_id,
            display_name=vendor.name,
            legal_name=vendor.name,
        )

    previous_score = vendor.composite_score or 50
    indicators: list[IndicatorResult] = []

    news_signals = await _scrape_news(entity)
    reg_signals = await _scrape_regulatory(entity)
    cyber_signals = await _scrape_cyber(entity)

    dim_updates: dict[str, list[int]] = {
        "newsLegal": [],
        "regulatory": [],
        "cybersecurity": [],
    }

    for label, dimension, sources, raw_list in [
        ("Negative News & Legal", "newsLegal", ["Google News RSS"], news_signals),
        ("Regulatory Exposure", "regulatory", ["RBI Enforcement RSS", "CERT-In RSS"], reg_signals),
        ("Cybersecurity Posture", "cybersecurity", ["Google News (cyber)", "CERT-In RSS"], cyber_signals),
    ]:
        scores: list[int] = []
        summaries: list[ScrapedSignalSummary] = []
        for raw in raw_list:
            await _persist_signal(session, vendor_id, vendor.name, raw)
            parsed = parse_signal_heuristic(
                raw.raw_text,
                [vendor.name],
                source=raw.source,
                vendor_hint=raw.vendor_hint or vendor.name,
            )
            # Lower severity → lower dimension score (worse risk)
            dim_score = max(0, min(100, 100 - parsed.severity * 9))
            scores.append(dim_score)
            summaries.append(ScrapedSignalSummary(
                source=raw.source,
                summary=parsed.summary,
                url=raw.url,
                severity=parsed.severity,
                signalType=parsed.signal_type,
                publishedAt=raw.published_at.isoformat() if raw.published_at else None,
            ))

        avg_score = int(sum(scores) / len(scores)) if scores else 70
        dim_updates[dimension].append(avg_score)
        indicators.append(IndicatorResult(
            id=dimension,
            label=label,
            dimension=dimension,
            sources=sources,
            signalsFound=len(raw_list),
            score=avg_score,
            scrapedSignals=summaries,
        ))

    dims = vendor.to_dimensions_dict()
    dims["newsLegal"] = dim_updates["newsLegal"][0] if dim_updates["newsLegal"] else dims["newsLegal"]
    dims["regulatory"] = dim_updates["regulatory"][0] if dim_updates["regulatory"] else dims["regulatory"]
    dims["cybersecurity"] = dim_updates["cybersecurity"][0] if dim_updates["cybersecurity"] else dims["cybersecurity"]

    new_composite = compute_composite_score(**dimension_scores_to_kwargs(dims))
    vendor.previous_score = previous_score
    vendor.composite_score = new_composite
    vendor.risk_band = compute_risk_band(new_composite)
    vendor.score_news_legal = dims["newsLegal"]
    vendor.score_regulatory = dims["regulatory"]
    vendor.score_cybersecurity = dims["cybersecurity"]
    vendor.last_assessed = datetime.now(timezone.utc)
    vendor.updated_at = datetime.now(timezone.utc)

    await session.commit()
    await session.refresh(vendor)

    return VendorAnalysisResponse(
        vendorId=vendor_id,
        vendorName=vendor.name,
        analyzedAt=datetime.now(timezone.utc),
        indicators=indicators,
        previousCompositeScore=previous_score,
        compositeScore=new_composite,
        riskBand=vendor.risk_band,
    )


async def _scrape_news(entity: VendorEntityRecord) -> list[RawSignal]:
    connector = NewsFeedConnector()
    return await connector.fetch([entity])


async def _scrape_regulatory(entity: VendorEntityRecord) -> list[RawSignal]:
    rbi = RBIEnforcementConnector()
    cert = CertInConnector()
    rbi_raw = await rbi.fetch([entity])
    cert_raw = await cert.fetch([entity])
    return rbi_raw + cert_raw


async def _scrape_cyber(entity: VendorEntityRecord) -> list[RawSignal]:
    import urllib.parse
    import xml.etree.ElementTree as ElementTree
    from email.utils import parsedate_to_datetime

    from app.ingest.http_client import fetch_text

    search_name = entity.search_names[0] if entity.search_names else entity.display_name
    query = urllib.parse.quote(f'"{search_name}"{CYBER_QUERY_SUFFIX}')
    url = f"https://news.google.com/rss/search?q={query}&hl=en-IN&gl=IN&ceid=IN:en"
    signals: list[RawSignal] = []
    try:
        body = await fetch_text(url, timeout=15)
        root = ElementTree.fromstring(body)
        for item in root.findall(".//item")[:5]:
            title = item.findtext("title") or ""
            desc = item.findtext("description") or ""
            pub_str = item.findtext("pubDate") or ""
            published = None
            if pub_str:
                try:
                    published = parsedate_to_datetime(pub_str).replace(tzinfo=timezone.utc)
                except Exception:
                    pass
            signals.append(RawSignal(
                source="news_feed",
                raw_text=f"{title} {desc}".strip(),
                url=item.findtext("link") or "",
                published_at=published,
                vendor_hint=entity.display_name,
                extra={"cyber_focus": True},
            ))
    except Exception as exc:
        logger.warning("Cyber news scrape failed: %s", exc)

    cert = CertInConnector()
    cert_signals = await cert.fetch([entity])
    signals.extend(cert_signals)
    return signals


async def _persist_signal(
    session: AsyncSession,
    vendor_id: str,
    vendor_name: str,
    raw: RawSignal,
) -> None:
    normalized = normalize(raw)
    if normalized is None:
        return

    parsed = parse_signal_heuristic(
        normalized.raw_text,
        [vendor_name],
        source=normalized.source,
        vendor_hint=normalized.vendor_hint or vendor_name,
    )

    signal = Signal(
        vendor_id=vendor_id,
        source=normalized.source,
        source_url=normalized.url,
        raw_text=normalized.raw_text[:4000],
        parsed_dimension=parsed.dimension,
        parsed_severity=parsed.severity,
        parsed_summary=parsed.summary,
        signal_type=parsed.signal_type,
        regulatory_flag=parsed.regulatory_implication,
        confidence=parsed.confidence,
        is_processed=True,
        created_at=datetime.now(timezone.utc),
    )
    session.add(signal)
