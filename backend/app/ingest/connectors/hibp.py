"""HaveIBeenPwned connector — checks credential leaks by vendor domain."""
from __future__ import annotations

import logging
from datetime import datetime, timezone

from app.ingest.connectors.base import BaseConnector, RawSignal
from app.ingest.entity_context import VendorEntityRecord
from app.ingest.http_client import fetch_json

logger = logging.getLogger(__name__)

HIBP_BREACHES_URL = "https://haveibeenpwned.com/api/v3/breaches"


class HIBPConnector(BaseConnector):
    source_name = "hibp"
    _rate_limit_seconds = 86400.0

    async def fetch(self, entities: list[VendorEntityRecord]) -> list[RawSignal]:
        if not self.api_key:
            logger.info("HIBP connector: no API key configured — skipping")
            return []

        try:
            all_breaches: list[dict] = await fetch_json(
                HIBP_BREACHES_URL,
                headers={
                    "hibp-api-key": self.api_key,
                    "user-agent": "ThirdEye-Risk-Platform/1.0",
                },
                timeout=15,
            )
        except Exception as exc:
            logger.error("HIBP API error: %s", exc)
            return []

        signals: list[RawSignal] = []
        for entity in entities:
            if not entity.domain:
                continue
            domain_lower = entity.domain.lower()
            matching = [
                b for b in all_breaches
                if domain_lower in (b.get("Domain") or "").lower()
            ]

            for breach in matching:
                data_classes = ", ".join(breach.get("DataClasses", []))
                pwn_count = breach.get("PwnCount", 0)
                breach_date = breach.get("BreachDate", "unknown")
                text = (
                    f"HIBP credential leak: {entity.display_name} breach "
                    f"'{breach.get('Name')}' on {breach_date}. "
                    f"{pwn_count:,} accounts compromised. Data: {data_classes}."
                )
                signals.append(RawSignal(
                    source=self.source_name,
                    raw_text=text,
                    url=f"https://haveibeenpwned.com/PwnedWebsites#{breach.get('Name', '')}",
                    published_at=datetime.now(timezone.utc),
                    vendor_hint=entity.display_name,
                    extra={"breach_name": breach.get("Name"), "domain": entity.domain},
                ))

        return signals
