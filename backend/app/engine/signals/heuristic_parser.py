"""Rule-based signal parser — no LLM required."""
from __future__ import annotations

import re

from app.engine.llm.signal_parser import VALID_DIMENSIONS, VALID_SIGNAL_TYPES, ParsedSignal
from app.ingest.normalizer import SOURCE_SIGNAL_TYPE_HINT

_SEVERITY_KEYWORDS = [
    (r"\b(critical|breach|ransomware|enforcement action|unpatched)\b", 9),
    (r"\b(high risk|data leak|credential dump|cve-\d+)\b", 8),
    (r"\b(violation|overdue|defaulter|investigation)\b", 7),
    (r"\b(advisory|warning|degradation|anomaly)\b", 5),
]

_DIMENSION_KEYWORDS: list[tuple[str, str]] = [
    (r"\b(cve|cyber|breach|shodan|cert-in|advisory|ransomware)\b", "cybersecurity"),
    (r"\b(rbi|regulatory|enforcement|compliance|dpdp)\b", "regulatory"),
    (r"\b(sla|operational|outage|downtime)\b", "operational"),
    (r"\b(news|legal|ceo|investigation|fraud)\b", "newsLegal"),
    (r"\b(mca|financial|liquidity|bankruptcy|altman)\b", "financialHealth"),
    (r"\b(privacy|pii|data leak|hibp|credential)\b", "dataPrivacy"),
]


def _infer_severity(text: str) -> int:
    lower = text.lower()
    score = 5
    for pattern, sev in _SEVERITY_KEYWORDS:
        if re.search(pattern, lower):
            score = max(score, sev)
    return min(10, score)


def _infer_dimension(text: str, hint: str) -> str | None:
    lower = text.lower()
    for pattern, dim in _DIMENSION_KEYWORDS:
        if re.search(pattern, lower):
            return dim
    hint_map = {
        "CERT_IN_ADVISORY": "cybersecurity",
        "CRITICAL_BREACH": "cybersecurity",
        "REGULATORY_ACTION": "regulatory",
        "NEGATIVE_NEWS": "newsLegal",
        "MCA_ANOMALY": "financialHealth",
        "DATA_LEAK": "dataPrivacy",
    }
    return hint_map.get(hint)


def _match_vendor(text: str, vendor_names: list[str], vendor_hint: str | None) -> str | None:
    if vendor_hint and vendor_hint in vendor_names:
        return vendor_hint
    lower = text.lower()
    best: tuple[int, str] | None = None
    for name in vendor_names:
        nl = name.lower()
        if nl in lower:
            if best is None or len(nl) > best[0]:
                best = (len(nl), name)
    return best[1] if best else None


def parse_signal_heuristic(
    text: str,
    vendor_names: list[str],
    *,
    source: str = "",
    vendor_hint: str | None = None,
) -> ParsedSignal:
    """Parse raw signal text using keyword rules."""
    hint = SOURCE_SIGNAL_TYPE_HINT.get(source, "UNKNOWN")
    dimension = _infer_dimension(text, hint)
    if dimension not in VALID_DIMENSIONS:
        dimension = "cybersecurity"

    signal_type = hint if hint in VALID_SIGNAL_TYPES else "UNKNOWN"
    vendor = _match_vendor(text, vendor_names, vendor_hint)
    severity = _infer_severity(text)
    confidence = 0.75 if vendor else 0.4

    regulatory = None
    if re.search(r"\b(rbi|cert-in|dpdp)\b", text.lower()):
        regulatory = "RBI" if "rbi" in text.lower() else "CERT-In"

    summary = text[:200].strip()
    if len(text) > 200:
        summary += "..."

    return ParsedSignal(
        vendor_name=vendor,
        dimension=dimension,
        severity=severity,
        signal_type=signal_type,
        regulatory_implication=regulatory,
        confidence=confidence,
        summary=summary,
        raw_text=text,
    )
