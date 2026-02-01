# Quick Test - Extraction Error Fix

## Issue Fixed
❌ **Before:** Extraction failed with "[object Object],[object Object]"  
✅ **After:** Proper error messages and successful extraction

## 🚀 Quick Test Steps

### 1. Restart Services (if running)

```bash
# Stop any running services
./stop.sh  # or Ctrl+C in terminal

# Start fresh
./start.sh
```

### 2. Test Extraction Flow

1. **Open Browser:**
   - Go to http://localhost:3000
   - Open browser console (F12 → Console tab)

2. **Upload Files:**
   - Click "Upload SQL Files"
   - Select one or more .sql files
   - Click "Upload"
   - Should see success message

3. **Extract Dependencies:**
   - Select a model (e.g., "Llama 3.1 8B Instruct")
   - Click "Start Extraction →"
   
4. **Expected Result:**
   - Progress bar shows 20% → 50% → 100%
   - Status: "Extraction complete!"
   - Automatically navigates to visualization page
   - **OR** if error, shows clear error message (not "[object Object]")

### 3. Check Logs

**Browser Console (F12):**
- Should NOT see "[object Object]" anywhere
- Should see clear error messages if any
- Should see "Full error details:" if extraction fails

**Backend Terminal:**
```
[REQUEST] POST /api/extract-dependencies
[EXTRACTION] Session directory: ...
[EXTRACTION] Loaded file: schema.sql (1234 chars)
[EXTRACTION] API token: dapi788c4e...
[EXTRACTION] Calling ensemble_extraction...
```

## ✅ Success Indicators

- ✅ No "[object Object]" errors
- ✅ Upload completes successfully  
- ✅ Extraction progress shows
- ✅ Either succeeds with visualization OR shows clear error
- ✅ Browser console has detailed logs
- ✅ Backend logs show request processing

## ❌ If Still Failing

### Check 1: Backend Running?
```bash
curl http://localhost:8000/api/health
# Should return: {"status": "healthy"}
```

### Check 2: Token Set?
Backend logs at startup should show:
```
[ENVIRONMENT]
  DATABRICKS_TOKEN: SET (dapi788c4e...)
```

If NOT SET:
```bash
./set-token.sh
# Then restart: ./start.sh
```

### Check 3: Model Endpoints Configured?
Backend logs should show:
```
[MODEL ENDPOINTS]
  LLAMA_8B_ENDPOINT: SET
  LLAMA_70B_ENDPOINT: SET
```

### Check 4: Files Too Large?
If error says "FILES TOO LARGE":
- Files must be under context limits:
  - Code LLama: 12K chars
  - Llama 3.1/3.3: 96K chars
  - Claude Sonnet 4: 150K chars

## 🐛 Debug Mode

Enable detailed logging:

1. **Browser Console:**
   ```javascript
   localStorage.setItem('debug', 'true')
   ```

2. **Check Network Tab:**
   - F12 → Network tab
   - Filter: "extract-dependencies"
   - Click the request
   - Check: Headers, Payload, Response

3. **Backend Logs:**
   - Watch terminal for detailed logs
   - Every request is logged with full details

## 📝 What Was Fixed

1. **FormData Content-Type** - Most critical!
   - Browser now sets proper multipart/form-data boundary
   - Backend can parse form data correctly

2. **Error Message Display**
   - Handles string, array, and object errors
   - No more "[object Object]"

3. **Exception Handling**
   - Backend doesn't double-wrap exceptions
   - Error details preserved end-to-end

## Need Help?

Check these files for the fixes:
- `api/main.py` - Lines 1994-2004
- `frontend/app/extract/page.tsx` - Lines 136-183  
- `frontend/lib/api-config.ts` - Lines 27-40

Full documentation: `docs/EXTRACTION_ERROR_FIX.md`

