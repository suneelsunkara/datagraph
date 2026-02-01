from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any, Dict, Iterable, List, Optional, Set, Tuple

from api.scripts.dependency_types_config import VALID_EDGE_TYPES, VALID_NODE_TYPES


def _norm(s: Any) -> str:
    return str(s).lower().strip() if s is not None else ""


def _extract_nodes_edges(payload: Dict[str, Any]) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    if not isinstance(payload, dict):
        return [], []
    details = payload.get("details")
    if isinstance(details, dict):
        nodes = details.get("nodes")
        edges = details.get("edges")
        if isinstance(nodes, list) and isinstance(edges, list):
            return nodes, edges
    nodes = payload.get("nodes")
    edges = payload.get("edges")
    return (nodes if isinstance(nodes, list) else [], edges if isinstance(edges, list) else [])


def _detected_type_counts_from_extraction(extraction_json: Dict[str, Any]) -> Dict[str, Any]:
    nodes, edges = _extract_nodes_edges(extraction_json)
    node_counts: Dict[str, int] = {}
    edge_counts: Dict[str, int] = {}
    for n in nodes:
        t = _norm(n.get("type") or "unknown") or "unknown"
        node_counts[t] = node_counts.get(t, 0) + 1
    for e in edges:
        t = _norm(e.get("type") or "unknown") or "unknown"
        edge_counts[t] = edge_counts.get(t, 0) + 1
    return {"node_type_counts": node_counts, "edge_type_counts": edge_counts}

def extract_detected_types(extraction_json: Dict[str, Any]) -> Dict[str, Set[str]]:
    counts = _detected_type_counts_from_extraction(extraction_json)
    return {
        "node_types": set(counts.get("node_type_counts", {}).keys()),
        "edge_types": set(counts.get("edge_type_counts", {}).keys()),
    }


@dataclass(frozen=True)
class TypeCoverageConfig:
    """
    Some types are defined globally but not emitted as nodes by current extractors
    (e.g., foreign_key is emitted as an edge). Exclude these from node coverage.
    """

    excluded_node_types: Set[str] = frozenset({"foreign_key"})


def _compile_patterns() -> Dict[str, re.Pattern]:
    # NOTE: These are heuristic patterns for "exists in input".
    # They should be treated as best-effort and improved over time per dialect.
    return {
        # Nodes (objects)
        "table": re.compile(r"\bCREATE\s+TABLE\b", re.IGNORECASE),
        "view": re.compile(r"\bCREATE\s+(?:OR\s+REPLACE\s+)?VIEW\b", re.IGNORECASE),
        "materialized_view": re.compile(r"\bCREATE\s+MATERIALIZED\s+VIEW\b", re.IGNORECASE),
        "function": re.compile(r"\bCREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\b", re.IGNORECASE),
        "procedure": re.compile(r"\bCREATE\s+(?:OR\s+REPLACE\s+)?PROCEDURE\b", re.IGNORECASE),
        "trigger": re.compile(r"\bCREATE\s+(?:OR\s+REPLACE\s+)?TRIGGER\b", re.IGNORECASE),
        "cte": re.compile(r"\bWITH\s+[A-Za-z_][A-Za-z0-9_]*\s+AS\s*\(", re.IGNORECASE),
        "temp_table": re.compile(
            r"\bCREATE\s+(?:GLOBAL\s+TEMPORARY|TEMP(?:ORARY)?)\s+TABLE\b|\bINTO\s+#\w+\b",
            re.IGNORECASE,
        ),
        "index": re.compile(r"\bCREATE\s+(?:UNIQUE\s+)?INDEX\b", re.IGNORECASE),
        "sequence": re.compile(r"\bCREATE\s+SEQUENCE\b", re.IGNORECASE),
        "user_defined_type": re.compile(r"\bCREATE\s+TYPE\b", re.IGNORECASE),
        # Edges (relationships)
        "foreign_key": re.compile(r"\bFOREIGN\s+KEY\b|\bREFERENCES\b", re.IGNORECASE),
        "view_dependency": re.compile(r"\bCREATE\s+(?:OR\s+REPLACE\s+)?VIEW\b[\s\S]{0,2000}\bFROM\b", re.IGNORECASE),
        "cte_dependency": re.compile(r"\bWITH\b[\s\S]{0,2000}\bAS\s*\([\s\S]{0,2000}\bFROM\b", re.IGNORECASE),
        "view_uses_cte": re.compile(r"\bCREATE\s+(?:OR\s+REPLACE\s+)?VIEW\b[\s\S]{0,2000}\bWITH\b", re.IGNORECASE),
        "function_dependency": re.compile(r"\bCREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\b[\s\S]{0,2500}\bFROM\b", re.IGNORECASE),
        "procedure_dependency": re.compile(r"\bCREATE\s+(?:OR\s+REPLACE\s+)?PROCEDURE\b[\s\S]{0,2500}\bFROM\b", re.IGNORECASE),
        "mview_dependency": re.compile(r"\bCREATE\s+MATERIALIZED\s+VIEW\b[\s\S]{0,2500}\bFROM\b", re.IGNORECASE),
        "subquery_dependency": re.compile(r"\bSELECT\b[\s\S]{0,4000}\(\s*SELECT\b", re.IGNORECASE),
        "correlated_subquery": re.compile(r"\bSELECT\b[\s\S]{0,4000}\(\s*SELECT\b[\s\S]{0,4000}\bWHERE\b", re.IGNORECASE),
    }


