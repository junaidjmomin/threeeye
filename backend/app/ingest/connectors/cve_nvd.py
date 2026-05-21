"""NVD/CVE connector — polls NIST NVD REST API v2.0 for recent CVEs."""
from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

from app.ingest.connectors.base import BaseConnector, RawSignal
from app.ingest.entity_context import VendorEntityRecord
from app.ingest.entity_match import match_cve_to_vendor
from app.ingest.http_client import fetch_json

logger = logging.getLogger(__name__)

NVD_API_URL = "https://services.nvd.nist.gov/rest/json/cves/2.0"


class CVENVDConnector(BaseConnector):
    source_name = "cve_nvd"
    _rate_limit_seconds = 3600.0

    async def fetch(self, entities: list[VendorEntityRecord]) -> list[RawSignal]:
        now = datetime.now(timezone.utc)
        since = now - timedelta(hours=24)
        headers = {"apiKey": self.api_key} if self.api_key else {}

        try:
            data = await fetch_json(
                NVD_API_URL,
                params={
                    "pubStartDate": since.strftime("%Y-%m-%dT%H:%M:%S.000"),
                    "pubEndDate": now.strftime("%Y-%m-%dT%H:%M:%S.000"),
                    "resultsPerPage": 50,
                },
                headers=headers,
                timeout=30,
            )
        except Exception as exc:
            logger.error("NVD API error: %s", exc)
            return []

        all_keywords: set[str] = set()
        for entity in entities:
            for term in entity.match_terms:
                if len(term) >= 4:
                    all_keywords.add(term)

        signals: list[RawSignal] = []
        for vuln in data.get("vulnerabilities", []):
            cve = vuln.get("cve", {})
            cve_id = cve.get("id", "")
            descriptions = cve.get("descriptions", [])
            desc_text = next((d["value"] for d in descriptions if d.get("lang") == "en"), "")

            desc_lower = desc_text.lower()
            matched_keyword = next((k for k in all_keywords if k in desc_lower), None)
            if not matched_keyword and not any(
                match_cve_to_vendor(desc_text, cve_id, [e]) for e in entities
            ):
                continue

            metrics = cve.get("metrics", {})
            cvss_score = 5.0
            for key in ("cvssMetricV31", "cvssMetricV30", "cvssMetricV2"):
                entries = metrics.get(key, [])
                if entries:
                    cvss_score = entries[0].get("cvssData", {}).get("baseScore", 5.0)
                    break

            vendor_hint = match_cve_to_vendor(desc_text, cve_id, entities)
            text = f"CVE: {cve_id}. {desc_text} CVSS: {cvss_score}"
            signals.append(RawSignal(
                source=self.source_name,
                raw_text=text,
                url=f"https://nvd.nist.gov/vuln/detail/{cve_id}",
                published_at=now,
                vendor_hint=vendor_hint,
                extra={"cve_id": cve_id, "cvss_score": cvss_score, "matched_keyword": matched_keyword},
            ))

        return signals
