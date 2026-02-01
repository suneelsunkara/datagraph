# Implementation Plan: Hierarchical Multi-Tenant Architecture

**Based on:** Complete analysis of Customer→BU→Usecase structure with SQL+PowerBI+Vision sources at scale

---

## 🎯 Executive Summary

### What We're Building
Transform flat user-based structure into hierarchical multi-tenant architecture:
- **Hierarchy:** Customer → Business Unit → Usecase → Extractions
- **Sources:** SQL, Power BI, Vision (all three types)
- **Architecture:** Hybrid (Lakebase metadata + Volumes files)
- **Scale:** Designed for 100+ customers, 350,000+ extractions, 3.7+ TB

### Why Hybrid Architecture
- **Lakebase (700 MB):** Fast queries across customers (100ms vs 58 minutes)
- **Volumes (3.7 TB):** Efficient file storage (especially 2.5 TB of Power BI files)
- **Cost:** $146/month (vs $95 Volumes-only with poor UX, or $2,800 all-Lakebase)

### Timeline
- **Total Duration:** 8-10 weeks
- **Team:** 2 developers (1 backend + 1 frontend) or 3 months for 1 developer
- **Go-Live:** Phased rollout with backward compatibility

---

## 📋 Implementation Phases

```
Phase 1: Database Setup (Week 1)
Phase 2: Backend API Foundation (Weeks 2-3)
Phase 3: File Migration Strategy (Week 4)
Phase 4: Frontend Core Components (Weeks 5-6)
Phase 5: Frontend Pages (Weeks 7-8)
Phase 6: Testing & Migration (Weeks 9-10)
Phase 7: Production Rollout (Week 11+)
```

---

## 📅 PHASE 1: Database Setup (Week 1)

**Goal:** Set up Lakebase schema for hierarchical metadata

### 1.1 Provision Lakebase Instance

**Tasks:**
- [ ] Create Lakebase instance in Databricks workspace
- [ ] Configure connection from Databricks Apps
- [ ] Set up connection pooling (max 20 connections)
- [ ] Test connectivity from API

**Files:**
```
api/database.py (NEW)
api/.env (update with DB credentials)
```

**Code:**
```python
# api/database.py
import os
import psycopg
from psycopg.pool import ConnectionPool

# Lakebase connection details
LAKEBASE_HOST = os.getenv("LAKEBASE_HOST")
LAKEBASE_DATABASE = os.getenv("LAKEBASE_DATABASE")
LAKEBASE_USER = os.getenv("LAKEBASE_USER")
LAKEBASE_PASSWORD = os.getenv("LAKEBASE_PASSWORD")

# Connection pool (reuse connections)
db_pool = ConnectionPool(
    f"host={LAKEBASE_HOST} dbname={LAKEBASE_DATABASE} user={LAKEBASE_USER} password={LAKEBASE_PASSWORD}",
    min_size=2,
    max_size=20
)

def get_db_connection():
    """Get a connection from the pool"""
    return db_pool.connection()
```

**Testing:**
```python
# Test connection
with get_db_connection() as conn:
    with conn.cursor() as cur:
        cur.execute("SELECT version();")
        print(cur.fetchone())
```

**Time:** 1 day

---

### 1.2 Create Database Schema

**Tasks:**
- [ ] Create tables: customers, business_units, usecases, extractions
- [ ] Create indexes for fast queries
- [ ] Add foreign key constraints
- [ ] Set up audit triggers (optional)

**Files:**
```
api/schema.sql (NEW)
api/scripts/init_database.py (NEW)
```

**Schema:**
```sql
-- api/schema.sql

-- Customers table
CREATE TABLE IF NOT EXISTS customers (
    customer_id VARCHAR(255) PRIMARY KEY,
    customer_name VARCHAR(255) NOT NULL UNIQUE,
    industry VARCHAR(100),
    region VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_by VARCHAR(255) NOT NULL,
    active BOOLEAN DEFAULT TRUE,
    metadata JSONB,
    CONSTRAINT customers_name_not_empty CHECK (LENGTH(customer_name) > 0)
);

CREATE INDEX idx_customer_name ON customers(customer_name);
CREATE INDEX idx_customer_active ON customers(active);

-- Business Units table
CREATE TABLE IF NOT EXISTS business_units (
    bu_id VARCHAR(255) PRIMARY KEY,
    bu_name VARCHAR(255) NOT NULL,
    customer_id VARCHAR(255) NOT NULL REFERENCES customers(customer_id) ON DELETE CASCADE,
    description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_by VARCHAR(255) NOT NULL,
    active BOOLEAN DEFAULT TRUE,
    metadata JSONB,
    CONSTRAINT bu_name_not_empty CHECK (LENGTH(bu_name) > 0),
    CONSTRAINT bu_unique_per_customer UNIQUE (customer_id, bu_name)
);

CREATE INDEX idx_bu_customer ON business_units(customer_id);
CREATE INDEX idx_bu_name ON business_units(bu_name);
CREATE INDEX idx_bu_active ON business_units(active);

-- Usecases table
CREATE TABLE IF NOT EXISTS usecases (
    usecase_id VARCHAR(255) PRIMARY KEY,
    usecase_name VARCHAR(255) NOT NULL,
    usecase_description TEXT,
    bu_id VARCHAR(255) NOT NULL REFERENCES business_units(bu_id) ON DELETE CASCADE,
    customer_id VARCHAR(255) NOT NULL REFERENCES customers(customer_id) ON DELETE CASCADE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_by VARCHAR(255) NOT NULL,
    active BOOLEAN DEFAULT TRUE,
    tags TEXT[],
    expected_sources TEXT[],  -- ['sql_sources', 'non_sql_sources', 'image_sources']
    metadata JSONB,
    CONSTRAINT usecase_name_not_empty CHECK (LENGTH(usecase_name) > 0),
    CONSTRAINT usecase_unique_per_bu UNIQUE (bu_id, usecase_name)
);

CREATE INDEX idx_usecase_bu ON usecases(bu_id);
CREATE INDEX idx_usecase_customer ON usecases(customer_id);
CREATE INDEX idx_usecase_name ON usecases(usecase_name);
CREATE INDEX idx_usecase_active ON usecases(active);
CREATE INDEX idx_usecase_tags ON usecases USING GIN(tags);

-- Extractions metadata table (POINTERS to Volume files, NOT the files themselves!)
CREATE TABLE IF NOT EXISTS extractions (
    session_id VARCHAR(255) PRIMARY KEY,
    usecase_id VARCHAR(255) NOT NULL REFERENCES usecases(usecase_id) ON DELETE CASCADE,
    bu_id VARCHAR(255) NOT NULL,
    customer_id VARCHAR(255) NOT NULL,
    
    -- Source type
    source_type VARCHAR(50) NOT NULL,  -- 'sql_sources', 'non_sql_sources', 'image_sources'
    
    -- Status
    status VARCHAR(50) NOT NULL,  -- 'uploading', 'processing', 'completed', 'failed'
    
    -- Timestamps
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP,
    
    -- User
    created_by VARCHAR(255) NOT NULL,
    
    -- File metadata
    file_count INTEGER DEFAULT 0,
    file_size_mb DECIMAL(10,2),
    files JSONB,  -- Array of file names
    
    -- Extraction results metadata
    node_count INTEGER,
    edge_count INTEGER,
    source_product VARCHAR(100),  -- Oracle, PostgreSQL, Power BI, etc.
    
    -- Model info
    model_name VARCHAR(255),
    strategy VARCHAR(50),
    processing_time_seconds DECIMAL(10,2),
    
    -- POINTERS to Volume files (NOT the content!)
    input_path VARCHAR(500),         -- Path to uploaded files in Volume
    result_file_path VARCHAR(500),   -- Path to extraction result JSON in Volume
    
    -- Additional metadata
    metadata JSONB,
    
    CONSTRAINT valid_source_type CHECK (source_type IN ('sql_sources', 'non_sql_sources', 'image_sources')),
    CONSTRAINT valid_status CHECK (status IN ('uploading', 'processing', 'completed', 'failed'))
);

-- Critical indexes for fast queries
CREATE INDEX idx_extraction_usecase ON extractions(usecase_id);
CREATE INDEX idx_extraction_bu ON extractions(bu_id);
CREATE INDEX idx_extraction_customer ON extractions(customer_id);
CREATE INDEX idx_extraction_source_type ON extractions(source_type);
CREATE INDEX idx_extraction_status ON extractions(status);
CREATE INDEX idx_extraction_created_at ON extractions(created_at DESC);
CREATE INDEX idx_extraction_created_by ON extractions(created_by);

-- Composite indexes for common queries
CREATE INDEX idx_extraction_usecase_source ON extractions(usecase_id, source_type);
CREATE INDEX idx_extraction_customer_source ON extractions(customer_id, source_type);
CREATE INDEX idx_extraction_status_created ON extractions(status, created_at DESC);

-- User roles and permissions
CREATE TABLE IF NOT EXISTS user_roles (
    user_id VARCHAR(255) NOT NULL,
    role VARCHAR(100) NOT NULL,  -- 'admin', 'customer_admin', 'bu_admin', 'contributor', 'viewer'
    resource_type VARCHAR(50) NOT NULL,  -- 'customer', 'bu', 'usecase'
    resource_id VARCHAR(255) NOT NULL,
    permissions TEXT[] NOT NULL,  -- ['read', 'write', 'admin', 'delete']
    granted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    granted_by VARCHAR(255) NOT NULL,
    PRIMARY KEY (user_id, resource_type, resource_id)
);

CREATE INDEX idx_user_roles_user ON user_roles(user_id);
CREATE INDEX idx_user_roles_resource ON user_roles(resource_type, resource_id);

-- Activity log (optional but recommended)
CREATE TABLE IF NOT EXISTS activity_log (
    log_id SERIAL PRIMARY KEY,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    user_id VARCHAR(255) NOT NULL,
    action VARCHAR(100) NOT NULL,  -- 'create', 'update', 'delete', 'upload', 'extract'
    resource_type VARCHAR(50) NOT NULL,
    resource_id VARCHAR(255) NOT NULL,
    details JSONB
);

CREATE INDEX idx_activity_user ON activity_log(user_id);
CREATE INDEX idx_activity_timestamp ON activity_log(timestamp DESC);
CREATE INDEX idx_activity_resource ON activity_log(resource_type, resource_id);
```

