from __future__ import annotations

import logging
import os
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Form, HTTPException, Request
from fastapi.responses import JSONResponse

from api import file_operations as fops
from api.core.config import CONFIG, get_databricks_token
from api.core.identity import get_country_from_request, get_current_user_id
from api.security.audit import log_security_event
from api.services.session_store import load_session, save_session, set_session_secret

logger = logging.getLogger(__name__)

router = APIRouter()


@router.get("/api/databricks/config")
async def get_databricks_config():
    databricks_host = os.environ.get("DATABRICKS_HOST", "")
    sql_http_path = os.environ.get("DATABRICKS_SQL_HTTP_PATH", "")
    workspace_url = os.environ.get("DATABRICKS_WORKSPACE_URL") or databricks_host

    token = get_databricks_token()
    has_token = bool(token)

    server_hostname = databricks_host.replace("https://", "").replace("http://", "")
    return {
        "server_hostname": server_hostname,
        "http_path": sql_http_path,
        "workspace_url": workspace_url,
        "has_token": has_token,
        "is_configured": bool(databricks_host and sql_http_path),
        "message": "Pre-configured values loaded" if databricks_host else "No configuration found",
    }


@router.post("/api/databricks/test-connection")
async def test_databricks_connection(
    request: Request,
    server_hostname: str = Form(...),
    http_path: str = Form(...),
    access_token: str = Form(...),
    workspace_url: str = Form(...),
):
    try:
        from databricks import sql
        from databricks.sdk.core import Config

        if access_token == "USE_OAUTH" or not access_token:
            access_token = get_databricks_token()

        if server_hostname.startswith("http"):
            server_hostname = server_hostname.replace("https://", "").replace("http://", "")

        if fops.IS_DATABRICKS_APP and access_token:
            cfg = Config()
            connection = sql.connect(server_hostname=cfg.host, http_path=http_path, credentials_provider=lambda: cfg.authenticate)
        elif access_token:
            connection = sql.connect(server_hostname=server_hostname, http_path=http_path, access_token=access_token)
        else:
            raise Exception("No authentication available")

        cursor = connection.cursor()
        cursor.execute("SELECT current_catalog(), current_schema()")
        result = cursor.fetchone()
        cursor.execute("SHOW CATALOGS")
        catalogs = [row[0] for row in cursor.fetchall()]
        connection.close()

        return {
            "success": True,
            "current_catalog": result[0],
            "current_schema": result[1],
            "catalogs": catalogs,
            "message": "Connection successful",
        }
    except Exception as e:
        try:
            user_id = get_current_user_id(request)
            log_security_event(
                event_type="API_ERROR",
                severity="WARNING",
                user_id=user_id,
                resource_type="api_endpoint",
                resource_id="/api/databricks/test-connection",
                description=f"Databricks test connection failed: {type(e).__name__}: {str(e)}",
                details={"server_hostname": server_hostname, "http_path": http_path},
                action_taken="REJECTED",
            )
        except Exception:
            pass
        raise HTTPException(status_code=400, detail=f"Connection failed: {str(e)}")


@router.get("/api/databricks/schemas")
async def list_databricks_schemas(server_hostname: str, http_path: str, access_token: str, catalog: str):
    try:
        from databricks import sql
        from databricks.sdk.core import Config

        if access_token == "USE_OAUTH" or not access_token:
            access_token = get_databricks_token()

        if server_hostname.startswith("http"):
            server_hostname = server_hostname.replace("https://", "").replace("http://", "")

        if fops.IS_DATABRICKS_APP and access_token:
            cfg = Config()
            connection = sql.connect(server_hostname=cfg.host, http_path=http_path, credentials_provider=lambda: cfg.authenticate)
        elif access_token:
            connection = sql.connect(server_hostname=server_hostname, http_path=http_path, access_token=access_token)
        else:
            raise Exception("No authentication available")

        cursor = connection.cursor()
        cursor.execute(f"SHOW SCHEMAS IN {catalog}")
        schemas = [row[0] for row in cursor.fetchall()]
        connection.close()
        return {"schemas": schemas}
    except Exception as e:
        try:
            # No request object here; keep as system-level event
            log_security_event(
                event_type="API_ERROR",
                severity="ERROR",
                user_id="system",
                resource_type="api_endpoint",
                resource_id="/api/databricks/schemas",
                description=f"Failed to load Databricks schemas: {type(e).__name__}: {str(e)}",
                details={"server_hostname": server_hostname, "http_path": http_path, "catalog": catalog},
                action_taken="ERROR",
            )
        except Exception:
            pass
        raise HTTPException(status_code=500, detail=f"Failed to load schemas: {str(e)}")


