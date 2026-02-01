# Final Fix: Path Handling in Extraction History

## 🔴 The Real Problem (Found!)

The extraction history was showing **0 jobs** because of a **path handling bug** in how `list_directory()` results were being processed.

### What Was Happening

**`list_directory()` returns FULL PATHS:**
```python
# In Databricks:
[
  "/Volumes/catalog/schema/volume/extracts/sql_sources/session_123_extraction.json",
  "/Volumes/catalog/schema/volume/extracts/sql_sources/session_456_extraction.json",
  "/Volumes/catalog/schema/volume/extracts/sql_sources/.gitkeep"
]

# Locally:
[
  "/Users/you/project/data/extracts/sql_sources/session_123_extraction.json",
  "/Users/you/project/data/extracts/sql_sources/session_456_extraction.json"
]
```

**But the code assumed just filenames:**
```python
for extraction_file in extraction_files:  # extraction_file = full path!
    if extraction_file.endswith("_extraction.json"):
        full_path = f"{extract_path_str}/{extraction_file}"  
        # Result: /Volumes/.../extracts/sql_sources//Volumes/.../session_123_extraction.json
        # ❌ DOUBLE PATH - file not found!
        
        session_id = extraction_file.replace("_extraction.json", "")
        # Result: /Volumes/.../extracts/sql_sources/session_123
        # ❌ WRONG - includes directory path
```

### Why Files Weren't Loading

1. **File reading failed** - malformed paths caused file read errors
2. **Session IDs were wrong** - included directory paths
3. **Silent failures** - errors were caught but not obvious
4. **Result**: 0 jobs returned, even though files exist

---

## ✅ The Fix

### Key Changes

1. **Extract filename from full path using `os.path.basename()`**
2. **Use full path for file reading** (as returned by `list_directory()`)
3. **Use filename only for session ID extraction**
4. **Added detailed logging** to help debug

### Code Changes

```python
# BEFORE (broken)
for extraction_file in extraction_files:
    if extraction_file.endswith("_extraction.json"):
        full_path = f"{extract_path_str}/{extraction_file}"  # ❌ Double path
        extraction_data = fops.read_json_file(full_path)
        session_id = extraction_file.replace("_extraction.json", "")  # ❌ Wrong ID

# AFTER (fixed)
for extraction_file_path in extraction_files:  # Full path from list_directory
    extraction_file = os.path.basename(extraction_file_path)  # Get just filename
    
    if extraction_file.endswith("_extraction.json"):
        extraction_data = fops.read_json_file(extraction_file_path)  # ✅ Use full path
        session_id = extraction_file.replace("_extraction.json", "")  # ✅ Use filename
```

### Added Logging

```python
print(f"[HISTORY] Checking directory: {extract_path_str}")
print(f"[HISTORY] Found {len(extraction_files)} files in {source_type}")
print(f"[HISTORY] Loaded extraction: {session_id}")
print(f"[HISTORY] Directory does not exist: {extract_path_str}")
```

This will help you see exactly what's happening in the logs.

---

## 📊 Summary of All Fixes Applied

| Issue | Fix |
|-------|-----|
| **1. Missing image_sources in loop** | Added `"image_sources"` to source type loop |
| **2. Image path not resolved correctly** | Added `LOCAL_EXTRACTION_PATH_IMAGE` with `fops.get_full_path()` |
| **3. Path handling bug** | Use `os.path.basename()` to extract filename from full path |
| **4. Missing logging** | Added detailed logging at each step |

---

## 🚀 Deploy & Verify

### 1. Deploy
```bash
./deploy.sh
```

### 2. Check Logs

After deployment, hit the `/history` page and check the backend logs for:

```
[HISTORY] Checking directory: /Volumes/catalog/schema/volume/extracts/sql_sources
[HISTORY] Found 3 files in sql_sources
[HISTORY] Loaded extraction: session_123
[HISTORY] Loaded extraction: session_456
[HISTORY] Loaded extraction: session_789
[HISTORY] Checking directory: /Volumes/catalog/schema/volume/extracts/non_sql_sources
[HISTORY] Found 0 files in non_sql_sources
[HISTORY] Checking directory: /Volumes/catalog/schema/volume/extracts/image_sources
[HISTORY] Found 2 files in image_sources
[HISTORY] Loaded extraction: image_session_111
[HISTORY] Loaded extraction: image_session_222
[HISTORY] Returning 5 extraction jobs
```

### 3. Test the UI

1. Go to `/history`
2. Should now see all extractions (SQL, non-SQL, images)
3. Stats should show correct total
4. Can click "View Graph" on each

### 4. Test Merge

1. Go to `/merge-extractions`
2. Left panel should show SQL extractions
3. Right panel should show image extractions
4. Select one from each and merge

---

## 🔍 If Still Empty

If the history page is still empty after deployment:

### Check 1: Are files in the Volume?
```bash
# In Databricks notebook or terminal:
dbutils.fs.ls("/Volumes/catalog/schema/volume/extracts/sql_sources/")
```

Should show `*_extraction.json` files.

### Check 2: Check the logs
Look for these patterns in logs:

**Good:**
```
[HISTORY] Found 3 files in sql_sources
[HISTORY] Loaded extraction: session_123
[HISTORY] Returning 5 extraction jobs
```

**Bad - Files not found:**
```
[HISTORY] Found 0 files in sql_sources
[HISTORY] Directory does not exist: /Volumes/.../extracts/sql_sources
```

**Bad - File read errors:**
```
[HISTORY] Found 3 files in sql_sources
[HISTORY] Error reading extraction session_123_extraction.json: ...
[HISTORY] Returning 0 extraction jobs
```

### Check 3: Verify config
Check startup logs for correct paths:
```
[CONFIG] SQL Extracts: /Volumes/catalog/schema/volume/extracts/sql_sources
[CONFIG] Non-SQL Extracts: /Volumes/catalog/schema/volume/extracts/non_sql_sources
[CONFIG] Image Extracts: /Volumes/catalog/schema/volume/extracts/image_sources
```

All should show Volume paths, not local filesystem paths.

---

## 📝 What We Learned

1. **`list_directory()` returns full paths** - both in Databricks and locally
2. **Path handling must be consistent** - extract basename when needed
3. **Logging is critical** - helped us find this issue
4. **Test assumptions** - don't assume format without checking

---

## ✅ Files Changed (Final)

| File | Lines | Purpose |
|------|-------|---------|
| `api/main.py` | Line 186 | Add `EXTRACTION_PATH_IMAGE_SUBPATH` |
| `api/main.py` | Line 197 | Add `LOCAL_EXTRACTION_PATH_IMAGE` |
| `api/main.py` | Line 209 | Add image config logging |
| `api/main.py` | Lines 224-229 | Fix `get_extraction_path()` for images |
| `api/main.py` | Lines 3757-3797 | Fix path handling + add logging |
| `deploy.sh` | Line 315 | Add image dir creation |
| `deploy.sh` | Line 364 | Update docs |
| `app.yaml` | Lines 66-67 | Add env variable |
| `api/env.template` | Line 71 | Add config template |

**Total**: ~15 lines changed across 4 files

---

## 🎯 This Should Work Now!

The extraction files exist in your Volume - the API just had two bugs:
1. ✅ **Fixed**: Wasn't using correct path for images
2. ✅ **Fixed**: Wasn't handling full paths from `list_directory()` correctly

Both are now fixed. After deployment, you should see all your extractions! 🎉

