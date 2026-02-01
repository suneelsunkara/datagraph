from __future__ import annotations

import json
import os
from datetime import datetime
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse

from api import file_operations as fops
from api.core.config import IS_DATABRICKS_APP, LOCAL_DATA_PATH, PROJECT_ROOT

router = APIRouter()


@router.get("/api/schemas")
def get_schemas(split: str = "test", limit: int = 10, offset: int = 0):
    """Get list of schemas for visualization"""
    try:
        data_path = Path(LOCAL_DATA_PATH) / split
        data_path_str = str(data_path)
        if not fops.directory_exists(data_path_str):
            return {"schemas": [], "total": 0}

        all_items = fops.list_directory(data_path_str)
        schema_dirs = sorted(
            [Path(item) for item in all_items if not item.endswith(".gitkeep") and not item.endswith(".json")]
        )
        total = len(schema_dirs)

        schema_dirs = schema_dirs[offset : offset + limit]

        schemas = []
        for schema_dir in schema_dirs:
            json_file = schema_dir / "schema_dependencies.json"
            json_file_str = str(json_file)
            if fops.file_exists(json_file_str):
                dependencies = fops.read_json_file(json_file_str)
                schemas.append(
                    {
                        "name": schema_dir.name,
                        "database": schema_dir.name.split("_")[0].upper(),
                        "node_count": len(dependencies.get("nodes", [])),
                        "edge_count": len(dependencies.get("edges", [])),
                        "dependencies": dependencies,
                    }
                )

        return {"schemas": schemas, "total": total}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/api/schema/{schema_name}")
def get_schema_detail(schema_name: str, split: str = "test"):
    """Get detailed schema with SQL files and dependencies"""
    try:
        schema_path = Path(LOCAL_DATA_PATH) / split / schema_name
        if not schema_path.exists():
            raise HTTPException(status_code=404, detail="Schema not found")

        sql_files = {}
        for sql_file in sorted(schema_path.glob("*.sql")):
            sql_files[sql_file.name] = fops.read_file_content(str(sql_file))

        json_file = schema_path / "schema_dependencies.json"
        dependencies = None
        if json_file.exists():
            with open(json_file, "r") as f:
                dependencies = json.load(f)

        return {"name": schema_name, "database": schema_name.split("_")[0].upper(), "sql_files": sql_files, "dependencies": dependencies}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/api/ground-truth-metrics/cache-status")
def get_cache_status():
    """Check cache status - useful for debugging"""
    try:
        if fops.IS_DATABRICKS_APP:
            uc_catalog = os.environ.get("UC_CATALOG", "")
            uc_schema = os.environ.get("UC_SCHEMA", "")
            uc_volume = os.environ.get("UC_VOLUME", "")
            cache_path = f"/Volumes/{uc_catalog}/{uc_schema}/{uc_volume}/cache"
        else:
            cache_path = str(PROJECT_ROOT / "data" / "cache")

        cache_file = f"{cache_path}/ground_truth_metrics.json"
        cache_timestamp_file = f"{cache_path}/ground_truth_metrics_timestamp.txt"
        cache_exists = fops.file_exists(cache_file) and fops.file_exists(cache_timestamp_file)

        result = {
            "cache_path": cache_path,
            "cache_exists": cache_exists,
            "cache_file_exists": fops.file_exists(cache_file),
            "timestamp_file_exists": fops.file_exists(cache_timestamp_file),
        }

        if cache_exists:
            timestamp_str = fops.read_file_content(cache_timestamp_file).strip()
            cache_time = datetime.fromisoformat(timestamp_str)
            age_hours = (datetime.now() - cache_time).total_seconds() / 3600
            result["cache_time"] = timestamp_str
            result["age_hours"] = round(age_hours, 2)
            result["ttl_hours"] = 24
            result["is_valid"] = age_hours < 24

        return result
    except Exception as e:
        return {"error": str(e)}


