"""CERT-In advisories RSS connector."""
from __future__ import annotations

import logging
import xml.etree.ElementTree as ElementTree
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime

from app.ingest.connectors.base import BaseConnector, RawSignal
from app.ingest.entity_context import VendorEntityRecord
from app.ingest.entity_match import match_vendor_in_text
from app.ingest.http_client import fetch_text

logger = logging.getLogger(__name__)

CERT_IN_RSS = "https://www.cert-in.org.in/s2cMainServlet?pageid=PUBVLNOTES01&type=rss"


class CertInConnector(BaseConnector):
    source_name = "cert_in"
    _rate_limit_seconds = 3600.0

    async def fetch(self, entities: list[VendorEntityRecord]) -> list[RawSignal]:
        try:
            body = await fetch_text(CERT_IN_RSS, timeout=15)
            root = ElementTree.fromstring(body)
        except Exception as exc:
            logger.error("CERT-In RSS error: %s", exc)
            return []

        signals: list[RawSignal] = []
        for item in root.findall(".//item"):
            title = item.findtext("title") or ""
            desc = item.findtext("description") or ""
            link = item.findtext("link") or ""
            pub_str = item.findtext("pubDate") or ""

            published: datetime | None = None
            if pub_str:
                try:
                    published = parsedate_to_datetime(pub_str).replace(tzinfo=timezone.utc)
                except Exception:
                    pass

            text = f"CERT-In Advisory: {title}. {desc}"
            signals.append(RawSignal(
                source=self.source_name,
                raw_text=text.strip(),
                url=link,
                published_at=published,
                vendor_hint=match_vendor_in_text(text, entities),
                extra={"advisory_type": "cert_in"},
            ))

        return signals
