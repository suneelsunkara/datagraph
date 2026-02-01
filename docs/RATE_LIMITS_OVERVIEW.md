# Rate Limits Overview

## 📊 Configured Rate Limits

Based on `api/security/rate_limiter.py`, here are the rate limits set in the system:

| Action Type | Limit | Time Window | Measured Per |
|------------|-------|-------------|--------------|
| **Upload** | 50 | 1 hour | User |
| **Extraction** | 10 | 1 hour | User |
| **API Call** | 100 | 1 hour | User |
| **Merge** | 5 | 1 hour | User |

---

## ✅ Currently Enforced (Active)

### 1. **Upload Rate Limit** ✅
- **Location**: `/api/upload-sources` endpoint in `api/main.py` (line ~4072)
- **Limit**: **50 uploads per hour** per user
- **Behavior**: Logs warning but **ALLOWS** the upload (soft limit)
- **Measured**: Every time a file is uploaded to a session
- **Database tracking**: `rate_limits` table with `action_type='upload'`

```python
# Current implementation (SOFT LIMIT - logs but allows)
rate_limit_ok, rate_msg = check_rate_limit(user_id, 'upload', session_id)
if not rate_limit_ok:
    log_security_event(...)
    security_warnings.append(f"⚠️ Rate limit warning: {rate_msg}")
    # ⚠️ NOTE: Does NOT block the upload, just warns!
```

---

## ❌ Configured But NOT Yet Enforced

### 2. **Extraction Rate Limit** ❌
- **Limit**: **10 extractions per hour** per user
- **Where it should be**: `/api/extract-dependencies` endpoint
- **Status**: ⚠️ **Code exists in `security_integration.py` but NOT called in `main.py`**
- **What would be measured**: Each time a user clicks "Extract" to run AI analysis

### 3. **API Call Rate Limit** ❌
- **Limit**: **100 API calls per hour** per user
- **Where it should be**: FastAPI middleware or per-endpoint decorator
- **Status**: ⚠️ **NOT implemented**
- **What would be measured**: Every API request (GET/POST to any `/api/*` endpoint)

### 4. **Merge Rate Limit** ❌
- **Limit**: **5 merges per hour** per user
- **Where it should be**: `/api/merge-extractions` endpoint
- **Status**: ⚠️ **NOT implemented**
- **What would be measured**: Each time a user merges multiple extraction results

---

## 📈 What Gets Tracked in the Database

The `rate_limits` table in Lakebase stores:

```sql
CREATE TABLE rate_limits (
    id SERIAL PRIMARY KEY,
    user_id TEXT NOT NULL,
    action_type TEXT NOT NULL,  -- 'upload', 'extraction', 'api_call', 'merge'
    timestamp TIMESTAMPTZ DEFAULT NOW(),
    session_id TEXT,
    metadata JSONB
);
```

**Current Data**:
- ✅ Upload actions (from backfill + live tracking)
- ❌ Extraction actions (NOT tracked - would need to add)
- ❌ API calls (NOT tracked)
- ❌ Merge actions (NOT tracked)

---

## 🎯 Dashboard Metrics

The Security Dashboard shows:
- **Rate Limit Violations**: Events where `event_type='RATE_LIMIT_EXCEEDED'`
- **Currently only shows upload rate limit warnings** (since that's the only active enforcement)

---

## 🔧 Configurable Limits

Limits can be adjusted via the `security_config` table:

```sql
INSERT INTO security_config (config_key, config_value, description)
VALUES 
    ('rate_limit_uploads_per_hour', '50', 'Max file uploads per user per hour'),
    ('rate_limit_extractions_per_hour', '10', 'Max AI extractions per user per hour'),
    ('rate_limit_api_calls_per_hour', '100', 'Max API calls per user per hour');
```

If these config values exist, they override the defaults in `rate_limiter.py`.

---

## 🚀 Recommendations

### Option 1: Keep Current (Upload Only) ✅
- **Pros**: Simple, less friction for users
- **Cons**: No protection against extraction abuse or API spam

### Option 2: Add Extraction Rate Limiting 🎯
- **Impact**: HIGH - prevents users from spamming expensive AI model calls
- **Effort**: LOW - code already exists, just needs to be called
- **Recommendation**: **DO THIS NEXT** - extraction is the most expensive operation

```python
# Add to extract_dependencies() in main.py around line 5128:
from api.security.rate_limiter import check_rate_limit, record_action

# Check rate limit
is_allowed, message, details = check_rate_limit(user_id, 'extraction')
if not is_allowed:
    raise HTTPException(status_code=429, detail=f"Rate limit exceeded: {message}")

# ... do extraction ...

# Record the action
record_action(user_id, 'extraction', {'session_id': session_id, 'models': models})
```

### Option 3: Add API-Wide Rate Limiting 🔒
- **Impact**: MEDIUM - prevents API abuse
- **Effort**: MEDIUM - requires middleware or decorator pattern
- **When**: Consider if you see suspicious API traffic patterns

### Option 4: Change Upload to HARD BLOCK 🚫
- **Current**: Soft limit (logs warning, allows upload)
- **Change to**: Hard block (reject the upload)
- **Trade-off**: Better security vs. potential user frustration

```python
# Change line 4073 in main.py from:
if not rate_limit_ok:
    security_warnings.append(...)  # Just warns

# To:
if not rate_limit_ok:
    raise HTTPException(status_code=429, detail=rate_msg)  # BLOCKS
```

---

## 📊 Current Usage Patterns

You can check actual usage with:

```sql
-- Uploads per user in last hour
SELECT user_id, COUNT(*) as upload_count
FROM rate_limits
WHERE action_type = 'upload'
  AND timestamp > NOW() - INTERVAL '1 hour'
GROUP BY user_id
ORDER BY upload_count DESC;

-- Rate limit status view
SELECT * FROM v_rate_limit_status;
```

---

## 🎓 Why These Limits?

Based on **Anthropic's AI safety guidelines**:

1. **Upload (50/hr)**: Reasonable for legitimate users uploading multiple files per project
2. **Extraction (10/hr)**: Expensive AI operations - prevents cost abuse
3. **API Calls (100/hr)**: General abuse prevention
4. **Merge (5/hr)**: Low-frequency operation - very generous limit

These are **configurable** and can be adjusted based on your actual usage patterns!

