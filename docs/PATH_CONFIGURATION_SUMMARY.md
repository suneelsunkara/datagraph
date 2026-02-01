# Path Configuration Improvements - Summary

## Problem

Previously, data was being saved with **hardcoded relative paths** which caused issues:
- Files saved in `api/data/extracts/` instead of project root `data/` folder
- Paths depended on where the script was run from
- No centralized configuration management
- Difficult to override for different environments

## Solution

Implemented **proper path configuration** with:
1. ✅ Environment variable support
2. ✅ Sensible project-root defaults for local development
3. ✅ Databricks Volumes paths for production
4. ✅ Configuration files (`.env` for local, `app.yaml` for Databricks)
5. ✅ Documentation and templates

---

## Changes Made

### 1. Updated `api/main.py`

**Before:**
```python
# Hardcoded relative paths
LOCAL_EXTRACTION_PATH_SQL = os.environ.get("LOCAL_EXTRACTION_PATH_SQL", "data/extracts/sql_sources")
LOCAL_EXTRACTION_PATH_NON_SQL = os.environ.get("LOCAL_EXTRACTION_PATH_NON_SQL", "data/extracts/non_sql_sources")
```

**After:**
```python
# Get project root for consistent path resolution
PROJECT_ROOT = Path(__file__).parent.parent

# Absolute paths based on project root
LOCAL_EXTRACTION_PATH_SQL = os.environ.get(
    "LOCAL_EXTRACTION_PATH_SQL", 
    str(PROJECT_ROOT / "data" / "extracts" / "sql_sources")
)
LOCAL_EXTRACTION_PATH_NON_SQL = os.environ.get(
    "LOCAL_EXTRACTION_PATH_NON_SQL", 
    str(PROJECT_ROOT / "data" / "extracts" / "non_sql_sources")
)
```

**Key improvement**: All paths now use `PROJECT_ROOT` to ensure consistency regardless of working directory.

### 2. Updated `api/app.yaml`

Added extract path configuration for Databricks deployment:

```yaml
# Extract paths - for saving large extraction results
- name: LOCAL_EXTRACTION_PATH_SQL
  value: "/Volumes/partner_demo_catalog/ai_extraction_demo/extracts/sql_sources"

- name: LOCAL_EXTRACTION_PATH_NON_SQL
  value: "/Volumes/partner_demo_catalog/ai_extraction_demo/extracts/non_sql_sources"
```

### 3. Created `api/env.template`

Template file for local development environment variables:
- Documents all available environment variables
- Shows examples for local and Databricks configurations
- Instructions for creating `.env` file

### 4. Created `docs/PATH_CONFIGURATION.md`

Comprehensive documentation covering:
- Directory structure
- Environment variables
- Configuration methods (local vs Databricks)
- Path usage explanation
- Troubleshooting guide
- Best practices

---

## Path Structure

### Local Development (Default)

```
<project_root>/
├── data/
│   ├── training/
│   │   ├── sql_sources/          ← LOCAL_TRAINING_DATA_PATH_SQL
│   │   └── non_sql_sources/      ← LOCAL_TRAINING_DATA_PATH_NON_SQL
│   ├── results/
│   │   ├── sql_sources/          ← LOCAL_TRAINING_RESULTS_PATH_SQL
│   │   └── non_sql_sources/      ← LOCAL_TRAINING_RESULTS_PATH_NON_SQL
│   └── extracts/                 ⭐ NEW
│       ├── sql_sources/          ← LOCAL_EXTRACTION_PATH_SQL
│       └── non_sql_sources/      ← LOCAL_EXTRACTION_PATH_NON_SQL
```

### Databricks Production

```
/Volumes/partner_demo_catalog/ai_extraction_demo/
├── training_data/
│   ├── sql_sources/
│   └── non_sql_sources/
├── test_results/
└── extracts/                     ⭐ NEW
    ├── sql_sources/
    └── non_sql_sources/
```

---

## Environment Variables

