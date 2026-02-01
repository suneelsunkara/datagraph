from __future__ import annotations

import asyncio
import json
import os
import re
import time
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

import requests
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from api import file_operations as fops
from api.core.config import CONFIG, LOCAL_DATA_PATH, get_databricks_token, get_results_file_path

router = APIRouter()

# ============================================================================
# Offline release dates + recommendation policy (centralized here)
# ============================================================================

# Cache Databricks control-plane listing to avoid repeated calls (used by both UI and evals).
_SERVING_ENDPOINTS_CACHE: dict[str, Any] = {"ts": 0.0, "data": None}
_SERVING_ENDPOINTS_CACHE_TTL_SECONDS = 120.0


def _normalize_state_token(v: Any, *, default: str = "UNKNOWN") -> str:
    """
    Normalize Databricks SDK / REST enum-ish values to stable strings.
    Examples:
    - "READY" -> "READY"
    - ServingEndpointStateReady.READY -> "READY"
    - "READY_STATE_READY" -> "READY"
    """
    if v is None:
        return default
    s = str(v).strip()
    if not s:
        return default
    # Handle enums like "Foo.BAR"
    if "." in s:
        s = s.split(".")[-1]
    s_up = s.upper()
    if s_up in {"READY", "NOT_READY", "UPDATING"}:
        return s_up
    # Heuristics for other variants
    if "NOT" in s_up and "READY" in s_up:
        return "NOT_READY"
    if "READY" in s_up:
        return "READY"
    if "UPDATING" in s_up:
        return "UPDATING"
    return s_up


def _release_info_for_endpoint(endpoint_name: str, served_model_name: str) -> tuple[str | None, str | None]:
    """
    Offline, hardcoded release date mapping for models commonly available in Databricks workspaces.
    Returns (released_at_iso, source_url).
    """
    text = f"{endpoint_name} {served_model_name}".lower().replace(".", "-").replace("/", "-")

    rules: list[tuple[str, tuple[str, str]]] = [
        # ------------------------------------------------------------------
        # OpenAI (public model releases)
        # ------------------------------------------------------------------
        (
            r"\bgpt[-_ ]?5[-_ ]?2\b",
            (
                "2025-12-11",
                "https://www.databricks.com/blog/openai-gpt-52-and-responses-api-databricks-build-trusted-data-aware-agentic-systems",
            ),
        ),
        (r"\bgpt[-_ ]?5[-_ ]?1\b", ("2025-11-13", "https://openai.com/index/gpt-5-1-for-developers/")),
        (r"\bgpt[-_ ]?5[-_ ]?1[-_ ]?codex[-_ ]?max\b", ("2025-11-19", "https://openai.com/index/gpt-5-1-codex-max/")),
        (
            r"\bgpt[-_ ]?5[-_ ]?1[-_ ]?codex[-_ ]?mini\b",
            ("2025-11-13", "https://github.blog/changelog/2025-11-13-openais-gpt-5-1-gpt-5-1-codex-and-gpt-5-1-codex-mini-are-now-in-public-preview-for-github-copilot/"),
        ),
        # Treat GPT-5 + mini/nano as the GPT-5 public launch date.
        (r"\bgpt[-_ ]?5\b", ("2025-08-07", "https://openai.com/index/introducing-gpt-5/")),
        (r"\bgpt[-_ ]?5[-_ ]?mini\b", ("2025-08-07", "https://openai.com/index/introducing-gpt-5/")),
        (r"\bgpt[-_ ]?5[-_ ]?nano\b", ("2025-08-07", "https://openai.com/index/introducing-gpt-5/")),
        (r"\bgpt[-_ ]?oss[-_ ]?120b\b", ("2025-08-05", "https://openai.com/index/introducing-gpt-oss/")),
        (r"\bgpt[-_ ]?oss[-_ ]?20b\b", ("2025-08-05", "https://openai.com/index/introducing-gpt-oss/")),

        # ------------------------------------------------------------------
        # Anthropic
        # ------------------------------------------------------------------
        (r"\bclaude[-_ ]?opus[-_ ]?4[-_ ]?5\b", ("2025-11-24", "https://www.anthropic.com/news/claude-opus-4-5")),
        (r"\bclaude[-_ ]?haiku[-_ ]?4[-_ ]?5\b", ("2025-10-15", "https://www.anthropic.com/news/claude-haiku-4-5")),
        (r"\bclaude[-_ ]?sonnet[-_ ]?4[-_ ]?5\b", ("2025-09-29", "https://www.anthropic.com/news/claude-sonnet-4-5")),
        (r"\bclaude[-_ ]?opus[-_ ]?4[-_ ]?1\b", ("2025-08-05", "https://www.anthropic.com/news/claude-opus-4-1")),
        (r"\bclaude[-_ ]?sonnet[-_ ]?4\b", ("2025-05-22", "https://www.anthropic.com/news/claude-4")),
        (r"\bclaude[-_ ]?3[-_ ]?7[-_ ]?sonnet\b", ("2025-02-24", "https://www.anthropic.com/news/claude-3-7-sonnet")),

        # ------------------------------------------------------------------
        # Meta / Llama
        # ------------------------------------------------------------------
        (r"\bllama[-_ ]?4[-_ ]?maverick\b", ("2025-04-05", "https://ai.meta.com/blog/llama-4-multimodal-intelligence/")),
        (
            r"\bllama[-_ ]?3[-_ ]?3\b.*\b70b\b.*\binstruct\b",
            ("2024-12-06", "https://huggingface.co/meta-llama/Llama-3.3-70B-Instruct"),
        ),
        (
            r"\bllama[-_ ]?3[-_ ]?1\b.*\b405b\b.*\binstruct\b",
            ("2024-07-23", "https://ai.meta.com/blog/meta-llama-3-1/"),
        ),
        (
            r"\bllama[-_ ]?3[-_ ]?1\b.*\b8b\b.*\binstruct\b",
            ("2024-07-23", "https://ai.meta.com/blog/meta-llama-3-1/"),
        ),

        # ------------------------------------------------------------------
        # Google
        # ------------------------------------------------------------------
        (r"\bgemini[-_ ]?2[-_ ]?5[-_ ]?pro\b", ("2025-06-17", "https://blog.google/products/gemini/gemini-2-5-model-family-expands")),
        (r"\bgemini[-_ ]?2[-_ ]?5[-_ ]?flash\b", ("2025-06-17", "https://blog.google/products/gemini/gemini-2-5-model-family-expands")),
        (r"\bgemma[-_ ]?3\b", ("2025-03-12", "https://blog.google/technology/developers/gemma-3/")),

        # ------------------------------------------------------------------
        # Mistral
        # ------------------------------------------------------------------
        (r"\bministral[-_ ]?3[-_ ]?14b\b", ("2025-12-02", "https://docs.mistral.ai/models/ministral-3-14b-25-12")),

        # ------------------------------------------------------------------
        # Embeddings (Hugging Face model pages / commit history)
        # ------------------------------------------------------------------
        (
            r"\bbge[-_ ]?large[-_ ]?en[-_ ]?v1[-_ ]?5\b",
            ("2023-09-12", "https://huggingface.co/BAAI/bge-large-en-v1.5"),
        ),
        (
            r"\bgte[-_ ]?large[-_ ]?en[-_ ]?v1[-_ ]?5\b",
            ("2024-04-20", "https://huggingface.co/Alibaba-NLP/gte-large-en-v1.5/commit/01a3a78edf3b96948f42c8719fca7fb09d9bca5e"),
        ),

        # ------------------------------------------------------------------
        # SQLCoder (Defog) (model card includes update notice)
        # ------------------------------------------------------------------
        (r"\bsqlcoder[-_ ]?7b[-_ ]?2\b", ("2024-02-07", "https://huggingface.co/defog/sqlcoder-7b-2")),
    ]

    for pattern, (dt, src) in rules:
        if re.search(pattern, text):
            return dt, src
    return None, None


