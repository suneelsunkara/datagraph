# Power BI (.pbix) Integration - Conflict Verification

## ✅ Verified: No Conflicts with SQL/Non-SQL Flows

### 1. Upload Flow
**SQL Sources:**
- Path: `inputs/sql_sources/<user>/<session>/`
- Extensions: `.sql, .ddl`
- Frontend: `sourceType === "sql_sources"` → accepts `.sql,.ddl`

**Non-SQL Sources (JSON):**
- Path: `inputs/non_sql_sources/<user>/<session>/`
- Extensions: `.json`
- Frontend: `sourceType === "non_sql_sources"` → accepts `.json,.pbix`

**Non-SQL Sources (PBIX):** ✅ **No conflict**
- Path: `inputs/non_sql_sources/<user>/<session>/` (same as JSON)
- Extensions: `.pbix`
- Frontend: Updated to accept `.json,.pbix`

### 2. Backend API Flow

#### Upload Endpoint: `/api/upload-sources`
```python
# Both JSON and PBIX use same source_type
source_type = "non_sql_sources"

# Files saved to same directory structure
session_dir = f"{inputs_base}/{user_id}/{session_id}"
```
✅ **No conflict** - PBIX files follow same upload pattern as JSON

#### Extraction Endpoint: `/api/extract-dependencies`
```python
async def _do_extraction_work(session_id, models, ...):
    # Load session
    source_type = session.get("source_type")
    
    # Determine extractor
    if source_type == "non_sql_sources":
        file_extension = ".json"
        # Will check for both .json AND .pbix files
    else:
        file_extension = ".sql"
        # SQL extraction
    
    # Check for .pbix files FIRST
    pbix_file_path = None
    for file_path in all_files:
        if file_name.endswith('.pbix'):
            pbix_file_path = file_path
            break
    
    # Load .json files (if present)
    for file_path in all_files:
        if file_name.endswith(file_extension):
            source_files[file_name] = content
    
    # Error ONLY if BOTH are empty
    if not source_files and not pbix_file_path:
        raise HTTPException("No files found")
    
    # PBIX takes priority if present
    if pbix_file_path:
        # 1. Unzip .pbix → ReportLayout.json
        # 2. Call pbix_extractor_hierarchical
        # 3. Return early (exit)
        return  # ← SQL/JSON logic never runs
    
    # Otherwise, continue with SQL/JSON extraction
    if source_type == "sql_sources":
        # SQL hierarchical extraction
    else:
        # JSON ensemble extraction
```

✅ **No conflict** - PBIX extraction exits early, never touches SQL/JSON logic

### 3. Frontend Flow

#### Extract Page: `/app/extract/page.tsx`
```typescript
const sourceType = searchParams.get("type") || "sql";

// Filter models based on source type
const isImageSource = sourceType === "image_sources";

// Determine API endpoint
const apiEndpoint = isImageSource 
  ? "api/extract-from-images"  // Vision models
  : "api/extract-dependencies"; // Text models (SQL, JSON, PBIX)
```

✅ **No conflict** - PBIX uses same endpoint as SQL/JSON (`api/extract-dependencies`)

#### Results Display: `/app/review-graph/page.tsx`
```typescript
// Load session data
const session = await fetch(getApiUrl(`api/extraction-session/${sessionId}`));

// Extract results (generic - works for all source types)
const result = session.result || {};
const details = result.details || {};
const nodes = details.nodes || [];
const edges = details.edges || [];
```

✅ **No conflict** - Results display is source-type agnostic

#### Backend Status Indicator: `/components/backend-status-indicator.tsx`
```typescript
// Health check (no source-type specific logic)
const response = await fetch(getApiUrl("api/health"));

// Extraction progress (works for all source types)
if (data.extraction_progress) {
  setExtractionProgress(data.extraction_progress);
}
```

✅ **No conflict** - API connected box works the same for all source types

