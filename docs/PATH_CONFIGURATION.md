# Path Configuration Guide

## Overview

The application uses configurable paths for data storage, which can be set via:
1. **Environment variables** (`.env` file for local, `app.yaml` for Databricks)
2. **Default values** (project root `data/` folder for local development)

## Directory Structure

```
<project_root>/
├── data/
│   ├── training/          # Training data
│   │   ├── sql_sources/
│   │   └── non_sql_sources/
│   ├── results/           # Test results
│   │   ├── sql_sources/
│   │   └── non_sql_sources/
│   └── extracts/          # Large extraction results
│       ├── sql_sources/
│       └── non_sql_sources/
```

## Environment Variables

### Local Development Defaults

When running locally **without** environment variables, all paths default to `<project_root>/data/`:

| Variable | Default Path |
|----------|-------------|
| `LOCAL_TRAINING_DATA_PATH_SQL` | `<project_root>/data/training/sql_sources` |
| `LOCAL_TRAINING_DATA_PATH_NON_SQL` | `<project_root>/data/training/non_sql_sources` |
| `LOCAL_TRAINING_RESULTS_PATH_SQL` | `<project_root>/data/results/sql_sources` |
| `LOCAL_TRAINING_RESULTS_PATH_NON_SQL` | `<project_root>/data/results/non_sql_sources` |
| `LOCAL_EXTRACTION_PATH_SQL` | `<project_root>/data/extracts/sql_sources` |
| `LOCAL_EXTRACTION_PATH_NON_SQL` | `<project_root>/data/extracts/non_sql_sources` |

### Configuration Methods

#### 1. Local Development (.env file)

Create `api/.env` from the template:

```bash
cd api
cp env.template .env
# Edit .env with your values
```

Example `.env`:
```bash
DATABRICKS_HOST=https://your-workspace.cloud.databricks.com
DATABRICKS_TOKEN=your-token

# Optional: Override default paths
LOCAL_EXTRACTION_PATH_SQL=/custom/path/extracts/sql
```

#### 2. Databricks Production (app.yaml)

Paths are configured in `api/app.yaml` using Databricks Volumes:

```yaml
env:
  - name: LOCAL_TRAINING_DATA_PATH_SQL
    value: "/Volumes/catalog/schema/volume/sql_sources"
  
  - name: LOCAL_EXTRACTION_PATH_SQL
    value: "/Volumes/catalog/schema/volume/extracts/sql_sources"
  
  # ... other paths
```

## Path Usage

### Training Data Paths
Used for storing uploaded source files:
- `LOCAL_TRAINING_DATA_PATH_SQL` - SQL files (DDL, stored procedures, etc.)
- `LOCAL_TRAINING_DATA_PATH_NON_SQL` - Non-SQL files (JSON, Python, etc.)

### Results Paths
Used for test results and history:
- `LOCAL_TRAINING_RESULTS_PATH_SQL` - SQL test results
- `LOCAL_TRAINING_RESULTS_PATH_NON_SQL` - Non-SQL test results

### Extract Paths ⭐ NEW
Used for saving large extraction results to avoid HTTP response size limits:
- `LOCAL_EXTRACTION_PATH_SQL` - SQL extraction JSON files
- `LOCAL_EXTRACTION_PATH_NON_SQL` - Non-SQL extraction JSON files

Files are named: `{session_id}_extraction.json`

## Why Extract Paths?

When the AI model extracts a large dependency graph (many nodes/edges), the JSON response can exceed HTTP size limits. To solve this:

1. **Save to disk first**: Result is saved to `LOCAL_EXTRACT_PATH`
2. **Load from disk**: Result is loaded back from file
3. **Return**: The loaded result is returned to the client

This ensures:
- ✅ No HTTP response size errors
- ✅ Results are persisted for later analysis
- ✅ Debugging capability (inspect saved files)

## Verification

The application prints path configuration at startup:

```
[CONFIG] SQL Sources: /path/to/data/training/sql_sources
[CONFIG] Non-SQL Sources: /path/to/data/training/non_sql_sources
[CONFIG] SQL Results: /path/to/data/results/sql_sources
[CONFIG] Non-SQL Results: /path/to/data/results/non_sql_sources
[CONFIG] SQL Extracts: /path/to/data/extracts/sql_sources
[CONFIG] Non-SQL Extracts: /path/to/data/extracts/non_sql_sources
```

## Troubleshooting

### Problem: Data saved in wrong location

**Symptom**: Files appearing in `api/data/` instead of `<project_root>/data/`

**Solution**: 
1. Restart the application to pick up new path configuration
2. Verify no hardcoded relative paths in code
3. Check `PROJECT_ROOT` is correctly set to `Path(__file__).parent.parent`

### Problem: Permission denied

**Symptom**: Cannot create directories or save files

**Solution**:
1. Ensure write permissions: `chmod -R 755 data/`
2. For Databricks Volumes, verify workspace permissions
3. Check directory exists or can be created

### Problem: Paths not loading from .env

**Symptom**: Default paths used instead of .env values

**Solution**:
1. Verify `.env` file is in `api/` directory
2. Restart the application (env vars loaded at startup)
3. Check `.env` syntax (no spaces around `=`)

## Best Practices

1. **Never hardcode paths** - Always use environment variables
2. **Use app.yaml for production** - Not environment variables
3. **Keep .env private** - Never commit to git (already in .gitignore)
4. **Test path resolution** - Check startup logs for correct paths
5. **Use absolute paths** - Especially for Databricks Volumes

