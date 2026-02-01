# Projects and Context Management System

## Problem Statement

### Current Limitations

**Today's Reality:**
- Customer has **5 Oracle databases**, **3 Power BI workspaces**, **10 architecture diagrams**
- They run **18 separate extractions** (5 SQL + 3 Power BI + 10 diagrams)
- Each extraction creates an isolated session with no relationship to others
- **No organization**: All extractions appear in a flat list
- **No context**: Can't tell which Power BI dataset connects to which SQL database
- **No grouping**: Can't organize by business domain (Sales, Finance, HR)
- **Lost work**: Hard to find previous extractions months later
- **No unified view**: Can't see "all dependencies for the Sales Migration Project"

### Real Customer Scenarios

#### Scenario 1: Large-Scale Migration
```
Project: "Oracle to Databricks Migration 2024"
├── Sales System (Oracle DB1)
│   ├── SQL extraction (150 tables, 80 views, 45 procedures)
│   ├── Power BI extraction (5 datasets, 23 reports)
│   ├── ERD diagram extraction (legacy_sales_erd.pdf)
│   └── Architecture doc extraction (sales_architecture.png)
├── Finance System (Oracle DB2)
│   ├── SQL extraction (200 tables, 120 views)
│   ├── Power BI extraction (8 datasets, 45 reports)
│   └── Data flow diagram (finance_etl.png)
├── HR System (SQL Server)
│   ├── SQL extraction (80 tables, 30 views)
│   └── Power BI extraction (3 datasets, 12 reports)
└── Customer Service (PostgreSQL)
    ├── SQL extraction (120 tables, 50 views)
    └── Power BI extraction (2 datasets, 8 reports)

TOTAL: 18 extractions across 4 systems
NEED: Unified view showing all dependencies and cross-system impacts
```

#### Scenario 2: Technical Debt Assessment
```
Project: "Q4 2024 Technical Debt Cleanup"
├── Production SQL (current state)
├── Documentation Diagrams (what we think we have)
└── Power BI Reports (what business actually uses)

QUESTION: Which SQL objects are documented? Used? Orphaned?
NEED: Compare all three sources to find discrepancies
```

#### Scenario 3: Multi-Tenant SaaS Analysis
```
Project: "Multi-Tenant Database Analysis"
├── Tenant A (SQL extraction)
├── Tenant B (SQL extraction)
├── Tenant C (SQL extraction)
├── Shared Services (SQL extraction)
└── Common Power BI (shared across tenants)

NEED: Understand shared vs tenant-specific dependencies
```

---

## Proposed Solution: 3-Level Hierarchy

```
WORKSPACE (Tenant/Organization Level)
└── PROJECT (Initiative/Migration Level)
    └── FOLDER (System/Domain Level)
        └── EXTRACTION (Individual Source)
            └── OBJECTS (Tables, Views, Reports, etc.)
```

### Level 1: Workspace (Multi-tenancy)

**Purpose**: Isolate different organizations/tenants

```
Workspace: "Acme Corporation"
├── Projects: 15
├── Total Extractions: 147
├── Members: 25 users
├── Created: Jan 2024
└── Owner: john.doe@acme.com
```

**Features**:
- User access control (who can view/edit)
- Billing/usage tracking
- Workspace-level settings
- Cross-project search

**Implementation**: 
- Use Databricks workspace_id (already isolated)
- Or separate workspaces table for multi-org hosting

---

### Level 2: Project (Migration/Initiative Level)

**Purpose**: Group related extractions for a specific business initiative

```json
{
  "project_id": "proj_oracle_migration_2024",
  "workspace_id": "ws_acme_corp",
  "name": "Oracle to Databricks Migration 2024",
  "description": "Migrate all Oracle databases to Databricks by Q2 2025",
  "status": "active",  // active, archived, completed
  "tags": ["migration", "oracle", "databricks", "high-priority"],
  "business_context": {
    "initiative": "Cloud Transformation",
    "budget": "$2M",
    "timeline": "6 months",
    "stakeholders": ["CTO", "VP Engineering", "Data Platform Team"]
  },
  "metadata": {
    "created_at": "2024-01-15T10:00:00Z",
    "created_by": "john.doe@acme.com",
    "last_updated": "2024-11-23T15:30:00Z",
    "total_folders": 4,
    "total_extractions": 18,
    "total_objects": 1247
  },
  "settings": {
    "default_merge_strategy": "auto",  // How to merge extractions in this project
    "enable_cross_source_linking": true,
    "enable_auto_tagging": true
  }
}
```

