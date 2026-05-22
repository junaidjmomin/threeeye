"""
Recommendation Engine — Phase 1 of Third Eye architecture alignment.

Generates structured mitigation recommendations from parsed signals + vendor context.

Flow:
  signal + vendor_data + rule_results
    → [LLM if API key available] or [Heuristic fallback]
    → Recommendation (mitigation_steps, escalation, narratives, reasoning)

The heuristic fallback produces high-quality, context-aware recommendations
without any LLM dependency — ensuring demo reliability.
"""
from __future__ import annotations

import logging
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Optional

from services.llm.prompt_templates import (
    CERT_IN_NARRATIVES,
    DPDP_NARRATIVES,
    ESCALATION_USER_TEMPLATE,
    HEURISTIC_ESCALATION_MAP,
    HEURISTIC_MITIGATION_STEPS,
    RBI_NARRATIVES,
    RECOMMENDATION_SYSTEM_PROMPT,
    RECOMMENDATION_USER_TEMPLATE,
)

logger = logging.getLogger(__name__)


@dataclass
class Recommendation:
    """Structured recommendation output from the AI orchestration layer."""

    signal_type: str
    dimension: str
    vendor_name: str
    vendor_id: str

    # Core output
    mitigation_steps: list[str] = field(default_factory=list)
    escalation_target: str = "Vendor Risk Team"
    secondary_escalation: Optional[str] = None
    urgency: str = "WITHIN_24H"  # IMMEDIATE | WITHIN_6H | WITHIN_24H | WITHIN_7D
    sla_hours: int = 24

    # Regulatory narratives
    cert_in_narrative: str = ""
    dpdp_impact: str = ""
    rbi_exposure: str = ""

    # AI reasoning
    reasoning: str = ""
    confidence: float = 0.75
    generated_by: str = "heuristic"  # "heuristic" | "llm"
    generated_at: str = field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )

    # Derived flags
    regulatory_clock_started: bool = False

    def to_dict(self) -> dict:
        return {
            "signal_type": self.signal_type,
            "dimension": self.dimension,
            "vendor_name": self.vendor_name,
            "vendor_id": self.vendor_id,
            "mitigation_steps": self.mitigation_steps,
            "escalation_target": self.escalation_target,
            "secondary_escalation": self.secondary_escalation,
            "urgency": self.urgency,
            "sla_hours": self.sla_hours,
            "cert_in_narrative": self.cert_in_narrative,
            "dpdp_impact": self.dpdp_impact,
            "rbi_exposure": self.rbi_exposure,
            "reasoning": self.reasoning,
            "confidence": self.confidence,
            "generated_by": self.generated_by,
            "generated_at": self.generated_at,
            "regulatory_clock_started": self.regulatory_clock_started,
        }


# ---------------------------------------------------------------------------
# Heuristic Recommendation Generator (zero LLM)
# ---------------------------------------------------------------------------

def _get_cert_in_narrative(signal_type: str, urgency: str) -> str:
    """Select the correct CERT-In narrative based on urgency level."""
    if urgency == "IMMEDIATE" or signal_type in ("CRITICAL_BREACH", "CERT_IN_ADVISORY"):
        return CERT_IN_NARRATIVES["IMMEDIATE"]
    if urgency == "WITHIN_6H" or signal_type == "DATA_LEAK":
        return CERT_IN_NARRATIVES["WITHIN_6H"]
    return CERT_IN_NARRATIVES["LOW"]


def _get_dpdp_impact(signal_type: str, risk_band: str, dimension: str) -> str:
    """Assess DPDP exposure level."""
    high_types = {"CRITICAL_BREACH", "DATA_LEAK"}
    medium_types = {"CERT_IN_ADVISORY", "REGULATORY_ACTION", "OPERATIONAL_FAILURE"}

    if signal_type in high_types:
        return DPDP_NARRATIVES["HIGH"]
    if signal_type in medium_types or risk_band in ("critical", "high"):
        return DPDP_NARRATIVES["MEDIUM"]
    if dimension in ("dataPrivacy", "cybersecurity"):
        return DPDP_NARRATIVES["MEDIUM"]
    return DPDP_NARRATIVES["LOW"]


def _get_rbi_exposure(tier: str, risk_band: str, signal_type: str) -> str:
    """Assess RBI IT Outsourcing exposure level."""
    if tier == "material" and risk_band == "critical":
        return RBI_NARRATIVES["CRITICAL"]
    if tier == "material" or risk_band in ("critical", "high"):
        return RBI_NARRATIVES["HIGH"]
    if tier == "significant":
        return RBI_NARRATIVES["MEDIUM"]
    return RBI_NARRATIVES["LOW"]


