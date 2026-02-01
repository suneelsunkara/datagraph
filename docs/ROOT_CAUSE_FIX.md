# Root Cause & Fix: Image Extractions Not Showing

## 🔴 The Real Problem

The history page showed **0 jobs** even after the initial fix because of a **path resolution bug**.

### Initial Fix (Incomplete)
✅ Added `"image_sources"` to the history API loop  
❌ But `get_extraction_path("image_sources")` returned the **wrong path**

### Root Cause Discovered

The `get_extraction_path()` function had **inconsistent path handling**:

```python
# SQL and non-SQL: Used properly built paths
def get_extraction_path(source_type):
    if source_type == "non_sql_sources":
        return LOCAL_EXTRACTION_PATH_NON_SQL  # ✅ Built with fops.get_full_path()
    elif source_type == "image_sources":
        return os.environ.get(...)  # ❌ NOT using fops.get_full_path()
    return LOCAL_EXTRACTION_PATH_SQL  # ✅ Built with fops.get_full_path()
```

**Why this broke Databricks:**
- `LOCAL_EXTRACTION_PATH_SQL` and `LOCAL_EXTRACTION_PATH_NON_SQL` were built using `fops.get_full_path()`
- This helper function knows to use `/Volumes/{catalog}/{schema}/{volume}/...` paths in Databricks
- **But `image_sources` bypassed this helper!**
- So it used a local filesystem path instead of the Volume path
- Result: API looked in the wrong place, found nothing

---

## ✅ Complete Fix Applied

### Change 1: Add Image Subpath Variable
```python
# BEFORE (missing)
EXTRACTION_PATH_SQL_SUBPATH = os.environ.get("EXTRACTION_PATH_SQL", "extracts/sql_sources")
EXTRACTION_PATH_NON_SQL_SUBPATH = os.environ.get("EXTRACTION_PATH_NON_SQL", "extracts/non_sql_sources")

# AFTER (added)
EXTRACTION_PATH_SQL_SUBPATH = os.environ.get("EXTRACTION_PATH_SQL", "extracts/sql_sources")
EXTRACTION_PATH_NON_SQL_SUBPATH = os.environ.get("EXTRACTION_PATH_NON_SQL", "extracts/non_sql_sources")
EXTRACTION_PATH_IMAGE_SUBPATH = os.environ.get("EXTRACTION_PATH_IMAGE", "extracts/image_sources")  # ← NEW
```

### Change 2: Build Full Path Using Helper
```python
# BEFORE (missing)
LOCAL_EXTRACTION_PATH_SQL = fops.get_full_path(EXTRACTION_PATH_SQL_SUBPATH)
LOCAL_EXTRACTION_PATH_NON_SQL = fops.get_full_path(EXTRACTION_PATH_NON_SQL_SUBPATH)

# AFTER (added)
LOCAL_EXTRACTION_PATH_SQL = fops.get_full_path(EXTRACTION_PATH_SQL_SUBPATH)
LOCAL_EXTRACTION_PATH_NON_SQL = fops.get_full_path(EXTRACTION_PATH_NON_SQL_SUBPATH)
LOCAL_EXTRACTION_PATH_IMAGE = fops.get_full_path(EXTRACTION_PATH_IMAGE_SUBPATH)  # ← NEW
```

### Change 3: Use Properly Built Path
```python
# BEFORE (wrong)
def get_extraction_path(source_type: str = "sql_sources") -> str:
    if source_type == "non_sql_sources":
        return LOCAL_EXTRACTION_PATH_NON_SQL
    elif source_type == "image_sources":
        return os.environ.get("LOCAL_EXTRACTION_PATH_IMAGE", str(PROJECT_ROOT / "data" / ...))  # ❌
    return LOCAL_EXTRACTION_PATH_SQL

# AFTER (correct)
def get_extraction_path(source_type: str = "sql_sources") -> str:
    if source_type == "non_sql_sources":
        return LOCAL_EXTRACTION_PATH_NON_SQL
    elif source_type == "image_sources":
        return LOCAL_EXTRACTION_PATH_IMAGE  # ✅ Now uses properly resolved path
    return LOCAL_EXTRACTION_PATH_SQL
```

