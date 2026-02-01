# Impact Analysis: Image Extractions Not Showing in History/Merge Pages

## 🔍 Problem Statement

Image extractions are being saved to Databricks Volumes successfully (visible in catalog browser), but they are **not showing up** in:
1. **Extraction History** page (`/history`)
2. **Merge Extractions** page (`/merge-extractions`)

## 🎯 Root Cause

The backend API endpoint `/api/extraction-history` in `api/main.py` (lines 3748-3794) only iterates through two source types:

```python
for source_type in ["sql_sources", "non_sql_sources"]:
```

It's **missing** `"image_sources"` from this loop, so image extraction files are never loaded or returned to the frontend.

## 📊 Impact Analysis

### 1. **Directly Impacted - Backend**

#### File: `api/main.py`
- **Function**: `get_extraction_history()` (lines 3748-3794)
- **Issue**: Missing `"image_sources"` in the source type iteration
- **Fix Required**: Add `"image_sources"` to the list
- **Impact**: HIGH - This is the root cause

### 2. **Directly Impacted - Frontend Pages**

#### File: `frontend/app/history/page.tsx`
- **Impact**: Cannot display image extraction sessions
- **Current Behavior**: Shows 0 image extractions even when they exist
- **Fix Required**: NONE - Frontend code already handles all source types correctly
- **Reason**: Frontend filters by `source_type` property from API response

#### File: `frontend/app/merge-extractions/page.tsx`
- **Impact**: Cannot show image sessions for merging
- **Current Behavior**: Image panel is empty (line 62-64 filters for `source_type === "image_sources"`)
- **Fix Required**: NONE - Frontend code already handles image sources correctly
- **Reason**: Frontend properly filters sessions by source type

### 3. **Not Impacted - Supporting Functions**

#### File: `api/main.py`
- **Function**: `get_extraction_path()` (lines 221-231)
- **Status**: ✅ Already handles `"image_sources"` correctly
- **Code**:
```python
elif source_type == "image_sources":
    return os.environ.get(
        "LOCAL_EXTRACTION_PATH_IMAGE",
        str(PROJECT_ROOT / "data" / "extracts" / "image_sources")
    )
```

#### File: `api/file_operations.py`
- **Status**: ✅ All file operations work for any path (Volume or local)
- **Reason**: Path-agnostic implementation

### 4. **Not Impacted - Other Features**

#### Upload Functionality
- **Status**: ✅ Working correctly
- **Evidence**: Files visible in Databricks catalog browser
- **File**: `frontend/app/upload/page.tsx` already has image_sources option (line 22)

#### Extraction Functionality  
- **Status**: ✅ Working correctly
- **Evidence**: Extraction JSON files are being created with proper data

#### Graph Review Page
- **Status**: ✅ Will work once history returns the data
- **File**: `frontend/app/review-graph/page.tsx` is source-type agnostic

## 🔧 Required Changes

### Single Change Needed

**File**: `/Users/suneel.sunkara/Documents/Projects/data-model-nel-archiecture/api/main.py`

**Location**: Line 3758

**Current Code**:
```python
for source_type in ["sql_sources", "non_sql_sources"]:
```

**New Code**:
```python
for source_type in ["sql_sources", "non_sql_sources", "image_sources"]:
```

**Risk Level**: ⭐ LOW
- Single line change
- Adds functionality without breaking existing code
- No schema or API contract changes
- Frontend already expects and handles this data

## ✅ Testing Plan

### 1. Backend Testing
- [ ] Verify API returns image_sources in extraction history
- [ ] Confirm correct file paths are used
- [ ] Check that extraction JSON files are parsed correctly

### 2. Frontend Testing  
- [ ] Extraction History page shows image extractions
- [ ] Merge Extractions page shows image sessions in right panel
- [ ] Can select and merge SQL + Image extractions
- [ ] Graph displays merged results correctly

### 3. Integration Testing
- [ ] Upload image files → Extract → Check history
- [ ] Upload SQL files → Extract → Upload images → Extract → Merge
- [ ] Verify all source_type badges display correctly

## 📝 Other Findings

### Working Components (No Changes Needed)
1. ✅ **Upload Page** - Already supports image_sources
2. ✅ **Extract Page** - Processes images correctly  
3. ✅ **File Operations** - Handles all paths uniformly
4. ✅ **Path Resolution** - get_extraction_path() supports image_sources
5. ✅ **Frontend Filtering** - Both pages correctly filter by source_type

### Potential Future Enhancements (Not Required)
1. Add image_sources to job submission types (currently SQL/non-SQL only for Databricks Jobs)
2. Add image data validation jobs
3. Add image-specific metrics in history display

## 🎯 Conclusion

**Impact**: Isolated to a single backend endpoint
**Complexity**: Very Low - One line change
**Risk**: Minimal - Adding new functionality, not changing existing
**Dependencies**: None - Frontend already ready to consume this data
**Rollback**: Easy - Simply revert the one line if issues arise

This is a **safe, low-risk change** that will immediately enable the missing functionality.