**Project Dashboard**:
- Overview metrics: # folders, # extractions, # objects
- Recent activity: Latest extractions, updates
- Quick links: Jump to any folder/extraction
- Unified graph view: All extractions merged
- Export: Entire project as JSON/CSV/PDF

---

### Level 3: Folder (System/Domain Level)

**Purpose**: Organize extractions by business domain, application, or data source

```json
{
  "folder_id": "folder_sales_system",
  "project_id": "proj_oracle_migration_2024",
  "name": "Sales System",
  "description": "All dependencies for the legacy Oracle sales database and related BI reports",
  "folder_type": "system",  // system, domain, application, custom
  "icon": "shopping-cart",
  "color": "#3b82f6",
  "business_context": {
    "system_name": "Oracle Sales DB (PROD-SALES-01)",
    "business_owner": "Sarah Chen (VP Sales)",
    "technical_owner": "Mike Johnson (Database Team)",
    "criticality": "CRITICAL",  // Impacts $50M annual revenue
    "migration_wave": 1,  // Must migrate first
    "dependencies": ["Finance System for billing", "Customer Service for tickets"]
  },
  "extractions": [
    {
      "extraction_id": "ext_001",
      "source_type": "sql",
      "source_product": "Oracle",
      "name": "PROD-SALES-01 Database",
      "extracted_at": "2024-11-20T10:00:00Z",
      "object_counts": {
        "tables": 150,
        "views": 80,
        "procedures": 45,
        "functions": 20
      }
    },
    {
      "extraction_id": "ext_002",
      "source_type": "powerbi",
      "name": "Sales Analytics Workspace",
      "extracted_at": "2024-11-21T14:00:00Z",
      "object_counts": {
        "datasets": 5,
        "reports": 23,
        "measures": 87,
        "visuals": 156
      }
    },
    {
      "extraction_id": "ext_003",
      "source_type": "image",
      "name": "Legacy Sales ERD Diagram",
      "extracted_at": "2024-11-21T15:00:00Z",
      "object_counts": {
        "tables": 145,
        "relationships": 89
      }
    }
  ],
  "cross_source_mappings": [
    {
      "mapping_type": "powerbi_to_sql",
      "powerbi_dataset": "Dataset.SalesAnalytics",
      "sql_connection": "PROD-SALES-01",
      "mapped_tables": [
        {
          "powerbi_table": "Table.Sales",
          "sql_table": "Table.sales_transactions",
          "confidence": 0.95,
          "mapping_method": "auto"  // auto-detected or manually confirmed
        },
        {
          "powerbi_table": "Table.Customers", 
          "sql_table": "Table.customer_master",
          "confidence": 0.92,
          "mapping_method": "manual"
        }
      ]
    },
    {
      "mapping_type": "diagram_to_sql",
      "diagram_object": "Table.sales_transactions (from ERD)",
      "sql_object": "Table.sales_transactions",
      "validation_status": "match",  // match, mismatch, missing_in_code, missing_in_diagram
      "differences": []
    }
  ],
  "unified_graph": {
    "total_nodes": 850,
    "total_edges": 1240,
    "last_merged": "2024-11-21T16:00:00Z",
    "merge_strategy": "union",  // How to combine extractions
    "confidence_threshold": 0.7
  },
  "metadata": {
    "created_at": "2024-01-15T11:00:00Z",
    "last_extraction": "2024-11-21T15:00:00Z"
  }
}
```

**Folder View**:
- List of all extractions in this folder
- Quick stats per extraction
- Unified dependency graph (merge all extractions)
- Cross-source mapping table
- Business context panel

---

### Level 4: Extraction (Individual Source)

**Purpose**: Single extraction from one data source (existing concept, enhanced with context)

```json
{
  "extraction_id": "ext_001",
  "folder_id": "folder_sales_system",
  "project_id": "proj_oracle_migration_2024",
  "workspace_id": "ws_acme_corp",
  
  // Existing fields
  "source_type": "sql",
  "source_product": "Oracle",
  "model_used": "claude-sonnet-4",
  "extracted_at": "2024-11-20T10:00:00Z",
  "nodes": [...],
  "edges": [...],
  
  // NEW: Context and metadata
  "name": "PROD-SALES-01 Database",
  "description": "Production Oracle sales database - primary revenue system",
  "tags": ["oracle", "production", "sales", "critical"],
  "connection_info": {
    "host": "prod-sales-01.acme.com",
    "database": "SALES",
    "schema": "SALES_PROD",
    "connection_string": "jdbc:oracle:thin:@prod-sales-01:1521:SALES"
  },
  "business_context": {
    "purpose": "Stores all sales transactions, customer data, and product catalog",
    "data_volume": "2.5TB",
    "daily_growth": "500MB/day",
    "criticality": "CRITICAL",
    "uptime_sla": "99.9%"
  },
  "migration_context": {
    "target_platform": "Databricks",
    "target_schema": "sales_prod",
    "migration_wave": 1,
    "estimated_effort": "6 weeks",
    "assigned_to": "Database Migration Team"
  }
}
```

