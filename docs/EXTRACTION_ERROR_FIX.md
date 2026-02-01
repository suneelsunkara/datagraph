# Extraction Error Fix - "[object Object]" Issue

**Date:** November 4, 2024  
**Issue:** Extraction fails with error message showing "[object Object],[object Object]"  
**Status:** ✅ FIXED

## Problem Summary

Users were experiencing extraction failures on the "Extract Dependencies" screen after pressing the extract button. The error dialog showed:
- Error message: `[object Object],[object Object]`
- This indicated JavaScript was trying to display error objects as strings

## Root Causes Identified

### 1. **Backend Exception Handling Bug** (api/main.py)

**Problem:**
```python
except Exception as e:
    raise HTTPException(status_code=500, detail=str(e))
```

The outer exception handler was catching `HTTPException` (raised by inner exception handlers) and re-wrapping it, causing the error details to be lost or malformed.

**Fix:**
```python
except HTTPException:
    # Re-raise HTTPExceptions as-is
    raise
except Exception as e:
    # Catch any other unexpected errors
    import traceback
    error_msg = f"{type(e).__name__}: {str(e)}"
    traceback_str = traceback.format_exc()
    print(f"\n[EXTRACTION] UNEXPECTED ERROR: {error_msg}")
    print(f"[EXTRACTION] Traceback:\n{traceback_str}")
    raise HTTPException(status_code=500, detail=error_msg)
```

### 2. **Frontend Error Parsing** (frontend/app/extract/page.tsx)

**Problem:**
```typescript
const errorData = await response.json().catch(() => ({ detail: "Unknown error" }));
const errorMessage = errorData.detail || "Extraction failed";
```

The code assumed `errorData.detail` was always a string, but FastAPI can return arrays or objects for validation errors.

**Fix:**
```typescript
if (!response.ok) {
  const errorData = await response.json().catch(() => ({ detail: "Unknown error" }));
  // Handle error detail whether it's a string, array, or object
  let errorMessage = "Extraction failed";
  if (typeof errorData.detail === "string") {
    errorMessage = errorData.detail;
  } else if (Array.isArray(errorData.detail)) {
    errorMessage = errorData.detail.map(err => 
      typeof err === "string" ? err : JSON.stringify(err)
    ).join(", ");
  } else if (errorData.detail) {
    errorMessage = JSON.stringify(errorData.detail);
  }
  throw new Error(errorMessage);
}
```

### 3. **Critical: FormData Content-Type Bug** (frontend/lib/api-config.ts)

**Problem:**
```typescript
export async function apiFetch(endpoint: string, options: RequestInit = {}): Promise<Response> {
  return fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',  // ❌ WRONG for FormData!
      ...(options.headers || {}),
    },
  });
}
```

The `apiFetch` function was setting `Content-Type: application/json` for ALL requests, including FormData uploads. When sending FormData, the browser needs to set the Content-Type header automatically with the correct `multipart/form-data; boundary=...` value. By manually overriding it, the backend couldn't parse the FormData correctly.

**Fix:**
```typescript
export async function apiFetch(endpoint: string, options: RequestInit = {}): Promise<Response> {
  const url = endpoint.startsWith('http') ? endpoint : getApiUrl(endpoint);
  
  // Don't set Content-Type if body is FormData (browser will set it with proper boundary)
  const isFormData = options.body instanceof FormData;
  const headers = isFormData 
    ? { ...(options.headers || {}) }  // Let browser set Content-Type for FormData
    : { 'Content-Type': 'application/json', ...(options.headers || {}) };
  
  return fetch(url, {
    ...options,
    headers,
  });
}
```

This was the **most critical bug** - it was preventing the backend from receiving the form data correctly!

## Impact of Fixes

### Before Fix
- ❌ Extract button failed with cryptic "[object Object]" error
- ❌ FormData was not being sent correctly to backend
- ❌ Exception details were lost in double-wrapping
- ❌ Users had no useful error messages

### After Fix
- ✅ FormData uploads work correctly (browser sets proper Content-Type)
- ✅ Exceptions propagate correctly from backend to frontend
- ✅ Error messages display properly (strings, arrays, or objects)
- ✅ Better debugging with console logs
- ✅ Users see actionable error messages

## Files Modified

1. **api/main.py** (lines 1994-2004)
   - Fixed exception handling to not catch and re-wrap HTTPException
   - Added better logging for unexpected errors

2. **frontend/app/extract/page.tsx** (lines 136-150, 171-183)
   - Fixed error message parsing to handle all types (string, array, object)
   - Added console logging for debugging
   - Improved error alert message

3. **frontend/lib/api-config.ts** (lines 27-40)
   - **CRITICAL:** Fixed Content-Type header for FormData uploads
   - Browser now sets proper multipart/form-data boundary

## Testing Recommendations

1. **Test Successful Extraction:**
   - Upload SQL files
   - Select a model
   - Click "Extract Dependencies"
   - Should complete successfully and navigate to visualization

2. **Test Error Scenarios:**
   - No files uploaded → Clear error message
   - Invalid model configuration → Clear error message  
   - Network error → Clear error message
   - Backend down → Clear error message

3. **Check Browser Console:**
   - Should see detailed error logs
   - No "[object Object]" messages
   - Proper error details logged

4. **Check Backend Logs:**
   - Should see proper request logging
   - Exception tracebacks for errors
   - No double-wrapped exceptions

## Prevention

To prevent similar issues in the future:

1. **Always check request body type before setting Content-Type**
   - FormData: Let browser set it
   - JSON: Use `application/json`
   - Text: Use `text/plain`

2. **Handle all error response types from FastAPI:**
   - String errors: `{ detail: "Error message" }`
   - Validation errors: `{ detail: [{...}, {...}] }`
   - Custom errors: `{ detail: {...} }`

3. **Never catch and re-wrap HTTPException** unless you have a specific reason
   - HTTPException should propagate as-is to FastAPI
   - Only catch specific exception types you want to handle

4. **Always log full error objects to console** for debugging
   - Don't just log error.message
   - Log the entire error object with console.log()

## Related Documentation

- FastAPI Error Handling: https://fastapi.tiangolo.com/tutorial/handling-errors/
- FormData MDN Docs: https://developer.mozilla.org/en-US/docs/Web/API/FormData
- Fetch API Headers: https://developer.mozilla.org/en-US/docs/Web/API/Headers

## Verification

To verify the fix is working:

1. Start both servers:
   ```bash
   ./start.sh
   ```

2. Navigate to http://localhost:3000

3. Upload SQL files

4. Go to Extract Dependencies screen

5. Select a model and click "Extract Dependencies"

6. Check browser console - should see proper logging, no "[object Object]"

7. Check backend logs - should see:
   ```
   [REQUEST] POST /api/extract-dependencies
   [EXTRACTION] Session directory: ...
   [EXTRACTION] Loaded file: ...
   ```

If you see any errors, they should now be properly formatted and actionable!

