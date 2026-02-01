# Databricks Volumes Configuration Guide

## 🎯 Overview

This guide explains the **portable configuration approach** for Databricks Unity Catalog Volumes that makes your application work seamlessly across different workspaces and environments.

## 📋 Key Concept: Separated Configuration

Instead of hardcoding full Volume paths like:
```
❌ /Volumes/partner_demo_catalog/ai_extraction_demo/sources/training/sql_sources
```

We separate the configuration into **infrastructure** (catalog/schema/volume) and **application** (subpaths):
```
✅ Infrastructure: UC_CATALOG=partner_demo_catalog, UC_SCHEMA=ai_extraction_demo, UC_VOLUME=sources
✅ Application:    TRAINING_DATA_PATH_SQL=training/sql_sources
```

**Benefit**: Change workspaces? Just update 3 variables instead of 6+ full paths!

## 🔧 Configuration

### **Local Development (`.env`):**

```bash
# ============================================================================
# Databricks Credentials
# ============================================================================
DATABRICKS_HOST=https://your-workspace.cloud.databricks.com
DATABRICKS_TOKEN=dapi1234567890...

# ============================================================================
# Unity Catalog Configuration (optional - for testing Volumes locally)
# ============================================================================
# Uncomment these to test with Databricks Volumes from your local machine:
# UC_CATALOG=partner_demo_catalog
# UC_SCHEMA=ai_extraction_demo
# UC_VOLUME=sources

# Force local filesystem even if UC credentials are present:
# USE_LOCAL_FILES=true

# ============================================================================
# Data Subpaths (defaults work for most cases)
# ============================================================================
# These are relative paths within either:
# - Local: <project_root>/data/{subpath}
# - Databricks: /Volumes/{UC_CATALOG}/{UC_SCHEMA}/{UC_VOLUME}/{subpath}

# TRAINING_DATA_PATH_SQL=training/sql_sources              # default
# TRAINING_DATA_PATH_NON_SQL=training/non_sql_sources      # default
# TRAINING_RESULTS_PATH_SQL=results/sql_sources            # default
# TRAINING_RESULTS_PATH_NON_SQL=results/non_sql_sources    # default
# EXTRACTION_PATH_SQL=extracts/sql_sources           # default
# EXTRACTION_PATH_NON_SQL=extracts/non_sql_sources   # default
```

### **Databricks Apps (`app.yaml`):**

```yaml
env:
  # Databricks workspace
  - name: DATABRICKS_HOST
    value: "https://your-workspace.cloud.databricks.com"
  
  # ============================================================================
  # Unity Catalog Configuration (Portable!)
  # ============================================================================
  - name: UC_CATALOG
    value: "partner_demo_catalog"
  
  - name: UC_SCHEMA
    value: "ai_extraction_demo"
  
  - name: UC_VOLUME
    value: "sources"
  
  # ============================================================================
  # Data Subpaths (within the Volume)
  # ============================================================================
  - name: TRAINING_DATA_PATH_SQL
    value: "training/sql_sources"
  
  - name: TRAINING_DATA_PATH_NON_SQL
    value: "training/non_sql_sources"
  
  - name: TRAINING_RESULTS_PATH_SQL
    value: "results/sql_sources"
  
  - name: TRAINING_RESULTS_PATH_NON_SQL
    value: "results/non_sql_sources"
  
  - name: EXTRACTION_PATH_SQL
    value: "extracts/sql_sources"
  
  - name: EXTRACTION_PATH_NON_SQL
    value: "extracts/non_sql_sources"
```

## 📁 How Paths Are Built

### **Path Construction:**

```python
from api import file_operations as fops

# Get full path for a subpath
full_path = fops.get_full_path("training/sql_sources")

# Results:
# Local:      /Users/you/project/data/training/sql_sources
# Databricks: /Volumes/partner_demo_catalog/ai_extraction_demo/sources/training/sql_sources
```

### **Manual Path Building:**

```python
# Build a Volume path manually
volume_path = fops.build_volume_path("training", "sql_sources", "schema1.sql")
# Result: /Volumes/partner_demo_catalog/ai_extraction_demo/sources/training/sql_sources/schema1.sql
```