_PATTERNS = _compile_patterns()


def scan_sql_for_type_presence(sql_texts: Iterable[str], cfg: Optional[TypeCoverageConfig] = None) -> Dict[str, Set[str]]:
    config = cfg or TypeCoverageConfig()
    node_types_present: Set[str] = set()
    edge_types_present: Set[str] = set()

    for txt in sql_texts:
        if not txt:
            continue
        for t in VALID_NODE_TYPES:
            if t in config.excluded_node_types:
                continue
            p = _PATTERNS.get(t)
            if p and p.search(txt):
                node_types_present.add(t)
        for t in VALID_EDGE_TYPES:
            p = _PATTERNS.get(t)
            if p and p.search(txt):
                edge_types_present.add(t)

    return {"node_types_present": node_types_present, "edge_types_present": edge_types_present}


def compute_type_coverage(
    *,
    sql_texts: Iterable[str],
    extraction_json: Dict[str, Any],
    cfg: Optional[TypeCoverageConfig] = None,
) -> Dict[str, Any]:
    config = cfg or TypeCoverageConfig()
    presence = scan_sql_for_type_presence(sql_texts, cfg=config)
    detected_counts = _detected_type_counts_from_extraction(extraction_json)

    detected_node_types = set(detected_counts["node_type_counts"].keys())
    detected_edge_types = set(detected_counts["edge_type_counts"].keys())

    node_types_expected = set(presence["node_types_present"])
    edge_types_expected = set(presence["edge_types_present"])

    def _status(expected: bool, detected: bool) -> str:
        if expected and detected:
            return "pass"
        if expected and not detected:
            return "missed"
        if not expected and detected:
            return "extra"
        return "not_exists"

    node_status: Dict[str, str] = {}
    for t in sorted(VALID_NODE_TYPES):
        if t in config.excluded_node_types:
            continue
        node_status[t] = _status(t in node_types_expected, t in detected_node_types)

    edge_status: Dict[str, str] = {}
    for t in sorted(VALID_EDGE_TYPES):
        edge_status[t] = _status(t in edge_types_expected, t in detected_edge_types)

    def _summary(status_map: Dict[str, str]) -> Dict[str, Any]:
        exists = sum(1 for v in status_map.values() if v != "not_exists")
        passed = sum(1 for v in status_map.values() if v == "pass")
        missed = sum(1 for v in status_map.values() if v == "missed")
        extra = sum(1 for v in status_map.values() if v == "extra")
        coverage = (passed / exists) if exists > 0 else None
        return {
            "exists": exists,
            "pass": passed,
            "missed": missed,
            "extra": extra,
            "coverage": coverage,
        }

    return {
        "nodes": {
            "summary": _summary(node_status),
            "status_by_type": node_status,
            "detected_counts_by_type": detected_counts["node_type_counts"],
        },
        "edges": {
            "summary": _summary(edge_status),
            "status_by_type": edge_status,
            "detected_counts_by_type": detected_counts["edge_type_counts"],
        },
    }


