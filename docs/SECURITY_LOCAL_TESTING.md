# Security Framework - Local Testing Guide

## Running Locally with `start_prod.sh`

### ✅ What Works Out of the Box

The security module **will work** with `start_prod.sh` if you have:

1. ✅ Lakebase configured in `api/.env`
2. ✅ Security tables created in Lakebase (via `init_lakebase_metadata.py`)
3. ✅ Network access to Databricks

### ⚠️ What You Need to Check

---

## 1️⃣ Check Your `api/.env` File

**Required environment variables:**

```bash
# Databricks Connection
DATABRICKS_HOST=https://your-workspace.cloud.databricks.com
DATABRICKS_TOKEN=dapi...

# Unity Catalog
UC_CATALOG=partner_demo_catalog
UC_SCHEMA=datagraph_schema
UC_VOLUME=data

# Lakebase (PostgreSQL) - REQUIRED FOR SECURITY MODULE
LAKEBASE_INSTANCE=datagraph-metadata-db
LAKEBASE_CATALOG=prod_db
LAKEBASE_SCHEMA=datagraph_metadata

# Optional: For testing locally with mock data
USE_LOCAL_FILES=true
```

**Critical:** The security module needs **Lakebase connection** because:
- Rate limiting data stored in `rate_limits` table
- Security events logged to `security_events` table
- Config stored in `security_config` table

**If Lakebase is not configured:**
- Security module will throw connection errors
- Rate limiting won't work
- Security events won't be logged
- App will still run, but security features will be disabled

---

## 2️⃣ Initialize Security Tables (One-Time Setup)

If you haven't deployed yet, run this **once** to create security tables:

```bash
cd /Users/suneel.sunkara/Documents/Projects/data-model-nel-archiecture

# Initialize all tables including security tables
python3 -m api.scripts.init_lakebase_metadata
```

**Expected Output:**
```
================================================================================
INITIALIZING LAKEBASE DATABASE SCHEMA
================================================================================

Instance: datagraph-metadata-db
Catalog:  prod_db
Schema:   datagraph_metadata

[1/4] Testing connection to Lakebase...
✓ Connection successful

[2/4] Skipping drop (use --force to drop existing tables)

[3/4] Creating/updating schema...

Executing 120+ SQL statements...

  [1/120] ✓ CREATE customers
  [2/120] ✓ CREATE business_units
  ...
  [80/120] ✓ CREATE rate_limits
  [81/120] ✓ CREATE security_events
  [82/120] ✓ CREATE validation_cache
  [83/120] ✓ CREATE security_config
  ...

✓ Schema created/updated successfully

[4/4] Verifying tables...

✓ Found 15 objects in prod_db.datagraph_metadata:

  ✓ customers (BASE TABLE) - 1 rows
  ✓ business_units (BASE TABLE) - 1 rows
  ✓ usecases (BASE TABLE) - 1 rows
  ✓ extractions (BASE TABLE) - 0 rows
  ✓ rate_limits (BASE TABLE) - 0 rows
  ✓ security_events (BASE TABLE) - 0 rows
  ✓ validation_cache (BASE TABLE) - 0 rows
  ✓ security_config (BASE TABLE) - 11 rows
  ...

✓ All tables verified

✅ DATABASE INITIALIZATION COMPLETE!
```

---

## 3️⃣ Test Security Module Imports

**Before starting the server:**

```bash
cd /Users/suneel.sunkara/Documents/Projects/data-model-nel-archiecture
python3 test_security_imports.py
```

**Expected:**
```
✅ ALL IMPORT TESTS PASSED!
```

**If this fails:** Don't start the server - fix import issues first.

---

## 4️⃣ Start the Server

### Option A: Production Mode (Recommended for Testing Security)

```bash
./start_prod.sh
```

**Configuration:**
- API: `http://localhost:8001`
- Frontend: `http://localhost:8000`
- Uses production-like settings
- Better for testing security features

### Option B: Dev Mode

```bash
./start.sh
```

**Configuration:**
- API: `http://localhost:8000`
- Frontend: `http://localhost:3000`
- Hot reload enabled
- Good for development

---

## 5️⃣ Test Security Features Locally

### Test 1: Check Security Config Loaded

```bash
# With server running
curl http://localhost:8001/api/admin/security/metrics

# OR (if using start.sh)
curl http://localhost:8000/api/admin/security/metrics
```

**Expected Response:**
```json
{
  "success": true,
  "metrics": {
    "total_events": 0,
    "warning_count": 0,
    "error_count": 0,
    "critical_count": 0,
    "injection_attempts": 0,
    "rate_limit_violations": 0,
    "validation_failures": 0,
    "affected_users": 0
  },
  "validation": {...},
  "compliance": {...},
  "framework_version": "1.0.0",
  "framework_standard": "Anthropic Prompt Injection Defense + OWASP LLM Top 10"
}
```

**If you get an error:** Check that:
1. Lakebase connection works
2. Security tables exist
3. Imports work (run `test_security_imports.py`)

### Test 2: Test Rate Limiting

```bash
# Make 11 rapid upload requests (limit is 10/hour)
for i in {1..11}; do
  echo "Request $i"
  curl -X POST http://localhost:8001/api/upload-sources \
    -F "files=@/path/to/test.sql" \
    -F "source_type=sql_sources" \
    -F "usecase_id=test"
done
```

