# DataGraph AI - Complete Architecture

## System Architecture Overview

```
┌────────────────────────────────────────────────────────────────────────────┐
│                         DATAGRAPH AI ARCHITECTURE                          │
│                   AI-Powered Data Model Dependency Extraction              │
└────────────────────────────────────────────────────────────────────────────┘

┌────────────────────────────────────────────────────────────────────────────┐
│ FRONTEND (Next.js 16 + React 18 + TypeScript)                             │
├────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  │
│  │   Dashboard  │  │  Hierarchy   │  │    Upload    │  │   Extract    │  │
│  │   /          │  │  Management  │  │   /upload    │  │   /extract   │  │
│  └──────────────┘  └──────────────┘  └──────────────┘  └──────────────┘  │
│                                                                             │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  │
│  │ Visualize    │  │ Review Graph │  │   History    │  │    Merge     │  │
│  │ Dependencies │  │ /review-graph│  │   /history   │  │ Extractions  │  │
│  └──────────────┘  └──────────────┘  └──────────────┘  └──────────────┘  │
│                                                                             │
│  ┌────────────────────────────────────────────────────────────────────┐   │
│  │ Sidebar Navigation: Customer → BU → Use Case Tree                  │   │
│  │ • Real-time hierarchy updates                                      │   │
│  │ • Context-aware navigation                                         │   │
│  │ • Extraction count badges                                          │   │
│  └────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
└─────────────────────────────────┬──────────────────────────────────────────┘
                                  │ REST API + SSE
                                  │ http://localhost:8000 or App URL
                                  ▼
┌────────────────────────────────────────────────────────────────────────────┐
│ BACKEND API (FastAPI + Python 3.9+)                                       │
├────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌──────────────────────────────────────────────────────────────────┐     │
│  │ HIERARCHY MANAGEMENT API                                          │     │
│  │  • POST /api/hierarchy/customers           → Create customer      │     │
│  │  • POST /api/hierarchy/business-units      → Create BU            │     │
│  │  • POST /api/hierarchy/usecases            → Create use case      │     │
│  │  • GET  /api/hierarchy/tree                → Get full tree        │     │
│  └──────────────────────────────────────────────────────────────────┘     │
│                                                                             │
│  ┌──────────────────────────────────────────────────────────────────┐     │
│  │ FILE UPLOAD & STORAGE API                                         │     │
│  │  • POST /api/upload-sources                → Upload files         │     │
│  │  • Stores to: inputs/{source_type}/{user}/{session}/              │     │
│  │  • Creates session metadata with usecase/bu/customer context      │     │
│  └──────────────────────────────────────────────────────────────────┘     │
│                                                                             │
│  ┌──────────────────────────────────────────────────────────────────┐     │
│  │ EXTRACTION API (Background Tasks)                                 │     │
│  │  • POST /api/extract-dependencies          → Start extraction     │     │
│  │  • GET  /api/extraction-session/{id}       → Poll progress        │     │
│  │                                                                    │     │
│  │  Extractors:                                                      │     │
│  │  ├─ SQL Extractor (sql_extractor.py)                             │     │
│  │  │   • Hierarchical extraction for large files                   │     │
│  │  │   • Supports: Oracle, PostgreSQL, MySQL, SQL Server, Snowflake│     │
│  │  ├─ Power BI Extractor (pbix_extractor_hierarchical.py)          │     │
│  │  │   • Unzips .pbix → extracts ReportLayout.json                 │     │
│  │  │   • Hierarchical processing (tables, measures, relationships) │     │
│  │  └─ Vision Extractor (vision_extractor.py)                       │     │
│  │      • Claude 3.5 Sonnet Vision / GPT-4V                          │     │
│  │      • ERD diagrams, screenshots, whiteboard photos               │     │
│  └──────────────────────────────────────────────────────────────────┘     │
│                                                                             │
│  ┌──────────────────────────────────────────────────────────────────┐     │
│  │ LAKEBASE INTEGRATION (Metadata Storage)                           │     │
│  │  • insert_extraction() → Save extraction metadata                 │     │
│  │  • get_extractions_by_usecase() → List extractions               │     │
│  │  • Stores: session_id, node_count, edge_count, confidence,       │     │
│  │            processing_time, file_size, source_product             │     │
│  └──────────────────────────────────────────────────────────────────┘     │
│                                                                             │
│  ┌──────────────────────────────────────────────────────────────────┐     │
│  │ MERGE API                                                          │     │
│  │  • POST /api/merge-extractions             → Merge 2+ extractions│     │
│  │  • Combines nodes/edges from different sources                    │     │
│  │  • Tracks source origin (SQL, Power BI, Diagrams)                │     │
│  └──────────────────────────────────────────────────────────────────┘     │
│                                                                             │
└─────────────────────────────────┬──────────────────────────────────────────┘
                                  │
                    ┌─────────────┴─────────────┐
                    ▼                           ▼
┌──────────────────────────────┐  ┌──────────────────────────────┐
│ LAKEBASE (PostgreSQL)        │  │ UNITY CATALOG VOLUMES        │
│ Metadata Storage             │  │ File Storage                 │
├──────────────────────────────┤  ├──────────────────────────────┤
│                              │  │                              │
│ Tables:                      │  │ customers/                   │
│  • customers                 │  │   ├─ {customer_id}/          │
│  • business_units            │  │   │  ├─ {bu_id}/             │
│  • usecases                  │  │   │  │  ├─ {usecase_id}/     │
│  • extractions               │  │   │  │  │  ├─ inputs/        │
│                              │  │   │  │  │  │  ├─ sql_sources/│
│ Stores:                      │  │   │  │  │  │  ├─ non_sql/    │
│  • Hierarchy relationships   │  │   │  │  │  │  └─ images/     │
│  • Extraction metadata       │  │   │  │  │  └─ extracts/      │
│  • Performance metrics       │  │   │  │  │     ├─ sql_sources/│
│  • Source type tracking      │  │   │  │  │     ├─ non_sql/    │
│                              │  │   │  │  │     └─ images/     │
│ Auto-indexed for fast query  │  │                              │
│                              │  │ OR (Legacy flat structure):  │
│                              │  │                              │
│                              │  │ inputs/{type}/{user}/{sess}/ │
│                              │  │ extracts/{type}/{sess}.json  │
│                              │  │                              │
└──────────────────────────────┘  └──────────────────────────────┘

┌────────────────────────────────────────────────────────────────────────────┐
│ AI MODEL LAYER                                                             │
├────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌─────────────────────┐  ┌─────────────────────┐  ┌──────────────────┐  │
│  │  Text Models        │  │  Vision Models      │  │  Model Serving   │  │
│  │  (SQL, Power BI)    │  │  (Diagrams)         │  │  Platform        │  │
│  ├─────────────────────┤  ├─────────────────────┤  ├──────────────────┤  │
│  │ • Llama 3.1 8B      │  │ • Claude 3.5 Sonnet │  │ • Databricks     │  │
│  │ • Llama 3.3 70B     │  │   Vision            │  │   Serving        │  │
│  │ • Claude Sonnet 4   │  │ • GPT-4 Vision      │  │   Endpoints      │  │
│  │                     │  │                     │  │                  │  │
│  │ Ensemble Strategy:  │  │ Supports:           │  │ OR:              │  │
│  │ • Single model      │  │ • PNG, JPG, PDF     │  │ • Anthropic API  │  │
│  │ • Multiple + voting │  │ • ERD diagrams      │  │ • OpenAI API     │  │
│  │                     │  │ • Whiteboard photos │  │                  │  │
│  └─────────────────────┘  └─────────────────────┘  └──────────────────┘  │
│                                                                             │
└────────────────────────────────────────────────────────────────────────────┘
```