---

## Key Features

### 1. Cross-Source Linking and Mapping

**Problem**: Customer extracts Power BI + SQL but can't connect them

**Solution**: Automatic and manual mapping between sources

#### Auto-Detection (AI-Powered)
```python
# When extracting Power BI after SQL
def auto_link_powerbi_to_sql(powerbi_dataset, sql_extractions):
    """
    Analyze Power BI connection strings and table names
    Match to SQL database extractions in same folder/project
    """
    matches = []
    
    # 1. Parse Power BI data source connection string
    # "Data Source=prod-sales-01.acme.com;Initial Catalog=SALES"
    
    # 2. Find SQL extraction with same host/database
    for sql_ext in sql_extractions:
        if sql_ext.connection_info.host == "prod-sales-01.acme.com":
            # 3. Match Power BI tables to SQL tables by name similarity
            for pbi_table in powerbi_dataset.tables:
                best_match = fuzzy_match(pbi_table.name, sql_ext.tables)
                if best_match.confidence > 0.8:
                    matches.append({
                        "powerbi_table": pbi_table,
                        "sql_table": best_match.table,
                        "confidence": best_match.confidence,
                        "method": "auto"
                    })
    
    return matches
```

#### Manual Mapping (UI)
```
UI: Cross-Source Mapping Page
┌────────────────────────────────────────────────────┐
│ Map Power BI Dataset to SQL Database               │
├────────────────────────────────────────────────────┤
│                                                    │
│ Power BI Dataset: "Sales Analytics"               │
│ ├── Table: Sales (23 columns)                     │
│ │   └── Map to → [Dropdown: SQL tables]           │
│ │                 ✓ sales_transactions (matched)   │
│ │                                                  │
│ ├── Table: Customers (15 columns)                 │
│ │   └── Map to → [Dropdown: SQL tables]           │
│ │                 ✓ customer_master (matched)      │
│ │                                                  │
│ └── Table: Products (12 columns)                  │
│     └── Map to → [Dropdown: SQL tables]           │
│                   ⚠ No match found                 │
│                   [Manually select...]             │
│                                                    │
│ [Auto-detect mappings] [Save mappings]            │
└────────────────────────────────────────────────────┘
```

#### Validation
```
Compare SQL extraction vs Diagram extraction:
┌────────────────────────────────────────────────────┐
│ Validation: SQL Code vs ERD Diagram               │
├────────────────────────────────────────────────────┤
│                                                    │
│ ✓ 145 tables match (both sources)                 │
│ ⚠ 5 tables in code but not in diagram             │
│   - temp_staging_2023 (likely temporary)          │
│   - sales_backup_nov (likely ad-hoc)              │
│   - test_customer_data (test table)               │
│                                                    │
│ ⚠ 3 tables in diagram but not in code             │
│   - legacy_orders (deprecated?)                    │
│   - future_product_catalog (planned?)             │
│                                                    │
│ 🔍 Recommendation: Review 8 discrepancies          │
│    These may indicate technical debt or outdated  │
│    documentation.                                  │
│                                                    │
│ [View details] [Export report]                    │
└────────────────────────────────────────────────────┘
```

---

### 2. Unified Graph View

**Problem**: Customer has 18 extractions, wants ONE master dependency graph

**Solution**: Merge all extractions in a folder/project into unified view

#### Merge Strategies

**Strategy 1: Union (Default)**
- Combine all nodes and edges from all extractions
- Keep duplicates if they appear in multiple sources (different confidence scores)
- Show provenance: "This table appears in SQL extraction AND diagram extraction"

**Strategy 2: Intersection**
- Only show objects that appear in ALL sources
- Use case: "Show me only what's documented in diagrams AND exists in code"

**Strategy 3: Prioritized (SQL > Power BI > Images)**
- If same object in multiple sources, use highest confidence source
- SQL extraction = ground truth, diagrams = validation

**Strategy 4: Custom**
- User defines rules: "Use SQL for tables, Power BI for measures, Images for relationships"

