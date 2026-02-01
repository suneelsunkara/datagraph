# Security Framework - Local Testing Quick Start

## 🎯 Answer: Do I Need to Change `start_prod.sh`?

### **NO! Zero changes needed.** ✅

The security module works out-of-the-box with `start_prod.sh` if you have Lakebase configured.

---

## ⚡ Quick Start (3 Steps)

### Step 1: Initialize Security Tables (One-Time)

```bash
cd /Users/suneel.sunkara/Documents/Projects/data-model-nel-archiecture
python3 -m api.scripts.init_lakebase_metadata
```

**What this does:**
- Creates `rate_limits`, `security_events`, `validation_cache`, `security_config` tables
- Takes 30 seconds
- Only needs to be run once

### Step 2: Test Imports

```bash
python3 test_security_imports.py
```

**Expected:**
```
✅ ALL IMPORT TESTS PASSED!
```

### Step 3: Start Server

```bash
./start_prod.sh
```

**Access:**
- Frontend: `http://localhost:8000`
- API: `http://localhost:8001`
- Admin Dashboard: `http://localhost:8000/admin/security`

---

## ✅ Why No Changes Needed?

`start_prod.sh` already:

1. ✅ **Loads environment** (line 33-36)
   ```bash
   export $(grep -v '^#' "$PROJECT_ROOT/api/.env" | xargs)
   ```
   This loads your Lakebase config automatically.

2. ✅ **Activates venv** (line 61)
   ```bash
   source api/venv/bin/activate
   ```
   This makes the security module importable.

3. ✅ **Starts uvicorn correctly** (line 62)
   ```bash
   uvicorn api.main:app --host 0.0.0.0 --port 8001
   ```
   This loads `api/main.py` which can import the security module.

4. ✅ **Sets production-like environment**
   - Port 8001 for API (matches deployment)
   - Port 8000 for frontend (matches deployment)
   - All env vars from `.env` loaded

---

## ⚙️ What You DO Need (Pre-requisites)

### 1. Lakebase Configuration in `api/.env`

```bash
# Required for security module
LAKEBASE_INSTANCE=datagraph-metadata-db
LAKEBASE_CATALOG=prod_db
LAKEBASE_SCHEMA=datagraph_metadata

# Also required
DATABRICKS_HOST=https://your-workspace.cloud.databricks.com
DATABRICKS_TOKEN=dapi...

# Unity Catalog
UC_CATALOG=partner_demo_catalog
UC_SCHEMA=datagraph_schema
UC_VOLUME=data
```

**If Lakebase variables are missing:**
- Security module will throw connection errors
- Rate limiting won't work
- No security events will be logged

### 2. Security Tables Created

Run once: `python3 -m api.scripts.init_lakebase_metadata`

### 3. Network Access to Databricks

You need to be able to reach your Databricks workspace to:
- Connect to Lakebase (PostgreSQL)
- Access Unity Catalog Volumes (if `USE_LOCAL_FILES=false`)

---

## 🧪 Testing After Starting

### Test 1: Security Metrics Endpoint

```bash
curl http://localhost:8001/api/admin/security/metrics
```

**Expected:**
```json
{
  "success": true,
  "metrics": {
    "total_events": 0,
    "injection_attempts": 0,
    ...
  },
  "framework_version": "1.0.0"
}
```

### Test 2: Admin Dashboard

Open: `http://localhost:8000/admin/security`

**Expected:**
- Status: "PROTECTED" (green)
- Metrics displayed
- Compliance tab shows OWASP checkmarks

### Test 3: Rate Limiting

```bash
# Make 11 requests (limit is 10/hour)
for i in {1..11}; do
  echo "Request $i"
  curl -X POST http://localhost:8001/api/upload-sources \
    -F "files=@test.sql" \
    -F "source_type=sql_sources"
done
```

**Expected:**
- Requests 1-10: Success
- Request 11: **429 Rate Limit Exceeded**

---

## 🚨 Troubleshooting

### Issue: "No module named 'security'"

```bash
# Test imports
python3 test_security_imports.py

# Should show: ✅ ALL IMPORT TESTS PASSED
```

**If fails:** Import structure issue (see `IMPORT_STRUCTURE_EXPLAINED.md`)

### Issue: "Cannot connect to Lakebase"

```bash
# Check Lakebase config
grep LAKEBASE api/.env

# Test connection
python3 << 'EOF'
from api.scripts.lakebase import test_connection
print("✅ Connected" if test_connection() else "❌ Failed")
EOF
```

**If fails:**
- Check `LAKEBASE_INSTANCE` exists
- Verify `DATABRICKS_TOKEN` is valid
- Ensure network access to Databricks

### Issue: "Table security_events does not exist"

```bash
# Create tables
python3 -m api.scripts.init_lakebase_metadata
```

### Issue: Security endpoints return 500

Check API logs for:
- Import errors
- Database connection errors
- Missing environment variables

---

## 📊 Comparison: start.sh vs start_prod.sh

| Feature | `start.sh` | `start_prod.sh` |
|---------|-----------|----------------|
| API Port | 8000 | 8001 |
| Frontend Port | 3000 | 8000 |
| Hot Reload | ✅ Yes | ❌ No |
| Matches Deployment | ❌ No | ✅ Yes |
| Best For | Development | Testing Security |

**For security testing:** Use `start_prod.sh` because it matches the deployed environment.

---

## ✅ Checklist Before Starting

- [ ] Lakebase variables in `api/.env`
- [ ] `DATABRICKS_TOKEN` in `api/.env`
- [ ] Security tables created (run `init_lakebase_metadata.py`)
- [ ] Imports tested (run `test_security_imports.py`)
- [ ] Network access to Databricks

**If all checked:**

```bash
./start_prod.sh
```

**Then test:**
```bash
curl http://localhost:8001/api/admin/security/metrics
open http://localhost:8000/admin/security
```

---

## 🎯 Bottom Line

| Question | Answer |
|----------|--------|
| **Do I need to modify `start_prod.sh`?** | ❌ No |
| **Will security module work?** | ✅ Yes (if Lakebase configured) |
| **What do I need to do?** | 1. Create tables<br>2. Test imports<br>3. Start server |
| **How long does setup take?** | ~2 minutes (one-time) |

**The security framework is designed to work seamlessly with your existing local dev setup!** 🎉

