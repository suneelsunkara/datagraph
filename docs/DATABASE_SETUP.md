# Database Setup Guide

**Lakebase + Unity Catalog Delta Tables Integration**

---

## 🎯 Overview

This project uses a **hybrid database architecture** that combines:

1. **Lakebase (PostgreSQL)** - Managed PostgreSQL for metadata storage
2. **Unity Catalog Delta Tables** - Optional mirrors for analytics
3. **Unity Catalog Volumes** - File storage for actual data

### Why This Architecture?

| Component | Purpose | Size | Cost | Query Speed |
|-----------|---------|------|------|-------------|
| **Lakebase** | Metadata (customers, BUs, usecases, extractions) | ~700 MB | $20/mo | < 100ms |
| **Delta Tables** | Analytics mirror (optional) | ~700 MB | Included | < 500ms |
| **Volumes** | Files (SQL, Power BI, Vision) | 3.7+ TB | $100/mo | N/A |

**Key Benefits:**
- **Fast queries** for UI navigation (100ms vs 58 minutes with Volumes-only)
- **Cost-effective** ($146/mo vs $2,800/mo with all-Lakebase)
- **Flexible** (can sync to Delta for advanced analytics)

---

## 📋 Current Configuration

### Existing Lakebase Instance

Your workspace already has a Lakebase instance configured:

```yaml
Instance Name: datagraph-metadata-db
Catalog: prod_db
Schema: datagraph_metadata  # Will be created by init script
Host: fe-vm-vdm-classic-rcn6ip.cloud.databricks.com
```

### Delta Sync Configuration

Delta table mirrors will be created in Unity Catalog:

```yaml
Catalog: partner_demo_catalog
Schema: datagraph_metadata_mirror
Tables: 
  - customers
  - business_units
  - usecases
  - extractions
  - user_roles
  - activity_log
```

---

## 🚀 Quick Start

### Option 1: Automatic Setup (Recommended)

The deployment script handles everything:

```bash
./deploy_new.sh
```

This will:
1. Test Lakebase connection
2. Create schema (tables, indexes, views, triggers)
3. Verify all tables
4. Deploy application
5. Create Volume directories

### Option 2: Manual Setup

If you need more control:

```bash
# 1. Activate virtual environment
cd api
source venv/bin/activate  # or create: python3 -m venv venv

# 2. Install dependencies
pip install -r requirements.txt

# 3. Set up environment
cp env.template .env
# Edit .env with your Databricks token

# 4. Test connection
python scripts/test_lakebase_connection.py

# 5. Initialize schema
python scripts/init_database.py

# 6. (Optional) Sync to Delta tables
python scripts/init_database.py --sync-delta
```

---

## 🗄️ Database Schema

### Tables

```
customers (8 columns)
├── customer_id (PK)
├── customer_name (UNIQUE)
├── industry, region
├── created_at, updated_at
├── created_by, active
└── metadata (JSONB)

business_units (9 columns)
├── bu_id (PK)
├── bu_name
├── customer_id (FK → customers)
├── description
├── created_at, updated_at
├── created_by, active
└── metadata (JSONB)

usecases (12 columns)
├── usecase_id (PK)
├── usecase_name, usecase_description
├── bu_id (FK → business_units)
├── customer_id (FK → customers)
├── tags[], expected_sources[]
├── created_at, updated_at
├── created_by, active
└── metadata (JSONB)

extractions (23 columns)
├── session_id (PK)
├── usecase_id (FK → usecases)
├── bu_id, customer_id
├── source_type, status
├── created_at, updated_at, completed_at
├── created_by
├── file_count, file_size_mb, files (JSONB)
├── node_count, edge_count, source_product
├── model_name, strategy, processing_time_seconds
├── input_path, result_file_path
├── error_message
└── metadata (JSONB)

user_roles (9 columns) [Future Phase]
├── user_id, role, resource_type, resource_id
├── permissions[]
├── granted_at, granted_by, expires_at
└── active

activity_log (8 columns) [Optional]
├── log_id (SERIAL PK)
├── timestamp
├── user_id, action, resource_type, resource_id
├── details (JSONB)
├── ip_address
└── user_agent
```

### Indexes

**Performance-critical indexes:**
- `idx_extraction_usecase_source` - Fast extraction queries per usecase/source
- `idx_extraction_customer_status` - Fast customer dashboard queries
- `idx_extraction_created_at` - Fast recent extractions listing
- `idx_usecase_tags` - Fast tag-based search (GIN index)

**Total indexes:** 30+ for optimal query performance

### Views

```sql
-- Navigation UI
v_hierarchy_summary
  → Full Customer → BU → Usecase tree with extraction counts

-- History page
v_recent_extractions
  → Last 100 extractions with full context (customer/BU/usecase names)
```

### Triggers

```sql
-- Auto-update updated_at timestamp on every UPDATE
update_customers_updated_at
update_business_units_updated_at
update_usecases_updated_at
update_extractions_updated_at
```

---

## 🔄 Lakebase ↔ Delta Sync

### How It Works

