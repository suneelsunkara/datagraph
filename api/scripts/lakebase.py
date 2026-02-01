"""
Database connection and operations for Lakebase (Managed PostgreSQL)

Lakebase is Databricks' managed PostgreSQL service that integrates with Unity Catalog.
It provides a traditional SQL database for metadata while Delta tables in Unity Catalog
handle large-scale data storage.

Configuration:
- LAKEBASE_INSTANCE: Name of the Lakebase instance (e.g., 'datagraph-metadata-db')
- LAKEBASE_CATALOG: Catalog name in Lakebase (e.g., 'prod_db')
- LAKEBASE_SCHEMA: Schema name in Lakebase (e.g., 'datagraph_metadata')
- DATABRICKS_HOST: Databricks workspace URL (for SDK authentication)
- DATABRICKS_TOKEN: Used for Databricks SDK authentication (automatic in Databricks Apps)

Connection Method:
According to Databricks documentation, Lakebase uses:
1. Databricks SDK to get instance metadata and generate OAuth credentials
2. psycopg2 (PostgreSQL driver) to connect using standard PostgreSQL protocol
3. Short-lived OAuth tokens (must be rotated)

See: https://docs.databricks.com/aws/en/oltp/
"""

import os
import uuid
from typing import Dict, List, Optional, Any
from contextlib import contextmanager
import psycopg2
from databricks.sdk import WorkspaceClient

# Load configuration from environment
LAKEBASE_INSTANCE = os.getenv("LAKEBASE_INSTANCE", "datagraph-metadata-db")
LAKEBASE_CATALOG = os.getenv("LAKEBASE_CATALOG", "prod_db")
LAKEBASE_SCHEMA = os.getenv("LAKEBASE_SCHEMA", "datagraph_metadata")
# Note: LAKEBASE_USER will be auto-detected from Databricks identity if not set
LAKEBASE_USER = os.getenv("LAKEBASE_USER", None)

# Connection state
_workspace_client = None


def get_workspace_client():
    """
    Get or create a Databricks Workspace Client.
    
    Returns:
        WorkspaceClient instance
    """
    global _workspace_client
    if _workspace_client is None:
        _workspace_client = WorkspaceClient()
    return _workspace_client


def get_lakebase_connection():
    """
    Get a connection to Lakebase using PostgreSQL protocol.
    
    This follows the official Databricks documentation:
    1. Use Databricks SDK to get instance metadata and generate OAuth credentials
    2. Connect using psycopg2 with the instance's DNS endpoint
    3. Use short-lived OAuth token for authentication
    
    Returns:
        psycopg2 connection object
    """
    try:
        w = get_workspace_client()
        
        # Check if database API is available in this SDK version
        if not hasattr(w, 'database'):
            raise ConnectionError(
                "Databricks SDK version does not support Lakebase API (.database attribute missing).\n"
                "This typically means:\n"
                "1. databricks-sdk version is too old (need >=0.35.0)\n"
                "2. Running in Databricks Apps environment with older SDK\n"
                "3. Need to update requirements.txt and redeploy\n\n"
                "Solution: Update requirements.txt to 'databricks-sdk>=0.35.0' and redeploy."
            )
        
        # Get current user identity (full email) if LAKEBASE_USER not set
        user_email = LAKEBASE_USER
        if not user_email:
            current_user = w.current_user.me()
            user_email = current_user.user_name  # e.g., 'suneel.sunkara@databricks.com'
        
        # Get instance metadata to get the connection endpoint
        instance = w.database.get_database_instance(name=LAKEBASE_INSTANCE)
        
        # Generate short-lived OAuth token
        cred = w.database.generate_database_credential(
            request_id=str(uuid.uuid4()),
            instance_names=[LAKEBASE_INSTANCE]
        )
        
        # Connect using standard PostgreSQL protocol
        # Per Databricks docs: use full email as user, OAuth token as password
        connection = psycopg2.connect(
            host=instance.read_write_dns,      # Instance DNS endpoint
            dbname="databricks_postgres",       # Default database name
            user=user_email,                    # Full Databricks email (auto-detected)
            password=cred.token,                # Short-lived OAuth token
            sslmode="require"                   # Always use SSL
        )
        
        # Set the search path to our schema (with quotes for safety)
        with connection.cursor() as cursor:
            cursor.execute(f'SET search_path TO "{LAKEBASE_SCHEMA}", public;')
            connection.commit()
        
        return connection
        
    except Exception as e:
        raise ConnectionError(
            f"Failed to connect to Lakebase instance '{LAKEBASE_INSTANCE}': {e}\n"
            f"Ensure the instance exists and you have access permissions."
        )


