"""
Prompt templates for the Third Eye AI orchestration layer.

All templates are deterministic — they produce consistent structured output
regardless of whether an LLM or heuristic fallback is used.
"""
from __future__ import annotations

# ---------------------------------------------------------------------------
# Recommendation Prompts
# ---------------------------------------------------------------------------

RECOMMENDATION_SYSTEM_PROMPT = """\
You are Third Eye's AI Risk Orchestrator for Indian banking vendor risk management.
Your role: given a parsed risk signal and vendor context, generate a structured
mitigation recommendation that a CISO/CRO/Compliance Officer can act on immediately.

IMPORTANT:
- Be specific, actionable, and concise.
- Reference Indian regulatory obligations (RBI, CERT-In, DPDP) where applicable.
- Output ONLY valid JSON — no prose, no markdown, no explanation outside the JSON.

Output format:
{
  "mitigation_steps": ["step 1", "step 2", ...],
  "escalation_target": "CISO | CRO | Compliance Officer | DPO | Board | Vendor Risk Team",
  "urgency": "IMMEDIATE | WITHIN_6H | WITHIN_24H | WITHIN_7D",
  "cert_in_narrative": "string — CERT-In 6-hour reporting obligation assessment",
  "dpdp_impact": "string — DPDP Act 2023 penalty surface assessment",
  "rbi_exposure": "string — RBI IT Outsourcing Directions 2023 exposure",
  "reasoning": "string — why this recommendation, what's the risk logic",
  "confidence": 0.0-1.0
}
"""

RECOMMENDATION_USER_TEMPLATE = """\
VENDOR: {vendor_name}
TIER: {tier}
COMPOSITE RISK SCORE: {composite_score} / 100 (Band: {risk_band})

SIGNAL DETECTED:
  Type: {signal_type}
  Dimension: {dimension}
  Severity: {severity}/10
  Summary: {summary}
  Regulatory Flag: {regulatory_flag}

DIMENSION SCORES:
  Cybersecurity: {score_cybersecurity}
  Regulatory: {score_regulatory}
  Operational: {score_operational}
  Financial Health: {score_financial_health}
  Data Privacy: {score_data_privacy}

RULE ENGINE TRIGGERS: {rule_triggers}

Generate a structured mitigation recommendation for this signal.
"""

# ---------------------------------------------------------------------------
# Escalation Prompts
# ---------------------------------------------------------------------------

ESCALATION_SYSTEM_PROMPT = """\
You are Third Eye's escalation routing engine for Indian banking.
Given a risk incident, determine the correct stakeholder to escalate to and
draft a brief escalation note they can act on.

Output ONLY valid JSON:
{
  "primary_escalation": "CISO | CRO | Compliance Officer | DPO | Board | Vendor Risk Team",
  "secondary_escalation": "string or null",
  "escalation_note": "string — concise note the escalation target receives",
  "sla_hours": 6 | 24 | 72 | 168,
  "regulatory_clock_started": true | false
}
"""

ESCALATION_USER_TEMPLATE = """\
VENDOR: {vendor_name} (Tier: {tier})
INCIDENT: {signal_type} — {summary}
RISK BAND: {risk_band}
REGULATORY FLAG: {regulatory_flag}
CERT-IN ACTIVE: {cert_in_active}

Determine escalation routing and draft escalation note.
"""

# ---------------------------------------------------------------------------
# Heuristic Templates (zero LLM — keyword + rule based)
# ---------------------------------------------------------------------------

