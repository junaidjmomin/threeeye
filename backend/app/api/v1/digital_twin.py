"""
Digital Twin — FastAPI Router.

Exposes the vendor dependency graph and blast radius simulation
endpoints. No database dependency — runs entirely on the in-memory
NetworkX graph built from mock_vendor_network.json.

Endpoints:
  GET /api/v1/digital-twin/vendors         — list vendor nodes (for dropdown)
  GET /api/v1/digital-twin/graph           — full graph for D3 visualization
  GET /api/v1/digital-twin/simulate/{id}   — run blast radius simulation
"""

from fastapi import APIRouter, Depends, HTTPException, status

from app.core.dependencies import get_current_user
from app.models.user import User
from services.digital_twin.schemas import GraphResponse, NodeResponse, SimulationResult
from services.digital_twin.simulation_service import (
    get_graph,
    get_vendors_list,
    simulate_vendor_failure,
)

router = APIRouter()


@router.get(
    "/vendors",
    response_model=list[NodeResponse],
    summary="List all vendor nodes in the dependency graph",
    description=(
        "Returns all nodes of type 'vendor' available for simulation. "
        "Used to populate the vendor selector dropdown in the Digital Twin UI."
    ),
)
async def list_digital_twin_vendors(_user: User = Depends(get_current_user)):
    """
    Sample response:
    [
      {"id": "acme_payments", "name": "Acme Payments Ltd.", "type": "vendor",
       "criticality": 0.92, "risk_band": "critical", "category": "Payment Processing"},
      ...
    ]
    """
    return get_vendors_list()


@router.get(
    "/graph",
    response_model=GraphResponse,
    summary="Full dependency graph for D3 force-directed visualization",
    description=(
        "Returns all nodes (vendors, banking services, infrastructure, regulatory dependencies) "
        "and directed weighted edges. Consumed by the D3 graph component."
    ),
)
async def get_dependency_graph(_user: User = Depends(get_current_user)):
    """
    Sample response:
    {
      "nodes": [{"id": "acme_payments", "name": "Acme Payments Ltd.", ...}],
      "edges": [{"source": "acme_payments", "target": "upi_gateway", "weight": 0.95, "type": "direct"}]
    }
    """
    data = get_graph()
    return GraphResponse(
        nodes=[NodeResponse(**n) for n in data["nodes"]],
        edges=data["edges"],
    )


@router.get(
    "/simulate/{vendor_id}",
    response_model=SimulationResult,
    summary="Run blast radius simulation for a vendor failure event",
    description=(
        "Simulates what happens when the specified vendor experiences a failure, "
        "compromise, outage, or regulatory action. Returns impacted systems, "
        "downstream vendors, regulatory exposure, and operational degradation estimate."
    ),
)
async def simulate_failure(vendor_id: str, _user: User = Depends(get_current_user)):
    """
    Sample response:
    {
      "vendor": "Acme Payments Ltd.",
      "vendor_id": "acme_payments",
      "blast_radius": "HIGH",
      "criticality_score": 87,
      "impacted_systems": ["UPI Gateway", "Fraud Detection Engine", "KYC Verification APIs"],
      "downstream_vendors": ["DataBridge Analytics"],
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
    try:
        result = simulate_vendor_failure(vendor_id)
        return result
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e),
        )
