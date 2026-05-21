"""
Digital Twin — Pydantic schemas for request/response models.
Keeps API contracts clean and swagger docs accurate.
"""

from typing import Optional
from pydantic import BaseModel


class NodeResponse(BaseModel):
    """A single node in the vendor dependency graph."""
    id: str
    name: str
    type: str          # vendor | banking_service | infrastructure | regulatory_dependency
    criticality: float
    risk_band: str
    category: str


class EdgeResponse(BaseModel):
    """A directed weighted edge between two graph nodes."""
    source: str
    target: str
    weight: float
    type: str          # direct | indirect | regulatory


class GraphResponse(BaseModel):
    """Full graph structure for frontend visualization."""
    nodes: list[NodeResponse]
    edges: list[EdgeResponse]


class RegulatoryExposure(BaseModel):
    """Regulatory impact from the simulated failure."""
    cert_in_risk: str         # LOW | MEDIUM | HIGH | CRITICAL
    dpdp_impact: str          # LOW | MEDIUM | HIGH | CRITICAL
    rbi_reporting_risk: str   # LOW | MEDIUM | HIGH | CRITICAL


class SimulationResult(BaseModel):
    """
    Full blast radius simulation result.

    Example response:
    {
        "vendor": "Acme Payments Ltd.",
        "vendor_id": "acme_payments",
        "blast_radius": "HIGH",
        "criticality_score": 87,
        "impacted_systems": ["UPI Gateway", "Fraud Detection Engine"],
        "impacted_system_ids": ["upi_gateway", "fraud_detection"],
        "downstream_vendors": ["DataBridge Analytics"],
        "downstream_vendor_ids": ["databridge"],
        "regulatory_exposure": {
            "cert_in_risk": "HIGH",
            "dpdp_impact": "MEDIUM",
            "rbi_reporting_risk": "HIGH"
        },
        "estimated_operational_degradation": "42%",
        "propagation_hops": 3,
        "total_nodes_affected": 8
    }
    """
    vendor: str
    vendor_id: str
    blast_radius: str         # LOW | MEDIUM | HIGH | CRITICAL
    criticality_score: int    # 0-100
    impacted_systems: list[str]
    impacted_system_ids: list[str]
    downstream_vendors: list[str]
    downstream_vendor_ids: list[str]
    regulatory_exposure: RegulatoryExposure
    estimated_operational_degradation: str
    propagation_hops: int
    total_nodes_affected: int
    simulation_timestamp: Optional[str] = None
