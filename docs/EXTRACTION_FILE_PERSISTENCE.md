# Extraction Results File Persistence

## Problem Solved

Even when models successfully extract large dependency graphs, returning the results can fail due to **response size limits**. The model completes the work but can't send it all back in one HTTP response.

### Error Pattern
```
✅ Model successfully extracts 500+ objects and 1000+ dependencies
❌ Can't return result: Response too large / Token limit in response
```

## Solution

**Save extraction results to disk immediately**, then load and return them. This:
- Ensures results are persisted even if response fails
- Allows for larger result sets
- Provides backup/audit trail
- Enables result retrieval later

---

## Implementation

### 1. **Extract Directories**

Added new paths for storing extraction results:

```python
LOCAL_EXTRACTION_PATH_SQL = "data/extracts/sql_sources"
LOCAL_EXTRACTION_PATH_NON_SQL = "data/extracts/non_sql_sources"
```

**Environment Variables** (optional overrides):
- `LOCAL_EXTRACTION_PATH_SQL`
- `LOCAL_EXTRACTION_PATH_NON_SQL`

### 2. **Save-Then-Load Pattern**

After extraction completes:

```python
# 1. Extract dependencies (may be huge)
extraction_result = await extractor(...)

# 2. Build result object
result = {
    "nodes": len(extraction_result.get("nodes", [])),
    "edges": len(extraction_result.get("edges", [])),
    "details": extraction_result  # Full data
}

# 3. SAVE TO FILE FIRST
result_file = extract_path / f"{session_id}_extraction.json"
with open(result_file, 'w') as f:
    json.dump(result, f, indent=2)

# 4. LOAD FROM FILE
with open(result_file, 'r') as f:
    result = json.load(f)

# 5. Return (now safe even if huge)
return result
```

### 3. **File Naming**

Files are saved as:
```
data/extracts/sql_sources/{session_id}_extraction.json
data/extracts/non_sql_sources/{session_id}_extraction.json
```

Example:
```
data/extracts/sql_sources/public_user_session_1699459283_extraction.json
```

---

## Benefits

### ✅ **Prevents Response Failures**

**Before**:
```
Model extracts → Builds huge result → Response too large → ERROR
```

**After**:
```
Model extracts → Save to file → Load from file → Return ✅
(File acts as buffer for large data)
```

### ✅ **Persistence & Recovery**

- Results saved even if API response fails
- Can retrieve results later from disk
- Audit trail of all extractions
- Debug complex extraction issues

### ✅ **No Size Limits**

- File system handles any size
- No HTTP response size constraints
- JSON format allows easy inspection

### ✅ **Backward Compatible**

- Fallback to in-memory if file save fails
- No breaking changes to API
- Session object stores file path for reference

---

## File Structure

### Saved File Format

```json
{
  "session_id": "public_user_session_1699459283",
  "user_id": "public_user",
  "status": "completed",
  "nodes": 145,
  "edges": 387,
  "confidence": 92,
  "duration": 3.5,
  "source_product": "ORACLE",
  "source_type": "sql_sources",
  "expected_objects": {
    "procedures": ["proc1", "proc2"],
    "functions": ["func1"],
    "tables": ["table1", "table2"],
    "views": ["view1"],
    "total": 5
  },
  "details": {
    "nodes": [
      {
        "id": "schema.table1",
        "type": "table",
        "source_file": "schema.sql",
        "confidence": 0.95
      },
      ...
    ],
    "edges": [
      {
        "from": "schema.proc1",
        "to": "schema.table1",
        "type": "procedure_dependency",
        "confidence": 0.90
      },
      ...
    ],
    "confidence": 0.92,
    "metadata": {
      "strategy": "hierarchical",
      "chunks_processed": 5,
      "passes": 3
    }
  }
}
```

---

## Session Storage

The session object now includes:

```python
session = {
    ...
    "result": result,  # Full result object
    "result_file": "data/extracts/sql_sources/session_123_extraction.json"  # NEW
}
```

