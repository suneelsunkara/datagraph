from __future__ import annotations

from fastapi import FastAPI


def create_app() -> FastAPI:
    """
    Central app factory.

    Keep `api/main.py` as a thin entrypoint so Databricks/App scripts can continue
    to start the server with `api.main:app`.
    """
    app = FastAPI(title="DataGraph AI API", description="AI-Powered Data Dependency Mapping")

    # Core wiring (CORS, middleware, startup hooks)
    from api.core.wiring import wire_app

    wire_app(app)

    # Routers
    # NOTE: `hierarchy_api.py` already exposes its own router and prefixes.
    from api.hierarchy_api import router as hierarchy_router
    from api.routers.admin import router as admin_router
    from api.routers.auth import router as auth_router
    from api.routers.databricks import router as databricks_router
    from api.routers.health import router as health_router
    from api.routers.jobs import router as jobs_router
    from api.routers.models import router as models_router
    from api.routers.schemas import router as schemas_router
    from api.routers.workflow import router as workflow_router
    from api.routers.feedback import router as feedback_router

    app.include_router(hierarchy_router, tags=["hierarchy"])
    app.include_router(health_router, tags=["health"])
    app.include_router(models_router, tags=["models"])
    app.include_router(jobs_router, tags=["jobs"])
    app.include_router(auth_router, tags=["auth"])
    app.include_router(admin_router, tags=["admin"])
    app.include_router(databricks_router, tags=["databricks"])
    app.include_router(schemas_router, tags=["schemas"])
    app.include_router(workflow_router, tags=["workflow"])
    app.include_router(feedback_router, tags=["feedback"])

    return app

