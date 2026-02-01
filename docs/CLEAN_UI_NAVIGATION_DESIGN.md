# Clean UI Navigation Design - Hierarchical Structure

**Principle:** Let users create their own organizational structure through intuitive UI, not mock defaults.

---

## 🎨 Complete UI Navigation Structure

### Main Navigation (Sidebar)

```
┌─────────────────────────────────────────────────────────────┐
│  DataGraph AI                                                │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  🏢 ORGANIZATION                                             │
│    📊 Dashboard                 ← Overview of all customers  │
│    📁 Browse Customers          ← Navigate hierarchy        │
│    ➕ New Customer              ← Create new customer       │
│                                                               │
│  ────────────────────────────────────────────────────────   │
│                                                               │
│  🔧 MODEL EVALUATION (Admin)                                 │
│    📊 Training Data                                           │
│    ▶️  Run Tests                                              │
│    📈 Test Results                                            │
│    ⚖️  Model Comparison                                       │
│    ✅ Ground Truth                                            │
│                                                               │
│  ────────────────────────────────────────────────────────   │
│                                                               │
│  💬 FEEDBACK                                                  │
│    💡 Product Backlog                                         │
│    💭 Share Feedback                                          │
│                                                               │
│  ────────────────────────────────────────────────────────   │
│                                                               │
│  🔒 ADMIN                                                     │
│    👥 User Management                                         │
│    📈 Analytics                                               │
│    ⚙️  Settings                                               │
│                                                               │
│  ────────────────────────────────────────────────────────   │
│                                                               │
│  👤 John Doe (john@example.com)                              │
│                                                               │
└─────────────────────────────────────────────────────────────┘
```

---

## 📊 Page 1: Dashboard (Home)

**Route:** `/dashboard`  
**Purpose:** Overview of all customers, BUs, and usecases with quick stats

### UI Layout

```
┌─────────────────────────────────────────────────────────────┐
│  Dashboard                                    [➕ New Customer] │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  📊 Quick Stats                                               │
│  ┌──────────────┬──────────────┬──────────────┬──────────┐  │
│  │ 3 Customers  │ 7 BUs        │ 25 Usecases  │ 142 Extr │  │
│  └──────────────┴──────────────┴──────────────┴──────────┘  │
│                                                               │
│  🏢 Your Customers                                            │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ 📁 Acme Corp                                     [⚙️ Manage]│ │
│  │    2 Business Units • 5 Usecases • 48 Extractions        │ │
│  │    Last activity: 2 hours ago                            │ │
│  │    ┌───────────────────────────────────────────────────┐ │ │
│  │    │ 📁 Sales Operations    │ 📁 Marketing             │ │ │
│  │    │ 3 usecases • 35 extr   │ 2 usecases • 13 extr     │ │ │
│  │    └───────────────────────────────────────────────────┘ │ │
│  ├─────────────────────────────────────────────────────────┤ │
│  │ 📁 TechCo Industries                             [⚙️ Manage]│ │
│  │    3 Business Units • 12 Usecases • 62 Extractions       │ │
│  │    Last activity: 1 day ago                              │ │
│  ├─────────────────────────────────────────────────────────┤ │
│  │ 📁 Global Bank                                   [⚙️ Manage]│ │
│  │    2 Business Units • 8 Usecases • 32 Extractions        │ │
│  │    Last activity: 3 days ago                             │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                               │
│  📈 Recent Activity                                           │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ ✅ Acme Corp → Sales Ops → CRM Integration              │ │
│  │    Extraction completed • 150 nodes, 220 edges          │ │
│  │    2 hours ago                                           │ │
│  ├─────────────────────────────────────────────────────────┤ │
│  │ ✅ TechCo → Engineering → Data Migration                │ │
│  │    Extraction completed • 180 nodes, 260 edges          │ │
│  │    1 day ago                                             │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                               │
└─────────────────────────────────────────────────────────────┘
```

---

