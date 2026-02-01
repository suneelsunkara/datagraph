# Lakebase Setup Guide for Databricks Apps

## Overview

This guide documents the complete setup process for connecting a Databricks App to Lakebase (PostgreSQL-backed managed database).

## Architecture

Your app uses **two different access layers** to the same underlying data:

### 1. Unity Catalog (Spark SQL Layer)
- **Catalog**: `prod_db` (managed database catalog)
- **Schema**: `prod_db.datagraph_metadata`
- **Access**: Via Databricks notebooks, SQL editor using Spark SQL
- **Purpose**: Analytics, reporting, notebook queries

### 2. PostgreSQL (Direct Database Access)
- **Instance**: `datagraph-metadata-db`
- **Database**: `databricks_postgres` (default for all Lakebase instances)
- **Schema**: `databricks_postgres.datagraph_metadata`
- **Access**: Via `psycopg2` (direct PostgreSQL protocol)
- **Purpose**: Application runtime (what your app uses!)

**Important**: Your app uses `psycopg2` and connects **directly to PostgreSQL**, bypassing Unity Catalog. The schema must exist in **both** places.

## Setup Process

### Automated Setup (via `deploy_new.sh`)

The deployment script handles:

1. ✅ Deploys application code (API + Frontend)
2. ✅ Configures database resource in `app.yaml`
3. ✅ Databricks automatically creates PostgreSQL role (named after service principal ID)
4. ✅ Databricks grants `CONNECT` and `CREATE` on the database
5. ✅ Creates schema in PostgreSQL (if it doesn't exist)
6. ✅ Grants schema permissions to service principal
7. ✅ Grants table-level permissions to service principal
8. ✅ Grants default privileges for future tables

### Configuration Files

#### `app.yaml` - Database Resource Configuration

```yaml
resources:
  database:
    - instance_name: datagraph-metadata-db
      database_name: databricks_postgres  # Always use this for Lakebase
      permission: CAN_CONNECT_AND_CREATE
```

**Key Points**:
- `database_name` is always `databricks_postgres` (default for all Lakebase instances)
- `permission: CAN_CONNECT_AND_CREATE` grants base privileges
- Schema and table permissions are granted separately via SQL

## SQL Permissions Granted

The following SQL commands are automatically executed during deployment:

```sql
-- 1. Create schema in PostgreSQL
CREATE SCHEMA IF NOT EXISTS datagraph_metadata;

-- 2. Grant schema-level permissions
GRANT USAGE, CREATE ON SCHEMA datagraph_metadata 
TO "<service_principal_id>";

-- 3. Grant table-level permissions on existing tables
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA datagraph_metadata 
TO "<service_principal_id>";

-- 4. Grant default privileges for future tables
ALTER DEFAULT PRIVILEGES IN SCHEMA datagraph_metadata 
GRANT ALL ON TABLES TO "<service_principal_id>";
```

## Service Principal

Each Databricks App has a unique service principal with a client ID (UUID format).

**Example**: `2c1fe498-c6ed-46db-90f3-bd1e829e2c2e`

To find your app's service principal ID:
```bash
databricks apps get <app-name> --output json | jq '.service_principal_client_id'
```

## Environment Variables

When you add a database resource, Databricks injects these environment variables:

| Variable   | Value Example                  | Description                   |
|------------|--------------------------------|-------------------------------|
| PGHOST     | instance-xyz.database.cloud... | PostgreSQL server hostname    |
| PGDATABASE | databricks_postgres            | Database name                 |
| PGPORT     | 5432                           | PostgreSQL port               |
| PGUSER     | 2c1fe498-c6ed-46db-...         | Service principal client ID   |
| PGSSLMODE  | require                        | SSL mode                      |

**Note**: Our app uses the Databricks SDK for OAuth token generation, so we don't directly use these variables, but they're available.

## Connection Flow

```
App (psycopg2)
  ↓
OAuth Token (via Databricks SDK)
  ↓
PostgreSQL Connection
  ↓
databricks_postgres database
  ↓
datagraph_metadata schema
  ↓
Tables: customers, business_units, usecases, extractions
```

## Troubleshooting

### Error: "relation 'customers' does not exist"

**Cause**: Schema doesn't exist in PostgreSQL database

**Solution**: Run the schema creation SQL commands (automated in `deploy_new.sh`)

### Error: "role 'xxx' does not exist"

**Cause**: Database resource not configured or deployment failed

**Solution**: 
1. Check `app.yaml` has the database resource configured
2. Redeploy with `./deploy_new.sh`
3. Verify resource exists: `databricks apps get <app-name> --output json | jq '.resources'`

### Error: "permission denied for schema datagraph_metadata"

**Cause**: Missing schema or table-level permissions

**Solution**: Re-run `deploy_new.sh` to grant permissions

### Diagnostic Endpoint

Access this endpoint to diagnose connection issues:
```
https://your-app-url/api/debug/lakebase-connection
```

Shows:
- Current user/role
- Connected database and schema
- Schema existence
- Table accessibility
- Permissions on tables

## Database Schema

Tables in `datagraph_metadata`:

- `customers` - Top-level organizations
- `business_units` - Organizational units within customers
- `usecases` - Specific use cases within business units
- `extractions` - AI extraction jobs and results
- `user_roles` - User access control
- `activity_log` - Audit trail
- `schema_version` - Schema version tracking

Views:
- `v_hierarchy_summary` - Hierarchical data summary
- `v_recent_extractions` - Recent extraction activity

## Security Model

### Permission Layers

1. **Database Resource** (Databricks Apps)
   - Grants: `CONNECT`, `CREATE` on database
   - Manages: PostgreSQL role creation
   - Automatic: Yes

2. **Schema Permissions** (PostgreSQL)
   - Grants: `USAGE`, `CREATE` on schema
   - Required for: Accessing schema objects
   - Automatic: Via `deploy_new.sh`

3. **Table Permissions** (PostgreSQL)
   - Grants: `SELECT`, `INSERT`, `UPDATE`, `DELETE` on tables
   - Required for: Reading/writing data
   - Automatic: Via `deploy_new.sh`

### Why Multiple Permission Layers?

This follows PostgreSQL's standard security model:
- **Database-level**: Control who can connect
- **Schema-level**: Control who can access schemas
- **Table-level**: Control who can read/write data

## Best Practices

1. **One-Time Setup**: Schema and permissions are one-time setup. Future deployments only need `./deploy_new.sh`

2. **Service Principal Management**: If you delete and recreate the app, you get a new service principal ID and must re-run setup

3. **Schema Changes**: Run schema migrations via `api/scripts/init_lakebase_metadata.py` or SQL scripts

4. **Monitoring**: Use the diagnostic endpoint to verify connectivity and permissions

5. **Backups**: Lakebase data persists across deployments. Plan for backups as needed.

## References

- [Databricks Lakebase Documentation](https://docs.databricks.com/aws/en/dev-tools/databricks-apps/lakebase)
- [Databricks Apps Resources](https://docs.databricks.com/dev-tools/databricks-apps/resources.html)
- [PostgreSQL Permissions](https://www.postgresql.org/docs/current/sql-grant.html)

## Quick Reference

### Deploy Application
```bash
./deploy_new.sh
```

### Get Service Principal ID
```bash
databricks apps get datagraph-v2 --output json | jq '.service_principal_client_id'
```

### Verify Database Resource
```bash
databricks apps get datagraph-v2 --output json | jq '.resources'
```

### Check Connection (from app)
```
https://your-app-url/api/debug/lakebase-connection
```

### Initialize Schema (local)
```bash
cd api && source venv/bin/activate
python3 -m api.scripts.init_lakebase_metadata
```

## Support

For issues:
1. Check diagnostic endpoint output
2. Verify service principal exists and has permissions
3. Confirm schema exists in PostgreSQL (not just Unity Catalog)
4. Review deployment logs for errors