---

## User Workflow Diagram

```
USER JOURNEY: From Setup to Visualization
═══════════════════════════════════════════════════════════════════════════

┌───────────────────────────────────────────────────────────────────────────┐
│ STEP 1: SETUP HIERARCHY (One-Time)                                       │
└───────────────────────────────────────────────────────────────────────────┘
                                  │
                                  ▼
                        ┌─────────────────┐
                        │ Create Customer │
                        │ "Acme Corp"     │
                        └────────┬────────┘
                                 │
                                 ▼
                        ┌─────────────────┐
                        │ Create BU       │
                        │ "Finance Team"  │
                        └────────┬────────┘
                                 │
                                 ▼
                        ┌─────────────────┐
                        │ Create Use Case │
                        │ "CRM Model"     │
                        │ Select: SQL     │
                        └────────┬────────┘
                                 │
                                 ▼
┌───────────────────────────────────────────────────────────────────────────┐
│ STEP 2: UPLOAD FILES                                                      │
└───────────────────────────────────────────────────────────────────────────┘
                                 │
              ┌──────────────────┼──────────────────┐
              ▼                  ▼                  ▼
      ┌──────────────┐  ┌───────────────┐  ┌─────────────┐
      │  SQL Files   │  │ Power BI      │  │  Diagrams   │
      │  .sql, .ddl  │  │ .pbix files   │  │  .png, .jpg │
      └──────┬───────┘  └───────┬───────┘  └──────┬──────┘
             │                  │                  │
             └──────────────────┴──────────────────┘
                                 │
                                 ▼
                    Saved to Unity Catalog Volume:
                    customers/{C}/{B}/{U}/inputs/
                                 │
                                 ▼
┌───────────────────────────────────────────────────────────────────────────┐
│ STEP 3: EXTRACT DEPENDENCIES (AI Processing)                             │
└───────────────────────────────────────────────────────────────────────────┘
                                 │
              ┌──────────────────┼──────────────────┐
              ▼                  ▼                  ▼
    ┌──────────────────┐ ┌──────────────┐ ┌──────────────────┐
    │  SQL Extractor   │ │ PBIX         │ │ Vision Extractor │
    │  Llama/Claude    │ │ Extractor    │ │ Claude/GPT-4V    │
    │                  │ │ Hierarchical │ │                  │
    │  • Parse DDL     │ │ • Unzip      │ │  • OCR text      │
    │  • Extract nodes │ │ • Parse JSON │ │  • Detect boxes  │
    │  • Find edges    │ │ • Hierarchy  │ │  • Find lines    │
    └─────────┬────────┘ └──────┬───────┘ └────────┬─────────┘
              │                 │                   │
              └─────────────────┴───────────────────┘
                                 │
                                 ▼
                    ┌────────────────────────┐
                    │ Format Results:        │
                    │ • nodes[]              │
                    │ • edges[]              │
                    │ • confidence           │
                    │ • metadata             │
                    └────────┬───────────────┘
                             │
                ┌────────────┴────────────┐
                ▼                         ▼
    ┌────────────────────┐    ┌──────────────────────┐
    │ Save to Volume:    │    │ Save to Lakebase:    │
    │ extracts/{type}/   │    │ INSERT INTO          │
    │ {session}.json     │    │ extractions          │
    └────────────────────┘    │ (metadata only)      │
                              └──────────────────────┘
                                 │
                                 ▼
┌───────────────────────────────────────────────────────────────────────────┐
│ STEP 4: VIEW GRAPH                                                        │
└───────────────────────────────────────────────────────────────────────────┘
                                 │
              ┌──────────────────┼──────────────────┐
              ▼                  ▼                  ▼
      ┌──────────────┐  ┌───────────────┐  ┌─────────────┐
      │ Table View   │  │  Graph View   │  │   Export    │
      │ • Filter     │  │  • Interactive│  │  • JSON     │
      │ • Search     │  │  • Layouts    │  │  • CSV      │
      │ • Sort       │  │  • Zoom/Pan   │  │  • PNG/SVG  │
      └──────────────┘  └───────────────┘  └─────────────┘
```