def _tokens(s: str | None) -> set[str]:
    parts = re.findall(r"[a-z]+|\d+", str(s or "").lower())
    stop = {"databricks", "serving", "endpoint", "endpoints", "system", "ai", "wrapper", "latest", "vlatest"}
    return {p for p in parts if p and p not in stop}


def _same_model(a: str | None, b: str | None) -> bool:
    ta = _tokens(a)
    tb = _tokens(b)
    if not ta or not tb:
        return False
    inter = len(ta & tb)
    # Use a conservative similarity: Jaccard overlap.
    # This avoids false positives like treating "Llama 3.1 8B" as the same as "Llama 3.3 70B"
    # just because both contain {"llama","3","b","instruct"}.
    union = len(ta | tb)
    denom = max(1, union)
    return (inter / denom) >= 0.8


def _pick_latest(endpoints: list[dict], *, require_vision: bool) -> dict | None:
    candidates = []
    for ep in endpoints:
        if not isinstance(ep, dict):
            continue
        if ep.get("state") != "READY":
            continue
        if not ep.get("is_foundation_model"):
            continue
        if require_vision and not ep.get("supports_vision"):
            continue
        if not ep.get("released_at"):
            continue
        candidates.append(ep)
    if not candidates:
        return None
    candidates.sort(key=lambda e: str(e.get("released_at") or ""), reverse=True)
    return candidates[0]


def suggest_model_upgrade(
    *,
    source_type: str | None,
    missed_objects_count: int,
    missed_dependencies_count: int,
    success_rate: int | None = None,
    success_rate_threshold: int = 80,
    current_model_name: str | None,
    serving_endpoints: list[dict],
    force: bool = False,
    context_reason: str | None = None,
) -> dict | None:
    """
    Unified model-upgrade suggestion logic exposed via /api/databricks/serving-endpoints,
    and reused by other modules (like evaluation suite).

    Policy:
    - Suggest when there are misses, OR when Success Rate is below threshold.
    - Recommend the latest available model (by released_at) among eligible workspace endpoints.
    """
    st = str(source_type or "").lower().strip()
    missed_total = max(0, int(missed_objects_count or 0)) + max(0, int(missed_dependencies_count or 0))
    sr = int(success_rate) if success_rate is not None else None
    low_success = (sr is not None) and (sr < int(success_rate_threshold))
    # Trigger strictly based on: misses OR low success rate.
    # `force` / `context_reason` are kept for backward compatibility, but do not affect triggering.
    if missed_total <= 0 and not low_success:
        return None

    require_vision = st in {"image_sources", "image", "vision"}
    best = _pick_latest(serving_endpoints, require_vision=require_vision)
    if not best and serving_endpoints:
        # Fall back to *any* READY foundation model even if release dates are missing,
        # so the UI doesn't show "—" just because offline release rules are incomplete.
        for ep in serving_endpoints:
            if not isinstance(ep, dict):
                continue
            if ep.get("state") != "READY":
                continue
            if not ep.get("is_foundation_model"):
                continue
            if require_vision and not ep.get("supports_vision"):
                continue
            best = ep
            break
    if not best:
        # Still return a recommendation object when triggered, even if we have no candidates.
        # This avoids empty UI cells for low-success runs.
        if missed_total > 0:
            reason = f"Missed {int(missed_objects_count or 0)} objects and {int(missed_dependencies_count or 0)} dependencies; no alternative model endpoints are available"
        else:
            reason = f"Success Rate {sr}% is below {int(success_rate_threshold)}%; no alternative model endpoints are available"
        return {"model": None, "released_at": None, "reason": reason}

    cur = (current_model_name or "")
    # If we are low-success but already on the newest available model, still return a recommendation
    # so the UI doesn't show "—".
    already_on_best = bool(cur and _same_model(cur, str(best.get("name") or "")))

    if missed_total > 0:
        reason = f"Missed {int(missed_objects_count or 0)} objects and {int(missed_dependencies_count or 0)} dependencies; try the latest available model"
    elif low_success:
        reason = f"Success Rate {sr}% is below {int(success_rate_threshold)}%; try the latest available model"
        if already_on_best:
            reason = f"Success Rate {sr}% is below {int(success_rate_threshold)}%; already on latest available model (consider prompt/strategy)"
    else:
        # Should be unreachable due to trigger gate above.
        reason = "Try the latest available model"
    return {"model": best.get("name"), "released_at": best.get("released_at"), "reason": reason}


class TrainingDataMetrics(BaseModel):
    total_schemas: int
    splits: Dict[str, Dict[str, Any]]
    databases: Dict[str, int]
    domains: Dict[str, int]


class TestRun(BaseModel):
    run_id: str
    timestamp: str
    summary: Dict[str, Any]
    results: List[Dict[str, Any]]


class TestRequest(BaseModel):
    models: List[str]
    num_samples: int = 20
    data_split: str = "test"
    max_tokens: int = 8000


def load_ground_truth_with_fallback(schema_name: str, preferred_split: str) -> Dict[str, Any] | None:
    splits_to_try = [preferred_split]
    for split in ["train", "val", "test"]:
        if split not in splits_to_try:
            splits_to_try.append(split)

    for split in splits_to_try:
        json_file_str = str(Path(LOCAL_DATA_PATH) / split / schema_name / "schema_dependencies.json")
        if fops.file_exists(json_file_str):
            try:
                return fops.read_json_file(json_file_str)
            except Exception:
                continue
    return None


