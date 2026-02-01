# Power BI Schema Extraction from ReportLayout.json

## Overview

Enhanced PBIX extraction now parses **detailed schema information** from the `query` and `dataTransforms` fields in ReportLayout.json to extract:
- Column names, data types, and categories
- Measure definitions, DAX expressions, and formats
- Table references and relationships
- Visual-to-schema mappings

## What Gets Extracted

### 1. From `query` Field

```json
"query": "{\"Commands\":[{\"SemanticQueryDataShapeCommand\":{\"Query\":{
  \"From\":[
    {\"Name\":\"d\",\"Entity\":\"Date\"},
    {\"Name\":\"i\",\"Entity\":\"Item\"},
    {\"Name\":\"i1\",\"Entity\":\"Invoice Line Item\"}
  ],
  \"Select\":[
    {\"Column\":{\"Expression\":{\"SourceRef\":{\"Source\":\"d\"}},\"Property\":\"Mon\"},\"Name\":\"select\"},
    {\"Column\":{\"Expression\":{\"SourceRef\":{\"Source\":\"i\"}},\"Property\":\"Category\"},\"Name\":\"select1\"},
    {\"Measure\":{\"Expression\":{\"SourceRef\":{\"Source\":\"i1\"}},\"Property\":\"Total Invoice\"},\"Name\":\"select2\"}
  ]
}}}"
```

**Extracted:**
- **Tables**: `Date`, `Item`, `Invoice Line Item`
- **Columns**: `Date.Mon`, `Item.Category`
- **Measures**: `Invoice Line Item.Total Invoice`

### 2. From `dataTransforms.selects` Field

```json
"selects": [
  {
    "displayName": "Mon",
    "queryName": "select",
    "roles": {"Category": true},
    "type": {"category": null, "underlyingType": 1},
    "expr": {"Column": {"Expression": {"SourceRef": {"Entity": "Date"}}, "Property": "Mon"}}
  },
  {
    "displayName": "Total Invoice",
    "format": "\\$#,0.00;(\\$#,0.00);\\$#,0.00",
    "queryName": "select2",
    "roles": {"Y": true},
    "type": {"category": null, "underlyingType": 258},
    "expr": {"Measure": {"Expression": {"SourceRef": {"Entity": "Invoice Line Item"}}, "Property": "Total Invoice"}}
  }
]
```

**Extracted:**
- **Column Schema**:
  - Name: "Mon"
  - Table: "Date"
  - Data Type: 1 (text/string)
  - Role: Category axis
  
- **Measure Schema**:
  - Name: "Total Invoice"
  - Table: "Invoice Line Item"
  - Data Type: 258 (decimal/currency)
  - Format: "$#,0.00" (currency format)
  - Role: Y-axis (values)

## Data Type Mapping

Power BI `underlyingType` → SQL Types:

| underlyingType | SQL Type | Description |
|----------------|----------|-------------|
| 1 | `TEXT` | String/text |
| 2 | `INTEGER` | Whole number |
| 3 | `INTEGER` | Integer |
| 258 | `DECIMAL` | Decimal number |
| 259 | `DECIMAL` | Percentage (decimal) |
| 260 | `INTEGER` | Numeric |
| 1025 | `DATETIME` | Date/Time |
| 2048 | `TEXT` | Text category |
| 6620161 | `TEXT` | City (categorized text) |
| 6751233 | `TEXT` | Country (categorized text) |

## Enhanced Extraction Output

### Before (No Schema):
```json
{
  "nodes": [
    {"id": "Visual.LineChart1", "type": "visual", "confidence": 0.95},
    {"id": "Table.Date", "type": "table", "confidence": 0.98},
    {"id": "Measure.TotalInvoice", "type": "measure", "confidence": 0.95}
  ],
  "edges": [
    {"from": "Visual.LineChart1", "to": "Measure.TotalInvoice", "type": "visual_uses_measure"}
  ]
}
```

