# Security Integration Patches

**For compliance/demo purposes - Complete integration**

Apply these patches to integrate the security framework into your existing codebase.

---

## Patch 1: Main API - Add Security Endpoints

**File:** `api/main.py`

**Add these imports at the top (after existing imports):**

```python
# Security framework integration
from .security_integration import (
    secure_upload, 
    secure_extraction, 
    secure_output, 
    get_user_security_status
)

# Security module functions
from security import (
    get_security_metrics, 
    get_recent_events, 
    get_validation_stats
)

from security.rate_limiter import get_rate_limit_status
```

**Note:** We use `from .security_integration` (relative import) because `main.py` is at `api/main.py` and `security_integration.py` is at `api/security_integration.py`. The `security` module can be imported directly because Python adds `api/` to the module search path when running.

**Add to `/api/upload-sources` endpoint (around line 3945):**

Replace the existing function with this secured version:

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
        
        # ... rest of existing upload logic ...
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

**Add to `/api/extract-dependencies` endpoint (around line 4996):**

At the very beginning of the function, add:

```python
@app.post("/api/extract-dependencies")
async def extract_dependencies(
    background_tasks: BackgroundTasks,
    request: Request,
    session_id: str = Form(...),
    models: List[str] = Form(None),
    model_name: str = Form(None),
    model_url: str = Form(None),
    strategy: str = Form(default="ensemble")
):
    user_id = get_current_user_id(request)
    
    # SECURITY: Rate limit check
    try:
        secure_extraction(
            user_id=user_id,
            session_id=session_id,
            model_name=model_name,
            source_type=None  # Will be determined later
        )
    except HTTPException as e:
        # Return rate limit error to user
        return JSONResponse(
            status_code=e.status_code,
            content=e.detail
        )
    
    # ... rest of existing extraction code ...
```

**Add new admin security endpoints (at the end of main.py, before if __name__):**

```python
# ============================================================================
# SECURITY ADMIN ENDPOINTS
# ============================================================================

@app.get("/api/admin/security/metrics")
async def admin_security_metrics(request: Request):
    """
    Get comprehensive security metrics for admin dashboard
    
    Returns metrics, validation stats, and compliance status
    """
    user_id = get_current_user_id(request)
    
    # TODO: Add admin role check here
    # For now, allow all authenticated users
    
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
    """
    Get recent security events for admin dashboard
    
    Query params:
    - limit: Number of events to return (default 100)
    - severity: Filter by severity (WARNING, ERROR, CRITICAL)
    - event_type: Filter by event type (INJECTION_ATTEMPT, RATE_LIMIT_EXCEEDED, etc.)
    """
    user_id = get_current_user_id(request)
    
    # TODO: Add admin role check
    
    try:
        events = get_recent_events(
            limit=limit,
            severity_filter=severity
        )
        
        # Filter by event_type if provided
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


@app.get("/api/admin/security/rate-limits/{user_email}")
async def admin_user_rate_limits(
    request: Request,
    user_email: str
):
    """
    Get rate limit status for a specific user
    
    Shows current usage vs limits for all action types
    """
    admin_user_id = get_current_user_id(request)
    
    # TODO: Add admin role check
    
    try:
        status = get_rate_limit_status(user_email)
        
        return {
            "success": True,
            "user_id": user_email,
            "rate_limits": status
        }
    except Exception as e:
        logger.error(f"Error getting rate limits: {e}")
        raise HTTPException(500, detail=str(e))


@app.get("/api/security/my-status")
async def my_security_status(request: Request):
    """
    Get security status for current user (for UI display)
    
    Shows rate limit status and recent security events
    """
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

---

## Patch 2: Add Output Validation to Extractors

Apply this pattern to ALL extractors:
- `api/sql_extractor.py`
- `api/json_extractor.py`
- `api/vision_extractor.py`
- `api/databricks_catalog_extractor.py`
- `api/pbix_extractor.py`
- `api/sql_extractor_hierarchical.py`
- `api/pbix_extractor_hierarchical.py`

**Pattern (modify the main extraction function in each file):**

```python
# Add at top of file
from security_integration import secure_output

# In the extraction function (after getting model response):
async def call_model_endpoint(...) -> Dict[str, Any]:
    # ... existing model call code ...
    
    # Parse response from model
    result = parse_response(provider, response_data)
    
    # SECURITY: Validate and sanitize output
    # Note: Pass user_id and session_id from caller context
    try:
        validated_result = secure_output(
            output=result,
            user_id=user_id,  # You'll need to pass this from caller
            session_id=session_id  # You'll need to pass this from caller
        )
        return validated_result
    except HTTPException as e:
        # Log validation failure
        logger.error(f"Output validation failed: {e.detail}")
        # Return safe default
        return {
            "nodes": [],
            "edges": [],
            "metadata": {"error": "Output validation failed"},
            "confidence": 0.0
        }