```
┌─────────────────────────────────────────────────────────────┐
│ Write Path (Application → Lakebase only)                    │
├─────────────────────────────────────────────────────────────┤
│ 1. User creates customer via API                            │
│ 2. FastAPI writes to Lakebase                               │
│ 3. Data committed to PostgreSQL                             │
│ 4. (Sync happens separately, not on write path)             │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│ Read Path (Application → Lakebase only)                     │
├─────────────────────────────────────────────────────────────┤
│ 1. UI requests hierarchy                                    │
│ 2. FastAPI queries Lakebase (< 100ms)                       │
│ 3. Results returned to frontend                             │
│ 4. Delta tables NOT used for application queries            │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│ Sync Path (Lakebase → Delta for analytics)                  │
├─────────────────────────────────────────────────────────────┤
│ 1. Sync triggered (manually or scheduled)                   │
│ 2. Read full table from Lakebase                            │
│ 3. Write to Delta table in Unity Catalog                    │
│ 4. Delta table used for notebooks/SQL analytics             │
└─────────────────────────────────────────────────────────────┘
```

### When to Sync

**Manual Sync (On-Demand):**
```bash
# Sync all tables
python scripts/init_database.py --sync-delta

# Or programmatically
python -c "# Note: Direct sync not needed - use Databricks native registration instead
# See LAKEBASE_CORRECT_SETUP.md for details"
```

**Scheduled Sync (Future - via Databricks Workflows):**
```python
# Run nightly at 2 AM
# Databricks Workflow: sync-lakebase-to-delta
# Schedule: 0 2 * * *
```

### Why Not Sync on Every Write?

- **Writes are fast** to Lakebase (< 10ms)
- **Syncing adds latency** (100-500ms per table)
- **Application doesn't need Delta** for normal operations
- **Delta is for analytics** (notebooks, BI tools, data science)

### Delta Sync Use Cases

✅ **Use Delta Tables For:**
- Running analytics queries in notebooks
- Creating dashboards in Databricks SQL
- Joining extraction metadata with other Unity Catalog data
- Time travel / audit (Delta features)
- Machine learning feature engineering

❌ **Don't Use Delta Tables For:**
- Application API queries (use Lakebase - faster)
- Real-time UI updates (use Lakebase - lower latency)
- Transactional writes (use Lakebase - ACID guarantees)

---

## 🔧 Configuration Files

### app.yaml (Production)

```yaml
env:
  # Lakebase Configuration
  - name: LAKEBASE_INSTANCE
    value: "datagraph-metadata-db"
  
  - name: LAKEBASE_CATALOG
    value: "prod_db"
  
  - name: LAKEBASE_SCHEMA
    value: "datagraph_metadata"
  
  - name: LAKEBASE_HOST
    value: "fe-vm-vdm-classic-rcn6ip.cloud.databricks.com"
  
  # Delta Sync Configuration
  - name: DELTA_SYNC_ENABLED
    value: "true"
  
  - name: DELTA_METADATA_CATALOG
    value: "partner_demo_catalog"
  
  - name: DELTA_METADATA_SCHEMA
    value: "datagraph_metadata_mirror"
```

### api/.env (Local Development)

```bash
# Lakebase Configuration
LAKEBASE_INSTANCE=datagraph-metadata-db
LAKEBASE_CATALOG=prod_db
LAKEBASE_SCHEMA=datagraph_metadata
LAKEBASE_HOST=fe-vm-vdm-classic-rcn6ip.cloud.databricks.com

# Your Databricks token (used for Lakebase authentication)
DATABRICKS_TOKEN=dapi...

# Delta Sync
DELTA_SYNC_ENABLED=true
DELTA_METADATA_CATALOG=partner_demo_catalog
DELTA_METADATA_SCHEMA=datagraph_metadata_mirror
```

---

## 🧪 Testing

### Test Connection

```python
from api.database import test_connection

test_connection()
# Expected output:
# ✓ Connected to Lakebase instance: datagraph-metadata-db
#   Catalog: prod_db
#   Schema: datagraph_metadata
```

### Test CRUD Operations

```python
from api import db_operations as db_ops

# Create customer
customer = db_ops.create_customer(
    customer_name="Test Corporation",
    industry="Technology",
    created_by="admin@test.com"
)
print(f"Created: {customer}")

# Get customer
customer = db_ops.get_customer("test_corporation")
print(f"Retrieved: {customer}")

# List customers
customers = db_ops.list_customers()
print(f"Found {len(customers)} customers")
```

### Test Sync to Delta

```python
from api.database import sync_table_to_delta, sync_all_tables_to_delta

# Sync one table
success = sync_table_to_delta("customers", force=True)
print(f"Sync successful: {success}")

# Sync all tables
results = sync_all_tables_to_delta(force=True)
for table, status in results.items():
    print(f"{table}: {'✓' if status else '❌'}")
```

### Verify Delta Tables

```sql
-- In Databricks SQL workspace or notebook

-- List Delta tables
SHOW TABLES IN partner_demo_catalog.datagraph_metadata_mirror;

-- Query customers
SELECT customer_id, customer_name, industry, created_at
FROM partner_demo_catalog.datagraph_metadata_mirror.customers
ORDER BY created_at DESC;

-- Check table history (Delta time travel)
DESCRIBE HISTORY partner_demo_catalog.datagraph_metadata_mirror.customers;
```