def load_test_schemas_local(split: str, limit: int) -> List[Dict[str, Any]]:
    data_path = Path(LOCAL_DATA_PATH) / split
    data_path_str = str(data_path)

    if not fops.directory_exists(data_path_str):
        return []

    try:
        schemas = []
        all_items = fops.list_directory(data_path_str)
        all_schema_paths = [
            Path(item)
            for item in all_items
            if not item.endswith(".gitkeep") and not item.endswith(".json")
        ]

        if limit and len(all_schema_paths) > limit:
            from collections import defaultdict

            db_domain_groups = defaultdict(list)
            for schema_path in all_schema_paths:
                schema_name = schema_path.name
                parts = schema_name.split("_")
                if len(parts) >= 4:
                    database = parts[0]
                    domain_parts = parts[1:-2]
                    domain = "_".join(domain_parts) if domain_parts else "unknown"
                    db_domain_groups[f"{database}_{domain}"].append(schema_path)

            groups = list(db_domain_groups.keys())
            samples_per_group = limit // len(groups) if groups else 0
            remainder = limit % len(groups) if groups else 0

            schema_dirs: List[Path] = []
            for idx, group_key in enumerate(sorted(groups)):
                group_schemas = db_domain_groups[group_key]
                group_limit = samples_per_group + (1 if idx < remainder else 0)
                selected = sorted(group_schemas)[:group_limit]
                schema_dirs.extend(selected)
        else:
            schema_dirs = sorted(all_schema_paths)

        for schema_dir in schema_dirs:
            sql_files = {}
            for sql_file in sorted(schema_dir.glob("*.sql")):
                sql_files[sql_file.name] = fops.read_file_content(str(sql_file))

            schema_name = schema_dir.name
            database = schema_name.split("_")[0].upper() if "_" in schema_name else "UNKNOWN"

            json_file_str = str(schema_dir / "schema_dependencies.json")
            ground_truth = None
            if fops.file_exists(json_file_str):
                try:
                    ground_truth = fops.read_json_file(json_file_str)
                except Exception:
                    ground_truth = None

            if not ground_truth:
                ground_truth = load_ground_truth_with_fallback(schema_name, split)

            schemas.append(
                {
                    "name": schema_name,
                    "path": str(schema_dir),
                    "sql_files": sql_files,
                    "ground_truth": ground_truth,
                    "database": database,
                }
            )

        return schemas
    except Exception:
        return []


def create_prompt(sql_files: Dict[str, str], database: str) -> str:
    prompt = f"[{database.upper()}]\n\n"
    instruction = """Extract ALL SQL objects and their dependencies from the provided SQL code.

**Object Types to Identify:**
- Tables: Base tables with persistent data
- Views: Virtual tables based on SELECT queries
- Materialized Views: Views with physical storage and refresh schedules
- Functions: User-defined functions that return values
- Procedures: Stored procedures that perform actions
- Triggers: Automatic actions that fire on table events
- CTEs: Common Table Expressions (WITH clauses), temporary named result sets
- Foreign Keys: Constraints enforcing referential integrity
- Indexes: Index structures for performance
- Sequences: Auto-incrementing value generators
- User-Defined Types: Custom data types and ENUMs
- Temporary Tables: Session-scoped temporary storage

**Dependency Types to Detect:**
- view_dependency: View reads from table or another view
- function_dependency: Function queries table or view
- procedure_dependency: Procedure accesses table, view, or function
- cte_dependency: CTE reads from table or view
- view_uses_cte: View defines and uses CTE
- function_uses_cte: Function defines and uses CTE
- subquery_dependency: Query contains subquery reading from table
- correlated_subquery: Subquery references outer query columns
- trigger_on_table: Trigger attached to and fires on table events
- trigger_executes_function: Trigger calls function when fired
- trigger_modifies_table: Trigger modifies data in another table
- foreign_key: Table has FK referencing another table
- mview_dependency: Materialized view queries table or view
- temp_table_dependency: Procedure creates and uses temporary table
- self_reference: Table/temp table references itself (e.g., UPDATE table FROM table AS alias)
- circular_dependency: Two temp tables reference each other (bidirectional dependency)
- function_calls_function: Function calls another function
- procedure_calls_procedure: Procedure calls another procedure
- recursive_cte: CTE references itself (recursive query)
- cross_schema_dependency: Object in one schema references object in another
- cross_database_dependency: Object crosses database boundaries
- index_on_table: Index defined on table columns
- sequence_used_by_table: Table uses sequence for default values
- type_used_by_table: Table column uses custom data type

**Output Format:**
JSON object with:
1. "nodes": Array of objects with:
   - id: Fully qualified name (schema.object_name)
   - type: Object type (table, view, cte, trigger, function, procedure, etc.)
   - source_file: Which SQL file contains this object
   - **IMPORTANT - Include metadata:**
     * columns: Array of column names for tables, views, materialized_views, temp_tables
     * parameters: Array of {name, type, direction, default} for functions and procedures
     * return_type: Return type string for functions
     * schema: Schema name if object is schema-qualified
   - Optional fields:
     * parent_object: For CTEs (which view/query contains it)
     * trigger_timing: For triggers (before/after)
     * trigger_events: For triggers (insert/update/delete)
     * is_trigger_function: For trigger functions (PostgreSQL)

2. "edges": Array of dependencies with:
   - from: Source object ID (who depends)
   - to: Target object ID (what is depended on)
   - type: Dependency type (from list above)

3. "metadata": Optional metadata about complexity and features

**METADATA EXTRACTION (Critical - Works for ALL SQL Dialects):**

Extract columns and parameters for every object type:

1. **Tables & Temp Tables** - Extract column names:
   - SQL Server: `CREATE TABLE #Branch (Col1 INT, Col2 VARCHAR(50))` OR `SELECT Col1, Col2 INTO #Branch FROM ...`
   - PostgreSQL: `CREATE TABLE branch (col1 INT, col2 VARCHAR(50))`
   - Snowflake: `CREATE TABLE branch (col1 NUMBER, col2 VARCHAR(50))`
   - Oracle: `CREATE TABLE branch (col1 NUMBER, col2 VARCHAR2(50))`
   → All should extract: columns: ["Col1", "Col2"] (or ["col1", "col2"])

2. **Procedures** - Extract parameters:
   - SQL Server: `CREATE PROCEDURE proc @param1 INT, @param2 AS VARCHAR(100) = 'default' AS ...`
   - PostgreSQL: `CREATE PROCEDURE proc(param1 INT, param2 VARCHAR(100) DEFAULT 'default') AS ...`
   - Snowflake: `CREATE PROCEDURE proc(param1 NUMBER, param2 VARCHAR) RETURNS VARCHAR AS ...`
   → Extract: parameters: [{name: "@param1" or "param1", type: "INT", direction: "IN", default: "'default'"}]

3. **Functions** - Extract parameters AND return type:
   - SQL Server: `CREATE FUNCTION func (@p1 INT) RETURNS VARCHAR(100) AS ...`
   - PostgreSQL: `CREATE FUNCTION func(p1 INT) RETURNS VARCHAR AS ...`
   - Snowflake: `CREATE FUNCTION func(p1 NUMBER) RETURNS VARCHAR AS ...`
   → Extract: parameters: [...], return_type: "VARCHAR(100)"

4. **Views** - Extract column names from SELECT:
   - `CREATE VIEW v AS SELECT col1, col2, col3 FROM table`
   → Extract: columns: ["col1", "col2", "col3"]

**The AI model should understand ALL SQL dialects. Parse the syntax naturally, don't hardcode patterns.**

**DEPENDENCIES:**
- Detect ALL cross-file dependencies (views in one file referencing tables in another)
- Identify CTEs within views and functions
- Track subqueries (inline and correlated)
- Capture trigger relationships (trigger -> table, trigger -> function, trigger -> modified table)
- Record foreign key relationships between tables
- Include recursive CTEs (CTEs that reference themselves)
- **Temp Table Self-References:** When `UPDATE #PL ... FROM #PL PL2`, create edge: #PL → #PL (type: self_reference)
- **Circular Temp Tables:** If #TableA creates #TableB, and #TableB affects #TableA, detect BOTH edges
- **SELECT INTO Pattern:** `SELECT * INTO #temp FROM source` → create temp_table node and edges
- **Aliased Table References:** Look for table aliases in UPDATE/INSERT FROM clauses to detect self-references

"""
    prompt += instruction
    prompt += "\nSQL Files:\n"
    prompt += "=" * 80 + "\n\n"
    for filename, content in sql_files.items():
        prompt += f"--- {filename} ---\n"
        prompt += content + "\n\n"
    prompt += "=" * 80 + "\n\n"
    prompt += "JSON Output:\n"
    return prompt


