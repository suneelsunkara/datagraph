# Metadata Storage Analysis: Lakebase vs File-Based

## Question: Why Lakebase? How does it link with Volume folders?

---

## Architecture Overview: Metadata vs Files

### Two Types of Storage Needed

```
┌─────────────────────────────────────────────────────────────┐
│                   HIERARCHICAL SYSTEM                        │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  1️⃣  METADATA (Small, Structured)                          │
│      - Customer info (name, created_at, etc.)               │
│      - BU info (name, customer_id, etc.)                    │
│      - Usecase info (name, description, tags)               │
│      - Extraction metadata (session_id, status, file_count) │
│                                                              │
│  2️⃣  FILES (Large, Unstructured)                           │
│      - Uploaded SQL files (.sql)                            │
│      - Uploaded images (.png, .jpg)                         │
│      - Extraction results (JSON with nodes/edges)           │
│      - Power BI files (.pbix, .json)                        │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

**Key Point:** Lakebase would ONLY store metadata (#1), NOT files (#2)

---

## Current Architecture (What You Already Have)

### Your Existing Setup
```
Unity Catalog Volume: /Volumes/{catalog}/{schema}/{volume}/

├── training/sql_sources/              # Training data
├── inputs/sql_sources/                # Uploaded files
├── extracts/sql_sources/              # Extraction results (JSON)
└── sessions/                          # Session metadata (JSON files)
    └── user_123_session_1700000001.json
```

### How Sessions Are Stored Today
**File:** `data/sessions/user_123_session_1700000001.json`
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

**This is metadata!** Currently stored as JSON files in Volume.

---

## Option 1: Lakebase (PostgreSQL) for Metadata

### What Is Lakebase?
- Databricks-managed PostgreSQL database
- Lives OUTSIDE Volumes (separate storage)
- SQL database for structured metadata
- Good for queries, joins, indexes

### Architecture with Lakebase
```
┌─────────────────────────────────────────────────────────────┐
│                      LAKEBASE (PostgreSQL)                   │
│              (Metadata Storage - Outside Volumes)            │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  TABLE customers:                                            │
│    customer_id | customer_name | created_at | ...           │
│    ────────────────────────────────────────────────          │
│    acme_corp   | Acme Corp     | 2025-11-01 | ...           │
│    techco      | TechCo        | 2025-11-15 | ...           │
│                                                              │
│  TABLE business_units:                                       │
│    bu_id       | bu_name       | customer_id | ...          │
│    ────────────────────────────────────────────────          │
│    sales_ops   | Sales Ops     | acme_corp   | ...          │
│    engineering | Engineering   | techco      | ...          │
│                                                              │
│  TABLE usecases:                                             │
│    usecase_id  | usecase_name  | bu_id       | description  │
│    ────────────────────────────────────────────────          │
│    crm_int     | CRM Integr... | sales_ops   | Extract ...  │
│    data_mig    | Data Migra... | engineering | Migrate ...  │
│                                                              │
│  TABLE extractions:                                          │
│    session_id  | usecase_id | status    | file_count | ... │
│    ────────────────────────────────────────────────          │
│    session_001 | crm_int    | completed | 5          | ... │
│    session_002 | crm_int    | completed | 3          | ... │
│    session_003 | data_mig   | failed    | 10         | ... │
│                                                              │
└─────────────────────────────────────────────────────────────┘
                              │
                              │ Links to files via paths
                              ▼
┌─────────────────────────────────────────────────────────────┐
│            UNITY CATALOG VOLUMES (File Storage)              │
│         /Volumes/{catalog}/{schema}/{volume}/                │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  customers/acme_corp/                                        │
│    business_units/sales_ops/                                 │
│      usecases/crm_int/                                       │
│        inputs/sql_sources/                                   │
│          session_001/                                        │
│            ├── salesforce_schema.sql   ← ACTUAL FILES       │
│            └── dynamics_schema.sql                           │
│          session_002/                                        │
│            └── updated_schema.sql                            │
│        extracts/sql_sources/                                 │
│          ├── session_001_extraction.json  ← RESULTS         │
│          └── session_002_extraction.json                     │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

### How They Link

**Lakebase stores POINTERS to Volume files:**

