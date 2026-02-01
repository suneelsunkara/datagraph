#!/usr/bin/env python3
"""
Setup PostgreSQL role for Databricks App Service Principal in Lakebase.

This script creates the necessary PostgreSQL role for the app's service principal
so it can connect to Lakebase and manage tables.

IMPORTANT: This must be run ONCE during initial deployment, before the app can use Lakebase.
"""

import os
import sys

# Configuration
LAKEBASE_INSTANCE = os.getenv("LAKEBASE_INSTANCE", "datagraph-metadata-db")
LAKEBASE_DATABASE = "databricks_postgres"
LAKEBASE_SCHEMA = os.getenv("LAKEBASE_SCHEMA", "datagraph_metadata")
APP_NAME = os.getenv("APP_NAME", "datagraph")

def setup_service_principal_role():
    """
    Instructions to setup PostgreSQL role for service principal.
    
    NOTE: This cannot be fully automated - you must run SQL commands manually
    in Databricks SQL Editor as an admin user.
    """
    print("=" * 80)
    print("LAKEBASE SETUP FOR DATABRICKS APP SERVICE PRINCIPAL")
    print("=" * 80)
    print()
    print("⚠️  MANUAL SETUP REQUIRED")
    print()
    print("Databricks Apps run as service principals (not users), so we need to")
    print("create a PostgreSQL role for the service principal to access Lakebase.")
    print()
    
    # Try to get service principal ID from app
    try:
        import subprocess
        import json
        
        result = subprocess.run(
            ["databricks", "apps", "get", APP_NAME, "-o", "json"],
            capture_output=True,
            text=True
        )
        
        if result.returncode == 0:
            app_info = json.loads(result.stdout)
            sp_id = app_info.get("service_principal_client_id")
            
            if sp_id:
                print(f"📱 App Name: {APP_NAME}")
                print(f"🔑 Service Principal ID: {sp_id}")
                print()
            else:
                print(f"⚠️  Could not get service principal ID from app '{APP_NAME}'")
                print("   Make sure the app is deployed first.")
                print()
                sp_id = "<YOUR_SERVICE_PRINCIPAL_ID>"
        else:
            print(f"⚠️  App '{APP_NAME}' not found. Deploy the app first.")
            print()
            sp_id = "<YOUR_SERVICE_PRINCIPAL_ID>"
    except Exception as e:
        print(f"⚠️  Could not get app info: {e}")
        print()
        sp_id = "<YOUR_SERVICE_PRINCIPAL_ID>"
    
    print("=" * 80)
    print("SQL COMMANDS TO RUN")
    print("=" * 80)
    print()
    print("1. Open Databricks SQL Editor")
    print(f"2. Connect to Lakebase instance: {LAKEBASE_INSTANCE}")
    print("3. Run these commands as an ADMIN user:")
    print()
    print("-" * 80)
    print()
    print("-- Step 1: Install Databricks auth extension (if not already installed)")
    print("CREATE EXTENSION IF NOT EXISTS databricks_auth;")
    print()
    print("-- Step 2: Create role for service principal")
    print(f"SELECT databricks_create_role('{sp_id}', 'SERVICE_PRINCIPAL');")
    print()
    print("-- Step 3: Grant database access")
    print(f'GRANT CONNECT ON DATABASE "{LAKEBASE_DATABASE}" TO "{sp_id}";')
    print()
    print("-- Step 4: Create schema (if not exists)")
    print(f'CREATE SCHEMA IF NOT EXISTS "{LAKEBASE_SCHEMA}";')
    print()
    print("-- Step 5: Grant schema permissions")
    print(f'GRANT USAGE, CREATE ON SCHEMA "{LAKEBASE_SCHEMA}" TO "{sp_id}";')
    print()
    print("-- Step 6: Grant table permissions")
    print(f'GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA "{LAKEBASE_SCHEMA}" TO "{sp_id}";')
    print()
    print("-- Step 7: Grant default privileges (for future tables)")
    print(f'ALTER DEFAULT PRIVILEGES IN SCHEMA "{LAKEBASE_SCHEMA}" GRANT ALL ON TABLES TO "{sp_id}";')
    print()
    print("-" * 80)
    print()
    print("=" * 80)
    print("VERIFICATION")
    print("=" * 80)
    print()
    print("After running the SQL commands, verify the role exists:")
    print()
    print("SELECT rolname FROM pg_roles WHERE rolname = '" + sp_id + "';")
    print()
    print("You should see one row with the service principal ID.")
    print()
    print("=" * 80)
    print("NEXT STEPS")
    print("=" * 80)
    print()
    print("1. Run the SQL commands above in Databricks SQL Editor")
    print("2. Redeploy the app: ./deploy_new.sh")
    print("3. The app will now be able to connect to Lakebase!")
    print()
    
    return True


if __name__ == "__main__":
    try:
        setup_service_principal_role()
    except Exception as e:
        print(f"\n\n❌ Error: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)