def call_endpoint(endpoint_url: str, prompt: str, max_tokens: int = 8000, model_name: str = "") -> Optional[Dict[str, Any]]:
    """Call a model serving endpoint using the model adapter."""
    import time
    from api.model_adapter import detect_provider, format_request, get_headers

    databricks_token = get_databricks_token()
    if not databricks_token:
        return {"success": False, "error": "No API token configured. Authentication failed."}

    provider = detect_provider(model_name, endpoint_url)
    headers = get_headers(provider, databricks_token)
    payload = format_request(
        provider=provider,
        model_name=model_name,
        prompt=prompt,
        max_tokens=max_tokens,
        temperature=0.1,
    )

    try:
        start_time = time.time()
        response = requests.post(endpoint_url, headers=headers, json=payload, timeout=600)
        elapsed_time = time.time() - start_time

        if response.status_code == 200:
            return {"success": True, "response": response.json(), "elapsed_time": elapsed_time}
        return {"success": False, "error": f"HTTP {response.status_code}: {response.text}", "elapsed_time": elapsed_time}
    except requests.exceptions.Timeout:
        return {"success": False, "error": "Request timeout after 600 seconds (10 minutes)", "elapsed_time": 600}
    except Exception as e:
        return {"success": False, "error": str(e), "elapsed_time": 0}


def normalize_id(obj_id, mode: str = "exact") -> str:
    if not obj_id:
        return ""
    if not isinstance(obj_id, str):
        if isinstance(obj_id, list):
            if len(obj_id) > 0:
                obj_id = str(obj_id[0])
            else:
                return ""
        else:
            obj_id = str(obj_id)
    normalized = obj_id.replace("`", "").replace('"', "").replace("'", "")
    normalized = normalized.lower().strip()
    if mode == "table_only":
        normalized = normalized.split(".")[-1]
    return normalized


def calculate_metrics(predicted: Dict, ground_truth: Dict) -> Dict[str, float]:
    pred_nodes_raw = {}
    for node in predicted.get("nodes", []):
        if isinstance(node, dict) and "id" in node:
            pred_nodes_raw[str(node.get("id", ""))] = node

    true_nodes_raw = {}
    for node in ground_truth.get("nodes", []):
        if isinstance(node, dict) and "id" in node:
            true_nodes_raw[str(node.get("id", ""))] = node

    pred_nodes_strict = {normalize_id(nid, "exact"): nid for nid in pred_nodes_raw.keys()}
    true_nodes_strict = {normalize_id(nid, "exact"): nid for nid in true_nodes_raw.keys()}

    pred_strict_set = set(pred_nodes_strict.keys())
    true_strict_set = set(true_nodes_strict.keys())
    matched_nodes_strict = pred_strict_set & true_strict_set

    use_fuzzy = False
    if len(matched_nodes_strict) == 0:
        pred_tables = {normalize_id(nid, "table_only"): nid for nid in pred_nodes_raw.keys()}
        true_tables = {normalize_id(nid, "table_only"): nid for nid in true_nodes_raw.keys()}
        matched_nodes = set(pred_tables.keys()) & set(true_tables.keys())
        use_fuzzy = True
    else:
        matched_nodes = matched_nodes_strict

    node_tp = len(matched_nodes)
    node_fp = len(pred_strict_set) - node_tp
    node_fn = len(true_strict_set) - node_tp

    node_precision = node_tp / len(pred_strict_set) if len(pred_strict_set) > 0 else 0.0
    node_recall = node_tp / len(true_strict_set) if len(true_strict_set) > 0 else 0.0
    node_f1 = (
        2 * (node_precision * node_recall) / (node_precision + node_recall)
        if (node_precision + node_recall) > 0
        else 0.0
    )

    pred_edges_raw = []
    for edge in predicted.get("edges", []):
        if isinstance(edge, dict) and "from" in edge and "to" in edge:
            pred_edges_raw.append((str(edge.get("from", "")), str(edge.get("to", ""))))

    true_edges_raw = []
    for edge in ground_truth.get("edges", []):
        if isinstance(edge, dict) and "from" in edge and "to" in edge:
            true_edges_raw.append((str(edge.get("from", "")), str(edge.get("to", ""))))

    if use_fuzzy:
        pred_edges_norm = {(normalize_id(f, "table_only"), normalize_id(t, "table_only")) for f, t in pred_edges_raw}
        true_edges_norm = {(normalize_id(f, "table_only"), normalize_id(t, "table_only")) for f, t in true_edges_raw}
    else:
        pred_edges_norm = {(normalize_id(f, "exact"), normalize_id(t, "exact")) for f, t in pred_edges_raw}
        true_edges_norm = {(normalize_id(f, "exact"), normalize_id(t, "exact")) for f, t in true_edges_raw}

    matched_edges = pred_edges_norm & true_edges_norm

    edge_tp = len(matched_edges)
    edge_fp = len(pred_edges_norm) - edge_tp
    edge_fn = len(true_edges_norm) - edge_tp

    edge_precision = edge_tp / len(pred_edges_norm) if len(pred_edges_norm) > 0 else 0.0
    edge_recall = edge_tp / len(true_edges_norm) if len(true_edges_norm) > 0 else 0.0
    edge_f1 = (
        2 * (edge_precision * edge_recall) / (edge_precision + edge_recall)
        if (edge_precision + edge_recall) > 0
        else 0.0
    )

    return {
        "node_precision": node_precision,
        "node_recall": node_recall,
        "node_f1": node_f1,
        "node_tp": node_tp,
        "node_fp": node_fp,
        "node_fn": node_fn,
        "edge_precision": edge_precision,
        "edge_recall": edge_recall,
        "edge_f1": edge_f1,
        "edge_tp": edge_tp,
        "edge_fp": edge_fp,
        "edge_fn": edge_fn,
        "overall_f1": (node_f1 + edge_f1) / 2,
    }


