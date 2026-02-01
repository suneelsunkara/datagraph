from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Dict, Iterable, List, Optional, Set, Tuple


def _norm(s: Any) -> str:
    if s is None:
        return ""
    out = str(s).strip().strip('"').strip("'").strip()
    return out.lower()


def _safe_list(v: Any) -> List[Any]:
    return v if isinstance(v, list) else []


def _extract_nodes_edges(payload: Dict[str, Any]) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """
    Normalizes different result shapes into (nodes, edges).

    Supported shapes:
    - { "details": { "nodes": [...], "edges": [...] } }
    - { "nodes": [...], "edges": [...] }    (Databricks catalog result style)
    - { "details": { ... }, "nodes": <count>, "edges": <count> } (ignore counts)
    """
    if not isinstance(payload, dict):
        return [], []

    details = payload.get("details")
    if isinstance(details, dict):
        nodes = _safe_list(details.get("nodes"))
        edges = _safe_list(details.get("edges"))
        if nodes or edges:
            return nodes, edges

    nodes = _safe_list(payload.get("nodes"))
    edges = _safe_list(payload.get("edges"))
    return nodes, edges


def _node_key(node: Dict[str, Any]) -> str:
    # Prefer fully-qualified id if present, else name.
    return _norm(node.get("id") or node.get("name") or "")


def _node_type(node: Dict[str, Any]) -> str:
    return _norm(node.get("type") or "unknown") or "unknown"


def _edge_key(edge: Dict[str, Any]) -> str:
    # Use from/to/type as a signature.
    return f"{_norm(edge.get('from'))}→{_norm(edge.get('to'))}→{_norm(edge.get('type') or 'unknown')}"


def _edge_type(edge: Dict[str, Any]) -> str:
    return _norm(edge.get("type") or "unknown") or "unknown"


@dataclass(frozen=True)
class ScoreConfig:
    # Weighted overall score: 100 * (w_objects * f1_objects + w_deps * f1_deps)
    w_objects: float = 0.6
    w_dependencies: float = 0.4
    pass_score_threshold: float = 80.0
    # Guardrails: often you want to fail if recall is very low even if precision is high.
    min_object_recall: float = 0.7
    min_dependency_recall: float = 0.6


def _prf(tp: int, fp: int, fn: int) -> Dict[str, float]:
    precision = (tp / (tp + fp)) if (tp + fp) > 0 else (1.0 if (tp + fn) == 0 else 0.0)
    recall = (tp / (tp + fn)) if (tp + fn) > 0 else 1.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0
    return {"precision": precision, "recall": recall, "f1": f1}


