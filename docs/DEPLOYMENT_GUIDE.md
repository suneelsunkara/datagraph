# 🚀 Hierarchical Multi-Tenant Deployment Guide

## Overview

This guide covers deploying the hierarchical multi-tenant architecture for DataGraph AI with:
- **Lakebase** for metadata (customers, BUs, usecases, extractions)
- **Unity Catalog Volumes** for large files
- **Dual environment support** (localhost + Databricks Apps)

---

## ✅ What Was Built

### Backend (API)
- ✅ `api/hierarchy_api.py` - 12 REST endpoints for hierarchy management
- ✅ `api/scripts/lakebase.py` - Lakebase connection and operations
- ✅ `api/scripts/schema.sql` - PostgreSQL schema with 7 tables + views
- ✅ `api/scripts/init_lakebase_metadata.py` - Database initialization script

### Frontend (UI)
- ✅ `frontend/components/organizations-tree.tsx` - Collapsible tree navigation
- ✅ `frontend/components/app-sidebar.tsx` - Updated with Organizations section
- ✅ `frontend/app/usecases/[id]/page.tsx` - Usecase detail page with tabs

### Configuration
- ✅ `app.yaml` - APP_NAME for parallel deployments + Lakebase config
- ✅ `api/env.template` - Lakebase config for local development
- ✅ `deploy_new.sh` - Enhanced with Lakebase permissions

### Files Created/Modified
- **3 new API files** (745+ lines)
- **3 new UI components** (1,000+ lines)
- **1 test script** (test_hierarchy_local.sh)
- **4 config files updated**

---

## 🔧 Environment Setup

### Localhost Development

1. **Copy environment template:**
```bash
cd api
cp env.template .env
```

2. **Configure `.env`:**
```bash
# Databricks configuration
DATABRICKS_HOST=https://your-workspace.cloud.databricks.com
DATABRICKS_TOKEN=your-token-here

# Lakebase configuration
LAKEBASE_INSTANCE=datagraph-metadata-db
LAKEBASE_CATALOG=prod_db
LAKEBASE_SCHEMA=datagraph_metadata
LAKEBASE_HOST=your-workspace.cloud.databricks.com

# Unity Catalog (optional for local testing)
# UC_CATALOG=partner_demo_catalog
# UC_SCHEMA=datagraph_schema
# UC_VOLUME=data

# Admin users
ADMIN_USERS=your.email@company.com
```

3. **Install dependencies:**
```bash
cd api
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

cd ../frontend
npm install
```

---

## 🗄️ Database Setup

### Option 1: First-Time Setup (with deploy_new.sh)

The `deploy_new.sh` script handles everything:
1. Creates Lakebase schema
2. Registers Lakebase in Unity Catalog
3. Deploys the app
4. Grants all permissions

```bash
./deploy_new.sh
```

### Option 2: Database Only (without full deployment)

If you just want to set up the database:

```bash
cd api
source venv/bin/activate

# Initialize schema
python scripts/init_lakebase_metadata.py

# Test connection
python -c "from scripts.lakebase import test_connection; test_connection()"
```

---

## 🚀 Deployment Options

### Option A: Deploy as New App (Recommended)

Deploy alongside existing production app:

1. **Update `app.yaml`:**
```yaml
env:
  - name: APP_NAME
    value: "datagraph-v2"  # New hierarchical version
```

2. **Deploy:**
```bash
./deploy_new.sh
```

This creates a new app `datagraph-v2` while keeping `datagraph` running.

### Option B: Update Existing App

Keep using `datagraph` name:

```yaml
env:
  - name: APP_NAME
    value: "datagraph"  # Original name
```

```bash
./deploy_new.sh
```

---

## 🔐 Permissions Granted by deploy_new.sh

The script automatically grants the following to the app service principal:

### Unity Catalog Volumes
- ✅ `USE CATALOG` on `partner_demo_catalog`
- ✅ `USE SCHEMA` on `partner_demo_catalog.datagraph_schema`
- ✅ `READ_VOLUME` on `partner_demo_catalog.datagraph_schema.data`
- ✅ `WRITE_VOLUME` on `partner_demo_catalog.datagraph_schema.data`

### Lakebase Database
- ✅ `USE CATALOG` on `prod_db` (Lakebase catalog)
- ✅ `USE SCHEMA` on `prod_db.datagraph_metadata`
- ✅ `SELECT` on all tables in `prod_db.datagraph_metadata`
- ✅ `MODIFY` on all tables in `prod_db.datagraph_metadata`

### Volume Folders Created
- ✅ `/customers/` - Root for hierarchical structure
- ✅ All existing global folders (training, results, extracts, etc.)

---

## 🧪 Testing

### 1. Local Development Testing

Start the app locally:
```bash
./start.sh
```

In another terminal, run the test script:
```bash
./test_hierarchy_local.sh
```

**Expected output:**
```
═══════════════════════════════════════════════════════
  Testing Hierarchy API Endpoints (Local Development)
═══════════════════════════════════════════════════════

✅ API is running
✅ Customers endpoint working
✅ Customer created: <uuid>
✅ Customer tree retrieved
✅ Business unit created: <uuid>
✅ Use case created: <uuid>
✅ Use case details retrieved
✅ Extractions list retrieved
✅ Hierarchy summary retrieved

  ✅ All Hierarchy API Tests Passed!
```

### 2. UI Testing

