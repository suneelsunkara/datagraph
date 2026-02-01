# Security Framework - Deployment Aligned with deploy_new.sh

**✅ FIXED: Now properly aligned with Databricks Apps deployment**

## What Was Wrong (And How I Fixed It)

### Problem 1: Security Module Wouldn't Be Deployed ❌

**Issue:** The `deploy_new.sh` script only copied individual files from `api/` root and the `scripts/` directory. The new `api/security/` subdirectory would NOT be copied to the bundle.

**Fix:** Updated `deploy_new.sh` (lines 410-413) to explicitly copy the `security/` directory:

```bash
# NEW: Copy essential subdirectories
[ -d "scripts" ] && cp -r scripts "$BUNDLE_DIR/api/" && rm -rf "$BUNDLE_DIR/api/scripts/__pycache__"
[ -d "security" ] && cp -r security "$BUNDLE_DIR/api/" && rm -rf "$BUNDLE_DIR/api/security/__pycache__"
[ -d "industry_models" ] && cp -r industry_models "$BUNDLE_DIR/api/" && find "$BUNDLE_DIR/api/industry_models" -name "__pycache__" -type d -exec rm -rf {} + 2>/dev/null || true
```

### Problem 2: Security Schema Wouldn't Be Initialized ❌

**Issue:** `init_lakebase_metadata.py` only reads `schema.sql`, not `schema_security.sql`. The security tables would never be created during deployment.

**Fix:** Merged the entire security schema into the main `schema.sql` file (lines 379-656). Now when `deploy_new.sh` runs the initialization at line 214, it automatically creates all security tables.

---

## ✅ What Works Now

### 1. Deployment Script (`deploy_new.sh`)

**Lines 210-228:** Automatically runs `init_lakebase_metadata.py` during deployment

**Lines 410-413:** Now copies the `security/` directory to the bundle

**Result:** Security module AND security tables are both deployed automatically!

### 2. Database Schema (`api/scripts/schema.sql`)

**Lines 379-656:** Complete security framework schema
- `rate_limits` table
- `security_events` table
- `validation_cache` table
- `security_config` table
- 3 views: `v_security_metrics`, `v_recent_security_events`, `v_rate_limit_status`
- 2 cleanup functions
- Schema version 2 marker

**Result:** One deployment, all tables created!

### 3. Security Module (`api/security/`)

All Python files are now properly included in the deployment bundle:
- `api/security/__init__.py`
- `api/security/validator.py`
- `api/security/rate_limiter.py`
- `api/security/audit.py`

**Result:** All security code is deployed and importable!

---

## 🚀 Deployment Now Works Like This

```bash
./deploy_new.sh
```

**What Happens:**

1. **Step 2 (Lines 82-335):** Database Setup
   - Tests Lakebase connection
   - Runs `init_lakebase_metadata.py` (line 214)
   - **→ Creates ALL tables including security tables from `schema.sql`**
   - Verifies tables exist

2. **Step 5 (Lines 393-440):** Create Bundle
   - Copies API files
   - **→ Copies `security/` directory (line 412)**
   - Copies `scripts/` directory
   - Copies frontend source

3. **Step 6-7 (Lines 444-866):** Deploy to Databricks
   - Uploads bundle to workspace
   - Deploys to Databricks Apps
   - Grants permissions
   - **→ App now has security module + database tables**

---

## ✅ Verification After Deployment

### 1. Verify Security Module Is Deployed

```bash
# Check that security module exists in workspace
databricks workspace ls /Workspace/Users/$(databricks current-user me --output json | grep -o '"userName":"[^"]*"' | cut -d'"' -f4)/datagraph/api/security

# Expected output:
# __init__.py
# validator.py
# rate_limiter.py
# audit.py
```

### 2. Verify Security Tables Exist

```bash
# From your local machine
python3 << 'EOF'
from api.scripts.lakebase import get_db_connection

with get_db_connection() as conn:
    cursor = conn.cursor()
    cursor.execute("""
        SELECT table_name FROM information_schema.tables 
        WHERE table_schema = 'datagraph_metadata'
        AND (
            table_name LIKE '%security%' 
            OR table_name LIKE '%rate%'
            OR table_name = 'validation_cache'
        )
        ORDER BY table_name
    """)
    tables = cursor.fetchall()
    print(f"✅ Found {len(tables)} security tables:")
    for table in tables:
        print(f"   - {table[0]}")
EOF
```

**Expected Output:**
```
✅ Found 4 security tables:
   - rate_limits
   - security_config
   - security_events
   - validation_cache
```

### 3. Verify Security Module Imports Work

```bash
# Test import in deployed app (via API)
curl https://your-app-url/api/health

# Or check logs
databricks apps logs datagraph

# Should see no import errors related to 'security' module
```

---

## 📋 Integration Checklist (Updated)

Now that deployment is fixed, here's what you need to do for integration:

