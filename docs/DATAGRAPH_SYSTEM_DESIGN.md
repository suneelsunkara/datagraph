# DataGraph: AI-Powered Data Model Dependency Extraction
## System Design Document - Databricks Implementation

**Version:** 1.0  
**Last Updated:** December 16, 2025  
**Product:** DataGraph AI  

---

## 1. SYSTEM OVERVIEW

**Purpose:** Extract and visualize data model dependencies (tables, views, functions, relationships) from SQL databases, Power BI models, ERD diagrams, and Databricks Unity Catalog using foundation models.

**Core Capability:** Automatically discover foreign keys, JOIN relationships, view dependencies, and data lineage that traditionally requires weeks of manual documentation.

---

## 2. DATABRICKS PRODUCTS USED

| **Product** | **Technical Usage** | **Implementation Details** |
|-------------|---------------------|---------------------------|
| **Databricks Apps** | Application hosting platform | Dual-server architecture (Next.js:8000 + FastAPI:8001), OAuth authentication, automatic service principal |
| **Unity Catalog** | Metadata source + persistent storage | Queries `system.information_schema.*` tables, stores files in UC Volumes |
| **SQL Warehouse** | Query execution engine | Executes metadata extraction queries, serverless compute (`/sql/1.0/warehouses/d0a0a25efd015c58`) |
| **Model Serving** | AI inference endpoints | Llama 3.1/3.3, Claude Sonnet 4 endpoints for dependency extraction |
| **Lakebase (PostgreSQL)** | Structured metadata storage | Multi-tenant hierarchy (customers, business_units, usecases, extractions tables) |
| **Unity Catalog Volumes** | POSIX file storage | Hierarchical storage: `/Volumes/{catalog}/{schema}/{volume}/customers/{c}/{b}/{u}/` |

---

## 3. SYSTEM ARCHITECTURE

### 3.1 High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                     DATABRICKS WORKSPACE                             │
│                                                                       │
│  ┌────────────────────────────────────────────────────────────────┐ │
│  │              Databricks Apps (App Container)                   │ │
│  │                                                                 │ │
│  │   ┌─────────────────────┐       ┌──────────────────────┐     │ │
│  │   │  Next.js Frontend   │       │   FastAPI Backend    │     │ │
│  │   │   Port: 8000        │◄─────►│   Port: 8001         │     │ │
│  │   │   (Exposed)         │ Proxy │   (Internal)         │     │ │
│  │   │                     │       │   4 Workers          │     │ │
│  │   └─────────┬───────────┘       └──────────┬───────────┘     │ │
│  └─────────────┼─────────────────────────────┼─────────────────┘ │
│                │                               │                   │
│                │ OAuth                         │                   │
│                │ User Auth                     │ Service Principal │
│                ▼                               ▼                   │
│  ┌──────────────────────────────────────────────────────────────┐ │
│  │                Unity Catalog (Metadata Layer)                 │ │
│  │  ┌────────────────────────┐  ┌──────────────────────────┐   │ │
│  │  │ System Tables:         │  │  Volumes:                │   │ │
│  │  │ • tables               │  │  • Uploaded files        │   │ │
│  │  │ • columns              │  │  • Extraction results    │   │ │
│  │  │ • table_constraints    │  │  • Session artifacts     │   │ │
│  │  │ • table_lineage        │  │  Hierarchical storage    │   │ │
│  │  └────────────────────────┘  └──────────────────────────┘   │ │
│  └───────────────────┬──────────────────────┬───────────────────┘ │
│                      │                      │                     │
│                      ▼                      ▼                     │
│  ┌────────────────────────────┐  ┌──────────────────────────┐   │
│  │   SQL Warehouse            │  │  Model Serving           │   │
│  │   Serverless Compute       │  │  • Llama 3.1 8B          │   │
│  │   Execute metadata queries │  │  • Llama 3.3 70B         │   │
│  │                            │  │  • Claude Sonnet 4       │   │
│  └────────────────────────────┘  │  Rate limiting enabled   │   │
│                                   └──────────────────────────┘   │
│  ┌────────────────────────────┐                                  │
│  │   Lakebase (PostgreSQL)    │                                  │
│  │   Instance: datagraph-     │                                  │
│  │   metadata-db              │                                  │
│  │   • customers              │                                  │
│  │   • business_units         │                                  │
│  │   • usecases               │                                  │
│  │   • extractions            │                                  │
│  └────────────────────────────┘                                  │
└─────────────────────────────────────────────────────────────────────┘
```

### 3.2 Component Details

#### Frontend (Next.js 16 + React 18 + TypeScript)
- **Port:** 8000 (exposed to Databricks Apps)
- **Purpose:** User interface, ERD visualization, dependency graph rendering
- **Key Libraries:** 
  - ReactFlow (graph visualization)
  - shadcn/ui (UI components)
  - Recharts (analytics)
- **Deployment Mode:** `npm run dev` (to avoid pre-rendering issues with useSearchParams)

#### Backend (FastAPI + Python 3.9+)
- **Port:** 8001 (internal only)
- **Workers:** 4 uvicorn workers
- **Timeout:** 1800s keep-alive for long-running extractions
- **Key Modules:**
  - `main.py` - REST API endpoints
  - `databricks_catalog_extractor.py` - Unity Catalog extraction
  - `sql_extractor.py` - SQL dependency extraction
  - `json_extractor.py` - Power BI extraction
  - `vision_extractor.py` - Diagram extraction (Vision AI)
  - `model_adapter.py` - Unified model interface
  - `file_operations.py` - Volume I/O operations

---

## 4. DATA FLOW

### 4.1 Extraction Workflow

```
┌─────────────────────────────────────────────────────────────────┐
│ PHASE 1: UPLOAD                                                  │
├─────────────────────────────────────────────────────────────────┤
│ User uploads files (SQL/Power BI/Images) via frontend          │
│                          ↓                                       │
│ POST /api/upload-sources                                        │
│                          ↓                                       │
│ Files saved to UC Volume:                                       │
│ /Volumes/{catalog}/{schema}/{volume}/customers/{c}/{b}/{u}/     │
│   inputs/{source_type}/{session_id}/                            │
│                          ↓                                       │
│ Session metadata saved to Lakebase extractions table           │
└─────────────────────────────────────────────────────────────────┘
                           ↓
