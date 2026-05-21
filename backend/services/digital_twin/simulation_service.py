"""
Digital Twin — Simulation Service.

Thin orchestration layer between the API router and the
blast radius engine. Handles error translation and response wrapping.
"""

from services.digital_twin.blast_radius_engine import run_blast_radius_simulation
from services.digital_twin.dependency_graph import (
    get_all_vendors,
    get_full_graph_data,
)
from services.digital_twin.schemas import SimulationResult


def get_vendors_list() -> list[dict]:
    """Return all vendor nodes for the UI dropdown selector."""
    return get_all_vendors()


def get_graph() -> dict:
    """Return full graph data (nodes + edges) for D3 visualization."""
    return get_full_graph_data()


def simulate_vendor_failure(vendor_id: str) -> SimulationResult:
    """
    Run the blast radius simulation for a given vendor.

    Args:
        vendor_id: Graph node ID (e.g. 'acme_payments')

    Returns:
        SimulationResult with full blast radius analysis

    Raises:
        ValueError: propagated from blast_radius_engine if vendor unknown
    """
    return run_blast_radius_simulation(vendor_id)