@router.get("/api/training-data", response_model=TrainingDataMetrics)
def get_training_data():
    try:
        data_path = Path(LOCAL_DATA_PATH)
        data_path_str = str(data_path)

        if not fops.directory_exists(data_path_str):
            return TrainingDataMetrics(total_schemas=0, splits={}, databases={}, domains={})

        splits: Dict[str, Dict[str, Any]] = {}
        total = 0
        databases_count: Dict[str, int] = {}
        domains_count: Dict[str, int] = {}

        for split in ["train", "val", "test"]:
            split_path = data_path / split
            split_path_str = str(split_path)
            if fops.directory_exists(split_path_str):
                all_items = fops.list_directory(split_path_str)
                schemas = [Path(item) for item in all_items]
                count = len(schemas)
                total += count

                for schema_dir in schemas:
                    parts = schema_dir.name.split("_")
                    if len(parts) >= 2:
                        db_type = parts[0]
                        domain = "_".join(parts[1:-2]) if len(parts) > 2 else "unknown"
                        databases_count[db_type] = databases_count.get(db_type, 0) + 1
                        domains_count[domain] = domains_count.get(domain, 0) + 1

                splits[split] = {
                    "schema_count": count,
                    "databases": databases_count.copy(),
                    "domains": domains_count.copy(),
                }

        return TrainingDataMetrics(total_schemas=total, splits=splits, databases=databases_count, domains=domains_count)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/api/test-runs")
def get_test_runs():
    try:
        results_file_str = str(get_results_file_path())
        if not fops.file_exists(results_file_str):
            return []
        data = fops.read_json_file(results_file_str)
        return data.get("runs", [])
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/api/test-runs/{run_id}")
def get_test_run(run_id: str):
    try:
        results_file_str = str(get_results_file_path())
        if not fops.file_exists(results_file_str):
            raise HTTPException(status_code=404, detail="No test results found")
        data = fops.read_json_file(results_file_str)
        runs = data.get("runs", [])
        for run in runs:
            if run.get("run_id") == run_id:
                return run
        raise HTTPException(status_code=404, detail=f"Run {run_id} not found")
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/api/endpoints")
def get_endpoints():
    endpoints = [
        {
            "name": "Llama 3.1 8B Instruct",
            "url": CONFIG.get("LLAMA_8B_ENDPOINT", ""),
            "context_limit": 128000,
            "context_limit_chars": 96000,
            "recommended_for": "Medium-sized schemas (up to 80K chars)",
            "source": "configured",
        },
        {
            "name": "Llama 3.3 70B Instruct",
            "url": CONFIG.get("LLAMA_70B_ENDPOINT", ""),
            "context_limit": 128000,
            "context_limit_chars": 96000,
            "recommended_for": "Medium-sized schemas (up to 80K chars)",
            "source": "configured",
        },
        {
            "name": "GPT 5.2 (Databricks)",
            "url": CONFIG.get("GPT_5_2_ENDPOINT", ""),
            "context_limit": 400000,
            "context_limit_chars": 300000,
            "max_output_tokens": 128000,
            "recommended_for": "Very large schemas/prompts; hosted on Databricks serving",
            "source": "configured",
        },
        {
            "name": "Claude Sonnet 4",
            "url": CONFIG.get("CLAUDE_SONNET_4_ENDPOINT", ""),
            "context_limit": 200000,
            "context_limit_chars": 150000,
            "recommended_for": "Large schemas (up to 120K chars)",
            "source": "configured",
        },
        {
            "name": "Code LLama Fine Tuned",
            "url": CONFIG.get("CODELLAMA_7B_SQL_EXTRACTION_ENDPOINT", ""),
            "context_limit": 16000,
            "context_limit_chars": 12000,
            "recommended_for": "Small schemas only (up to 10K chars)",
            "source": "configured",
        },
    ]
    endpoints = [e for e in endpoints if e["url"]]
    return {"endpoints": endpoints}