### 4. Data Format Compatibility

**SQL Result Format:**
```json
{
  "result": {
    "details": {
      "nodes": [...],
      "edges": [...]
    },
    "confidence": 0.92,
    "metadata": {...}
  }
}
```

**JSON Result Format:** (Same structure)
```json
{
  "result": {
    "details": {
      "nodes": [...],
      "edges": [...]
    },
    "confidence": 0.88,
    "metadata": {...}
  }
}
```

**PBIX Result Format:** (Same structure)
```json
{
  "result": {
    "details": {
      "nodes": [...],  // Pages, visuals, measures, tables
      "edges": [...]   // Visual→Measure, Measure→Column, etc.
    },
    "confidence": 0.85,
    "metadata": {
      "extraction_method": "hierarchical_powerbi",
      "total_sections": 5,
      "chunks": 3
    }
  }
}
```

✅ **No conflict** - All three use identical result structure

### 5. Volume Folder Structure

```
/Volumes/<catalog>/<schema>/<volume>/
├── inputs/
│   ├── sql_sources/
│   │   └── <user>@databricks.com/
│   │       └── <user>_session_<timestamp>/
│   │           ├── table1.sql
│   │           ├── procedure1.sql
│   │           └── view1.sql
│   │
│   └── non_sql_sources/
│       └── <user>@databricks.com/
│           └── <user>_session_<timestamp>/
│               ├── metadata.json          ← JSON files
│               ├── report.pbix            ← PBIX files
│               └── ReportLayout.json      ← Extracted from .pbix
│
└── sessions/
    └── <user>_session_<timestamp>.json
```

✅ **No conflict** - PBIX files respect existing folder structure

### 6. File Operations Compatibility

All file operations use `file_operations.py` module:
```python
# api/pbix_extractor.py
pbix_bytes = fops.read_file_bytes(pbix_path)
success = fops.write_file_bytes(output_path, layout_content)

# api/pbix_extractor_hierarchical.py
# Uses model_adapter for API calls (same as SQL hierarchical)
from .model_adapter import detect_provider, format_request, parse_response
```

✅ **No conflict** - Uses same file operations and model adapter as SQL

### 7. Model Selection

**SQL Sources:**
- Can use: Claude, GPT-4, Llama, Databricks Foundation Models
- Vision models: ❌ Not available
- Hierarchical extraction: ✅ Automatic for large files

**Non-SQL (JSON):**
- Can use: Claude, GPT-4, Llama, Databricks Foundation Models
- Vision models: ❌ Not available
- Hierarchical extraction: ❌ Not implemented

**Non-SQL (PBIX):**
- Can use: Claude, GPT-4, Llama, Databricks Foundation Models
- Vision models: ❌ Not available
- Hierarchical extraction: ✅ Always used (required for large PBIX files)

✅ **No conflict** - Same models available, PBIX always uses hierarchical

## Summary

✅ **All Integration Points Verified:**
1. Upload flow: PBIX shares path with JSON, no conflicts
2. Extraction flow: PBIX exits early, never touches SQL/JSON logic
3. Frontend routing: PBIX uses same endpoints as SQL/JSON
4. Results display: Source-type agnostic, works for all
5. API status: No source-type specific logic
6. Data format: Identical structure across all types
7. Volume structure: Respects existing organization
8. File operations: Uses same modules as SQL

## Testing Checklist

- [ ] Test SQL extraction (should work unchanged)
- [ ] Test JSON extraction (should work unchanged)  
- [ ] Test PBIX extraction (new capability)
- [ ] Test mixed upload (PBIX + JSON in same session)
- [ ] Verify API connected box works during PBIX extraction
- [ ] Verify results display shows PBIX nodes/edges correctly
- [ ] Check Databricks App logs for any errors

## Deployment

```bash
# Deploy to Databricks
./deploy.sh

# Monitor logs
databricks apps logs <app-name> --follow
```