#### Implementation
```python
def merge_extractions(extractions, strategy="union"):
    """
    Merge multiple extractions into unified graph
    """
    unified_graph = {
        "nodes": [],
        "edges": [],
        "provenance": {}  # Track which source each object came from
    }
    
    for extraction in extractions:
        for node in extraction.nodes:
            # Check if node already exists (by ID or name matching)
            existing_node = find_matching_node(unified_graph.nodes, node)
            
            if existing_node:
                # Node appears in multiple sources - MERGE
                existing_node["sources"].append(extraction.source_type)
                existing_node["confidence"] = max(
                    existing_node["confidence"], 
                    node["confidence"]
                )
                existing_node["appears_in"] = {
                    "sql": extraction.source_type == "sql",
                    "powerbi": extraction.source_type == "powerbi",
                    "diagram": extraction.source_type == "image"
                }
            else:
                # New node - ADD
                node["sources"] = [extraction.source_type]
                node["appears_in"] = {
                    "sql": extraction.source_type == "sql",
                    "powerbi": extraction.source_type == "powerbi",
                    "diagram": extraction.source_type == "image"
                }
                unified_graph["nodes"].append(node)
        
        # Repeat for edges
        for edge in extraction.edges:
            # Similar merging logic for edges
            ...
    
    return unified_graph
```

#### Unified Graph UI
```
┌────────────────────────────────────────────────────────────┐
│ Unified Graph: Sales System (3 sources merged)            │
├────────────────────────────────────────────────────────────┤
│                                                            │
│ Sources:                                                   │
│ ☑ SQL Extraction (295 objects)                            │
│ ☑ Power BI Extraction (271 objects)                       │
│ ☑ ERD Diagram (234 objects)                               │
│                                                            │
│ Merge Strategy: [Union ▼]                                 │
│                                                            │
│ Results:                                                   │
│ • 850 total nodes                                          │
│ • 1,240 total edges                                        │
│ • 187 nodes appear in multiple sources ✓                  │
│ • 8 discrepancies found ⚠                                  │
│                                                            │
│ [View Graph] [View Discrepancies] [Export]                │
│                                                            │
│ ┌─────────────────────────────────────────────────────┐   │
│ │         Interactive Graph Visualization             │   │
│ │                                                      │   │
│ │   Legend:                                            │   │
│ │   ● Green node = In all 3 sources (validated)       │   │
│ │   ● Blue node = In SQL + Power BI                    │   │
│ │   ● Orange node = Only in 1 source (verify)         │   │
│ │                                                      │   │
│ │   [Force Layout] [Hierarchical] [Circular]          │   │
│ │                                                      │   │
│ └─────────────────────────────────────────────────────┘   │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

---

### 3. Project/Folder Navigation

**New Navigation Structure**:

```
┌──────────────────────────────────────────────────────────┐
│ DataGraph AI                                 [User Menu] │
├──────────────────────────────────────────────────────────┤
│                                                          │
│ 📁 Projects                                              │
│                                                          │
│ My Projects (3)                                          │
│ ├─ 🔵 Oracle to Databricks Migration 2024               │
│ │   └─ 4 folders, 18 extractions                        │
│ ├─ 🟢 Technical Debt Cleanup Q4                          │
│ │   └─ 2 folders, 6 extractions                         │
│ └─ 🟡 Multi-Tenant Analysis                              │
│     └─ 5 folders, 12 extractions                        │
│                                                          │
│ Shared Projects (1)                                      │
│ └─ 📊 Enterprise Data Catalog                            │
│     └─ 12 folders, 47 extractions                       │
│                                                          │
│ [+ New Project]                                          │
│                                                          │
├──────────────────────────────────────────────────────────┤
│                                                          │
│ Recently Viewed                                          │
│ • Sales System (folder)                                  │
│ • Finance System ERD (extraction)                        │
│ • HR Database (extraction)                               │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

**Project Detail Page**:

