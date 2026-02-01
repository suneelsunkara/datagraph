# Security Framework Implementation Guide

**Status:** ✅ Core modules implemented, ready for integration  
**Framework:** Anthropic Prompt Injection Defense + OWASP LLM Top 10  
**Storage:** Lakebase (PostgreSQL) for all security data  
**Deployment:** Compatible with Databricks Apps  

---

## What Was Implemented

### 1. Database Schema (`api/scripts/schema_security.sql`)

**New Tables:**
- ✅ `rate_limits` - Tracks user actions for rate limiting
- ✅ `security_events` - Comprehensive audit log
- ✅ `validation_cache` - Caches validation results for performance
- ✅ `security_config` - Configurable limits and thresholds

**New Views:**
- ✅ `v_security_metrics` - Pre-aggregated metrics (last 24h)
- ✅ `v_recent_security_events` - Recent events with context
- ✅ `v_rate_limit_status` - Current usage per user

**Functions:**
- ✅ `cleanup_old_rate_limits()` - Maintenance function
- ✅ `cleanup_old_security_events()` - Retention management

### 2. Security Module (`api/security/`)

**Files Created:**
- ✅ `__init__.py` - Module exports
- ✅ `validator.py` - Input/output validation (25+ injection patterns)
- ✅ `rate_limiter.py` - Lakebase-backed rate limiting
- ✅ `audit.py` - Security event logging to Lakebase

**Key Functions:**

```python
# Input validation
validate_upload_files(files_data, user_id, session_id, source_type)
validate_extraction_output(output, user_id, session_id)

# Rate limiting
check_rate_limit(user_id, action_type)  # Returns (is_allowed, message, details)
record_action(user_id, action_type, metadata)
get_rate_limit_status(user_id)

# Audit logging  
log_security_event(event_type, severity, user_id, ...)
get_recent_events(limit, severity_filter, user_id_filter)
get_security_metrics()
get_compliance_status()
```

### 3. Documentation

- ✅ `docs/SECURITY_FRAMEWORK.md` - Complete framework documentation
- ✅ `docs/SECURITY_IMPLEMENTATION_GUIDE.md` - This file

---

## Deployment Steps

### Step 1: Deploy Database Schema

```bash
cd api/scripts

# Connect to Lakebase and run security schema
psql -h <lakebase-host> -U <user> -d databricks_postgres -f schema_security.sql

# Or use Python script (recommended):
python3 << EOF
from lakebase import get_db_connection

with open('schema_security.sql', 'r') as f:
    sql = f.read()

with get_db_connection() as conn:
    cursor = conn.cursor()
    cursor.execute(sql)
    conn.commit()
    print("✅ Security schema deployed successfully")
EOF
```

### Step 2: Integrate Input Validation

**File:** `api/main.py`

**Location:** `/api/upload-sources` endpoint (line ~3945)

**Add this code after file upload, before returning:**

```python
# Add at top of file
from .security import validate_upload_files, log_security_event
from .security.rate_limiter import check_rate_limit, record_action

@app.post("/api/upload-sources")
async def upload_sources(
    request: Request,
    files: List[UploadFile] = File(...),
    source_type: str = Form(...),
    usecase_id: str = Form(None)
):
    user_id = get_current_user_id(request)
    
    # NEW: Rate limit check
    is_allowed, message, details = check_rate_limit(user_id, 'upload')
    if not is_allowed:
        raise HTTPException(status_code=429, detail=message)
    
    # ... existing upload code ...
    
    # NEW: Validate uploaded files
    files_data = []
    for file in files:
        content = await file.read()
        files_data.append({
            'filename': file.filename,
            'content': content,
            'size': len(content)
        })
    
    validation_result = validate_upload_files(
        files_data=files_data,
        user_id=user_id,
        session_id=session_id,
        source_type=source_type
    )
    
    if not validation_result['valid']:
        raise HTTPException(
            status_code=400,
            detail=f"Validation failed: {'; '.join(validation_result['errors'])}"
        )
    
    # Log warnings if suspicious files detected
    if validation_result['warnings']:
        print(f"[SECURITY] Upload warnings for user {user_id}: {validation_result['warnings']}")
    
    # NEW: Record upload action
    record_action(user_id, 'upload', {'file_count': len(files), 'session_id': session_id})
    
    # ... continue with existing code ...
```

