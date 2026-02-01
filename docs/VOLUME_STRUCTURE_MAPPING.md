# Volume Structure Mapping: Existing vs Hierarchical

## ✅ Current Existing Volume Structure

Based on `/Volumes/partner_demo_catalog/ai_extraction_demo/data`:

```
/Volumes/partner_demo_catalog/ai_extraction_demo/data/
├─ backlog/         # Existing: Feature backlog
├─ cache/           # Existing: Ground truth metrics cache
├─ extracts/        # Existing: Global extraction outputs
├─ feedback/        # Existing: User feedback
├─ inputs/          # Existing: Global input files
├─ results/         # Existing: ML training results (NOT extraction results!)
├─ sessions/        # Existing: Upload session data
└─ training/        # Existing: ML training data
   ├─ sql_sources/
   └─ non_sql_sources/
```

---

## 🆕 New Hierarchical Structure (Using SAME folder names)

```
/Volumes/partner_demo_catalog/ai_extraction_demo/data/
│
├─ customers/                           # 🆕 NEW: Hierarchical organization
│  └─ {customer_id}/
│     └─ {bu_id}/
│        └─ {usecase_id}/
│           ├─ inputs/                  # ✅ SAME name as existing
│           └─ extracts/                # ✅ SAME name as existing
│
├─ backlog/                             # ✅ KEEP: Existing global folder
├─ cache/                               # ✅ KEEP: Existing global folder
├─ extracts/                            # ✅ KEEP: Existing global folder
├─ feedback/                            # ✅ KEEP: Existing global folder
├─ inputs/                              # ✅ KEEP: Existing global folder
├─ results/                             # ✅ KEEP: ML training results
├─ sessions/                            # ✅ KEEP: Existing global folder
└─ training/                            # ✅ KEEP: ML training data
   ├─ sql_sources/
   └─ non_sql_sources/
```

---

## 🔑 Key Principles

### 1. **Reuse Existing Folder Names**
   - ✅ `inputs/` (not "uploaded_files")
   - ✅ `extracts/` (not "extractions" or "outputs")
   - ✅ `results/` for training results only

### 2. **Add Only One New Top-Level Folder**
   - 🆕 `customers/` - The only new folder at root
   - Everything else stays the same

### 3. **Hierarchical Path Under customers/**
   - Pattern: `customers/{customer_id}/{bu_id}/{usecase_id}/`
   - Under each usecase: `inputs/` and `extracts/` (existing names)

### 4. **Global Folders Remain Unchanged**
   - `training/` - ML model training datasets
   - `results/` - ML model evaluation metrics
   - `sessions/` - Upload session tracking
   - `feedback/` - User feedback
   - `backlog/` - Feature requests
   - `cache/` - Ground truth cache
   - `inputs/` - Global input files (legacy)
   - `extracts/` - Global extraction files (legacy)

---

## 📊 Folder Usage Mapping

| Folder | Current Usage | After Migration |
|--------|---------------|-----------------|
| `training/` | ML training data | ✅ SAME - Global ML training |
| `results/` | ML model test results | ✅ SAME - Global ML evaluation |
| `inputs/` | Global uploaded files | ✅ KEEP - Legacy global inputs |
| `extracts/` | Global extraction outputs | ✅ KEEP - Legacy global extracts |
| `sessions/` | Upload session tracking | ✅ SAME - Global sessions |
| `feedback/` | User feedback | ✅ SAME - Global feedback |
| `backlog/` | Feature backlog | ✅ SAME - Global backlog |
| `cache/` | Ground truth cache | ✅ SAME - Global cache |
| `customers/` | N/A | 🆕 NEW - Hierarchical per-customer/BU/usecase |

---

## 🔄 Migration Path

### Before (Current):
```
/inputs/
  ├─ acme_schema.sql
  └─ beta_report.pbix

/extracts/
  ├─ acme_extraction.json
  └─ beta_extraction.json
```

### After (With Hierarchy):
```
/inputs/                        # Legacy files stay here
  ├─ acme_schema.sql           # Old files not moved
  └─ beta_report.pbix

/extracts/                      # Legacy files stay here
  ├─ acme_extraction.json      # Old files not moved
  └─ beta_extraction.json

/customers/                     # New uploads go here
  └─ abc123/                   # Acme Corp
     └─ fin456/                # Finance BU
        └─ erp789/             # ERP Migration usecase
           ├─ inputs/
           │  └─ new_schema.sql
           └─ extracts/
              └─ ext001_output.json
```

---

## 💡 Database Path Storage

### Lakebase `extractions` table stores full paths:

```sql
CREATE TABLE extractions (
    id UUID PRIMARY KEY,
    usecase_id UUID REFERENCES usecases(id),
    
    -- Full paths using EXISTING folder names
    input_path TEXT,      -- e.g., /Volumes/.../customers/abc123/fin456/erp789/inputs/file.sql
    extraction_path TEXT, -- e.g., /Volumes/.../customers/abc123/fin456/erp789/extracts/ext001.json
    
    status VARCHAR(50),
    metadata JSONB,
    created_at TIMESTAMP
);
```

---

## ✅ Summary

**No new folder names created!** We only:
1. Add one new top-level folder: `customers/`
2. Organize hierarchically: `customers/{customer_id}/{bu_id}/{usecase_id}/`
3. Use existing folder names inside: `inputs/` and `extracts/`
4. Keep all existing global folders unchanged

**Naming Convention:**
- ✅ `extracts/` (not "extractions")
- ✅ `inputs/` (not "uploads")
- ✅ `results/` (for ML training results only, not extraction results)

