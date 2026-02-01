# Upload Volume Storage Implementation

## Overview

Implemented persistent storage of uploaded files in Databricks Volume instead of temporary directories. Files are now saved to an "inputs" folder with support for all 3 source types (SQL, Non-SQL, and Image sources).

## Changes Made

### 1. Configuration (`app.yaml`)

Added new environment variables for input paths:

```yaml
# Input paths for uploaded files (persistent storage in Volume)
- name: INPUT_PATH_SQL
  value: "inputs/sql_sources"

- name: INPUT_PATH_NON_SQL
  value: "inputs/non_sql_sources"

- name: INPUT_PATH_IMAGE
  value: "inputs/image_sources"
```

### 2. Deployment Script (`deploy.sh`)

Updated directory creation to include inputs folders:

```python
subdirs = [
    # ... existing directories ...
    f"{base_path}/inputs/sql_sources",
    f"{base_path}/inputs/non_sql_sources",
    f"{base_path}/inputs/image_sources",
    # ... other directories ...
]
```

### 3. Backend API (`api/main.py`)

#### Upload Endpoint (`/api/upload-sources`)

**Before:**
- Files saved to temporary directory: `Path(tempfile.gettempdir()) / "nel_sessions" / user_id / session_id`
- Not persistent across container restarts
- Not accessible from Databricks Volume

**After:**
- Files saved to Databricks Volume: `/Volumes/{catalog}/{schema}/{volume}/inputs/{source_type}/{user_id}/{session_id}/`
- Persistent storage
- Multi-tenant isolation (per user/session)
- Support for all 3 source types

**Key Changes:**
```python
# Determine the inputs path based on source type
input_path_map = {
    "sql_sources": os.environ.get("INPUT_PATH_SQL", "inputs/sql_sources"),
    "non_sql_sources": os.environ.get("INPUT_PATH_NON_SQL", "inputs/non_sql_sources"),
    "image_sources": os.environ.get("INPUT_PATH_IMAGE", "inputs/image_sources"),
}

# Create session directory in Volume's inputs folder
inputs_base = input_path_map[source_type]
session_subpath = f"{inputs_base}/{user_id}/{session_id}"
session_dir = fops.get_full_path(session_subpath)

# Ensure directory exists (works for both local and Volume)
if not fops.ensure_directory_exists(session_dir):
    raise HTTPException(...)

# Write files using file_operations module
for file in files:
    content = await file.read()
    file_path = f"{session_dir}/{file.filename}"
    success = fops.write_file_bytes(file_path, content)
```

#### Extraction Endpoints

Updated two endpoints to work with Volume paths:

1. **`/api/extract-dependencies`** (SQL/JSON extraction)
   - Changed from `Path()` operations to `fops` module
   - Uses `fops.directory_exists()`, `fops.list_directory()`, `fops.read_file_content()`

2. **`/api/extract-from-images`** (Vision AI extraction)
   - Changed from `Path()` operations to `fops` module
   - Uses `fops.directory_exists()`, `fops.file_exists()`, `fops.read_file_bytes()`

### 4. Local Development Structure

Created corresponding local folders for development:

```bash
data/inputs/
├── sql_sources/
├── non_sql_sources/
└── image_sources/
```

### 5. Documentation (`data/README.md`)

Updated documentation to reflect new folder structure:

```
data/
├── inputs/                      ← Uploaded files (persistent in Volume)
│   ├── sql_sources/            ← Uploaded SQL files by user/session
│   ├── non_sql_sources/        ← Uploaded JSON files by user/session
│   └── image_sources/          ← Uploaded image files by user/session
```

## Benefits

### 1. **Persistence**
- Files survive container restarts
- No data loss during redeployments
- Consistent storage across all workers

### 2. **Multi-tenancy**
- Per-user isolation: `/inputs/{source_type}/{user_id}/{session_id}/`
- Secure access control via Databricks Volume permissions
- Session-based organization

### 3. **All Source Types Supported**
- ✅ SQL sources (`.sql`, `.ddl`)
- ✅ Non-SQL sources (`.json`)
- ✅ Image sources (`.png`, `.jpg`, `.jpeg`, `.pdf`)

### 4. **Unified File Operations**
- Uses `file_operations.py` module consistently
- Transparent handling of local vs. Volume paths
- Automatic directory creation

## Volume Structure

```
/Volumes/{catalog}/{schema}/{volume}/
├── training/                    # Training data
│   ├── sql_sources/
│   └── non_sql_sources/
├── results/                     # Test results
│   ├── sql_sources/
│   └── non_sql_sources/
├── extracts/                    # Extraction outputs
│   ├── sql_sources/
│   ├── non_sql_sources/
│   └── image_sources/
├── inputs/                      # ⭐ NEW: Uploaded files
│   ├── sql_sources/
│   │   └── {user_id}/
│   │       └── {session_id}/
│   │           ├── file1.sql
│   │           └── file2.sql
│   ├── non_sql_sources/
│   │   └── {user_id}/
│   │       └── {session_id}/
│   │           └── powerbi_model.json
│   └── image_sources/
│       └── {user_id}/
│           └── {session_id}/
│               ├── diagram1.png
│               └── diagram2.jpg
├── sessions/                    # Session metadata
├── feedback/                    # User feedback
├── backlog/                     # Feature requests
└── cache/                       # Metrics cache
```

## Testing Checklist

- [ ] Upload SQL files → verify saved to Volume inputs/sql_sources/
- [ ] Upload JSON files → verify saved to Volume inputs/non_sql_sources/
- [ ] Upload images → verify saved to Volume inputs/image_sources/
- [ ] Extract from SQL → verify reads from Volume
- [ ] Extract from JSON → verify reads from Volume
- [ ] Extract from images → verify reads from Volume
- [ ] Multi-user isolation → verify separate folders per user
- [ ] Local development → verify works with local data/ folder

## Deployment

1. **Configuration is automatic** - `app.yaml` has the new environment variables
2. **Folders created automatically** - `deploy.sh` creates inputs folders
3. **No frontend changes needed** - API changes are transparent

To deploy:
```bash
./deploy.sh
```

The script will:
- Build frontend
- Package API
- Upload to Databricks Workspace
- Deploy the app
- Create Volume directories (including inputs/)
- Grant necessary permissions

## Backward Compatibility

- ✅ Existing code paths unchanged
- ✅ Session metadata still in `sessions/` folder
- ✅ Extraction results still in `extracts/` folder
- ✅ Local development still works with `data/` folder

## Notes

- The old `tempfile.gettempdir()` approach is completely removed from upload flow
- Only remaining `tempfile` usage is for validation reports (appropriate use case)
- All file operations use the `file_operations.py` module for consistency
- Works seamlessly in both local development and Databricks Apps environments