---

## Data Flow Diagram

```
DATA FLOW: Complete Extraction Pipeline
═══════════════════════════════════════════════════════════════════════════

  USER                                                              STORAGE
   │                                                                   │
   │ 1. Create Hierarchy                                              │
   ├────────────────────────────────────────┐                         │
   │                                        ▼                         │
   │                             ┌──────────────────┐                 │
   │                             │  Lakebase (PG)   │                 │
   │                             │  • customers     │                 │
   │                             │  • business_units│                 │
   │                             │  • usecases      │◀────────────────┤
   │                             └──────────────────┘                 │
   │                                                                   │
   │ 2. Upload Files                                                  │
   ├────────────────────────────────────────┐                         │
   │                                        ▼                         │
   │                             ┌──────────────────┐                 │
   │                             │   API Backend    │                 │
   │                             │  /upload-sources │                 │
   │                             └────────┬─────────┘                 │
   │                                      │                           │
   │                                      ▼                           │
   │                             ┌──────────────────┐                 │
   │                             │  Unity Catalog   │                 │
   │                             │  Volumes         │                 │
   │                             │  inputs/         │◀────────────────┤
   │                             └──────────────────┘                 │
   │                                                                   │
   │ 3. Start Extraction                                              │
   ├────────────────────────────────────────┐                         │
   │                                        ▼                         │
   │                             ┌──────────────────┐                 │
   │                             │   API Backend    │                 │
   │                             │  /extract-deps   │                 │
   │                             └────────┬─────────┘                 │
   │                                      │                           │
   │                                      ▼                           │
   │                             ┌──────────────────┐                 │
   │                             │  AI Model Layer  │                 │
   │                             │  • Llama/Claude  │                 │
   │                             │  • Vision AI     │                 │
   │                             └────────┬─────────┘                 │
   │                                      │                           │
   │                     ┌────────────────┴────────────────┐          │
   │                     ▼                                 ▼          │
   │          ┌──────────────────┐              ┌──────────────────┐ │
   │          │  Unity Catalog   │              │  Lakebase (PG)   │ │
   │          │  Volumes         │              │  • extractions   │ │
   │          │  extracts/       │◀─────────────│  (metadata)      │◀┤
   │          └──────────────────┘              └──────────────────┘ │
   │                                                                   │
   │ 4. View Results                                                  │
   ├────────────────────────────────────────┐                         │
   │                                        ▼                         │
   │                             ┌──────────────────┐                 │
   │                             │   Frontend UI    │                 │
   │                             │  • Table view    │                 │
   │                             │  • Graph view    │                 │
   │◀────────────────────────────│  • Export        │                 │
                                 └──────────────────┘                 │
```

