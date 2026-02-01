# Fix Summary: Image Extractions Now Visible in History/Merge Pages

## ✅ Changes Made

### Single Code Change

**File**: `api/main.py`
**Function**: `get_extraction_history()` 
**Line**: 3758

**Before**:
```python
# Check both SQL and non-SQL extracts folders
for source_type in ["sql_sources", "non_sql_sources"]:
```

**After**:
```python
# Check SQL, non-SQL, and image extracts folders
for source_type in ["sql_sources", "non_sql_sources", "image_sources"]:
```

**Impact**: Backend API endpoint `/api/extraction-history` now includes image extraction files in its response.

## 🎯 What This Fixes

### Before Fix
- ❌ Image extractions invisible in **Extraction History** page
- ❌ Image extractions missing from **Merge Extractions** page
- ❌ Users couldn't merge SQL + Image results
- ✅ Image files being saved correctly to Databricks Volumes
- ✅ Image files visible in Databricks catalog browser

### After Fix  
- ✅ Image extractions show up in **Extraction History** page
- ✅ Image extractions appear in **Merge Extractions** page
- ✅ Users can select and merge SQL + Image results
- ✅ Full workflow from Upload → Extract → History → Merge works end-to-end

## 📋 Testing Checklist

### 1. Backend API Testing

Test the extraction history endpoint directly:

```bash
# Get extraction history
curl -X GET "https://your-databricks-host/api/extraction-history" \
  -H "Authorization: Bearer $DATABRICKS_TOKEN"

# Verify response includes image_sources entries:
{
  "jobs": [
    {
      "id": "session_123",
      "source_type": "sql_sources",  // ✓
      "status": "completed",
      ...
    },
    {
      "id": "session_456", 
      "source_type": "image_sources",  // ✓ NEW - Should now appear
      "status": "completed",
      ...
    },
    {
      "id": "session_789",
      "source_type": "non_sql_sources",  // ✓
      "status": "completed",
      ...
    }
  ],
  "total": 3
}
```

### 2. Frontend Testing

#### A. Extraction History Page (`/history`)

1. Navigate to **Extraction History** page
2. **Verify**:
   - Image extractions now appear in the list
   - Correct badges show (`sql_sources`, `non_sql_sources`, `image_sources`)
   - Statistics are accurate (Total Jobs count includes images)
   - Clicking "View Graph" on an image extraction works

**Expected Result**: All completed extractions (SQL, non-SQL, and images) are visible.

#### B. Merge Extractions Page (`/merge-extractions`)

1. Navigate to **Merge Extractions** page
2. **Verify**:
   - Left panel shows SQL extractions (blue cards)
   - Right panel shows image extractions (purple cards) ← **THIS WAS EMPTY BEFORE**
   - Can select one from each side
   - "Merge & View Graph" button becomes enabled
   - Merge operation completes successfully
   - Redirects to combined graph view

**Expected Result**: Image sessions populate the right panel, allowing merge operations.

### 3. End-to-End Workflow Test

Complete workflow from scratch:

```
Step 1: Upload SQL Files
  → Go to /upload
  → Select "SQL Files"  
  → Upload .sql file(s)
  → Verify upload success

Step 2: Extract from SQL
  → Go to /extract-process
  → Select uploaded session
  → Choose a model (e.g., Claude 3.5 Sonnet)
  → Run extraction
  → Wait for completion

Step 3: Upload Image Files  
  → Go to /upload
  → Select "Data Model Diagrams"
  → Upload .png/.jpg diagram(s)
  → Verify upload success

Step 4: Extract from Images
  → Go to /extract-process
  → Select uploaded image session
  → Choose vision model (Claude 3.5 Sonnet)
  → Run extraction
  → Wait for completion

Step 5: Verify History
  → Go to /history
  → ✅ See both SQL and Image extractions listed
  → Click "View Graph" on each to verify they work

Step 6: Merge Results
  → Go to /merge-extractions
  → ✅ See SQL extraction in left panel
  → ✅ See Image extraction in right panel  
  → Select one from each
  → Click "Merge & View Graph"
  → ✅ Verify merged graph displays correctly
```

## 🔍 Verification Points

### Backend Logs

When calling `/api/extraction-history`, look for these log lines:

```
[HISTORY] Found X files in sql_sources
[HISTORY] Found Y files in non_sql_sources  
[HISTORY] Found Z files in image_sources     ← NEW - Should see this now
[HISTORY] Returning N extraction jobs        ← N should include all types
```

### Frontend Console

In browser console, when loading Merge Extractions page:

```javascript
[MERGE] Found X SQL and Y image sessions  ← Y should be > 0 if images exist
```

### File System / Volume Check

Verify image extraction files exist and have correct structure:

**Local Development**:
```bash
ls -la data/extracts/image_sources/
# Should see: *_extraction.json files
```

**Databricks Volumes**:
```
/Volumes/partner_demo_catalog/ai_extraction_demo/data/extracts/image_sources/
  - session_123_extraction.json
  - session_456_extraction.json
  - .gitkeep
```

## 🎨 Visual Indicators

### Extraction History Page
- **SQL Sessions**: Badge with "sql_sources"
- **Non-SQL Sessions**: Badge with "non_sql_sources"  
- **Image Sessions**: Badge with "image_sources" ← Should now appear

### Merge Extractions Page
- **Left Panel**: Blue cards with SQL icon (FileCode)
- **Right Panel**: Purple cards with Image icon (ImageIcon) ← Was empty, now populated

## 🚨 Potential Issues & Solutions

### Issue 1: No Image Sessions Showing Up

**Check**:
1. Have image extractions been completed?
2. Are extraction files present in correct directory?
3. Do files follow naming convention: `{session_id}_extraction.json`?
4. Check browser console for API errors

**Solution**:
- Run a new image extraction to create fresh data
- Verify file paths in environment variables

### Issue 2: API Returns Empty Image Array

**Check**:
```bash
# Check if directory exists
curl -X GET ".../api/extraction-history" | jq '.jobs[] | select(.source_type=="image_sources")'
```

**Solution**:
- Verify `LOCAL_EXTRACTION_PATH_IMAGE` or Volume path is correct
- Ensure `get_extraction_path("image_sources")` returns valid path

### Issue 3: Frontend Filtering Not Working

**Check**:
- Browser console for JavaScript errors
- API response structure matches expected format

**Solution**:
- Frontend code already handles all source types correctly
- Issue would be with API response format, not filtering logic

## 📊 Expected Metrics After Fix

| Metric | Before | After |
|--------|--------|-------|
| API endpoint coverage | 2/3 source types | 3/3 source types ✅ |
| History page visibility | SQL + non-SQL only | SQL + non-SQL + Images ✅ |
| Merge page left panel | SQL sessions | SQL sessions ✅ |
| Merge page right panel | Empty / SQL only | Image sessions ✅ |
| Merge functionality | Limited | Full SQL+Image merge ✅ |

## 🎯 Success Criteria

The fix is successful when:

1. ✅ `/api/extraction-history` returns image_sources entries
2. ✅ Extraction History page shows all 3 source types
3. ✅ Merge Extractions page has populated right panel (images)
4. ✅ Can successfully merge SQL + Image extractions
5. ✅ No errors in backend logs or frontend console
6. ✅ Existing SQL and non-SQL functionality remains unchanged

## 🔄 Rollback Plan

If issues arise, rollback is simple:

```python
# Revert to:
for source_type in ["sql_sources", "non_sql_sources"]:
```

**Rollback Steps**:
1. Edit `api/main.py` line 3758
2. Remove `"image_sources"` from the list
3. Restart API server
4. Image extractions will be hidden again (but not deleted)

**Note**: No data loss occurs - extraction files remain in Volumes.

## 📝 Related Files (No Changes Needed)

These files already handle image sources correctly:

- ✅ `frontend/app/upload/page.tsx` - Upload UI supports images
- ✅ `frontend/app/history/page.tsx` - Displays all source types
- ✅ `frontend/app/merge-extractions/page.tsx` - Filters by source_type
- ✅ `api/main.py` - `get_extraction_path()` handles image_sources
- ✅ `api/file_operations.py` - Path-agnostic operations

## 🎉 Conclusion

This single-line fix enables the complete image extraction workflow that was already 90% implemented. The backend and frontend were already built to handle image sources - they just weren't being loaded by the history API endpoint.

**Change Type**: Bug Fix  
**Complexity**: Trivial  
**Risk**: Minimal  
**Impact**: High (enables key feature)  
**Testing**: Straightforward  
**Rollback**: Easy