```sql
-- In Lakebase extractions table:
INSERT INTO extractions (
    session_id,
    usecase_id,
    status,
    file_count,
    -- Path to files in Volume:
    input_path = '/Volumes/catalog/schema/volume/customers/acme_corp/business_units/sales_ops/usecases/crm_int/inputs/sql_sources/session_001',
    result_file_path = '/Volumes/catalog/schema/volume/customers/acme_corp/business_units/sales_ops/usecases/crm_int/extracts/sql_sources/session_001_extraction.json'
);
```

**When you query:**
```python
# 1. Query Lakebase for metadata
extraction = db.query("SELECT * FROM extractions WHERE session_id = 'session_001'")
# Returns: { session_id, usecase_id, status, result_file_path, ... }

# 2. Use path from Lakebase to read actual file from Volume
result_file_path = extraction['result_file_path']
# '/Volumes/.../session_001_extraction.json'

results = fops.read_json_file(result_file_path)
# Returns: { nodes: [...], edges: [...] }
```

### Pros of Lakebase
✅ **Fast queries:** Complex queries with JOINs
```sql
-- Find all failed extractions for a customer
SELECT e.session_id, u.usecase_name, e.created_at
FROM extractions e
JOIN usecases u ON e.usecase_id = u.usecase_id
JOIN business_units b ON u.bu_id = b.bu_id
WHERE b.customer_id = 'acme_corp' AND e.status = 'failed';
```

✅ **Relational integrity:** Foreign keys ensure consistency
```sql
-- Can't delete a customer if it has BUs (CASCADE delete)
DELETE FROM customers WHERE customer_id = 'acme_corp';
-- Error: Foreign key constraint
```

✅ **Indexing:** Fast lookups
```sql
-- Indexed queries are fast
SELECT * FROM extractions WHERE usecase_id = 'crm_int';
```

✅ **Transactions:** Atomic operations
```python
with db.transaction():
    create_customer(...)
    create_bu(...)
    create_usecase(...)
# All or nothing - no partial data
```

✅ **Analytics:** Easy aggregations
```sql
-- How many extractions per usecase?
SELECT usecase_id, COUNT(*) as extraction_count
FROM extractions
GROUP BY usecase_id;
```

### Cons of Lakebase
❌ **New dependency:** Another service to manage  
❌ **Complexity:** Need to manage DB connections  
❌ **Connection pooling:** Manage connection limits  
❌ **Schema migrations:** Need migration scripts for schema changes  
❌ **Backup:** Separate backup strategy for database  
❌ **Cost:** Additional resource (though minimal)  

---

## Option 2: File-Based Metadata (Stay in Volumes)

### Architecture with File-Based Metadata
```
┌─────────────────────────────────────────────────────────────┐
│            UNITY CATALOG VOLUMES (Everything)                │
│         /Volumes/{catalog}/{schema}/{volume}/                │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  customers/                                                  │
│    acme_corp/                                                │
│      metadata.json  ← Customer metadata                     │
│      business_units/                                         │
│        sales_ops/                                            │
│          metadata.json  ← BU metadata                       │
│          usecases/                                           │
│            crm_int/                                          │
│              metadata.json  ← Usecase metadata              │
│              sessions/                                       │
│                session_001.json  ← Extraction metadata      │
│                session_002.json                              │
│              inputs/sql_sources/                             │
│                session_001/                                  │
│                  salesforce_schema.sql  ← Actual files      │
│                  dynamics_schema.sql                         │
│              extracts/sql_sources/                           │
│                session_001_extraction.json  ← Results       │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

### Example Metadata Files

**File:** `customers/acme_corp/metadata.json`
```json
{
  "customer_id": "acme_corp",
  "customer_name": "Acme Corp",
  "created_at": "2025-11-01T10:00:00Z",
  "created_by": "admin_user",
  "active": true,
  "business_units": ["sales_ops", "marketing"],
  "metadata": {
    "industry": "Technology",
    "region": "North America"
  }
}
```

**File:** `customers/acme_corp/business_units/sales_ops/metadata.json`
```json
{
  "bu_id": "sales_ops",
  "bu_name": "Sales Operations",
  "customer_id": "acme_corp",
  "created_at": "2025-11-02T14:30:00Z",
  "created_by": "customer_admin",
  "active": true,
  "usecases": ["crm_int", "sales_forecast"],
  "metadata": {}
}
```

**File:** `customers/acme_corp/business_units/sales_ops/usecases/crm_int/metadata.json`
```json
{
  "usecase_id": "crm_int",
  "usecase_name": "CRM Integration",
  "usecase_description": "Extract dependencies from Salesforce and Dynamics 365 schemas",
  "bu_id": "sales_ops",
  "customer_id": "acme_corp",
  "created_at": "2025-11-05T09:00:00Z",
  "created_by": "user_123",
  "active": true,
  "tags": ["crm", "salesforce", "dynamics", "priority:high"],
  "extraction_count": 15,
  "last_extraction": "2025-11-20T09:15:00Z",
  "sessions": ["session_001", "session_002", "..."],
  "metadata": {}
}
```

**File:** `customers/acme_corp/.../usecases/crm_int/sessions/session_001.json`
```json
{
  "session_id": "session_001",
  "usecase_id": "crm_int",
  "bu_id": "sales_ops",
  "customer_id": "acme_corp",
  "source_type": "sql_sources",
  "status": "completed",
  "created_at": "2025-11-20T09:15:00Z",
  "created_by": "user_123",
  "file_count": 2,
  "files": ["salesforce_schema.sql", "dynamics_schema.sql"],
  "input_path": "../inputs/sql_sources/session_001/",
  "result_file_path": "../extracts/sql_sources/session_001_extraction.json",
  "node_count": 150,
  "edge_count": 220,
  "metadata": {}
}
```

### How It Works

**Creating a new extraction:**
```python
# 1. Load usecase metadata to get context
usecase_path = fops.get_full_path(
    "customers", "acme_corp",
    "business_units", "sales_ops",
    "usecases", "crm_int"
)
usecase = fops.read_json_file(f"{usecase_path}/metadata.json")