---

## Technical Architecture

### Frontend Stack
- **Framework:** Next.js 16 (App Router)
- **Language:** TypeScript 5
- **UI Library:** React 18
- **Styling:** Tailwind CSS
- **Components:** shadcn/ui (Radix UI)
- **Visualization:** ReactFlow (graphs), Recharts (charts)
- **State Management:** React Context API
- **API Client:** Fetch API with custom `apiFetch` wrapper

### Backend Stack
- **Framework:** FastAPI
- **Language:** Python 3.9+
- **Async:** asyncio, asyncpg (PostgreSQL)
- **AI SDKs:** OpenAI SDK, Anthropic SDK
- **File Processing:** Pillow (images), zipfile (PBIX)
- **Validation:** Pydantic

### Data Storage
- **Metadata:** Databricks Lakebase (PostgreSQL)
  - Schema: customers, business_units, usecases, extractions
  - Indexes: For fast hierarchy queries
  - Auto-created via `schema.sql`

- **File Storage:** Unity Catalog Volumes
  - Structure: `customers/{C}/{B}/{U}/inputs/` (hierarchical)
  - Legacy: `inputs/{type}/{user}/{session}/` (flat)
  - Extracts: `customers/{C}/{B}/{U}/extracts/`

### AI Models
- **Text Models:** Llama 3.1 8B, Llama 3.3 70B, Claude Sonnet 4
- **Vision Models:** Claude 3.5 Sonnet Vision, GPT-4 Vision
- **Serving:** Databricks Model Serving or Direct API

### Authentication
- **Databricks Apps:** OAuth (automatic)
- **Local Dev:** Token-based (optional)
- **API:** Service Principal for model access