## 📁 Page 2: Browse Customers

**Route:** `/customers`  
**Purpose:** Navigate through customer hierarchy to find usecases

### UI Layout - Collapsible Tree

```
┌─────────────────────────────────────────────────────────────┐
│  Browse Organization                          [➕ New Customer]│
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  🔍 [Search customers, BUs, or usecases...]                  │
│                                                               │
│  📁 Acme Corp ──────────────────────────────── [⚙️ Edit] [🗑️]  │
│  │                                                            │
│  ├─ 📁 Sales Operations ──────────────────── [⚙️ Edit] [➕ New]│
│  │  │                                                         │
│  │  ├─ 📂 CRM Integration ───────────── [📤 Upload] [📊 View]│
│  │  │     15 extractions • Last: 2 hours ago                 │
│  │  │     "Extract dependencies from Salesforce & Dynamics"  │
│  │  │                                                         │
│  │  ├─ 📂 Sales Forecasting ──────────── [📤 Upload] [📊 View]│
│  │  │     8 extractions • Last: 1 day ago                    │
│  │  │                                                         │
│  │  └─ 📂 Lead Scoring ────────────────── [📤 Upload] [📊 View]│
│  │        12 extractions • Last: 3 days ago                  │
│  │                                                            │
│  ├─ 📁 Marketing ──────────────────────────── [⚙️ Edit] [➕ New]│
│  │  │                                                         │
│  │  ├─ 📂 Campaign Analytics ──────────── [📤 Upload] [📊 View]│
│  │  │     3 extractions • Last: 2 days ago                   │
│  │  │                                                         │
│  │  └─ 📂 Customer Segmentation ──────── [📤 Upload] [📊 View]│
│  │        10 extractions • Last: 4 days ago                  │
│  │                                                            │
│  └─ [➕ Add Business Unit]                                    │
│                                                               │
│  📁 TechCo Industries ─────────────────────── [⚙️ Edit] [🗑️]   │
│  │  (collapsed)                                               │
│  └─ [Click to expand...]                                     │
│                                                               │
│  📁 Global Bank ───────────────────────────── [⚙️ Edit] [🗑️]   │
│  │  (collapsed)                                               │
│  └─ [Click to expand...]                                     │
│                                                               │
└─────────────────────────────────────────────────────────────┘
```

**Features:**
- ✅ Collapsible tree with expand/collapse all
- ✅ Search across all levels
- ✅ Quick actions on each node (Upload, View, Edit)
- ✅ Add new entities at any level
- ✅ Drag-and-drop to reorganize (future)

---

## ➕ Page 3: Create Customer

**Route:** `/customers/new`  
**Trigger:** Click "New Customer" button

### UI - Modal or Full Page Form

```
┌─────────────────────────────────────────────────────────────┐
│  Create New Customer                               [✕ Close] │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  📝 Basic Information                                         │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ Customer Name *                                          │ │
│  │ [Acme Corporation                                     ]  │ │
│  │                                                          │ │
│  │ Customer ID (auto-generated from name)                  │ │
│  │ [acme_corporation                                     ]  │ │
│  │ ℹ️  Used in folder paths and URLs                        │ │
│  │                                                          │ │
│  │ Industry (optional)                                     │ │
│  │ [Technology ▼                                         ]  │ │
│  │                                                          │ │
│  │ Region (optional)                                       │ │
│  │ [North America ▼                                      ]  │ │
│  │                                                          │ │
│  │ Description (optional)                                  │ │
│  │ [Leading technology company focusing on...           ]  │ │
│  │ [                                                     ]  │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                               │
│  🏢 Create First Business Unit (Optional)                    │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ ☑️ Create a business unit now                            │ │
│  │                                                          │ │
│  │ Business Unit Name                                       │ │
│  │ [Sales Operations                                     ]  │ │
│  │                                                          │ │
│  │ Description                                              │ │
│  │ [Manages sales processes and CRM integration...      ]  │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                               │
│  ⚙️  Advanced Options                                         │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ Tags (comma-separated)                                   │ │
│  │ [enterprise, technology, priority:high               ]  │ │
│  │                                                          │ │
│  │ Custom Metadata (JSON, optional)                        │ │
│  │ [{ "contract_tier": "gold", "support": "24/7" }      ]  │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                               │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │                        [Cancel]  [Create Customer →]     │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                               │
└─────────────────────────────────────────────────────────────┘
```