**Migration Script:**
```python
# api/scripts/init_database.py
import os
import psycopg
from pathlib import Path

def init_database():
    """Initialize database schema"""
    # Read schema file
    schema_path = Path(__file__).parent.parent / "schema.sql"
    with open(schema_path) as f:
        schema_sql = f.read()
    
    # Connect and execute
    conn_string = f"host={os.getenv('LAKEBASE_HOST')} dbname={os.getenv('LAKEBASE_DATABASE')} user={os.getenv('LAKEBASE_USER')} password={os.getenv('LAKEBASE_PASSWORD')}"
    
    with psycopg.connect(conn_string) as conn:
        with conn.cursor() as cur:
            cur.execute(schema_sql)
        conn.commit()
    
    print("✅ Database schema created successfully")

if __name__ == "__main__":
    init_database()
```

**Run:**
```bash
cd api
python scripts/init_database.py
```

**Testing:**
```python
# Verify tables
with get_db_connection() as conn:
    with conn.cursor() as cur:
        cur.execute("""
            SELECT table_name FROM information_schema.tables 
            WHERE table_schema = 'public'
        """)
        tables = cur.fetchall()
        print("Tables created:", tables)
```

**Time:** 2 days

---

### 1.3 Create Database Access Layer

**Tasks:**
- [ ] Create customer CRUD functions
- [ ] Create BU CRUD functions
- [ ] Create usecase CRUD functions
- [ ] Create extraction metadata functions
- [ ] Add transaction support
- [ ] Add error handling

**Files:**
```
api/db_operations.py (NEW)
```

**Code:**
```python
# api/db_operations.py
from typing import List, Dict, Optional
from datetime import datetime
import psycopg
from .database import get_db_connection

# ============================================================================
# CUSTOMERS
# ============================================================================

def create_customer(customer_id: str, customer_name: str, created_by: str, 
                   industry: str = None, region: str = None, metadata: dict = None) -> Dict:
    """Create a new customer"""
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                INSERT INTO customers (customer_id, customer_name, industry, region, created_by, metadata)
                VALUES (%s, %s, %s, %s, %s, %s)
                RETURNING customer_id, customer_name, created_at
            """, (customer_id, customer_name, industry, region, created_by, metadata))
            result = cur.fetchone()
        conn.commit()
    
    return {
        "customer_id": result[0],
        "customer_name": result[1],
        "created_at": result[2].isoformat()
    }

def get_customer(customer_id: str) -> Optional[Dict]:
    """Get customer by ID"""
    with get_db_connection() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute("""
                SELECT * FROM customers WHERE customer_id = %s
            """, (customer_id,))
            return cur.fetchone()

def list_customers(active_only: bool = True) -> List[Dict]:
    """List all customers"""
    with get_db_connection() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            if active_only:
                cur.execute("SELECT * FROM customers WHERE active = TRUE ORDER BY customer_name")
            else:
                cur.execute("SELECT * FROM customers ORDER BY customer_name")
            return cur.fetchall()

# ============================================================================
# BUSINESS UNITS
# ============================================================================

def create_business_unit(bu_id: str, bu_name: str, customer_id: str, 
                        created_by: str, description: str = None, metadata: dict = None) -> Dict:
    """Create a new business unit"""
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                INSERT INTO business_units (bu_id, bu_name, customer_id, description, created_by, metadata)
                VALUES (%s, %s, %s, %s, %s, %s)
                RETURNING bu_id, bu_name, created_at
            """, (bu_id, bu_name, customer_id, description, created_by, metadata))
            result = cur.fetchone()
        conn.commit()
    
    return {
        "bu_id": result[0],
        "bu_name": result[1],
        "created_at": result[2].isoformat()
    }

def list_business_units(customer_id: str, active_only: bool = True) -> List[Dict]:
    """List BUs for a customer"""
    with get_db_connection() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            if active_only:
                cur.execute("""
                    SELECT * FROM business_units 
                    WHERE customer_id = %s AND active = TRUE 
                    ORDER BY bu_name
                """, (customer_id,))
            else:
                cur.execute("""
                    SELECT * FROM business_units 
                    WHERE customer_id = %s 
                    ORDER BY bu_name
                """, (customer_id,))
            return cur.fetchall()

# ============================================================================
# USECASES
# ============================================================================

def create_usecase(usecase_id: str, usecase_name: str, bu_id: str, customer_id: str,
                  created_by: str, description: str = None, tags: List[str] = None,
                  expected_sources: List[str] = None, metadata: dict = None) -> Dict:
    """Create a new usecase"""
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                INSERT INTO usecases 
                (usecase_id, usecase_name, usecase_description, bu_id, customer_id, created_by, tags, expected_sources, metadata)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                RETURNING usecase_id, usecase_name, created_at
            """, (usecase_id, usecase_name, description, bu_id, customer_id, created_by, tags, expected_sources, metadata))
            result = cur.fetchone()
        conn.commit()
    
    return {
        "usecase_id": result[0],
        "usecase_name": result[1],
        "created_at": result[2].isoformat()
    }

def get_usecase(usecase_id: str) -> Optional[Dict]:
    """Get usecase by ID with full context"""
    with get_db_connection() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute("""
                SELECT 
                    u.*,
                    b.bu_name,
                    c.customer_name,
                    (SELECT COUNT(*) FROM extractions WHERE usecase_id = u.usecase_id) as extraction_count
                FROM usecases u
                JOIN business_units b ON u.bu_id = b.bu_id
                JOIN customers c ON u.customer_id = c.customer_id
                WHERE u.usecase_id = %s
            """, (usecase_id,))
            return cur.fetchone()

def list_usecases(bu_id: str = None, customer_id: str = None, active_only: bool = True) -> List[Dict]:
    """List usecases (filtered by BU or customer)"""
    with get_db_connection() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            if bu_id:
                query = "SELECT * FROM usecases WHERE bu_id = %s"
                params = (bu_id,)
            elif customer_id:
                query = "SELECT * FROM usecases WHERE customer_id = %s"
                params = (customer_id,)
            else:
                query = "SELECT * FROM usecases WHERE 1=1"
                params = ()
            
            if active_only:
                query += " AND active = TRUE"
            
            query += " ORDER BY usecase_name"
            
            cur.execute(query, params)
            return cur.fetchall()

# ============================================================================
# EXTRACTIONS
# ============================================================================

def create_extraction_metadata(session_id: str, usecase_id: str, bu_id: str, customer_id: str,
                               source_type: str, created_by: str, file_count: int = 0,
                               files: List[str] = None, input_path: str = None) -> Dict:
    """Create extraction metadata (after upload)"""
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                INSERT INTO extractions 
                (session_id, usecase_id, bu_id, customer_id, source_type, status, created_by, 
                 file_count, files, input_path)
                VALUES (%s, %s, %s, %s, %s, 'uploading', %s, %s, %s, %s)
                RETURNING session_id, created_at
            """, (session_id, usecase_id, bu_id, customer_id, source_type, created_by, 
                  file_count, files, input_path))
            result = cur.fetchone()
        conn.commit()
    
    return {
        "session_id": result[0],
        "created_at": result[1].isoformat()
    }

def update_extraction_status(session_id: str, status: str, node_count: int = None,
                             edge_count: int = None, result_file_path: str = None,
                             processing_time: float = None, model_name: str = None) -> None:
    """Update extraction status (after processing)"""
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                UPDATE extractions 
                SET status = %s,
                    updated_at = CURRENT_TIMESTAMP,
                    completed_at = CASE WHEN %s IN ('completed', 'failed') THEN CURRENT_TIMESTAMP ELSE completed_at END,
                    node_count = COALESCE(%s, node_count),
                    edge_count = COALESCE(%s, edge_count),
                    result_file_path = COALESCE(%s, result_file_path),
                    processing_time_seconds = COALESCE(%s, processing_time_seconds),
                    model_name = COALESCE(%s, model_name)
                WHERE session_id = %s
            """, (status, status, node_count, edge_count, result_file_path, processing_time, model_name, session_id))
        conn.commit()

def get_extraction(session_id: str) -> Optional[Dict]:
    """Get extraction metadata"""
    with get_db_connection() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute("""
                SELECT 
                    e.*,
                    u.usecase_name,
                    b.bu_name,
                    c.customer_name
                FROM extractions e
                JOIN usecases u ON e.usecase_id = u.usecase_id
                JOIN business_units b ON e.bu_id = b.bu_id
                JOIN customers c ON e.customer_id = c.customer_id
                WHERE e.session_id = %s
            """, (session_id,))
            return cur.fetchone()

def list_extractions(usecase_id: str = None, customer_id: str = None, 
                    source_type: str = None, status: str = None,
                    limit: int = 100, offset: int = 0) -> List[Dict]:
    """List extractions with filters"""
    with get_db_connection() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            query = "SELECT * FROM extractions WHERE 1=1"
            params = []
            
            if usecase_id:
                query += f" AND usecase_id = ${len(params)+1}"
                params.append(usecase_id)
            
            if customer_id:
                query += f" AND customer_id = ${len(params)+1}"
                params.append(customer_id)
            
            if source_type:
                query += f" AND source_type = ${len(params)+1}"
                params.append(source_type)
            
            if status:
                query += f" AND status = ${len(params)+1}"
                params.append(status)
            
            query += f" ORDER BY created_at DESC LIMIT ${len(params)+1} OFFSET ${len(params)+2}"
            params.extend([limit, offset])
            
            cur.execute(query, params)
            return cur.fetchall()

# ============================================================================
# HIERARCHY QUERIES
# ============================================================================

def get_full_hierarchy() -> Dict:
    """Get complete customer → BU → usecase hierarchy with counts"""
    with get_db_connection() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            # Get all data with counts in one query
            cur.execute("""
                SELECT 
                    c.customer_id, c.customer_name, c.industry, c.region,
                    b.bu_id, b.bu_name,
                    u.usecase_id, u.usecase_name, u.usecase_description, u.tags,
                    COUNT(e.session_id) as extraction_count,
                    MAX(e.created_at) as last_extraction
                FROM customers c
                LEFT JOIN business_units b ON c.customer_id = b.customer_id AND b.active = TRUE
                LEFT JOIN usecases u ON b.bu_id = u.bu_id AND u.active = TRUE
                LEFT JOIN extractions e ON u.usecase_id = e.usecase_id
                WHERE c.active = TRUE
                GROUP BY c.customer_id, c.customer_name, c.industry, c.region,
                         b.bu_id, b.bu_name, u.usecase_id, u.usecase_name, u.usecase_description, u.tags
                ORDER BY c.customer_name, b.bu_name, u.usecase_name
            """)
            rows = cur.fetchall()
    
    # Build hierarchy
    customers_dict = {}
    for row in rows:
        customer_id = row['customer_id']
        
        # Add customer if not exists
        if customer_id not in customers_dict:
            customers_dict[customer_id] = {
                "customer_id": customer_id,
                "customer_name": row['customer_name'],
                "industry": row['industry'],
                "region": row['region'],
                "business_units": {}
            }
        
        # Add BU if exists
        if row['bu_id']:
            bu_id = row['bu_id']
            if bu_id not in customers_dict[customer_id]['business_units']:
                customers_dict[customer_id]['business_units'][bu_id] = {
                    "bu_id": bu_id,
                    "bu_name": row['bu_name'],
                    "usecases": []
                }
            
            # Add usecase if exists
            if row['usecase_id']:
                customers_dict[customer_id]['business_units'][bu_id]['usecases'].append({
                    "usecase_id": row['usecase_id'],
                    "usecase_name": row['usecase_name'],
                    "usecase_description": row['usecase_description'],
                    "tags": row['tags'],
                    "extraction_count": row['extraction_count'],
                    "last_extraction": row['last_extraction'].isoformat() if row['last_extraction'] else None
                })
    
    # Convert to list
    customers = []
    for customer in customers_dict.values():
        customer['business_units'] = list(customer['business_units'].values())
        customers.append(customer)
    
    return {"customers": customers}
```

