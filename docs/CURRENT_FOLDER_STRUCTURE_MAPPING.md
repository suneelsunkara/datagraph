# Current Volume Folder Structure - Complete Mapping

**Volume Path:** `/Volumes/partner_demo_catalog/ai_extraction_demo/data`

This document maps ALL existing folders to their APIs, UI pages, and shows how they integrate with the hierarchical Customer→BU→Usecase structure.

---

## 📂 Current Folder Structure

### Your Existing Volume Folders

```
/Volumes/partner_demo_catalog/ai_extraction_demo/data/
│
├── 📁 backlog/         ← Product backlog/feature requests
├── 📁 cache/           ← Ground truth metrics cache
├── 📁 extracts/        ← Extraction results (nodes/edges JSON)
├── 📁 feedback/        ← User feedback submissions
├── 📁 inputs/          ← Uploaded source files
├── 📁 results/         ← Test results history
├── 📁 sessions/        ← Session metadata (extraction sessions)
└── 📁 training/        ← Training data (700 schemas)
```

---

## 📊 Complete Folder Mapping

### 1. 📁 **sessions/** - Session Metadata

**Purpose:** Stores metadata for each extraction session  
**Scope:** PER-USECASE (moves to hierarchical structure)  
**File Format:** JSON files (`{user_id}_session_{timestamp}.json`)

**Current API Endpoints:**
```python
# api/main.py lines 3660-3706

GET  /api/extraction-session/{session_id}        # Get session details
GET  /api/extraction-history                     # List all sessions for user
POST /api/upload-sources                         # Create new session
POST /api/extract-dependencies                   # Update session status
```

**Used By UI Pages:**
- `/upload` - Creates new sessions
- `/extract` - Runs extractions, updates sessions
- `/history` - Lists all sessions

**Current Structure:**
```
sessions/
├── user_123_session_1700000001.json
├── user_123_session_1700000002.json
└── user_456_session_1700000003.json
```

**Session File Contents:**
```json
{
  "session_id": "user_123_session_1700000001",
  "user_id": "user_123",
  "source_type": "sql_sources",
  "status": "completed",
  "created_at": "2025-11-20T09:15:00Z",
  "file_count": 5,
  "files": ["schema1.sql", "schema2.sql"],
  "session_dir": "/Volumes/.../inputs/sql_sources/user_123/...",
  "result": { "nodes": [...], "edges": [...] }
}
```

**🔄 Change in Hierarchical Structure:**
```
BEFORE: /Volumes/.../data/sessions/{session_id}.json

AFTER:  /Volumes/.../data/customers/{customer}/business_units/{bu}/usecases/{usecase}/sessions/{session_id}.json
```

---

### 2. 📁 **inputs/** - Uploaded Source Files

**Purpose:** Stores uploaded SQL/JSON/image files  
**Scope:** PER-USECASE (moves to hierarchical structure)  
**Subdirectories:**
- `sql_sources/` - SQL files
- `non_sql_sources/` - JSON, PBIX files
- `image_sources/` - PNG, JPG, PDF files

**Current API Endpoints:**
```python
# api/main.py lines 3717-3852

POST /api/upload-sources                         # Upload files
  Form: files (multiple), source_type (string)
  Returns: { session_id, session_dir, files }
```

**Used By UI Pages:**
- `/upload` - Upload interface

**Current Structure:**
```
inputs/
├── sql_sources/
│   ├── user_123/
│   │   ├── user_123_session_1700000001/
│   │   │   ├── schema1.sql
│   │   │   └── schema2.sql
│   │   └── user_123_session_1700000002/
│   │       └── query.sql
│   └── user_456/
│       └── user_456_session_1700000003/
│           └── procedures.sql
├── non_sql_sources/
│   └── (similar structure)
└── image_sources/
    └── (similar structure)
```

**🔄 Change in Hierarchical Structure:**
```
BEFORE: /Volumes/.../data/inputs/{source_type}/{user_id}/{session_id}/

AFTER:  /Volumes/.../data/customers/{customer}/business_units/{bu}/usecases/{usecase}/inputs/{source_type}/{session_id}/
```

---

### 3. 📁 **extracts/** - Extraction Results

