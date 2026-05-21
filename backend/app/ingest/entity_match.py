"""Match external text to vendor entities."""
from __future__ import annotations

from app.ingest.entity_context import VendorEntityRecord


def match_vendor_in_text(text: str, entities: list[VendorEntityRecord]) -> str | None:
    """Return display_name of best-matching vendor, or None."""
    lower = text.lower()
    best: tuple[int, str] | None = None

    for entity in entities:
        for term in entity.match_terms:
            if len(term) < 4:
                continue
            if term in lower:
                score = len(term)
                if best is None or score > best[0]:
                    best = (score, entity.display_name)

    return best[1] if best else None


def match_vendor_id_in_text(text: str, entities: list[VendorEntityRecord]) -> str | None:
    """Return vendor_id of best-matching vendor, or None."""
    lower = text.lower()
    best: tuple[int, str] | None = None

    for entity in entities:
        for term in entity.match_terms:
            if len(term) < 4:
                continue
            if term in lower:
                score = len(term)
                if best is None or score > best[0]:
                    best = (score, entity.vendor_id)

    return best[1] if best else None


def match_cve_to_vendor(
    desc_text: str,
    cve_id: str,
    entities: list[VendorEntityRecord],
) -> str | None:
    """Return display_name for CVE text match."""
    return match_vendor_in_text(f"{cve_id} {desc_text}", entities)
