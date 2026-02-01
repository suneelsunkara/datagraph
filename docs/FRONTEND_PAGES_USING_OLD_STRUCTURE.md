# Frontend Pages Using Old Session Structure - Update Guide

This document identifies ALL frontend pages currently using the old flat session structure and shows exactly what needs to be changed for the hierarchical Customer→BU→Usecase architecture.

---

## 🔍 Pages Using Old API Endpoints

Based on the grep search, here are all the pages using the old session-based APIs:

### 1. 📤 **`/upload` Page** (app/upload/page.tsx)

**Current API Call:**
```typescript
// Line 116
const response = await fetch(getApiUrl("api/upload-sources"), {
  method: "POST",
  body: formData,  // Contains: files, source_type
});
```

**What It Returns:**
```json
{
  "session_id": "user_123_session_1700000001",
  "session_dir": "/Volumes/.../inputs/sql_sources/user_123/session_001/",
  "files": ["schema1.sql", "schema2.sql"]
}
```

**What Needs to Change:**
```typescript
// NEW: Need usecase_id from context
const { usecase_id } = useUsecaseContext();

// NEW API endpoint
const response = await fetch(getApiUrl(`api/usecases/${usecase_id}/upload-sources`), {
  method: "POST",
  body: formData,  // Same files, source_type
});
```

**New Response:**
```json
{
  "session_id": "session_001",
  "usecase_id": "crm_integration",
  "bu_id": "sales_ops",
  "customer_id": "acme_corp",
  "session_dir": "/Volumes/.../customers/acme_corp/business_units/sales_ops/usecases/crm_integration/inputs/sql_sources/session_001/",
  "files": ["schema1.sql", "schema2.sql"]
}
```

**UI Changes Needed:**
- ✅ Add usecase context provider at top of page
- ✅ Display current customer/BU/usecase at top (breadcrumbs)
- ✅ Update API endpoint to include usecase_id
- ✅ Show "Uploading to: Acme Corp → Sales Ops → CRM Integration"

---

### 2. ⚙️ **`/extract` Page** (app/extract/page.tsx)

**Current API Calls:**
```typescript
// Line 95 - Fetch session metadata
const response = await apiFetch(`api/extraction-session/${sessionId}`, {
  method: "GET"
});

// Line 227 - Run extraction
const apiEndpoint = isImageSource ? "api/extract-from-images" : "api/extract-dependencies";
const response = await apiFetch(apiEndpoint, {
  method: "POST",
  body: formData  // Contains: session_id, model_name, model_url
});

// Line 290 - Poll for status
const statusResponse = await apiFetch(getApiUrl(`api/extraction-session/${sessionId}`), {
  method: "GET"
});
```

**What Needs to Change:**

**Option 1: Keep session_id in URL (backward compatible)**
```typescript
// Can still use session_id, backend looks up usecase
const response = await apiFetch(`api/extractions/${sessionId}`, {
  method: "GET"
});
// Backend internally resolves usecase from session metadata
```

**Option 2: Use usecase context (cleaner)**
```typescript
const { usecase_id } = useUsecaseContext();

// NEW: Extract with usecase context
const response = await apiFetch(`api/usecases/${usecase_id}/extract-dependencies`, {
  method: "POST",
  body: formData
});

// NEW: Get status with usecase context
const statusResponse = await apiFetch(`api/usecases/${usecase_id}/extractions/${sessionId}`, {
  method: "GET"
});
```

**UI Changes Needed:**
- ✅ Add usecase context provider
- ✅ Display breadcrumbs: "Extracting: Acme Corp → Sales Ops → CRM Integration"
- ✅ Update API endpoints
- ✅ Show previous extractions for this usecase (sidebar)

---

### 3. 🕒 **`/history` Page** (app/history/page.tsx)

**Current API Call:**
```typescript
// Line 47 - Gets ALL sessions for current user (flat list)
const response = await fetch(getApiUrl("api/extraction-history"));
```