**After Creation:**
- ✅ Redirect to customer detail page
- ✅ Show success message: "Customer 'Acme Corp' created"
- ✅ Prompt: "Add a business unit to get started"

---

## 🏢 Page 4: Customer Detail Page

**Route:** `/customers/{customer_id}`  
**Purpose:** Manage single customer, view/create BUs

### UI Layout

```
┌─────────────────────────────────────────────────────────────┐
│  ← Back to Customers                                          │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  🏢 Acme Corp                          [⚙️ Edit]  [🗑️ Delete] │
│  Technology • North America • Created Nov 1, 2025            │
│  "Leading technology company focusing on enterprise software"│
│                                                               │
│  📊 Overview                                                  │
│  ┌──────────────┬──────────────┬──────────────┬──────────┐  │
│  │ 2 BUs        │ 5 Usecases   │ 48 Extracts  │ Active   │  │
│  └──────────────┴──────────────┴──────────────┴──────────┘  │
│                                                               │
│  🏢 Business Units                         [➕ New Business Unit]│
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ 📁 Sales Operations                          [⚙️]  [→]   │ │
│  │    3 Usecases • 35 Extractions • Active                  │ │
│  │    "Manages sales processes and CRM integration"         │ │
│  │    Last activity: 2 hours ago                            │ │
│  │    ┌───────────────────────────────────────────────────┐ │ │
│  │    │ 📂 CRM Integration     (15 extractions)           │ │ │
│  │    │ 📂 Sales Forecasting   (8 extractions)            │ │ │
│  │    │ 📂 Lead Scoring        (12 extractions)           │ │ │
│  │    └───────────────────────────────────────────────────┘ │ │
│  ├─────────────────────────────────────────────────────────┤ │
│  │ 📁 Marketing                                 [⚙️]  [→]   │ │
│  │    2 Usecases • 13 Extractions • Active                  │ │
│  │    "Marketing analytics and campaign management"         │ │
│  │    Last activity: 2 days ago                             │ │
│  │    ┌───────────────────────────────────────────────────┐ │ │
│  │    │ 📂 Campaign Analytics        (3 extractions)      │ │ │
│  │    │ 📂 Customer Segmentation    (10 extractions)      │ │ │
│  │    └───────────────────────────────────────────────────┘ │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                               │
│  📈 Recent Activity (Last 7 Days)                             │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ ✅ Sales Ops → CRM Integration • 2 hours ago            │ │
│  │ ✅ Marketing → Campaign Analytics • 2 days ago          │ │
│  │ ⚠️  Sales Ops → Lead Scoring • 3 days ago (failed)      │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                               │
│  👥 Team Members (5)                              [➕ Add User]│
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ John Doe (john@acme.com) - Customer Admin               │ │
│  │ Jane Smith (jane@acme.com) - BU Admin (Sales Ops)       │ │
│  │ Bob Wilson (bob@acme.com) - Contributor                 │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                               │
└─────────────────────────────────────────────────────────────┘
```

---

## 📁 Page 5: Create Business Unit

**Route:** `/customers/{customer_id}/business-units/new`  
**Trigger:** Click "New Business Unit" button

### UI - Modal Form

