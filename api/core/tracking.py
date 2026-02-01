from __future__ import annotations

import os
import threading
import time
from collections import deque
from datetime import datetime
from typing import Any, Dict

from fastapi import Request

# Global request tracking (thread-safe). Note: per-worker in multi-worker mode.
active_requests = 0
active_requests_lock = threading.Lock()
peak_active_requests = 0
total_requests_served = 0
recent_requests = deque(maxlen=50)

UVICORN_WORKERS = int(os.getenv("UVICORN_WORKERS", "4"))

# Track current running requests
current_requests: Dict[int, Dict[str, Any]] = {}
current_requests_lock = threading.Lock()

# Track background tasks (extractions, long-running operations)
background_tasks_tracker: Dict[str, Dict[str, Any]] = {}
background_tasks_lock = threading.Lock()

# Track active users
active_users_tracker: Dict[str, Dict[str, Any]] = {}
active_users_lock = threading.Lock()

# Track user journey
user_journey_tracker: Dict[str, list] = {}
user_journey_lock = threading.Lock()
MAX_JOURNEY_EVENTS_PER_USER = 100

# In-memory cache for extraction progress
extraction_progress_cache: Dict[str, Dict[str, Any]] = {}
extraction_progress_lock = threading.Lock()


def track_background_task_start(task_id: str, task_name: str) -> None:
    with background_tasks_lock:
        background_tasks_tracker[task_id] = {"task_name": task_name, "start_time": time.time()}
    print(f"[BACKGROUND TASK] Started tracking: {task_name} (id: {task_id})")


def track_background_task_end(task_id: str) -> None:
    task_info = None
    with background_tasks_lock:
        task_info = background_tasks_tracker.pop(task_id, None)
    if task_info:
        duration = time.time() - task_info["start_time"]
        print(f"[BACKGROUND TASK] Completed: {task_info['task_name']} after {duration:.1f}s")

    if task_id.startswith("extraction_"):
        session_id = task_id.replace("extraction_", "")
        with extraction_progress_lock:
            extraction_progress_cache.pop(session_id, None)


def track_user_activity(user_id: str, username: str | None = None) -> None:
    current_time = time.time()
    with active_users_lock:
        if user_id in active_users_tracker:
            active_users_tracker[user_id]["last_activity"] = current_time
            if username:
                active_users_tracker[user_id]["username"] = username
        else:
            active_users_tracker[user_id] = {
                "username": username or user_id,
                "last_activity": current_time,
                "active_since": current_time,
            }


def get_active_users():
    current_time = time.time()
    active_threshold = 300
    active = []
    with active_users_lock:
        to_remove = []
        for user_id, user_info in active_users_tracker.items():
            if current_time - user_info["last_activity"] > active_threshold:
                to_remove.append(user_id)
            else:
                active.append(
                    {
                        "user_id": user_id,
                        "username": user_info["username"],
                        "active_for_seconds": int(current_time - user_info["active_since"]),
                    }
                )
        for user_id in to_remove:
            del active_users_tracker[user_id]
    return active


def track_user_journey(user_id: str, action: str, page: str | None = None, details: dict | None = None):
    current_time = time.time()
    event = {"action": action, "timestamp": current_time, "page": page, "details": details or {}}
    with user_journey_lock:
        user_journey_tracker.setdefault(user_id, []).append(event)
        if len(user_journey_tracker[user_id]) > MAX_JOURNEY_EVENTS_PER_USER:
            user_journey_tracker[user_id] = user_journey_tracker[user_id][-MAX_JOURNEY_EVENTS_PER_USER:]