---

## Deployment Architecture

```
PRODUCTION DEPLOYMENT (Databricks Apps)
═══════════════════════════════════════════════════════════════════════════

                           ┌─────────────────────────────┐
                           │  Databricks Workspace       │
                           └─────────────────────────────┘
                                        │
                    ┌───────────────────┼───────────────────┐
                    ▼                   ▼                   ▼
         ┌──────────────────┐ ┌─────────────────┐ ┌──────────────────┐
         │  Frontend App    │ │  Backend App    │ │  Model Serving   │
         │  (Next.js)       │ │  (FastAPI)      │ │  Endpoints       │
         │                  │ │                  │ │                  │
         │  • OAuth login   │ │  • REST API     │ │  • Llama 8B/70B  │
         │  • Static export │ │  • Background   │ │  • Claude S4     │
         │  • Edge runtime  │ │    tasks        │ │  • Vision AI     │
         └──────────────────┘ └─────────────────┘ └──────────────────┘
                    │                   │                   │
                    └───────────────────┴───────────────────┘
                                        │
                    ┌───────────────────┼───────────────────┐
                    ▼                   ▼                   ▼
         ┌──────────────────┐ ┌─────────────────┐ ┌──────────────────┐
         │  Lakebase        │ │  Unity Catalog  │ │  Secrets         │
         │  (PostgreSQL)    │ │  Volumes        │ │  Management      │
         │                  │ │                  │ │                  │
         │  • Metadata DB   │ │  • File storage │ │  • API tokens    │
         │  • Auto-managed  │ │  • Persistent   │ │  • Credentials   │
         └──────────────────┘ └─────────────────┘ └──────────────────┘
```

---

## Security Architecture

```
AUTHENTICATION & AUTHORIZATION FLOW
═══════════════════════════════════════════════════════════════════════════

  USER                    FRONTEND                  BACKEND
   │                         │                         │
   │ 1. Access app URL       │                         │
   ├────────────────────────>│                         │
   │                         │                         │
   │ 2. Redirect to OAuth    │                         │
   │<────────────────────────┤                         │
   │                         │                         │
   │ 3. Databricks login     │                         │
   ├─────────────────────────┼─────────────────────────>
   │                         │                         │
   │ 4. OAuth token          │                         │
   │<────────────────────────┼─────────────────────────┤
   │                         │                         │
   │ 5. API requests         │                         │
   ├────────────────────────>│ 6. Validate token       │
   │   (with token)          ├────────────────────────>│
   │                         │                         │
   │                         │ 7. Authorized           │
   │                         │<────────────────────────┤
   │                         │                         │
   │                         │ 8. Access resources     │
   │                         │    • Lakebase           │
   │                         │    • Volumes            │
   │                         │    • Models             │
   │                         │                         │
```

**Security Features:**
- OAuth authentication (Databricks Apps)
- Token validation on every API request
- Service Principal for model access
- Encrypted credentials in Secrets
- Row-level security (customer/user isolation)
- HTTPS/TLS for all connections

---

## Performance Characteristics

### Extraction Speed
- **Small files (<10K chars):** 5-10 seconds
- **Medium files (10-50K chars):** 10-20 seconds
- **Large files (50-100K chars):** 20-40 seconds
- **Very large files (>100K):** Hierarchical extraction (1-5 minutes)

### Scalability
- **Hierarchical storage:** Supports 1000s of customers/BUs/use cases
- **Concurrent extractions:** Background tasks with polling
- **Lakebase indexing:** Fast queries even with 100K+ extractions
- **Volume partitioning:** Isolated storage per customer

### Cost Optimization
- **Foundation models:** 60-90% cheaper than fine-tuning
- **Ensemble strategy:** Optional (use single model for cost savings)
- **Caching:** Session results cached in volumes
- **Batch processing:** Run tests in batches to optimize API calls

---

**Version:** 3.0.0  
**Last Updated:** November 30, 2024  
**Architecture:** Hierarchical Multi-Tenant with AI Foundation Models

