# Power BI (.pbix) Extraction Flow

## Complete Workflow

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         USER UPLOADS .pbix FILE                          │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ 1. UPLOAD API (/api/upload-sources)                                     │
│                                                                          │
│  • File saved to: /Volumes/.../inputs/non_sql_sources/<user>/<session>/ │
│  • source_type: "non_sql_sources"                                       │
│  • File size tracked in session metadata                                │
│  • Session JSON created: <user>_session_<timestamp>.json                │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ 2. USER SELECTS MODEL & CLICKS "EXTRACT"                                │
│                                                                          │
│  Frontend: /app/extract/page.tsx                                        │
│  • Calls: POST /api/extract-dependencies                                │
│  • Passes: session_id, model_url, api_token                             │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ 3. EXTRACTION API (/api/extract-dependencies)                           │
│                                                                          │
│  Backend: api/main.py → _do_extraction_work()                           │
│                                                                          │
│  Step 3.1: Load session data                                            │
│  ├─ session = load_session(session_id)                                  │
│  ├─ source_type = "non_sql_sources"                                     │
│  └─ session_dir = "/Volumes/.../inputs/non_sql_sources/<user>/<sess>"  │
│                                                                          │
│  Step 3.2: List all files in session directory                          │
│  ├─ all_files = fops.list_directory(session_dir)                        │
│  └─ Found: ["report.pbix"]                                              │
│                                                                          │
│  Step 3.3: Check for .pbix files FIRST                                  │
│  ├─ for file in all_files:                                              │
│  │     if file.endswith('.pbix'):                                       │
│  │         pbix_file_path = file  # Found it!                           │
│  │         break                                                         │
│  └─ pbix_file_path = "/Volumes/.../report.pbix"                         │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ 4. UNZIP .pbix FILE (pbix_extractor.py)                                 │
│                                                                          │
│  Function: extract_pbix_to_json(pbix_path, output_dir)                  │
│                                                                          │
│  Step 4.1: Read .pbix as bytes                                          │
│  ├─ pbix_bytes = fops.read_file_bytes(pbix_path)                        │
│  └─ Size: ~50 MB (typical)                                              │
│                                                                          │
│  Step 4.2: Treat as ZIP archive                                         │
│  ├─ pbix_file = io.BytesIO(pbix_bytes)                                  │
│  ├─ zip_ref = zipfile.ZipFile(pbix_file, 'r')                           │
│  └─ file_list = zip_ref.namelist()                                      │
│                                                                          │
│  What's inside a .pbix file?                                            │
│  ├─ Report/Layout          ← This is what we want! (JSON)               │
│  ├─ DataModel              ← Binary data model (not used)               │
│  ├─ DataModelSchema        ← Schema definitions (not used)              │
│  ├─ Metadata               ← Report metadata (not used)                 │
│  ├─ [Content_Types].xml    ← File manifest (not used)                   │
│  └─ ... other files                                                     │
│                                                                          │
│  Step 4.3: Extract Report/Layout                                        │
│  ├─ layout_content = zip_ref.read('Report/Layout')                      │
│  ├─ Parse as JSON: layout_json = json.loads(layout_content)             │
│  └─ Validate structure                                                  │
│                                                                          │
│  Step 4.4: Save to session directory                                    │
│  ├─ output_path = f"{session_dir}/ReportLayout.json"                    │
│  ├─ fops.write_file_bytes(output_path, layout_content)                  │
│  └─ Returns: "/Volumes/.../ReportLayout.json"                           │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ 5. HIERARCHICAL EXTRACTION (pbix_extractor_hierarchical.py)             │
│                                                                          │
│  Function: hierarchical_powerbi_extraction(json_content, model_url, ...) │
│                                                                          │
│  Step 5.1: Parse ReportLayout.json                                      │
│  ├─ powerbi_data = json.loads(json_content)                             │
│  ├─ sections = powerbi_data.get("sections", [])                         │
│  └─ Found: 12 sections (report pages)                                   │
│                                                                          │
│  Example ReportLayout.json structure:                                   │
│  {                                                                       │
│    "id": 0,                                                              │
│    "resourcePackages": [...],                                            │
│    "sections": [                      ← Array of report pages           │
│      {                                                                   │
│        "name": "Overview",            ← Page name                       │
│        "displayName": "Overview",                                       │
│        "visualContainers": [          ← Visuals on this page            │
│          {                                                               │
│            "config": "{...}",         ← Visual configuration (JSON)     │
│            "filters": "[...]",        ← Filters applied                 │
│            "query": "{...}"           ← DAX query (measures, columns)   │
│          },                                                              │
│          ...                                                             │
│        ]                                                                 │
│      },                                                                  │
│      {                                                                   │
│        "name": "Sales Analysis",                                        │
│        ...                                                               │
│      }                                                                   │
│    ],                                                                    │
│    "config": "{...}",                                                    │
│    ...                                                                   │
│  }                                                                       │
│                                                                          │
│  Step 5.2: Smart Chunking (if file is large)                            │
│  ├─ chunks = smart_chunk_powerbi_sections(sections)                     │
│  ├─ max_chunk_size = 80,000 chars                                       │
│  ├─ Split sections into manageable chunks                               │
│  └─ Created 3 chunks (4 sections each)                                  │
│                                                                          │
│  Why chunking?                                                           │
│  • Large reports can have 50+ pages with complex visuals                │
│  • Each visual has JSON config (filters, queries, formatting)           │
│  • Total size can exceed AI model context limits (200K+ chars)          │
│  • Chunking allows parallel processing for speed                        │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ 6. PASS 1: DISCOVER OBJECTS (Parallel AI Calls)                         │
│                                                                          │
│  Function: pass1_discover_powerbi_objects(chunks, model_url, ...)       │
│                                                                          │
│  For each chunk (run in parallel, max 12 concurrent):                   │
│                                                                          │
│  Prompt sent to AI model:                                               │
│  ┌────────────────────────────────────────────────────────────┐         │
│  │ Extract Power BI objects from these report sections.       │         │
│  │                                                             │         │
│  │ Identify:                                                   │         │
│  │ - Report pages (sections)                                   │         │
│  │ - Visualizations (visuals)                                  │         │
│  │ - Datasets                                                   │         │
│  │ - Tables                                                     │         │
│  │ - Columns                                                    │         │
│  │ - Measures (DAX calculations)                               │         │
│  │ - Relationships                                              │         │
│  │                                                             │         │
│  │ Return JSON:                                                │         │
│  │ {                                                           │         │
│  │   "nodes": [                                                │         │
│  │     {"id": "Page.Overview", "type": "page", ...},           │         │
│  │     {"id": "Visual.Card1", "type": "visual", ...},          │         │
│  │     {"id": "Measure.TotalRevenue", "type": "measure", ...}, │         │
│  │     ...                                                     │         │
│  │   ]                                                         │         │
│  │ }                                                           │         │
│  │                                                             │         │
│  │ Power BI Sections:                                          │         │
│  │ [Section 1 JSON]                                            │         │
│  │ [Section 2 JSON]                                            │         │
│  │ ...                                                         │         │
│  └────────────────────────────────────────────────────────────┘         │
│                                                                          │
│  AI Model Response (Chunk 1):                                            │
│  {                                                                       │
│    "nodes": [                                                            │
│      {"id": "Page.Overview", "type": "page", "confidence": 0.98},       │
│      {"id": "Page.Sales", "type": "page", "confidence": 0.98},          │
│      {"id": "Visual.CardTotalRevenue", "type": "visual", ...},          │
│      {"id": "Visual.BarChartSalesByRegion", "type": "visual", ...},     │
│      {"id": "Measure.TotalRevenue", "type": "measure", ...},            │
│      {"id": "Measure.YTDSales", "type": "measure", ...},                │
│      {"id": "Table.Sales", "type": "table", ...},                       │
│      {"id": "Column.Sales.Amount", "type": "column", ...},              │
│      ...                                                                 │
│    ]                                                                     │
│  }                                                                       │
│                                                                          │
│  Step 6.1: Process all chunks in parallel (asyncio.gather)              │
│  Step 6.2: Merge results from all chunks                                │
│  Step 6.3: Deduplicate nodes (by id)                                    │
│                                                                          │
│  Result: 250 unique objects discovered                                  │
│  ├─ 12 pages                                                             │
│  ├─ 85 visuals                                                           │
│  ├─ 45 measures                                                          │
│  ├─ 15 tables                                                            │
│  ├─ 93 columns                                                           │
│  └─ ...                                                                  │
│                                                                          │
│  Progress callback: update_pbix_progress(50%, "Pass 1 complete")        │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ 7. PASS 2: EXTRACT DEPENDENCIES (Parallel AI Calls)                     │
│                                                                          │
│  Function: pass2_extract_dependencies(chunks, known_objects, ...)       │
│                                                                          │
│  For each chunk (run in parallel):                                      │
│                                                                          │
│  Prompt sent to AI model:                                               │
│  ┌────────────────────────────────────────────────────────────┐         │
│  │ Extract Power BI dependencies from these sections.         │         │
│  │                                                             │         │
│  │ KNOWN OBJECTS:                                              │         │
│  │ - Page.Overview (page)                                      │         │
│  │ - Visual.Card1 (visual)                                     │         │
│  │ - Measure.TotalRevenue (measure)                            │         │
│  │ - Table.Sales (table)                                       │         │
│  │ - Column.Sales.Amount (column)                              │         │
│  │ ... (250 total objects)                                     │         │
│  │                                                             │         │
│  │ Extract relationships:                                      │         │
│  │ - Visuals → Measures/Columns they use                       │         │
│  │ - Measures → Columns/Tables they reference                  │         │
│  │ - Tables → Relationships                                     │         │
│  │ - Pages → Visuals they contain                              │         │
│  │                                                             │         │
│  │ Return JSON:                                                │         │
│  │ {                                                           │         │
│  │   "edges": [                                                │         │
│  │     {"from": "Visual.Card1", "to": "Measure.TotalRevenue",  │         │
│  │      "type": "visual_uses_measure", ...},                   │         │
│  │     {"from": "Measure.TotalRevenue",                        │         │
│  │      "to": "Column.Sales.Amount",                           │         │
│  │      "type": "measure_uses_column", ...},                   │         │
│  │     ...                                                     │         │
│  │   ]                                                         │         │
│  │ }                                                           │         │
│  │                                                             │         │
│  │ Power BI Sections:                                          │         │
│  │ [Section JSON with config, queries, filters]                │         │
│  └────────────────────────────────────────────────────────────┘         │
│                                                                          │
│  AI Model Response:                                                      │
│  {                                                                       │
│    "edges": [                                                            │
│      {"from": "Page.Overview", "to": "Visual.CardTotalRevenue",         │
│       "type": "page_contains_visual", "confidence": 0.98},              │
│      {"from": "Visual.CardTotalRevenue", "to": "Measure.TotalRevenue",  │
│       "type": "visual_uses_measure", "confidence": 0.95},               │
│      {"from": "Measure.TotalRevenue", "to": "Column.Sales.Amount",      │
│       "type": "measure_uses_column", "confidence": 0.93},               │
│      {"from": "Column.Sales.Amount", "to": "Table.Sales",               │
│       "type": "column_belongs_to_table", "confidence": 0.98},           │
│      ...                                                                 │
│    ]                                                                     │
│  }                                                                       │
│                                                                          │
│  Step 7.1: Process all chunks in parallel                               │
│  Step 7.2: Merge edges from all chunks                                  │
│  Step 7.3: Deduplicate edges (by from+to+type)                          │
│                                                                          │
│  Result: 420 unique dependencies found                                  │
│  ├─ 85 page_contains_visual                                             │
│  ├─ 120 visual_uses_measure                                             │
│  ├─ 95 visual_uses_column                                               │
│  ├─ 80 measure_uses_column                                              │
│  ├─ 40 table_relationships                                              │
│  └─ ...                                                                  │
│                                                                          │
│  Progress callback: update_pbix_progress(90%, "Pass 2 complete")        │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ 8. PASS 3: MERGE & VALIDATE                                             │
│                                                                          │
│  Combine results into final structure:                                  │
│                                                                          │
│  final_result = {                                                       │
│    "nodes": [250 objects],                                              │
│    "edges": [420 dependencies],                                         │
│    "confidence": 0.85,                                                  │
│    "metadata": {                                                        │
│      "extraction_method": "hierarchical_powerbi",                       │
│      "total_sections": 12,                                              │
│      "chunks": 3,                                                       │
│      "objects_discovered": 250,                                         │
│      "dependencies_found": 420                                          │
│    }                                                                    │
│  }                                                                      │
│                                                                          │
│  Progress callback: update_pbix_progress(100%, "Extraction complete")   │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ 9. SAVE RESULTS TO SESSION                                              │
│                                                                          │
│  Backend: api/main.py                                                   │
│                                                                          │
│  session["result"] = {                                                  │
│    "details": {                                                         │
│      "nodes": final_result["nodes"],                                   │
│      "edges": final_result["edges"]                                    │
│    },                                                                   │
│    "confidence": 0.85,                                                  │
│    "metadata": final_result["metadata"]                                │
│  }                                                                      │
│  session["status"] = "completed"                                        │
│                                                                          │
│  save_session(session_id, session)                                      │
│                                                                          │
│  Saved to: /Volumes/.../sessions/<user>_session_<timestamp>.json       │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ 10. FRONTEND DISPLAYS RESULTS                                           │
│                                                                          │
│  Page: /app/review-graph/page.tsx                                       │
│                                                                          │
│  • Fetch: GET /api/extraction-session/{session_id}                      │
│  • Parse: nodes = session.result.details.nodes                          │
│  • Parse: edges = session.result.details.edges                          │
│  • Render: Interactive graph visualization                              │
│                                                                          │
│  User sees:                                                              │
│  ├─ Node types: pages, visuals, measures, tables, columns               │
│  ├─ Edge types: visual_uses_measure, measure_uses_column, etc.          │
│  ├─ Interactive graph with zoom/pan                                     │
│  └─ Summary stats: 250 objects, 420 dependencies                        │
└─────────────────────────────────────────────────────────────────────────┘
```

## Key Technical Details

### What's Inside a .pbix File?

A `.pbix` file is actually a **ZIP archive** containing:

```
report.pbix (ZIP)
├── Report/Layout           ← **We extract this!** (JSON format)
│   Contains:
│   • Report pages (sections)
│   • Visual configurations
│   • DAX queries
│   • Filters
│   • Formatting
│
├── DataModel              ← Binary format (not used)
│   Contains:
│   • Table schemas
│   • Relationships
│   • Data (if embedded)
│
├── DataModelSchema        ← XML format (not used)
│   Contains:
│   • Model metadata
│   • Measure definitions
│
└── Other files...
```

### Why Hierarchical Extraction?

Power BI reports can be **HUGE**:
- Large enterprise reports: 50-100+ pages
- Each page: 10-20 visuals
- Each visual: Complex JSON config (1K-5K chars)
- DAX measures: Can be very long expressions
- **Total size: 200K-500K+ characters**

This exceeds most AI model context limits, so we:
1. **Chunk** by report sections (pages)
2. **Process in parallel** (12 concurrent API calls)
3. **Two-pass extraction**:
   - Pass 1: Discover all objects (pages, visuals, measures, etc.)
   - Pass 2: Extract dependencies between objects

### Object Types Extracted

| Type | Example | Description |
|------|---------|-------------|
| `page` | `Page.Overview` | Report page/section |
| `visual` | `Visual.CardTotalRevenue` | Chart, table, card, etc. |
| `measure` | `Measure.TotalRevenue` | DAX calculation |
| `table` | `Table.Sales` | Data model table |
| `column` | `Column.Sales.Amount` | Table column |
| `dataset` | `Dataset.SalesData` | Connected dataset |

### Dependency Types Extracted

| Type | Example | Description |
|------|---------|-------------|
| `page_contains_visual` | Page → Visual | Visual is on page |
| `visual_uses_measure` | Visual → Measure | Visual displays measure |
| `visual_uses_column` | Visual → Column | Visual uses column directly |
| `measure_uses_column` | Measure → Column | Measure calculates from column |
| `measure_uses_measure` | Measure → Measure | Measure references another |
| `column_belongs_to_table` | Column → Table | Column is in table |
| `table_relationship` | Table ↔ Table | FK relationship |

## Performance

**Typical Power BI Report (50 MB .pbix, 20 pages, 150 visuals):**
- Unzip: ~5 seconds
- Pass 1 (discover objects): ~30 seconds (parallel)
- Pass 2 (extract dependencies): ~45 seconds (parallel)
- **Total: ~80 seconds**

**Sequential would take:** ~10 minutes (12x slower!)

## Comparison to SQL Extraction

| Aspect | SQL Extraction | PBIX Extraction |
|--------|----------------|-----------------|
| Input | `.sql` files | `.pbix` files |
| Pre-processing | None (text files) | **Unzip to JSON** |
| Chunking | By SQL objects (CREATE, ALTER) | **By report sections (pages)** |
| Pass 1 | Discover tables, views, procedures | Discover pages, visuals, measures |
| Pass 2 | Extract FK, views, procedures | Extract visual→measure→column |
| Parallel | ✅ Yes | ✅ Yes |
| Model Support | All text models | All text models |

Both follow **exact same hierarchical pattern**! 🎯

