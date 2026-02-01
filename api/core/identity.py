from __future__ import annotations

import os
from datetime import datetime

from fastapi import Request

from api import file_operations as fops


def get_current_user_id(request: Request | None = None) -> str:
    """
    Preserve existing behavior from legacy `main.py`:
    - Databricks Apps: use X-Forwarded-Email/User when present
    - Local: fall back to system user
    """
    import getpass

    # Header-first when request available
    if request is not None:
        user_email = request.headers.get("X-Forwarded-Email") or request.headers.get("X-Forwarded-User")
        if user_email:
            return user_email

    try:
        return getpass.getuser()
    except Exception:
        return "unknown_user"


def get_country_from_request(request: Request | None = None) -> str:
    """
    Preserve geo detection behavior (best-effort).
    """
    if request is None:
        return "Unknown"

    # Common geo headers (reverse proxy / CDN)
    header_candidates = [
        "X-Country",
        "X-Geo-Country",
        "X-Forwarded-Country",
        "CloudFront-Viewer-Country",
        "CF-IPCountry",
    ]
    for h in header_candidates:
        v = request.headers.get(h)
        if v:
            return v

    # Databricks Apps doesn't reliably expose client IP; keep prior fallback.
    return "Unknown"


def is_admin(request: Request) -> bool:
    """
    Preserve existing semantics:
    - Databricks Apps: check `ADMIN_USERS` against X-Forwarded-Email
    - Local: check git email against ADMIN_USERS
    """
    if fops.IS_DATABRICKS_APP:
        user_email = request.headers.get("X-Forwarded-Email")
        if not user_email:
            return False
        admin_users = [u.strip().lower() for u in os.environ.get("ADMIN_USERS", "").split(",") if u.strip()]
        return user_email.lower() in admin_users

    admin_users = [u.strip() for u in os.environ.get("ADMIN_USERS", "").split(",") if u.strip()]
    import subprocess

    try:
        result = subprocess.run(["git", "config", "--get", "user.email"], capture_output=True, text=True, timeout=2)
        if result.returncode == 0:
            git_email = result.stdout.strip()
            return git_email in admin_users
    except Exception:
        pass

    return False