@router.get("/api/ground-truth-metrics/check")
def check_ground_truth_data():
    """Check if ground truth data is accessible (debugging endpoint)"""
    try:
        data_path_str = LOCAL_DATA_PATH
        dir_exists = fops.directory_exists(data_path_str)
        splits_info = {}
        if dir_exists:
            for split in ["train", "val", "test"]:
                split_path = f"{data_path_str}/{split}"
                split_exists = fops.directory_exists(split_path)
                if split_exists:
                    items = fops.list_directory(split_path)
                    schemas = [item for item in items if not item.endswith(".gitkeep") and not item.endswith(".json")]
                    splits_info[split] = {"exists": True, "schema_count": len(schemas), "sample_schemas": schemas[:3]}
                else:
                    splits_info[split] = {"exists": False}

        return {
            "data_path": data_path_str,
            "data_path_exists": dir_exists,
            "is_databricks_app": IS_DATABRICKS_APP,
            "splits": splits_info,
        }
    except Exception as e:
        import traceback

        traceback.print_exc()
        return {"error": str(e), "traceback": traceback.format_exc()}


@router.get("/api/ground-truth-metrics")
def get_ground_truth_metrics(request: Request, force_refresh: bool = False):
    """
    Stream ground truth metrics calculation with real-time progress.
    """
    CACHE_TTL_HOURS = 24

    def get_cache_path() -> str:
        if fops.IS_DATABRICKS_APP:
            uc_catalog = os.environ.get("UC_CATALOG", "")
            uc_schema = os.environ.get("UC_SCHEMA", "")
            uc_volume = os.environ.get("UC_VOLUME", "")
            return f"/Volumes/{uc_catalog}/{uc_schema}/{uc_volume}/cache"
        return str(PROJECT_ROOT / "data" / "cache")

    def generate():
        try:
            data_path_str = LOCAL_DATA_PATH

            if not force_refresh:
                cache_path = get_cache_path()
                cache_file = f"{cache_path}/ground_truth_metrics.json"
                cache_timestamp_file = f"{cache_path}/ground_truth_metrics_timestamp.txt"

                if fops.file_exists(cache_file) and fops.file_exists(cache_timestamp_file):
                    try:
                        timestamp_str = fops.read_file_content(cache_timestamp_file).strip()
                        cache_time = datetime.fromisoformat(timestamp_str)
                        age_hours = (datetime.now() - cache_time).total_seconds() / 3600
                        if age_hours < CACHE_TTL_HOURS:
                            yield f"data: {json.dumps({'type': 'log', 'message': f'✓ Loading from cache (updated {int(age_hours)} hours ago)...'})}\n\n"
                            cached_data = fops.read_json_file(cache_file)
                            yield f"data: {json.dumps({'type': 'complete', 'data': cached_data})}\n\n"
                            return
                        yield f"data: {json.dumps({'type': 'log', 'message': 'Cache expired, recalculating...'})}\n\n"
                    except Exception:
                        yield f"data: {json.dumps({'type': 'log', 'message': 'Cache error, recalculating...'})}\n\n"
            else:
                yield f"data: {json.dumps({'type': 'log', 'message': 'Force refresh requested, recalculating...'})}\n\n"

            yield f"data: {json.dumps({'type': 'log', 'message': f'Starting metrics from: {data_path_str}'})}\n\n"

            if not fops.directory_exists(data_path_str):
                result = {
                    "total_schemas": 0,
                    "splits": {},
                    "databases": {},
                    "domains": {},
                    "node_types": {},
                    "edge_types": {},
                    "avg_nodes_per_schema": 0,
                    "avg_edges_per_schema": 0,
                }
                yield f"data: {json.dumps({'type': 'complete', 'data': result})}\n\n"
                return

            total_schemas = 0
            all_databases = {}
            all_domains = {}
            all_node_types = {}
            all_edge_types = {}
            total_nodes = 0
            total_edges = 0
            splits_data = {}

            total_to_process = 0
            cached_schemas = {}
            for split in ["train", "val", "test"]:
                split_path_str = f"{data_path_str}/{split}"
                if fops.directory_exists(split_path_str):
                    all_items = fops.list_directory(split_path_str)
                    schemas = [item for item in all_items if not item.endswith(".gitkeep") and not item.endswith(".json")]
                    cached_schemas[split] = schemas
                    total_to_process += len(schemas)
                else:
                    cached_schemas[split] = []

            yield f"data: {json.dumps({'type': 'log', 'message': f'Found {total_to_process} schemas to process'})}\n\n"
            yield f"data: {json.dumps({'type': 'progress', 'progress': 1, 'message': 'Starting processing...'})}\n\n"

            processed = 0
            for split in ["train", "val", "test"]:
                schemas = cached_schemas.get(split, [])
                if not schemas:
                    continue

                yield f"data: {json.dumps({'type': 'log', 'message': f'Processing {len(schemas)} schemas in {split}...'})}\n\n"
                yield f"data: {json.dumps({'type': 'progress', 'progress': int((processed / total_to_process) * 100) if total_to_process > 0 else 0, 'message': f'Starting {split}...'})}\n\n"

                split_count = 0
                split_databases = {}
                split_domains = {}

                for idx, schema_dir_path in enumerate(schemas):
                    processed_now = processed + idx
                    progress = int((processed_now / total_to_process) * 100) if total_to_process > 0 else 0
                    if idx % 10 == 0:
                        yield f"data: {json.dumps({'type': 'progress', 'progress': progress, 'message': f'Processing {split}: {idx}/{len(schemas)}'})}\n\n"

                    schema_name = schema_dir_path.rstrip("/").split("/")[-1]
                    if not schema_name:
                        continue

                    json_file_path = f"{schema_dir_path}/schema_dependencies.json"
                    try:
                        deps = fops.read_json_file(json_file_path)
                        yield ":keepalive\n\n"
                        split_count += 1

                        parts = schema_name.split("_")
                        if len(parts) >= 4:
                            db_type = parts[0]
                            domain_parts = parts[1:-2]
                            domain = "_".join(domain_parts) if domain_parts else "unknown"
                            split_databases[db_type] = split_databases.get(db_type, 0) + 1
                            split_domains[domain] = split_domains.get(domain, 0) + 1
                            all_databases[db_type] = all_databases.get(db_type, 0) + 1
                            all_domains[domain] = all_domains.get(domain, 0) + 1

                        for node in deps.get("nodes", []):
                            node_type = node.get("type", "unknown")
                            all_node_types[node_type] = all_node_types.get(node_type, 0) + 1
                            total_nodes += 1
                        for edge in deps.get("edges", []):
                            edge_type = edge.get("type", "unknown")
                            all_edge_types[edge_type] = all_edge_types.get(edge_type, 0) + 1
                            total_edges += 1
                    except Exception:
                        pass

                processed += len(schemas)
                total_schemas += split_count
                splits_data[split] = {"schema_count": split_count, "databases": split_databases, "domains": split_domains}
                yield f"data: {json.dumps({'type': 'log', 'message': f'✓ Completed {split}: {split_count} valid schemas'})}\n\n"

            result = {
                "total_schemas": total_schemas,
                "splits": splits_data,
                "databases": all_databases,
                "domains": all_domains,
                "node_types": all_node_types,
                "edge_types": all_edge_types,
                "avg_nodes_per_schema": total_nodes / total_schemas if total_schemas > 0 else 0,
                "avg_edges_per_schema": total_edges / total_schemas if total_schemas > 0 else 0,
            }

            try:
                cache_path = get_cache_path()
                fops.ensure_directory_exists(cache_path)
                cache_file = f"{cache_path}/ground_truth_metrics.json"
                cache_timestamp_file = f"{cache_path}/ground_truth_metrics_timestamp.txt"
                fops.write_json_file(cache_file, result)
                fops.write_file_content(cache_timestamp_file, datetime.now().isoformat())
                if fops.file_exists(cache_file) and fops.file_exists(cache_timestamp_file):
                    yield f"data: {json.dumps({'type': 'log', 'message': '✓ Results cached for future requests'})}\n\n"
            except Exception:
                pass

            yield f"data: {json.dumps({'type': 'complete', 'data': result})}\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'type': 'error', 'message': str(e)})}\n\n"

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "GET, OPTIONS",
            "Access-Control-Allow-Headers": "*",
        },
    )

