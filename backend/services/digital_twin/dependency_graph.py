"""
Digital Twin — Dependency Graph Builder.

Loads the mock vendor network JSON and constructs a NetworkX
directed graph for blast radius simulation queries.

Node types:
  - vendor              : Third-party vendor entity
  - banking_service     : Internal banking system/service
  - infrastructure      : Cloud/infra component
  - regulatory_dependency: Regulatory obligation (CERT-In, RBI, DPDP)
"""

import json
import os
from functools import lru_cache
from typing import Any

import networkx as nx

# Path to the mock network definition (same directory as this file)
_NETWORK_JSON = os.path.join(os.path.dirname(__file__), "mock_vendor_network.json")


@lru_cache(maxsize=1)
def build_graph() -> tuple[nx.DiGraph, dict[str, dict]]:
    """
    Build and cache the directed weighted dependency graph.
    Returns (graph, node_metadata_dict).
    Cache is populated once per process — perfect for demo usage.
    """
    with open(_NETWORK_JSON, "r") as f:
        data = json.load(f)

    G = nx.DiGraph()

    # Add all nodes with their metadata as attributes
    node_meta: dict[str, dict[str, Any]] = {}
    for node in data["nodes"]:
        G.add_node(
            node["id"],
            name=node["name"],
            type=node["type"],
            criticality=node["criticality"],
            risk_band=node["risk_band"],
            category=node["category"],
        )
        node_meta[node["id"]] = node

    # Add all directed edges with weight and relationship type
    for edge in data["edges"]:
        G.add_edge(
            edge["source"],
            edge["target"],
            weight=edge["weight"],
            type=edge["type"],
        )

    return G, node_meta


def get_graph() -> nx.DiGraph:
    """Returns the cached directed graph."""
    G, _ = build_graph()
    return G


def get_node_meta() -> dict[str, dict]:
    """Returns the node metadata dictionary."""
    _, meta = build_graph()
    return meta


def get_all_vendors() -> list[dict]:
    """Returns all nodes of type 'vendor' for the dropdown selector."""
    _, meta = build_graph()
    return [
        node for node in meta.values()
        if node["type"] == "vendor"
    ]


def get_full_graph_data() -> dict:
    """
    Returns the full graph as nodes + edges lists — used by the
    frontend D3 force-directed visualization.
    """
    G, meta = build_graph()
    return {
        "nodes": list(meta.values()),
        "edges": [
            {
                "source": u,
                "target": v,
                "weight": d.get("weight", 0.5),
                "type": d.get("type", "direct"),
            }
            for u, v, d in G.edges(data=True)
        ],
    }