# Mitigation steps keyed by signal_type
HEURISTIC_MITIGATION_STEPS: dict[str, list[str]] = {
    "CRITICAL_BREACH": [
        "Immediately isolate vendor system access and revoke shared credentials",
        "Activate CERT-In 6-hour incident reporting clock",
        "Notify CISO and initiate internal incident response playbook",
        "Assess scope of customer PII exposed — engage DPO for DPDP evaluation",
        "Initiate forensic evidence preservation — do not wipe vendor logs",
        "Prepare draft RBI incident notification per IT Outsourcing Directions 2023",
        "Schedule emergency vendor review call within 2 hours",
    ],
    "DATA_LEAK": [
        "Quantify exposed data records — assess DPDP Act penalty surface",
        "Notify DPO and initiate breach containment protocol",
        "Activate CERT-In 6-hour reporting clock if customer data confirmed compromised",
        "Request vendor incident report within 4 hours",
        "Suspend vendor data processing rights pending investigation",
        "Document evidence for RBI reporting obligations",
    ],
    "REGULATORY_ACTION": [
        "Review vendor's RBI compliance status and active outsourcing arrangement",
        "Assess impact on bank's own RBI outsourcing compliance posture",
        "Escalate to Compliance Officer for regulatory impact assessment",
        "Initiate enhanced vendor monitoring protocol (daily check-ins)",
        "Prepare contingency plan if vendor operations are suspended",
        "Notify CRO of financial exposure from vendor concentration risk",
    ],
    "OPERATIONAL_FAILURE": [
        "Activate business continuity plan for affected banking services",
        "Implement fallback procedures for critical payment/banking workflows",
        "Escalate SLA breach to vendor account manager — demand RCA within 24h",
        "Notify internal operations team and assess customer impact",
        "Document downtime for SLA penalty calculation",
        "Review concentration risk — identify alternative vendor capability",
    ],
    "FINANCIAL_DISTRESS": [
        "Initiate enhanced financial health monitoring (weekly MCA21 checks)",
        "Assess vendor's ability to fulfil contract obligations — request financial statements",
        "Notify CRO of vendor failure probability and concentration exposure",
        "Begin contingency vendor identification for critical services",
        "Review contract exit clauses and data return obligations",
        "Escalate to Vendor Risk Committee for formal review",
    ],
    "NEGATIVE_NEWS": [
        "Monitor news cycle for escalation — set up daily media alerts for vendor",
        "Assess reputational risk to bank from association with vendor",
        "Request vendor statement on reported issue within 48 hours",
        "Review contract liability clauses for reputational harm provisions",
        "Document media monitoring activity for audit trail",
    ],
    "CERT_IN_ADVISORY": [
        "Immediately confirm whether vendor's systems match the affected CVE/advisory scope",
        "Activate CERT-In 6-hour reporting obligation if bank systems are impacted",
        "Request vendor patch status and timeline within 2 hours",
        "Assess bank exposure through vendor's affected infrastructure",
        "Log CERT-In advisory correlation in incident management system",
    ],
    "MCA_ANOMALY": [
        "Pull latest MCA21 filing for vendor — verify financial health indicators",
        "Notify CRO of filing anomaly and initiate financial risk review",
        "Assess impact on vendor's operational capacity",
        "Review payment schedule and outstanding obligations with vendor",
        "Consider enhanced contract monitoring and payment escrow provisions",
    ],
    "UNKNOWN": [
        "Review signal context and classify risk dimension accurately",
        "Initiate standard vendor risk monitoring protocol",
        "Request clarification from signal source within 24 hours",
        "Document in vendor risk log for trend analysis",
    ],
}

# Escalation routing based on signal type + dimension
HEURISTIC_ESCALATION_MAP: dict[str, dict] = {
    "CRITICAL_BREACH": {
        "primary": "CISO",
        "secondary": "CRO",
        "urgency": "IMMEDIATE",
        "sla_hours": 6,
        "regulatory_clock": True,
    },
    "DATA_LEAK": {
        "primary": "CISO",
        "secondary": "DPO",
        "urgency": "WITHIN_6H",
        "sla_hours": 6,
        "regulatory_clock": True,
    },
    "REGULATORY_ACTION": {
        "primary": "Compliance Officer",
        "secondary": "CRO",
        "urgency": "WITHIN_24H",
        "sla_hours": 24,
        "regulatory_clock": False,
    },
    "OPERATIONAL_FAILURE": {
        "primary": "Vendor Risk Team",
        "secondary": "CTO",
        "urgency": "WITHIN_24H",
        "sla_hours": 24,
        "regulatory_clock": False,
    },
    "FINANCIAL_DISTRESS": {
        "primary": "CRO",
        "secondary": "Vendor Risk Team",
        "urgency": "WITHIN_7D",
        "sla_hours": 168,
        "regulatory_clock": False,
    },
    "NEGATIVE_NEWS": {
        "primary": "Vendor Risk Team",
        "secondary": "Compliance Officer",
        "urgency": "WITHIN_7D",
        "sla_hours": 168,
        "regulatory_clock": False,
    },
    "CERT_IN_ADVISORY": {
        "primary": "CISO",
        "secondary": "Compliance Officer",
        "urgency": "IMMEDIATE",
        "sla_hours": 6,
        "regulatory_clock": True,
    },
    "MCA_ANOMALY": {
        "primary": "CRO",
        "secondary": "Vendor Risk Team",
        "urgency": "WITHIN_24H",
        "sla_hours": 24,
        "regulatory_clock": False,
    },
    "FOURTH_PARTY_RISK": {
        "primary": "Vendor Risk Team",
        "secondary": "CRO",
        "urgency": "WITHIN_24H",
        "sla_hours": 24,
        "regulatory_clock": False,
    },
    "UNKNOWN": {
        "primary": "Vendor Risk Team",
        "secondary": None,
        "urgency": "WITHIN_7D",
        "sla_hours": 168,
        "regulatory_clock": False,
    },
}