```
┌─────────────────────────────────────────────────────────────┐
│  Create Business Unit in Acme Corp                [✕ Close]  │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  📝 Basic Information                                         │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ Business Unit Name *                                     │ │
│  │ [Engineering                                          ]  │ │
│  │                                                          │ │
│  │ BU ID (auto-generated)                                  │ │
│  │ [engineering                                          ]  │ │
│  │                                                          │ │
│  │ Description                                              │ │
│  │ [Product development and engineering operations...    ]  │ │
│  │ [                                                     ]  │ │
│  │                                                          │ │
│  │ Tags (optional)                                         │ │
│  │ [development, core-operations                         ]  │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                               │
│  🎯 Create First Usecase (Optional)                          │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ ☑️ Create a usecase now                                  │ │
│  │                                                          │ │
│  │ Usecase Name                                             │ │
│  │ [Data Migration Project                               ]  │ │
│  │                                                          │ │
│  │ Description                                              │ │
│  │ [Extract dependencies from legacy system schemas...   ]  │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                               │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │                [Cancel]  [Create Business Unit →]        │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                               │
└─────────────────────────────────────────────────────────────┘
```

---

## 🏢 Page 6: Business Unit Detail Page

**Route:** `/customers/{customer_id}/business-units/{bu_id}`  
**Purpose:** Manage single BU, view/create usecases

### UI Layout

```
┌─────────────────────────────────────────────────────────────┐
│  ← Acme Corp                                                  │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  📁 Sales Operations                      [⚙️ Edit]  [🗑️ Delete]│
│  Acme Corp • Created Nov 2, 2025                             │
│  "Manages sales processes and CRM integration"               │
│                                                               │
│  📊 Overview                                                  │
│  ┌──────────────┬──────────────┬──────────────┬──────────┐  │
│  │ 3 Usecases   │ 35 Extracts  │ 5 Members    │ Active   │  │
│  └──────────────┴──────────────┴──────────────┴──────────┘  │
│                                                               │
│  🎯 Usecases                                   [➕ New Usecase]│
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ 📂 CRM Integration                    [📤 Upload]  [→]   │ │
│  │    15 Extractions • Last: 2 hours ago • Active           │ │
│  │    "Extract dependencies from Salesforce & Dynamics"     │ │
│  │    ┌───────────────────────────────────────────────────┐ │ │
│  │    │ Latest: ✅ Nov 20 09:15 AM - 150 nodes, 220 edges │ │ │
│  │    │ Status: All extractions successful                │ │ │
│  │    └───────────────────────────────────────────────────┘ │ │
│  ├─────────────────────────────────────────────────────────┤ │
│  │ 📂 Sales Forecasting                  [📤 Upload]  [→]   │ │
│  │    8 Extractions • Last: 1 day ago • Active              │ │
│  │    "Predictive analytics for sales pipeline"            │ │
│  ├─────────────────────────────────────────────────────────┤ │
│  │ 📂 Lead Scoring                       [📤 Upload]  [→]   │ │
│  │    12 Extractions • Last: 3 days ago • Active            │ │
│  │    "AI-powered lead qualification"                       │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                               │
│  👥 Team Members (3)                              [➕ Add User]│
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ Jane Smith (jane@acme.com) - BU Admin                   │ │
│  │ Bob Wilson (bob@acme.com) - Contributor                 │ │
│  │ Alice Johnson (alice@acme.com) - Viewer                 │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                               │
└─────────────────────────────────────────────────────────────┘
```

---

## 🎯 Page 7: Create Usecase

**Route:** `/customers/{customer_id}/business-units/{bu_id}/usecases/new`  
**Trigger:** Click "New Usecase" button

### UI - Full Page Form