1. Open http://localhost:3000
2. Look for **"🏢 ORGANIZATIONS"** in sidebar
3. Expand to see "Test Corporation"
4. Navigate: Test Corporation → Engineering → Data Migration Project
5. Click usecase to see detail page with tabs

### 3. Production Testing (After Deployment)

Get your app URL:
```bash
databricks apps list
```

Test endpoints:
```bash
APP_URL="https://your-app-url"

# List customers
curl "${APP_URL}/api/hierarchy/customers"

# Create customer
curl -X POST "${APP_URL}/api/hierarchy/customers" \
  -H "Content-Type: application/json" \
  -d '{"customer_name": "Acme Corp", "industry": "Technology"}'
```

---

## 📊 API Endpoints Reference

### Customers
```
GET    /api/hierarchy/customers                    # List all
POST   /api/hierarchy/customers                    # Create
GET    /api/hierarchy/customers/{id}               # Get with full tree
```

### Business Units
```
POST   /api/hierarchy/customers/{id}/business-units  # Create BU
```

### Use Cases
```
POST   /api/hierarchy/business-units/{id}/usecases  # Create usecase
GET    /api/hierarchy/usecases/{id}                 # Get details
GET    /api/hierarchy/usecases/{id}/extractions     # List extractions
```

### Extractions
```
GET    /api/hierarchy/extractions/{id}              # Get details
```

### Summary
```
GET    /api/hierarchy/summary                       # Full hierarchy
```

---

## 🔍 Verification Checklist

### Database
- [ ] Lakebase connection works: `python -c "from api.scripts.lakebase import test_connection; test_connection()"`
- [ ] Tables exist in `prod_db.datagraph_metadata`
- [ ] Can query tables: `SELECT * FROM prod_db.datagraph_metadata.customers LIMIT 1`

### API
- [ ] Health check works: `curl http://localhost:8000/health`
- [ ] Hierarchy endpoints return data
- [ ] Can create customers, BUs, usecases
- [ ] Volume folders created automatically

### UI
- [ ] Organizations section visible in sidebar
- [ ] Tree expands/collapses correctly
- [ ] Usecase page loads
- [ ] Navigation works

### Permissions (Databricks Apps)
- [ ] Service principal can access Lakebase tables
- [ ] Service principal can read/write Volumes
- [ ] No permission errors in logs: `databricks apps logs ${APP_NAME}`

---

## 🐛 Troubleshooting

### "Failed to connect to Lakebase"

**Check configuration:**
```bash
# Verify environment variables
echo $LAKEBASE_INSTANCE
echo $LAKEBASE_HOST
echo $DATABRICKS_TOKEN
```

**Test connection:**
```python
python -c "from api.scripts.lakebase import test_connection; test_connection()"
```

### "Permission denied on Lakebase tables"

**Re-run permission grants:**
```bash
# Get service principal ID
SP_ID=$(databricks apps get datagraph-v2 -o json | jq -r '.service_principal_client_id')

# Grant permissions
databricks grants update catalog prod_db \
  --json "{\"changes\": [{\"principal\": \"$SP_ID\", \"add\": [\"USE_CATALOG\"]}]}"

databricks grants update schema prod_db.datagraph_metadata \
  --json "{\"changes\": [{\"principal\": \"$SP_ID\", \"add\": [\"USE_SCHEMA\", \"SELECT\", \"MODIFY\"]}]}"
```

### "Organizations section not showing"

**Check:**
1. Frontend build succeeded: `ls frontend/out/`
2. Browser console for errors: F12 → Console
3. API is reachable: Check `/api/hierarchy/customers` endpoint

### "Volume folders not created"

**Manually create:**
```python
from databricks.sdk import WorkspaceClient

w = WorkspaceClient()
w.files.upload(
    "/Volumes/partner_demo_catalog/datagraph_schema/data/customers/.gitkeep",
    b"",
    overwrite=True
)
```

---

## 📖 Next Steps

### Phase 2: Upload Integration
- Connect usecase upload tab to existing upload logic
- Save uploaded files to hierarchical paths
- Create extraction records in Lakebase

### Phase 3: UI Enhancements
- Add modals for creating customers/BUs/usecases from UI
- Add edit/delete functionality
- Add search and filters

### Phase 4: Migration
- Migrate existing extractions to hierarchical structure
- Create default customer/BU/usecase for legacy data

### Phase 5: Advanced Features
- Role-based access control (RBAC)
- Multi-user collaboration
- Activity logging and audit trails

---

## 📞 Support

### View Logs
```bash
# Databricks Apps
databricks apps logs ${APP_NAME}

# Local development
tail -f api/backend.log
```

### Check App Status
```bash
databricks apps list
databricks apps get ${APP_NAME}
```

### Useful Commands
```bash
# Redeploy after changes
./deploy_new.sh

# Restart local server
./stop.sh && ./start.sh

# Test API endpoints
./test_hierarchy_local.sh

# Check database
python -c "from api.scripts.lakebase import test_connection; test_connection()"
```

---

## ✅ Success Criteria

You've successfully deployed when:
1. ✅ `./test_hierarchy_local.sh` passes all tests
2. ✅ Organizations section appears in UI sidebar
3. ✅ Can create and navigate hierarchy in UI
4. ✅ Usecase page loads and shows tabs
5. ✅ No errors in app logs
6. ✅ Database queries work

**Congratulations! Your hierarchical multi-tenant architecture is live! 🎉**