def compute_type_coverage_against_expected_types(
    *,
    expected_node_types: Set[str],
    expected_edge_types: Set[str],
    extraction_json: Dict[str, Any],
    cfg: Optional[TypeCoverageConfig] = None,
) -> Dict[str, Any]:
    """
    Baseline-based evaluation.

    expected_*_types are treated as the "ground truth" set of types that should be detected.
    """
    config = cfg or TypeCoverageConfig()
    detected_counts = _detected_type_counts_from_extraction(extraction_json)
    detected_node_types = set(detected_counts["node_type_counts"].keys())
    detected_edge_types = set(detected_counts["edge_type_counts"].keys())

    expected_node_types_norm = {t for t in expected_node_types if t in VALID_NODE_TYPES and t not in config.excluded_node_types}
    expected_edge_types_norm = {t for t in expected_edge_types if t in VALID_EDGE_TYPES}

    def _status(expected: bool, detected: bool) -> str:
        if expected and detected:
            return "pass"
        if expected and not detected:
            return "missed"
        if not expected and detected:
            return "extra"
        return "not_exists"

    node_status: Dict[str, str] = {}
    for t in sorted(VALID_NODE_TYPES):
        if t in config.excluded_node_types:
            continue
        node_status[t] = _status(t in expected_node_types_norm, t in detected_node_types)

    edge_status: Dict[str, str] = {}
    for t in sorted(VALID_EDGE_TYPES):
        edge_status[t] = _status(t in expected_edge_types_norm, t in detected_edge_types)

    def _summary(status_map: Dict[str, str], expected_set: Set[str]) -> Dict[str, Any]:
        expected = len(expected_set)
        passed = sum(1 for k, v in status_map.items() if v == "pass" and k in expected_set)
        missed = sum(1 for k, v in status_map.items() if v == "missed" and k in expected_set)
        extra = sum(1 for v in status_map.values() if v == "extra")
        coverage = (passed / expected) if expected > 0 else None
        return {
            "exists": expected,  # keep field name stable for UI
            "pass": passed,
            "missed": missed,
            "extra": extra,
            "coverage": coverage,
        }

    return {
        "nodes": {
            "summary": _summary(node_status, expected_node_types_norm),
            "status_by_type": node_status,
            "detected_counts_by_type": detected_counts["node_type_counts"],
            "expected_types": sorted(expected_node_types_norm),
        },
        "edges": {
            "summary": _summary(edge_status, expected_edge_types_norm),
            "status_by_type": edge_status,
            "detected_counts_by_type": detected_counts["edge_type_counts"],
            "expected_types": sorted(expected_edge_types_norm),
        },
    }


def compute_type_coverage_custom_universe(
    *,
    universe_node_types: Set[str],
    universe_edge_types: Set[str],
    expected_node_types: Set[str],
    expected_edge_types: Set[str],
    extraction_json: Dict[str, Any],
) -> Dict[str, Any]:
    """
    Like compute_type_coverage_against_expected_types, but does not assume SQL types.
    Useful for Databricks Catalog runs where node types include "volume" and edge types include
    "lineage"/"references".
    """
    detected_counts = _detected_type_counts_from_extraction(extraction_json)
    detected_node_types = set(detected_counts["node_type_counts"].keys())
    detected_edge_types = set(detected_counts["edge_type_counts"].keys())

    expected_node_types_norm = set(expected_node_types) & set(universe_node_types)
    expected_edge_types_norm = set(expected_edge_types) & set(universe_edge_types)

    def _status(expected: bool, detected: bool) -> str:
        if expected and detected:
            return "pass"
        if expected and not detected:
            return "missed"
        if not expected and detected:
            return "extra"
        return "not_exists"

    node_status: Dict[str, str] = {}
    for t in sorted(universe_node_types):
        node_status[t] = _status(t in expected_node_types_norm, t in detected_node_types)

    edge_status: Dict[str, str] = {}
    for t in sorted(universe_edge_types):
        edge_status[t] = _status(t in expected_edge_types_norm, t in detected_edge_types)

    def _summary(status_map: Dict[str, str], expected_set: Set[str]) -> Dict[str, Any]:
        expected = len(expected_set)
        passed = sum(1 for k, v in status_map.items() if v == "pass" and k in expected_set)
        missed = sum(1 for k, v in status_map.items() if v == "missed" and k in expected_set)
        extra = sum(1 for v in status_map.values() if v == "extra")
        coverage = (passed / expected) if expected > 0 else None
        return {"exists": expected, "pass": passed, "missed": missed, "extra": extra, "coverage": coverage}

    return {
        "nodes": {
            "summary": _summary(node_status, expected_node_types_norm),
            "status_by_type": node_status,
            "detected_counts_by_type": detected_counts["node_type_counts"],
            "expected_types": sorted(expected_node_types_norm),
        },
        "edges": {
            "summary": _summary(edge_status, expected_edge_types_norm),
            "status_by_type": edge_status,
            "detected_counts_by_type": detected_counts["edge_type_counts"],
            "expected_types": sorted(expected_edge_types_norm),
        },
    }