```
┌──────────────────────────────────────────────────────────────┐
│ ← Projects / Oracle to Databricks Migration 2024            │
├──────────────────────────────────────────────────────────────┤
│                                                              │
│ Oracle to Databricks Migration 2024                         │
│ Migrate all Oracle databases to Databricks by Q2 2025       │
│                                                              │
│ Status: Active  |  4 folders  |  18 extractions             │
│ Owner: John Doe  |  Created: Jan 15, 2024                   │
│                                                              │
│ ┌───────────────────────────────────────────────────────┐   │
│ │ Quick Stats                                           │   │
│ │ • 1,247 total objects across all folders              │   │
│ │ • 2,456 dependencies identified                       │   │
│ │ • 187 cross-source validations complete               │   │
│ │ • 95% confidence average                              │   │
│ └───────────────────────────────────────────────────────┘   │
│                                                              │
│ 📁 Folders                                                   │
│                                                              │
│ ┌─────────────────────────────────────────────────────┐     │
│ │ 🛒 Sales System                         ⭐ Critical │     │
│ │ 3 extractions  |  850 objects  |  Wave 1           │     │
│ │ [View] [Unified Graph] [Impact Analysis]           │     │
│ └─────────────────────────────────────────────────────┘     │
│                                                              │
│ ┌─────────────────────────────────────────────────────┐     │
│ │ 💰 Finance System                       ⭐ Critical │     │
│ │ 3 extractions  |  720 objects  |  Wave 1           │     │
│ │ [View] [Unified Graph] [Impact Analysis]           │     │
│ └─────────────────────────────────────────────────────┘     │
│                                                              │
│ ┌─────────────────────────────────────────────────────┐     │
│ │ 👥 HR System                              ⚠️ High   │     │
│ │ 2 extractions  |  320 objects  |  Wave 2           │     │
│ │ [View] [Unified Graph] [Impact Analysis]           │     │
│ └─────────────────────────────────────────────────────┘     │
│                                                              │
│ ┌─────────────────────────────────────────────────────┐     │
│ │ 📞 Customer Service                        🟢 Medium│     │
│ │ 2 extractions  |  290 objects  |  Wave 3           │     │
│ │ [View] [Unified Graph] [Impact Analysis]           │     │
│ └─────────────────────────────────────────────────────┘     │
│                                                              │
│ [+ New Folder]  [View All Extractions]  [Project Settings] │
│                                                              │
│ 🎯 Actions                                                   │
│ • View unified graph (all folders merged)                   │
│ • Cross-folder impact analysis                              │
│ • Generate migration plan                                   │
│ • Export project report                                     │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

**Folder Detail Page**:

```
┌──────────────────────────────────────────────────────────────┐
│ ← Project / Sales System                                     │
├──────────────────────────────────────────────────────────────┤
│                                                              │
│ 🛒 Sales System                                              │
│ All dependencies for Oracle sales database and BI reports   │
│                                                              │
│ Criticality: CRITICAL  |  Migration Wave: 1                 │
│ Business Owner: Sarah Chen (VP Sales)                       │
│ Technical Owner: Mike Johnson (Database Team)               │
│                                                              │
│ ┌───────────────────────────────────────────────────────┐   │
│ │ Folder Stats                                          │   │
│ │ • 3 extractions                                       │   │
│ │ • 850 total objects (merged)                          │   │
│ │ • 1,240 dependencies                                  │   │
│ │ • Last updated: Nov 21, 2024                          │   │
│ └───────────────────────────────────────────────────────┘   │
│                                                              │
│ 📊 Extractions                                               │
│                                                              │
│ ┌─────────────────────────────────────────────────────┐     │
│ │ 🗄️ PROD-SALES-01 Database                           │     │
│ │ Source: Oracle  |  Extracted: Nov 20, 2024          │     │
│ │ 295 objects (150 tables, 80 views, 45 procs, 20 fns)│     │
│ │ Model: Claude Sonnet 4  |  Confidence: 94%          │     │
│ │ [View] [Re-extract] [Export] [Delete]               │     │
│ └─────────────────────────────────────────────────────┘     │
│                                                              │
│ ┌─────────────────────────────────────────────────────┐     │
│ │ 📊 Sales Analytics Workspace                        │     │
│ │ Source: Power BI  |  Extracted: Nov 21, 2024        │     │
│ │ 271 objects (5 datasets, 23 reports, 87 measures)   │     │
│ │ Model: Claude Sonnet 4  |  Confidence: 96%          │     │
│ │ ✓ Linked to PROD-SALES-01 (15 tables mapped)        │     │
│ │ [View] [Re-extract] [Export] [Delete]               │     │
│ └─────────────────────────────────────────────────────┘     │
│                                                              │
│ ┌─────────────────────────────────────────────────────┐     │
│ │ 📄 Legacy Sales ERD Diagram                         │     │
│ │ Source: Image (PDF)  |  Extracted: Nov 21, 2024     │     │
│ │ 234 objects (145 tables, 89 relationships)          │     │
│ │ Model: Claude Vision  |  Confidence: 91%            │     │
│ │ ⚠️ 8 discrepancies with SQL extraction               │     │
│ │ [View] [Re-extract] [Export] [Delete]               │     │
│ └─────────────────────────────────────────────────────┘     │
│                                                              │
│ [+ Add Extraction]                                           │
│                                                              │
│ 🔗 Cross-Source Mappings                                     │
│ • Power BI → SQL: 15 tables mapped (3 auto, 12 manual)      │
│ • Diagram → SQL: 145 validated, 8 discrepancies              │
│ [Manage Mappings]                                            │
│                                                              │
│ 🎯 Actions                                                   │
│ • [View Unified Graph] - All 3 sources merged                │
│ • [Impact Analysis] - Cross-source impact                    │
│ • [Validate Consistency] - Find discrepancies                │
│ • [Export Folder] - Download all extractions                 │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