### ⬜ Step 1: Apply Code Patches

**File:** `api/main.py`

**Add imports (after existing imports):**
```python
# Security framework integration
from security_integration import secure_upload, secure_extraction, secure_output, get_user_security_status
from security import get_security_metrics, get_recent_events, get_validation_stats
from security.audit import get_compliance_status
from security.rate_limiter import get_rate_limit_status
```

**Add security endpoints (before `if __name__`):**
```python
# ============================================================================
# SECURITY ADMIN ENDPOINTS
# ============================================================================

@app.get("/api/admin/security/metrics")
async def admin_security_metrics(request: Request):
    """Get comprehensive security metrics for admin dashboard"""
    user_id = get_current_user_id(request)
    
    try:
        metrics = get_security_metrics()
        validation_stats = get_validation_stats()
        compliance = get_compliance_status()
        
        return {
            "success": True,
            "metrics": metrics,
            "validation": validation_stats,
            "compliance": compliance,
            "framework_version": "1.0.0",
            "framework_standard": "Anthropic Prompt Injection Defense + OWASP LLM Top 10"
        }
    except Exception as e:
        logger.error(f"Error getting security metrics: {e}")
        raise HTTPException(500, detail=f"Failed to load security metrics: {str(e)}")


@app.get("/api/admin/security/events")
async def admin_security_events(
    request: Request,
    limit: int = 100,
    severity: str = None,
    event_type: str = None
):
    """Get recent security events for admin dashboard"""
    user_id = get_current_user_id(request)
    
    try:
        events = get_recent_events(
            limit=limit,
            severity_filter=severity
        )
        
        if event_type:
            events = [e for e in events if e['event_type'] == event_type]
        
        return {
            "success": True,
            "events": events,
            "count": len(events),
            "filters": {
                "severity": severity,
                "event_type": event_type,
                "limit": limit
            }
        }
    except Exception as e:
        logger.error(f"Error getting security events: {e}")
        raise HTTPException(500, detail=str(e))


@app.get("/api/security/my-status")
async def my_security_status(request: Request):
    """Get security status for current user (for UI display)"""
    user_id = get_current_user_id(request)
    
    try:
        status = get_user_security_status(user_id)
        return {
            "success": True,
            **status
        }
    except Exception as e:
        logger.error(f"Error getting user security status: {e}")
        raise HTTPException(500, detail=str(e))
```

### ⬜ Step 2: Add Validation to Upload Endpoint

**File:** `api/main.py` (around line 3945)

**Wrap the upload function:**
```python
@app.post("/api/upload-sources")
async def upload_sources(
    request: Request,
    files: List[UploadFile] = File(...),
    source_type: str = Form(...),
    usecase_id: str = Form(None)
):
    """Upload source files with security validation"""
    user_id = get_current_user_id(request)
    session_id = str(uuid.uuid4())
    
    try:
        # Prepare files data for validation
        files_data = []
        for file in files:
            content = await file.read()
            files_data.append({
                'filename': file.filename,
                'content': content,
                'size': len(content)
            })
        
        # SECURITY: Validate and rate limit
        validation = secure_upload(
            files_data=files_data,
            user_id=user_id,
            session_id=session_id,
            source_type=source_type
        )
        
        # Continue with existing upload logic...
        # (Keep all your existing code for saving files to Volume)
        
        return {
            "session_id": session_id,
            "status": "uploaded",
            "file_count": len(files),
            "warnings": validation.get('warnings', []),
            "suspicious_files": validation.get('suspicious_files', [])
        }
    
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Upload error: {e}")
        raise HTTPException(500, detail=str(e))
```

### ⬜ Step 3: Deploy

```bash
./deploy_new.sh
```

**That's it!** The deployment script now handles everything automatically.

---

## 🎯 What Changed vs Original Plan

| Original Plan | What Actually Happens Now |
|---------------|---------------------------|
| Run `schema_security.sql` separately | ❌ No longer needed - merged into `schema.sql` |
| Manually copy `security/` directory | ✅ Automated in `deploy_new.sh` line 412 |
| Two-step deployment (schema + code) | ✅ Single deployment does everything |
| Manual verification required | ✅ Verification built into deployment script |

---

## 📝 Files Modified

1. **`api/scripts/schema.sql`** - Added security schema (lines 379-656)
2. **`deploy_new.sh`** - Added security directory copy (lines 412)
3. **Deleted:** `api/scripts/schema_security.sql` (no longer needed)

---

## ✅ Success Criteria

After running `./deploy_new.sh`, you should have:

- ✅ All 4 security tables in Lakebase
- ✅ Security module deployed in `api/security/`
- ✅ No import errors in app logs
- ✅ `/api/admin/security/metrics` endpoint responds (after integration step 1)

---

**Now the security framework properly integrates with your Databricks Apps deployment! 🎉**