@router.get("/api/databricks/serving-endpoints")
def get_databricks_serving_endpoints():
    # Fast path: return cached response (also used by eval suite)
    now = time.time()
    cached = _SERVING_ENDPOINTS_CACHE.get("data")
    if cached is not None and (now - float(_SERVING_ENDPOINTS_CACHE.get("ts") or 0.0)) < _SERVING_ENDPOINTS_CACHE_TTL_SECONDS:
        return cached

    workspace_url = CONFIG.get("DATABRICKS_HOST") or os.environ.get("DATABRICKS_HOST")
    if not workspace_url:
        raise HTTPException(status_code=500, detail="Databricks configuration not found. Set DATABRICKS_HOST.")

    try:
        if fops.IS_DATABRICKS_APP and fops.WORKSPACE_CLIENT:
            endpoints_response = fops.WORKSPACE_CLIENT.serving_endpoints.list()
            endpoints = []
            for ep in endpoints_response:
                endpoints.append(
                    {
                        "name": ep.name,
                        "creation_timestamp": getattr(ep, "creation_timestamp", None),
                        "state": {
                            "config_update": ep.state.config_update if ep.state else "UNKNOWN",
                            "ready": ep.state.ready if ep.state else "UNKNOWN",
                        },
                        "config": {
                            "served_entities": [
                                {
                                    "entity_name": entity.entity_name if hasattr(entity, "entity_name") else "Unknown",
                                    "entity_version": str(entity.entity_version) if hasattr(entity, "entity_version") else "latest",
                                    "workload_size": entity.workload_size if hasattr(entity, "workload_size") else "Unknown",
                                    "workload_type": entity.workload_type if hasattr(entity, "workload_type") else "Unknown",
                                }
                                for entity in (
                                    ep.config.served_entities if ep.config and ep.config.served_entities else []
                                )
                            ]
                        },
                    }
                )
            data = {"endpoints": endpoints}
        else:
            token = CONFIG.get("DATABRICKS_TOKEN") or os.environ.get("DATABRICKS_TOKEN")
            if not token:
                raise HTTPException(status_code=500, detail="DATABRICKS_TOKEN not found for local development.")
            headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
            response = requests.get(
                f"{workspace_url.rstrip('/')}/api/2.0/serving-endpoints", headers=headers, timeout=10
            )
            if response.status_code != 200:
                raise HTTPException(status_code=response.status_code, detail=f"Databricks API error: {response.text}")
            data = response.json()

        endpoints = data.get("endpoints", [])
        formatted_endpoints = []
        for endpoint in endpoints:
            name = endpoint.get("name", "Unknown")
            creation_ts = endpoint.get("creation_timestamp") or endpoint.get("creation_timestamp_ms")
            state = endpoint.get("state", {})
            # State can come from REST (dict) or SDK (enum-like objects). Normalize to stable strings.
            if isinstance(state, dict):
                config_update = _normalize_state_token(state.get("config_update"), default="NOT_UPDATING")
                ready_state = _normalize_state_token(state.get("ready"), default="NOT_READY")
            else:
                # Some payloads may already provide a string state
                config_update = "NOT_UPDATING"
                ready_state = _normalize_state_token(state, default="NOT_READY")
            config = endpoint.get("config", {})
            served_entities = config.get("served_entities", [])

            model_name = "Unknown"
            model_version = "N/A"
            workload_size = "Unknown"
            workload_type = "Unknown"
            if served_entities:
                entity = served_entities[0]
                model_name = entity.get("entity_name", "Unknown")
                model_version = str(entity.get("entity_version", "latest"))
                workload_size = entity.get("workload_size", "Unknown")
                workload_type = entity.get("workload_type", "Unknown")

            invocation_url = f"{workspace_url.rstrip('/')}/serving-endpoints/{name}/invocations"

            name_lower = name.lower()
            model_lower = str(model_name).lower()
            provider = "other"
            if "claude" in name_lower or "claude" in model_lower or "anthropic" in name_lower:
                provider = "anthropic"
            elif "gpt" in name_lower or "openai" in name_lower or "gpt" in model_lower:
                provider = "openai"
            elif "llama" in name_lower or "meta" in name_lower or "llama" in model_lower:
                provider = "meta"
            elif "gemini" in name_lower or "google" in name_lower or "gemini" in model_lower:
                provider = "google"

            context_limit_tokens = None
            context_limit_chars = None
            max_output_tokens = None
            if "claude" in name_lower:
                context_limit_tokens = 200000
                context_limit_chars = 150000
            elif "llama" in name_lower:
                context_limit_tokens = 128000
                context_limit_chars = 96000
            elif "gpt-5-2" in name_lower or "gpt-5.2" in name_lower:
                context_limit_tokens = 400000
                context_limit_chars = 300000
                max_output_tokens = 128000
            elif "gpt-4" in name_lower or "gpt4" in name_lower or "gpt-4o" in name_lower:
                context_limit_tokens = 128000
                context_limit_chars = 96000

            is_foundation_model = any(
                keyword in name.lower()
                for keyword in [
                    "llama",
                    "claude",
                    "gpt",
                    "gpt-oss",
                    "mistral",
                    "mixtral",
                    "ministral",
                    "gemini",
                    "gemma",
                    "bge",
                    "gte",
                    "sqlcoder",
                    "databricks-meta",
                    "databricks-claude",
                    "databricks-mistral",
                ]
            )

            supports_vision = any(
                pattern in name_lower
                for pattern in [
                    "claude-3",
                    "claude-4",
                    "claude-sonnet",
                    "claude-opus",
                    "claude-haiku",
                    "gpt-5",
                    "gpt-4-vision",
                    "gpt-4v",
                    "gpt-4o",
                    "gemini-pro-vision",
                    "gemini-1.5",
                    "gemini-2",
                    "gemma",
                    "llama-4",
                    "maverick",
                    "vision",
                    "multimodal",
                ]
            )

            released_at, release_source = _release_info_for_endpoint(name, str(model_name))
            if not released_at and creation_ts:
                try:
                    # Databricks timestamps are in milliseconds since epoch
                    created_iso = datetime.utcfromtimestamp(float(creation_ts) / 1000.0).date().isoformat()
                    released_at = created_iso
                    release_source = "workspace_endpoint_created_at"
                except Exception:
                    pass
            is_enabled = bool(is_foundation_model and ready_state == "READY")

            formatted_endpoints.append(
                {
                    "name": name,
                    "model_name": model_name,
                    "model_version": model_version,
                    "creation_timestamp": creation_ts,
                    "state": ready_state,
                    "config_update": config_update,
                    "workload_size": workload_size,
                    "workload_type": workload_type,
                    "invocation_url": invocation_url,
                    "is_foundation_model": is_foundation_model,
                    "provider": provider,
                    "context_limit_tokens": context_limit_tokens,
                    "context_limit_chars": context_limit_chars,
                    "max_output_tokens": max_output_tokens,
                    "supports_vision": supports_vision,
                    "released_at": released_at,
                    "release_source": release_source,
                    "is_enabled": is_enabled,
                    "ui_url": f"{workspace_url.rstrip('/')}/ml/endpoints/{name}",
                }
            )

        latest_text = _pick_latest(formatted_endpoints, require_vision=False)
        latest_vision = _pick_latest(formatted_endpoints, require_vision=True)

        result = {
            "success": True,
            "workspace_url": workspace_url,
            "total_endpoints": len(formatted_endpoints),
            "endpoints": formatted_endpoints,
            # Unifies "what's the latest model" logic for clients
            "latest": {
                "text": {"name": latest_text.get("name"), "released_at": latest_text.get("released_at")} if latest_text else None,
                "vision": {"name": latest_vision.get("name"), "released_at": latest_vision.get("released_at")} if latest_vision else None,
            },
        }
        _SERVING_ENDPOINTS_CACHE["ts"] = now
        _SERVING_ENDPOINTS_CACHE["data"] = result
        return result

    except requests.exceptions.Timeout:
        if cached is not None:
            return cached
        raise HTTPException(status_code=504, detail="Request to Databricks timed out")
    except requests.exceptions.RequestException as e:
        if cached is not None:
            return cached
        raise HTTPException(status_code=500, detail=f"Failed to connect to Databricks: {str(e)}")
    except Exception as e:
        if cached is not None:
            return cached
        raise HTTPException(status_code=500, detail=f"Unexpected error: {str(e)}")