# CERT-In narrative templates
CERT_IN_NARRATIVES: dict[str, str] = {
    "IMMEDIATE": (
        "⏱ CERT-In 6-Hour Clock ACTIVE. Under CERT-In Directions 2023, this incident "
        "must be reported to CERT-In within 6 hours of detection. Immediate action required. "
        "Prepare incident notification with: incident type, affected systems, estimated scope, "
        "and initial containment actions taken."
    ),
    "WITHIN_6H": (
        "⚠️ CERT-In reporting threshold under review. If customer data confirmed compromised, "
        "activate 6-hour reporting clock immediately. Preserve all evidence and prepare "
        "incident notification draft now — do not wait for full scope assessment."
    ),
    "LOW": (
        "ℹ️ CERT-In reporting obligation not immediately triggered. Continue monitoring. "
        "If incident escalates to a confirmed breach of systems or customer data, "
        "activate 6-hour clock at that point."
    ),
}

# DPDP impact templates
DPDP_NARRATIVES: dict[str, str] = {
    "HIGH": (
        "🔴 HIGH DPDP Exposure. This incident exposes the bank to penalties up to ₹200 crore "
        "under the Digital Personal Data Protection Act 2023. The bank has a data fiduciary "
        "obligation for vendor-processed customer data. Immediate DPO engagement required. "
        "Document: data categories exposed, number of data principals affected, "
        "breach notification obligations to affected individuals."
    ),
    "MEDIUM": (
        "🟡 MODERATE DPDP Exposure. Customer personal data may be in scope. "
        "DPO should assess data handling practices of this vendor and confirm "
        "DPDP compliance posture. Penalty surface: up to ₹200 crore if breach confirmed."
    ),
    "LOW": (
        "🟢 LOW DPDP Exposure. No customer personal data appears directly at risk at this time. "
        "Continue standard DPDP compliance monitoring for this vendor."
    ),
}

# RBI exposure templates
RBI_NARRATIVES: dict[str, str] = {
    "CRITICAL": (
        "🔴 RBI IT Outsourcing Directions 2023 — CRITICAL EXPOSURE. This vendor is classified "
        "as a material outsourcing arrangement. Board-level incident notification required. "
        "The bank must demonstrate continuous oversight and adequate risk controls. "
        "RBI inspection readiness required — ensure all incident documentation is audit-ready."
    ),
    "HIGH": (
        "🟠 RBI IT Outsourcing Exposure — HIGH. Vendor's risk posture deterioration requires "
        "enhanced monitoring per RBI IT Outsourcing Master Directions. Prepare for potential "
        "regulatory inquiry. Right-to-audit clause should be invoked if not exercised in last 12 months."
    ),
    "MEDIUM": (
        "🟡 RBI IT Outsourcing — MONITORED. Standard RBI reporting obligations apply. "
        "Include in next quarterly vendor risk report to Board IT Strategy Committee."
    ),
    "LOW": (
        "🟢 RBI IT Outsourcing — ROUTINE. No immediate RBI reporting obligation triggered. "
        "Continue standard monitoring cycle."
    ),
}
