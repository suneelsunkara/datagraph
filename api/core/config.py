from __future__ import annotations

import os
from pathlib import Path
from typing import Dict

from api import file_operations as fops


def load_config() -> Dict[str, str]:
    """Load configuration from environment variables (.env file)."""
    from dotenv import load_dotenv

    load_dotenv()  # Load from .env file in api/ directory

    config: Dict[str, str] = {}
    env_vars = [
        "DATABRICKS_HOST",
        "DATABRICKS_TOKEN",
        "LLAMA_8B_ENDPOINT",
        "LLAMA_70B_ENDPOINT",
        "CLAUDE_SONNET_4_ENDPOINT",
        "CODELLAMA_7B_SQL_EXTRACTION_ENDPOINT",
        "LOCAL_TRAINING_DATA_PATH_SQL",
        "LOCAL_TRAINING_DATA_PATH_NON_SQL",
        "LOCAL_TRAINING_RESULTS_PATH_SQL",
        "LOCAL_TRAINING_RESULTS_PATH_NON_SQL",
        "GPT_5_2_ENDPOINT",
        "ANTHROPIC_API_KEY",
        "DATABRICKS_SQL_HTTP_PATH",
        "DATABRICKS_WORKSPACE_URL",
    ]

    for key in env_vars:
        if key in os.environ:
            config[key] = os.environ[key]

    return config


CONFIG = load_config()
PROJECT_ROOT = Path(__file__).resolve().parents[2]
IS_DATABRICKS_APP = fops.IS_DATABRICKS_APP

# Subpaths (portable)
TRAINING_DATA_PATH_SQL_SUBPATH = os.environ.get("TRAINING_DATA_PATH_SQL", "training/sql_sources")
TRAINING_DATA_PATH_NON_SQL_SUBPATH = os.environ.get("TRAINING_DATA_PATH_NON_SQL", "training/non_sql_sources")
TRAINING_RESULTS_PATH_SQL_SUBPATH = os.environ.get("TRAINING_RESULTS_PATH_SQL", "results/sql_sources")
TRAINING_RESULTS_PATH_NON_SQL_SUBPATH = os.environ.get("TRAINING_RESULTS_PATH_NON_SQL", "results/non_sql_sources")
EXTRACTION_PATH_SQL_SUBPATH = os.environ.get("EXTRACTION_PATH_SQL", "extracts/sql_sources")
EXTRACTION_PATH_NON_SQL_SUBPATH = os.environ.get("EXTRACTION_PATH_NON_SQL", "extracts/non_sql_sources")
EXTRACTION_PATH_IMAGE_SUBPATH = os.environ.get("EXTRACTION_PATH_IMAGE", "extracts/image_sources")

# Full paths (env aware)
LOCAL_TRAINING_DATA_PATH_SQL = fops.get_full_path(TRAINING_DATA_PATH_SQL_SUBPATH)
LOCAL_TRAINING_DATA_PATH_NON_SQL = fops.get_full_path(TRAINING_DATA_PATH_NON_SQL_SUBPATH)
LOCAL_TRAINING_RESULTS_PATH_SQL = fops.get_full_path(TRAINING_RESULTS_PATH_SQL_SUBPATH)
LOCAL_TRAINING_RESULTS_PATH_NON_SQL = fops.get_full_path(TRAINING_RESULTS_PATH_NON_SQL_SUBPATH)
LOCAL_EXTRACTION_PATH_SQL = fops.get_full_path(EXTRACTION_PATH_SQL_SUBPATH)
LOCAL_EXTRACTION_PATH_NON_SQL = fops.get_full_path(EXTRACTION_PATH_NON_SQL_SUBPATH)
LOCAL_EXTRACTION_PATH_IMAGE = fops.get_full_path(EXTRACTION_PATH_IMAGE_SUBPATH)

# Backward-compat defaults
LOCAL_DATA_PATH = LOCAL_TRAINING_DATA_PATH_SQL
LOCAL_RESULTS_PATH = LOCAL_TRAINING_RESULTS_PATH_SQL

# Hierarchical base
VOLUME_BASE_PATH = fops.get_full_path("").rstrip("/")


def get_training_data_path(source_type: str = "sql_sources") -> str:
    if source_type == "non_sql_sources":
        return LOCAL_TRAINING_DATA_PATH_NON_SQL
    return LOCAL_TRAINING_DATA_PATH_SQL


def get_training_results_path(source_type: str = "sql_sources") -> str:
    if source_type == "non_sql_sources":
        return LOCAL_TRAINING_RESULTS_PATH_NON_SQL
    return LOCAL_TRAINING_RESULTS_PATH_SQL


def get_extraction_path(source_type: str = "sql_sources") -> str:
    if source_type == "non_sql_sources":
        return LOCAL_EXTRACTION_PATH_NON_SQL
    if source_type == "image_sources":
        return LOCAL_EXTRACTION_PATH_IMAGE
    return LOCAL_EXTRACTION_PATH_SQL


def get_results_file_path() -> str:
    return f"{LOCAL_TRAINING_RESULTS_PATH_SQL}/test_results_history.json"


def get_databricks_token() -> str:
    """
    Get Databricks authentication token.
    - In local dev: Uses DATABRICKS_TOKEN from env/config
    - In Databricks Apps: Prefer SDK OAuth (WorkspaceClient) and try to extract a bearer token
      for manual REST calls when needed.
    """
    token = os.environ.get("DATABRICKS_TOKEN") or CONFIG.get("DATABRICKS_TOKEN", "")
    if token:
        return token

    if fops.IS_DATABRICKS_APP and fops.WORKSPACE_CLIENT:
        try:
            cfg = fops.WORKSPACE_CLIENT.config
            if hasattr(cfg, "token") and cfg.token:
                return cfg.token
            if hasattr(cfg, "authenticate") and callable(cfg.authenticate):
                headers = cfg.authenticate()
                auth_header = headers.get("Authorization", "")
                if auth_header.startswith("Bearer "):
                    return auth_header[7:]
        except Exception:
            pass

    return ""