---

### 4. Workflow: From Upload to Unified View

#### Step 1: Create Project
```
User: "I want to start a new migration project"

Action: Click [+ New Project]
Form:
  - Name: "Oracle to Databricks Migration 2024"
  - Description: "Migrate all Oracle databases..."
  - Tags: oracle, databricks, migration
  - Business Context (optional):
    - Initiative: Cloud Transformation
    - Budget: $2M
    - Timeline: 6 months

Result: Project created with empty folders
```

#### Step 2: Create Folders (Organize by System/Domain)
```
User: "I have 4 systems to analyze"

Action: In project, click [+ New Folder] (repeat 4x)
Folders:
  - Sales System
  - Finance System  
  - HR System
  - Customer Service

For each folder, add metadata:
  - Criticality: CRITICAL / HIGH / MEDIUM / LOW
  - Business Owner
  - Technical Owner
  - Migration Wave: 1, 2, 3, etc.
```

#### Step 3: Extract from Each Source (Per Folder)
```
User: "Let me extract dependencies from the Sales System"

Navigate to: Sales System folder
Click: [+ Add Extraction]

Extraction 1: SQL Database
  - Upload SQL files from PROD-SALES-01
  - Select model: Claude Sonnet 4
  - Name: "PROD-SALES-01 Database"
  - Add connection info (host, database, schema)
  - Extract → 295 objects found

Extraction 2: Power BI Workspace
  - Upload Power BI JSON from Sales workspace
  - Select model: Claude Sonnet 4
  - Name: "Sales Analytics Workspace"
  - Extract → 271 objects found
  - System auto-detects connection to PROD-SALES-01 ✓
  - Prompt: "We found 15 matching tables. Confirm mappings?"

Extraction 3: ERD Diagram
  - Upload legacy_sales_erd.pdf
  - Use Vision AI: Claude Vision
  - Name: "Legacy Sales ERD Diagram"
  - Extract → 234 objects found
  - System compares to SQL extraction
  - Alert: "8 discrepancies found between diagram and code"
```

#### Step 4: Map Cross-Source Dependencies
```
User: "Let me link Power BI to SQL"

Navigate to: Cross-Source Mappings (in folder)

Auto-detected mappings shown:
  ✓ Power BI Table "Sales" → SQL Table "sales_transactions" (95% confidence)
  ✓ Power BI Table "Customers" → SQL Table "customer_master" (92% confidence)
  ⚠️ Power BI Table "Products" → No match found

User manually maps:
  Power BI Table "Products" → SQL Table "product_catalog"

Save mappings → System can now trace Power BI reports to SQL tables
```

#### Step 5: View Unified Graph
```
User: "Show me all dependencies for the Sales System"

Navigate to: Sales System folder
Click: [View Unified Graph]

Result: 
  - All 3 extractions merged into single graph
  - 850 nodes, 1,240 edges
  - Color-coded by source:
    - Green: Appears in all 3 sources (validated ✓)
    - Blue: Appears in 2 sources
    - Orange: Appears in 1 source only (may need verification)
  
User can filter:
  - Show only tables that are in diagrams but NOT in code (technical debt)
  - Show only Power BI reports that use SQL tables
  - Show cross-database dependencies
```

#### Step 6: Cross-Folder Analysis
```
User: "What if I change a table in Sales? Does it impact Finance?"

Navigate to: Project level
Click: [Cross-Folder Impact Analysis]

Select object: Table.sales_transactions (from Sales System)

Result:
  Within Sales System:
    - 15 views depend on it
    - 8 Power BI reports use it
    
  Cross-Folder Impact:
    - Finance System → Procedure.calculate_commissions references it
    - Customer Service → View.customer_orders_summary references it
    
  RISK: HIGH - Impacts multiple systems ⚠️
```

---

## Database Schema

### Tables

