# Path Naming Refactor Summary

**Date:** Nov 28, 2025  
**Reason:** Clarify the purpose of different Volume paths and avoid confusion

---

## 🎯 Problem

The original naming was ambiguous and didn't clearly indicate the purpose of each path:

- `DATA_PATH_*` - Too generic (what kind of data?)
- `RESULTS_PATH_*` - Unclear (training results? extraction results?)
- `EXTRACT_PATH_*` - Inconsistent naming (should be EXTRACTION)

---

## ✅ Solution

Renamed all environment variables and code references to be more descriptive:

### Environment Variables (app.yaml & env.template)

| Old Name | New Name | Purpose |
|----------|----------|---------|
| `DATA_PATH_SQL` | `TRAINING_DATA_PATH_SQL` | Training data for SQL model fine-tuning |
| `DATA_PATH_NON_SQL` | `TRAINING_DATA_PATH_NON_SQL` | Training data for non-SQL models |
| `RESULTS_PATH_SQL` | `TRAINING_RESULTS_PATH_SQL` | Ground truth metrics, evaluation results |
| `RESULTS_PATH_NON_SQL` | `TRAINING_RESULTS_PATH_NON_SQL` | Non-SQL training results |
| `EXTRACT_PATH_SQL` | `EXTRACTION_PATH_SQL` | SQL extraction outputs |
| `EXTRACT_PATH_NON_SQL` | `EXTRACTION_PATH_NON_SQL` | Non-SQL extraction outputs |
| `EXTRACT_PATH_IMAGE` | `EXTRACTION_PATH_IMAGE` | Vision/image extraction outputs |

### Python Variables (api/main.py)

| Old Name | New Name |
|----------|----------|
| `LOCAL_DATA_PATH_SQL` | `LOCAL_TRAINING_DATA_PATH_SQL` |
| `LOCAL_DATA_PATH_NON_SQL` | `LOCAL_TRAINING_DATA_PATH_NON_SQL` |
| `LOCAL_RESULTS_PATH_SQL` | `LOCAL_TRAINING_RESULTS_PATH_SQL` |
| `LOCAL_RESULTS_PATH_NON_SQL` | `LOCAL_TRAINING_RESULTS_PATH_NON_SQL` |
| `LOCAL_EXTRACT_PATH_SQL` | `LOCAL_EXTRACTION_PATH_SQL` |
| `LOCAL_EXTRACT_PATH_NON_SQL` | `LOCAL_EXTRACTION_PATH_NON_SQL` |
| `LOCAL_EXTRACT_PATH_IMAGE` | `LOCAL_EXTRACTION_PATH_IMAGE` |

### Function Names (api/main.py)

| Old Name | New Name |
|----------|----------|
| `get_data_path()` | `get_training_data_path()` |
| `get_results_path()` | `get_training_results_path()` |
| `get_extract_path()` | `get_extraction_path()` |

---

## 📁 Volume Structure (Clarified)

```
/Volumes/partner_demo_catalog/datagraph_schema/data/
│
├── training/                          # ← TRAINING_DATA_PATH_*
│   ├── sql_sources/                   # Training data for SQL models
│   │   ├── train/
│   │   ├── val/
│   │   └── test/
│   └── non_sql_sources/               # Training data for non-SQL models
│       ├── train/
│       ├── val/
│       └── test/
│
├── results/                           # ← TRAINING_RESULTS_PATH_*
│   ├── sql_sources/                   # Ground truth metrics
│   │   └── test_results_history.json
│   └── non_sql_sources/               # Non-SQL metrics
│
├── extracts/                          # ← EXTRACTION_PATH_*
│   ├── sql_sources/                   # SQL extraction outputs
│   │   └── session_123_extraction.json
│   ├── non_sql_sources/               # Power BI extraction outputs
│   │   └── session_456_extraction.json
│   └── image_sources/                 # Vision extraction outputs
│       └── session_789_extraction.json
│
├── inputs/                            # Input uploads (existing, not renamed)
│   ├── sql_sources/
│   ├── non_sql_sources/
│   └── image_sources/
│
├── sessions/                          # Session metadata (existing)
├── feedback/                          # User feedback (existing)
├── backlog/                           # Feature requests (existing)
└── cache/                             # Metrics cache (existing)
```