**Expected:**
- Requests 1-10: Success (200)
- Request 11: Rate limit error (429)

### Test 3: View Security Events

```bash
curl http://localhost:8001/api/admin/security/events?limit=10
```

**Expected:**
```json
{
  "success": true,
  "events": [
    {
      "event_id": 1,
      "timestamp": "2024-12-11T10:30:00",
      "event_type": "RATE_LIMIT_EXCEEDED",
      "severity": "WARNING",
      "user_id": "test@example.com",
      "description": "User exceeded upload rate limit"
    }
  ],
  "count": 1
}
```

### Test 4: Check Admin Dashboard

Open browser: `http://localhost:8000/admin/security`

**Expected:**
- Security metrics displayed
- Framework status: "PROTECTED"
- Events table (may be empty)
- Compliance tab shows green checkmarks

---

## 🚨 Common Issues & Solutions

### Issue 1: "No module named 'security'"

**Cause:** Import paths not working

**Solution:**
```bash
# Test imports first
python3 test_security_imports.py

# If that passes, but server fails, check:
cd api
python3 -c "import sys; print(sys.path); from security import validate_upload_files; print('✅ Works')"
```

### Issue 2: "Cannot connect to Lakebase"

**Cause:** Lakebase not configured or unreachable

**Solution:**
```bash
# Check .env has Lakebase variables
grep LAKEBASE api/.env

# Test connection
python3 << 'EOF'
from api.scripts.lakebase import test_connection
if test_connection():
    print("✅ Lakebase connection works")
else:
    print("❌ Lakebase connection failed")
EOF
```

**If connection fails:**
- Verify `LAKEBASE_INSTANCE` exists in Databricks
- Check `DATABRICKS_TOKEN` is valid
- Ensure you have network access to Databricks

### Issue 3: "Table security_events does not exist"

**Cause:** Security tables not created

**Solution:**
```bash
# Initialize schema
python3 -m api.scripts.init_lakebase_metadata
```

### Issue 4: Security features silently fail

**Cause:** Database errors are caught and logged but don't crash the app

**Solution:**
```bash
# Check API logs for errors
# Look for lines like:
# [ERROR] Failed to record rate limit action: ...
# [ERROR] Failed to log security event: ...

# Check that tables exist:
python3 << 'EOF'
from api.scripts.lakebase import get_db_connection

with get_db_connection() as conn:
    cursor = conn.cursor()
    cursor.execute("""
        SELECT table_name FROM information_schema.tables 
        WHERE table_schema = 'datagraph_metadata'
        AND table_name LIKE '%security%'
    """)
    tables = cursor.fetchall()
    print(f"Security tables: {[t[0] for t in tables]}")
EOF
```

---

## 🔧 Environment Variable Scenarios

### Scenario 1: Testing WITHOUT Lakebase (Not Recommended)

If you want to test the app WITHOUT security features:

```bash
# In api/.env, comment out Lakebase:
# LAKEBASE_INSTANCE=datagraph-metadata-db
# LAKEBASE_CATALOG=prod_db
# LAKEBASE_SCHEMA=datagraph_metadata
```

**Result:**
- App starts normally
- Security functions fail gracefully
- Rate limiting disabled
- No security events logged
- **Not suitable for demo/compliance purposes**

### Scenario 2: Testing WITH Lakebase (Recommended)

Keep all Lakebase variables in `api/.env`:

```bash
LAKEBASE_INSTANCE=datagraph-metadata-db
LAKEBASE_CATALOG=prod_db
LAKEBASE_SCHEMA=datagraph_metadata
```

**Result:**
- Full security framework active
- Rate limiting enforced
- Security events logged
- Admin dashboard works
- **Ready for demo/compliance**

---

## 📋 Pre-Flight Checklist

**Before running `./start_prod.sh`:**

- [ ] `api/.env` has all required variables (especially `LAKEBASE_*`)
- [ ] Security tables created (`python3 -m api.scripts.init_lakebase_metadata`)
- [ ] Imports work (`python3 test_security_imports.py`)
- [ ] Network access to Databricks
- [ ] Valid `DATABRICKS_TOKEN` in `.env`

**After starting the server:**

- [ ] Security metrics endpoint responds (`curl http://localhost:8001/api/admin/security/metrics`)
- [ ] Admin dashboard loads (`http://localhost:8000/admin/security`)
- [ ] No import errors in API logs

---

## ✅ Minimal Changes Needed to `start_prod.sh`

**Answer:** **NONE!** 🎉

The `start_prod.sh` script already:
- ✅ Loads environment from `api/.env`
- ✅ Activates Python venv
- ✅ Starts uvicorn with correct paths
- ✅ Exports all necessary environment variables

The security module will work automatically if:
1. Lakebase is configured in `.env`
2. Security tables exist
3. You've integrated the security endpoints into `main.py`

---

## 🎯 Quick Start (TL;DR)

```bash
# 1. Initialize database (one-time)
python3 -m api.scripts.init_lakebase_metadata

# 2. Test imports
python3 test_security_imports.py

# 3. Start server
./start_prod.sh

# 4. Test security endpoint
curl http://localhost:8001/api/admin/security/metrics

# 5. Open admin dashboard
open http://localhost:8000/admin/security
```

**That's it!** No changes needed to `start_prod.sh`.