def _build_reasoning(
    vendor_name: str,
    signal_type: str,
    dimension: str,
    severity: int,
    risk_band: str,
    rule_triggers: list[str],
) -> str:
    """Generate a plain-English reasoning narrative."""
    dimension_labels = {
        "cybersecurity": "Cybersecurity Posture",
        "regulatory": "Regulatory Compliance",
        "operational": "Operational Resilience",
        "newsLegal": "Negative News & Legal",
        "financialHealth": "Financial Health",
        "dataPrivacy": "Data Privacy Posture",
        "concentration": "Concentration Risk",
        "esg": "ESG Risk",
        "fourthParty": "Fourth-Party Exposure",
    }
    dim_label = dimension_labels.get(dimension, dimension)

    signal_descriptions = {
        "CRITICAL_BREACH": "a critical cybersecurity breach",
        "DATA_LEAK": "a data leak / credential exposure event",
        "REGULATORY_ACTION": "a regulatory enforcement action",
        "OPERATIONAL_FAILURE": "an operational failure / SLA breach",
        "FINANCIAL_DISTRESS": "financial distress signals",
        "NEGATIVE_NEWS": "negative news and reputational risk signals",
        "CERT_IN_ADVISORY": "a CERT-In cybersecurity advisory",
        "MCA_ANOMALY": "MCA21 filing anomalies indicating financial stress",
        "FOURTH_PARTY_RISK": "fourth-party / supply chain risk exposure",
        "UNKNOWN": "an unclassified risk signal",
    }
    signal_desc = signal_descriptions.get(signal_type, signal_type)

    rule_text = ""
    if rule_triggers:
        rule_text = f" Rule engine triggered: {', '.join(rule_triggers[:3])}."

    return (
        f"Third Eye detected {signal_desc} affecting {vendor_name}'s {dim_label} dimension "
        f"with severity {severity}/10. The vendor's current risk band is {risk_band.upper()}."
        f"{rule_text} "
        f"This recommendation is generated to ensure the bank meets its obligations under "
        f"RBI IT Outsourcing Directions 2023, CERT-In Directions, and the DPDP Act 2023."
    )


def generate_recommendation_heuristic(
    vendor_id: str,
    vendor_name: str,
    tier: str,
    composite_score: int,
    risk_band: str,
    signal_type: str,
    dimension: str,
    severity: int,
    summary: str,
    regulatory_flag: Optional[str],
    rule_triggers: list[str],
) -> Recommendation:
    """
    Generate a fully structured Recommendation using heuristic rules only.
    No LLM dependency — works with zero API keys.
    """
    # Get escalation routing
    escalation = HEURISTIC_ESCALATION_MAP.get(
        signal_type,
        HEURISTIC_ESCALATION_MAP["UNKNOWN"],
    )

    # Get mitigation steps (signal-type-specific)
    steps = HEURISTIC_MITIGATION_STEPS.get(
        signal_type,
        HEURISTIC_MITIGATION_STEPS["UNKNOWN"],
    )

    urgency = escalation["urgency"]
    regulatory_clock = escalation["regulatory_clock"]

    # Enrich reasoning with summary context
    reasoning = _build_reasoning(
        vendor_name=vendor_name,
        signal_type=signal_type,
        dimension=dimension,
        severity=severity,
        risk_band=risk_band,
        rule_triggers=rule_triggers,
    )

    # Adjust confidence based on severity + dimension match
    confidence = 0.75
    if severity >= 8:
        confidence = 0.90
    elif severity <= 3:
        confidence = 0.55

    return Recommendation(
        signal_type=signal_type,
        dimension=dimension,
        vendor_name=vendor_name,
        vendor_id=vendor_id,
        mitigation_steps=steps,
        escalation_target=escalation["primary"],
        secondary_escalation=escalation.get("secondary"),
        urgency=urgency,
        sla_hours=escalation["sla_hours"],
        cert_in_narrative=_get_cert_in_narrative(signal_type, urgency),
        dpdp_impact=_get_dpdp_impact(signal_type, risk_band, dimension),
        rbi_exposure=_get_rbi_exposure(tier, risk_band, signal_type),
        reasoning=reasoning,
        confidence=confidence,
        generated_by="heuristic",
        regulatory_clock_started=regulatory_clock,
    )


# ---------------------------------------------------------------------------
# LLM-Enhanced Recommendation Generator
# ---------------------------------------------------------------------------

