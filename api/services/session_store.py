from __future__ import annotations

import os
from typing import Any, Dict

from fastapi import HTTPException

from api import file_operations as fops
from api.core.config import PROJECT_ROOT


_SESSION_SECRETS: dict[str, dict[str, Any]] = {}


def set_session_secret(session_id: str, key: str, value: Any) -> None:
    """
    Store sensitive values in memory only (never persisted to disk).
    Note: This is process-local. In multi-worker deployments, each worker has its own store.
    """
    if not session_id or not key:
        return
    _SESSION_SECRETS.setdefault(session_id, {})[key] = value


def get_session_secret(session_id: str, key: str, default: Any = None) -> Any:
    return _SESSION_SECRETS.get(session_id, {}).get(key, default)


def clear_session_secrets(session_id: str) -> None:
    _SESSION_SECRETS.pop(session_id, None)


def get_sessions_path() -> str:
    """Get path for session metadata storage in Volume or local filesystem."""
    if fops.IS_DATABRICKS_APP and not fops.USE_LOCAL_FILES:
        uc_catalog = os.environ.get("UC_CATALOG", "")
        uc_schema = os.environ.get("UC_SCHEMA", "")
        uc_volume = os.environ.get("UC_VOLUME", "")
        return f"/Volumes/{uc_catalog}/{uc_schema}/{uc_volume}/sessions"
    return str(PROJECT_ROOT / "data" / "sessions")


def save_session(session_id: str, session_data: Dict[str, Any]) -> None:
    sessions_path = get_sessions_path()
    fops.ensure_directory_exists(sessions_path)
    session_file = f"{sessions_path}/{session_id}.json"
    # Never persist access tokens in session JSON.
    # (Used for Databricks catalog extraction; in Apps we use OAuth, in local we keep PAT in memory.)
    try:
        cd = session_data.get("connection_details")
        if isinstance(cd, dict) and "access_token" in cd:
            cd.pop("access_token", None)
    except Exception:
        pass
    fops.write_json_file(session_file, session_data)


def load_session(session_id: str, current_user_id: str | None = None, validate_ownership: bool = False) -> Dict[str, Any]:
    sessions_path = get_sessions_path()
    session_file = f"{sessions_path}/{session_id}.json"
    if not fops.file_exists(session_file):
        raise HTTPException(status_code=404, detail="Session not found")

    session_data = fops.read_json_file(session_file)

    if validate_ownership and current_user_id:
        session_user = session_data.get("user_id", "")
        if session_user != current_user_id:
            raise HTTPException(status_code=403, detail="Access denied: This session belongs to another user")

    return session_data