@contextmanager
def get_db_connection():
    """
    Context manager for database connections.
    
    Usage:
        with get_db_connection() as conn:
            with conn.cursor() as cursor:
                cursor.execute("SELECT * FROM customers")
                results = cursor.fetchall()
    """
    conn = get_lakebase_connection()
    try:
        yield conn
    finally:
        conn.close()


def execute_query(query: str, params: tuple = None, fetch: bool = True) -> Optional[List[tuple]]:
    """
    Execute a single query and optionally fetch results.
    
    Args:
        query: SQL query to execute
        params: Query parameters (for parameterized queries)
        fetch: Whether to fetch and return results
        
    Returns:
        List of tuples if fetch=True, None otherwise
    """
    with get_db_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute(query, params)
            if fetch:
                return cursor.fetchall()
            conn.commit()
            return None


def execute_many(query: str, params_list: List[tuple]) -> None:
    """
    Execute a query multiple times with different parameters.
    
    Args:
        query: SQL query to execute
        params_list: List of parameter tuples
    """
    with get_db_connection() as conn:
        with conn.cursor() as cursor:
            cursor.executemany(query, params_list)
        conn.commit()


def register_lakebase_in_uc() -> bool:
    """
    Register Lakebase database in Unity Catalog (one-time setup).
    
    This makes Lakebase tables queryable from:
    - Notebooks
    - SQL Warehouses
    - Databricks SQL Analytics
    - Your FastAPI application (via any SQL warehouse)
    
    The registered catalog is READ-ONLY in Unity Catalog.
    Writes still go directly to Lakebase via psycopg2.
    
    See: https://docs.databricks.com/aws/en/oltp/instances/register-uc
    
    Returns:
        True if successful or already registered, False otherwise
    """
    try:
        from databricks.sdk.service.database import DatabaseCatalog
        
        w = get_workspace_client()
        
        # Check if catalog already exists
        try:
            existing = w.database.get_database_catalog(name=LAKEBASE_CATALOG)
            print(f"   ✓ Lakebase catalog '{LAKEBASE_CATALOG}' already registered in Unity Catalog")
            return True
        except Exception:
            # Catalog doesn't exist, create it
            pass
        
        # Register the Lakebase database in Unity Catalog
        catalog = w.database.create_database_catalog(
            DatabaseCatalog(
                name=LAKEBASE_CATALOG,
                database_instance_name=LAKEBASE_INSTANCE,
                database_name="databricks_postgres",  # Default Postgres database
            )
        )
        
        print(f"   ✓ Registered Lakebase catalog '{catalog.name}' in Unity Catalog")
        print(f"   ✓ Now queryable as: {catalog.name}.{LAKEBASE_SCHEMA}.<table>")
        return True
        
    except Exception as e:
        print(f"   ⚠️  Failed to register Lakebase in Unity Catalog: {e}")
        print(f"   You can register manually using:")
        print(f"   databricks database create-database-catalog {LAKEBASE_CATALOG} {LAKEBASE_INSTANCE} databricks_postgres")
        return False


# ============================================================================
# CENTRALIZED INSERT OPERATIONS - DRY Principle
# ============================================================================
# These functions provide a single source of truth for database INSERT operations,
# preventing code duplication and making schema changes easier to manage.


def test_connection() -> bool:
    """
    Test the Lakebase connection.
    
    Returns:
        True if connection successful, False otherwise
    """
    try:
        print(f"Testing connection to Lakebase instance: {LAKEBASE_INSTANCE}")
        
        with get_db_connection() as conn:
            with conn.cursor() as cursor:
                cursor.execute("SELECT 'Connection successful!' AS status, current_database(), current_schema()")
                result = cursor.fetchone()
                
                print(f"✓ {result[0]}")
                print(f"✓ Connected to database: {result[1]}")
                print(f"✓ Current schema: {result[2]}")
        
        return True
        
    except Exception as e:
        print(f"❌ Connection test failed: {e}")
        return False