```sql
-- Workspaces (Multi-tenancy)
CREATE TABLE workspaces (
    workspace_id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    owner_email VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    settings JSON
);

-- Projects
CREATE TABLE projects (
    project_id VARCHAR(50) PRIMARY KEY,
    workspace_id VARCHAR(50) REFERENCES workspaces(workspace_id),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    status VARCHAR(20) DEFAULT 'active',  -- active, archived, completed
    tags TEXT[],
    business_context JSON,
    settings JSON,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_by VARCHAR(255),
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Folders
CREATE TABLE folders (
    folder_id VARCHAR(50) PRIMARY KEY,
    project_id VARCHAR(50) REFERENCES projects(project_id),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    folder_type VARCHAR(50),  -- system, domain, application, custom
    icon VARCHAR(50),
    color VARCHAR(20),
    business_context JSON,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    display_order INT DEFAULT 0
);

-- Extractions (enhanced)
CREATE TABLE extractions (
    extraction_id VARCHAR(50) PRIMARY KEY,
    folder_id VARCHAR(50) REFERENCES folders(folder_id),
    project_id VARCHAR(50) REFERENCES projects(project_id),
    workspace_id VARCHAR(50) REFERENCES workspaces(workspace_id),
    
    -- Existing fields
    source_type VARCHAR(20),  -- sql, powerbi, image
    source_product VARCHAR(50),
    model_used VARCHAR(100),
    extracted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    -- NEW fields
    name VARCHAR(255),
    description TEXT,
    tags TEXT[],
    connection_info JSON,
    business_context JSON,
    migration_context JSON,
    
    -- Data
    nodes JSON,
    edges JSON,
    metadata JSON
);

-- Cross-Source Mappings
CREATE TABLE cross_source_mappings (
    mapping_id VARCHAR(50) PRIMARY KEY,
    folder_id VARCHAR(50) REFERENCES folders(folder_id),
    mapping_type VARCHAR(50),  -- powerbi_to_sql, diagram_to_sql, etc.
    source_extraction_id VARCHAR(50) REFERENCES extractions(extraction_id),
    target_extraction_id VARCHAR(50) REFERENCES extractions(extraction_id),
    mappings JSON,  -- Array of object-to-object mappings
    validation_results JSON,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_by VARCHAR(255),
    confidence FLOAT
);

-- Unified Graphs (cached merged views)
CREATE TABLE unified_graphs (
    graph_id VARCHAR(50) PRIMARY KEY,
    folder_id VARCHAR(50) REFERENCES folders(folder_id),
    merge_strategy VARCHAR(50),
    source_extractions VARCHAR(50)[],  -- Array of extraction IDs
    nodes JSON,
    edges JSON,
    provenance JSON,  -- Which source each object came from
    metadata JSON,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- User Access Control
CREATE TABLE project_members (
    project_id VARCHAR(50) REFERENCES projects(project_id),
    user_email VARCHAR(255),
    role VARCHAR(20),  -- owner, editor, viewer
    added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    added_by VARCHAR(255),
    PRIMARY KEY (project_id, user_email)
);
```

---

## API Endpoints

### Projects

```python
# Create project
POST /api/projects
{
  "name": "Oracle to Databricks Migration 2024",
  "description": "...",
  "tags": ["migration", "oracle"],
  "business_context": {...}
}

# List projects
GET /api/projects
GET /api/projects?status=active
GET /api/projects?tag=migration

# Get project details
GET /api/projects/{project_id}

# Update project
PUT /api/projects/{project_id}

# Delete project (and all folders/extractions)
DELETE /api/projects/{project_id}

# Get project stats
GET /api/projects/{project_id}/stats
# Returns: total folders, extractions, objects, etc.
```

### Folders

```python
# Create folder
POST /api/projects/{project_id}/folders
{
  "name": "Sales System",
  "folder_type": "system",
  "business_context": {...}
}

# List folders in project
GET /api/projects/{project_id}/folders

# Get folder details (with extractions)
GET /api/folders/{folder_id}

# Update folder
PUT /api/folders/{folder_id}

# Delete folder (and all extractions)
DELETE /api/folders/{folder_id}

# Get unified graph for folder
GET /api/folders/{folder_id}/unified-graph
GET /api/folders/{folder_id}/unified-graph?strategy=union
```

### Extractions