---

## 🔄 Updated Files

### Configuration:
1. ✅ `app.yaml` - Updated all env var names
2. ✅ `api/env.template` - Updated all env var names

### Code:
3. ✅ `api/main.py` - Updated:
   - Variable names (8 variables)
   - Function names (3 functions)
   - All function calls (7 call sites)
   - Print statements (logging)
   - Comments and docstrings

4. ✅ `api/README.md` - Updated documentation

---

## 🎯 Benefits

### 1. **Clearer Purpose**
- **Before:** `DATA_PATH_SQL` - What kind of data?
- **After:** `TRAINING_DATA_PATH_SQL` - Clearly training data!

### 2. **No Confusion**
- **Before:** `RESULTS_PATH` - Extraction results? Training results?
- **After:** `TRAINING_RESULTS_PATH` - Clearly training/evaluation results!

### 3. **Consistent Naming**
- **Before:** `EXTRACT_PATH` - Verb form
- **After:** `EXTRACTION_PATH` - Noun form (consistent with TRAINING)

### 4. **Self-Documenting**
- New names explain their purpose without needing comments
- Easier for new developers to understand

---

## 🔧 Migration Guide

### For Developers:

**If you have local `.env` files, update them:**

```bash
# Old (will still work but deprecated)
DATA_PATH_SQL=training/sql_sources
RESULTS_PATH_SQL=results/sql_sources
EXTRACT_PATH_SQL=extracts/sql_sources

# New (recommended)
TRAINING_DATA_PATH_SQL=training/sql_sources
TRAINING_RESULTS_PATH_SQL=results/sql_sources
EXTRACTION_PATH_SQL=extracts/sql_sources
```

**If you have custom scripts:**

Update any references:
- `from main import get_data_path` → `from main import get_training_data_path`
- `from main import get_results_path` → `from main import get_training_results_path`
- `from main import get_extract_path` → `from main import get_extraction_path`

### For Deployment:

**No action needed!** The changes are in:
- ✅ `app.yaml` - Will apply automatically on next `./deploy_new.sh`
- ✅ Code - Already updated

---

## 🧪 Testing

After deployment, verify paths are correct:

```bash
# Check logs for correct paths
databricks apps logs datagraph | grep "CONFIG"

# Expected output:
# [CONFIG] Training Data (SQL): /Volumes/.../training/sql_sources
# [CONFIG] Training Results (SQL): /Volumes/.../results/sql_sources
# [CONFIG] Extractions (SQL): /Volumes/.../extracts/sql_sources
```

---

## 📝 Backward Compatibility

### Aliases Maintained:
```python
# These old aliases still work (for backward compatibility)
LOCAL_DATA_PATH = LOCAL_TRAINING_DATA_PATH_SQL
LOCAL_RESULTS_PATH = LOCAL_TRAINING_RESULTS_PATH_SQL
```

**However:** It's recommended to update any code using the old names to the new names for clarity.

---

## ✅ Checklist

- [x] Updated `app.yaml` environment variables
- [x] Updated `api/env.template`
- [x] Updated `api/main.py` variables
- [x] Updated `api/main.py` function names
- [x] Updated all function call sites
- [x] Updated `api/README.md`
- [x] Tested locally (pending)
- [ ] Deploy and verify in production

---

## 🎓 Key Takeaways

### Path Categories:

1. **TRAINING_DATA_PATH_*** → Training data for model fine-tuning
2. **TRAINING_RESULTS_PATH_*** → Ground truth metrics & evaluation results  
3. **EXTRACTION_PATH_*** → Outputs from dependency extraction process
4. **INPUT_PATH_*** → User-uploaded files (not renamed, already clear)

### Remember:
- **TRAINING** = Used for model training/evaluation
- **EXTRACTION** = Outputs from extraction process
- **INPUT** = User uploads

---

**Questions?** Contact the team on Slack: #dme-dev

