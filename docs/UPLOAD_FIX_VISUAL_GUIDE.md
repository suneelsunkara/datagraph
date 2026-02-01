# Upload Page Fix - Visual Guide

## 🔴 Before (Problem)

```
┌─────────────────────────────────────────────────────────────┐
│                    UPLOAD PAGE                              │
│                                                             │
│  User uploads files                                         │
│         ↓                                                   │
│  Backend receives files                                     │
│         ↓                                                   │
│  ❌ Saved to /tmp/nel_sessions/user_id/session_id/         │
│     - Not persistent                                        │
│     - Lost on container restart                             │
│     - Not in Databricks Volume                              │
└─────────────────────────────────────────────────────────────┘
```

## 🟢 After (Fixed)

```
┌─────────────────────────────────────────────────────────────┐
│                    UPLOAD PAGE                              │
│                                                             │
│  User uploads files                                         │
│         ↓                                                   │
│  Backend receives files                                     │
│         ↓                                                   │
│  ✅ Saved to Volume:                                        │
│     /Volumes/catalog/schema/volume/inputs/                  │
│       └── {source_type}/                                    │
│           └── {user_id}/                                    │
│               └── {session_id}/                             │
│                   ├── file1.sql                             │
│                   ├── file2.sql                             │
│                   └── file3.jpg                             │
│                                                             │
│  Features:                                                  │
│  ✓ Persistent storage                                       │
│  ✓ Survives restarts                                        │
│  ✓ Multi-tenant isolation                                   │
│  ✓ All 3 source types supported                             │
└─────────────────────────────────────────────────────────────┘
```

## 📊 Upload Flow Comparison

### Before

```
┌──────────┐     ┌──────────┐     ┌──────────────┐
│          │────→│          │────→│              │
│ Frontend │     │ Backend  │     │ /tmp/ folder │
│          │←────│          │←────│  (ephemeral) │
└──────────┘     └──────────┘     └──────────────┘
                                         ❌
                                   Files lost on
                                   restart
```

### After

```
┌──────────┐     ┌──────────┐     ┌──────────────┐
│          │────→│          │────→│              │
│ Frontend │     │ Backend  │     │    Volume    │
│          │←────│          │←────│ (persistent) │
└──────────┘     └──────────┘     └──────────────┘
                                         ✅
                                   Files persist
                                   across restarts
```

## 🗂️ Folder Structure

### Before
```
/tmp/nel_sessions/
└── {user_id}/
    └── {session_id}/
        ├── file1.sql
        └── file2.sql

❌ Problems:
- Temporary storage
- No Volume integration
- Not portable
```

### After
```
/Volumes/{catalog}/{schema}/{volume}/
└── inputs/
    ├── sql_sources/
    │   └── {user_id}/
    │       └── {session_id}/
    │           ├── table1.sql
    │           └── view1.sql
    ├── non_sql_sources/
    │   └── {user_id}/
    │       └── {session_id}/
    │           └── powerbi_model.json
    └── image_sources/
        └── {user_id}/
            └── {session_id}/
                ├── erd_diagram.png
                └── schema_screenshot.jpg

✅ Benefits:
- Persistent storage
- Volume-backed
- Multi-tenant
- All 3 source types
```

## 🎯 Supported Source Types

### 1️⃣ SQL Sources
```
📁 inputs/sql_sources/
   Use case: Oracle, PostgreSQL, MySQL, SQL Server
   Files: .sql, .ddl
   Example: CREATE TABLE orders...
```

### 2️⃣ Non-SQL Sources  
```
📁 inputs/non_sql_sources/
   Use case: Power BI metadata
   Files: .json
   Example: {"measures": [...], "visuals": [...]}
```

### 3️⃣ Image Sources
```
📁 inputs/image_sources/
   Use case: ERD diagrams, screenshots
   Files: .png, .jpg, .jpeg, .pdf
   Example: database_schema.png
```

## 🔄 End-to-End Flow

```
1. USER UPLOADS
   ┌─────────────┐
   │ Upload Page │ Select files → Choose type (SQL/Non-SQL/Image)
   └──────┬──────┘
          │
          ↓
2. BACKEND SAVES
   ┌──────────────┐
   │   API POST   │ /api/upload-sources
   │              │ ↓
   │ Determine    │ source_type → input_path
   │ Input Path   │ (sql_sources, non_sql_sources, image_sources)
   │              │ ↓
   │ Build Path   │ inputs/{type}/{user_id}/{session_id}/
   │              │ ↓
   │ Save to      │ fops.write_file_bytes(file_path, content)
   │ Volume       │
   └──────┬───────┘
          │
          ↓
3. FILES PERSISTED
   ┌──────────────────────────────────────┐
   │ /Volumes/catalog/schema/volume/      │
   │   inputs/{type}/{user}/{session}/    │
   │     ├── file1.ext                    │
   │     ├── file2.ext                    │
   │     └── file3.ext                    │
   └──────┬───────────────────────────────┘
          │
          ↓
4. EXTRACTION
   ┌──────────────┐
   │  Extract API │ /api/extract-dependencies
   │              │ or /api/extract-from-images
   │              │ ↓
   │ Read from    │ fops.list_directory(session_dir)
   │ Volume       │ fops.read_file_content(file_path)
   │              │ ↓
   │ Process      │ AI Model → Extract dependencies
   │              │ ↓
   │ Save Results │ /Volumes/.../extracts/{type}/
   └──────────────┘
```