### After (With Schema, Columns in Properties):
```json
{
  "nodes": [
    {
      "id": "Visual.LineChart1",
      "type": "visual",
      "visualType": "lineChart",
      "title": "Total Invoice by Month and Category",
      "columns": [
        {"name": "Mon", "table": "Date", "dataType": "text", "role": "Category"},
        {"name": "Category", "table": "Item", "dataType": "text", "role": "Series"}
      ],
      "measures": [
        {"name": "Total Invoice", "table": "Invoice Line Item"}
      ],
      "confidence": 0.95
    },
    {
      "id": "Table.Date",
      "type": "table",
      "name": "Date",
      "confidence": 0.98
    },
    {
      "id": "Table.Item",
      "type": "table",
      "name": "Item",
      "confidence": 0.98
    },
    {
      "id": "Table.InvoiceLineItem",
      "type": "table",
      "name": "Invoice Line Item",
      "confidence": 0.98
    },
    {
      "id": "Measure.TotalInvoice",
      "type": "measure",
      "name": "Total Invoice",
      "table": "Invoice Line Item",
      "dataType": "decimal",
      "format": "$#,0.00",
      "expression": "SUM('Invoice Line Item'[Amount])",
      "columns": [
        {"name": "Amount", "table": "Invoice Line Item", "dataType": "decimal"}
      ],
      "confidence": 0.95
    }
  ],
  "edges": [
    {"from": "Visual.LineChart1", "to": "Table.Date", "type": "visual_uses_table"},
    {"from": "Visual.LineChart1", "to": "Table.Item", "type": "visual_uses_table"},
    {"from": "Visual.LineChart1", "to": "Measure.TotalInvoice", "type": "visual_uses_measure"},
    {"from": "Measure.TotalInvoice", "to": "Table.InvoiceLineItem", "type": "measure_uses_table"}
  ]
}
```

**Note**: Columns are stored as properties within Visual/Measure nodes and displayed in the Object Details panel, not as separate graph nodes.

## Schema-Based Use Cases

### 1. Data Lineage
**Question:** "Where does the 'Total Invoice' measure get its data?"

**Answer from schema:**
```
Measure.TotalInvoice (decimal, $#,0.00)
└─ Table: Invoice Line Item
   └─ Expression: SUM('Invoice Line Item'[Amount])
      └─ Column: Invoice Line Item.Amount (decimal)
```

### 2. Type Analysis
**Question:** "What data types are used in the 'Sales Overview' visual?"

**Answer:**
```
Visual: Sales Overview (lineChart)
├─ Columns (text):
│  ├─ Date.Mon → Category axis
│  └─ Item.Category → Series
└─ Measures (decimal):
   └─ Invoice Line Item.Total Invoice ($#,0.00) → Y-axis
```

### 3. Format Analysis
**Question:** "Which measures use currency formatting?"

**Answer from schema:**
```
Measure.TotalInvoice: format="$#,0.00" ✓
Measure.DiscountPercent: format="0.00%" ✗
Measure.Quantity: format="#,0" ✗
```

### 4. Impact Analysis
**Question:** "If I change the 'Amount' column, what gets affected?"

**Answer from dependencies:**
```
Column.InvoiceLineItem.Amount
└─ Used by Measure.TotalInvoice
   ├─ Used by Visual.LineChart1 (Spend Overview page)
   ├─ Used by Visual.BarChart1 (Discount Analysis page)
   └─ Used by Measure.AverageInvoice
      └─ Used by Visual.Card1 (Overview page)
```

## AI Prompt Updates

### Pass 1: Object Discovery
- ✅ Now parses `query.Commands[].SemanticQueryDataShapeCommand.Query.Select[]`
- ✅ Now parses `dataTransforms.selects[]`
- ✅ Extracts schema metadata for each object
- ✅ Maps data types using underlyingType codes

