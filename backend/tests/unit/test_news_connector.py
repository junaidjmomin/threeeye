"""News connector unit test with mocked HTTP (no live network)."""
from datetime import datetime, timezone
from email.utils import format_datetime

import pytest

from app.ingest.connectors.news_feed import NewsFeedConnector
from app.ingest.entity_context import VendorEntityRecord

SAMPLE_RSS = """<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <item>
      <title>Acme Payments breach investigation</title>
      <description>RBI reviewing payment switch operator after cyber incident</description>
      <link>https://example.com/news/1</link>
      <pubDate>{pub_date}</pubDate>
    </item>
  </channel>
</rss>"""


@pytest.mark.asyncio
async def test_news_feed_google_rss_mocked(monkeypatch):
    entity = VendorEntityRecord(
        vendor_id="v001",
        display_name="Acme Payments Ltd.",
        legal_name="Acme Payments Limited",
        domain="acmepayments.in",
    )
    pub = format_datetime(datetime.now(timezone.utc))
    rss_body = SAMPLE_RSS.format(pub_date=pub)

    async def mock_fetch_text(url, **kwargs):
        assert "news.google.com" in url
        return rss_body

    monkeypatch.setattr("app.ingest.connectors.news_feed.fetch_text", mock_fetch_text)

    connector = NewsFeedConnector()
    signals = await connector.fetch([entity])

    assert len(signals) >= 1
    assert signals[0].vendor_hint == "Acme Payments Ltd."
    assert "breach" in signals[0].raw_text.lower()
    assert signals[0].source == "news_feed"
