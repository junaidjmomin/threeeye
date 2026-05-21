"""Shodan connector — open ports/services per vendor domain."""
from __future__ import annotations

import logging
from datetime import datetime, timezone

from app.ingest.connectors.base import BaseConnector, RawSignal
from app.ingest.entity_context import VendorEntityRecord
from app.ingest.http_client import fetch_json

logger = logging.getLogger(__name__)

SHODAN_SEARCH_URL = "https://api.shodan.io/shodan/host/search"

HIGH_RISK_PORTS = {
    21: "FTP", 23: "Telnet", 445: "SMB", 3389: "RDP",
    5900: "VNC", 1433: "MSSQL", 3306: "MySQL", 6379: "Redis",
    27017: "MongoDB", 9200: "Elasticsearch",
}


class ShodanConnector(BaseConnector):
    source_name = "shodan"
    _rate_limit_seconds = 21600.0

    async def fetch(self, entities: list[VendorEntityRecord]) -> list[RawSignal]:
        if not self.api_key:
            logger.info("Shodan connector: no API key configured — skipping")
            return []

        signals: list[RawSignal] = []

        for entity in entities[:20]:
            if not entity.domain:
                logger.debug("Shodan: no domain for %s — skipping", entity.display_name)
                continue

            query = f"hostname:{entity.domain}"
            try:
                data = await fetch_json(
                    SHODAN_SEARCH_URL,
                    params={"key": self.api_key, "query": query, "minify": "true"},
                    timeout=15,
                )
            except Exception as exc:
                logger.debug("Shodan error for %s: %s", entity.domain, exc)
                continue

            matches = data.get("matches", [])
            open_risk_ports: list[str] = []
            for match in matches:
                port = match.get("port", 0)
                if port in HIGH_RISK_PORTS:
                    open_risk_ports.append(f"{port}/{HIGH_RISK_PORTS[port]}")

            if open_risk_ports:
                unique_ports = list(set(open_risk_ports))
                text = (
                    f"Shodan scan: {entity.display_name} ({entity.domain}) has "
                    f"{len(matches)} exposed services. "
                    f"High-risk open ports: {', '.join(unique_ports)}."
                )
                signals.append(RawSignal(
                    source=self.source_name,
                    raw_text=text,
                    published_at=datetime.now(timezone.utc),
                    vendor_hint=entity.display_name,
                    extra={"open_ports": unique_ports, "domain": entity.domain},
                ))

        return signals