**Testing:**
```python
# Test CRUD operations
customer = create_customer("test_customer", "Test Corp", "admin@test.com")
print("Created customer:", customer)

bu = create_business_unit("test_bu", "Test BU", "test_customer", "admin@test.com")
print("Created BU:", bu)

usecase = create_usecase("test_usecase", "Test Usecase", "test_bu", "test_customer", 
                        "admin@test.com", tags=["test"])
print("Created usecase:", usecase)

hierarchy = get_full_hierarchy()
print("Hierarchy:", hierarchy)
```

**Time:** 2-3 days

---

## 📅 PHASE 2: Backend API Foundation (Weeks 2-3)

**Goal:** Create new API endpoints for hierarchical structure

### 2.1 Customer Management APIs

**File:** `api/main.py` (add new section)

```python
# ============================================================================
# CUSTOMER MANAGEMENT APIs
# ============================================================================

from . import db_operations as db_ops

@app.post("/api/customers")
async def create_customer_api(
    request: Request,
    customer_name: str = Form(...),
    industry: str = Form(None),
    region: str = Form(None),
    metadata: str = Form(None)  # JSON string
):
    """Create a new customer"""
    user_id = get_current_user_id(request)
    
    # Check if user is admin
    if not is_admin(user_id):
        raise HTTPException(403, "Only admins can create customers")
    
    # Generate ID from name
    customer_id = customer_name.lower().replace(" ", "_").replace("-", "_")
    customer_id = re.sub(r'[^a-z0-9_]', '', customer_id)
    
    # Parse metadata
    metadata_dict = json.loads(metadata) if metadata else None
    
    try:
        customer = db_ops.create_customer(
            customer_id=customer_id,
            customer_name=customer_name,
            industry=industry,
            region=region,
            created_by=user_id,
            metadata=metadata_dict
        )
        
        # Also create folder in Volume
        customer_path = fops.get_full_path("customers", customer_id)
        fops.ensure_directory_exists(customer_path)
        
        return customer
    except Exception as e:
        raise HTTPException(500, f"Failed to create customer: {str(e)}")

@app.get("/api/customers")
async def list_customers_api(request: Request):
    """List all customers"""
    user_id = get_current_user_id(request)
    
    # Get all customers (will filter by permissions later)
    customers = db_ops.list_customers()
    
    # Add counts
    for customer in customers:
        # Count BUs and usecases
        bus = db_ops.list_business_units(customer['customer_id'])
        customer['bu_count'] = len(bus)
        
        usecases = db_ops.list_usecases(customer_id=customer['customer_id'])
        customer['usecase_count'] = len(usecases)
        
        # Count extractions
        extractions = db_ops.list_extractions(customer_id=customer['customer_id'], limit=1)
        # TODO: Get actual count
        customer['extraction_count'] = 0  # Placeholder
    
    return {"customers": customers}

@app.get("/api/customers/{customer_id}")
async def get_customer_api(request: Request, customer_id: str):
    """Get customer details"""
    user_id = get_current_user_id(request)
    
    customer = db_ops.get_customer(customer_id)
    if not customer:
        raise HTTPException(404, "Customer not found")
    
    # Add BUs
    customer['business_units'] = db_ops.list_business_units(customer_id)
    
    return customer

# Similar endpoints for PUT, DELETE
```

**Time:** 2 days

---

### 2.2 Business Unit Management APIs

```python
@app.post("/api/customers/{customer_id}/business-units")
async def create_bu_api(
    request: Request,
    customer_id: str,
    bu_name: str = Form(...),
    description: str = Form(None)
):
    """Create a business unit"""
    user_id = get_current_user_id(request)
    
    # Check permissions
    # TODO: Check if user has customer_admin role
    
    # Generate ID
    bu_id = bu_name.lower().replace(" ", "_")
    bu_id = re.sub(r'[^a-z0-9_]', '', bu_id)
    
    bu = db_ops.create_business_unit(
        bu_id=bu_id,
        bu_name=bu_name,
        customer_id=customer_id,
        description=description,
        created_by=user_id
    )
    
    # Create folder in Volume
    bu_path = fops.get_full_path("customers", customer_id, "business_units", bu_id)
    fops.ensure_directory_exists(bu_path)
    
    return bu

@app.get("/api/customers/{customer_id}/business-units")
async def list_bus_api(request: Request, customer_id: str):
    """List business units for a customer"""
    bus = db_ops.list_business_units(customer_id)
    
    # Add usecase counts
    for bu in bus:
        usecases = db_ops.list_usecases(bu_id=bu['bu_id'])
        bu['usecase_count'] = len(usecases)
    
    return {"business_units": bus}

# Similar endpoints for GET, PUT, DELETE
```

**Time:** 2 days

---

### 2.3 Usecase Management APIs

```python
@app.post("/api/business-units/{bu_id}/usecases")
async def create_usecase_api(
    request: Request,
    bu_id: str,
    usecase_name: str = Form(...),
    usecase_description: str = Form(...),
    tags: str = Form(None),  # Comma-separated
    expected_sources: str = Form(None)  # Comma-separated
):
    """Create a usecase"""
    user_id = get_current_user_id(request)
    
    # Get BU to get customer_id
    bu = db_ops.get_business_unit(bu_id)
    if not bu:
        raise HTTPException(404, "Business unit not found")
    
    # Generate ID
    usecase_id = usecase_name.lower().replace(" ", "_")
    usecase_id = re.sub(r'[^a-z0-9_]', '', usecase_id)
    
    # Parse tags and sources
    tags_list = [t.strip() for t in tags.split(",")] if tags else []
    sources_list = [s.strip() for s in expected_sources.split(",")] if expected_sources else []
    
    usecase = db_ops.create_usecase(
        usecase_id=usecase_id,
        usecase_name=usecase_name,
        bu_id=bu_id,
        customer_id=bu['customer_id'],
        description=usecase_description,
        tags=tags_list,
        expected_sources=sources_list,
        created_by=user_id
    )
    
    # Create folder structure in Volume
    usecase_path = fops.get_full_path(
        "customers", bu['customer_id'],
        "business_units", bu_id,
        "usecases", usecase_id
    )
    fops.ensure_directory_exists(usecase_path)
    
    # Create subfolders
    for source_type in ['sql_sources', 'non_sql_sources', 'image_sources']:
        fops.ensure_directory_exists(f"{usecase_path}/inputs/{source_type}")
        fops.ensure_directory_exists(f"{usecase_path}/extracts/{source_type}")
    
    return usecase

@app.get("/api/usecases/{usecase_id}")
async def get_usecase_api(request: Request, usecase_id: str):
    """Get usecase details with context"""
    usecase = db_ops.get_usecase(usecase_id)
    if not usecase:
        raise HTTPException(404, "Usecase not found")
    
    return usecase

# Similar endpoints for list, update, delete
```

**Time:** 2-3 days

---

### 2.4 Upload API with Usecase Context

```python
@app.post("/api/usecases/{usecase_id}/upload-sources")
async def upload_sources_hierarchical(
    request: Request,
    usecase_id: str,
    files: List[UploadFile] = File(...),
    source_type: str = Form(...)
):
    """Upload sources to a specific usecase"""
    user_id = get_current_user_id(request)
    
    # Get usecase context
    usecase = db_ops.get_usecase(usecase_id)
    if not usecase:
        raise HTTPException(404, "Usecase not found")
    
    # Generate session ID
    session_id = f"session_{int(datetime.now().timestamp())}"
    
    # Build hierarchical path
    session_path = fops.get_full_path(
        "customers", usecase['customer_id'],
        "business_units", usecase['bu_id'],
        "usecases", usecase_id,
        "inputs", source_type, session_id
    )
    
    # Create folder
    fops.ensure_directory_exists(session_path)
    
    # Save files
    saved_files = []
    for file in files:
        file_path = f"{session_path}/{file.filename}"
        content = await file.read()
        fops.write_file_content(file_path, content)
        saved_files.append(file.filename)
    
    # Create metadata in Lakebase
    db_ops.create_extraction_metadata(
        session_id=session_id,
        usecase_id=usecase_id,
        bu_id=usecase['bu_id'],
        customer_id=usecase['customer_id'],
        source_type=source_type,
        created_by=user_id,
        file_count=len(saved_files),
        files=saved_files,
        input_path=session_path
    )
    
    return {
        "session_id": session_id,
        "usecase_id": usecase_id,
        "customer_name": usecase['customer_name'],
        "bu_name": usecase['bu_name'],
        "usecase_name": usecase['usecase_name'],
        "files": saved_files,
        "input_path": session_path
    }
```

**Time:** 2 days

---

### 2.5 Extraction API with Usecase Context

