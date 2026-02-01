from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request

from api import file_operations as fops
from api.core.identity import is_admin
from api.core.tracking import track_user_activity

router = APIRouter()


@router.get("/api/auth/current-user")
def get_current_user(request: Request):
    """
    Get currently authenticated user information.
    - Databricks Apps: Uses request headers (X-Forwarded-User, X-Forwarded-Email)
    - Localhost: Uses system user identity (git config, system username)
    """
    try:
        if fops.IS_DATABRICKS_APP:
            user_email = request.headers.get("X-Forwarded-Email") or request.headers.get("X-Forwarded-User")
            user_name = request.headers.get("X-Forwarded-Preferred-Username") or request.headers.get("X-Forwarded-User")

            if user_email:
                display_name = user_name or user_email.split("@")[0].replace(".", " ").title()
                role = "admin" if is_admin(request) else "user"
                user_data = {
                    "user_id": user_email,
                    "name": display_name,
                    "email": user_email,
                    "org": "databricks",
                    "org_name": "Databricks Workspace",
                    "role": role,
                    "active": True,
                }
                track_user_activity(user_email, display_name)
                return {"success": True, "user": user_data, "authenticated": True, "environment": "databricks"}

            # Fallback: WorkspaceClient gives app service principal identity
            try:
                if fops.WORKSPACE_CLIENT:
                    user_info = fops.WORKSPACE_CLIENT.current_user.me()
                    user_data = {
                        "user_id": str(user_info.id) if user_info.id else user_info.user_name,
                        "name": user_info.display_name or user_info.user_name or "Databricks User",
                        "email": user_info.user_name or "",
                        "org": "databricks",
                        "org_name": "Databricks Workspace",
                        "role": "user",
                        "active": user_info.active,
                    }
                    return {
                        "success": True,
                        "user": user_data,
                        "authenticated": True,
                        "environment": "databricks",
                        "note": "Retrieved from WorkspaceClient (may be app service principal)",
                    }
            except Exception:
                pass

            return {
                "success": True,
                "user": {
                    "user_id": "databricks_app_user",
                    "name": "Databricks App User",
                    "email": "user@databricks.com",
                    "org": "databricks",
                    "org_name": "Databricks Workspace",
                    "role": "user",
                    "active": True,
                },
                "authenticated": True,
                "environment": "databricks",
                "note": "Using fallback user info - no user identity found in headers",
            }

        # Local dev
        import getpass
        import subprocess

        system_user = getpass.getuser()
        git_name = system_user
        git_email = f"{system_user}@localhost"

        try:
            result = subprocess.run(["git", "config", "--get", "user.name"], capture_output=True, text=True, timeout=2)
            if result.returncode == 0 and result.stdout.strip():
                git_name = result.stdout.strip()
        except Exception:
            pass

        try:
            result = subprocess.run(["git", "config", "--get", "user.email"], capture_output=True, text=True, timeout=2)
            if result.returncode == 0 and result.stdout.strip():
                git_email = result.stdout.strip()
        except Exception:
            pass

        role = "admin" if is_admin(request) else "user"
        user_data = {
            "user_id": system_user,
            "name": git_name,
            "email": git_email,
            "org": "localhost",
            "org_name": "Local Development",
            "role": role,
            "active": True,
        }
        track_user_activity(system_user, git_name)
        return {"success": True, "user": user_data, "authenticated": True, "environment": "localhost"}

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get current user: {str(e)}")

