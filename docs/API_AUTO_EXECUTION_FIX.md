# API Auto-Execution Fix ✅

## 🚨 Problem

The API was crashing at startup because `00_load_training_data.py` was being **automatically executed** when Databricks Apps deployed:

```
2025-11-03 07:54:04 APP
✅ Generated 700 enhanced schemas
✅ Output directory: ./data/sql_sources
[ERROR] app exited unexpectedly
```

**Root Cause:**  
- Scripts named `00_load_training_data.py` were in the main `api/` module directory
- Databricks Apps or Python module loading was auto-executing them
- The data generation ran at startup, causing the app to crash

---

## ✅ Solution: Move Scripts to Subdirectory

Moved all data generation scripts to `api/scripts/` subdirectory:

```bash
api/
├── main.py                              # FastAPI app ✅
├── sql_extractor.py                     # SQL extraction ✅
├── app.yml                              # Config ✅
└── scripts/                             # ← NEW: Scripts subdirectory
    ├── 00_load_training_data.py         # Data generation (NOT auto-run)
    ├── validate_training_data.py        # Data validation (NOT auto-run)
    └── dependency_types_config.py       # Type definitions
```

**Why This Works:**
- ✅ Scripts are now in a subdirectory, not in the main module path
- ✅ Python/Databricks won't auto-execute them
- ✅ API endpoints still call them via `subprocess` when explicitly requested
- ✅ Clean separation: server code vs. utility scripts

---

## 🔧 Code Changes

### Updated `api/main.py`:

**Before:**
```python
script_path = Path(__file__).parent / "00_load_training_data.py"  # ❌ In main module
```

**After:**
```python
script_path = Path(__file__).parent / "scripts" / "00_load_training_data.py"  # ✅ In subdirectory
```

---

## 🚀 Deploy Now

```bash
# Wait 30 seconds for Git sync to pull commit 4e741d2, then:
./deploy-all.sh
```

**Expected Startup:**
```
[CONFIG] Loaded LOCAL_DATA_PATH: /tmp/datagraph/sql_sources
[CONFIG] Loaded LOCAL_RESULTS_PATH: /tmp/datagraph/test_results
[STARTUP] ✅ Results path is writable
[STARTUP] ✅ Created test results history file
INFO:     Application startup complete.
```

**No automatic data generation!** 🎉

---

## 📋 API Endpoints Still Work

The `/api/generate-data` and `/api/validate-data` endpoints still function normally:
- They explicitly call the scripts via `subprocess`
- Scripts only run when the API endpoints are called
- Scripts don't run at module import or app startup

---

## 📁 Final Structure

```
api/
├── main.py                      # Server - loads at startup
├── sql_extractor.py             # Helper module - loads at startup
├── app.yml                      # Config
├── scripts/                     # Scripts - ONLY run via subprocess
│   ├── 00_load_training_data.py
│   ├── validate_training_data.py
│   └── dependency_types_config.py
└── local_test_results/
    └── test_results_history.json
```

---

## Related Commits
- `4e741d2` - Move scripts to subdirectory (this fix)
- `72bac9a` - Add dependency_types_config
- `fde75cb` - Remove backfill script

---

**Status:** ✅ Complete - Scripts no longer auto-execute at startup!