**Current Response:**
```json
{
  "extractions": [
    {
      "id": "user_123_session_001",
      "created_at": "2025-11-20T09:15:00Z",
      "source_type": "sql_sources",
      "status": "completed",
      "file_count": 5,
      "result": { "nodes": 150, "edges": 220 }
    },
    {
      "id": "user_123_session_002",
      "created_at": "2025-11-19T14:30:00Z",
      "source_type": "sql_sources",
      "status": "completed",
      "file_count": 3,
      "result": { "nodes": 120, "edges": 180 }
    }
  ]
}
```

**Problem:** No way to tell which extraction belongs to which usecase!

**What Needs to Change:**

**Option 1: Group by usecase (recommended)**
```typescript
// NEW: Get hierarchy with extraction counts
const response = await fetch(getApiUrl("api/hierarchy"));
```

**New Response:**
```json
{
  "customers": [
    {
      "customer_id": "acme_corp",
      "customer_name": "Acme Corp",
      "business_units": [
        {
          "bu_id": "sales_ops",
          "bu_name": "Sales Operations",
          "usecases": [
            {
              "usecase_id": "crm_integration",
              "usecase_name": "CRM Integration",
              "extraction_count": 15,
              "last_extraction": "2025-11-20T09:15:00Z",
              "recent_extractions": [
                {
                  "session_id": "session_001",
                  "created_at": "2025-11-20T09:15:00Z",
                  "status": "completed",
                  "nodes": 150,
                  "edges": 220
                }
              ]
            }
          ]
        }
      ]
    }
  ]
}
```

**Option 2: Filter by usecase**
```typescript
// If already in usecase context
const { usecase_id } = useUsecaseContext();
const response = await fetch(getApiUrl(`api/usecases/${usecase_id}/extractions`));
```

**UI Changes Needed:**
- ✅ Replace flat list with hierarchical tree
- ✅ Group extractions by: Customer → BU → Usecase
- ✅ Show extraction count per usecase
- ✅ Collapsible sections
- ✅ Search/filter across all usecases
- ✅ Click usecase to see all its extractions

**New Layout:**
```
History Page
├── 📁 Acme Corp
│   ├── 📁 Sales Operations
│   │   ├── 📂 CRM Integration (15 extractions)
│   │   │   ├── ✅ 2025-11-20 09:15 AM - 150 nodes, 220 edges
│   │   │   ├── ✅ 2025-11-19 02:30 PM - 145 nodes, 215 edges
│   │   │   └── ... (13 more)
│   │   └── 📂 Sales Forecasting (8 extractions)
│   └── 📁 Marketing
│       └── 📂 Campaign Analytics (3 extractions)
└── 📁 TechCo Industries
    └── ... (collapsed)
```

---

### 4. 🔀 **`/merge-extractions` Page** (app/merge-extractions/page.tsx)

**Current API Call:**
```typescript
// Line 48 - Gets ALL sessions to select from
const response = await fetch(getApiUrl("api/extraction-history"));
```

**What Needs to Change:**
```typescript
// Option 1: Get all extractions (across all usecases)
const response = await fetch(getApiUrl("api/hierarchy"));
// Then filter for completed extractions

// Option 2: If in usecase context, only show that usecase's extractions
const { usecase_id } = useUsecaseContext();
const response = await fetch(getApiUrl(`api/usecases/${usecase_id}/extractions`));
```

**UI Changes Needed:**
- ✅ Update extraction selector to show: "Customer / BU / Usecase / Extraction"
- ✅ Group extractions by usecase in dropdown
- ✅ Maybe restrict merging to same usecase? (or allow cross-usecase?)

---

### 5. 📊 **`/visualize-dependencies` Page** (app/visualize-dependencies/page.tsx)

**Current API Call:**
```typescript
// Line 65 - Gets single session by ID
const response = await fetch(getApiUrl(`api/extraction-session/${sessionId}`));
```

**What Needs to Change:**
```typescript
// Option 1: Keep using session_id (backward compatible)
const response = await fetch(getApiUrl(`api/extractions/${sessionId}`));

// Option 2: Use usecase context
const { usecase_id } = useUsecaseContext();
const response = await fetch(getApiUrl(`api/usecases/${usecase_id}/extractions/${sessionId}`));
```