# 2. Create session
session_id = generate_session_id()
session_data = {
    "session_id": session_id,
    "usecase_id": usecase["usecase_id"],
    "bu_id": usecase["bu_id"],
    "customer_id": usecase["customer_id"],
    "status": "uploading",
    "created_at": datetime.now().isoformat(),
    # ...
}

# 3. Save session metadata
sessions_path = f"{usecase_path}/sessions"
fops.ensure_directory_exists(sessions_path)
fops.write_json_file(f"{sessions_path}/{session_id}.json", session_data)

# 4. Update usecase metadata (increment extraction count)
usecase["extraction_count"] += 1
usecase["sessions"].append(session_id)
usecase["last_extraction"] = datetime.now().isoformat()
fops.write_json_file(f"{usecase_path}/metadata.json", usecase)
```

**Listing extractions for a usecase:**
```python
# 1. List all session files
sessions_path = fops.get_full_path(
    "customers", "acme_corp",
    "business_units", "sales_ops",
    "usecases", "crm_int",
    "sessions"
)
session_files = fops.list_directory(sessions_path)

# 2. Read each session metadata
extractions = []
for session_file in session_files:
    if session_file.endswith(".json"):
        session_data = fops.read_json_file(f"{sessions_path}/{session_file}")
        extractions.append(session_data)

# 3. Sort by date
extractions.sort(key=lambda x: x["created_at"], reverse=True)

return extractions
```

**Getting hierarchy for navigation:**
```python
def get_hierarchy():
    """Build customer -> BU -> usecase tree"""
    customers_path = fops.get_full_path("customers")
    customer_dirs = fops.list_directory(customers_path)
    
    hierarchy = []
    for customer_id in customer_dirs:
        # Read customer metadata
        customer_data = fops.read_json_file(
            f"{customers_path}/{customer_id}/metadata.json"
        )
        
        # Get BUs
        bus_path = f"{customers_path}/{customer_id}/business_units"
        bu_dirs = fops.list_directory(bus_path)
        
        business_units = []
        for bu_id in bu_dirs:
            # Read BU metadata
            bu_data = fops.read_json_file(
                f"{bus_path}/{bu_id}/metadata.json"
            )
            
            # Get usecases
            usecases_path = f"{bus_path}/{bu_id}/usecases"
            usecase_dirs = fops.list_directory(usecases_path)
            
            usecases = []
            for usecase_id in usecase_dirs:
                # Read usecase metadata
                usecase_data = fops.read_json_file(
                    f"{usecases_path}/{usecase_id}/metadata.json"
                )
                usecases.append(usecase_data)
            
            bu_data["usecases"] = usecases
            business_units.append(bu_data)
        
        customer_data["business_units"] = business_units
        hierarchy.append(customer_data)
    
    return hierarchy