┌─────────────────────────────────────────────────────────────────┐
│ PHASE 2: EXTRACTION                                             │
├─────────────────────────────────────────────────────────────────┤
│ User triggers extraction → POST /api/extract                    │
│                          ↓                                       │
│ Backend reads file from Volume                                  │
│                          ↓                                       │
│ ┌─────────────────────────────────────────────────┐            │
│ │ IF Unity Catalog Source:                        │            │
│ │   1. SQL Warehouse queries system.information   │            │
│ │      _schema.* tables                           │            │
│ │   2. Extract FK constraints from table_         │            │
│ │      constraints                                │            │
│ │   3. Parse table_lineage for dependencies       │            │
│ └─────────────────────────────────────────────────┘            │
│                          OR                                      │
│ ┌─────────────────────────────────────────────────┐            │
│ │ IF SQL/Power BI/Image Source:                   │            │
│ │   1. Construct AI prompt with structured XML    │            │
│ │   2. Call Model Serving endpoint                │            │
│ │   3. Parse JSON response                        │            │
│ │   4. Validate output schema                     │            │
│ └─────────────────────────────────────────────────┘            │
│                          ↓                                       │
│ Results: { nodes: [...], edges: [...], metadata: {...} }       │
│                          ↓                                       │
│ Save to Volume: results/{extraction_id}.json                    │
│ Update Lakebase: extractions.status = 'completed'              │
└─────────────────────────────────────────────────────────────────┘
                           ↓
┌─────────────────────────────────────────────────────────────────┐
│ PHASE 3: VISUALIZATION                                          │
├─────────────────────────────────────────────────────────────────┤
│ Frontend fetches results → GET /api/results/{extraction_id}    │
│                          ↓                                       │
│ ReactFlow renders dependency graph                             │
│ ERD Diagram component renders tables with PK/FK                │
│                          ↓                                       │
│ User exports: JSON, CSV, Cypher, PNG                           │
└─────────────────────────────────────────────────────────────────┘
```

### 4.2 Unity Catalog Extraction (Three-Layer Approach)

```sql
-- LAYER 1: System Tables (80% coverage)
SELECT table_catalog, table_schema, table_name, table_type
FROM system.information_schema.tables
WHERE table_catalog = '{catalog}' 
  AND table_schema = '{schema}'
  AND table_type IN ('BASE TABLE', 'MANAGED', 'EXTERNAL');

