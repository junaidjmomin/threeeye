"""
Assignment Engine — determines which stakeholder owns an incident.

Rule-based routing: signal_type + dimension + risk_band → stakeholder.
No LLM required. Deterministic for RBI audit defensibility.

README reference:
  ALERT — Routed to correct stakeholder based on risk type + severity
  (CISO for cyber, Compliance for regulatory, CRO for financial)
"""
from __future__ import annotations

from dataclasses import dataclass


@dataclass
class Assignment:
    assigned_to: str
    assigned_role: str
    priority: str           # critical | high | medium | low
    due_hours: int          # hours until SLA deadline


# Primary routing table: signal_type → stakeholder
_SIGNAL_TYPE_ROUTING: dict[str, tuple[str, str]] = {
    "CRITICAL_BREACH":    ("CISO Queue",              "CISO"),
    "DATA_LEAK":          ("CISO Queue",              "CISO"),
    "CERT_IN_ADVISORY":   ("CISO Queue",              "CISO"),
    "REGULATORY_ACTION":  ("Compliance Officer",      "Compliance"),
    "MCA_ANOMALY":        ("Chief Risk Officer",      "CRO"),
    "FINANCIAL_DISTRESS": ("Chief Risk Officer",      "CRO"),
    "OPERATIONAL_FAILURE":("Vendor Risk Team",        "Vendor Risk"),
    "NEGATIVE_NEWS":      ("Vendor Risk Team",        "Vendor Risk"),
    "FOURTH_PARTY_RISK":  ("Vendor Risk Team",        "Vendor Risk"),
    "UNKNOWN":            ("Vendor Risk Team",        "Vendor Risk"),
}

# Dimension fallback routing when signal_type is UNKNOWN
_DIMENSION_ROUTING: dict[str, tuple[str, str]] = {
    "cybersecurity":    ("CISO Queue",          "CISO"),
    "dataPrivacy":      ("DPO",                 "DPO"),
    "regulatory":       ("Compliance Officer",  "Compliance"),
    "financialHealth":  ("Chief Risk Officer",  "CRO"),
    "concentration":    ("Chief Risk Officer",  "CRO"),
    "operational":      ("Vendor Risk Team",    "Vendor Risk"),
    "newsLegal":        ("Vendor Risk Team",    "Vendor Risk"),
    "esg":              ("Vendor Risk Team",    "Vendor Risk"),
    "fourthParty":      ("Vendor Risk Team",    "Vendor Risk"),
}

# Due hours by urgency/risk band
_DUE_HOURS: dict[str, int] = {
    "critical": 6,
    "high":     24,
    "watch":    72,
    "stable":   168,
}

_PRIORITY_MAP: dict[str, str] = {
    "critical": "critical",
    "high":     "high",
    "watch":    "medium",
    "stable":   "low",
}


def assign_incident(
    signal_type: str,
    dimension: str,
    risk_band: str,
) -> Assignment:
    """
    Determine the correct stakeholder and SLA for an incident.

    Priority order:
      1. signal_type routing (most specific)
      2. dimension routing (fallback)
      3. Vendor Risk Team (catch-all)
    """
    # Primary: signal type
    if signal_type in _SIGNAL_TYPE_ROUTING:
        assignee, role = _SIGNAL_TYPE_ROUTING[signal_type]
    elif dimension in _DIMENSION_ROUTING:
        # Secondary: dimension
        assignee, role = _DIMENSION_ROUTING[dimension]
    else:
        assignee, role = "Vendor Risk Team", "Vendor Risk"

    priority = _PRIORITY_MAP.get(risk_band, "medium")
    due_hours = _DUE_HOURS.get(risk_band, 72)

    return Assignment(
        assigned_to=assignee,
        assigned_role=role,
        priority=priority,
        due_hours=due_hours,
    )
