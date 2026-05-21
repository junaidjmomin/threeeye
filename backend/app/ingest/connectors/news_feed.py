"""News feed connector — Google News RSS / NewsAPI."""
from __future__ import annotations

import logging
import urllib.parse
import xml.etree.ElementTree as ElementTree
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime

from app.ingest.connectors.base import BaseConnector, RawSignal
from app.ingest.entity_context import VendorEntityRecord
from app.ingest.http_client import fetch_json, fetch_text

logger = logging.getLogger(__name__)

GOOGLE_NEWS_RSS = "https://news.google.com/rss/search?q={query}&hl=en-IN&gl=IN&ceid=IN:en"
NEWS_API_URL = "https://newsapi.org/v2/everything"


class NewsFeedConnector(BaseConnector):
    source_name = "news_feed"
    _rate_limit_seconds = 30.0

    async def fetch(self, entities: list[VendorEntityRecord]) -> list[RawSignal]:
        if self.api_key:
            return await self._fetch_newsapi(entities)
        return await self._fetch_google_rss(entities)

    async def _fetch_newsapi(self, entities: list[VendorEntityRecord]) -> list[RawSignal]:
        signals: list[RawSignal] = []
        names: list[str] = []
        for e in entities[:5]:
            names.extend(e.search_names[:1])
        query = " OR ".join(f'"{name}"' for name in names[:5])

        try:
            data = await fetch_json(
                NEWS_API_URL,
                params={
                    "q": query,
                    "apiKey": self.api_key,
                    "language": "en",
                    "sortBy": "publishedAt",
                    "pageSize": 20,
                },
            )
        except Exception as exc:
            logger.error("NewsAPI fetch error: %s", exc)
            return []

        from app.ingest.entity_match import match_vendor_in_text

        for article in data.get("articles", []):
            text = (
                f"{article.get('title', '')} {article.get('description', '')} "
                f"{article.get('content', '')}"
            ).strip()
            published = None
            if pub := article.get("publishedAt"):
                try:
                    published = datetime.fromisoformat(pub.replace("Z", "+00:00"))
                except ValueError:
                    pass

            signals.append(RawSignal(
                source=self.source_name,
                raw_text=text,
                url=article.get("url"),
                published_at=published,
                vendor_hint=match_vendor_in_text(text, entities),
                extra={"title": article.get("title", "")},
            ))

        return signals

    async def _fetch_google_rss(self, entities: list[VendorEntityRecord]) -> list[RawSignal]:
        signals: list[RawSignal] = []

        for entity in entities[:10]:
            search_name = entity.search_names[0] if entity.search_names else entity.display_name
            query = urllib.parse.quote(f'"{search_name}" risk breach fraud')
            url = GOOGLE_NEWS_RSS.format(query=query)
            try:
                body = await fetch_text(url, timeout=15)
                root = ElementTree.fromstring(body)
                for item in root.findall(".//item")[:5]:
                    title = item.findtext("title") or ""
                    desc = item.findtext("description") or ""
                    link = item.findtext("link") or ""
                    pub_str = item.findtext("pubDate") or ""
                    published = None
                    if pub_str:
                        try:
                            published = parsedate_to_datetime(pub_str).replace(tzinfo=timezone.utc)
                        except Exception:
                            pass
                    signals.append(RawSignal(
                        source=self.source_name,
                        raw_text=f"{title} {desc}".strip(),
                        url=link,
                        published_at=published,
                        vendor_hint=entity.display_name,
                    ))
            except Exception as exc:
                logger.warning("Google RSS error for %s: %s", search_name, exc)

        return signals