```

### Pros of File-Based
✅ **Simple:** No new dependencies  
✅ **Consistent:** Same storage as everything else (Volumes)  
✅ **Self-contained:** Metadata lives with files  
✅ **Easy backup:** One Volume backup includes everything  
✅ **No connection management:** Just file operations  
✅ **Portable:** Easy to move/copy entire customer folders  
✅ **Visual:** Can explore structure with file browser  

### Cons of File-Based
❌ **Slower queries:** Need to read multiple files for complex queries  
❌ **No JOINs:** Can't do SQL-style queries  
❌ **No transactions:** Risk of partial updates  
❌ **Manual indexes:** Need to maintain summary files for fast lookups  
❌ **File locking:** Risk of concurrent writes (though rare in your use case)  
❌ **No referential integrity:** Can't enforce foreign key constraints  

---

## Performance Comparison

### Query: "Get all extractions for usecase crm_int"

**Lakebase:**
```python
# Single query, very fast
extractions = db.query("""
    SELECT * FROM extractions 
    WHERE usecase_id = 'crm_int'
    ORDER BY created_at DESC
""")
# Time: ~10-50ms
```

**File-Based:**
```python
# List directory + read N files
sessions_path = "customers/acme_corp/.../crm_int/sessions/"
files = fops.list_directory(sessions_path)  # ~10ms
extractions = []
for f in files:
    data = fops.read_json_file(f)  # ~5-10ms per file
    extractions.append(data)
# Time: ~100-500ms for 15 sessions
```

### Query: "Get all failed extractions across all customers"

**Lakebase:**
```python
# Single indexed query
failed = db.query("""
    SELECT e.*, u.usecase_name, c.customer_name
    FROM extractions e
    JOIN usecases u ON e.usecase_id = u.usecase_id
    JOIN business_units b ON u.bu_id = b.bu_id
    JOIN customers c ON b.customer_id = c.customer_id
    WHERE e.status = 'failed'
""")
# Time: ~50-200ms (with indexes)
```

**File-Based:**
```python
# Must traverse entire directory tree
customers = fops.list_directory("customers/")
failed = []
for customer in customers:
    for bu in list_bus(customer):
        for usecase in list_usecases(bu):
            sessions = list_sessions(usecase)
            for session in sessions:
                data = read_session(session)
                if data["status"] == "failed":
                    failed.append(data)
# Time: ~2-10 seconds (depending on size)
```

### Query: "Load hierarchy for sidebar (3 customers, 5 BUs, 20 usecases)"

**Lakebase:**
```python
# Complex JOIN query
hierarchy = db.query("""
    SELECT c.*, b.*, u.*
    FROM customers c
    LEFT JOIN business_units b ON c.customer_id = b.customer_id
    LEFT JOIN usecases u ON b.bu_id = u.bu_id
    WHERE c.active = true
""")
# Time: ~100-300ms
```

**File-Based:**
```python
# Traverse tree, read metadata files
hierarchy = []
for customer in list_customers():
    customer_data = read_metadata(customer)  # 1 file
    for bu in list_bus(customer):
        bu_data = read_metadata(bu)  # 1 file per BU
        for usecase in list_usecases(bu):
            usecase_data = read_metadata(usecase)  # 1 file per usecase
# Time: ~500ms-1s (28 file reads: 3 + 5 + 20)
```

---

## Optimization Strategies for File-Based

### 1. Index Files (Recommended)
**Create summary/index files for fast queries:**

**File:** `customers/acme_corp/_index.json`
```json
{
  "customer_id": "acme_corp",
  "customer_name": "Acme Corp",
  "bu_count": 2,
  "usecase_count": 5,
  "extraction_count": 48,
  "last_updated": "2025-11-20T09:15:00Z",
  "business_units": {
    "sales_ops": {
      "bu_name": "Sales Operations",
      "usecase_count": 3,
      "extraction_count": 35
    },
    "marketing": {
      "bu_name": "Marketing",
      "usecase_count": 2,
      "extraction_count": 13
    }
  }
}
```

**File:** `customers/_global_index.json`
```json
{
  "total_customers": 3,
  "total_bus": 7,
  "total_usecases": 25,
  "total_extractions": 142,
  "customers": [
    {
      "customer_id": "acme_corp",
      "customer_name": "Acme Corp",
      "extraction_count": 48
    },
    {
      "customer_id": "techco",
      "customer_name": "TechCo Industries",
      "extraction_count": 62
    }
  ],
  "last_updated": "2025-11-20T09:15:00Z"
}
```

**Usage:**
```python
# Fast sidebar load - just read one index file
global_index = fops.read_json_file("customers/_global_index.json")
# Returns: All customers with counts in one read (~10ms)