SELECT table_name, column_name, data_type, is_nullable
FROM system.information_schema.columns
WHERE table_catalog = '{catalog}' 
  AND table_schema = '{schema}';

SELECT constraint_name, table_name, column_name, constraint_type
FROM system.information_schema.table_constraints tc
JOIN system.information_schema.key_column_usage kcu
  ON tc.constraint_name = kcu.constraint_name
WHERE constraint_type IN ('PRIMARY KEY', 'FOREIGN KEY');

-- LAYER 2: Table Lineage (15% coverage)
SELECT source_table_full_name, target_table_full_name
FROM system.access.table_lineage
WHERE target_table_catalog = '{catalog}'
  AND target_table_schema = '{schema}';

-- LAYER 3: AI Inference (5% coverage)
-- For complex views, stored procedures, functions:
-- Extract SQL definition → Send to Model Serving → Parse dependencies
```

---

## 5. DATA STORAGE ARCHITECTURE

### 5.1 Unity Catalog Volumes (File Storage)

**Path Structure:**
```
/Volumes/{catalog}/{schema}/{volume}/
├── customers/
│   └── {customer_id}/          # UUID
│       └── {bu_id}/             # UUID
│           └── {usecase_id}/    # UUID
│               ├── inputs/
│               │   ├── sql_sources/{session_id}/
│               │   │   └── *.sql
│               │   ├── power_bi/{session_id}/
│               │   │   └── *.pbix, *.json
│               │   └── image_sources/{session_id}/
│               │       └── *.png, *.jpg
│               └── results/
│                   └── {extraction_id}.json
```

**Example:**
```
/Volumes/partner_demo_catalog/datagraph_schema/data/
  customers/b45eaa29-e100-4d5f-97f4-e943e5831c66/
    ae54293d-82e9-4721-9b7e-381411fac5e7/
      667fd1e3-126e-43a8-8f71-04f1d879de6b/
        inputs/sql_sources/suneel.sunkara_session_1765518573/
          oracle-tables.sql
        results/
          extraction_abc123.json