### Change 4: Add Logging
```python
# Added logging to help debug
print(f"[CONFIG] Image Extracts: {LOCAL_EXTRACTION_PATH_IMAGE}")
```

---

## 📊 What Changed

### Before Fix
```
API looking for files at:
- SQL: /Volumes/catalog/schema/volume/extracts/sql_sources ✅
- Non-SQL: /Volumes/catalog/schema/volume/extracts/non_sql_sources ✅  
- Image: /workspace/data/extracts/image_sources ❌ WRONG!

Result: Found 0 image extraction files
```

### After Fix
```
API looking for files at:
- SQL: /Volumes/catalog/schema/volume/extracts/sql_sources ✅
- Non-SQL: /Volumes/catalog/schema/volume/extracts/non_sql_sources ✅
- Image: /Volumes/catalog/schema/volume/extracts/image_sources ✅ CORRECT!

Result: Will find all image extraction files
```

---

## 🎯 Files Modified (Final)

| File | Lines Changed | Purpose |
|------|---------------|---------|
| `api/main.py` line 186 | +1 | Add `EXTRACTION_PATH_IMAGE_SUBPATH` |
| `api/main.py` line 197 | +1 | Add `LOCAL_EXTRACTION_PATH_IMAGE` |
| `api/main.py` line 209 | +1 | Add config logging |
| `api/main.py` lines 228-229 | ~2 | Fix `get_extraction_path()` |
| `api/main.py` line 3758 | ~1 | Add `"image_sources"` to loop (original fix) |
| `deploy.sh` line 315 | +1 | Add image dir creation |
| `deploy.sh` line 364 | ~1 | Update docs |
| `app.yaml` lines 66-67 | +2 | Add env variable |
| `api/env.template` line 71 | +1 | Add config template |

**Total**: 11 lines changed across 4 files

---

## 🚀 Deploy & Verify

### 1. Deploy the Fix
```bash
./deploy.sh
```

### 2. Check Startup Logs
After deployment, check the app logs for:
```
[CONFIG] SQL Extracts: /Volumes/{catalog}/{schema}/{volume}/extracts/sql_sources
[CONFIG] Non-SQL Extracts: /Volumes/{catalog}/{schema}/{volume}/extracts/non_sql_sources
[CONFIG] Image Extracts: /Volumes/{catalog}/{schema}/{volume}/extracts/image_sources  ← LOOK FOR THIS
```

If you see the Volume path for Image Extracts, the fix is working!

### 3. Test the History Page
1. Go to `/history`
2. Refresh the page
3. Should now see image extractions!

### 4. Check API Response
Hit the API directly to verify:
```bash
curl "https://your-host/api/extraction-history" | jq '.jobs[] | select(.source_type=="image_sources")'
```

Should return image extraction sessions.

---

## 📝 Why It Took Two Fixes

### Fix #1 (Initial - Incomplete)
- Added `"image_sources"` to the loop ✅
- **But path resolution was broken** ❌
- API looked in wrong directory
- Result: Still 0 jobs

### Fix #2 (This One - Complete)
- Fixed path resolution ✅
- API now looks in correct Volume path ✅
- Result: Image extractions appear! ✅

---

## 🎓 Lessons Learned

1. **Consistent patterns matter**: All three source types should use the same path resolution pattern
2. **Helper functions exist for a reason**: `fops.get_full_path()` handles local vs Databricks differences
3. **Environment differences**: Code that works locally may break in Databricks if paths aren't resolved correctly
4. **Logging is critical**: The new `[CONFIG]` log line will help debug future path issues

---

## ✅ Success Criteria

After deployment, verify:
- [ ] Startup logs show correct Volume path for image extracts
- [ ] `/history` page shows image extraction jobs
- [ ] `/merge-extractions` right panel shows image sessions
- [ ] Can merge SQL + Image successfully
- [ ] Stats show correct total job count

**All green = Fix successful!** 🎉