```
┌─────────────────────────────────────────────────────────────┐
│  ← Sales Operations                                           │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  Create New Usecase                                           │
│  in Acme Corp → Sales Operations                             │
│                                                               │
│  📝 Basic Information                                         │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ Usecase Name *                                           │ │
│  │ [Customer Data Platform Integration                   ]  │ │
│  │                                                          │ │
│  │ Usecase ID (auto-generated)                             │ │
│  │ [customer_data_platform_integration                   ]  │ │
│  │ ℹ️  Used in folder paths and URLs                        │ │
│  │                                                          │ │
│  │ Description *                                            │ │
│  │ [Extract and map dependencies between CDP, CRM,      ]  │ │
│  │ [and data warehouse for unified customer view        ]  │ │
│  │ [                                                     ]  │ │
│  │                                                          │ │
│  │ Tags (comma-separated)                                  │ │
│  │ [cdp, integration, data-unification, priority:high   ]  │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                               │
│  🎯 Usecase Details                                           │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ Expected Source Types (check all that apply)            │ │
│  │ ☑️ SQL Databases (Oracle, PostgreSQL, MySQL, etc.)      │ │
│  │ ☑️ Power BI / JSON Metadata                             │ │
│  │ ☐ Data Model Diagrams (Images/PDFs)                    │ │
│  │                                                          │ │
│  │ Expected Databases (optional)                           │ │
│  │ [Snowflake, Salesforce, Oracle                       ]  │ │
│  │                                                          │ │
│  │ Business Goals (optional)                               │ │
│  │ • [Unify customer data across systems                ]  │ │
│  │ • [Enable 360-degree customer view                   ]  │ │
│  │ • [Improve data governance                           ]  │ │
│  │   [Add goal]                                             │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                               │
│  👥 Team & Permissions                                        │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ Who can upload and extract?                             │ │
│  │ ○ All BU members (default)                              │ │
│  │ ● Specific users only                                   │ │
│  │                                                          │ │
│  │ [Search users...                                      ]  │ │
│  │                                                          │ │
│  │ Selected Contributors:                                   │ │
│  │ • Bob Wilson (bob@acme.com) [Remove]                    │ │
│  │ • Carol Martinez (carol@acme.com) [Remove]              │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                               │
│  ⚙️  Advanced Options                                         │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ Custom Metadata (JSON, optional)                        │ │
│  │ [{                                                    ]  │ │
│  │ [  "project_code": "CDP-2025-Q1",                     ]  │ │
│  │ [  "budget_code": "IT-12345",                         ]  │ │
│  │ [  "deadline": "2025-12-31"                           ]  │ │
│  │ [}                                                    ]  │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                               │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │          [Cancel]  [Create Usecase and Upload Files →]   │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                               │
└─────────────────────────────────────────────────────────────┘
```

**After Creation:**
- ✅ Redirect to usecase detail page OR upload page
- ✅ Show success message: "Usecase 'CDP Integration' created"
- ✅ Prompt: "Upload your first files to start extracting"

---

## 📂 Page 8: Usecase Detail Page (Main Workspace)

**Route:** `/usecases/{usecase_id}` or `/customers/{customer_id}/business-units/{bu_id}/usecases/{usecase_id}`  
**Purpose:** Main workspace for a usecase - upload, view extractions, analytics

### UI Layout