**Purpose:** Stores extraction results (nodes, edges, dependencies)  
**Scope:** PER-USECASE (moves to hierarchical structure)  
**File Format:** JSON files (`{session_id}_extraction.json`)

**Current API Endpoints:**
```python
# api/main.py lines 3891-4493

POST /api/extract-dependencies                   # Run extraction
  Form: session_id, models, strategy
  Returns: { session_id, status, message }

GET  /api/extraction-session/{session_id}       # Get extraction result
  Returns: { session_id, status, result: {nodes, edges} }
```

**Used By UI Pages:**
- `/extract` - Displays extraction results
- `/review-graph` - Graph visualization
- `/visualize-dependencies` - Table view
- `/history` - Result previews

**Current Structure:**
```
extracts/
├── sql_sources/
│   ├── user_123_session_1700000001_extraction.json
│   ├── user_123_session_1700000002_extraction.json
│   └── user_456_session_1700000003_extraction.json
├── non_sql_sources/
│   └── (similar)
└── image_sources/
    └── (similar)
```

**Extraction File Contents:**
```json
{
  "session_id": "user_123_session_1700000001",
  "nodes": [
    {
      "id": "customers_table",
      "type": "table",
      "source_file": "schema1.sql"
    }
  ],
  "edges": [
    {
      "from": "orders_view",
      "to": "customers_table",
      "type": "view_dependency"
    }
  ],
  "source_product": "Oracle",
  "models": ["llama-3.3-70b"],
  "strategy": "ensemble",
  "extracted_at": "2025-11-20T09:15:30Z"
}
```

**🔄 Change in Hierarchical Structure:**
```
BEFORE: /Volumes/.../data/extracts/{source_type}/{session_id}_extraction.json

AFTER:  /Volumes/.../data/customers/{customer}/business_units/{bu}/usecases/{usecase}/extracts/{source_type}/{session_id}_extraction.json
```

---

### 4. 📁 **training/** - Training Data (Global)

**Purpose:** 700+ synthetic SQL schemas for model testing  
**Scope:** GLOBAL (stays at root, NOT per-customer)  
**Subdirectories:**
- `sql_sources/train/`, `sql_sources/val/`, `sql_sources/test/`
- `non_sql_sources/` (planned)

**Current API Endpoints:**
```python
# api/main.py lines 1793-2597

POST /api/run-tests                              # Run batch tests
  Body: { models, num_samples, data_split }
  Returns: StreamingResponse (SSE)

GET  /api/ground-truth-metrics                   # Load ground truth
  Returns: StreamingResponse (progress)

GET  /api/training-data-stats                    # Get stats
  Returns: { total_schemas, by_database, by_split }
```

**Used By UI Pages:**
- `/` (home) - Training data overview
- `/run-tests` - Model evaluation
- `/test-results` - Results visualization
- `/ground-truth` - Ground truth viewer
- `/model-comparison` - Model comparison

**Current Structure:**
```
training/
├── sql_sources/
│   ├── train/
│   │   ├── oracle_01/
│   │   │   ├── schema.sql
│   │   │   └── schema_dependencies.json  ← Ground truth
│   │   ├── postgres_01/
│   │   └── ... (490 schemas)
│   ├── val/
│   │   └── ... (105 schemas)
│   └── test/
│       └── ... (105 schemas)
└── non_sql_sources/
    └── (not yet implemented)
```

**✅ NO CHANGE in Hierarchical Structure:**
```
STAYS GLOBAL: /Volumes/.../data/training/

Reason: Training data is for model evaluation, not customer-specific
```

---

### 5. 📁 **results/** - Test Results History (Global)

**Purpose:** Stores model test results (F1 scores, accuracy, etc.)  
**Scope:** GLOBAL (stays at root)  
**File:** `sql_sources/test_results_history.json`

**Current API Endpoints:**
```python
# api/main.py lines 2597-2766

GET  /api/test-results-history                   # Get all test runs
  Returns: { runs: [{runId, timestamp, models, results}] }

GET  /api/test-results/{run_id}                  # Get specific run
  Returns: { run details, results array }

# Also called by POST /api/run-tests (saves results)
```

**Used By UI Pages:**
- `/test-results` - Results analytics
- `/model-comparison` - Compare models

**Current Structure:**
```
results/
└── sql_sources/
    └── test_results_history.json
```

