# Power BI JSON Support - Implementation Complete

## Overview

The system now supports Power BI JSON files in addition to SQL sources. Users can upload Power BI metadata JSON files to extract dependencies and visualize their BI infrastructure.

## What's New

### 1. Upload UI Enhancement ✅
- **File Type Selection**: Users can now choose between "SQL Files" and "Non-SQL Sources (JSON)"
- **File Validation**: Accepts `.json` files when non-SQL source type is selected
- **Drag & Drop Support**: Works seamlessly with JSON files

Location: `frontend/app/upload/page.tsx`

### 2. Backend JSON Extractor ✅
- **New Module**: `api/json_extractor.py`
- **Power BI Specific Prompt**: Custom instruction set for Power BI metadata
- **Object Types Supported**:
  - Datasets, Tables, Columns, Measures
  - Relationships (foreign keys)
  - Data Sources
  - Reports, Pages, Visuals
  - DAX expressions

Key Features:
- Parses Power BI JSON structure
- Extracts DAX dependencies from measure expressions
- Handles nested objects (reports → pages → visuals)
- Confidence scoring for each extracted dependency

### 3. API Routing Updates ✅
- **Smart Routing**: `main.py` now routes to SQL or JSON extractor based on `source_type`
- **Separate Paths**: Configured for SQL and non-SQL data sources
- **Unified Interface**: Same extraction workflow regardless of source type

Location: `api/main.py` (lines 2001-2156)