```

**Important:** You'll need to modify each extractor to accept and pass through `user_id` and `session_id` parameters.

---

## Patch 3: Update Extraction Background Tasks

**File:** `api/main.py`

In `_do_extraction_work` function (around line 4194), add output validation:

```python
async def _do_extraction_work(
    session_id: str,
    models: List[str],
    model_name: Optional[str],
    model_url: Optional[str],
    strategy: str
):
    """Background task to perform extraction work"""
    try:
        session = load_session(session_id)
        session_user = session.get("user_id")
        
        # ... existing extraction logic ...
        
        # After calling extractor, before saving results:
        if result and isinstance(result, dict):
            # SECURITY: Validate output
            try:
                result = secure_output(
                    output=result,
                    user_id=session_user,
                    session_id=session_id
                )
            except Exception as val_error:
                logger.error(f"Output validation failed in background task: {val_error}")
                # Mark extraction as failed
                session["status"] = "failed"
                session["error"] = "Output validation failed"
                save_session(session_id, session)
                return
        
        # ... continue with existing save logic ...
    
    except Exception as e:
        # ... existing error handling ...
```

---

## Deployment Checklist

### 1. Deploy Database Schema

**✅ AUTOMATIC:** The security schema is now merged into `api/scripts/schema.sql` (version 2).

When you run `./deploy_new.sh`, it automatically:
- Runs `init_lakebase_metadata.py` (line 214 of deploy_new.sh)
- Creates ALL tables including security tables
- No manual step needed!

**To manually verify tables exist:**

```bash
python3 << 'EOF'
from api.scripts.lakebase import get_db_connection

with get_db_connection() as conn:
    cursor = conn.cursor()
    cursor.execute("""
        SELECT table_name FROM information_schema.tables 
        WHERE table_schema = 'datagraph_metadata'
        AND (table_name LIKE '%security%' OR table_name LIKE '%rate%')
        ORDER BY table_name
    """)
    tables = cursor.fetchall()
    print(f"✅ Found {len(tables)} security tables:")
    for t in tables:
        print(f"   - {t[0]}")
EOF
```

### 2. Copy Security Module (✅ AUTOMATIC)

The `deploy_new.sh` script now automatically copies the `api/security/` directory to the bundle (line 412).

**No manual action needed!**

### 3. Apply Code Patches

Apply the patches above to `api/main.py` (add security endpoints and wrap upload).

### 4. Test Locally

```bash
# Start API
cd api
source venv/bin/activate
uvicorn main:app --reload --port 8000

# Test security endpoint
curl http://localhost:8000/api/admin/security/metrics

# Test rate limiting (make 11 rapid requests)
for i in {1..11}; do
  curl -X POST http://localhost:8000/api/upload-sources \
    -F "files=@test.sql" \
    -F "source_type=sql_sources"
done
# 11th should return 429
```

### 5. Deploy to Databricks Apps

```bash
./deploy_new.sh
```

**This single command now:**
- ✅ Deploys security schema (automatically via init_lakebase_metadata.py)
- ✅ Copies security module directory (automatically at line 412)
- ✅ Deploys everything to Databricks Apps

### 6. Verify in Production

```bash
# Check security tables
databricks sql execute \
  --statement "SELECT COUNT(*) FROM security_events"

# View recent events
databricks sql execute \
  --statement "SELECT * FROM security_events ORDER BY timestamp DESC LIMIT 10"
```

---

## For Demo/Compliance Purposes

### Show to Auditors/Customers

1. **Admin Dashboard**: Navigate to `/admin/security`
   - Shows real-time security metrics
   - Recent security events
   - Compliance status (OWASP LLM Top 10)
   - Rate limit monitoring

2. **Documentation**: Share `docs/SECURITY_FRAMEWORK.md`
   - Complete framework documentation
   - Industry standards compliance
   - Threat model
   - Testing results

3. **Database Queries**: Run these in Databricks SQL Editor

```sql
-- Show security framework is active
SELECT * FROM security_config;

-- Show recent security events
SELECT timestamp, event_type, severity, user_id, description
FROM security_events
ORDER BY timestamp DESC
LIMIT 50;

-- Show rate limit enforcement
SELECT * FROM v_rate_limit_status;

-- Show compliance metrics
SELECT * FROM v_security_metrics;
```

4. **Live Demo**: Upload a file with injection patterns
   - Shows detection in real-time
   - Event logged to security_events table
   - Visible in admin dashboard

---

## Troubleshooting

### "ImportError: No module named 'security_integration'"

Make sure `api/security_integration.py` exists.

### "Table security_events does not exist"

Run the schema deployment script (Step 1 above).

### "Permission denied on table security_events"

Grant permissions to service principal:
```sql
GRANT ALL ON TABLE security_events TO "<service-principal-id>";
GRANT ALL ON TABLE rate_limits TO "<service-principal-id>";
GRANT ALL ON TABLE security_config TO "<service-principal-id>";
```

### Rate limits not working

Check that actions are being recorded:
```sql
SELECT COUNT(*) FROM rate_limits
WHERE timestamp > NOW() - INTERVAL '1 hour';
```

If zero, check that `record_action()` is being called.

---

This completes the security framework integration for compliance/demo purposes.