```python
# Create extraction (upload + extract)
POST /api/folders/{folder_id}/extractions
{
  "source_type": "sql",
  "name": "PROD-SALES-01 Database",
  "files": [...],
  "model": "claude-sonnet-4",
  "connection_info": {...},
  "business_context": {...}
}

# List extractions in folder
GET /api/folders/{folder_id}/extractions

# Get extraction details
GET /api/extractions/{extraction_id}

# Update extraction metadata (not data)
PUT /api/extractions/{extraction_id}

# Re-run extraction
POST /api/extractions/{extraction_id}/re-extract

# Delete extraction
DELETE /api/extractions/{extraction_id}

# Move extraction to different folder
POST /api/extractions/{extraction_id}/move
{
  "target_folder_id": "folder_xyz"
}
```

### Cross-Source Mapping

```python
# Auto-detect mappings
POST /api/folders/{folder_id}/auto-link
{
  "source_extraction_id": "ext_powerbi_001",
  "target_extraction_id": "ext_sql_001"
}
# Returns: Suggested mappings with confidence scores

# Create/update mapping
POST /api/folders/{folder_id}/mappings
{
  "mapping_type": "powerbi_to_sql",
  "source_extraction_id": "ext_powerbi_001",
  "target_extraction_id": "ext_sql_001",
  "mappings": [
    {
      "source_object": "Table.Sales",
      "target_object": "Table.sales_transactions",
      "confidence": 0.95,
      "method": "manual"
    }
  ]
}

# Get mappings for folder
GET /api/folders/{folder_id}/mappings

# Validate mappings (compare objects)
POST /api/folders/{folder_id}/mappings/{mapping_id}/validate
# Returns: Differences, missing objects, etc.
```

### Unified Graphs

```python
# Generate unified graph
POST /api/folders/{folder_id}/unified-graph
{
  "strategy": "union",  // union, intersection, prioritized, custom
  "extractions": ["ext_001", "ext_002", "ext_003"],
  "confidence_threshold": 0.7
}

# Get cached unified graph
GET /api/folders/{folder_id}/unified-graph

# Find discrepancies
GET /api/folders/{folder_id}/discrepancies
# Returns: Objects in one source but not others
```

### Cross-Folder Analysis

```python
# Cross-folder impact analysis
POST /api/projects/{project_id}/cross-folder-impact
{
  "object_id": "Table.sales_transactions",
  "source_folder_id": "folder_sales"
}
# Returns: Impact across all folders in project

# Project-wide unified graph
GET /api/projects/{project_id}/unified-graph
# Merges ALL folders
```

---

## Frontend Pages

### New Pages to Build

1. **`/projects`** - Projects list page
2. **`/projects/{id}`** - Project detail page (folders list)
3. **`/projects/{id}/folders/{id}`** - Folder detail page (extractions list)
4. **`/projects/{id}/folders/{id}/unified-graph`** - Unified graph view
5. **`/projects/{id}/folders/{id}/mappings`** - Cross-source mapping management
6. **`/projects/{id}/folders/{id}/discrepancies`** - Validation and discrepancy view
7. **`/projects/{id}/cross-folder-impact`** - Cross-folder impact analysis

### Updated Pages

1. **`/upload`** → Now uploads to a **folder** (not standalone)
2. **`/extract`** → Now creates **extraction within folder**
3. **Navigation sidebar** → Projects-first navigation

---

## Migration Path (For Existing Users)

### Phase 1: Introduce Projects (Optional)
- Existing standalone extractions still work
- Add "Create Project" option
- Gradually encourage project organization

### Phase 2: Default Project
- Auto-create "Default Project" for new users
- All extractions go into default project until user organizes

### Phase 3: Migration Tool
- Provide tool to migrate existing extractions into projects/folders
- Bulk operation: "Move all my SQL extractions into Sales folder"

---

## Success Metrics

### Organizational Clarity
- **Before**: 18 flat extractions, no context
- **After**: 1 project → 4 folders → 18 organized extractions

### Cross-Source Understanding
- **Before**: Can't link Power BI to SQL
- **After**: 15 tables mapped, can trace report → SQL table

### Validation
- **Before**: Don't know if diagrams match code
- **After**: 8 discrepancies found, 145 validations complete

### Time Savings
- **Before**: 30 minutes to find relevant extraction from 6 months ago
- **After**: 30 seconds (navigate: Projects → Migration Project → Sales folder)

---

## Next Steps

1. **Review this document** with stakeholders
2. **Design database schema** and migrations
3. **Implement backend APIs** (projects, folders, mappings)
4. **Build frontend pages** (projects list, folder view, unified graph)
5. **User testing** with pilot customers
6. **Iterate based on feedback**

---

**This is the foundation that enables everything else**: Once customers can organize and map their extractions, THEN we can build cross-source impact analysis, migration planning, and business value mapping.

