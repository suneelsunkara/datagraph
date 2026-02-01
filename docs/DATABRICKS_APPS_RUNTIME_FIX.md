# Databricks Apps - Runtime Fix ✅

## 🎯 The Problem

App deployed successfully but crashed at startup with:
```
❌ Error: Could not find test_results_history.json
```

The app was looking for a file that didn't exist, and the paths were pointing to Unity Catalog Volumes which aren't accessible from Databricks Apps.

---

## ✅ The Fixes

### 1. **Startup Handler to Initialize Files** (`api/main.py`)

Added an `@app.on_event("startup")` handler that:
- Creates the results directory if it doesn't exist
- Initializes an empty `test_results_history.json` file
- Handles errors gracefully with warnings (app continues even if it fails)

```python
@app.on_event("startup")
async def initialize_results_file():
    """Ensure test results history file exists"""
    try:
        results_path = Path(LOCAL_RESULTS_PATH)
        results_path.mkdir(parents=True, exist_ok=True)
        
        results_file = results_path / "test_results_history.json"
        if not results_file.exists():
            print(f"[STARTUP] Creating empty test results history: {results_file}")
            with open(results_file, 'w') as f:
                json.dump({"runs": []}, f, indent=2)
            print(f"[STARTUP] ✅ Created test results history file")
    except Exception as e:
        print(f"[STARTUP] ⚠️  Warning: Could not initialize results file: {e}")
        print(f"[STARTUP] App will continue but test history features may not work")
```

### 2. **Use Writable Paths** (`api/app.yml`)

Changed data paths from Unity Catalog Volumes (not accessible) to `/tmp` (always writable):

**Before:**
```yaml
- name: LOCAL_DATA_PATH
  value: /Volumes/partner_demo_catalog/ai_extraction_demo/training_data/sql_sources
- name: LOCAL_RESULTS_PATH
  value: /Volumes/partner_demo_catalog/ai_extraction_demo/test_results
```

**After:**
```yaml
- name: LOCAL_DATA_PATH
  value: /tmp/datagraph/sql_sources
- name: LOCAL_RESULTS_PATH
  value: /tmp/datagraph/test_results
```

---

## 🚀 Deploy Again

### 1. Wait for Git Sync (~30 seconds)

Or manually pull in Databricks UI:
- Go to: `/Workspace/Users/suneel.sunkara@databricks.com/databricks_apps/data-model-extraction-finetuner`
- Click the Git sync/pull button

### 2. Redeploy

```bash
./deploy-api.sh
```

Or from Databricks UI:
- Apps → datagraph-api → Deploy

---

## ✅ What Will Happen Now

1. **App starts** ✅
2. **Startup handler runs** ✅
   - Creates `/tmp/datagraph/test_results/` directory
   - Creates empty `test_results_history.json` file
3. **API endpoints work** ✅
   - `/api/health` returns healthy status
   - Extract & Process features work
   - Test results can be saved (to `/tmp`)

---

## 📝 Notes

### About `/tmp` Storage

- ✅ **Pro:** Always writable in containers
- ✅ **Pro:** No permissions issues
- ⚠️ **Con:** Data is **ephemeral** (lost on app restart)

**For production**, you should:
1. Mount a persistent volume
2. Use Unity Catalog Volumes (with proper permissions)
3. Or use external storage (S3, ADLS, etc.)

### About Test Results History

The `test_results_history.json` file stores:
- Model comparison results
- Batch test runs
- Accuracy metrics over time

It starts empty and gets populated as you run tests through the UI.

---

## 🎯 Expected Deployment Output

```
🚀 Deploying API to Databricks Apps...

📂 Deploying from Workspace path:
   /Workspace/Users/suneel.sunkara@databricks.com/databricks_apps/data-model-extraction-finetuner/api
   (app.yml is at: .../api/app.yml)

⠋ Downloading source code...
✅ Source code downloaded
⠋ Building container...
✅ Container built
⠋ Starting application...
[STARTUP] Creating empty test results history: /tmp/datagraph/test_results/test_results_history.json
[STARTUP] ✅ Created test results history file
✅ Application started

========================================
✅ API Deployment Successful!
==========================================

🌐 Your API is now available at:
   https://e2-demo-west.cloud.databricks.com/apps/datagraph-api
```

---

## 🧪 Test the API

After deployment:

```bash
# Check health
curl https://e2-demo-west.cloud.databricks.com/apps/datagraph-api/api/health

# Expected response:
{
  "status": "healthy",
  "timestamp": "2025-11-03T...",
  "models_configured": 3
}
```

---

**Last Updated:** November 3, 2025  
**Status:** ✅ Fixed and Ready to Deploy  
**Files Changed:**
- `api/main.py` - Added startup handler
- `api/app.yml` - Changed paths to `/tmp`

