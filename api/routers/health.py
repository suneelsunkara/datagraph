from __future__ import annotations

import time
from datetime import datetime

from fastapi import APIRouter

from api.core.config import IS_DATABRICKS_APP
from api.core.tracking import (
    UVICORN_WORKERS,
    active_requests,
    background_tasks_lock,
    background_tasks_tracker,
    current_requests,
    current_requests_lock,
    extraction_progress_cache,
    extraction_progress_lock,
    get_active_users,
    peak_active_requests,
    recent_requests,
    total_requests_served,
)

router = APIRouter()


@router.get("/health")
@router.get("/api/health")
def health_check():
    """
    ULTRA-FAST health check endpoint optimized for extraction workloads.
    Returns immediately with cached data to avoid blocking busy workers.
    """
    utilization_percent = int((active_requests / UVICORN_WORKERS) * 100) if UVICORN_WORKERS > 0 else 0

    # Skip expensive system metrics under high load
    if utilization_percent >= 75:
        memory_mb = 0
        cpu_percent = 0
    else:
        try:
            import psutil

            current_process = psutil.Process()
            parent_process = current_process.parent()

            if parent_process and parent_process.name() in ["python", "python3", "uvicorn"]:
                processes = [parent_process] + parent_process.children(recursive=True)
            else:
                processes = [current_process]

            total_memory_mb = 0.0
            total_cpu_percent = 0.0
            for proc in processes:
                try:
                    memory_info = proc.memory_info()
                    total_memory_mb += memory_info.rss / 1024 / 1024
                    total_cpu_percent += proc.cpu_percent(interval=0)
                except (psutil.NoSuchProcess, psutil.AccessDenied):
                    continue

            memory_mb = total_memory_mb
            cpu_percent = total_cpu_percent
        except Exception:
            memory_mb = 0
            cpu_percent = 0

    slow_requests = [r for r in list(recent_requests) if r.get("duration", 0) > 5.0]

    current_time = time.time()
    running_requests = []
    with current_requests_lock:
        for req_info in current_requests.values():
            duration = current_time - req_info["start_time"]
            if "/health" not in req_info["path"]:
                running_requests.append(
                    {
                        "method": req_info["method"],
                        "path": req_info["path"],
                        "duration": round(duration, 1),
                    }
                )

    with background_tasks_lock:
        for task_info in background_tasks_tracker.values():
            duration = current_time - task_info["start_time"]
            running_requests.append(
                {"method": "BACKGROUND", "path": task_info["task_name"], "duration": round(duration, 1)}
            )

    has_extraction = False
    extraction_duration = 0.0
    extraction_session_id = None
    with background_tasks_lock:
        for task_id, task_info in background_tasks_tracker.items():
            if "Extraction" in task_info["task_name"]:
                has_extraction = True
                extraction_duration = round(current_time - task_info["start_time"], 1)
                if task_id.startswith("extraction_"):
                    extraction_session_id = task_id.replace("extraction_", "")
                break

    extraction_progress_data = None
    if has_extraction and extraction_session_id:
        with extraction_progress_lock:
            extraction_progress_data = extraction_progress_cache.get(extraction_session_id)

    if has_extraction:
        status = "busy_extracting"
        if extraction_progress_data:
            message = (
                "Extraction in progress: "
                f"{extraction_progress_data.get('message', 'Processing...')} "
                f"({extraction_progress_data.get('percent', 0)}%)"
            )
        else:
            message = f"Extraction in progress ({extraction_duration}s) - health checks may be slower"
    elif utilization_percent >= 100:
        status = "at_capacity"
        message = "All workers busy - new requests will queue"
    elif utilization_percent >= 75:
        status = "high_load"
        message = "Most workers busy - may experience delays"
    elif utilization_percent >= 50:
        status = "moderate_load"
        message = "Some workers busy"
    else:
        status = "healthy"
        message = "Workers available"

    active_users_list = get_active_users()

    response_data = {
        "status": status,
        "message": message,
        "timestamp": datetime.now().isoformat(),
        "environment": "databricks_app" if IS_DATABRICKS_APP else "local",
        "workers": {
            "total": UVICORN_WORKERS,
            "active": active_requests,
            "available": max(0, UVICORN_WORKERS - active_requests),
            "utilization_percent": utilization_percent,
        },
        "system": {"memory_mb": round(memory_mb, 1), "cpu_percent": round(cpu_percent, 1)},
        "metrics": {
            "running_requests": running_requests,
            "peak_concurrent": peak_active_requests,
            "recent_slow_requests": len(slow_requests),
        },
        "active_users": {"count": len(active_users_list), "users": active_users_list},
    }
    if extraction_progress_data:
        response_data["extraction_progress"] = extraction_progress_data
    return response_data


@router.get("/metrics")
def prometheus_metrics():
    """
    Prometheus-style metrics endpoint for Grafana/Databricks monitoring.
    """
    utilization_percent = int((active_requests / UVICORN_WORKERS) * 100) if UVICORN_WORKERS > 0 else 0

    try:
        import psutil

        current_process = psutil.Process()
        parent_process = current_process.parent()
        if parent_process and parent_process.name() in ["python", "python3", "uvicorn"]:
            processes = [parent_process] + parent_process.children(recursive=True)
        else:
            processes = [current_process]

        total_memory_bytes = 0
        total_cpu_percent = 0.0
        for proc in processes:
            try:
                memory_info = proc.memory_info()
                total_memory_bytes += memory_info.rss
                total_cpu_percent += proc.cpu_percent(interval=0)
            except (psutil.NoSuchProcess, psutil.AccessDenied):
                continue

        memory_mb = total_memory_bytes / 1024 / 1024
        cpu_percent = total_cpu_percent
    except Exception:
        memory_mb = 0
        cpu_percent = 0

    metrics_lines = [
        "# HELP datagraph_workers_total Total number of configured uvicorn workers",
        "# TYPE datagraph_workers_total gauge",
        f"datagraph_workers_total {UVICORN_WORKERS}",
        "# HELP datagraph_active_requests Current number of active requests",
        "# TYPE datagraph_active_requests gauge",
        f"datagraph_active_requests {active_requests}",
        "# HELP datagraph_worker_utilization_percent Worker utilization percentage",
        "# TYPE datagraph_worker_utilization_percent gauge",
        f"datagraph_worker_utilization_percent {utilization_percent}",
        "# HELP datagraph_memory_mb Total memory usage in MB across workers",
        "# TYPE datagraph_memory_mb gauge",
        f"datagraph_memory_mb {memory_mb:.1f}",
        "# HELP datagraph_cpu_percent Total CPU usage percentage across workers",
        "# TYPE datagraph_cpu_percent gauge",
        f"datagraph_cpu_percent {cpu_percent:.1f}",
        "# HELP datagraph_peak_active_requests Peak concurrent requests since startup",
        "# TYPE datagraph_peak_active_requests gauge",
        f"datagraph_peak_active_requests {peak_active_requests}",
        "# HELP datagraph_requests_total Total requests served since startup",
        "# TYPE datagraph_requests_total counter",
        # NOTE: keeping counter line name stable; value is best-effort per worker
        f"datagraph_requests_total {total_requests_served}",
    ]

    # Prefer PlainTextResponse if available; keep dependency light.
    from fastapi.responses import PlainTextResponse

    return PlainTextResponse("\n".join(metrics_lines) + "\n")