def get_user_journey_summary():
    with user_journey_lock:
        action_counts: Dict[str, int] = {}
        page_visits: Dict[str, int] = {}
        user_activity_summary: Dict[str, Any] = {}

        for user_id, events in user_journey_tracker.items():
            user_activity_summary[user_id] = {
                "total_actions": len(events),
                "first_seen": min([e["timestamp"] for e in events]) if events else 0,
                "last_seen": max([e["timestamp"] for e in events]) if events else 0,
                "actions": {},
            }
            for event in events:
                action = event["action"]
                action_counts[action] = action_counts.get(action, 0) + 1
                user_activity_summary[user_id]["actions"][action] = (
                    user_activity_summary[user_id]["actions"].get(action, 0) + 1
                )
                if event.get("page"):
                    page_visits[event["page"]] = page_visits.get(event["page"], 0) + 1

        return {
            "action_counts": action_counts,
            "page_visits": page_visits,
            "user_activity": user_activity_summary,
            "total_events_tracked": sum(len(events) for events in user_journey_tracker.values()),
        }


async def track_journey_middleware(request: Request, call_next):
    from api.core.identity import get_current_user_id

    try:
        user_id = get_current_user_id(request)
    except Exception:
        user_id = None

    path = request.url.path
    method = request.method

    if user_id and not path.startswith("/health") and not path.startswith("/_next"):
        track_user_activity(user_id)
        action = None
        page = None

        if path == "/api/upload-sources" and method == "POST":
            action = "upload_files"
            page = "/upload"
        elif path == "/api/extract-dependencies" and method == "POST":
            action = "extract_dependencies"
            page = "/extract"
        elif path.startswith("/api/extract-from-images") and method == "POST":
            action = "extract_from_images"
            page = "/extract"
        elif path.startswith("/api/extraction-history"):
            action = "view_history"
            page = "/history"
        elif path.startswith("/api/extraction-session"):
            action = "view_session_details"
        elif path == "/api/feedback" and method == "POST":
            action = "submit_feedback"
            page = "/feedback"
        elif path == "/api/backlog" and method == "POST":
            action = "submit_feature_request"
            page = "/product-backlog"
        elif path.startswith("/api/backlog/") and "vote" in path:
            action = "vote_feature"
            page = "/product-backlog"
        elif path == "/api/run-tests" and method == "POST":
            action = "run_tests"
            page = "/run-tests"
        elif path == "/api/generate-data" and method == "POST":
            action = "generate_training_data"
            page = "/generate"
        elif path == "/api/validate-data" and method == "POST":
            action = "validate_data"
            page = "/validate"
        elif path == "/api/merge-extractions" and method == "POST":
            action = "merge_extractions"
            page = "/merge-extractions"
        elif path.startswith("/api/admin/analytics"):
            action = "view_analytics"
            page = "/admin/analytics"

        if action and action != "check_auth":
            track_user_journey(user_id, action, page)

    response = await call_next(request)
    return response


async def track_and_log_requests(request: Request, call_next):
    global active_requests, peak_active_requests, total_requests_served

    request_id = id(request)
    start_time = time.time()

    with active_requests_lock:
        active_requests += 1
        total_requests_served += 1
        peak_active_requests = max(peak_active_requests, active_requests)

    with current_requests_lock:
        current_requests[request_id] = {
            "method": request.method,
            "path": request.url.path,
            "start_time": start_time,
        }

    try:
        response = await call_next(request)
        duration = time.time() - start_time
        recent_requests.append(
            {
                "method": request.method,
                "path": request.url.path,
                "status": response.status_code,
                "duration": round(duration, 3),
                "timestamp": datetime.now().isoformat(),
            }
        )
        return response
    finally:
        with active_requests_lock:
            active_requests -= 1
        with current_requests_lock:
            current_requests.pop(request_id, None)


async def initialize_results_file():
    # Mirrors prior behavior: ensure results file exists at startup.
    from api import file_operations as fops
    from api.core.config import LOCAL_TRAINING_RESULTS_PATH_SQL, get_results_file_path

    try:
        fops.ensure_directory_exists(LOCAL_TRAINING_RESULTS_PATH_SQL)
        results_file = get_results_file_path()
        if not fops.file_exists(results_file):
            fops.write_json_file(results_file, {"runs": []})
    except Exception as e:
        print(f"[STARTUP] Warning: Could not initialize results file: {e}")

