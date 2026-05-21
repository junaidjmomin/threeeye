"""MCA21 connector — Ministry of Corporate Affairs company filings."""
from __future__ import annotations

import logging
from datetime import datetime, timezone

from app.ingest.connectors.base import BaseConnector, RawSignal
from app.ingest.entity_context import VendorEntityRecord
from app.ingest.http_client import fetch_text

logger = logging.getLogger(__name__)

MCA21_SEARCH_URL = "https://www.mca.gov.in/mcafoportal/showCheckCompanyName.do"


class MCA21Connector(BaseConnector):
    source_name = "mca21"
    _rate_limit_seconds = 7200.0

    async def fetch(self, entities: list[VendorEntityRecord]) -> list[RawSignal]:
        signals: list[RawSignal] = []
        for entity in entities[:15]:
            result = await self._check_company(entity)
            if result:
                signals.append(result)
        return signals

    async def _check_company(self, entity: VendorEntityRecord) -> RawSignal | None:
        company_name = entity.legal_name or entity.display_name
        try:
            body = await fetch_text(
                MCA21_SEARCH_URL,
                params={"companyName": company_name},
                timeout=15,
            )
            lower = body.lower()
            if "overdue" in lower or "defaulter" in lower or "strike off" in lower:
                return RawSignal(
                    source=self.source_name,
                    raw_text=(
                        f"MCA21 filing anomaly detected for {entity.display_name} "
                        f"({company_name}): potential overdue or defaulter status."
                    ),
                    published_at=datetime.now(timezone.utc),
                    vendor_hint=entity.display_name,
                    extra={"signal_type": "MCA_ANOMALY", "cin": entity.cin},
                )
        except Exception as exc:
            logger.debug("MCA21 check failed for %s: %s", company_name, exc)
        return None