@router.post("/api/upload-databricks-connection")
async def upload_databricks_connection(
    request: Request,
    server_hostname: str = Form(...),
    http_path: str = Form(...),
    access_token: str = Form(...),
    workspace_url: str = Form(...),
    catalog: str = Form(...),
    schema: str = Form(...),
    include_lineage: bool = Form(True),
    include_ai_parsing: bool = Form(True),
    usecase_id: Optional[str] = Form(None),
):
    user_id = get_current_user_id(request)
    try:
        # Databricks Apps: always use OAuth at runtime (no PAT needed / should not be stored).
        # Local: accept PAT (or USE_OAUTH -> env token), but keep it in memory only.
        if fops.IS_DATABRICKS_APP:
            actual_token = ""
            auth_mode = "oauth"
        else:
            if access_token == "USE_OAUTH" or not access_token:
                actual_token = get_databricks_token()
                auth_mode = "pat" if actual_token else "oauth"
            else:
                actual_token = access_token
                auth_mode = "pat"

        timestamp = int(datetime.now().timestamp())
        session_id = f"{user_id}_databricks_{timestamp}"

        usecase_context = None
        if usecase_id:
            try:
                from api.scripts.lakebase import get_lakebase_connection

                conn = get_lakebase_connection()
                cursor = conn.cursor()
                cursor.execute(
                    """
                    SELECT u.usecase_id, u.usecase_name, u.bu_id,
                           b.bu_name, b.customer_id, c.customer_name
                    FROM usecases u
                    JOIN business_units b ON u.bu_id = b.bu_id
                    JOIN customers c ON b.customer_id = c.customer_id
                    WHERE u.usecase_id = %s AND c.created_by = %s
                """,
                    (usecase_id, user_id),
                )
                row = cursor.fetchone()
                cursor.close()
                conn.close()

                if row:
                    usecase_context = {
                        "usecase_id": row[0],
                        "usecase_name": row[1],
                        "bu_id": row[2],
                        "bu_name": row[3],
                        "customer_id": row[4],
                        "customer_name": row[5],
                    }
            except Exception as e:
                logger.warning(f"Failed to load usecase context: {e}")

        session = {
            "session_id": session_id,
            "user_id": user_id,
            "source_type": "databricks_catalog",
            "status": "uploaded",
            "connection_details": {
                "server_hostname": server_hostname,
                "http_path": http_path,
                "workspace_url": workspace_url,
                "catalog": catalog,
                "schema": schema,
                "auth_mode": auth_mode,
            },
            "extraction_options": {"include_lineage": include_lineage, "include_ai_parsing": include_ai_parsing},
            "usecase_id": usecase_id,
            "usecase_context": usecase_context,
            "created_at": datetime.now().isoformat(),
            "created_by": user_id,
            "country": get_country_from_request(request),
        }

        # Store token in memory only (local dev). Never persisted.
        if actual_token:
            set_session_secret(session_id, "access_token", actual_token)

        save_session(session_id, session)

        return {"session_id": session_id, "message": f"Connection details saved for {catalog}.{schema}"}
    except Exception as e:
        logger.error(f"Failed to create session: {e}")
        try:
            log_security_event(
                event_type="API_ERROR",
                severity="ERROR",
                user_id=user_id,
                resource_type="api_endpoint",
                resource_id="/api/upload-databricks-connection",
                description=f"Failed to save Databricks connection: {type(e).__name__}: {str(e)}",
                details={"catalog": catalog, "schema": schema},
                action_taken="ERROR",
            )
        except Exception:
            pass
        raise HTTPException(status_code=500, detail=f"Failed to save connection: {str(e)}")