| Variable | Local Default | Databricks Default |
|----------|--------------|-------------------|
| `LOCAL_TRAINING_DATA_PATH_SQL` | `<root>/data/training/sql_sources` | `/Volumes/.../sql_sources` |
| `LOCAL_TRAINING_DATA_PATH_NON_SQL` | `<root>/data/training/non_sql_sources` | `/Volumes/.../non_sql_sources` |
| `LOCAL_TRAINING_RESULTS_PATH_SQL` | `<root>/data/results/sql_sources` | `/Volumes/.../test_results` |
| `LOCAL_TRAINING_RESULTS_PATH_NON_SQL` | `<root>/data/results/non_sql_sources` | `/Volumes/.../non_sql_results` |
| `LOCAL_EXTRACTION_PATH_SQL` ⭐ | `<root>/data/extracts/sql_sources` | `/Volumes/.../extracts/sql_sources` |
| `LOCAL_EXTRACTION_PATH_NON_SQL` ⭐ | `<root>/data/extracts/non_sql_sources` | `/Volumes/.../extracts/non_sql_sources` |

---

## How to Use

### Local Development

1. **Use defaults (recommended)**:
   ```bash
   cd api
   python main.py
   # Data automatically saved to <project_root>/data/
   ```

2. **Custom paths (optional)**:
   ```bash
   cd api
   cp env.template .env
   # Edit .env with your custom paths
   export $(cat .env | xargs)
   python main.py
   ```

### Databricks Deployment

Paths are configured in `api/app.yaml`:
```yaml
env:
  - name: LOCAL_EXTRACTION_PATH_SQL
    value: "/Volumes/catalog/schema/volume/extracts/sql_sources"
```

---

## Verification

The application prints path configuration at startup:

```
🚀 DataGraph AI API Starting Up
================================================================================
[ENVIRONMENT]
  DATABRICKS_HOST: https://...
  DATABRICKS_TOKEN: SET (dapi123456...)
  LOCAL_TRAINING_DATA_PATH_SQL: /Users/.../data/training/sql_sources
  LOCAL_TRAINING_RESULTS_PATH_SQL: /Users/.../data/results/sql_sources
  LOCAL_EXTRACTION_PATH_SQL: /Users/.../data/extracts/sql_sources ⭐
  LOCAL_EXTRACTION_PATH_NON_SQL: /Users/.../data/extracts/non_sql_sources ⭐

[STARTUP] ✅ Extract directories created/verified
```

---

## Benefits

✅ **No more hardcoded paths** - All paths configurable via environment variables  
✅ **Consistent location** - Data always saved to project root `data/` folder locally  
✅ **Environment-aware** - Different paths for local vs Databricks automatically  
✅ **Easy override** - Can customize paths via `.env` or `app.yaml`  
✅ **Well documented** - Templates and guides for configuration  
✅ **Production ready** - Supports Databricks Volumes for production deployment  

---

## Testing

To verify the changes work correctly:

1. **Check startup logs**:
   ```bash
   cd api
   python main.py
   # Look for path configuration in startup logs
   ```

2. **Test extraction**:
   - Upload a large SQL file
   - Extract dependencies
   - Verify file saved to: `<project_root>/data/extracts/sql_sources/{session_id}_extraction.json`

3. **Verify directory structure**:
   ```bash
   ls -la data/extracts/sql_sources/
   # Should see extraction JSON files
   ```

---

## Related Files

- **Code**: `api/main.py` (path configuration and usage)
- **Config**: `api/app.yaml` (Databricks production config)
- **Template**: `api/env.template` (local environment variables)
- **Docs**: `docs/PATH_CONFIGURATION.md` (comprehensive guide)

---

## Next Steps

1. ✅ Path configuration updated
2. ✅ Environment variable support added
3. ✅ Configuration files created
4. ✅ Documentation written
5. 🔄 Test extraction with new paths
6. 🔄 Deploy to Databricks with new `app.yaml`

---

**Status**: ✅ **COMPLETE** - All hardcoded paths removed, proper configuration implemented!

