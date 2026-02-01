# Lakebase Connection Fix

## Problem
The initial implementation used **wrong connection method** for Lakebase:
- ❌ Used `databricks-sql-connector` (`from databricks import sql`)
- ❌ Tried to connect via SQL Warehouse HTTP path: `/sql/1.0/lakebase/{instance}`
- ❌ This caused connection to hang indefinitely

## Root Cause
**Lakebase is PostgreSQL**, not a SQL Warehouse!

According to [Databricks Lakebase Documentation](https://docs.databricks.com/aws/en/oltp/):
- Lakebase uses **standard PostgreSQL protocol**
- Must use **`psycopg2`** driver, not `databricks-sql-connector`
- Authentication via **Databricks SDK** to generate OAuth credentials
- Connection uses **DNS endpoint** from instance metadata, not HTTP path

## Solution - Correct Connection Method

### 1. Connection Flow:
```python
import uuid
import psycopg2
from databricks.sdk import WorkspaceClient

# Step 1: Get SDK client
w = WorkspaceClient()

# Step 2: Get instance metadata (includes DNS endpoint)
instance = w.database.get_database_instance(name="my-instance")

# Step 3: Generate short-lived OAuth token
cred = w.database.generate_database_credential(
    request_id=str(uuid.uuid4()),
    instance_names=["my-instance"]
)

# Step 4: Connect using PostgreSQL protocol
conn = psycopg2.connect(
    host=instance.read_write_dns,      # ✅ Real DNS endpoint
    dbname="databricks_postgres",       # ✅ Default database
    user="databricks_user",             # ✅ Your Databricks user
    password=cred.token,                # ✅ OAuth token
    sslmode="require"                   # ✅ Always SSL
)
```

### 2. Files Changed:

#### `/api/scripts/lakebase.py`
- **BEFORE:** Used `databricks.sql.connect()` with HTTP path
- **AFTER:** Uses `psycopg2.connect()` with DNS endpoint
- Added `get_workspace_client()` for SDK operations
- Updated all connection logic to use PostgreSQL protocol

#### `/deploy_new.sh`
- Updated database connection test (lines 98-147)
- Updated verification script (lines 219-254)
- Removed `LAKEBASE_HOST` environment variable (not needed)
- Added `LAKEBASE_USER` environment variable

#### `/app.yaml`
- Removed `LAKEBASE_HOST` variable
- Updated comments to reflect psycopg2 connection method

#### `/api/env.template`
- Removed `LAKEBASE_HOST` variable
- Updated comments with correct connection method
- Added `LAKEBASE_USER` variable

### 3. Environment Variables:

**Required:**
- `LAKEBASE_INSTANCE`: Instance name (e.g., "datagraph-metadata-db")
- `LAKEBASE_CATALOG`: Catalog name (e.g., "prod_db")
- `LAKEBASE_SCHEMA`: Schema name (e.g., "datagraph_metadata")

**Optional:**
- `LAKEBASE_USER`: Database user (defaults to current system user)

**Not Needed Anymore:**
- ~~`LAKEBASE_HOST`~~ (SDK gets DNS endpoint dynamically)
- ~~`DATABRICKS_TOKEN`~~ (SDK handles authentication automatically)

### 4. Dependencies:

All required packages already in `requirements.txt`:
- ✅ `databricks-sdk>=0.20.0` (for SDK operations)
- ✅ `psycopg2-binary>=2.9.9` (for PostgreSQL connection)
- ✅ `databricks-sql-connector[pyarrow]>=3.0.0` (still needed for SQL Warehouses)

## Testing

Test connection:
```bash
cd api
python -m api.scripts.lakebase
```

Or deploy with database setup:
```bash
./deploy_new.sh
```

## Key Differences: SQL Warehouse vs Lakebase

| Aspect | SQL Warehouse | Lakebase |
|--------|---------------|----------|
| **What** | Delta tables (Lakehouse) | PostgreSQL database |
| **Protocol** | Databricks SQL (HTTP) | PostgreSQL (native) |
| **Connector** | `databricks-sql-connector` | `psycopg2` |
| **Endpoint** | HTTP path like `/sql/1.0/endpoints/{id}` | DNS endpoint like `xxx.cloud.databricks.com` |
| **Auth** | PAT or OAuth via connector | OAuth via SDK, token in connection |
| **Use Case** | Large-scale analytics | Transactional metadata |

## References
- [Databricks Lakebase Documentation](https://docs.databricks.com/aws/en/oltp/)
- [Python SDK for Lakebase](https://docs.databricks.com/aws/en/oltp/instances/)
- [Register Lakebase in Unity Catalog](https://docs.databricks.com/aws/en/oltp/instances/register-uc)