@router.post("/api/databricks/compare-extraction")
async def compare_extraction_to_databricks(
    request: Request,
    session_id: str = Form(...),
    server_hostname: str = Form(...),
    http_path: str = Form(...),
    access_token: str = Form("USE_OAUTH"),
    workspace_url: str = Form(""),
    catalog: str = Form(...),
    schema: str = Form(...),
    include_lineage: bool = Form(True),
):
    """
    Compare an extraction session's objects/relationships to what's present in a Databricks UC catalog+schema.

    Returns both graphs so the UI can render a side-by-side (top/bottom) compare view.
    """
    user_id = get_current_user_id(request)
    session = load_session(session_id, current_user_id=user_id, validate_ownership=True)

    result = session.get("result") or {}
    details = result.get("details") or {}
    extraction_nodes = details.get("nodes") or []
    extraction_edges = details.get("edges") or []

    try:
        from api.databricks_catalog_extractor import DatabricksCatalogExtractor

        if access_token == "USE_OAUTH" or not access_token:
            access_token = get_databricks_token()

        if server_hostname.startswith("http"):
            server_hostname = server_hostname.replace("https://", "").replace("http://", "")

        extractor = DatabricksCatalogExtractor(
            server_hostname=server_hostname,
            http_path=http_path,
            access_token=access_token or "",
            workspace_url=workspace_url or server_hostname,
        )

        metadata = extractor.extract_catalog_metadata(
            catalog=catalog, schema=schema, include_lineage=include_lineage
        )
        erd = extractor.generate_erd(metadata, dependencies=None)
        extractor.close()

        return {
            "session_id": session_id,
            "databricks": {
                "catalog": catalog,
                "schema": schema,
                "nodes": erd.get("nodes", []),
                "edges": erd.get("edges", []),
                "statistics": erd.get("statistics", {}),
                "extracted_at": metadata.get("extracted_at"),
            },
            "extraction": {
                "nodes": extraction_nodes,
                "edges": extraction_edges,
            },
        }
    except HTTPException:
        raise
    except Exception as e:
        try:
            log_security_event(
                event_type="API_ERROR",
                severity="ERROR",
                user_id=user_id,
                session_id=session_id,
                resource_type="api_endpoint",
                resource_id="/api/databricks/compare-extraction",
                description=f"Compare extraction to Databricks failed: {type(e).__name__}: {str(e)}",
                details={"catalog": catalog, "schema": schema},
                action_taken="ERROR",
            )
        except Exception:
            pass
        raise HTTPException(status_code=500, detail=f"Compare failed: {type(e).__name__}: {str(e)}")


@router.get("/api/debug/lakebase-connection")
async def debug_lakebase_connection():
    """Debug endpoint to check Lakebase connection and permissions"""
    try:
        from api.scripts.lakebase import get_lakebase_connection

        results = {
            "connection": "attempting...",
            "current_user": None,
            "current_database": None,
            "current_schema": None,
            "search_path": None,
            "roles_sample": [],
            "service_principal_role_exists": False,
            "schemas": [],
            "tables_in_datagraph_metadata": [],
            "customers_table_accessible": False,
            "permissions_on_customers": [],
            "error": None,
        }

        try:
            conn = get_lakebase_connection()
            cursor = conn.cursor()

            cursor.execute("SELECT current_user, current_database(), current_schema()")
            user, db, schema = cursor.fetchone()
            results["connection"] = "success"
            results["current_user"] = user
            results["current_database"] = db
            results["current_schema"] = schema

            cursor.execute("SHOW search_path")
            results["search_path"] = cursor.fetchone()[0]

            cursor.execute(
                """
                SELECT rolname FROM pg_roles
                WHERE rolname = 'a29249bf-ce41-42bd-a2b3-0891c76f76b8'
            """
            )
            results["service_principal_role_exists"] = cursor.fetchone() is not None

            cursor.execute("SELECT rolname FROM pg_roles LIMIT 10")
            results["roles_sample"] = [r[0] for r in cursor.fetchall()]

            cursor.execute("SELECT schema_name FROM information_schema.schemata")
            results["schemas"] = [s[0] for s in cursor.fetchall()]

            cursor.execute(
                """
                SELECT table_name FROM information_schema.tables
                WHERE table_schema = 'datagraph_metadata'
                ORDER BY table_name
            """
            )
            results["tables_in_datagraph_metadata"] = [t[0] for t in cursor.fetchall()]

            try:
                cursor.execute("SELECT COUNT(*) FROM customers")
                count = cursor.fetchone()[0]
                results["customers_table_accessible"] = True
                results["customers_count"] = count
            except Exception as e:
                results["customers_table_accessible"] = False
                results["customers_access_error"] = str(e)

            cursor.execute(
                """
                SELECT grantee, privilege_type
                FROM information_schema.table_privileges
                WHERE table_schema = 'datagraph_metadata'
                  AND table_name = 'customers'
                ORDER BY grantee, privilege_type
            """
            )
            results["permissions_on_customers"] = [{"grantee": r[0], "privilege": r[1]} for r in cursor.fetchall()]

            cursor.close()
            conn.close()
        except Exception as e:
            import traceback

            results["connection"] = "failed"
            results["error"] = str(e)
            results["traceback"] = traceback.format_exc()

        return JSONResponse(content=results)
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": "Failed to run diagnostics", "details": str(e)})