### 4. Graph Visualization Enhancement ✅
- **New Node Colors**: Added colors for Power BI object types
  - Report: Orange (#f97316)
  - Dashboard: Indigo (#6366f1)
  - Dataset: Purple (#8b5cf6)
  - Dataflow: Cyan (#06b6d4)
  - Measure: Pink (#ec4899)
  - Column: Green (#22c55e)
  - Visual: Amber (#f59e0b)
  - Page: Violet (#a855f7)

Location: `frontend/app/review-graph/page.tsx`

## Architecture

```
User Uploads JSON → Upload API → Session Created
                                        ↓
                            Extract Dependencies API
                                        ↓
                    ┌──────────────────┴────────────────┐
                    ↓                                   ↓
            json_extractor.py                  sql_extractor.py
            (Power BI prompt)                  (SQL prompt)
                    ↓                                   ↓
            AI Models (Llama/Claude)           AI Models
                    ↓                                   ↓
                    └──────────────────┬────────────────┘
                                      ↓
                        Unified nodes/edges format
                                      ↓
                        Graph Visualization
```

## Usage Workflow

### Step 1: Prepare Power BI JSON
Export your Power BI model as JSON using:
- Tabular Editor 2 or 3
- DAX Studio
- Power BI REST API

See `docs/POWER_BI_JSON_FORMAT.md` for detailed export instructions.

### Step 2: Upload Files
1. Go to `/upload` page
2. Select "Non-SQL Sources (JSON)"
3. Upload one or more `.json` files
4. Click "Extract Dependencies"

### Step 3: Choose AI Models
- Select one or more models (Llama, Claude, etc.)
- Choose extraction strategy:
  - **Single**: Use first selected model
  - **Ensemble**: Use all models and vote on results

### Step 4: View Results
- **Graph View**: Visual dependency graph with colored nodes
- **Table View**: List of nodes and edges
- **Export**: Download results as JSON

## Example JSON Structure

A simple Power BI model:

```json
{
  "name": "Sales Analytics",
  "model": {
    "tables": [
      {
        "name": "Sales",
        "columns": [
          {"name": "OrderID", "dataType": "int64"},
          {"name": "Amount", "dataType": "decimal"}
        ],
        "measures": [
          {
            "name": "TotalSales",
            "expression": "SUM(Sales[Amount])"
          }
        ]
      }
    ],
    "relationships": [
      {
        "fromTable": "Sales",
        "fromColumn": "CustomerID",
        "toTable": "Customers",
        "toColumn": "CustomerID"
      }
    ]
  }
}
```

Expected extraction:
- **Nodes**: Dataset, Sales table, Amount column, TotalSales measure
- **Edges**: 
  - Sales → Dataset (table_in_dataset)
  - Amount → Sales (column_in_table)
  - TotalSales → Amount (measure_uses_column)

## AI Model Prompt

The JSON extractor uses a specialized prompt that instructs models to:

1. **Parse JSON Structure**
   - Identify tables, columns, measures
   - Extract relationships
   - Find data source connections

2. **Parse DAX Expressions**
   - Extract table/column references from DAX
   - Handle functions like SUM, CALCULATE, RELATED
   - Identify measure-to-measure dependencies

3. **Map Visualizations**
   - Link visuals to measures and columns
   - Track page → visual hierarchy
   - Connect reports to datasets

4. **Confidence Scoring**
   - High (0.9-1.0): Explicit metadata
   - Medium (0.7-0.9): Inferred from DAX
   - Low (0.5-0.7): Ambiguous patterns

## Testing

### Manual Testing
1. Use `data/training/non_sql_sources/test/sample_powerbi.json`
2. Upload via `/upload` page
3. Verify extraction completes successfully
4. Check graph visualization shows Power BI nodes with correct colors

### Expected Results
From `data/training/non_sql_sources/test/sample_powerbi.json`:
- **~15-20 nodes**: Tables, columns, measures, visuals
- **~25-35 edges**: Relationships, dependencies
- **High confidence**: Most relationships should be > 0.9

## Files Changed

### New Files
- `api/json_extractor.py` - Power BI JSON extraction logic
- `docs/POWER_BI_JSON_FORMAT.md` - Format specification
- `docs/POWER_BI_SUPPORT.md` - This document
- `data/training/non_sql_sources/test/sample_powerbi.json` - Sample file for testing

### Modified Files
- `api/main.py` - Added routing for JSON sources
- `frontend/app/review-graph/page.tsx` - Added Power BI node colors
- `frontend/app/upload/page.tsx` - Already supported JSON (no changes needed)

## API Endpoints

All existing endpoints work with JSON sources:

### Upload
```http
POST /api/upload-sources
Content-Type: multipart/form-data

files: [file1.json, file2.json]
source_type: "non_sql_sources"
```

### Extract
```http
POST /api/extract-dependencies
Content-Type: multipart/form-data

session_id: "user_session_123456"
models: ["Llama 3.3 70B Instruct", "Claude Sonnet 4"]
strategy: "ensemble"
```

### Get Session
```http
GET /api/extraction-session/{session_id}
```

## Configuration

Environment variables (already configured):
```bash
# Data paths
LOCAL_TRAINING_DATA_PATH_SQL=./data/training/sql_sources
LOCAL_TRAINING_DATA_PATH_NON_SQL=./data/training/non_sql_sources
LOCAL_TRAINING_RESULTS_PATH_SQL=./data/results/sql_sources
LOCAL_TRAINING_RESULTS_PATH_NON_SQL=./data/results/non_sql_sources

# Model endpoints (shared by SQL and JSON extractors)
LLAMA_8B_ENDPOINT=https://...
LLAMA_70B_ENDPOINT=https://...
CLAUDE_SONNET_4_ENDPOINT=https://...
```

## Limitations & Future Enhancements

### Current Limitations
1. **DAX Parsing**: Complex nested DAX may have lower confidence
2. **Dynamic References**: Table/column references via variables are harder to extract
3. **M Code**: Power Query M expressions are not yet parsed
4. **Dataflows**: Limited support for dataflow transformations

### Future Enhancements
1. **M Code Parser**: Extract dependencies from Power Query transformations
2. **Advanced DAX**: Better handling of CALCULATE, FILTER, ALL
3. **Incremental Refresh**: Track partition dependencies
4. **Row-Level Security**: Extract RLS role dependencies
5. **Composite Models**: Handle models with multiple data sources
6. **Tableau/Looker**: Extend to other BI tools

## Support for Other BI Tools

The JSON extractor is designed to be extensible:

### Coming Soon
- **Tableau** (.twb/.twbx → JSON conversion)
- **Looker** (LookML → JSON)
- **dbt** (manifest.json native support)
- **Qlik** (QVF metadata export)

### Custom JSON Format
If your BI tool can export to JSON, you can adapt the extractor by:
1. Updating the prompt in `json_extractor.py`
2. Adding tool-specific object types
3. Updating node colors in graph visualization

## Troubleshooting

### "No JSON files found"
- Ensure files have `.json` extension
- Check that `source_type` is set to `"non_sql_sources"`

### "Invalid JSON structure"
- Validate JSON with a JSON validator
- Check for required fields: `tables`, `columns`, `measures`

### "Low confidence scores"
- DAX expressions may be too complex
- Try simplifying measures or adding more context
- Use ensemble mode with multiple models

### "Graph not displaying correctly"
- Clear browser cache
- Check browser console for errors
- Verify nodes have valid `id` and `type` fields

## Example Output

For the sample file, expected extraction:

```json
{
  "nodes": [
    {
      "id": "Dataset.SalesAnalytics",
      "type": "dataset",
      "confidence": 0.98
    },
    {
      "id": "Table.Sales",
      "type": "table",
      "confidence": 0.98
    },
    {
      "id": "Measure.TotalSales",
      "type": "measure",
      "expression": "SUM(Sales[Amount])",
      "confidence": 0.95
    }
  ],
  "edges": [
    {
      "from": "Table.Sales",
      "to": "Dataset.SalesAnalytics",
      "type": "table_in_dataset",
      "confidence": 0.98
    },
    {
      "from": "Measure.TotalSales",
      "to": "Column.Sales.Amount",
      "type": "measure_uses_column",
      "confidence": 0.95
    }
  ],
  "confidence": 0.96
}
```

## Next Steps

1. **Test with Real Data**: Upload your own Power BI JSON files
2. **Provide Feedback**: Report issues or missing dependencies
3. **Documentation**: Add more examples for your specific use case
4. **Integration**: Connect with your BI deployment pipeline

## Resources

- Power BI JSON Format Guide: `docs/POWER_BI_JSON_FORMAT.md`
- Sample File: `data/training/non_sql_sources/test/sample_powerbi.json`
- API Documentation: `api/README.md`
- Frontend Components: `frontend/README.md`

## Questions?

For issues or questions:
1. Check existing documentation
2. Review sample files
3. Test with simplified JSON first
4. Open an issue with example JSON (redacted if needed)