**test_results_history.json Contents:**
```json
{
  "runs": [
    {
      "runId": "run_1700000001",
      "timestamp": "2025-11-20T10:30:00Z",
      "models": ["llama-3.3-70b", "claude-sonnet-4"],
      "data_split": "test",
      "num_samples": 100,
      "results": [
        {
          "schema": "oracle_01",
          "database": "Oracle",
          "status": "success",
          "overall_f1": 0.95,
          "node_f1": 0.97,
          "edge_f1": 0.93,
          "time_taken": 8.5
        }
      ]
    }
  ]
}
```

**✅ NO CHANGE in Hierarchical Structure:**
```
STAYS GLOBAL: /Volumes/.../data/results/

Reason: Test results are for model evaluation, not customer-specific
```

---

### 6. 📁 **feedback/** - User Feedback (Global)

**Purpose:** User feedback submissions  
**Scope:** GLOBAL (stays at root, but could add customer context)  
**File Format:** JSON files (`{timestamp}.json`)

**Current API Endpoints:**
```python
# api/main.py lines 5095-5172

POST /api/feedback                               # Submit feedback
  Form: name, email, region, feedback, sentiment
  Returns: { success, feedback_id }

GET  /api/feedback                               # Get all feedback
  Returns: { feedbacks: [{id, name, feedback, ...}] }
```

**Used By UI Pages:**
- `/feedback` - Feedback form and history

**Current Structure:**
```
feedback/
├── 1700000001234.json
├── 1700000002567.json
└── 1700000003890.json
```

**Feedback File Contents:**
```json
{
  "id": "1700000001234",
  "name": "John Doe",
  "email": "john@example.com",
  "region": "North America",
  "feedback": "Love the SQL extraction feature!",
  "sentiment": "positive",
  "createdAt": "2025-11-20T14:30:00Z",
  "submittedBy": "user_123"
}
```

**⚠️ OPTIONAL CHANGE:**
```
CURRENT: /Volumes/.../data/feedback/

OPTION 1 (Stay Global): Keep as-is
OPTION 2 (Add Context): Add customer_id to feedback JSON
{
  "customer_id": "acme_corp",  // NEW
  "bu_id": "sales_ops",        // NEW
  "usecase_id": "crm_int",     // NEW
  ...existing fields...
}

RECOMMENDATION: Stay global, add context fields to JSON
```

---

### 7. 📁 **backlog/** - Product Backlog (Global)

**Purpose:** Feature requests and voting  
**Scope:** GLOBAL (stays at root)  
**File Format:** JSON files (`{item_id}.json`)

**Current API Endpoints:**
```python
# api/main.py lines 5174-5256

POST /api/backlog                                # Submit feature request
  Form: title, description
  Returns: { success, item_id }

GET  /api/backlog                                # Get all feature requests
  Returns: { features: [{id, title, votes, ...}] }

POST /api/backlog/{item_id}/vote                # Vote on feature
  Returns: { success, votes }
```

**Used By UI Pages:**
- `/product-backlog` - Feature requests and voting

**Current Structure:**
```
backlog/
├── feature_1700000001.json
├── feature_1700000002.json
└── feature_1700000003.json
```

**Backlog File Contents:**
```json
{
  "id": "feature_1700000001",
  "title": "Support Teradata SQL",
  "description": "Add support for Teradata-specific syntax",
  "status": "open",
  "votes": 15,
  "votedBy": ["user_123", "user_456"],
  "createdAt": "2025-11-15T10:00:00Z",
  "createdBy": "user_789"
}
```

**✅ NO CHANGE in Hierarchical Structure:**
```
STAYS GLOBAL: /Volumes/.../data/backlog/

Reason: Product backlog is platform-wide, not customer-specific
```

---

### 8. 📁 **cache/** - Ground Truth Metrics Cache (Global)

**Purpose:** Cache for ground truth metrics calculation  
**Scope:** GLOBAL (stays at root)  
**Files:**
- `ground_truth_metrics.json` - Cached metrics
- `ground_truth_metrics_timestamp.txt` - Cache timestamp