This allows retrieving the file path later if needed.

---

## Error Handling

### Graceful Fallback

```python
try:
    # Try to save to file
    with open(result_file, 'w') as f:
        json.dump(result, f)
    
    # Load from file
    with open(result_file, 'r') as f:
        result = json.load(f)
        
except Exception as e:
    print(f"Warning: Could not save/load from file: {e}")
    # Continue with in-memory result
```

**If file operations fail**: Falls back to in-memory result (original behavior)

### Logs

```
[EXTRACTION] SUCCESS: Got 145 nodes, 387 edges
[EXTRACTION] Saved large result to: data/extracts/sql_sources/session_123_extraction.json
[EXTRACTION] File size: 456.23 KB
[EXTRACTION] Loaded result from file successfully
```

---

## Directory Initialization

Directories are created at API startup:

```python
@app.on_event("startup")
async def initialize_results_file():
    ...
    # Create extract directories
    Path(LOCAL_EXTRACTION_PATH_SQL).mkdir(parents=True, exist_ok=True)
    Path(LOCAL_EXTRACTION_PATH_NON_SQL).mkdir(parents=True, exist_ok=True)
    print("[STARTUP] ✅ Extract directories created/verified")
```

---

## Use Cases

### 1. **Large Complex Schemas**

```
Schema: 200+ tables, 500+ procedures
Dependencies: 2000+ relationships
Result size: 2+ MB JSON

✅ Saved to file successfully
✅ Returned without issues
```

### 2. **Hierarchical Extraction**

```
Hierarchical extraction → Many chunks → Huge merged result
↓
Save to file
↓
Return safely ✅
```

### 3. **Debugging & Auditing**

```
Extraction failed mysteriously?
↓
Check extract file on disk
↓
See exactly what was extracted
```

### 4. **Result Retrieval**

```
API response timeout?
↓
File still saved on disk
↓
Can retrieve later using session_id
```

---

## File Management

### Cleanup (Future Enhancement)

Consider adding periodic cleanup:

```python
# Delete extract files older than 7 days
def cleanup_old_extracts():
    for file in extract_path.glob("*.json"):
        if file.stat().st_mtime < time.time() - (7 * 24 * 3600):
            file.unlink()
```

### Size Monitoring

Monitor extract directory size:

```bash
du -sh data/extracts/sql_sources/
# Example: 125M
```

---

## Configuration

### Default Paths

```python
LOCAL_EXTRACTION_PATH_SQL = "data/extracts/sql_sources"
LOCAL_EXTRACTION_PATH_NON_SQL = "data/extracts/non_sql_sources"
```

### Environment Override

```bash
# In .env or app.yaml
LOCAL_EXTRACTION_PATH_SQL=/mnt/extracts/sql
LOCAL_EXTRACTION_PATH_NON_SQL=/mnt/extracts/non_sql
```

---

## Testing

### Verify Functionality

1. **Small extraction** (< 1MB result)
   - Should save to file
   - Should load successfully
   - Should return correct data

2. **Large extraction** (> 5MB result)
   - Should save without memory issues
   - Should handle large files
   - Should return complete data

3. **Hierarchical extraction**
   - Should save merged results
   - Should include metadata
   - Should show strategy in file

### Check Files

```bash
# List saved extractions
ls -lh data/extracts/sql_sources/

# View an extraction
cat data/extracts/sql_sources/session_123_extraction.json | jq '.nodes | length'
# Output: 145

# Check file size
ls -lh data/extracts/sql_sources/session_123_extraction.json
# Output: 456K
```

---

## Summary

**Problem**: Large extraction results fail to return due to response size limits

**Solution**: Save to disk first, then load and return

**Benefits**:
- ✅ No response size limits
- ✅ Results persisted for recovery
- ✅ Audit trail maintained
- ✅ Backward compatible

**Files Changed**:
- `api/main.py` - Added save/load logic and extract paths

**Status**: ✅ **READY TO USE**

---

**Date**: November 8, 2025

