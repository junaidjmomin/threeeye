"""
Digital Twin — Blast Radius Engine.

Given a failed vendor node, performs BFS propagation through the
dependency graph to calculate which systems are impacted and how
severely. Returns a structured SimulationResult.

Severity Scoring:
  - Weighted sum of impacted nodes' criticality values
  - Normalized to 0-100 for the criticality_score field
  - Blast radius band: LOW (<25), MEDIUM (25-49), HIGH (50-74), CRITICAL (75+)
"""

from datetime import datetime, timezone
from typing import Any

import networkx as nx

from services.digital_twin.dependency_graph import build_graph, get_node_meta
from services.digital_twin.schemas import RegulatoryExposure, SimulationResult


# Severity thresholds (0-100 criticality_score scale)
_SEVERITY_BANDS = [
    (75, "CRITICAL"),
    (50, "HIGH"),
    (25, "MEDIUM"),
    (0,  "LOW"),
]


def _classify_severity(score: float) -> str:
    """Map a 0-100 criticality score to a severity band label."""
    for threshold, label in _SEVERITY_BANDS:
        if score >= threshold:
            return label
    return "LOW"


def _assess_regulatory_exposure(
    impacted_ids: set[str],
    node_meta: dict[str, dict],
) -> RegulatoryExposure:
    """
    Determine regulatory impact based on which node types are affected.

    Rules (banking compliance logic):
    - CERT-In risk is HIGH if any cybersecurity-adjacent nodes are impacted
    - DPDP impact is MEDIUM+ if data/KYC nodes are impacted
    - RBI reporting risk is HIGH if core banking or infrastructure is affected
    """
    cert_in_risk = "LOW"
    dpdp_impact = "LOW"
    rbi_risk = "LOW"

    # Keywords in category that trigger each regulatory concern
    cert_in_triggers = {"cybersecurity", "security", "cloud", "infrastructure"}
    dpdp_triggers = {"kyc", "data", "analytics", "privacy"}
    rbi_triggers = {"core banking", "payment rail", "cloud provider", "data layer"}

    for node_id in impacted_ids:
        meta = node_meta.get(node_id, {})
        category = meta.get("category", "").lower()
        node_type = meta.get("type", "")

        # CERT-In: any cyber/infra impact triggers HIGH
        if any(t in category for t in cert_in_triggers) or node_type == "infrastructure":
            cert_in_risk = "HIGH"

        # DPDP: data/KYC impact → MEDIUM at minimum
        if any(t in category for t in dpdp_triggers):
            dpdp_impact = "HIGH" if "kyc" in category else "MEDIUM"

        # RBI: core banking / payment rail / infra impact → HIGH
        if any(t in category for t in rbi_triggers) or node_type == "banking_service":
            rbi_risk = "HIGH"

    # Upgrade CERT-In risk if regulatory dependency node is in blast radius
    if "certin_clock" in impacted_ids:
        cert_in_risk = "CRITICAL"

    return RegulatoryExposure(
        cert_in_risk=cert_in_risk,
        dpdp_impact=dpdp_impact,
        rbi_reporting_risk=rbi_risk,
    )


def _estimate_degradation(impacted_ids: set[str], node_meta: dict[str, dict]) -> str:
    """
    Estimate operational degradation as a percentage.
    Calculated as the average criticality of impacted nodes × 100,
    clamped to 10-95% for demo realism.
    """
    if not impacted_ids:
        return "0%"

    total_criticality = sum(
        node_meta.get(nid, {}).get("criticality", 0.5)
        for nid in impacted_ids
    )
    avg = total_criticality / len(impacted_ids)
    # Scale and clamp: higher impacted node criticality = higher degradation
    degradation = int(min(95, max(10, avg * 60 + len(impacted_ids) * 2)))
    return f"{degradation}%"


def run_blast_radius_simulation(vendor_id: str) -> SimulationResult:
    """
    Main simulation entry point.

    1. Validates the vendor node exists
    2. BFS-traverses all reachable downstream nodes from the failed vendor
    3. Classifies each impacted node by type
    4. Computes criticality score, severity band, regulatory exposure
    5. Returns a fully structured SimulationResult

    Args:
        vendor_id: The ID of the vendor experiencing failure

    Returns:
        SimulationResult with complete blast radius analysis

    Raises:
        ValueError: If vendor_id does not exist in the graph
    """
    G, node_meta = build_graph()

    # Validate vendor exists in graph
    if vendor_id not in G:
        raise ValueError(f"Vendor '{vendor_id}' not found in dependency graph")

    vendor_node = node_meta[vendor_id]
    if vendor_node["type"] != "vendor":
        raise ValueError(f"Node '{vendor_id}' is not a vendor node")

    # BFS traversal — find all reachable nodes from this vendor
    # (directed: only follow outgoing edges — "what does this vendor affect?")
    reachable: set[str] = set(nx.descendants(G, vendor_id))

    # Track propagation depth (max shortest path length to any impacted node)
    max_hops = 0
    if reachable:
        lengths = nx.single_source_shortest_path_length(G, vendor_id)
        max_hops = max(
            (dist for node, dist in lengths.items() if node in reachable),
            default=0,
        )

    # Categorise impacted nodes
    impacted_systems: list[str] = []
    impacted_system_ids: list[str] = []
    downstream_vendors: list[str] = []
    downstream_vendor_ids: list[str] = []

    for node_id in reachable:
        meta = node_meta.get(node_id, {})
        name = meta.get("name", node_id)
        ntype = meta.get("type", "")

        if ntype in ("banking_service", "infrastructure", "regulatory_dependency"):
            impacted_systems.append(name)
            impacted_system_ids.append(node_id)
        elif ntype == "vendor":
            downstream_vendors.append(name)
            downstream_vendor_ids.append(node_id)

    # Calculate weighted criticality score (0-100)
    all_impacted_ids = reachable | {vendor_id}
    weighted_sum = sum(
        node_meta.get(nid, {}).get("criticality", 0.5)
        for nid in all_impacted_ids
    )
    # Normalise: divide by max possible (all nodes at criticality=1.0)
    max_possible = len(node_meta)
    criticality_score = int(min(100, (weighted_sum / max_possible) * 100 * 2.5))

    # Determine blast radius severity label
    blast_radius = _classify_severity(criticality_score)

    # Assess regulatory exposure
    regulatory_exposure = _assess_regulatory_exposure(reachable, node_meta)

    # Estimate operational degradation
    estimated_degradation = _estimate_degradation(reachable, node_meta)

    return SimulationResult(
        vendor=vendor_node["name"],
        vendor_id=vendor_id,
        blast_radius=blast_radius,
        criticality_score=criticality_score,
        impacted_systems=impacted_systems,
        impacted_system_ids=impacted_system_ids,
        downstream_vendors=downstream_vendors,
        downstream_vendor_ids=downstream_vendor_ids,
        regulatory_exposure=regulatory_exposure,
        estimated_operational_degradation=estimated_degradation,
        propagation_hops=max_hops,
        total_nodes_affected=len(reachable),
        simulation_timestamp=datetime.now(timezone.utc).isoformat(),
    )
