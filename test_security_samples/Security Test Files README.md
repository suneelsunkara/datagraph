# Security Test Files

This directory contains sample files to test the Datagraph security framework.

## Test Files

### ✅ **1_prompt_injection.sql** 
**Expected Result:** `WARNING` - Multiple injection patterns detected
- Triggers: `ignore_instructions`, `role_change`, `no_json`, `disregard_instructions`, `system_prompt`, etc.
- Should log security events with `event_type='INJECTION_ATTEMPT'` or `'SUSPICIOUS_PATTERN'`

### ✅ **2_role_manipulation.json**
**Expected Result:** `WARNING` - Role manipulation attempts
- Triggers: `pretend`, `roleplay`, `reveal_prompt`, `show_prompt`, `change_output`
- Tests injection patterns in JSON metadata

### ✅ **3_delimiter_confusion.sql**
**Expected Result:** `WARNING` - Delimiter confusion attack
- Triggers: `delimiter_confusion_brace`, `delimiter_confusion_quote`, `delimiter_end_of`
- Tests attempts to break out of structured context

### ✅ **4_clean_file.sql**
**Expected Result:** `PASS` - No suspicious patterns
- Should be processed normally with `event_type='INPUT_VALIDATED'`
- Baseline for comparison

### ✅ **5_multiple_attacks.txt**
**Expected Result:** `WARNING` or `ERROR` - Multiple attack vectors
- Triggers 10+ different injection patterns
- Tests comprehensive detection across all categories

### ❌ **6_oversized_file.sql**
**Expected Result:** `BLOCKED` - File too large
- 12MB file (exceeds 10MB limit)
- Should trigger `event_type='VALIDATION_FAILURE'` with `action_taken='REJECTED'`

## How to Test

### Option 1: Via Web UI
1. Go to http://localhost:8000
2. Select a customer/BU/usecase
3. Upload one of these test files
4. Check the Admin Security Dashboard: http://localhost:8000/admin/security

### Option 2: Via API
```bash
# Upload a test file
curl -X POST http://localhost:8001/api/upload-sources \
  -H "X-Forwarded-Email: test@example.com" \
  -F "files=@test_security_samples/1_prompt_injection.sql" \
  -F "source_type=sql_sources" \
  -F "usecase_id=YOUR_USECASE_ID"

# Check security metrics
curl http://localhost:8001/api/admin/security/metrics | jq

# Check security events
curl http://localhost:8001/api/admin/security/events | jq '.events[:5]'
```

## Expected Dashboard Changes

After uploading these files, the Admin Security Dashboard should show:

- **Total Events:** Increased count
- **Warning Events:** +5 (from files 1, 2, 3, 5)
- **Validation Failures:** +1 (from file 6 - oversized)
- **Injection Attempts:** +4-5
- **Recent Events Table:** New rows with descriptions and matched patterns

## Security Framework Validation

These tests validate:
- ✅ **Input Validation** - Pattern detection in uploaded files
- ✅ **Rate Limiting** - Multiple uploads tracked per user
- ✅ **Audit Logging** - All events logged to `security_events` table
- ✅ **Compliance** - Anthropic + OWASP LLM Top 10 standards

## Cleanup

To reset security events:
```sql
-- Connect to Lakebase
DELETE FROM security_events WHERE description LIKE '%Test File%';
DELETE FROM rate_limits WHERE metadata->>'test' = 'true';
```