```

### 5.2 Lakebase (PostgreSQL Metadata)

**Database Schema:**

```sql
-- Hierarchical organization tables
CREATE TABLE customers (
    customer_id UUID PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    industry VARCHAR(100),
    region VARCHAR(100),
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE business_units (
    bu_id UUID PRIMARY KEY,
    customer_id UUID REFERENCES customers(customer_id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE usecases (
    usecase_id UUID PRIMARY KEY,
    bu_id UUID REFERENCES business_units(bu_id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    source_type VARCHAR(50),  -- 'sql_sources', 'power_bi', 'image_sources', 'databricks_sources'
    description TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Extraction tracking table
CREATE TABLE extractions (
    extraction_id UUID PRIMARY KEY,
    usecase_id UUID REFERENCES usecases(usecase_id) ON DELETE CASCADE,
    session_id VARCHAR(255),
    user_id VARCHAR(255),
    source_type VARCHAR(50),
    status VARCHAR(50),  -- 'uploading', 'processing', 'completed', 'failed'
    model_name VARCHAR(100),
    node_count INTEGER,
    edge_count INTEGER,
    confidence_score FLOAT,
    volume_path TEXT,  -- Path to result file in Volume
    metadata JSONB,    -- Additional metadata
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_extractions_usecase ON extractions(usecase_id);
CREATE INDEX idx_extractions_status ON extractions(status);
CREATE INDEX idx_extractions_source_type ON extractions(source_type);
```

**Connection Details:**
- **Instance:** `datagraph-metadata-db`
- **Database:** `databricks_postgres`
- **Authentication:** Databricks SDK (automatic service principal)
- **Driver:** psycopg2 (PostgreSQL protocol)

---

## 6. API ENDPOINTS

### 6.1 Core Extraction APIs

| **Endpoint** | **Method** | **Purpose** |
|-------------|-----------|-----------|
| `/api/upload-sources` | POST | Upload SQL/Power BI/Image files to UC Volume |
| `/api/extract` | POST | Trigger dependency extraction using AI models |
| `/api/extract-databricks` | POST | Extract from live Unity Catalog connection |
| `/api/results/{extraction_id}` | GET | Retrieve extraction results (nodes, edges) |
| `/api/stream-extraction/{extraction_id}` | GET (SSE) | Real-time extraction progress updates |

### 6.2 Hierarchy Management APIs

| **Endpoint** | **Method** | **Purpose** |
|-------------|-----------|-----------|
| `/api/hierarchy/customers` | GET, POST | List/create customers |
| `/api/hierarchy/business-units` | GET, POST | List/create business units |
| `/api/hierarchy/usecases` | GET, POST | List/create use cases |
| `/api/hierarchy/extractions` | GET | List extractions by use case |

### 6.3 Databricks Integration APIs

| **Endpoint** | **Method** | **Purpose** |
|-------------|-----------|-----------|
| `/api/databricks/serving-endpoints` | GET | List available model serving endpoints |
| `/api/databricks/sql-warehouses` | GET | List SQL Warehouses for metadata queries |
| `/api/databricks/catalogs` | GET | List Unity Catalog catalogs |
| `/api/databricks/schemas/{catalog}` | GET | List schemas in catalog |

---

## 7. AI MODEL INTEGRATION

### 7.1 Model Serving Configuration

**Endpoint Pattern:**
```
https://{workspace}.cloud.databricks.com/serving-endpoints/{endpoint_name}/invocations
```

**Available Models:**

| **Model** | **Endpoint** | **Use Case** | **Token Limit** |
|-----------|-------------|--------------|----------------|
| Llama 3.1 8B | `llama-8b` | Fast SQL/Power BI extraction | 8K tokens (~96KB) |
| Llama 3.3 70B | `llama-70b` | High-accuracy extraction | 8K tokens (~96KB) |
| Claude Sonnet 4 | `claude-sonnet-4` | Complex SQL patterns | 200K tokens (~150KB) |
| Claude 3.5 Vision | External API | ERD diagram extraction | Image + text |

### 7.2 Prompt Engineering

**Structured Prompt Format:**
```xml
<system_prompt>
You are an expert data engineer analyzing SQL code to extract dependencies.
Output MUST be valid JSON with this schema:
{
  "nodes": [{"name": "...", "type": "table|view|function", ...}],
  "edges": [{"source": "...", "target": "...", "relationship": "...", ...}],
  "metadata": {"confidence": 0.95, "complexity": "medium"}
}
</system_prompt>

<user_input>
<sql_code>
{user_uploaded_sql}
</sql_code>

Instructions:
1. Extract all tables, views, functions, procedures
2. Identify foreign keys (explicit FOREIGN KEY constraints)
3. Identify implicit relationships (JOINs in views/queries)
4. Detect CTE dependencies, subquery references
5. Provide confidence score (0.0-1.0)
</user_input>
```

**Response Validation:**
1. Parse JSON from model output
2. Validate schema using Pydantic
3. Check for required fields (name, type)
4. Sanitize output (remove suspicious fields, size limits)

---

## 8. AUTHENTICATION & SECURITY

### 8.1 Authentication Flow

```
┌──────────────┐
│   User       │
│   Browser    │
└──────┬───────┘
       │ 1. Access app URL
       ↓
┌─────────────────────┐
│ Databricks Apps     │
│ OAuth               │
└──────┬──────────────┘
       │ 2. OAuth token
       ↓
┌─────────────────────┐
│ Next.js Frontend    │
│ (Port 8000)         │
└──────┬──────────────┘
       │ 3. API request with OAuth token
       ↓
┌─────────────────────┐
│ FastAPI Backend     │
│ (Port 8001)         │
│ Validates token     │
└──────┬──────────────┘
       │ 4. Service Principal token
       ↓
┌─────────────────────┐
│ Model Serving       │
│ SQL Warehouse       │
│ Unity Catalog       │
└─────────────────────┘
```

**Key Points:**
- **User authentication:** OAuth 2.0 (no manual token management)
- **Backend authentication:** Service Principal (auto-created by Databricks Apps)
- **Token storage:** None (OAuth tokens never stored)

### 8.2 Security Controls

**Implemented:**
✅ Prompt injection detection (25+ patterns)
✅ Input validation (file size, type, content)
✅ Rate limiting (Model Serving level)
✅ Audit logging (all actions tracked in Lakebase)

**Roadmap:**
⏳ Output validation integration (code exists, not yet integrated)
⏳ PII detection in uploaded files
⏳ Row-level security in Lakebase

---

## 9. DEPLOYMENT CONFIGURATION

### 9.1 app.yaml (Databricks Apps)

```yaml
command:
  - sh -c |
    cd /app/python/source_code/frontend && npm install
    cd /app/python/source_code
    python -m uvicorn api.main:app --host 0.0.0.0 --port 8001 --workers 4 &
    cd /app/python/source_code/frontend
    PORT=8000 npm run dev

resources:
  database:
    - instance_name: datagraph-metadata-db
      database_name: databricks_postgres
      permission: CAN_CONNECT_AND_CREATE

env:
  - name: APP_NAME
    value: "datagraph"
  
  - name: DATABRICKS_HOST
    value: "https://fe-vm-vdm-classic-rcn6ip.cloud.databricks.com"
  
  - name: DATABRICKS_SQL_HTTP_PATH
    value: "/sql/1.0/warehouses/d0a0a25efd015c58"
  
  - name: UC_CATALOG
    value: "partner_demo_catalog"
  
  - name: UC_SCHEMA
    value: "datagraph_schema"
  
  - name: UC_VOLUME
    value: "data"
  
  - name: LAKEBASE_INSTANCE
    value: "datagraph-metadata-db"
```

### 9.2 Deployment Script

```bash
#!/bin/bash
# deploy_new.sh

# STEP 1: Build bundle
databricks bundle deploy --target prod

# STEP 2: Setup Lakebase database
databricks lakebase create-database \
  --instance datagraph-metadata-db \
  --database databricks_postgres

# STEP 3: Run schema initialization
psql -h {lakebase_host} -U {service_principal} < api/scripts/schema.sql

# STEP 4: Create app
databricks apps create --config app.yaml

# STEP 5: Grant permissions
databricks grants update \
  --principal {service_principal} \
  --privilege USE_CATALOG \
  --catalog partner_demo_catalog
```

---

## 10. TERMINOLOGY

| **Term** | **Definition** |
|----------|----------------|
| **CUSTOMER** | Top-level organization using DataGraph (e.g., "Acme Corp") that owns all extraction projects |
| **BUSINESS UNIT (BU)** | Department or division within a customer (e.g., "Finance", "Sales") managing specific migration initiatives |
| **USE CASE** | Specific data migration or analysis project (e.g., "Oracle to Databricks - CRM Schema Migration") grouping related extractions |
| **EXTRACTION** | Single execution of AI-powered dependency extraction on uploaded files, producing a dependency graph stored in UC Volumes |

---

## 11. OUTPUT ARTIFACTS

**JSON Export:**
- **Format:** Complete dependency graph
- **Contents:** 
  - `nodes`: Array of tables, views, functions (with columns, data types, metadata)
  - `edges`: Array of relationships (FK constraints, JOINs, view dependencies)
  - `metadata`: Confidence scores, model used, extraction timestamp
- **Download:** Click "Download ERD JSON" from visualization page
- **Filename:** `erd_{catalog}_{schema}.json`

**Storage Locations:**
- **UC Volumes:** `/Volumes/{catalog}/{schema}/{volume}/customers/{c}/{b}/{u}/results/{extraction_id}.json`
- **Lakebase:** Metadata record in `extractions` table with `volume_path` reference

---

## 12. UNCERTAINTIES & DEPENDENCIES

**AI Model Uncertainty:**
- LLM extraction achieves 90-95% accuracy but is non-deterministic
- Confidence scores (0.5-1.0) vary based on code complexity
- Some models fail to follow instructions requiring fallback validation

**Source Code Complexity Limitations:**
- Dynamic SQL, runtime-generated queries reduce extraction accuracy
- Cross-system references, undocumented external dependencies may be missed
- Static analysis cannot capture runtime behavior

**Databricks Infrastructure Dependencies:**
- Requires Unity Catalog (metadata), SQL Warehouse (queries), Model Serving (AI)
- Databricks Apps availability
- External APIs (Anthropic/OpenAI) for Vision AI features

---

## 13. PERFORMANCE METRICS

| **Metric** | **Target** | **Current (Llama 70B)** |
|------------|------------|------------------------|
| Extraction Accuracy | ≥90% | 93% |
| Node Detection (F1) | ≥95% | 95% |
| Edge Detection (F1) | ≥90% | 91% |
| Average Latency | <15s | 8s |
| Max File Size (Llama) | - | 96KB |
| Max File Size (Claude) | - | 150KB |
| Concurrent Users | 10+ | Limited by Model Serving |

---

**END OF DOCUMENT**