```
┌─────────────────────────────────────────────────────────────┐
│  ← Sales Operations                                           │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  📂 CRM Integration                       [⚙️ Edit]  [🗑️ Delete]│
│  Acme Corp → Sales Operations • Created Nov 5, 2025         │
│  "Extract dependencies from Salesforce & Dynamics 365"       │
│  🏷️  crm, salesforce, dynamics, priority:high                │
│                                                               │
│  ┌─ Tabs ──────────────────────────────────────────────────┐ │
│  │ [📤 Upload] [📋 Extractions] [📊 Analytics] [⚙️ Settings] │ │
│  └──────────────────────────────────────────────────────────┘ │
│                                                               │
│  ═══════════════════════════════════════════════════════════ │
│  📤 UPLOAD TAB (Default)                                      │
│  ═══════════════════════════════════════════════════════════ │
│                                                               │
│  📊 Quick Stats                                               │
│  ┌──────────────┬──────────────┬──────────────┬──────────┐  │
│  │ 15 Extracts  │ 2,250 Nodes  │ 3,420 Edges  │ 98% OK   │  │
│  └──────────────┴──────────────┴──────────────┴──────────┘  │
│                                                               │
│  📤 Upload New Sources                                        │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │                                                          │ │
│  │  Source Type:  [SQL Files ▼]  [Power BI / JSON]  [Images]│ │
│  │                                                          │ │
│  │  ┌─────────────────────────────────────────────────────┐│ │
│  │  │                                                      ││ │
│  │  │        📁 Drag and drop files here                   ││ │
│  │  │           or click to browse                         ││ │
│  │  │                                                      ││ │
│  │  │  Supported: .sql, .ddl                               ││ │
│  │  │                                                      ││ │
│  │  └─────────────────────────────────────────────────────┘│ │
│  │                                                          │ │
│  │  Files (3):                                              │ │
│  │  • salesforce_schema.sql (125 KB) ✓                     │ │
│  │  • dynamics_tables.sql (89 KB) ✓                        │ │
│  │  • integration_views.sql (42 KB) ✓                      │ │
│  │                                                          │ │
│  │                       [Upload Files →]                   │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                               │
│  📈 Recent Extractions (Last 5)                               │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ ✅ Nov 20, 09:15 AM - 150 nodes, 220 edges  [View →]   │ │
│  │ ✅ Nov 19, 02:30 PM - 145 nodes, 215 edges  [View →]   │ │
│  │ ⚠️  Nov 18, 11:05 AM - Failed: Model timeout  [Retry]   │ │
│  │ ✅ Nov 17, 04:20 PM - 135 nodes, 200 edges  [View →]   │ │
│  │ ✅ Nov 16, 10:45 AM - 140 nodes, 210 edges  [View →]   │ │
│  │                                                          │ │
│  │                     [View All 15 Extractions →]          │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                               │
└─────────────────────────────────────────────────────────────┘
```

### When Clicking "Extractions" Tab

```
│  ═══════════════════════════════════════════════════════════ │
│  📋 EXTRACTIONS TAB                                           │
│  ═══════════════════════════════════════════════════════════ │
│                                                               │
│  🔍 [Search extractions...]          [Filter: All ▼] [Sort ▼]│
│                                                               │
│  All Extractions (15)                         [📤 New Upload] │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ ✅ Nov 20, 2025 09:15 AM                                │ │
│  │    150 nodes • 220 edges • llama-3.3-70b                │ │
│  │    Files: salesforce_schema.sql, dynamics_tables.sql    │ │
│  │    Duration: 8.5s • F1 Score: 0.95                      │ │
│  │    [View Graph] [View Table] [Download JSON] [Compare]  │ │
│  ├─────────────────────────────────────────────────────────┤ │
│  │ ✅ Nov 19, 2025 02:30 PM                                │ │
│  │    145 nodes • 215 edges • claude-sonnet-4              │ │
│  │    Files: updated_salesforce.sql                        │ │
│  │    Duration: 10.2s • F1 Score: 0.97                     │ │
│  │    [View Graph] [View Table] [Download JSON] [Compare]  │ │
│  ├─────────────────────────────────────────────────────────┤ │
│  │ ⚠️  Nov 18, 2025 11:05 AM                               │ │
│  │    Failed: Model timeout after 180s                     │ │
│  │    Files: large_integration_view.sql (2.5 MB)           │ │
│  │    Suggestion: Split file or use Claude Sonnet 4        │ │
│  │    [Retry] [View Logs] [Delete]                         │ │
│  ├─────────────────────────────────────────────────────────┤ │
│  │ ... (12 more)                                            │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                               │
│  [Load More...]                                               │
│                                                               │
└─────────────────────────────────────────────────────────────┘
```

### When Clicking "Analytics" Tab

