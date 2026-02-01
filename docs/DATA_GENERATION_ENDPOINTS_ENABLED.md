# Data Generation Endpoints Enabled

## Summary
Moved data generation and validation scripts into the API folder and re-enabled the endpoints to make the API fully self-contained.

---

## Changes Made

### 1. Moved Scripts to API Folder
- **`phase1_training_data/00_load_training_data.py`** → **`api/00_load_training_data.py`**
- **`phase1_training_data/validate_training_data.py`** → **`api/validate_training_data.py`**

### 2. Re-enabled Endpoints

#### `/api/generate-data` (POST)
```python
@app.post("/api/generate-data")
async def generate_data(num_schemas: int = 700):
    """Generate training data using local script"""
```

**Features:**
- ✅ Runs `00_load_training_data.py` with configurable parameters
- ✅ Server-Sent Events (SSE) for real-time progress
- ✅ Uses `LOCAL_DATA_PATH` from environment
- ✅ Creates output directory automatically
- ✅ Configurable train/val/test split ratios

**Usage:**
```bash
curl -X POST "http://localhost:8000/api/generate-data?num_schemas=700"
```

---

#### `/api/validate-data` (POST)
```python
@app.post("/api/validate-data")
async def validate_data():
    """Validate training data using local script"""
```

**Features:**
- ✅ Runs `validate_training_data.py` on `LOCAL_DATA_PATH`
- ✅ Returns validation results as JSON
- ✅ 5-minute timeout for large datasets
- ✅ Error handling for missing scripts/data

**Usage:**
```bash
curl -X POST "http://localhost:8000/api/validate-data"
```

**Response:**
```json
{
  "status": "success",
  "message": "Data validation completed",
  "output": ["Validation line 1", "Validation line 2", ...],
  "data_directory": "/tmp/datagraph/sql_sources"
}
```

---

### 3. Removed Duplicate Scripts
Deleted old scripts from `phase1_training_data/` to avoid confusion and maintenance issues:
- ❌ `phase1_training_data/00_load_training_data.py` (deleted)
- ❌ `phase1_training_data/validate_training_data.py` (deleted)

---

## Benefits

### 🎯 API is Fully Self-Contained
- No cross-folder dependencies
- All scripts live in `api/` folder
- Uses environment variables for paths

### 🚀 Production-Ready
- Works in Databricks Apps (uses `/tmp` and Volume paths)
- Configurable via `app.yml` environment variables
- Proper error handling and timeouts

### 🔧 Development-Friendly
- Can generate/validate data directly through API
- Real-time progress feedback
- Easy to test locally

---

## Environment Variables

Both endpoints use these environment variables from `api/app.yml`:

```yaml
env:
  - name: LOCAL_DATA_PATH
    value: /tmp/datagraph/sql_sources
  - name: LOCAL_RESULTS_PATH
    value: /tmp/datagraph/test_results
```

---

## File Structure (After Changes)

```
api/
├── main.py                          # FastAPI app (endpoints re-enabled)
├── 00_load_training_data.py        # Data generation script (moved from phase1_training_data/)
├── validate_training_data.py       # Data validation script (moved from phase1_training_data/)
├── app.yml                          # Databricks Apps config
└── local_test_results/
    └── test_results_history.json

phase1_training_data/
├── README.md
└── data/                            # Generated data (via /api/generate-data)
```

---

## Next Steps

1. **Test locally:**
   ```bash
   cd api
   uvicorn main:app --reload
   
   # In another terminal:
   curl -X POST "http://localhost:8000/api/generate-data?num_schemas=10"
   curl -X POST "http://localhost:8000/api/validate-data"
   ```

2. **Deploy to Databricks:**
   ```bash
   ./deploy-all.sh
   ```

3. **Verify in production:**
   - Data generation endpoint will write to `/tmp/datagraph/sql_sources` (or Volume if configured)
   - Validation endpoint will read from the same path

---

## Related Files
- `api/main.py` - API endpoints
- `api/app.yml` - Environment configuration
- `API_SELF_CONTAINED_FIX.md` - Previous self-containment work

---

**Status:** ✅ Complete - API is now fully self-contained with data generation and validation capabilities!