```python
@app.post("/api/usecases/{usecase_id}/extract-dependencies")
async def extract_dependencies_hierarchical(
    background_tasks: BackgroundTasks,
    request: Request,
    usecase_id: str,
    session_id: str = Form(...),
    model_name: str = Form(...),
    model_url: str = Form(...)
):
    """Extract dependencies within usecase context"""
    user_id = get_current_user_id(request)
    
    # Get extraction metadata from Lakebase
    extraction = db_ops.get_extraction(session_id)
    if not extraction:
        raise HTTPException(404, "Extraction session not found")
    
    # Verify it belongs to this usecase
    if extraction['usecase_id'] != usecase_id:
        raise HTTPException(400, "Session does not belong to this usecase")
    
    # Update status to processing
    db_ops.update_extraction_status(session_id, "processing")
    
    # Schedule background task (existing extraction logic)
    background_tasks.add_task(
        _do_extraction_work_hierarchical,
        session_id=session_id,
        model_name=model_name,
        model_url=model_url
    )
    
    return {
        "session_id": session_id,
        "status": "processing",
        "message": "Extraction started"
    }

async def _do_extraction_work_hierarchical(session_id: str, model_name: str, model_url: str):
    """Background task for extraction"""
    try:
        # Get extraction metadata
        extraction = db_ops.get_extraction(session_id)
        
        # Read files from Volume
        input_path = extraction['input_path']
        source_files = {}
        
        files = fops.list_directory(input_path)
        for file_path in files:
            content = fops.read_file_content(file_path)
            source_files[file_path.split("/")[-1]] = content
        
        # Run extraction (existing logic)
        from .sql_extractor import ensemble_extraction
        result = ensemble_extraction(source_files, [model_name], "single")
        
        # Save result to Volume
        result_path = fops.get_full_path(
            "customers", extraction['customer_id'],
            "business_units", extraction['bu_id'],
            "usecases", extraction['usecase_id'],
            "extracts", extraction['source_type'],
            f"{session_id}_extraction.json"
        )
        fops.write_json_file(result_path, result)
        
        # Update metadata in Lakebase
        db_ops.update_extraction_status(
            session_id=session_id,
            status="completed",
            node_count=len(result.get('nodes', [])),
            edge_count=len(result.get('edges', [])),
            result_file_path=result_path,
            model_name=model_name
        )
        
    except Exception as e:
        db_ops.update_extraction_status(session_id, "failed")
        print(f"[EXTRACTION] Error: {str(e)}")
```

**Time:** 2-3 days

---

### 2.6 List Extractions API

```python
@app.get("/api/usecases/{usecase_id}/extractions")
async def list_extractions_api(
    request: Request,
    usecase_id: str,
    source_type: str = None,
    status: str = None,
    limit: int = 100,
    offset: int = 0
):
    """List all extractions for a usecase"""
    extractions = db_ops.list_extractions(
        usecase_id=usecase_id,
        source_type=source_type,
        status=status,
        limit=limit,
        offset=offset
    )
    
    return {
        "usecase_id": usecase_id,
        "extractions": extractions,
        "total": len(extractions)  # TODO: Get actual total from COUNT query
    }

@app.get("/api/extractions/{session_id}")
async def get_extraction_api(request: Request, session_id: str):
    """Get extraction details (backward compatible)"""
    # Get metadata from Lakebase
    extraction = db_ops.get_extraction(session_id)
    if not extraction:
        raise HTTPException(404, "Extraction not found")
    
    # If completed, load result from Volume
    if extraction['status'] == 'completed' and extraction['result_file_path']:
        result = fops.read_json_file(extraction['result_file_path'])
        extraction['result'] = result
    
    return extraction
```

**Time:** 1-2 days

---

### 2.7 Hierarchy API

```python
@app.get("/api/hierarchy")
async def get_hierarchy_api(request: Request):
    """Get complete customer → BU → usecase hierarchy"""
    user_id = get_current_user_id(request)
    
    # Get full hierarchy from Lakebase
    hierarchy = db_ops.get_full_hierarchy()
    
    # TODO: Filter by user permissions
    
    return hierarchy
```

**Time:** 1 day

---

**Total Phase 2 Time:** 2-3 weeks

---

## 📅 PHASE 3: File Migration Strategy (Week 4)

**Goal:** Migrate existing flat data to hierarchical structure

### 3.1 Create Migration Script

**File:** `api/scripts/migrate_to_hierarchical.py` (NEW)

```python
#!/usr/bin/env python3
"""
Migration script: Flat structure → Hierarchical structure
"""

import os
import json
from datetime import datetime
from pathlib import Path
import sys

# Add parent directory to path
sys.path.insert(0, str(Path(__file__).parent.parent))

from api import file_operations as fops
from api import db_operations as db_ops

# Default customer/BU/usecase for legacy data
DEFAULT_CUSTOMER_ID = "legacy_organization"
DEFAULT_CUSTOMER_NAME = "Legacy Organization"
DEFAULT_BU_ID = "default_department"
DEFAULT_BU_NAME = "Default Department"
DEFAULT_USECASE_ID = "migrated_extractions"
DEFAULT_USECASE_NAME = "Migrated Extractions"
DEFAULT_USECASE_DESC = "Extractions migrated from flat structure"

def create_default_hierarchy():
    """Create default customer/BU/usecase for legacy data"""
    print("[MIGRATION] Creating default hierarchy...")
    
    # Create customer
    try:
        db_ops.create_customer(
            customer_id=DEFAULT_CUSTOMER_ID,
            customer_name=DEFAULT_CUSTOMER_NAME,
            industry="Internal",
            region="Global",
            created_by="migration_script"
        )
        print(f"✅ Created customer: {DEFAULT_CUSTOMER_NAME}")
    except Exception as e:
        print(f"Customer already exists or error: {e}")
    
    # Create BU
    try:
        db_ops.create_business_unit(
            bu_id=DEFAULT_BU_ID,
            bu_name=DEFAULT_BU_NAME,
            customer_id=DEFAULT_CUSTOMER_ID,
            description="Default business unit for migrated data",
            created_by="migration_script"
        )
        print(f"✅ Created BU: {DEFAULT_BU_NAME}")
    except Exception as e:
        print(f"BU already exists or error: {e}")
    
    # Create usecase
    try:
        db_ops.create_usecase(
            usecase_id=DEFAULT_USECASE_ID,
            usecase_name=DEFAULT_USECASE_NAME,
            bu_id=DEFAULT_BU_ID,
            customer_id=DEFAULT_CUSTOMER_ID,
            description=DEFAULT_USECASE_DESC,
            tags=["migrated", "legacy"],
            expected_sources=["sql_sources", "non_sql_sources", "image_sources"],
            created_by="migration_script"
        )
        print(f"✅ Created usecase: {DEFAULT_USECASE_NAME}")
    except Exception as e:
        print(f"Usecase already exists or error: {e}")

def migrate_sessions():
    """Migrate session files from flat to hierarchical"""
    print("\n[MIGRATION] Migrating sessions...")
    
    # Find all legacy session files
    legacy_sessions_path = fops.get_full_path("sessions")
    
    if not fops.directory_exists(legacy_sessions_path):
        print("No legacy sessions found")
        return
    
    session_files = fops.list_directory(legacy_sessions_path)
    migrated_count = 0
    
    for session_file in session_files:
        if not session_file.endswith(".json"):
            continue
        
        try:
            # Read session data
            session_data = fops.read_json_file(session_file)
            session_id = session_data.get('session_id')
            
            # Add hierarchy context
            session_data['customer_id'] = DEFAULT_CUSTOMER_ID
            session_data['bu_id'] = DEFAULT_BU_ID
            session_data['usecase_id'] = DEFAULT_USECASE_ID
            session_data['migrated'] = True
            session_data['migrated_at'] = datetime.now().isoformat()
            
            # Create metadata in Lakebase
            db_ops.create_extraction_metadata(
                session_id=session_id,
                usecase_id=DEFAULT_USECASE_ID,
                bu_id=DEFAULT_BU_ID,
                customer_id=DEFAULT_CUSTOMER_ID,
                source_type=session_data.get('source_type', 'sql_sources'),
                created_by=session_data.get('user_id', 'unknown'),
                file_count=session_data.get('file_count', 0),
                files=session_data.get('files', []),
                input_path=session_data.get('session_dir')  # Keep old path
            )
            
            # If completed, update with result
            if session_data.get('status') == 'completed':
                result = session_data.get('result', {})
                db_ops.update_extraction_status(
                    session_id=session_id,
                    status='completed',
                    node_count=len(result.get('nodes', [])),
                    edge_count=len(result.get('edges', []))
                )
            
            migrated_count += 1
            print(f"✅ Migrated session: {session_id}")
            
        except Exception as e:
            print(f"❌ Error migrating {session_file}: {e}")
    
    print(f"\n✅ Migrated {migrated_count} sessions")

def verify_migration():
    """Verify migration was successful"""
    print("\n[MIGRATION] Verifying migration...")
    
    # Check hierarchy
    hierarchy = db_ops.get_full_hierarchy()
    print(f"✅ Customers: {len(hierarchy['customers'])}")
    
    # Check extractions
    extractions = db_ops.list_extractions(usecase_id=DEFAULT_USECASE_ID, limit=10)
    print(f"✅ Extractions in default usecase: {len(extractions)}")
    
    print("\n✅ Migration verified!")

def main():
    """Run full migration"""
    print("="*60)
    print("MIGRATION: Flat → Hierarchical Structure")
    print("="*60)
    
    # Step 1: Create default hierarchy
    create_default_hierarchy()
    
    # Step 2: Migrate sessions
    migrate_sessions()
    
    # Step 3: Verify
    verify_migration()
    
    print("\n"+"="*60)
    print("✅ MIGRATION COMPLETE!")
    print("="*60)
    print("\nNext steps:")
    print("1. Review migrated data in UI")
    print("2. Create real customers/BUs/usecases")
    print("3. (Optional) Move extractions to appropriate usecases")

if __name__ == "__main__":
    main()
```

**Run:**
```bash
cd api
python scripts/migrate_to_hierarchical.py
```

**Time:** 2-3 days to write and test

---

### 3.2 Test Migration

**Tasks:**
- [ ] Run migration on dev environment
- [ ] Verify all sessions migrated
- [ ] Verify files accessible
- [ ] Test APIs with migrated data
- [ ] Document any issues

**Time:** 2 days

---

**Total Phase 3 Time:** 1 week

---

## 📅 PHASE 4: Frontend Core Components (Weeks 5-6)