@router.post("/api/run-tests")
async def run_tests(request: TestRequest):
    async def generate_progress():
        try:
            yield f"data: {json.dumps({'type': 'progress', 'progress': 0, 'message': 'Initializing...', 'current_schema': '', 'current_model': ''})}\n\n"
            all_results = []

            try:
                schemas = load_test_schemas_local(request.data_split, request.num_samples)
            except Exception as e:
                yield f"data: {json.dumps({'type': 'error', 'message': f'Failed to load schemas: {str(e)}'})}\n\n"
                return

            if not schemas:
                yield f"data: {json.dumps({'type': 'error', 'message': 'No test data found'})}\n\n"
                return

            endpoints: Dict[str, Dict[str, str]] = {}
            for endpoint in get_endpoints()["endpoints"]:
                endpoints[endpoint["name"]] = {"url": endpoint["url"], "model_name": endpoint["name"]}

            try:
                databricks_response = get_databricks_serving_endpoints()
                if databricks_response.get("success") and databricks_response.get("endpoints"):
                    for db_endpoint in databricks_response["endpoints"]:
                        endpoints[db_endpoint["name"]] = {"url": db_endpoint["invocation_url"], "model_name": db_endpoint["name"]}
            except Exception:
                pass

            total_tests = len(schemas) * len(request.models)
            test_count = 0

            for schema in schemas:
                database = schema["database"]
                schema_name = schema["name"]
                prompt = create_prompt(schema["sql_files"], database)

                for model_name in request.models:
                    test_count += 1
                    progress = (test_count / total_tests) * 100

                    progress_payload = {
                        "type": "progress",
                        "progress": progress,
                        "message": f"📝 Preparing test {test_count}/{total_tests}: {model_name} on {schema_name}",
                        "current_schema": schema_name,
                        "current_model": model_name,
                    }
                    yield f"data: {json.dumps(progress_payload)}\n\n"

                    endpoint_info = endpoints.get(model_name)
                    if not endpoint_info:
                        result = {
                            "type": "result",
                            "result": {
                                "schema": schema["name"],
                                "model": model_name,
                                "database": database,
                                "status": "error",
                                "error": "Endpoint not found",
                                "time_seconds": 0,
                            },
                        }
                        all_results.append(result["result"])
                        yield f"data: {json.dumps(result)}\n\n"
                        continue

                    endpoint_url = endpoint_info["url"]
                    endpoint_model_name = endpoint_info["model_name"]

                    calling_payload = {
                        "type": "progress",
                        "progress": progress,
                        "message": f"🔄 Calling {model_name} on {schema_name}... (test {test_count}/{total_tests})",
                        "current_schema": schema_name,
                        "current_model": model_name,
                    }
                    yield f"data: {json.dumps(calling_payload)}\n\n"

                    response = await asyncio.to_thread(
                        call_endpoint, endpoint_url, prompt, request.max_tokens, endpoint_model_name
                    )

                    if response and response.get("success"):
                        try:
                            response_text = response["response"]["choices"][0]["message"]["content"]
                            if "```json" in response_text:
                                json_start = response_text.find("```json") + 7
                                json_end = response_text.find("```", json_start)
                                json_text = response_text[json_start:json_end].strip()
                            elif "```" in response_text:
                                json_start = response_text.find("```") + 3
                                json_end = response_text.find("```", json_start)
                                json_text = response_text[json_start:json_end].strip()
                            else:
                                json_text = response_text.strip()

                            predicted = json.loads(json_text)

                            if schema.get("ground_truth"):
                                metrics = calculate_metrics(predicted, schema["ground_truth"])
                                complexity = len(schema["ground_truth"].get("nodes", []))
                                result = {
                                    "type": "result",
                                    "result": {
                                        "schema": schema["name"],
                                        "model": model_name,
                                        "database": database,
                                        "node_f1": metrics["node_f1"],
                                        "edge_f1": metrics["edge_f1"],
                                        "overall_f1": metrics["overall_f1"],
                                        "time_seconds": response["elapsed_time"],
                                        "complexity": complexity,
                                        "status": "success",
                                    },
                                }
                            else:
                                result = {
                                    "type": "result",
                                    "result": {
                                        "schema": schema["name"],
                                        "model": model_name,
                                        "database": database,
                                        "status": "no_ground_truth",
                                        "error": "Missing ground truth",
                                        "time_seconds": response["elapsed_time"],
                                    },
                                }

                            all_results.append(result["result"])
                            yield f"data: {json.dumps(result)}\n\n"

                        except json.JSONDecodeError as e:
                            result = {
                                "type": "result",
                                "result": {
                                    "schema": schema["name"],
                                    "model": model_name,
                                    "database": database,
                                    "status": "json_error",
                                    "error": f"JSON parse error: {str(e)}",
                                    "time_seconds": response["elapsed_time"],
                                },
                            }
                            all_results.append(result["result"])
                            yield f"data: {json.dumps(result)}\n\n"
                        except Exception as e:
                            result = {
                                "type": "result",
                                "result": {
                                    "schema": schema["name"],
                                    "model": model_name,
                                    "database": database,
                                    "status": "error",
                                    "error": str(e),
                                    "time_seconds": response["elapsed_time"],
                                },
                            }
                            all_results.append(result["result"])
                            yield f"data: {json.dumps(result)}\n\n"
                    else:
                        error_msg = response.get("error", "Unknown error") if response else "No response"
                        result = {
                            "type": "result",
                            "result": {
                                "schema": schema["name"],
                                "model": model_name,
                                "database": database,
                                "status": "endpoint_error",
                                "error": error_msg,
                                "time_seconds": 0,
                            },
                        }
                        all_results.append(result["result"])
                        yield f"data: {json.dumps(result)}\n\n"

            results_file = str(get_results_file_path())
            existing_data = []
            if fops.file_exists(results_file):
                try:
                    data = fops.read_json_file(results_file)
                    if isinstance(data, dict) and "runs" in data:
                        existing_data = data["runs"]
                    elif isinstance(data, list):
                        existing_data = data
                except Exception:
                    existing_data = []

            new_run = {
                "run_id": f"run_{datetime.now().strftime('%Y%m%d_%H%M%S')}",
                "timestamp": datetime.now().isoformat(),
                "models": request.models,
                "num_samples": request.num_samples,
                "data_split": request.data_split,
                "results": all_results,
            }
            existing_data.append(new_run)
            if len(existing_data) > 50:
                existing_data = existing_data[-50:]
            try:
                fops.write_json_file(results_file, {"runs": existing_data})
            except Exception:
                pass

            yield f"data: {json.dumps({'type': 'complete'})}\n\n"
        except Exception as e:
            try:
                yield f"data: {json.dumps({'type': 'error', 'message': f'Stream error: {type(e).__name__}: {str(e)}'})}\n\n"
            except Exception:
                pass

    return StreamingResponse(
        generate_progress(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "Connection": "keep-alive", "X-Accel-Buffering": "no"},
    )