```
│  ═══════════════════════════════════════════════════════════ │
│  📊 ANALYTICS TAB                                             │
│  ═══════════════════════════════════════════════════════════ │
│                                                               │
│  📈 Extraction Trends (Last 30 Days)                          │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │  [Line chart showing extraction count over time]        │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                               │
│  📊 Success Rate                                              │
│  ┌──────────────┬──────────────┬──────────────┬──────────┐  │
│  │ 93% Success  │ 5% Failed    │ 2% Pending   │ Avg: 9.2s│  │
│  └──────────────┴──────────────┴──────────────┴──────────┘  │
│                                                               │
│  🎯 Complexity Analysis                                       │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ Average Nodes: 145 • Average Edges: 215                 │ │
│  │ Most Common Node Type: Table (65%)                      │ │
│  │ Most Common Edge Type: Foreign Key (42%)                │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                               │
│  🤖 Model Performance                                         │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ llama-3.3-70b:     8 extractions • Avg F1: 0.94        │ │
│  │ claude-sonnet-4:   7 extractions • Avg F1: 0.96        │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                               │
└─────────────────────────────────────────────────────────────┘
```

---

## 🔐 Page 9: User & Permissions Management

**Route:** `/admin/users` (Admin only)  
**Purpose:** Assign users to customers/BUs/usecases with roles

### UI Layout

```
┌─────────────────────────────────────────────────────────────┐
│  User Management                                 [➕ Add User]│
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  🔍 [Search users...]                                         │
│                                                               │
│  All Users (12)                                               │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ 👤 John Doe (john@example.com)                          │ │
│  │    Role: Platform Admin                                  │ │
│  │    Access: All customers                                 │ │
│  │    Last login: 2 hours ago                               │ │
│  │    [Edit Access] [Deactivate]                            │ │
│  ├─────────────────────────────────────────────────────────┤ │
│  │ 👤 Jane Smith (jane@acme.com)                           │ │
│  │    Role: Customer Admin                                  │ │
│  │    Access:                                               │ │
│  │      • Acme Corp (Customer Admin)                        │ │
│  │        - Sales Operations (BU Admin)                     │ │
│  │        - Marketing (BU Admin)                            │ │
│  │    Last login: 1 day ago                                 │ │
│  │    [Edit Access] [Deactivate]                            │ │
│  ├─────────────────────────────────────────────────────────┤ │
│  │ 👤 Bob Wilson (bob@acme.com)                            │ │
│  │    Role: Contributor                                     │ │
│  │    Access:                                               │ │
│  │      • Acme Corp → Sales Ops → CRM Integration          │ │
│  │        (Contributor: can upload & extract)               │ │
│  │      • Acme Corp → Sales Ops → Lead Scoring             │ │
│  │        (Contributor: can upload & extract)               │ │
│  │    Last login: 3 hours ago                               │ │
│  │    [Edit Access] [Deactivate]                            │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                               │
└─────────────────────────────────────────────────────────────┘
```

**Edit Access Modal:**
```
┌─────────────────────────────────────────────────────────────┐
│  Edit Access for Bob Wilson                        [✕ Close]│
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  Grant Access to:                                             │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ [Select Customer ▼]                                      │ │
│  │   → [Select Business Unit ▼]                             │ │
│  │       → [Select Usecase ▼]                               │ │
│  │                                                          │ │
│  │ Role at this level:                                      │ │
│  │ ○ Admin (full control)                                   │ │
│  │ ● Contributor (upload & extract)                         │ │
│  │ ○ Viewer (read-only)                                     │ │
│  │                                                          │ │
│  │                              [Add Access]                │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                               │
│  Current Access:                                              │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ • Acme Corp → Sales Ops → CRM Integration (Contributor) │ │
│  │   [Remove]                                               │ │
│  │ • Acme Corp → Sales Ops → Lead Scoring (Contributor)    │ │
│  │   [Remove]                                               │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                               │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │                            [Cancel]  [Save Changes]      │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                               │
└─────────────────────────────────────────────────────────────┘
```

---

## 🚀 User Flow Examples

### Flow 1: Admin Creates New Customer Setup

