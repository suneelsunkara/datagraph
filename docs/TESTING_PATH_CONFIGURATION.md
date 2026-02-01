# Testing Path Configuration

## Quick Verification

Run the verification script to confirm paths are correctly configured:

```bash
python3 scripts/verify_paths.py
```

Expected output:
```
✅ SUCCESS: All paths correctly configured!
   - All paths are absolute
   - All paths are in project root
   - No paths in api folder
```

---

## Manual Testing

### 1. Start the API

```bash
cd api
python3 main.py
```

Look for startup logs showing paths:

```
🚀 DataGraph AI API Starting Up
================================================================================
[ENVIRONMENT]
  LOCAL_TRAINING_DATA_PATH_SQL: /Users/.../data/training/sql_sources
  LOCAL_TRAINING_RESULTS_PATH_SQL: /Users/.../data/results/sql_sources
  LOCAL_EXTRACTION_PATH_SQL: /Users/.../data/extracts/sql_sources ⭐
  LOCAL_EXTRACTION_PATH_NON_SQL: /Users/.../data/extracts/non_sql_sources ⭐

[STARTUP] ✅ Extract directories created/verified
```

**✅ Verify**: All paths should show project root, NOT `api/data/...`

### 2. Test Extraction

1. Open frontend: http://localhost:3000
2. Upload a large SQL file (>50KB)
3. Extract dependencies
4. Check file saved correctly:

```bash
ls -la data/extracts/sql_sources/
# Should see: {session_id}_extraction.json
```

**✅ Verify**: File saved to `<project_root>/data/extracts/` not `api/data/extracts/`

### 3. Verify No Files in Wrong Location

```bash
# This should show NO files (api folder should NOT have data directory)
ls -la api/data/ 2>/dev/null || echo "✅ No api/data folder - correct!"
```

**✅ Expected**: No `api/data/` directory exists

---

## Environment Variable Testing

### Test 1: Default Paths (No .env)

```bash
cd api
# Remove .env if exists
rm -f .env
python3 -c "
import sys
sys.path.insert(0, '.')
from main import LOCAL_EXTRACTION_PATH_SQL
print(f'Extract Path: {LOCAL_EXTRACTION_PATH_SQL}')
assert 'data/extracts/sql_sources' in LOCAL_EXTRACTION_PATH_SQL
assert 'api/data' not in LOCAL_EXTRACTION_PATH_SQL
print('✅ Default paths work correctly!')
"
```

### Test 2: Custom Paths (.env override)

```bash
cd api
# Create test .env
cat > .env.test << EOF
LOCAL_EXTRACTION_PATH_SQL=/tmp/test_extracts/sql
EOF

# Test with custom env
export $(cat .env.test | xargs)
python3 -c "
import sys, os
sys.path.insert(0, '.')
from main import LOCAL_EXTRACTION_PATH_SQL
print(f'Extract Path: {LOCAL_EXTRACTION_PATH_SQL}')
assert LOCAL_EXTRACTION_PATH_SQL == '/tmp/test_extracts/sql'
print('✅ Environment override works correctly!')
"

# Cleanup
rm .env.test
unset LOCAL_EXTRACTION_PATH_SQL
```

---

## Integration Testing

### Full Extraction Flow Test

```bash
# 1. Start API
cd api
python3 main.py &
API_PID=$!
sleep 3

# 2. Start Frontend (in another terminal)
cd frontend
npm run dev &
FRONTEND_PID=$!

# 3. Run extraction test
echo "Test extraction by:"
echo "  1. Opening http://localhost:3000"
echo "  2. Uploading a SQL file"
echo "  3. Running extraction"
echo "  4. Checking data/extracts/sql_sources/ for output"

# 4. Cleanup (when done)
# kill $API_PID $FRONTEND_PID
```

---

## Troubleshooting

### Problem: Files still in `api/data/`

**Solution**:
1. Stop the API
2. Delete `api/data/` folder
3. Restart API
4. Verify paths in startup logs

```bash
rm -rf api/data
cd api && python3 main.py
```

### Problem: "Permission denied" creating directories

**Solution**:
```bash
# Fix permissions
chmod -R 755 data/
```

### Problem: Environment variables not loading

**Solution**:
```bash
# Verify .env syntax
cat api/.env
# Should have: KEY=value (no spaces around =)

# Restart API
cd api
python3 main.py
```

---

## Success Criteria

✅ All paths use project root: `<project_root>/data/...`  
✅ No files created in: `api/data/`  
✅ Extraction files saved to: `data/extracts/sql_sources/{session_id}_extraction.json`  
✅ Startup logs show correct absolute paths  
✅ Environment variables properly override defaults  
✅ Verification script passes  

---

## Related Documentation

- **Configuration Guide**: [`docs/PATH_CONFIGURATION.md`](docs/PATH_CONFIGURATION.md)
- **Environment Template**: [`api/env.template`](api/env.template)
- **Summary**: [`PATH_CONFIGURATION_SUMMARY.md`](PATH_CONFIGURATION_SUMMARY.md)