def insert_customer(customer_id: str, customer_name: str, created_by: str, 
                   industry: Optional[str] = None, region: Optional[str] = None, 
                   metadata: Optional[Dict] = None) -> bool:
    """
    Centralized function to insert a customer into Lakebase.
    Returns True on success, False on failure.
    """
    try:
        import json
        from datetime import datetime
        conn = get_lakebase_connection()
        cursor = conn.cursor()
        
        cursor.execute("""
            INSERT INTO customers (
                customer_id, customer_name, industry, region, 
                created_by, created_at, updated_at, active, metadata
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
        """, (
            customer_id, customer_name, industry, region,
            created_by, datetime.now(), datetime.now(), True,
            json.dumps(metadata) if metadata else None
        ))
        
        conn.commit()
        cursor.close()
        conn.close()
        return True
    except Exception as e:
        print(f"[LAKEBASE] Error inserting customer: {e}")
        import traceback
        traceback.print_exc()
        return False


def insert_business_unit(bu_id: str, bu_name: str, customer_id: str, created_by: str,
                        description: Optional[str] = None, metadata: Optional[Dict] = None) -> bool:
    """
    Centralized function to insert a business unit into Lakebase.
    Returns True on success, False on failure.
    """
    try:
        import json
        from datetime import datetime
        conn = get_lakebase_connection()
        cursor = conn.cursor()
        
        cursor.execute("""
            INSERT INTO business_units (
                bu_id, bu_name, customer_id, description, 
                created_by, created_at, updated_at, active, metadata
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
        """, (
            bu_id, bu_name, customer_id, description,
            created_by, datetime.now(), datetime.now(), True,
            json.dumps(metadata) if metadata else None
        ))
        
        conn.commit()
        cursor.close()
        conn.close()
        return True
    except Exception as e:
        print(f"[LAKEBASE] Error inserting business unit: {e}")
        import traceback
        traceback.print_exc()
        return False


def insert_usecase(usecase_id: str, usecase_name: str, bu_id: str, customer_id: str, created_by: str,
                  usecase_description: Optional[str] = None, expected_sources: Optional[List[str]] = None,
                  tags: Optional[List[str]] = None, is_active: bool = True, 
                  metadata: Optional[Dict] = None) -> bool:
    """
    Centralized function to insert a usecase into Lakebase.
    Returns True on success, False on failure.
    """
    try:
        import json
        from datetime import datetime
        conn = get_lakebase_connection()
        cursor = conn.cursor()
        
        cursor.execute("""
            INSERT INTO usecases (
                usecase_id, usecase_name, bu_id, customer_id, usecase_description, 
                expected_sources, tags, active, created_by, 
                created_at, updated_at, metadata
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
        """, (
            usecase_id, usecase_name, bu_id, customer_id, usecase_description,
            expected_sources if expected_sources else None,  # Pass list directly for TEXT[]
            tags if tags else None,  # Pass list directly for TEXT[]
            is_active, created_by, datetime.now(), datetime.now(),
            json.dumps(metadata) if metadata else None  # Only metadata is JSONB
        ))
        
        conn.commit()
        cursor.close()
        conn.close()
        return True
    except Exception as e:
        print(f"[LAKEBASE] Error inserting usecase: {e}")
        import traceback
        traceback.print_exc()
        return False