def evaluate_extraction(
    *,
    ground_truth: Dict[str, Any],
    detected: Dict[str, Any],
    config: Optional[ScoreConfig] = None,
) -> Dict[str, Any]:
    """
    Compare an extraction result with ground truth.

    Returns a dict suitable to render an evaluation suite UI:
    - object/dependency TP/FP/FN
    - missed/extra lists
    - F1-based weighted overall score + pass/fail
    - breakdowns by node type and edge type
    """
    cfg = config or ScoreConfig()

    gt_nodes, gt_edges = _extract_nodes_edges(ground_truth)
    det_nodes, det_edges = _extract_nodes_edges(detected)

    gt_node_by_key: Dict[str, Dict[str, Any]] = {k: n for n in gt_nodes if (k := _node_key(n))}
    det_node_by_key: Dict[str, Dict[str, Any]] = {k: n for n in det_nodes if (k := _node_key(n))}

    gt_edge_by_key: Dict[str, Dict[str, Any]] = {k: e for e in gt_edges if (k := _edge_key(e))}
    det_edge_by_key: Dict[str, Dict[str, Any]] = {k: e for e in det_edges if (k := _edge_key(e))}

    gt_node_keys: Set[str] = set(gt_node_by_key.keys())
    det_node_keys: Set[str] = set(det_node_by_key.keys())
    gt_edge_keys: Set[str] = set(gt_edge_by_key.keys())
    det_edge_keys: Set[str] = set(det_edge_by_key.keys())

    node_tp_keys = gt_node_keys & det_node_keys
    node_fn_keys = gt_node_keys - det_node_keys
    node_fp_keys = det_node_keys - gt_node_keys

    edge_tp_keys = gt_edge_keys & det_edge_keys
    edge_fn_keys = gt_edge_keys - det_edge_keys
    edge_fp_keys = det_edge_keys - gt_edge_keys

    obj_prf = _prf(len(node_tp_keys), len(node_fp_keys), len(node_fn_keys))
    dep_prf = _prf(len(edge_tp_keys), len(edge_fp_keys), len(edge_fn_keys))

    overall_score = 100.0 * (cfg.w_objects * obj_prf["f1"] + cfg.w_dependencies * dep_prf["f1"])
    passed = (
        overall_score >= cfg.pass_score_threshold
        and obj_prf["recall"] >= cfg.min_object_recall
        and dep_prf["recall"] >= cfg.min_dependency_recall
    )

    def _node_brief(n: Dict[str, Any]) -> Dict[str, Any]:
        return {"id": n.get("id") or n.get("name"), "type": n.get("type") or "unknown"}

    def _edge_brief(e: Dict[str, Any]) -> Dict[str, Any]:
        return {"from": e.get("from"), "to": e.get("to"), "type": e.get("type") or "unknown"}

    missed_objects = [_node_brief(gt_node_by_key[k]) for k in sorted(node_fn_keys)]
    extra_objects = [_node_brief(det_node_by_key[k]) for k in sorted(node_fp_keys)]
    missed_dependencies = [_edge_brief(gt_edge_by_key[k]) for k in sorted(edge_fn_keys)]
    extra_dependencies = [_edge_brief(det_edge_by_key[k]) for k in sorted(edge_fp_keys)]

    # Breakdown by node type
    node_types: Set[str] = set(_node_type(n) for n in gt_nodes) | set(_node_type(n) for n in det_nodes)
    by_node_type: Dict[str, Any] = {}
    for t in sorted(node_types):
        gt_t = {k for k, n in gt_node_by_key.items() if _node_type(n) == t}
        det_t = {k for k, n in det_node_by_key.items() if _node_type(n) == t}
        tp = len(gt_t & det_t)
        fn = len(gt_t - det_t)
        fp = len(det_t - gt_t)
        by_node_type[t] = {
            "tp": tp,
            "fp": fp,
            "fn": fn,
            **_prf(tp, fp, fn),
            "expected": len(gt_t),
            "detected": len(det_t),
        }

    # Breakdown by edge type
    edge_types: Set[str] = set(_edge_type(e) for e in gt_edges) | set(_edge_type(e) for e in det_edges)
    by_edge_type: Dict[str, Any] = {}
    for t in sorted(edge_types):
        gt_t = {k for k, e in gt_edge_by_key.items() if _edge_type(e) == t}
        det_t = {k for k, e in det_edge_by_key.items() if _edge_type(e) == t}
        tp = len(gt_t & det_t)
        fn = len(gt_t - det_t)
        fp = len(det_t - gt_t)
        by_edge_type[t] = {
            "tp": tp,
            "fp": fp,
            "fn": fn,
            **_prf(tp, fp, fn),
            "expected": len(gt_t),
            "detected": len(det_t),
        }

    return {
        "objects": {
            "tp": len(node_tp_keys),
            "fp": len(node_fp_keys),
            "fn": len(node_fn_keys),
            "expected": len(gt_node_keys),
            "detected": len(det_node_keys),
            **obj_prf,
        },
        "dependencies": {
            "tp": len(edge_tp_keys),
            "fp": len(edge_fp_keys),
            "fn": len(edge_fn_keys),
            "expected": len(gt_edge_keys),
            "detected": len(det_edge_keys),
            **dep_prf,
        },
        "overall": {
            "score": round(overall_score, 2),
            "pass": passed,
            "config": {
                "w_objects": cfg.w_objects,
                "w_dependencies": cfg.w_dependencies,
                "pass_score_threshold": cfg.pass_score_threshold,
                "min_object_recall": cfg.min_object_recall,
                "min_dependency_recall": cfg.min_dependency_recall,
            },
        },
        "missed": {
            "objects": missed_objects,
            "dependencies": missed_dependencies,
        },
        "extra": {
            "objects": extra_objects,
            "dependencies": extra_dependencies,
        },
        "by_node_type": by_node_type,
        "by_edge_type": by_edge_type,
    }

