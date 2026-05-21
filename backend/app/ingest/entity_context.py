"""Vendor entity records used by ingestion connectors."""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class VendorEntityRecord:
    vendor_id: str
    display_name: str
    legal_name: str
    aliases: tuple[str, ...] = ()
    domain: str | None = None
    cin: str | None = None
    product_keywords: tuple[str, ...] = ()

    @property
    def search_names(self) -> tuple[str, ...]:
        seen: set[str] = set()
        names: list[str] = []
        for name in (self.legal_name, self.display_name, *self.aliases):
            key = name.strip().lower()
            if key and key not in seen:
                seen.add(key)
                names.append(name.strip())
        return tuple(sorted(names, key=len, reverse=True))

    @property
    def match_terms(self) -> tuple[str, ...]:
        terms: list[str] = []
        for name in self.search_names:
            terms.append(name.lower())
            short = name.lower().replace(" ltd.", "").replace(" ltd", "").replace(" limited", "")
            if len(short) >= 4:
                terms.append(short.strip())
        for kw in self.product_keywords:
            if kw.strip():
                terms.append(kw.strip().lower())
        if self.domain:
            terms.append(self.domain.lower())
            base = self.domain.split(".")[0]
            if len(base) >= 4:
                terms.append(base.lower())
        return tuple(dict.fromkeys(terms))