## 📝 How Read/Write Works

### **Standard Python File Operations Work!**

According to [Databricks Documentation](https://learn.microsoft.com/en-us/azure/databricks/volumes/volume-files), Volumes are **mounted to the filesystem**, so standard Python operations work:

```python
from api import file_operations as fops

# ============================================================================
# Writing Files
# ============================================================================

# Option 1: Using convenience functions
data = {"nodes": [], "edges": []}
fops.write_json_file("/path/to/file.json", data)

# Option 2: Standard Python (also works!)
with open("/Volumes/catalog/schema/volume/file.json", "w") as f:
    json.dump(data, f)

# ============================================================================
# Reading Files
# ============================================================================

# Option 1: Using convenience functions
data = fops.read_json_file("/path/to/file.json")

# Option 2: Standard Python (also works!)
with open("/Volumes/catalog/schema/volume/file.json", "r") as f:
    data = json.load(f)
```

### **Example: Saving Extraction Results**

```python
from api import file_operations as fops

# Get the extract path (already configured)
extract_path = LOCAL_EXTRACTION_PATH_SQL
# Local:      /Users/you/project/data/extracts/sql_sources
# Databricks: /Volumes/partner_demo_catalog/ai_extraction_demo/sources/extracts/sql_sources

# Build file path
session_id = "user_session_123"
result_file = f"{extract_path}/{session_id}_extraction.json"

# Write the file (works in both environments!)
result_data = {"nodes": [...], "edges": [...]}
fops.write_json_file(result_file, result_data)

# Read it back
data = fops.read_json_file(result_file)
```

## 🌍 Portability: Moving to a Different Workspace

### **Scenario**: Move from workspace A to workspace B

**Old Approach (Hardcoded Paths):**
```yaml
# Would need to change 6+ paths:
- name: LOCAL_TRAINING_DATA_PATH_SQL
  value: "/Volumes/NEW_catalog/NEW_schema/NEW_volume/training/sql_sources"
- name: LOCAL_TRAINING_DATA_PATH_NON_SQL
  value: "/Volumes/NEW_catalog/NEW_schema/NEW_volume/training/non_sql_sources"
- name: LOCAL_TRAINING_RESULTS_PATH_SQL
  value: "/Volumes/NEW_catalog/NEW_schema/NEW_volume/results/sql_sources"
# ... 3 more paths to change
```

**New Approach (Separated Config):**
```yaml
# Only change 3 variables:
- name: UC_CATALOG
  value: "NEW_catalog"
- name: UC_SCHEMA
  value: "NEW_schema"
- name: UC_VOLUME
  value: "NEW_volume"

# All subpaths remain the same!
```

## 🏗️ Volume Path Structure

```
/Volumes/
  └── partner_demo_catalog/          ← UC_CATALOG
      └── ai_extraction_demo/         ← UC_SCHEMA
          └── sources/                ← UC_VOLUME
              ├── training/           ← Subpaths from config
              │   ├── sql_sources/
              │   └── non_sql_sources/
              ├── results/
              │   ├── sql_sources/
              │   └── non_sql_sources/
              └── extracts/
                  ├── sql_sources/
                  └── non_sql_sources/
```

## ⚙️ Environment Detection

The application automatically detects the environment:

```python
# In api/file_operations.py
IS_DATABRICKS_APP = (
    os.environ.get("DATABRICKS_HOST") is not None and 
    Path("/Workspace").exists()
)

# Startup output:
# Local:      [ENV] 💻 Detected local development environment
# Databricks: [ENV] 🎯 Detected Databricks Apps environment
#             [ENV] Unity Catalog: partner_demo_catalog/ai_extraction_demo/sources
```

## 🚀 Usage in Code

### **Using Pre-configured Paths:**

```python
# In your application code
from api.main import LOCAL_TRAINING_DATA_PATH_SQL, LOCAL_EXTRACTION_PATH_SQL
from api import file_operations as fops

# These are already full paths, ready to use
data_file = f"{LOCAL_TRAINING_DATA_PATH_SQL}/schema1/table.sql"
content = fops.read_file_content(data_file)

# Save results
result_file = f"{LOCAL_EXTRACTION_PATH_SQL}/result.json"
fops.write_json_file(result_file, {"status": "complete"})
```

### **Building Custom Paths:**

```python
from api import file_operations as fops

# For one-off custom paths
custom_path = fops.get_full_path("custom_folder", "subfolder", "file.txt")
# Local:      /Users/you/project/data/custom_folder/subfolder/file.txt
# Databricks: /Volumes/catalog/schema/volume/custom_folder/subfolder/file.txt
```

## ⚠️ Important Limitations

From Databricks documentation:

### **1. Direct-Append / Random Writes Not Supported**
Operations like writing Zip/Excel files require a workaround:

```python
import xlsxwriter
from shutil import copyfile

# ❌ This fails:
workbook = xlsxwriter.Workbook('/Volumes/catalog/schema/volume/excel.xlsx')

# ✅ This works:
# 1. Write to local disk first
workbook = xlsxwriter.Workbook('/local_disk0/tmp/excel.xlsx')
worksheet = workbook.add_worksheet()
worksheet.write(0, 0, "Data")
workbook.close()

# 2. Copy to Volume
copyfile('/local_disk0/tmp/excel.xlsx', 
         '/Volumes/catalog/schema/volume/excel.xlsx')
```

### **2. Sparse Files Not Supported**
```bash
# Use this flag when copying sparse files:
cp --sparse=never sparse.file /Volumes/catalog/schema/volume/sparse.file
```

### **3. Some Operations Don't Work with Volumes**
- Unity Catalog UDFs cannot access volume paths
- RDDs cannot access volumes directly
- `dbutils.fs` commands distributed to executors are not supported

## 🧪 Testing

### **Test Locally with Local Filesystem (Default):**
```bash
cd api
# Don't set UC_* variables in .env
python -m uvicorn main:app --reload

# Result: Uses /Users/you/project/data/...
```

### **Test Locally with Databricks Volumes:**
```bash
# Set in .env:
UC_CATALOG=partner_demo_catalog
UC_SCHEMA=ai_extraction_demo
UC_VOLUME=sources
DATABRICKS_HOST=https://your-workspace.cloud.databricks.com
DATABRICKS_TOKEN=dapi...

python -m uvicorn main:app --reload

# Result: Uses /Volumes/partner_demo_catalog/ai_extraction_demo/sources/...
```

### **Test in Databricks Apps:**
```bash
databricks apps deploy
# Uses Volume paths from app.yaml automatically
```

## ✅ Benefits Summary

| Feature | Old Approach | New Approach |
|---------|-------------|--------------|
| **Portability** | Change 6+ full paths | Change 3 variables |
| **Clarity** | Mixed infrastructure & app config | Separated concerns |
| **Flexibility** | Hard to switch environments | Easy local/Volume toggle |
| **Maintainability** | Duplication in configs | DRY principle |
| **Testability** | Hard to test different setups | Easy with USE_LOCAL_FILES |

## 📚 Key Files

- **`api/file_operations.py`** - Unified file operations with path building
- **`api/main.py`** - Uses `fops.get_full_path()` to build paths
- **`app.yaml`** - Databricks Apps configuration with UC_* variables
- **`api/env.template`** - Local development configuration template

## 🎓 Quick Reference

```python
# Import
from api import file_operations as fops

# Build paths
full_path = fops.get_full_path("training", "sql_sources")
volume_path = fops.build_volume_path("folder", "file.json")

# Read/Write
content = fops.read_file_content(path)
fops.write_file_content(path, content)

# JSON
data = fops.read_json_file(path)
fops.write_json_file(path, data)

# Directories
fops.ensure_directory_exists(dir_path)
files = fops.list_directory(dir_path)

# Check existence
exists = fops.file_exists(path)
exists = fops.directory_exists(dir_path)
```

---

**Note**: Standard Python file operations (`open()`, `Path().read_text()`, etc.) work directly with Volume paths because Volumes are mounted to the filesystem in Databricks environments!

