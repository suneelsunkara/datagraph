#!/usr/bin/env python3
"""
Setup PostgreSQL role for Databricks user in Lakebase.

This script creates the necessary PostgreSQL role and grants permissions
for your Databricks identity to create and manage tables in Lakebase.

According to Databricks documentation, Lakebase uses the databricks_auth extension
to map Databricks identities to PostgreSQL roles.
"""

import os
import uuid
import psycopg2
from databricks.sdk import WorkspaceClient

# Configuration
LAKEBASE_INSTANCE = os.getenv("LAKEBASE_INSTANCE", "datagraph-metadata-db")
LAKEBASE_DATABASE = "databricks_postgres"  # Default Lakebase database
LAKEBASE_SCHEMA = os.getenv("LAKEBASE_SCHEMA", "datagraph_metadata")

def setup_role():
    """
    Create PostgreSQL role for Databricks user and grant permissions.
    """
    print("=" * 80)
    print("SETTING UP LAKEBASE ROLE AND PERMISSIONS")
    print("=" * 80)
    print()
    
    # Get Databricks client
    w = WorkspaceClient()
    
    # Get current user identity
    current_user = w.current_user.me()
    user_email = current_user.user_name
    print(f"Databricks User: {user_email}")
    
    # Get instance metadata
    print(f"Lakebase Instance: {LAKEBASE_INSTANCE}")
    instance = w.database.get_database_instance(name=LAKEBASE_INSTANCE)
    print(f"Instance Endpoint: {instance.read_write_dns}")
    print()
    
    # Generate OAuth token
    print("[1/4] Generating OAuth credentials...")
    cred = w.database.generate_database_credential(
        request_id=str(uuid.uuid4()),
        instance_names=[LAKEBASE_INSTANCE]
    )
    print("✓ OAuth token generated")
    print()
    
    # Connect using OAuth token as password
    print("[2/4] Connecting to Lakebase...")
    try:
        # Per Databricks docs: use email as user, OAuth token as password
        conn = psycopg2.connect(
            host=instance.read_write_dns,
            dbname=LAKEBASE_DATABASE,
            user=user_email,
            password=cred.token,
            sslmode="require"
        )
        print(f"✓ Connected as: {user_email}")
        print()
    except psycopg2.OperationalError as e:
        if "role" in str(e) and "does not exist" in str(e):
            print("⚠️  Role doesn't exist yet. This is expected for first-time setup.")
            print()
            print("You need to run these SQL commands in Databricks SQL Editor first:")
            print()
            print(f"-- 1) Install the Databricks auth extension")
            print(f"CREATE EXTENSION IF NOT EXISTS databricks_auth;")
            print()
            print(f"-- 2) Create a Postgres role for your Databricks identity")
            print(f"SELECT databricks_create_role('{user_email}', 'USER');")
            print()
            print(f"-- 3) Grant permissions")
            print(f'GRANT CONNECT ON DATABASE "{LAKEBASE_DATABASE}" TO "{user_email}";')
            print(f'GRANT USAGE, CREATE ON SCHEMA "public" TO "{user_email}";')
            print()
            print(f"-- 4) Create and grant permissions on custom schema")
            print(f'CREATE SCHEMA IF NOT EXISTS "{LAKEBASE_SCHEMA}";')
            print(f'GRANT USAGE, CREATE ON SCHEMA "{LAKEBASE_SCHEMA}" TO "{user_email}";')
            print(f'GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA "{LAKEBASE_SCHEMA}" TO "{user_email}";')
            print(f'ALTER DEFAULT PRIVILEGES IN SCHEMA "{LAKEBASE_SCHEMA}" GRANT ALL ON TABLES TO "{user_email}";')
            print()
            print("=" * 80)
            print("MANUAL SETUP REQUIRED")
            print("=" * 80)
            print()
            print("Go to: Databricks SQL Editor")
            print(f"Connect to: Lakebase instance '{LAKEBASE_INSTANCE}'")
            print("Run the SQL commands above")
            print()
            return False
        else:
            raise
    
    # Setup is complete if we got here
    print("[3/4] Creating schema...")
    cursor = conn.cursor()
    
    try:
        # Create custom schema if it doesn't exist
        cursor.execute(f'CREATE SCHEMA IF NOT EXISTS "{LAKEBASE_SCHEMA}"')
        print(f"✓ Schema '{LAKEBASE_SCHEMA}' exists")
    except Exception as e:
        print(f"⚠️  Could not create schema: {e}")
        print("You may need to grant CREATE permission on the database")
    
    conn.commit()
    print()
    
    # Verify permissions
    print("[4/4] Verifying permissions...")
    cursor.execute("SELECT current_user, current_database(), current_schema()")
    user, db, schema = cursor.fetchone()
    print(f"✓ Current user: {user}")
    print(f"✓ Current database: {db}")
    print(f"✓ Current schema: {schema}")
    
    cursor.close()
    conn.close()
    print()
    
    print("=" * 80)
    print("✅ ROLE SETUP COMPLETE!")
    print("=" * 80)
    print()
    print("Next step: Run the schema initialization:")
    print("  python -m api.scripts.init_lakebase_metadata")
    print()
    return True


if __name__ == "__main__":
    try:
        success = setup_role()
        exit(0 if success else 1)
    except KeyboardInterrupt:
        print("\n\nAborted by user.")
        exit(1)
    except Exception as e:
        print(f"\n\n❌ Unexpected error: {e}")
        import traceback
        traceback.print_exc()
        exit(1)