### Pass 2: Dependency Extraction
- ✅ Parses visual roles (Category, Series, Y, Y2, etc.)
- ✅ Creates `visual_uses_column` edges from role assignments
- ✅ Creates `visual_uses_measure` edges from measure references
- ✅ Creates `column_belongs_to_table` edges from entity references
- ✅ Creates `measure_belongs_to_table` edges from entity context

## UI Pattern: Matching SQL Sources

### Graph Visualization
**Shown as Nodes:**
- Pages (green)
- Visuals (blue)
- Measures (purple)
- Tables (orange)

**NOT Shown as Nodes:**
- Columns (too many, clutters graph)

### Object Details Panel
When you click a Visual or Measure node, the details panel shows:
- **Visual Details:**
  - Type: lineChart, barChart, map, etc.
  - Title
  - **Columns Used:** List of columns with table, dataType, role
  - **Measures Used:** List of measures
  
- **Measure Details:**
  - Name
  - Table
  - Data Type
  - Format (e.g., $#,0.00)
  - DAX Expression
  - **Columns Used:** List of columns referenced in DAX

This matches how SQL sources display column information in the details panel!

## Benefits

1. **Clean Graph**: Only show high-level objects (Pages, Visuals, Measures, Tables)
2. **Complete Data Model**: Full column details available in details panel
3. **Accurate Dependencies**: Schema-based relationships vs. text-based guessing
4. **Type Safety**: Know data types for validation and transformation
5. **Format Awareness**: Understand display formats (currency, percentage, etc.)
6. **Better Lineage**: Trace data flow from tables → measures → visuals
7. **Impact Analysis**: See what breaks when schema changes
8. **Consistent UX**: Same pattern as SQL sources (columns in details panel)

## Implementation Details

### Files Modified
1. `api/pbix_extractor_hierarchical.py`: Enhanced prompts to parse schema
2. `api/scripts/dependency_types_config.py`: Added Power BI node/edge types
3. `docs/PBIX_SCHEMA_EXTRACTION.md`: This documentation

### New Node Types
- `page` - Report page/section
- `visual` - Visualization with columns stored in properties
- `measure` - DAX measure with columns stored in properties
- `dataset` - Power BI dataset
- `table` - Data model table (reused from SQL)

**Note**: `column` is NOT a node type - columns are properties within Visual/Measure nodes

### New Edge Types
- `page_contains_visual` - Page → Visual
- `visual_uses_table` - Visual → Table (column details in visual.columns property)
- `visual_uses_measure` - Visual → Measure
- `measure_uses_table` - Measure → Table (column details in measure.columns property)
- `measure_uses_measure` - Measure → Measure (calculated measure)
- `table_relationship` - Table ↔ Table (FK relationships)

## Example ReportLayout.json Structure

See attached file: `/Users/suneel.sunkara/Downloads/ReportLayout.json`

Key sections to parse:
- `sections[]`: Report pages
- `sections[].visualContainers[]`: Visuals on each page
- `visualContainers[].config`: Visual type, title, layout
- `visualContainers[].query`: **DAX query with table/column references**
- `visualContainers[].dataTransforms`: **Detailed schema metadata**

## Testing

```bash
# 1. Deploy updated code
./deploy.sh

# 2. Upload ReportLayout.json or .pbix file
# Upload to "Non-SQL Sources"

# 3. Extract with Claude Sonnet 4
# Select model and click "Extract Dependencies"

# 4. Verify schema extraction
# Check results for:
#  - Nodes with schema property
#  - Columns with dataType property
#  - Measures with format and expression
#  - Dependencies: visual_uses_column, column_belongs_to_table
```

## Next Steps

1. ✅ Update AI prompts to parse schema
2. ✅ Add Power BI types to dependency_types_config.py
3. ⏳ Test with sample ReportLayout.json
4. ⏳ Verify schema appears in frontend graph
5. ⏳ Add schema display to node detail panels