**Current API Endpoints:**
```python
# api/main.py lines 3269-3567

GET  /api/ground-truth-metrics                   # Get metrics (with cache)
  Query: force_refresh (bool)
  Returns: StreamingResponse (progress + metrics)

GET  /api/ground-truth-metrics/cache-status     # Check cache
  Returns: { cache_exists, cache_time, age_hours }

GET  /api/ground-truth-metrics/check            # Check data availability
  Returns: { data_path, schema_count, splits }
```

**Used By UI Pages:**
- `/ground-truth` - Ground truth viewer

**Current Structure:**
```
cache/
├── ground_truth_metrics.json
└── ground_truth_metrics_timestamp.txt
```

**Cache File Contents:**
```json
{
  "total_schemas": 700,
  "by_database": {
    "Oracle": 140,
    "PostgreSQL": 140,
    "MySQL": 140,
    "SQL Server": 140,
    "Snowflake": 140
  },
  "by_split": {
    "train": 490,
    "val": 105,
    "test": 105
  },
  "by_complexity": {
    "simple": 175,
    "medium": 350,
    "complex": 175
  },
  "calculated_at": "2025-11-20T08:00:00Z"
}
```

**✅ NO CHANGE in Hierarchical Structure:**
```
STAYS GLOBAL: /Volumes/.../data/cache/

Reason: Cache is for training data analysis, not customer-specific
```

---

## 🔄 Summary: What Changes and What Stays

### ✅ Stays Global (No Change)

| Folder | Reason | UI Pages |
|--------|--------|----------|
| `training/` | Model evaluation data | `/`, `/run-tests`, `/test-results`, `/ground-truth`, `/model-comparison` |
| `results/` | Test results history | `/test-results`, `/model-comparison` |
| `feedback/` | Platform-wide feedback | `/feedback` |
| `backlog/` | Product backlog | `/product-backlog` |
| `cache/` | Ground truth cache | `/ground-truth` |

### 🔄 Moves to Hierarchical (Per-Customer/BU/Usecase)

| Folder | New Location | UI Pages |
|--------|--------------|----------|
| `sessions/` | `customers/{customer}/business_units/{bu}/usecases/{usecase}/sessions/` | `/upload`, `/extract`, `/history` |
| `inputs/` | `customers/{customer}/business_units/{bu}/usecases/{usecase}/inputs/` | `/upload` |
| `extracts/` | `customers/{customer}/business_units/{bu}/usecases/{usecase}/extracts/` | `/extract`, `/review-graph`, `/visualize-dependencies`, `/history` |

---

## 📐 Complete Hierarchical Structure

```
/Volumes/partner_demo_catalog/ai_extraction_demo/data/
│
├── 📁 customers/                           ← NEW (Hierarchical)
│   ├── acme_corp/
│   │   ├── metadata.json
│   │   └── business_units/
│   │       └── sales_ops/
│   │           └── usecases/
│   │               └── crm_integration/
│   │                   ├── metadata.json
│   │                   ├── sessions/      ← MOVED FROM /sessions/
│   │                   ├── inputs/        ← MOVED FROM /inputs/
│   │                   └── extracts/      ← MOVED FROM /extracts/
│   │
│   └── techco/
│       └── (similar structure)
│
├── 📁 training/                           ← STAYS GLOBAL
│   └── sql_sources/
│       ├── train/
│       ├── val/
│       └── test/
│
├── 📁 results/                            ← STAYS GLOBAL
│   └── sql_sources/
│       └── test_results_history.json
│
├── 📁 feedback/                           ← STAYS GLOBAL
│   └── {timestamp}.json
│
├── 📁 backlog/                            ← STAYS GLOBAL
│   └── {item_id}.json
│
└── 📁 cache/                              ← STAYS GLOBAL
    ├── ground_truth_metrics.json
    └── ground_truth_metrics_timestamp.txt
```

---

## 🔀 API Endpoint Changes

### Endpoints That Need Changes

| Current Endpoint | New Endpoint | Reason |
|------------------|--------------|--------|
| `POST /api/upload-sources` | `POST /api/usecases/{usecase_id}/upload-sources` | Need usecase context |
| `POST /api/extract-dependencies` | `POST /api/usecases/{usecase_id}/extract-dependencies` | Need usecase context |
| `GET /api/extraction-history` | `GET /api/usecases/{usecase_id}/extractions` | List per usecase |
| `GET /api/extraction-session/{session_id}` | `GET /api/extractions/{session_id}` | Still works, but add usecase context |