---

## 🚨 Troubleshooting

### Issue: Connection Fails

```
❌ Connection failed: [MALFORMED_REQUEST] Endpoint does not exist
```

**Solutions:**
1. Verify Lakebase instance name: `datagraph-metadata-db`
2. Check instance is running (not stopped/terminated)
3. Confirm http_path format: `/sql/1.0/lakebase/{instance-name}`
4. Verify DATABRICKS_TOKEN is valid and not expired

### Issue: Schema Creation Fails

```
❌ Failed to create schema: permission denied for schema datagraph_metadata
```

**Solutions:**
1. Check that schema exists in catalog (or will be created)
2. Verify your user has `CREATE SCHEMA` permission
3. Check Unity Catalog permissions on `prod_db` catalog
4. Try creating schema manually:
   ```sql
   CREATE SCHEMA IF NOT EXISTS prod_db.datagraph_metadata;
   ```

### Issue: Delta Sync Fails

```
❌ Failed to sync customers to Delta: Catalog partner_demo_catalog does not exist
```

**Solutions:**
1. Verify Unity Catalog exists: `partner_demo_catalog`
2. Check schema exists (or can be created)
3. Ensure you have `CREATE TABLE` permission
4. Verify SQL warehouse ID in environment

### Issue: Tables Not Found After Creation

```
⚠️  Warning: No tables found
```

**Solutions:**
1. Check you're querying the correct schema:
   ```sql
   SELECT * FROM information_schema.tables 
   WHERE table_schema = 'datagraph_metadata';
   ```
2. Verify schema name in app.yaml matches actual schema
3. Check for SQL errors in init script output
4. Re-run with `--force` flag to recreate:
   ```bash
   python scripts/init_database.py --force
   ```

---

## 📊 Monitoring

### Check Table Sizes

```sql
-- Lakebase table sizes
SELECT 
    schemaname,
    tablename,
    pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) AS size
FROM pg_tables
WHERE schemaname = 'datagraph_metadata'
ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC;
```

### Check Query Performance

```sql
-- Slow queries (if pg_stat_statements enabled)
SELECT 
    query,
    calls,
    mean_exec_time,
    max_exec_time
FROM pg_stat_statements
WHERE query LIKE '%datagraph_metadata%'
ORDER BY mean_exec_time DESC
LIMIT 10;
```

### Check Index Usage

```sql
-- Unused indexes
SELECT 
    schemaname, 
    tablename, 
    indexname,
    idx_scan,
    idx_tup_read,
    idx_tup_fetch
FROM pg_stat_user_indexes
WHERE schemaname = 'datagraph_metadata'
  AND idx_scan = 0
ORDER BY pg_relation_size(indexrelid) DESC;
```

---

## 🔐 Security & Permissions

### Lakebase Permissions

Your Databricks Apps service principal needs:
- `USE CATALOG` on `prod_db`
- `USE SCHEMA` on `prod_db.datagraph_metadata`
- `SELECT, INSERT, UPDATE, DELETE` on all tables
- `EXECUTE` on functions

**Auto-granted by:** `deploy_new.sh` script

### Unity Catalog Permissions (for Delta Sync)

Your user/service principal needs:
- `USE CATALOG` on `partner_demo_catalog`
- `CREATE SCHEMA` on `partner_demo_catalog`
- `CREATE TABLE` on `partner_demo_catalog.datagraph_metadata_mirror`

**Grant manually:**
```sql
GRANT USE CATALOG ON CATALOG partner_demo_catalog TO `your-user@company.com`;
GRANT CREATE SCHEMA ON CATALOG partner_demo_catalog TO `your-user@company.com`;
```

---

## 📚 Related Documentation

- **Implementation Plan:** `IMPLEMENTATION_PLAN.md` (Phase 1: Database Setup)
- **Getting Started:** `GETTING_STARTED.md` (Week 1 setup guide)
- **API Documentation:** `api/README.md` (Backend architecture)
- **Deployment:** `README.md` (How to deploy)
- **Scale Analysis:** `SCALE_ANALYSIS_100s_OF_CUSTOMERS.md` (Why hybrid architecture)

---

## 🎯 Next Steps

After database setup:

1. **Verify tables exist:**
   ```bash
   python -c "from api.database import execute_query; print(execute_query('SHOW TABLES'))"
   ```

2. **Deploy application:**
   ```bash
   ./deploy_new.sh
   ```

3. **Test APIs:**
   ```bash
   # List customers
   curl http://localhost:8000/api/customers
   
   # Create customer
   curl -X POST http://localhost:8000/api/customers \
     -F "customer_name=Test Corp" \
     -F "industry=Tech" \
     -F "created_by=admin@test.com"
   ```

4. **Start building UI:**
   - See `IMPLEMENTATION_PLAN.md` Phase 4-5 for frontend components

---

**Questions?** Contact the team on Slack: #dme-dev