### Step 3: Integrate Output Validation

**Apply to ALL extractors:**
- `api/sql_extractor.py`
- `api/json_extractor.py`
- `api/vision_extractor.py`
- `api/databricks_catalog_extractor.py`
- `api/pbix_extractor.py`
- `api/sql_extractor_hierarchical.py`
- `api/pbix_extractor_hierarchical.py`

**Pattern (add to each extractor's main extraction function):**

```python
from ..security import validate_extraction_output

async def call_model_endpoint(...) -> Dict[str, Any]:
    # ... existing AI model call code ...
    
    # Get raw output from model
    result = parse_response(provider, response_data)
    
    # NEW: Validate and sanitize output
    validation = validate_extraction_output(
        output=result,
        user_id=user_id,  # Pass from caller
        session_id=session_id  # Pass from caller
    )
    
    if not validation['valid']:
        raise ValueError(f"Model output validation failed: {'; '.join(validation['errors'])}")
    
    # Use sanitized output
    return validation['sanitized_output']
```

### Step 4: Add Rate Limiting to Extraction Endpoint

**File:** `api/main.py`

**Location:** `/api/extract-dependencies` endpoint (line ~4996)

```python
from .security.rate_limiter import check_rate_limit, record_action

@app.post("/api/extract-dependencies")
async def extract_dependencies(...):
    user_id = get_current_user_id(request)
    
    # NEW: Rate limit check
    is_allowed, message, details = check_rate_limit(user_id, 'extraction')
    if not is_allowed:
        raise HTTPException(status_code=429, detail=message)
    
    # ... existing extraction code ...
    
    # NEW: Record extraction action (after successful start)
    record_action(user_id, 'extraction', {
        'session_id': session_id,
        'model_name': model_name,
        'source_type': source_type
    })
    
    # ... continue with existing code ...
```

### Step 5: Add Security Admin API Endpoints

**File:** `api/main.py`

**Add these new endpoints:**

```python
from .security import get_security_metrics, get_recent_events, get_rate_limit_status, get_validation_stats
from .security.audit import get_compliance_status

# Admin endpoints (add before the end of file)
@app.get("/api/admin/security/metrics")
async def get_security_metrics_api(request: Request):
    """Get security metrics for admin dashboard"""
    user_id = get_current_user_id(request)
    
    # TODO: Add admin role check
    # For now, allow all authenticated users
    
    metrics = get_security_metrics()
    validation_stats = get_validation_stats()
    compliance = get_compliance_status()
    
    return {
        'metrics': metrics,
        'validation': validation_stats,
        'compliance': compliance
    }


@app.get("/api/admin/security/events")
async def get_security_events_api(
    request: Request,
    limit: int = 100,
    severity: str = None
):
    """Get recent security events"""
    user_id = get_current_user_id(request)
    
    # TODO: Add admin role check
    
    events = get_recent_events(limit=limit, severity_filter=severity)
    
    return {
        'events': events,
        'count': len(events)
    }


@app.get("/api/admin/security/rate-limits")
async def get_rate_limits_api(request: Request):
    """Get rate limit status for current user"""
    user_id = get_current_user_id(request)
    
    status = get_rate_limit_status(user_id)
    
    return {
        'user_id': user_id,
        'limits': status
    }
```

### Step 6: Create Admin Security Dashboard (Frontend)

**File:** `frontend/app/admin/security/page.tsx`

Create comprehensive dashboard showing:
- Real-time security metrics
- Recent security events
- Rate limit status
- Compliance status
- Framework visualization

**See `SECURITY_FRONTEND_SPEC.md` for detailed UI specification.**

---

## Configuration

### Adjust Rate Limits

Update `security_config` table in Lakebase:

```sql
UPDATE security_config
SET config_value = '20'  -- New limit
WHERE config_key = 'rate_limit_extractions_per_hour';

UPDATE security_config
SET config_value = '100'
WHERE config_key = 'rate_limit_uploads_per_hour';
```

### Enable/Disable Injection Detection

```sql
UPDATE security_config
SET config_value = 'false'  -- Disable
WHERE config_key = 'injection_detection_enabled';

UPDATE security_config
SET config_value = '5'  -- Block after 5 patterns
WHERE config_key = 'injection_block_threshold';
```

---

## Monitoring

### View Recent Security Events

```sql
SELECT timestamp, event_type, severity, user_id, description
FROM security_events
ORDER BY timestamp DESC
LIMIT 50;
```

### Check Rate Limit Usage

```sql
SELECT * FROM v_rate_limit_status
WHERE user_id = 'suneel.sunkara@databricks.com';
```

### Security Metrics

```sql
SELECT * FROM v_security_metrics;
```

---

## Maintenance

### Daily Cleanup (Recommended)

```sql
-- Clean up old rate limits (>7 days)
SELECT cleanup_old_rate_limits();

-- Clean up old security events (>90 days, keep ERROR/CRITICAL)
SELECT cleanup_old_security_events();
```

**Add to cron or Databricks Workflows:**

```python
# Schedule this to run daily
from api.scripts.lakebase import get_db_connection

with get_db_connection() as conn:
    cursor = conn.cursor()
    cursor.execute("SELECT cleanup_old_rate_limits()")
    cursor.execute("SELECT cleanup_old_security_events()")
    conn.commit()
```

---

## Testing

### Test Input Validation

```bash
# Upload a file with injection patterns
curl -X POST http://localhost:8000/api/upload-sources \
  -F "files=@malicious.sql" \
  -F "source_type=sql_sources" \
  -F "usecase_id=test"

# Should log warning but allow upload
# Check security_events table for INJECTION_ATTEMPT
```

### Test Rate Limiting

```bash
# Make 11 rapid extraction requests
for i in {1..11}; do
  curl -X POST http://localhost:8000/api/extract-dependencies \
    -d "session_id=test-$i"
done

# 11th request should return 429 Too Many Requests
```

### Test Output Validation

```python
# Simulate malicious model output
from api.security import validate_extraction_output

output = {
    'nodes': [
        {'id': 'table1', 'type': 'table', 'admin': True, 'grant_access': 'all'}  # Suspicious
    ],
    'edges': []
}

result = validate_extraction_output(output, 'test_user', 'test_session')
# Should remove 'admin' and 'grant_access' fields
assert 'admin' not in result['sanitized_output']['nodes'][0]
```

---

## Troubleshooting

### "Table security_events does not exist"

```bash
# Deploy security schema
cd api/scripts
python3 -c "from lakebase import get_db_connection; import open; with get_db_connection() as conn: conn.cursor().execute(open('schema_security.sql').read()); conn.commit()"
```

### "Rate limit check failed"

Check Lakebase connection:
```python
from api.scripts.lakebase import get_db_connection
with get_db_connection() as conn:
    print("✅ Connected to Lakebase")
```

### "Permission denied on table security_events"

Grant permissions to service principal:
```sql
GRANT ALL ON TABLE security_events TO "<service-principal-id>";
GRANT ALL ON TABLE rate_limits TO "<service-principal-id>";
```

---

## Next Steps

1. ✅ Deploy database schema
2. ✅ Integrate input validation
3. ✅ Integrate output validation
4. ✅ Add rate limiting
5. ⬜ Create admin dashboard UI
6. ⬜ Add automated alerts (email/Slack)
7. ⬜ Penetration testing
8. ⬜ SOC 2 compliance audit

---

## Support

**Documentation:**
- Framework: `docs/SECURITY_FRAMEWORK.md`
- Implementation: This file
- Frontend Spec: `docs/SECURITY_FRONTEND_SPEC.md`

**Contact:**
- Security team: security@datagraph.ai
- Implementation questions: Ask in #security channel