## 🛠️ Configuration

### app.yaml (Environment Variables)
```yaml
env:
  # NEW: Input paths for uploaded files
  - name: INPUT_PATH_SQL
    value: "inputs/sql_sources"
  
  - name: INPUT_PATH_NON_SQL
    value: "inputs/non_sql_sources"
  
  - name: INPUT_PATH_IMAGE
    value: "inputs/image_sources"
```

### deploy.sh (Folder Creation)
```python
subdirs = [
    # ... existing directories ...
    
    # NEW: Input directories
    f"{base_path}/inputs/sql_sources",
    f"{base_path}/inputs/non_sql_sources",
    f"{base_path}/inputs/image_sources",
]
```

## 📝 Code Changes Summary

### 1. Upload Endpoint (`api/main.py`)
```python
# BEFORE
session_dir = Path(tempfile.gettempdir()) / "nel_sessions" / user_id / session_id

# AFTER
input_path_map = {
    "sql_sources": os.environ.get("INPUT_PATH_SQL", "inputs/sql_sources"),
    "non_sql_sources": os.environ.get("INPUT_PATH_NON_SQL", "inputs/non_sql_sources"),
    "image_sources": os.environ.get("INPUT_PATH_IMAGE", "inputs/image_sources"),
}
session_dir = fops.get_full_path(f"{input_path_map[source_type]}/{user_id}/{session_id}")
```

### 2. Extraction Endpoint (`api/main.py`)
```python
# BEFORE
session_dir = Path(session.get("session_dir", ""))
if not session_dir.exists():
    raise HTTPException(...)
for source_file in session_dir.glob(f"*{file_extension}"):
    content = read(str(source_file))

# AFTER
session_dir = session.get("session_dir", "")
if not fops.directory_exists(session_dir):
    raise HTTPException(...)
all_files = fops.list_directory(session_dir)
for file_path in all_files:
    content = fops.read_file_content(file_path)
```

## ✅ Testing Verification

### Local Testing
```bash
$ python3 scripts/test_upload_storage.py

Environment:
  IS_DATABRICKS_APP: False
  USE_LOCAL_FILES: False

Testing INPUT PATH CONFIGURATION
  sql_sources: ✓ Directory exists
  non_sql_sources: ✓ Directory exists
  image_sources: ✓ Directory exists

Testing LOCAL MODE
  ✓ Path built
  ✓ Directory created: True
  ✓ File written: True
  ✓ File exists: True
  ✓ File read: 42 chars
  ✓ Content matches: True

✅ VERIFICATION COMPLETE
```

### Production Testing
After deployment, test each source type:

```
1. SQL Upload Test
   Upload: table1.sql, view1.sql
   Check: /Volumes/.../inputs/sql_sources/{user}/{session}/
   Extract: Verify SQL extraction works

2. JSON Upload Test
   Upload: powerbi_model.json
   Check: /Volumes/.../inputs/non_sql_sources/{user}/{session}/
   Extract: Verify JSON extraction works

3. Image Upload Test
   Upload: diagram1.png, diagram2.jpg
   Check: /Volumes/.../inputs/image_sources/{user}/{session}/
   Extract: Verify Vision AI extraction works
```

## 🚀 Deployment

```bash
# 1. Review changes
git status
git diff

# 2. Deploy
./deploy.sh

# 3. Verify in Databricks
# - Check app deployed successfully
# - Check Volume folders created
# - Test upload functionality

# 4. Monitor logs
databricks apps logs datagraph
```

## 📚 Documentation Created

1. **UPLOAD_FIX_SUMMARY.md** - Executive summary
2. **UPLOAD_VOLUME_STORAGE_IMPLEMENTATION.md** - Technical details
3. **UPLOAD_FIX_VISUAL_GUIDE.md** - This visual guide
4. **scripts/test_upload_storage.py** - Verification script

---

**Status:** ✅ Implementation Complete
**Local Testing:** ✅ Passed
**Production Testing:** 🔲 Pending deployment
**Documentation:** ✅ Complete