**Goal:** Build reusable React components for hierarchical structure

### 4.1 Usecase Context Provider

**File:** `frontend/lib/usecase-context.tsx` (NEW)

```typescript
"use client";

import { createContext, useContext, useState, useEffect, ReactNode } from "react";

interface UsecaseContextValue {
  customer_id: string;
  customer_name: string;
  bu_id: string;
  bu_name: string;
  usecase_id: string;
  usecase_name: string;
  usecase_description: string;
  setUsecase: (usecase: Partial<UsecaseContextValue>) => void;
  clearUsecase: () => void;
  hasContext: boolean;
}

const UsecaseContext = createContext<UsecaseContextValue | null>(null);

export function UsecaseProvider({ children }: { children: ReactNode }) {
  const [context, setContext] = useState<Omit<UsecaseContextValue, 'setUsecase' | 'clearUsecase' | 'hasContext'> | null>(null);

  // Load from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem("currentUsecase");
    if (saved) {
      try {
        setContext(JSON.parse(saved));
      } catch (e) {
        console.error("Failed to parse saved usecase context:", e);
      }
    }
  }, []);

  const setUsecase = (usecase: Partial<UsecaseContextValue>) => {
    const newContext = { ...context, ...usecase } as any;
    setContext(newContext);
    localStorage.setItem("currentUsecase", JSON.stringify(newContext));
  };

  const clearUsecase = () => {
    setContext(null);
    localStorage.removeItem("currentUsecase");
  };

  const value: UsecaseContextValue = {
    ...(context || {
      customer_id: "",
      customer_name: "",
      bu_id: "",
      bu_name: "",
      usecase_id: "",
      usecase_name: "",
      usecase_description: "",
    }),
    setUsecase,
    clearUsecase,
    hasContext: !!context,
  };

  return (
    <UsecaseContext.Provider value={value}>
      {children}
    </UsecaseContext.Provider>
  );
}

export function useUsecaseContext() {
  const context = useContext(UsecaseContext);
  if (!context) {
    throw new Error("useUsecaseContext must be used within UsecaseProvider");
  }
  return context;
}

// Optional: Hook that doesn't throw
export function useOptionalUsecaseContext() {
  return useContext(UsecaseContext);
}
```

**Update:** `frontend/app/layout.tsx`

```typescript
import { UsecaseProvider } from "@/lib/usecase-context";

export default function RootLayout({ children }) {
  return (
    <html>
      <body>
        <UsecaseProvider>
          {children}
        </UsecaseProvider>
      </body>
    </html>
  );
}
```

**Time:** 1 day

---

### 4.2 Breadcrumbs Component

**File:** `frontend/components/usecase-breadcrumbs.tsx` (NEW)

```typescript
"use client";

import { ChevronRight, Home } from "lucide-react";
import Link from "next/link";
import { useOptionalUsecaseContext } from "@/lib/usecase-context";

export function UsecaseBreadcrumbs() {
  const context = useOptionalUsecaseContext();
  
  if (!context || !context.hasContext) {
    return null;
  }

  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground mb-4 p-3 bg-muted/50 rounded-lg">
      <Link href="/dashboard" className="hover:text-foreground flex items-center gap-1">
        <Home className="h-4 w-4" />
      </Link>
      
      {context.customer_name && (
        <>
          <ChevronRight className="h-4 w-4" />
          <Link 
            href={`/customers/${context.customer_id}`}
            className="hover:text-foreground"
          >
            {context.customer_name}
          </Link>
        </>
      )}
      
      {context.bu_name && (
        <>
          <ChevronRight className="h-4 w-4" />
          <Link 
            href={`/customers/${context.customer_id}/business-units/${context.bu_id}`}
            className="hover:text-foreground"
          >
            {context.bu_name}
          </Link>
        </>
      )}
      
      {context.usecase_name && (
        <>
          <ChevronRight className="h-4 w-4" />
          <Link 
            href={`/usecases/${context.usecase_id}`}
            className="hover:text-foreground font-semibold text-foreground"
          >
            {context.usecase_name}
          </Link>
        </>
      )}
    </div>
  );
}
```

**Time:** 1 day

---

### 4.3 Hierarchical Sidebar Component

**File:** `frontend/components/hierarchical-sidebar.tsx` (NEW)

```typescript
"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, ChevronDown, Building, Folder, FileText, Upload, Eye, PlusCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { getApiUrl } from "@/lib/api-config";
import { useUsecaseContext } from "@/lib/usecase-context";

interface Usecase {
  usecase_id: string;
  usecase_name: string;
  usecase_description: string;
  extraction_count: number;
  last_extraction: string | null;
}

interface BusinessUnit {
  bu_id: string;
  bu_name: string;
  usecases: Usecase[];
}

interface Customer {
  customer_id: string;
  customer_name: string;
  business_units: BusinessUnit[];
}

export function HierarchicalSidebar() {
  const pathname = usePathname();
  const { setUsecase } = useUsecaseContext();
  const [hierarchy, setHierarchy] = useState<Customer[]>([]);
  const [expandedCustomers, setExpandedCustomers] = useState<Set<string>>(new Set());
  const [expandedBUs, setExpandedBUs] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchHierarchy();
  }, []);

  const fetchHierarchy = async () => {
    try {
      const response = await fetch(getApiUrl("api/hierarchy"));
      const data = await response.json();
      setHierarchy(data.customers || []);
    } catch (error) {
      console.error("Failed to fetch hierarchy:", error);
    } finally {
      setLoading(false);
    }
  };

  const toggleCustomer = (customerId: string) => {
    setExpandedCustomers(prev => {
      const newSet = new Set(prev);
      if (newSet.has(customerId)) {
        newSet.delete(customerId);
      } else {
        newSet.add(customerId);
      }
      return newSet;
    });
  };

  const toggleBU = (buId: string) => {
    setExpandedBUs(prev => {
      const newSet = new Set(prev);
      if (newSet.has(buId)) {
        newSet.delete(buId);
      } else {
        newSet.add(buId);
      }
      return newSet;
    });
  };

  const handleUsecaseClick = (customer: Customer, bu: BusinessUnit, usecase: Usecase) => {
    setUsecase({
      customer_id: customer.customer_id,
      customer_name: customer.customer_name,
      bu_id: bu.bu_id,
      bu_name: bu.bu_name,
      usecase_id: usecase.usecase_id,
      usecase_name: usecase.usecase_name,
      usecase_description: usecase.usecase_description,
    });
  };

  if (loading) {
    return <div className="p-4">Loading...</div>;
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between p-2">
        <h3 className="text-sm font-semibold">Organization</h3>
        <Button size="sm" variant="ghost" asChild>
          <Link href="/customers/new">
            <PlusCircle className="h-4 w-4" />
          </Link>
        </Button>
      </div>

      {hierarchy.length === 0 ? (
        <div className="p-4 text-center text-sm text-muted-foreground">
          <p>No customers yet</p>
          <Button size="sm" className="mt-2" asChild>
            <Link href="/customers/new">Create Customer</Link>
          </Button>
        </div>
      ) : (
        hierarchy.map(customer => (
          <div key={customer.customer_id} className="space-y-1">
            {/* Customer Level */}
            <div className="flex items-center gap-1 hover:bg-accent rounded-md">
              <Button
                variant="ghost"
                size="sm"
                className="h-8 px-2"
                onClick={() => toggleCustomer(customer.customer_id)}
              >
                {expandedCustomers.has(customer.customer_id) ? (
                  <ChevronDown className="h-4 w-4" />
                ) : (
                  <ChevronRight className="h-4 w-4" />
                )}
              </Button>
              <Link
                href={`/customers/${customer.customer_id}`}
                className="flex items-center gap-2 flex-1 px-2 py-1 text-sm hover:bg-accent rounded-md"
              >
                <Building className="h-4 w-4 text-blue-600" />
                <span>{customer.customer_name}</span>
              </Link>
            </div>

            {/* Business Units */}
            {expandedCustomers.has(customer.customer_id) && customer.business_units.map(bu => (
              <div key={bu.bu_id} className="ml-4 space-y-1">
                <div className="flex items-center gap-1 hover:bg-accent rounded-md">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 px-2"
                    onClick={() => toggleBU(bu.bu_id)}
                  >
                    {expandedBUs.has(bu.bu_id) ? (
                      <ChevronDown className="h-4 w-4" />
                    ) : (
                      <ChevronRight className="h-4 w-4" />
                    )}
                  </Button>
                  <Link
                    href={`/customers/${customer.customer_id}/business-units/${bu.bu_id}`}
                    className="flex items-center gap-2 flex-1 px-2 py-1 text-sm hover:bg-accent rounded-md"
                  >
                    <Folder className="h-4 w-4 text-green-600" />
                    <span>{bu.bu_name}</span>
                  </Link>
                </div>

                {/* Usecases */}
                {expandedBUs.has(bu.bu_id) && bu.usecases.map(usecase => (
                  <Link
                    key={usecase.usecase_id}
                    href={`/usecases/${usecase.usecase_id}`}
                    onClick={() => handleUsecaseClick(customer, bu, usecase)}
                    className="ml-8 flex items-center gap-2 px-2 py-1 text-sm hover:bg-accent rounded-md group"
                  >
                    <FileText className="h-4 w-4 text-purple-600" />
                    <span className="flex-1 truncate">{usecase.usecase_name}</span>
                    <Badge variant="secondary" className="text-xs">
                      {usecase.extraction_count}
                    </Badge>
                    <div className="hidden group-hover:flex items-center gap-1">
                      <Button size="sm" variant="ghost" className="h-6 px-2" asChild>
                        <Link href={`/usecases/${usecase.usecase_id}/upload`}>
                          <Upload className="h-3 w-3" />
                        </Link>
                      </Button>
                      <Button size="sm" variant="ghost" className="h-6 px-2" asChild>
                        <Link href={`/usecases/${usecase.usecase_id}/extractions`}>
                          <Eye className="h-3 w-3" />
                        </Link>
                      </Button>
                    </div>
                  </Link>
                ))}
              </div>
            ))}
          </div>
        ))
      )}
    </div>
  );
}
```

**Time:** 3-4 days

---

### 4.4 Extractions List Component

**File:** `frontend/components/extractions-list.tsx` (NEW)