async def generate_recommendation_llm(
    vendor_id: str,
    vendor_name: str,
    tier: str,
    composite_score: int,
    risk_band: str,
    signal_type: str,
    dimension: str,
    severity: int,
    summary: str,
    regulatory_flag: Optional[str],
    rule_triggers: list[str],
    vendor_scores: dict,
) -> Optional[Recommendation]:
    """
    Attempt LLM-enhanced recommendation.
    Returns None if no API key configured or if LLM call fails.
    Caller should fall back to heuristic version on None return.
    """
    try:
        from app.core.config import settings
        from app.engine.llm.provider import get_provider_from_settings

        # Check if any LLM key is actually set
        has_anthropic = bool(getattr(settings, "ANTHROPIC_API_KEY", ""))
        has_openai = bool(getattr(settings, "OPENAI_API_KEY", ""))
        has_azure = bool(getattr(settings, "AZURE_OPENAI_API_KEY", ""))

        if not (has_anthropic or has_openai or has_azure):
            logger.debug("No LLM API key configured — using heuristic fallback")
            return None

        provider = get_provider_from_settings()

        user_prompt = RECOMMENDATION_USER_TEMPLATE.format(
            vendor_name=vendor_name,
            tier=tier,
            composite_score=composite_score,
            risk_band=risk_band,
            signal_type=signal_type,
            dimension=dimension,
            severity=severity,
            summary=summary,
            regulatory_flag=regulatory_flag or "None",
            score_cybersecurity=vendor_scores.get("cybersecurity", "N/A"),
            score_regulatory=vendor_scores.get("regulatory", "N/A"),
            score_operational=vendor_scores.get("operational", "N/A"),
            score_financial_health=vendor_scores.get("financialHealth", "N/A"),
            score_data_privacy=vendor_scores.get("dataPrivacy", "N/A"),
            rule_triggers=", ".join(rule_triggers) if rule_triggers else "None",
        )

        data = await provider.complete_json(RECOMMENDATION_SYSTEM_PROMPT, user_prompt)

        urgency = data.get("urgency", "WITHIN_24H")
        escalation_map = HEURISTIC_ESCALATION_MAP.get(signal_type, {})

        return Recommendation(
            signal_type=signal_type,
            dimension=dimension,
            vendor_name=vendor_name,
            vendor_id=vendor_id,
            mitigation_steps=data.get("mitigation_steps", []),
            escalation_target=data.get("escalation_target", "Vendor Risk Team"),
            secondary_escalation=None,
            urgency=urgency,
            sla_hours=escalation_map.get("sla_hours", 24),
            cert_in_narrative=data.get("cert_in_narrative", ""),
            dpdp_impact=data.get("dpdp_impact", ""),
            rbi_exposure=data.get("rbi_exposure", ""),
            reasoning=data.get("reasoning", ""),
            confidence=float(data.get("confidence", 0.85)),
            generated_by="llm",
            regulatory_clock_started=urgency in ("IMMEDIATE", "WITHIN_6H"),
        )

    except Exception as exc:
        logger.warning("LLM recommendation generation failed (%s) — using heuristic", exc)
        return None


# ---------------------------------------------------------------------------
# Main Entry Point
# ---------------------------------------------------------------------------

async def generate_recommendation(
    vendor_id: str,
    vendor_name: str,
    tier: str,
    composite_score: int,
    risk_band: str,
    signal_type: str,
    dimension: str,
    severity: int,
    summary: str,
    regulatory_flag: Optional[str] = None,
    rule_triggers: Optional[list[str]] = None,
    vendor_scores: Optional[dict] = None,
) -> Recommendation:
    """
    Primary entry point for recommendation generation.

    Tries LLM first (if API key available), falls back to heuristic.
    Guaranteed to return a valid Recommendation regardless of LLM availability.
    """
    rule_triggers = rule_triggers or []
    vendor_scores = vendor_scores or {}

    # Attempt LLM-enhanced recommendation
    llm_rec = await generate_recommendation_llm(
        vendor_id=vendor_id,
        vendor_name=vendor_name,
        tier=tier,
        composite_score=composite_score,
        risk_band=risk_band,
        signal_type=signal_type,
        dimension=dimension,
        severity=severity,
        summary=summary,
        regulatory_flag=regulatory_flag,
        rule_triggers=rule_triggers,
        vendor_scores=vendor_scores,
    )
    if llm_rec is not None:
        return llm_rec

    # Heuristic fallback — always succeeds
    return generate_recommendation_heuristic(
        vendor_id=vendor_id,
        vendor_name=vendor_name,
        tier=tier,
        composite_score=composite_score,
        risk_band=risk_band,
        signal_type=signal_type,
        dimension=dimension,
        severity=severity,
        summary=summary,
        regulatory_flag=regulatory_flag,
        rule_triggers=rule_triggers,
    )
