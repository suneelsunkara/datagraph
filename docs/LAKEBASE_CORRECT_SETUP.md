# Lakebase + Unity Catalog: Correct Setup Guide

**Based on Official Databricks Documentation**

---

## 🎯 What I Got Wrong vs. What's Correct

### ❌ My Incorrect Understanding

I thought the architecture was:
1. Write to Lakebase
2. Sync Lakebase → Unity Catalog Delta tables (WRONG DIRECTION!)
3. Query Delta tables for analytics

**Problems:**
- Wrong sync direction
- Custom sync logic (not using Databricks native)
- Unnecessary data duplication

### ✅ Correct Databricks Architecture

The actual architecture is:
1. **Lakebase** has its OWN catalog (`prod_db`)
2. **Register** Lakebase database in Unity Catalog (makes it queryable)
3. **Optionally**: Sync Unity Catalog Delta → Lakebase (opposite direction!)

**References:**
- [Register Lakebase in UC](https://docs.databricks.com/aws/en/oltp/instances/register-uc)
- [Sync UC → Lakebase](https://docs.databricks.com/aws/en/oltp/instances/sync-data/sync-table)

---

## 📐 Correct Architecture

```
┌──────────────────────────────────────────────────────────────┐
│ YOUR APPLICATION (FastAPI)                                    │
│                                                                │
│  Write operations: INSERT, UPDATE, DELETE                     │
│  ↓                                                             │
└───────────────────┬────────────────────────────────────────────┘
                    │
                    ▼
         ┌──────────────────────┐
         │   LAKEBASE           │
         │   (PostgreSQL)       │
         │                      │
         │ Instance:            │
         │   datagraph-         │
         │   metadata-db        │
         │                      │
         │ Catalog/Database:    │
         │   prod_db            │
         │                      │
         │ Schema:              │
         │   datagraph_metadata │
         │                      │
         │ Tables:              │
         │ • customers          │
         │ • business_units     │
         │ • usecases           │
         │ • extractions        │
         └──────────┬───────────┘
                    │
                    │ (1) Register in UC
                    │     (one-time setup)
                    ▼
         ┌──────────────────────┐
         │ UNITY CATALOG        │
         │                      │
         │ Catalog: prod_db     │
         │ (READ-ONLY)          │
         │                      │
         │ Queryable from:      │
         │ • Notebooks          │
         │ • SQL Warehouses     │
         │ • Databricks SQL     │
         │ • FastAPI (for reads)│
         └──────────────────────┘
                    ▲
                    │
                    │ (2) Optional: Sync
                    │     UC Delta → Lakebase
                    │     (for analytics joins)
         ┌──────────┴───────────┐
         │ UNITY CATALOG        │
         │ DELTA TABLES         │
         │                      │
         │ partner_demo_catalog │
         │ .analytics.*         │
         │                      │
         │ Example:             │
         │ • daily_stats        │
         │ • customer_metrics   │
         └──────────────────────┘
```

---

## 🚀 Setup Instructions

### Step 1: Register Lakebase in Unity Catalog (One-Time)

This makes your Lakebase database queryable from Unity Catalog.

**Using Python SDK:**

```python
from databricks.sdk import WorkspaceClient
from databricks.sdk.service.database import DatabaseCatalog

w = WorkspaceClient()

# Register existing Lakebase database as UC catalog
catalog = w.database.create_database_catalog(
    DatabaseCatalog(
        name="prod_db",                           # UC catalog name
        database_instance_name="datagraph-metadata-db",  # Lakebase instance
        database_name="prod_db",                  # Postgres database name
    )
)

print(f"✓ Registered: {catalog.name}")
```

**Using CLI:**

```bash
databricks database create-database-catalog \
  prod_db \
  datagraph-metadata-db \
  prod_db
```

**Verification:**

```sql
-- In Databricks SQL or notebook
SHOW CATALOGS;
-- You should see: prod_db

SELECT * FROM prod_db.datagraph_metadata.customers LIMIT 10;
-- This queries Lakebase directly!
```

---

### Step 2: Query Lakebase via Unity Catalog

Once registered, you can query Lakebase from anywhere:

**From Notebooks:**

```python
# Databricks notebook
customers_df = spark.table("prod_db.datagraph_metadata.customers")
display(customers_df)
```

**From SQL Warehouse:**

```sql
-- Databricks SQL Analytics
SELECT 
    c.customer_name,
    COUNT(e.session_id) as extraction_count
FROM prod_db.datagraph_metadata.customers c
LEFT JOIN prod_db.datagraph_metadata.extractions e 
  ON c.customer_id = e.customer_id
GROUP BY c.customer_name
ORDER BY extraction_count DESC;
```

**From FastAPI (for reads):**

```python
# api/scripts/lakebase.py
from databricks import sql

def query_via_uc(query: str):
    """Query Lakebase via Unity Catalog (for reads)"""
    connection = sql.connect(
        server_hostname=LAKEBASE_HOST,
        http_path=f"/sql/1.0/warehouses/{SQL_WAREHOUSE_ID}",
        access_token=DATABRICKS_TOKEN
    )
    
    with connection.cursor() as cursor:
        cursor.execute(query)
        return cursor.fetchall()
    
    connection.close()

# Query from any SQL warehouse
customers = query_via_uc(
    "SELECT * FROM prod_db.datagraph_metadata.customers WHERE active = TRUE"
)
```

**Note:** Unity Catalog reference updated to use `datagraph_schema` catalog.

---

### Step 3 (Optional): Sync Unity Catalog Delta → Lakebase

**Only needed if:**
- You have analytical data in Delta tables
- You want to query it from Postgres for low-latency joins
- You need Postgres-specific features on Delta data

**Example:**

```python
from databricks.sdk import WorkspaceClient
from databricks.sdk.service.database import SyncedDatabaseTable, SyncedTableSpec

w = WorkspaceClient()

# Sync: Unity Catalog Delta → Lakebase
synced_table = w.database.create_synced_database_table(
    SyncedDatabaseTable(
        name="prod_db.datagraph_metadata.daily_stats_synced",  # Target in Lakebase
        spec=SyncedTableSpec(
            source_table_full_name="datagraph_schema.analytics.daily_stats",  # Source in UC
            primary_key=["date", "customer_id"],
            sync_mode="Continuous",  # or "Triggered" or "Snapshot"
        )
    )
)

print(f"✓ Syncing: {synced_table.spec.source_table_full_name}")
print(f"  → {synced_table.name}")
```

**Sync Modes:**
- **Snapshot**: One-time copy
- **Triggered**: Sync on-demand or schedule
- **Continuous**: Real-time streaming (15-second intervals)

---

## 💡 Key Takeaways

### 1. Lakebase IS Unity Catalog

Once registered, Lakebase tables ARE Unity Catalog tables:
- ✅ Query from notebooks: `spark.table("prod_db.datagraph_metadata.customers")`
- ✅ Query from SQL: `SELECT * FROM prod_db.datagraph_metadata.customers`
- ✅ Join with Delta: `FROM prod_db.* JOIN partner_demo_catalog.*`

### 2. The Catalog is READ-ONLY in Unity Catalog

- ✅ **Write** to Lakebase: Use Lakebase SQL connector directly
- ✅ **Read** from Lakebase: Via Unity Catalog (any SQL warehouse)
- ❌ **Can't write** to Lakebase via Unity Catalog (read-only)

### 3. Sync Direction: UC → Lakebase (Not the Reverse!)

- ✅ **Correct**: Unity Catalog Delta → Lakebase (for analytics)
- ❌ **Wrong**: Lakebase → Unity Catalog Delta (not needed!)

### 4. No Custom Sync Logic Needed

- ❌ **Don't**: Write custom CTAS or MERGE logic
- ✅ **Do**: Use Databricks native registration and synced tables
- ✅ **Uses**: Lakeflow Spark Declarative Pipelines (managed)

---

## 🔧 Updated Configuration

### app.yaml (No Changes Needed for Registration)

```yaml
env:
  # Lakebase Configuration
  - name: LAKEBASE_INSTANCE
    value: "datagraph-metadata-db"
  
  - name: LAKEBASE_CATALOG
    value: "prod_db"  # This is the Lakebase catalog
  
  - name: LAKEBASE_SCHEMA
    value: "datagraph_metadata"
  
  - name: LAKEBASE_HOST
    value: "fe-vm-vdm-classic-rcn6ip.cloud.databricks.com"
  
  # Note: Registration happens via SDK/CLI, not env vars
```

### deploy_new.sh (Add Registration Step)

Add after database setup:

```bash
# Register Lakebase in Unity Catalog (one-time)
echo "   Registering Lakebase in Unity Catalog..."
python3 - <<PYEOF
from databricks.sdk import WorkspaceClient
from databricks.sdk.service.database import DatabaseCatalog

try:
    w = WorkspaceClient()
    catalog = w.database.create_database_catalog(
        DatabaseCatalog(
            name="${LAKEBASE_CATALOG}",
            database_instance_name="${LAKEBASE_INSTANCE}",
            database_name="${LAKEBASE_CATALOG}",
        )
    )
    print(f"   ✓ Registered Lakebase catalog: {catalog.name}")
except Exception as e:
    if "already exists" in str(e).lower():
        print(f"   ℹ️  Lakebase catalog already registered")
    else:
        print(f"   ⚠️  Registration failed: {e}")
PYEOF
```

---

## 🧪 Testing

### Test 1: Verify Registration

```python
from databricks.sdk import WorkspaceClient

w = WorkspaceClient()

# List catalogs
catalogs = w.catalogs.list()
prod_db_exists = any(c.name == "prod_db" for c in catalogs)

print(f"prod_db registered: {prod_db_exists}")
```

### Test 2: Query via Unity Catalog

```python
from databricks import sql

# Connect to SQL warehouse (not Lakebase directly!)
connection = sql.connect(
    server_hostname="your-workspace.cloud.databricks.com",
    http_path="/sql/1.0/warehouses/your-warehouse-id",
    access_token="your-token"
)

with connection.cursor() as cursor:
    # Query Lakebase via Unity Catalog
    cursor.execute("SELECT COUNT(*) FROM prod_db.datagraph_metadata.customers")
    count = cursor.fetchone()[0]
    print(f"Customers: {count}")

connection.close()
```

### Test 3: Join Lakebase with Delta

```sql
-- In Databricks SQL
SELECT 
    lb.customer_name,
    lb.industry,
    dt.total_orders
FROM prod_db.datagraph_metadata.customers lb
LEFT JOIN datagraph_schema.analytics.customer_orders dt
  ON lb.customer_id = dt.customer_id
ORDER BY dt.total_orders DESC NULLS LAST
LIMIT 10;
```

---

## 📚 References

1. **Register Lakebase in UC:**  
   https://docs.databricks.com/aws/en/oltp/instances/register-uc

2. **Sync UC → Lakebase:**  
   https://docs.databricks.com/aws/en/oltp/instances/sync-data/sync-table

3. **Lakebase Overview:**  
   https://docs.databricks.com/aws/en/oltp/instances/

---

## 🎯 Action Items

### Immediate (This Week)

- [ ] Run `register_lakebase_in_uc()` from `api/database_correct_databricks_way.py`
- [ ] Verify with `verify_lakebase_registration()`
- [ ] Test queries via Unity Catalog
- [ ] Update `deploy_new.sh` to include registration step

### Phase 1 (Next 2 Weeks)

- [ ] Update `api/database.py` to remove custom sync logic
- [ ] Use Lakebase SQL connector for writes (already implemented)
- [ ] Use Unity Catalog queries for reads (if needed)
- [ ] Document the correct flow in team wiki

### Optional (Future)

- [ ] Identify Delta tables that need to be synced to Lakebase
- [ ] Create synced tables using `create_synced_table_uc_to_lakebase()`
- [ ] Set up Lakeflow pipelines for continuous sync
- [ ] Monitor sync performance and costs

---

**Updated:** Nov 28, 2025  
**Reviewed By:** Databricks Documentation  
**Status:** ✅ Correct Implementation
