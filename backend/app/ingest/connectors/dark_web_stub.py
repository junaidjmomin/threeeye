"""Dark web connector — stub."""
from __future__ import annotations

import logging

from app.ingest.connectors.base import BaseConnector, RawSignal
from app.ingest.entity_context import VendorEntityRecord

logger = logging.getLogger(__name__)


class DarkWebConnector(BaseConnector):
    source_name = "dark_web"

    async def fetch(self, entities: list[VendorEntityRecord]) -> list[RawSignal]:
        logger.debug("Dark web connector: stub — no integration configured")
        return []