@router.get("/api/test-results-history")
async def get_test_results_history():
    results_file = str(get_results_file_path())
    if not fops.file_exists(results_file):
        return {"runs": [], "message": "No test history found. Run some tests first!"}

    try:
        data = fops.read_json_file(results_file)

        def calculate_summary(run):
            if "summary" in run:
                return run
            if "results" not in run or not run["results"]:
                return run
            results = run["results"]
            successful = [r for r in results if r.get("status") == "success"]
            summary = {
                "total_tests": len(results),
                "successful": len(successful),
                "failed": len(results) - len(successful),
                "models": list(set(run.get("models", []))),
                "schemas": list(set(r.get("schema") for r in results if "schema" in r)),
                "databases": list(set(r.get("database") for r in results if "database" in r)),
            }
            if successful:
                summary["avg_overall_f1"] = sum(r.get("overall_f1", 0) for r in successful) / len(successful)
                summary["avg_node_f1"] = sum(r.get("node_f1", 0) for r in successful) / len(successful)
                summary["avg_edge_f1"] = sum(r.get("edge_f1", 0) for r in successful) / len(successful)
                summary["avg_time_seconds"] = sum(r.get("time_seconds", 0) for r in successful) / len(successful)
            else:
                summary["avg_overall_f1"] = 0
                summary["avg_node_f1"] = 0
                summary["avg_edge_f1"] = 0
                summary["avg_time_seconds"] = 0
            run["summary"] = summary
            return run

        if isinstance(data, dict) and "runs" in data:
            data["runs"] = [calculate_summary(run) for run in data["runs"]]
            return data
        if isinstance(data, list):
            runs_with_summaries = [calculate_summary(run) for run in data]
            return {"runs": runs_with_summaries, "total_runs": len(runs_with_summaries), "latest_run": runs_with_summaries[-1] if runs_with_summaries else None}
        return {"runs": [], "message": "Invalid data format"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to load test history: {str(e)}")


@router.get("/api/dataset-composition")
@router.post("/api/dataset-composition")
async def get_dataset_composition(request: Request):
    schema_filter = None
    if request.method == "POST":
        try:
            body = await request.json()
            schema_filter = set(body.get("schemas", []))
        except Exception:
            pass

    possible_paths = [
        Path(LOCAL_DATA_PATH) / "test",
        Path(LOCAL_DATA_PATH) / "train",
        Path(LOCAL_DATA_PATH) / "val",
        Path(LOCAL_DATA_PATH),
    ]

    object_stats: Dict[str, int] = {}
    dependency_stats: Dict[str, int] = {}
    total_schemas = 0

    for base_path in possible_paths:
        if not base_path.exists():
            continue
        for schema_file in base_path.glob("*/schema_dependencies.json"):
            try:
                with open(schema_file, "r") as f:
                    schema_data = json.load(f)
                schema_name = schema_data.get("schema_name", "")
                if schema_filter and schema_name not in schema_filter:
                    continue
                total_schemas += 1
                for node in schema_data.get("nodes", []):
                    node_type = node.get("type", "unknown")
                    object_stats[node_type] = object_stats.get(node_type, 0) + 1
                for edge in schema_data.get("edges", []):
                    edge_type = edge.get("type", "unknown")
                    dependency_stats[edge_type] = dependency_stats.get(edge_type, 0) + 1
            except Exception:
                pass

    total_objects = sum(object_stats.values())
    total_dependencies = sum(dependency_stats.values())

    objects_data = [
        {"type": k, "count": v, "percentage": (v / total_objects * 100) if total_objects > 0 else 0}
        for k, v in sorted(object_stats.items(), key=lambda x: x[1], reverse=True)
    ]
    dependencies_data = [
        {
            "type": k,
            "count": v,
            "percentage": (v / total_dependencies * 100) if total_dependencies > 0 else 0,
        }
        for k, v in sorted(dependency_stats.items(), key=lambda x: x[1], reverse=True)
    ]

    return {
        "objects": objects_data,
        "dependencies": dependencies_data,
        "total_schemas": total_schemas,
        "total_objects": total_objects,
        "total_dependencies": total_dependencies,
    }


@router.get("/api/model-metrics")
def get_model_metrics():
    """Get aggregated metrics for all tested models (final implementation)."""
    try:
        results_file = str(get_results_file_path())
        if not fops.file_exists(results_file):
            return []
        data = fops.read_json_file(results_file)
        runs = data.get("runs", [])

        model_stats: Dict[str, Any] = {}
        for run in runs:
            for result in run.get("results", []):
                model_name = result.get("model")
                if not model_name:
                    continue

                if model_name not in model_stats:
                    model_stats[model_name] = {
                        "model_name": model_name,
                        "total_tests": 0,
                        "passed": 0,
                        "failed": 0,
                        "node_f1_sum": 0,
                        "edge_f1_sum": 0,
                        "overall_f1_sum": 0,
                        "time_sum": 0,
                        "by_database": {},
                    }

                stats = model_stats[model_name]
                stats["total_tests"] += 1
                stats["time_sum"] += result.get("time_seconds", 0)

                if result.get("status") == "success":
                    stats["passed"] += 1
                    stats["node_f1_sum"] += result.get("node_f1", 0)
                    stats["edge_f1_sum"] += result.get("edge_f1", 0)
                    stats["overall_f1_sum"] += result.get("overall_f1", 0)

                    database = result.get("database", "unknown")
                    if database not in stats["by_database"]:
                        stats["by_database"][database] = {"tests": 0, "f1_sum": 0}
                    stats["by_database"][database]["tests"] += 1
                    stats["by_database"][database]["f1_sum"] += result.get("overall_f1", 0)
                else:
                    stats["failed"] += 1

        model_metrics = []
        for model_name, stats in model_stats.items():
            passed = stats["passed"]
            by_database = {}
            for db, db_stats in stats["by_database"].items():
                by_database[db] = {
                    "tests": db_stats["tests"],
                    "avg_f1": db_stats["f1_sum"] / db_stats["tests"] if db_stats["tests"] > 0 else 0,
                }

            model_metrics.append(
                {
                    "model_name": model_name,
                    "total_tests": stats["total_tests"],
                    "passed": passed,
                    "failed": stats["failed"],
                    "avg_node_f1": stats["node_f1_sum"] / passed if passed > 0 else 0,
                    "avg_edge_f1": stats["edge_f1_sum"] / passed if passed > 0 else 0,
                    "avg_overall_f1": stats["overall_f1_sum"] / passed if passed > 0 else 0,
                    "avg_time": stats["time_sum"] / stats["total_tests"] if stats["total_tests"] > 0 else 0,
                    "by_database": by_database,
                }
            )

        return model_metrics
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