### Endpoints That Stay the Same

| Endpoint | Reason |
|----------|--------|
| `POST /api/run-tests` | Global model testing |
| `GET /api/test-results-history` | Global results |
| `GET /api/ground-truth-metrics` | Global ground truth |
| `POST /api/feedback` | Global feedback |
| `POST /api/backlog` | Global backlog |

---

## 🎨 UI Page Changes

### Pages That Need Updates

| Page | Current Behavior | New Behavior |
|------|------------------|--------------|
| `/upload` | Global upload | Upload within usecase context |
| `/extract` | Global extraction | Extract within usecase context |
| `/history` | Flat list of all sessions | List grouped by usecase |

### Pages That Stay the Same

| Page | Reason |
|------|--------|
| `/` (home) | Training data overview (global) |
| `/run-tests` | Model testing (global) |
| `/test-results` | Test results analytics (global) |
| `/ground-truth` | Ground truth viewer (global) |
| `/model-comparison` | Model comparison (global) |
| `/feedback` | Feedback form (global) |
| `/product-backlog` | Feature requests (global) |

### New Pages Needed

| New Page | Purpose |
|----------|---------|
| `/customers` | List all customers |
| `/customers/{customer_id}` | Customer dashboard |
| `/customers/{customer_id}/business-units` | List BUs |
| `/usecases/{usecase_id}` | Usecase dashboard |
| `/usecases/{usecase_id}/upload` | Upload within usecase |
| `/usecases/{usecase_id}/extractions` | List extractions for usecase |
| `/usecases/{usecase_id}/extractions/{session_id}` | View extraction details |

---

## 📋 Migration Checklist

### Phase 1: Prepare Hierarchical Structure
- [ ] Create `customers/` directory in Volume
- [ ] Create default customer/BU/usecase for migration
- [ ] Add metadata.json files for hierarchy

### Phase 2: Migrate Existing Data
- [ ] Move `sessions/` files to `customers/.../usecases/.../sessions/`
- [ ] Move `inputs/` files to `customers/.../usecases/.../inputs/`
- [ ] Move `extracts/` files to `customers/.../usecases/.../extracts/`
- [ ] Update session JSON files with usecase context

### Phase 3: Update API
- [ ] Add new hierarchical endpoints
- [ ] Update session management functions
- [ ] Update file operations for hierarchical paths
- [ ] Maintain backward compatibility (feature flag)

### Phase 4: Update Frontend
- [ ] Add hierarchical sidebar
- [ ] Create customer/BU/usecase management pages
- [ ] Update upload/extract pages with usecase context
- [ ] Update history page to group by usecase

### Phase 5: Keep Global Features
- [ ] ✅ Training data stays at `/training/` (no change)
- [ ] ✅ Results stay at `/results/` (no change)
- [ ] ✅ Feedback stays at `/feedback/` (no change)
- [ ] ✅ Backlog stays at `/backlog/` (no change)
- [ ] ✅ Cache stays at `/cache/` (no change)

---

## 🎯 Key Insights

### What I Initially Missed

1. **Training data is global** - You're right, I should NOT move this to per-customer structure
2. **Test results are global** - Model evaluation is platform-wide
3. **Feedback/backlog are global** - Product feedback isn't customer-specific
4. **Cache is global** - Ground truth metrics cache is for training data

### What Actually Needs to Change

Only **3 folders** move to hierarchical structure:
- `sessions/` → per-usecase sessions
- `inputs/` → per-usecase uploaded files
- `extracts/` → per-usecase extraction results

Everything else **stays global** at the root level.

---

## 💡 Simplified Implementation

Since only 3 folders need to change, the implementation is MUCH simpler than my initial analysis suggested!

**Impact Revised:**
- ~~70% of codebase~~ → **30% of codebase**
- ~~4 weeks effort~~ → **2 weeks effort**
- Most of the backend stays unchanged (training, testing, feedback, backlog)

**The hierarchical structure only affects:**
- Upload workflow
- Extraction workflow  
- History/results viewing

**Everything else (testing, training, analytics) stays exactly as-is!**

---

**Questions?** Now that you see the complete mapping, does this hierarchical approach make sense? Should we proceed with this simplified version?