**UI Changes Needed:**
- ✅ Display breadcrumbs: "Acme Corp → Sales Ops → CRM Integration → Extraction"
- ✅ Show link back to usecase: "← Back to CRM Integration"
- ✅ Show other extractions from this usecase in sidebar

---

### 6. 🌳 **`/review-graph` Page** (app/review-graph/page.tsx)

**Current API Call:**
```typescript
// Line 399 - Gets single session by ID
const response = await fetch(getApiUrl(`api/extraction-session/${sessionId}`));
```

**What Needs to Change:**
```typescript
// Same as visualize-dependencies
const response = await fetch(getApiUrl(`api/extractions/${sessionId}`));
// Or with usecase context
```

**UI Changes Needed:**
- ✅ Display breadcrumbs
- ✅ Show link back to usecase
- ✅ Show other extractions from this usecase

---

### 7. 📅 **`/migration-timeline` Page** (app/migration-timeline/page.tsx)

**Current API Call:**
```typescript
// Line 79 - Gets single session by ID
const response = await fetch(getApiUrl(`api/extraction-session/${sessionId}`));
```

**What Needs to Change:**
```typescript
// Same as above
const response = await fetch(getApiUrl(`api/extractions/${sessionId}`));
```

**UI Changes Needed:**
- ✅ Display usecase context in timeline
- ✅ Group timeline entries by usecase

---

### 8. 🔔 **`BackendStatusIndicator` Component** (components/backend-status-indicator.tsx)

**Current API Call:**
```typescript
// Line 100 - Polls for extraction progress
const response = await fetch(getApiUrl(`api/extraction-session/${sessionId}`), {
  method: "GET",
  cache: "no-store"
});
```

**What Needs to Change:**
```typescript
// Can stay the same (session_id is unique globally)
const response = await fetch(getApiUrl(`api/extractions/${sessionId}`), {
  method: "GET",
  cache: "no-store"
});
```

**UI Changes Needed:**
- ✅ Show usecase name in status: "Extracting: CRM Integration (45%)"

---

## 📊 Summary: Pages Needing Updates

| Page | Current Endpoint | New Endpoint | Priority |
|------|------------------|--------------|----------|
| `/upload` | `POST /api/upload-sources` | `POST /api/usecases/{id}/upload-sources` | 🔴 High |
| `/extract` | `POST /api/extract-dependencies` | `POST /api/usecases/{id}/extract-dependencies` | 🔴 High |
| `/history` | `GET /api/extraction-history` | `GET /api/hierarchy` | 🔴 High |
| `/merge-extractions` | `GET /api/extraction-history` | `GET /api/hierarchy` | 🟡 Medium |
| `/visualize-dependencies` | `GET /api/extraction-session/{id}` | `GET /api/extractions/{id}` | 🟢 Low |
| `/review-graph` | `GET /api/extraction-session/{id}` | `GET /api/extractions/{id}` | 🟢 Low |
| `/migration-timeline` | `GET /api/extraction-session/{id}` | `GET /api/extractions/{id}` | 🟢 Low |
| `BackendStatusIndicator` | `GET /api/extraction-session/{id}` | `GET /api/extractions/{id}` | 🟢 Low |

---

## 🔧 Common Changes for All Pages

### 1. Add Usecase Context Provider

**Create:** `frontend/lib/usecase-context.tsx`