# Then load details on-demand when user expands
```

### 2. Caching
```python
# In-memory cache for frequently accessed metadata
metadata_cache = {}

def get_usecase_metadata(usecase_id, cache_ttl=300):
    """Get usecase metadata with caching"""
    cache_key = f"usecase:{usecase_id}"
    
    # Check cache
    if cache_key in metadata_cache:
        cached_data, cached_time = metadata_cache[cache_key]
        if time.time() - cached_time < cache_ttl:
            return cached_data
    
    # Cache miss - read from file
    usecase_path = find_usecase_path(usecase_id)
    metadata = fops.read_json_file(f"{usecase_path}/metadata.json")
    
    # Update cache
    metadata_cache[cache_key] = (metadata, time.time())
    
    return metadata
```

### 3. Lazy Loading
```python
# Don't load full hierarchy upfront
# Load level-by-level as user navigates

@app.get("/api/hierarchy/customers")
def get_customers():
    """Just return customer list (fast)"""
    customers_path = fops.get_full_path("customers")
    customer_dirs = fops.list_directory(customers_path)
    return [
        fops.read_json_file(f"{customers_path}/{c}/metadata.json")
        for c in customer_dirs
    ]

@app.get("/api/hierarchy/customers/{customer_id}/business-units")
def get_business_units(customer_id: str):
    """Load BUs only when customer is expanded"""
    bus_path = fops.get_full_path("customers", customer_id, "business_units")
    bu_dirs = fops.list_directory(bus_path)
    return [
        fops.read_json_file(f"{bus_path}/{bu}/metadata.json")
        for bu in bu_dirs
    ]

# Similar for usecases...
```

---

## Recommendation for YOUR Use Case

### Analysis of Your Scenario

**Your Characteristics:**
- Multi-customer deployment (3-10 customers, not 1000)
- Each customer has 2-5 BUs
- Each BU has 3-10 usecases
- Each usecase has 10-100 extractions
- **Total scale:** ~500-2000 extractions across all customers

**Query Patterns:**
- Users navigate hierarchy (customer → BU → usecase) ← **Frequent**
- List extractions for a usecase ← **Frequent**
- View single extraction details ← **Frequent**
- Search across all usecases ← **Rare**
- Analytics queries (aggregations) ← **Occasional (admin only)**

**Infrastructure:**
- Already using Unity Catalog Volumes for everything
- Already have file operations module (`file_operations.py`)
- Backend is FastAPI (good for file operations)

### 🎯 Recommendation: **File-Based with Index Files**

**Why:**
1. ✅ **Simplicity:** No new dependencies, consistent with current architecture
2. ✅ **Your scale is manageable:** 500-2000 extractions is not "big data"
3. ✅ **Query patterns favor file-based:** Most queries are hierarchical navigation (natural for folders)
4. ✅ **Self-contained:** Metadata lives with files (easier to understand, debug, backup)
5. ✅ **Portability:** Easy to copy entire customer folder to another environment

**With optimizations:**
- Use index files for fast sidebar loading
- Cache frequently accessed metadata
- Lazy-load hierarchy levels on-demand

**Performance with optimization:**
- Sidebar load: ~50-100ms (read 1 global index file)
- List extractions: ~100-300ms (read usecase metadata + list sessions)
- View extraction: ~50ms (read 1 session file + 1 result file)
- Admin analytics: ~1-3s (acceptable for admin-only feature)

### When to Switch to Lakebase

**Consider Lakebase if:**
- Scale grows to 10,000+ extractions
- Need complex cross-customer analytics in real-time
- Build a search feature that queries across all content
- Multiple concurrent writers (race conditions on files)
- Need ACID transactions

**But even then:** File-based with good indexing can handle 10,000+ extractions fine

---

## Implementation Recommendation

### Phase 1: File-Based Metadata (Start Here)
```python
# api/metadata_manager.py (NEW)

def create_customer(customer_id: str, customer_name: str, created_by: str):
    """Create customer with metadata file"""
    customer_path = fops.get_full_path("customers", customer_id)
    fops.ensure_directory_exists(customer_path)
    
    metadata = {
        "customer_id": customer_id,
        "customer_name": customer_name,
        "created_at": datetime.now().isoformat(),
        "created_by": created_by,
        "active": True,
        "business_units": [],
        "metadata": {}
    }
    
    fops.write_json_file(f"{customer_path}/metadata.json", metadata)
    
    # Update global index
    update_global_index()
    
    return metadata