```typescript
"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import { Eye, Download, CheckCircle, XCircle, Loader2, FileCode, BarChart3, Image as ImageIcon } from "lucide-react";
import { getApiUrl } from "@/lib/api-config";

interface Extraction {
  session_id: string;
  source_type: string;
  status: string;
  created_at: string;
  file_count: number;
  node_count: number;
  edge_count: number;
  model_name: string;
  processing_time_seconds: number;
}

export function ExtractionsList({ usecase_id }: { usecase_id: string }) {
  const [extractions, setExtractions] = useState<Extraction[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>("all");

  useEffect(() => {
    fetchExtractions();
  }, [usecase_id, filter]);

  const fetchExtractions = async () => {
    try {
      const url = filter === "all" 
        ? getApiUrl(`api/usecases/${usecase_id}/extractions`)
        : getApiUrl(`api/usecases/${usecase_id}/extractions?source_type=${filter}`);
      
      const response = await fetch(url);
      const data = await response.json();
      setExtractions(data.extractions || []);
    } catch (error) {
      console.error("Failed to fetch extractions:", error);
    } finally {
      setLoading(false);
    }
  };

  const getSourceIcon = (source_type: string) => {
    switch (source_type) {
      case "sql_sources": return <FileCode className="h-4 w-4 text-blue-600" />;
      case "non_sql_sources": return <BarChart3 className="h-4 w-4 text-yellow-600" />;
      case "image_sources": return <ImageIcon className="h-4 w-4 text-purple-600" />;
      default: return null;
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "completed": return <CheckCircle className="h-4 w-4 text-green-600" />;
      case "failed": return <XCircle className="h-4 w-4 text-red-600" />;
      case "processing": return <Loader2 className="h-4 w-4 text-blue-600 animate-spin" />;
      default: return null;
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>Extractions ({extractions.length})</CardTitle>
          <div className="flex gap-2">
            <Button 
              size="sm" 
              variant={filter === "all" ? "default" : "outline"}
              onClick={() => setFilter("all")}
            >
              All
            </Button>
            <Button 
              size="sm" 
              variant={filter === "sql_sources" ? "default" : "outline"}
              onClick={() => setFilter("sql_sources")}
            >
              SQL
            </Button>
            <Button 
              size="sm" 
              variant={filter === "non_sql_sources" ? "default" : "outline"}
              onClick={() => setFilter("non_sql_sources")}
            >
              Power BI
            </Button>
            <Button 
              size="sm" 
              variant={filter === "image_sources" ? "default" : "outline"}
              onClick={() => setFilter("image_sources")}
            >
              Vision
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="text-center py-8">
            <Loader2 className="h-8 w-8 animate-spin mx-auto text-muted-foreground" />
          </div>
        ) : extractions.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <p>No extractions yet</p>
            <Button className="mt-4" asChild>
              <Link href={`/usecases/${usecase_id}/upload`}>Upload Files</Link>
            </Button>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Type</TableHead>
                <TableHead>Date/Time</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Files</TableHead>
                <TableHead>Nodes/Edges</TableHead>
                <TableHead>Model</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {extractions.map(extraction => (
                <TableRow key={extraction.session_id}>
                  <TableCell>{getSourceIcon(extraction.source_type)}</TableCell>
                  <TableCell>{new Date(extraction.created_at).toLocaleString()}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      {getStatusIcon(extraction.status)}
                      <span className="text-sm">{extraction.status}</span>
                    </div>
                  </TableCell>
                  <TableCell>{extraction.file_count}</TableCell>
                  <TableCell>
                    {extraction.node_count} / {extraction.edge_count}
                  </TableCell>
                  <TableCell className="text-sm">{extraction.model_name}</TableCell>
                  <TableCell>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" asChild>
                        <Link href={`/extractions/${extraction.session_id}`}>
                          <Eye className="h-4 w-4" />
                        </Link>
                      </Button>
                      <Button size="sm" variant="outline">
                        <Download className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
```

**Time:** 2-3 days

---

**Total Phase 4 Time:** 2 weeks

---

## 📅 PHASE 5: Frontend Pages (Weeks 7-8)

**Goal:** Update all UI pages to work with hierarchical structure

### 5.1 Create Customer/BU/Usecase Management Pages

**New Pages:**

1. **`frontend/app/customers/page.tsx`** - List all customers
2. **`frontend/app/customers/new/page.tsx`** - Create customer form
3. **`frontend/app/customers/[customer_id]/page.tsx`** - Customer details + list BUs
4. **`frontend/app/customers/[customer_id]/business-units/new/page.tsx`** - Create BU form
5. **`frontend/app/business-units/[bu_id]/page.tsx`** - BU details + list usecases
6. **`frontend/app/business-units/[bu_id]/usecases/new/page.tsx`** - Create usecase form
7. **`frontend/app/usecases/[usecase_id]/page.tsx`** - Usecase hub page

**Example: Usecase Hub Page**

```typescript
// frontend/app/usecases/[usecase_id]/page.tsx
"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Upload, FileCode, BarChart3, Image as ImageIcon, List } from "lucide-react";
import { UsecaseBreadcrumbs } from "@/components/usecase-breadcrumbs";
import { ExtractionsList } from "@/components/extractions-list";
import { useUsecaseContext } from "@/lib/usecase-context";
import { getApiUrl } from "@/lib/api-config";

export default function UsecasePage() {
  const params = useParams();
  const usecase_id = params.usecase_id as string;
  const { setUsecase } = useUsecaseContext();
  const [usecase, setUsecaseData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchUsecase();
  }, [usecase_id]);

  const fetchUsecase = async () => {
    try {
      const response = await fetch(getApiUrl(`api/usecases/${usecase_id}`));
      const data = await response.json();
      setUsecaseData(data);
      
      // Set context
      setUsecase({
        customer_id: data.customer_id,
        customer_name: data.customer_name,
        bu_id: data.bu_id,
        bu_name: data.bu_name,
        usecase_id: data.usecase_id,
        usecase_name: data.usecase_name,
        usecase_description: data.usecase_description,
      });
    } catch (error) {
      console.error("Failed to fetch usecase:", error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div>Loading...</div>;
  }

  if (!usecase) {
    return <div>Usecase not found</div>;
  }

  return (
    <div className="container mx-auto p-6 space-y-6">
      <UsecaseBreadcrumbs />

      {/* Usecase Header */}
      <Card>
        <CardHeader>
          <CardTitle>{usecase.usecase_name}</CardTitle>
          <CardDescription>{usecase.usecase_description}</CardDescription>
          <div className="flex gap-2 mt-4">
            {usecase.tags?.map((tag: string) => (
              <Badge key={tag} variant="secondary">{tag}</Badge>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Total Extractions</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{usecase.extraction_count || 0}</div>
              </CardContent>
            </Card>
            {/* More stats... */}
          </div>
        </CardContent>
      </Card>

      {/* Upload Actions */}
      <div className="grid grid-cols-3 gap-4">
        <Card className="hover:shadow-lg transition-shadow cursor-pointer">
          <Link href={`/usecases/${usecase_id}/upload?source_type=sql_sources`}>
            <CardContent className="flex flex-col items-center justify-center p-6">
              <FileCode className="h-12 w-12 text-blue-600 mb-4" />
              <h3 className="font-semibold mb-2">Upload SQL Files</h3>
              <p className="text-sm text-muted-foreground text-center">
                Oracle, PostgreSQL, MySQL, etc.
              </p>
            </CardContent>
          </Link>
        </Card>

        <Card className="hover:shadow-lg transition-shadow cursor-pointer">
          <Link href={`/usecases/${usecase_id}/upload?source_type=non_sql_sources`}>
            <CardContent className="flex flex-col items-center justify-center p-6">
              <BarChart3 className="h-12 w-12 text-yellow-600 mb-4" />
              <h3 className="font-semibold mb-2">Upload Power BI / JSON</h3>
              <p className="text-sm text-muted-foreground text-center">
                .pbix, .json files
              </p>
            </CardContent>
          </Link>
        </Card>

        <Card className="hover:shadow-lg transition-shadow cursor-pointer">
          <Link href={`/usecases/${usecase_id}/upload?source_type=image_sources`}>
            <CardContent className="flex flex-col items-center justify-center p-6">
              <ImageIcon className="h-12 w-12 text-purple-600 mb-4" />
              <h3 className="font-semibold mb-2">Upload Screenshots</h3>
              <p className="text-sm text-muted-foreground text-center">
                .png, .jpg, .pdf files
              </p>
            </CardContent>
          </Link>
        </Card>
      </div>

      {/* Extractions List */}
      <Tabs defaultValue="all">
        <TabsList>
          <TabsTrigger value="all">All Extractions</TabsTrigger>
          <TabsTrigger value="sql">SQL</TabsTrigger>
          <TabsTrigger value="powerbi">Power BI</TabsTrigger>
          <TabsTrigger value="vision">Vision</TabsTrigger>
        </TabsList>
        <TabsContent value="all">
          <ExtractionsList usecase_id={usecase_id} />
        </TabsContent>
        <TabsContent value="sql">
          <ExtractionsList usecase_id={usecase_id} filter="sql_sources" />
        </TabsContent>
        <TabsContent value="powerbi">
          <ExtractionsList usecase_id={usecase_id} filter="non_sql_sources" />
        </TabsContent>
        <TabsContent value="vision">
          <ExtractionsList usecase_id={usecase_id} filter="image_sources" />
        </TabsContent>
      </Tabs>
    </div>
  );
}
```

**Time:** 4-5 days for all 7 pages

---

### 5.2 Update Upload Page

**File:** `frontend/app/usecases/[usecase_id]/upload/page.tsx` (NEW)