def insert_extraction(session_id: str, usecase_id: str, bu_id: str, customer_id: str,
                     source_type: str, status: str, created_by: str,
                     file_count: Optional[int] = None, file_size_mb: Optional[float] = None,
                     node_count: Optional[int] = None, edge_count: Optional[int] = None,
                     confidence: Optional[int] = None, source_product: Optional[str] = None,
                     model_name: Optional[str] = None, strategy: Optional[str] = None,
                     input_path: Optional[str] = None, result_file_path: Optional[str] = None,
                     processing_time_seconds: Optional[float] = None, country: Optional[str] = None,
                     metadata: Optional[Dict] = None, error_message: Optional[str] = None,
                     files: Optional[Any] = None, conn = None) -> bool:
    """
    Centralized function to insert an extraction into Lakebase.
    Returns True on success, False on failure.
    
    Args:
        conn: Optional existing database connection. If None, creates a new one.
    """
    try:
        import json
        from datetime import datetime
        
        # Use provided connection or create new one
        close_conn = False
        if conn is None:
            conn = get_lakebase_connection()
            close_conn = True
        
        cursor = conn.cursor()
        
        now = datetime.now()
        completed_at = now if status == "completed" else None

        # Upsert on session_id so failures can be recorded and later overwritten by completion.
        cursor.execute(
            """
            INSERT INTO extractions (
                session_id, usecase_id, bu_id, customer_id, source_type, status,
                file_count, file_size_mb, node_count, edge_count, confidence,
                source_product, model_name, strategy, input_path, result_file_path,
                processing_time_seconds, country, created_by, created_at, updated_at,
                completed_at, metadata, error_message, files
            ) VALUES (
                %s, %s, %s, %s, %s, %s,
                %s, %s, %s, %s, %s,
                %s, %s, %s, %s, %s,
                %s, %s, %s, %s, %s,
                %s, %s, %s, %s
            )
            ON CONFLICT (session_id) DO UPDATE SET
                status = EXCLUDED.status,
                file_count = COALESCE(EXCLUDED.file_count, extractions.file_count),
                file_size_mb = COALESCE(EXCLUDED.file_size_mb, extractions.file_size_mb),
                node_count = COALESCE(EXCLUDED.node_count, extractions.node_count),
                edge_count = COALESCE(EXCLUDED.edge_count, extractions.edge_count),
                confidence = COALESCE(EXCLUDED.confidence, extractions.confidence),
                source_product = COALESCE(EXCLUDED.source_product, extractions.source_product),
                model_name = COALESCE(EXCLUDED.model_name, extractions.model_name),
                strategy = COALESCE(EXCLUDED.strategy, extractions.strategy),
                input_path = COALESCE(EXCLUDED.input_path, extractions.input_path),
                result_file_path = COALESCE(EXCLUDED.result_file_path, extractions.result_file_path),
                processing_time_seconds = COALESCE(EXCLUDED.processing_time_seconds, extractions.processing_time_seconds),
                country = COALESCE(EXCLUDED.country, extractions.country),
                completed_at = COALESCE(EXCLUDED.completed_at, extractions.completed_at),
                error_message = EXCLUDED.error_message,
                files = COALESCE(EXCLUDED.files, extractions.files),
                metadata = COALESCE(EXCLUDED.metadata, extractions.metadata),
                updated_at = EXCLUDED.updated_at
            """,
            (
                session_id,
                usecase_id,
                bu_id,
                customer_id,
                source_type,
                status,
                file_count,
                file_size_mb,
                node_count,
                edge_count,
                confidence,
                source_product,
                model_name,
                strategy,
                input_path,
                result_file_path,
                processing_time_seconds,
                country,
                created_by,
                now,
                now,
                completed_at,
                json.dumps(metadata) if metadata else None,
                error_message,
                json.dumps(files) if files is not None else None,
            ),
        )
        
        conn.commit()
        
        # Only close if we created the connection
        if close_conn:
            cursor.close()
            conn.close()
        
        print(f"[LAKEBASE] Extraction record inserted: {session_id}")
        return True
    except Exception as e:
        error_msg = str(e)
        print(f"[LAKEBASE] ❌ Error inserting extraction: {error_msg}")
        print(f"[LAKEBASE] ❌ session_id={session_id}")
        print(f"[LAKEBASE] ❌ usecase_id={usecase_id}, bu_id={bu_id}, customer_id={customer_id}")
        print(f"[LAKEBASE] ❌ source_type={source_type}, status={status}")
        print(f"[LAKEBASE] ❌ result_file_path={result_file_path}")
        import traceback
        traceback.print_exc()
        return False


if __name__ == "__main__":
    """Test the connection when run directly"""
    import sys
    
    if len(sys.argv) > 1 and sys.argv[1] == "register_lakebase_in_uc":
        success = register_lakebase_in_uc()
        sys.exit(0 if success else 1)
    else:
        success = test_connection()
        sys.exit(0 if success else 1)