```typescript
"use client";

import { createContext, useContext, useState, useEffect } from "react";

interface UsecaseContextValue {
  customer_id: string;
  customer_name: string;
  bu_id: string;
  bu_name: string;
  usecase_id: string;
  usecase_name: string;
  usecase_description: string;
  setUsecase: (usecase: UsecaseContextValue) => void;
  clearUsecase: () => void;
}

const UsecaseContext = createContext<UsecaseContextValue | null>(null);

export function UsecaseProvider({ children }: { children: React.ReactNode }) {
  const [context, setContext] = useState<UsecaseContextValue | null>(null);

  // Load from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem("currentUsecase");
    if (saved) {
      setContext(JSON.parse(saved));
    }
  }, []);

  const setUsecase = (usecase: UsecaseContextValue) => {
    setContext(usecase);
    localStorage.setItem("currentUsecase", JSON.stringify(usecase));
  };

  const clearUsecase = () => {
    setContext(null);
    localStorage.removeItem("currentUsecase");
  };

  return (
    <UsecaseContext.Provider value={{ ...context, setUsecase, clearUsecase }}>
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

// Optional: Hook that doesn't throw (returns null if no context)
export function useOptionalUsecaseContext() {
  return useContext(UsecaseContext);
}
```

### 2. Add Breadcrumbs Component

**Create:** `frontend/components/usecase-breadcrumbs.tsx`

```typescript
"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useUsecaseContext } from "@/lib/usecase-context";

export function UsecaseBreadcrumbs() {
  const context = useUsecaseContext();
  
  if (!context) return null;

  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground mb-4">
      <Link href="/customers" className="hover:text-foreground">
        {context.customer_name}
      </Link>
      <ChevronRight className="h-4 w-4" />
      <Link 
        href={`/customers/${context.customer_id}/business-units/${context.bu_id}`}
        className="hover:text-foreground"
      >
        {context.bu_name}
      </Link>
      <ChevronRight className="h-4 w-4" />
      <Link 
        href={`/usecases/${context.usecase_id}`}
        className="hover:text-foreground font-semibold"
      >
        {context.usecase_name}
      </Link>
    </div>
  );
}
```

### 3. Update Root Layout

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

---

## 📝 Example: Updated Upload Page

**Before:**
```typescript
// app/upload/page.tsx
export default function UploadPage() {
  const handleUpload = async () => {
    const response = await fetch(getApiUrl("api/upload-sources"), {
      method: "POST",
      body: formData,
    });
    const data = await response.json();
    router.push(`/extract?session=${data.session_id}`);
  };

  return (
    <div>
      <h1>Upload Sources</h1>
      {/* Upload UI */}
    </div>
  );
}
```

**After:**
```typescript
// app/upload/page.tsx
import { useUsecaseContext } from "@/lib/usecase-context";
import { UsecaseBreadcrumbs } from "@/components/usecase-breadcrumbs";

export default function UploadPage() {
  const { usecase_id, customer_name, bu_name, usecase_name } = useUsecaseContext();

  const handleUpload = async () => {
    // NEW: Include usecase_id in endpoint
    const response = await fetch(getApiUrl(`api/usecases/${usecase_id}/upload-sources`), {
      method: "POST",
      body: formData,
    });
    const data = await response.json();
    
    // Navigate to extract page (within same usecase)
    router.push(`/usecases/${usecase_id}/extract?session=${data.session_id}`);
  };

  return (
    <div>
      {/* NEW: Show context */}
      <UsecaseBreadcrumbs />
      
      <div className="mb-4 p-3 bg-blue-50 rounded-lg">
        <p className="text-sm">
          <span className="font-semibold">Uploading to:</span>{" "}
          {customer_name} → {bu_name} → {usecase_name}
        </p>
      </div>

      <h1>Upload Sources</h1>
      {/* Upload UI */}
    </div>
  );
}
```

---

## 📝 Example: Updated History Page

**Before (Flat List):**
```typescript
// app/history/page.tsx
export default function HistoryPage() {
  const [jobs, setJobs] = useState([]);

  useEffect(() => {
    fetch(getApiUrl("api/extraction-history"))
      .then(res => res.json())
      .then(data => setJobs(data.extractions));
  }, []);

  return (
    <div>
      <h1>Extraction History</h1>
      {jobs.map(job => (
        <Card key={job.id}>
          <h3>{job.timestamp}</h3>
          <p>{job.nodes} nodes, {job.edges} edges</p>
        </Card>
      ))}
    </div>
  );
}
```