```typescript
"use client";

import { useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useUsecaseContext } from "@/lib/usecase-context";
import { UsecaseBreadcrumbs } from "@/components/usecase-breadcrumbs";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Upload, Loader2, CheckCircle } from "lucide-react";
import { getApiUrl } from "@/lib/api-config";

export default function UploadPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const usecase_id = params.usecase_id as string;
  const source_type = searchParams.get("source_type") || "sql_sources";
  const { usecase_name } = useUsecaseContext();

  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setFiles(Array.from(e.target.files));
      setError(null);
    }
  };

  const handleUpload = async () => {
    if (files.length === 0) {
      setError("Please select files to upload");
      return;
    }

    setUploading(true);
    setError(null);

    try {
      const formData = new FormData();
      files.forEach(file => formData.append("files", file));
      formData.append("source_type", source_type);

      const response = await fetch(
        getApiUrl(`api/usecases/${usecase_id}/upload-sources`),
        {
          method: "POST",
          body: formData,
        }
      );

      if (!response.ok) {
        throw new Error("Upload failed");
      }

      const data = await response.json();
      setSessionId(data.session_id);

      // Redirect to extract page after 2 seconds
      setTimeout(() => {
        router.push(`/usecases/${usecase_id}/extract?session_id=${data.session_id}`);
      }, 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      <UsecaseBreadcrumbs />

      <Card>
        <CardHeader>
          <CardTitle>Upload {source_type.replace("_", " ")} to {usecase_name}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {sessionId ? (
            <Alert>
              <CheckCircle className="h-4 w-4" />
              <AlertDescription>
                Upload successful! Redirecting to extraction page...
              </AlertDescription>
            </Alert>
          ) : (
            <>
              <div className="border-2 border-dashed rounded-lg p-8 text-center">
                <input
                  type="file"
                  multiple
                  onChange={handleFileChange}
                  className="hidden"
                  id="file-upload"
                  accept={
                    source_type === "sql_sources" ? ".sql,.ddl,.txt" :
                    source_type === "non_sql_sources" ? ".pbix,.json" :
                    ".png,.jpg,.jpeg,.pdf"
                  }
                />
                <label htmlFor="file-upload" className="cursor-pointer">
                  <Upload className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                  <p className="text-lg font-semibold mb-2">
                    Click to select files
                  </p>
                  <p className="text-sm text-muted-foreground">
                    or drag and drop
                  </p>
                </label>
              </div>

              {files.length > 0 && (
                <div className="space-y-2">
                  <h3 className="font-semibold">Selected Files ({files.length})</h3>
                  <ul className="space-y-1">
                    {files.map((file, idx) => (
                      <li key={idx} className="text-sm flex justify-between items-center p-2 bg-muted rounded">
                        <span>{file.name}</span>
                        <span className="text-muted-foreground">
                          {(file.size / 1024 / 1024).toFixed(2)} MB
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {error && (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              <Button
                onClick={handleUpload}
                disabled={uploading || files.length === 0}
                className="w-full"
              >
                {uploading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Uploading...
                  </>
                ) : (
                  <>
                    <Upload className="mr-2 h-4 w-4" />
                    Upload {files.length} File{files.length !== 1 && "s"}
                  </>
                )}
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
```

**Time:** 2 days

---

### 5.3 Update Other Pages

**Pages that need updates:**

1. **`/extract`** → `/usecases/[usecase_id]/extract`
2. **`/history`** → Show all extractions (already handled by ExtractionsList)
3. **`/merge-extractions`** → Filter by usecase
4. **`/visualize-dependencies`** → Work within usecase context
5. **`/review-graph`** → Work within usecase context
6. **`/feedback`** → Tag to usecase
7. **`/product-backlog`** → Tag to usecase

**Strategy:** 
- Each page checks for usecase context
- If no context, show selector or redirect to dashboard
- Add usecase_id to all API calls
- Update breadcrumbs

**Time:** 3-4 days

---

### 5.4 Update App Sidebar

**File:** `frontend/components/app-sidebar.tsx`

**Replace productionItems section with:**

```typescript
import { HierarchicalSidebar } from "./hierarchical-sidebar";

// In the sidebar JSX:
<div className="flex-1 overflow-auto py-2">
  <HierarchicalSidebar />
  
  {/* Global Tools (not usecase-specific) */}
  <Separator className="my-4" />
  <div className="space-y-1 px-2">
    <h4 className="text-xs font-semibold text-muted-foreground px-3 mb-2">
      TOOLS
    </h4>
    {globalTools.map((item) => (
      <Link key={item.href} href={item.href}>
        <Button variant="ghost" className="w-full justify-start">
          <item.icon className="mr-2 h-4 w-4" />
          {item.name}
        </Button>
      </Link>
    ))}
  </div>
</div>

// Define global tools
const globalTools = [
  { name: "Merge Extractions", href: "/merge-extractions", icon: GitMerge },
  { name: "Product Backlog", href: "/product-backlog", icon: List },
  { name: "Settings", href: "/settings", icon: Settings },
]
```

**Time:** 1-2 days

---

**Total Phase 5 Time:** 2 weeks

---

## 📅 PHASE 6: Testing & Migration (Weeks 9-10)

**Goal:** Thoroughly test and migrate existing data

### 6.1 Unit Testing

**Tasks:**
- [ ] Test database CRUD operations
- [ ] Test API endpoints (customers, BUs, usecases, extractions)
- [ ] Test file operations in hierarchical structure
- [ ] Test context provider
- [ ] Test breadcrumbs

**Tools:**
- Backend: `pytest`
- Frontend: `Jest` + `React Testing Library`

**Example Test:**

```python
# api/tests/test_db_operations.py
import pytest
from api import db_operations as db_ops

def test_create_customer():
    customer = db_ops.create_customer(
        customer_id="test_customer",
        customer_name="Test Customer",
        industry="Technology",
        created_by="test_user"
    )
    assert customer["customer_id"] == "test_customer"
    assert customer["customer_name"] == "Test Customer"

def test_create_bu():
    bu = db_ops.create_business_unit(
        bu_id="test_bu",
        bu_name="Test BU",
        customer_id="test_customer",
        created_by="test_user"
    )
    assert bu["bu_id"] == "test_bu"

def test_hierarchy():
    hierarchy = db_ops.get_full_hierarchy()
    assert "customers" in hierarchy
    assert len(hierarchy["customers"]) > 0
```

**Time:** 3-4 days

---

### 6.2 Integration Testing

**Tasks:**
- [ ] Test full workflow: Create customer → BU → usecase → upload → extract
- [ ] Test all 3 source types (SQL, Power BI, Vision)
- [ ] Test backward compatibility with migrated data
- [ ] Test permissions (future)
- [ ] Test error handling

**Example Workflow Test:**

```python
# api/tests/test_workflow.py
import pytest
from fastapi.testclient import TestClient
from api.main import app

client = TestClient(app)

def test_full_workflow():
    # 1. Create customer
    response = client.post("/api/customers", data={
        "customer_name": "Acme Corp",
        "industry": "Retail"
    })
    assert response.status_code == 200
    customer = response.json()
    
    # 2. Create BU
    response = client.post(f"/api/customers/{customer['customer_id']}/business-units", data={
        "bu_name": "Sales",
        "description": "Sales department"
    })
    assert response.status_code == 200
    bu = response.json()
    
    # 3. Create usecase
    response = client.post(f"/api/business-units/{bu['bu_id']}/usecases", data={
        "usecase_name": "CRM Migration",
        "usecase_description": "Migrate CRM to new system",
        "tags": "migration,crm"
    })
    assert response.status_code == 200
    usecase = response.json()
    
    # 4. Upload files
    files = [("files", ("test.sql", "SELECT * FROM users;", "text/plain"))]
    response = client.post(
        f"/api/usecases/{usecase['usecase_id']}/upload-sources",
        files=files,
        data={"source_type": "sql_sources"}
    )
    assert response.status_code == 200
    upload = response.json()
    
    # 5. Extract
    response = client.post(
        f"/api/usecases/{usecase['usecase_id']}/extract-dependencies",
        data={
            "session_id": upload["session_id"],
            "model_name": "test_model",
            "model_url": "http://test"
        }
    )
    assert response.status_code == 200
```

**Time:** 3-4 days

---

### 6.3 End-to-End Testing

**Tasks:**
- [ ] Test UI navigation (click through hierarchy)
- [ ] Test upload from UI
- [ ] Test extraction from UI
- [ ] Test visualization in hierarchy
- [ ] Test search and filters

**Tools:**
- Playwright or Cypress

**Time:** 2-3 days

---

### 6.4 Performance Testing

**Tasks:**
- [ ] Load test with 100 customers, 500 BUs, 2000 usecases
- [ ] Test hierarchy API response time (target: <100ms)
- [ ] Test extraction listing with 10,000 records (target: <200ms)
- [ ] Test file operations with large files (2GB Power BI)
- [ ] Verify Lakebase query performance

**Example:**

```python
# api/tests/test_performance.py
import time
from api import db_operations as db_ops

def test_hierarchy_performance():
    start = time.time()
    hierarchy = db_ops.get_full_hierarchy()
    elapsed = time.time() - start
    
    print(f"Hierarchy query took {elapsed:.3f}s")
    assert elapsed < 0.1  # Should be under 100ms

def test_extraction_listing_performance():
    start = time.time()
    extractions = db_ops.list_extractions(limit=100)
    elapsed = time.time() - start
    
    print(f"Extraction listing took {elapsed:.3f}s")
    assert elapsed < 0.2  # Should be under 200ms
```

**Time:** 2-3 days

---

### 6.5 Data Migration

**Tasks:**
- [ ] Run migration script on staging environment
- [ ] Verify all sessions migrated
- [ ] Verify all files accessible
- [ ] Test backward compatibility
- [ ] Document any manual steps

**Process:**
1. Take snapshot of current Volume
2. Run migration script
3. Verify data integrity
4. Test APIs with migrated data
5. Test UI with migrated data
6. Document findings

**Time:** 2-3 days

---

**Total Phase 6 Time:** 2 weeks

---

## 📅 PHASE 7: Production Rollout (Week 11+)

**Goal:** Deploy to production with zero downtime

### 7.1 Staged Rollout Strategy

**Approach:** Dual-write with backward compatibility