```
1. Admin logs in
   ↓
2. Clicks "Dashboard" → sees "No customers yet"
   ↓
3. Clicks "➕ New Customer"
   ↓
4. Fills form:
   - Name: "Acme Corp"
   - Industry: "Technology"
   - ☑️ Create first business unit: "Sales Operations"
   ↓
5. Clicks "Create Customer →"
   ↓
6. Lands on "Acme Corp" customer page
   ↓
7. Sees "Sales Operations" BU with prompt: "Add a usecase"
   ↓
8. Clicks "➕ New Usecase" in Sales Operations
   ↓
9. Fills form:
   - Name: "CRM Integration"
   - Description: "Extract from Salesforce & Dynamics"
   - ☑️ SQL Databases
   ↓
10. Clicks "Create Usecase and Upload Files →"
    ↓
11. Lands on "CRM Integration" usecase page (Upload tab)
    ↓
12. Drags SQL files into upload zone
    ↓
13. Clicks "Upload Files →"
    ↓
14. Redirected to extract page with files ready
```

### Flow 2: User Uploads Files to Existing Usecase

```
1. User logs in
   ↓
2. Clicks "Browse Customers"
   ↓
3. Expands: Acme Corp → Sales Operations
   ↓
4. Sees "CRM Integration" usecase
   ↓
5. Clicks "📤 Upload" button next to it
   ↓
6. Upload page opens with context:
   "Uploading to: Acme Corp → Sales Ops → CRM Integration"
   ↓
7. Uploads files → Extracts → Views results
```

### Flow 3: User Views Extraction History

```
1. User clicks "Browse Customers"
   ↓
2. Sees tree:
   📁 Acme Corp
     📁 Sales Operations
       📂 CRM Integration (15 extractions)
       📂 Sales Forecasting (8 extractions)
   ↓
3. Clicks on "CRM Integration"
   ↓
4. Lands on usecase detail page
   ↓
5. Clicks "Extractions" tab
   ↓
6. Sees all 15 extractions for this usecase
   ↓
7. Clicks "View Graph" on one
   ↓
8. Graph page shows with breadcrumbs:
   "Acme Corp → Sales Ops → CRM Integration → Extraction Nov 20"
```

---

## 📱 Mobile Responsive Considerations

### Mobile Navigation
```
┌─────────────────────────┐
│ ☰  DataGraph AI    [👤] │
├─────────────────────────┤
│                         │
│ [Hamburger Menu]        │
│                         │
│ Current Context:        │
│ Acme Corp →             │
│ Sales Ops →             │
│ CRM Integration         │
│                         │
│ [Quick Actions]         │
│ 📤 Upload               │
│ 📋 View Extractions     │
│                         │
└─────────────────────────┘
```

---

## ✅ Key Design Principles

1. **Progressive Disclosure**
   - Start simple (customers) → drill down (BUs) → focus (usecases)
   - Don't overwhelm with full hierarchy at once

2. **Contextual Actions**
   - Upload button always visible at usecase level
   - "New X" buttons appear at appropriate levels
   - Breadcrumbs show where you are

3. **No Mock Objects**
   - Users create their own structure
   - Empty states prompt next action
   - Wizards help first-time setup

4. **Search & Filter**
   - Global search across all levels
   - Quick filters by status, date, model
   - Keyboard shortcuts for power users

5. **Permissions UI**
   - Clear role labels (Admin, Contributor, Viewer)
   - Visual hierarchy shows access scope
   - Easy to grant/revoke access

---

## 🎨 Color Coding (Suggested)

- 🏢 **Customer level:** Blue (#3b82f6)
- 📁 **Business Unit level:** Green (#10b981)
- 📂 **Usecase level:** Purple (#8b5cf6)
- ✅ **Success/Completed:** Green (#22c55e)
- ⚠️ **Warning/Failed:** Red (#ef4444)
- 📊 **Analytics:** Orange (#f59e0b)

---

**Ready to implement?** This design provides a clean, intuitive UI for users to create and navigate the hierarchical structure without any mock objects.

