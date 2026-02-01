"""
Thin ASGI entrypoint.

Databricks Apps + local scripts start the backend with `uvicorn api.main:app`,
so keep this file minimal and stable.
"""

from api.app_factory import create_app

app = create_app()