**After (Hierarchical Tree):**
```typescript
// app/history/page.tsx
export default function HistoryPage() {
  const [hierarchy, setHierarchy] = useState(null);

  useEffect(() => {
    fetch(getApiUrl("api/hierarchy"))
      .then(res => res.json())
      .then(data => setHierarchy(data));
  }, []);

  return (
    <div>
      <h1>Extraction History</h1>
      
      {hierarchy?.customers.map(customer => (
        <Collapsible key={customer.customer_id}>
          <CollapsibleTrigger>
            📁 {customer.customer_name}
          </CollapsibleTrigger>
          <CollapsibleContent>
            {customer.business_units.map(bu => (
              <Collapsible key={bu.bu_id}>
                <CollapsibleTrigger>
                  📁 {bu.bu_name}
                </CollapsibleTrigger>
                <CollapsibleContent>
                  {bu.usecases.map(usecase => (
                    <div key={usecase.usecase_id}>
                      <h3>
                        📂 {usecase.usecase_name}
                        <Badge>{usecase.extraction_count}</Badge>
                      </h3>
                      
                      {/* List recent extractions */}
                      <Link href={`/usecases/${usecase.usecase_id}/extractions`}>
                        View all {usecase.extraction_count} extractions →
                      </Link>
                    </div>
                  ))}
                </CollapsibleContent>
              </Collapsible>
            ))}
          </CollapsibleContent>
        </Collapsible>
      ))}
    </div>
  );
}
```

---

## ✅ Implementation Checklist

### Step 1: Create Context & Components
- [ ] Create `frontend/lib/usecase-context.tsx`
- [ ] Create `frontend/components/usecase-breadcrumbs.tsx`
- [ ] Update `frontend/app/layout.tsx` to add UsecaseProvider

### Step 2: Update High Priority Pages
- [ ] Update `/upload` page
  - [ ] Add usecase context hook
  - [ ] Add breadcrumbs
  - [ ] Update API endpoint
  - [ ] Show current usecase
- [ ] Update `/extract` page
  - [ ] Add usecase context hook
  - [ ] Add breadcrumbs
  - [ ] Update API endpoints (3 places)
  - [ ] Show current usecase
- [ ] Update `/history` page
  - [ ] Replace flat list with hierarchical tree
  - [ ] Use new `/api/hierarchy` endpoint
  - [ ] Add collapsible sections

### Step 3: Update Medium Priority Pages
- [ ] Update `/merge-extractions` page
  - [ ] Update extraction selector
  - [ ] Group by usecase

### Step 4: Update Low Priority Pages
- [ ] Update `/visualize-dependencies` page
  - [ ] Add breadcrumbs
  - [ ] Update API endpoint
- [ ] Update `/review-graph` page
  - [ ] Add breadcrumbs
  - [ ] Update API endpoint
- [ ] Update `/migration-timeline` page
  - [ ] Add breadcrumbs
  - [ ] Update API endpoint

### Step 5: Update Components
- [ ] Update `BackendStatusIndicator` component
  - [ ] Update API endpoint
  - [ ] Show usecase name in status

### Step 6: Create New Pages
- [ ] Create `/customers` page
- [ ] Create `/customers/[customer_id]` page
- [ ] Create `/usecases/[usecase_id]` page
- [ ] Create `/usecases/[usecase_id]/upload` page
- [ ] Create `/usecases/[usecase_id]/extractions` page
- [ ] Create `/usecases/[usecase_id]/extractions/[session_id]` page

---

## 🎯 Testing Checklist

After updates, test each page:

- [ ] `/upload` - Can upload files with usecase context
- [ ] `/extract` - Can run extraction with usecase context
- [ ] `/history` - Shows hierarchical tree, can expand/collapse
- [ ] `/usecases/{id}/extractions` - Lists all extractions for usecase
- [ ] `/extractions/{id}` - Shows single extraction with breadcrumbs
- [ ] Navigation between pages maintains usecase context
- [ ] Breadcrumbs show correct customer/BU/usecase
- [ ] Can switch between usecases
- [ ] Backend status indicator shows usecase name

---

**Questions?** This document shows every page that needs updating. Ready to start implementing?