```
┌─────────────────────────────────────────────────────────┐
│ PHASE 7A: Dual Write (Week 11)                          │
├─────────────────────────────────────────────────────────┤
│ • Deploy APIs that write to BOTH old and new structure  │
│ • Read from old structure (no breaking changes)         │
│ • Monitor for errors                                    │
│ • Users see no difference                               │
└─────────────────────────────────────────────────────────┘
         ↓
┌─────────────────────────────────────────────────────────┐
│ PHASE 7B: Dual Read (Week 12)                           │
├─────────────────────────────────────────────────────────┤
│ • Deploy APIs that read from new structure first        │
│ • Fall back to old structure if not found               │
│ • Still write to both                                   │
│ • Monitor performance                                   │
└─────────────────────────────────────────────────────────┘
         ↓
┌─────────────────────────────────────────────────────────┐
│ PHASE 7C: Migrate Existing Data (Week 13)               │
├─────────────────────────────────────────────────────────┤
│ • Run migration script on production                    │
│ • Migrate in batches (100 sessions at a time)           │
│ • Verify each batch before proceeding                   │
│ • Zero downtime (APIs still dual-write)                 │
└─────────────────────────────────────────────────────────┘
         ↓
┌─────────────────────────────────────────────────────────┐
│ PHASE 7D: New UI Rollout (Week 14)                      │
├─────────────────────────────────────────────────────────┤
│ • Deploy new frontend with hierarchical navigation      │
│ • Enable feature flag for pilot users                   │
│ • Gather feedback                                       │
│ • Gradual rollout to all users                          │
└─────────────────────────────────────────────────────────┘
         ↓
┌─────────────────────────────────────────────────────────┐
│ PHASE 7E: Cleanup (Week 15)                             │
├─────────────────────────────────────────────────────────┤
│ • Remove dual-write logic                               │
│ • Remove old structure fallback                         │
│ • Archive old data                                      │
│ • Update documentation                                  │
└─────────────────────────────────────────────────────────┘
```

---

### 7.2 Monitoring & Rollback Plan

**Monitoring:**
```yaml
Metrics to Track:
  - API response times (95th, 99th percentile)
  - Error rates (by endpoint)
  - Database query performance
  - Volume file operation latency
  - User activity (logins, uploads, extractions)
  - Lakebase connection pool usage
  - Memory/CPU usage

Alerts:
  - Error rate > 5% → Page on-call
  - API response time > 500ms → Investigate
  - Database connection pool exhausted → Scale up
  - File operation failures → Check Volume
```

**Rollback Plan:**
```bash
# If critical issue detected:

# Step 1: Revert frontend to old version
cd frontend
npm run build:old
npm run deploy

# Step 2: Switch APIs to read-only from old structure
# (Keep dual-write to not lose new data)
curl -X POST https://api.example.com/admin/switch-to-old-structure

# Step 3: Notify users
# "We're experiencing technical issues. Working on a fix."

# Step 4: Debug and fix issue

# Step 5: Re-deploy when fixed
```

**Time:** 1 week for rollout + 1 week monitoring

---

### 7.3 Documentation Updates

**Documents to Create/Update:**

1. **User Guide:**
   - How to create customers, BUs, usecases
   - How to navigate hierarchy
   - How to upload within usecase
   - How to find past extractions

2. **Admin Guide:**
   - How to migrate data
   - How to manage permissions (future)
   - How to troubleshoot issues
   - Monitoring and alerts

3. **Developer Guide:**
   - API documentation (OpenAPI/Swagger)
   - Database schema
   - Volume folder structure
   - How to add new features

4. **Architecture Documentation:**
   - System diagram
   - Data flow
   - Technology stack
   - Scalability considerations

**Time:** 3-4 days

---

### 7.4 Training

**Stakeholders to Train:**

1. **End Users (Data Modelers)**
   - 1-hour live demo
   - Recorded walkthrough video
   - Office hours for Q&A

2. **Customer Admins**
   - How to set up hierarchy
   - How to invite users (future: permissions)
   - Best practices

3. **Support Team**
   - How to troubleshoot common issues
   - How to read logs
   - Escalation process

**Time:** 2-3 days

---

**Total Phase 7 Time:** 4-5 weeks

---

## 📊 Summary Tables

### Timeline Summary

| Phase | Duration | Deliverable |
|-------|----------|-------------|
| 1. Database Setup | 1 week | Lakebase schema + CRUD functions |
| 2. Backend APIs | 2-3 weeks | Customer/BU/Usecase/Extraction APIs |
| 3. File Migration | 1 week | Migration script + testing |
| 4. Frontend Components | 2 weeks | Context, breadcrumbs, sidebar, lists |
| 5. Frontend Pages | 2 weeks | All 7 management pages + uploads |
| 6. Testing & Migration | 2 weeks | Unit/integration/E2E tests + data migration |
| 7. Production Rollout | 4-5 weeks | Staged deployment + monitoring |
| **TOTAL** | **14-16 weeks** | **Fully deployed hierarchical system** |

---

### Resource Allocation

| Role | Allocation | Responsibilities |
|------|------------|-----------------|
| Backend Developer | Full-time (8-10 weeks) | Database, APIs, migration |
| Frontend Developer | Full-time (6-8 weeks) | Components, pages, navigation |
| QA Engineer | 50% time (4 weeks) | Testing, validation |
| DevOps | 25% time (2 weeks) | Deployment, monitoring |
| Product Manager | 25% time (ongoing) | Requirements, training, docs |

**Note:** If only 1 developer, total timeline extends to 20-24 weeks.

---

### Cost Breakdown

| Component | Setup | Monthly | Notes |
|-----------|-------|---------|-------|
| **Lakebase (PostgreSQL)** | $0 | $20-30 | 10 GB storage, 700 MB metadata |
| **Databricks Volumes** | $0 | $80-100 | 3.7 TB (300 customers @ ~12 GB each) |
| **Compute (Databricks Apps)** | $0 | $50-100 | API backend |
| **Frontend Hosting** | $0 | $0-20 | Static site (Vercel/Netlify) |
| **Monitoring** | $0 | $0-50 | Logs, metrics (DataDog/New Relic) |
| **TOTAL** | **$0** | **$150-300** | Scales linearly with data volume |

**Comparison to Alternatives:**
- **Volumes Only:** $95/month but unusable UX at scale (58-minute queries)
- **Lakebase Only:** $2,800/month for 3.7 TB (extremely expensive)
- **Hybrid (Recommended):** $146/month with great UX ✅

---

### Risk Assessment

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| **Migration data loss** | Low | High | Backup Volume before migration, test on staging first |
| **Performance degradation** | Medium | High | Load test before production, monitor metrics, have rollback plan |
| **User confusion** | Medium | Medium | Comprehensive training, tooltips in UI, migration guide |
| **Lakebase outage** | Low | Medium | Cache hierarchy in memory, fall back to Volumes |
| **Volume storage growth** | High | Medium | Monitor usage, implement archival policy, compression |
| **Breaking existing integrations** | Low | High | Maintain backward compatibility for 6 months |
| **Scope creep** | High | Medium | Strict change management, phase 2 for permissions |

---

## 🚀 Success Criteria

### Must-Have (MVP)

✅ **Data Model:**
- [x] Customer → BU → Usecase hierarchy in Lakebase
- [x] Extractions metadata linked to usecases
- [x] Files organized in hierarchical Volume folders

✅ **Backend:**
- [x] APIs for managing customers, BUs, usecases
- [x] Upload/extract within usecase context
- [x] Migration script for existing data
- [x] Backward compatibility

✅ **Frontend:**
- [x] Collapsible tree navigation
- [x] Usecase hub page with all 3 source types
- [x] Breadcrumbs showing context
- [x] Extraction listing per usecase

✅ **Performance:**
- [x] Hierarchy load < 100ms
- [x] Extraction listing < 200ms with 10K records
- [x] Support 100+ customers, 350K extractions

---

### Should-Have (Post-MVP)

🔲 **Permissions:**
- [ ] Role-based access control (admin, contributor, viewer)
- [ ] Customer/BU/Usecase-level permissions
- [ ] Invitation system

🔲 **Search:**
- [ ] Full-text search across extractions
- [ ] Filter by tags, dates, models
- [ ] Saved searches

🔲 **Analytics:**
- [ ] Extraction trends over time
- [ ] Top customers/usecases by activity
- [ ] Model performance comparison

---

### Could-Have (Future)

🔮 **Advanced Features:**
- [ ] Cross-usecase lineage tracking
- [ ] Automated recommendations (suggested models)
- [ ] Workflow orchestration (approval flows)
- [ ] Data quality scoring
- [ ] Cost attribution per customer/BU

---

## 📝 Next Steps

### Immediate Actions (This Week)

1. **Get Sign-Off:**
   - [ ] Review plan with stakeholders
   - [ ] Confirm timeline and resources
   - [ ] Approve budget ($150-300/month)

2. **Set Up Infrastructure:**
   - [ ] Provision Lakebase instance
   - [ ] Create dev/staging environments
   - [ ] Set up monitoring

3. **Start Phase 1:**
   - [ ] Create database schema
   - [ ] Write CRUD functions
   - [ ] Test connectivity

### Week 2-3 Actions

1. **Backend Development:**
   - [ ] Build customer/BU/usecase APIs
   - [ ] Update upload/extract APIs
   - [ ] Write integration tests

2. **Frontend Prep:**
   - [ ] Design mockups for hierarchy UI
   - [ ] Create component library
   - [ ] Set up context provider

### Month 2 Actions

1. **Complete Backend:**
   - [ ] All APIs tested and documented
   - [ ] Migration script ready

2. **Build Frontend:**
   - [ ] Hierarchical sidebar
   - [ ] Management pages
   - [ ] Upload/extract in context

### Month 3-4 Actions

1. **Testing:**
   - [ ] Unit, integration, E2E tests
   - [ ] Performance testing
   - [ ] User acceptance testing

2. **Staged Rollout:**
   - [ ] Deploy to staging
   - [ ] Run migration on production
   - [ ] Gradual UI rollout

---

## 📞 Support & Escalation

**Questions?**
- Technical: DevOps team (Slack: #data-model-extraction-dev)
- Product: PM (email: pm@company.com)
- Urgent: On-call engineer (PagerDuty)

**Issue Tracking:**
- Jira project: `DME-HIERARCHICAL`
- Epic: `DME-100: Multi-Tenant Hierarchy`

---

## 🎉 Conclusion

This plan transforms the data model extraction platform into a **scalable, multi-tenant, enterprise-ready system**. The hybrid architecture (Lakebase + Volumes) balances **performance, cost, and UX** for 100+ customers.

**Key Decisions:**
- ✅ **Hybrid storage** (not Volumes-only or Lakebase-only)
- ✅ **Customer → BU → Usecase** hierarchy (3 levels)
- ✅ **All 3 source types** (SQL, Power BI, Vision)
- ✅ **Backward compatibility** during migration
- ✅ **Staged rollout** (zero downtime)

**Timeline:** 14-16 weeks with 2 developers, or 20-24 weeks with 1 developer.

**Budget:** $150-300/month recurring (vs $2,800 for Lakebase-only).

Let's build this! 🚀

---

**Document Version:** 1.0  
**Last Updated:** {{ current_date }}  
**Author:** AI Assistant  
**Reviewers:** [To be filled]