def get_hierarchy():
    """Fast hierarchy load using index files"""
    # Read global index (1 file read)
    global_index_path = fops.get_full_path("customers", "_global_index.json")
    
    if fops.file_exists(global_index_path):
        return fops.read_json_file(global_index_path)
    
    # Fallback: Build hierarchy from scratch (slower)
    return build_hierarchy_from_files()

def list_extractions(usecase_id: str):
    """List all extractions for usecase"""
    # 1. Find usecase path
    usecase_path = find_usecase_path(usecase_id)
    
    # 2. Read usecase metadata (has summary)
    usecase_metadata = fops.read_json_file(f"{usecase_path}/metadata.json")
    
    # 3. List session files
    sessions_path = f"{usecase_path}/sessions"
    session_files = fops.list_directory(sessions_path)
    
    # 4. Read each session (can optimize with pagination)
    extractions = []
    for session_file in session_files:
        if session_file.endswith(".json"):
            session_data = fops.read_json_file(f"{sessions_path}/{session_file}")
            extractions.append(session_data)
    
    return sorted(extractions, key=lambda x: x["created_at"], reverse=True)
```

### Phase 2: Add Caching (If Needed)
```python
# api/cache.py (NEW)
from functools import lru_cache
import time

# Simple in-memory cache
_metadata_cache = {}

def get_cached_metadata(cache_key: str, load_fn, ttl: int = 300):
    """Generic caching for metadata"""
    if cache_key in _metadata_cache:
        data, timestamp = _metadata_cache[cache_key]
        if time.time() - timestamp < ttl:
            return data
    
    # Load fresh data
    data = load_fn()
    _metadata_cache[cache_key] = (data, time.time())
    return data

def get_usecase_metadata_cached(usecase_id: str):
    """Cached usecase metadata"""
    return get_cached_metadata(
        f"usecase:{usecase_id}",
        lambda: load_usecase_metadata(usecase_id),
        ttl=300  # 5 minutes
    )
```

### Phase 3: Monitor and Optimize
- Add timing logs to see which operations are slow
- Optimize slow queries with better indexes
- Only switch to Lakebase if file-based becomes bottleneck

---

## Comparison Table

| Feature | Lakebase | File-Based + Indexes | Winner |
|---------|----------|---------------------|---------|
| **Setup complexity** | Medium | Low | 📁 File-Based |
| **Maintenance** | Medium | Low | 📁 File-Based |
| **Dependencies** | +1 (PostgreSQL) | None | 📁 File-Based |
| **Simple queries** | Fast (10-50ms) | Fast (50-100ms) | 🤝 Tie |
| **Complex queries** | Very Fast (50-200ms) | Slow (1-3s) | 🗄️ Lakebase |
| **Hierarchical navigation** | Fast | Fast (with indexes) | 🤝 Tie |
| **Scale (< 5K extractions)** | Excellent | Good | 🤝 Tie |
| **Scale (> 10K extractions)** | Excellent | Adequate | 🗄️ Lakebase |
| **Backup/restore** | Separate process | Included in Volume | 📁 File-Based |
| **Portability** | Complex | Simple (copy folder) | 📁 File-Based |
| **ACID transactions** | Yes | No | 🗄️ Lakebase |
| **For your use case** | Overkill | Perfect fit | 📁 **File-Based** |

---

## Final Answer

### Use File-Based Metadata with Index Files

**Recommendation:** Start with file-based metadata because:
1. Your scale (500-2000 extractions) doesn't need a database
2. Consistent with current architecture (everything in Volumes)
3. Simpler to implement and maintain
4. Query patterns favor hierarchical file structure
5. Can always migrate to Lakebase later if needed

**Implementation:**
- Store metadata as JSON files alongside data
- Use index files for fast sidebar loading
- Add caching for frequently accessed metadata
- Lazy-load hierarchy levels on-demand

**Performance targets:**
- Sidebar load: < 200ms ✅ Achievable with index files
- List extractions: < 500ms ✅ Achievable
- View extraction: < 100ms ✅ Easy

**When to reconsider:**
- Scale grows to 10,000+ extractions
- Need real-time cross-customer analytics
- Need complex search across all content

---

**Questions?** Let me know if you want me to implement the file-based metadata system!

