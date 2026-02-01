# Power BI Extraction Example

## Sample Report Structure

Let's say you upload this Power BI report:

```
📊 Sales Analysis.pbix
├── 📄 Page: "Overview"
│   ├── 📊 Visual: Card - Total Revenue
│   ├── 📊 Visual: Bar Chart - Sales by Region
│   └── 📊 Visual: Line Chart - Revenue Trend
│
├── 📄 Page: "Product Analysis"
│   ├── 📊 Visual: Table - Top Products
│   └── 📊 Visual: Pie Chart - Category Distribution
│
└── 📄 Page: "Customer Analysis"
    ├── 📊 Visual: Map - Customer Locations
    └── 📊 Visual: Matrix - Customer Segments
```

## What Gets Extracted

### 1. Nodes (Objects)

```json
{
  "nodes": [
    // Pages
    {"id": "Page.Overview", "type": "page", "confidence": 0.98},
    {"id": "Page.ProductAnalysis", "type": "page", "confidence": 0.98},
    {"id": "Page.CustomerAnalysis", "type": "page", "confidence": 0.98},
    
    // Visuals
    {"id": "Visual.CardTotalRevenue", "type": "visual", "visual_type": "card", "confidence": 0.96},
    {"id": "Visual.BarChartSalesByRegion", "type": "visual", "visual_type": "barChart", "confidence": 0.95},
    {"id": "Visual.LineChartRevenueTrend", "type": "visual", "visual_type": "lineChart", "confidence": 0.94},
    {"id": "Visual.TableTopProducts", "type": "visual", "visual_type": "table", "confidence": 0.96},
    {"id": "Visual.PieCategoryDistribution", "type": "visual", "visual_type": "pieChart", "confidence": 0.93},
    {"id": "Visual.MapCustomerLocations", "type": "visual", "visual_type": "map", "confidence": 0.95},
    {"id": "Visual.MatrixCustomerSegments", "type": "visual", "visual_type": "matrix", "confidence": 0.94},
    
    // Measures (DAX)
    {"id": "Measure.TotalRevenue", "type": "measure", "expression": "SUM(Sales[Amount])", "confidence": 0.96},
    {"id": "Measure.RevenueYTD", "type": "measure", "expression": "TOTALYTD([TotalRevenue], 'Date'[Date])", "confidence": 0.94},
    {"id": "Measure.SalesGrowth", "type": "measure", "confidence": 0.92},
    
    // Tables
    {"id": "Table.Sales", "type": "table", "confidence": 0.98},
    {"id": "Table.Products", "type": "table", "confidence": 0.98},
    {"id": "Table.Customers", "type": "table", "confidence": 0.98},
    {"id": "Table.Date", "type": "table", "confidence": 0.98},
    
    // Columns
    {"id": "Column.Sales.Amount", "type": "column", "data_type": "decimal", "confidence": 0.97},
    {"id": "Column.Sales.Quantity", "type": "column", "data_type": "integer", "confidence": 0.97},
    {"id": "Column.Sales.OrderDate", "type": "column", "data_type": "date", "confidence": 0.97},
    {"id": "Column.Products.ProductName", "type": "column", "confidence": 0.96},
    {"id": "Column.Products.Category", "type": "column", "confidence": 0.96},
    {"id": "Column.Customers.CustomerName", "type": "column", "confidence": 0.96},
    {"id": "Column.Customers.Region", "type": "column", "confidence": 0.96},
    {"id": "Column.Date.Date", "type": "column", "confidence": 0.97}
  ]
}
```

### 2. Edges (Dependencies)

```json
{
  "edges": [
    // Page → Visual relationships
    {"from": "Page.Overview", "to": "Visual.CardTotalRevenue", "type": "page_contains_visual", "confidence": 0.98},
    {"from": "Page.Overview", "to": "Visual.BarChartSalesByRegion", "type": "page_contains_visual", "confidence": 0.98},
    {"from": "Page.Overview", "to": "Visual.LineChartRevenueTrend", "type": "page_contains_visual", "confidence": 0.98},
    {"from": "Page.ProductAnalysis", "to": "Visual.TableTopProducts", "type": "page_contains_visual", "confidence": 0.98},
    {"from": "Page.ProductAnalysis", "to": "Visual.PieCategoryDistribution", "type": "page_contains_visual", "confidence": 0.98},
    {"from": "Page.CustomerAnalysis", "to": "Visual.MapCustomerLocations", "type": "page_contains_visual", "confidence": 0.98},
    {"from": "Page.CustomerAnalysis", "to": "Visual.MatrixCustomerSegments", "type": "page_contains_visual", "confidence": 0.98},
    
    // Visual → Measure relationships
    {"from": "Visual.CardTotalRevenue", "to": "Measure.TotalRevenue", "type": "visual_uses_measure", "confidence": 0.95},
    {"from": "Visual.LineChartRevenueTrend", "to": "Measure.TotalRevenue", "type": "visual_uses_measure", "confidence": 0.94},
    {"from": "Visual.LineChartRevenueTrend", "to": "Measure.RevenueYTD", "type": "visual_uses_measure", "confidence": 0.93},
    
    // Visual → Column relationships (direct column usage)
    {"from": "Visual.BarChartSalesByRegion", "to": "Column.Customers.Region", "type": "visual_uses_column", "confidence": 0.96},
    {"from": "Visual.BarChartSalesByRegion", "to": "Column.Sales.Amount", "type": "visual_uses_column", "confidence": 0.95},
    {"from": "Visual.TableTopProducts", "to": "Column.Products.ProductName", "type": "visual_uses_column", "confidence": 0.96},
    {"from": "Visual.TableTopProducts", "to": "Column.Sales.Amount", "type": "visual_uses_column", "confidence": 0.95},
    {"from": "Visual.PieCategoryDistribution", "to": "Column.Products.Category", "type": "visual_uses_column", "confidence": 0.94},
    
    // Measure → Column relationships (DAX dependencies)
    {"from": "Measure.TotalRevenue", "to": "Column.Sales.Amount", "type": "measure_uses_column", "confidence": 0.97},
    {"from": "Measure.RevenueYTD", "to": "Measure.TotalRevenue", "type": "measure_uses_measure", "confidence": 0.95},
    {"from": "Measure.RevenueYTD", "to": "Column.Date.Date", "type": "measure_uses_column", "confidence": 0.94},
    
    // Column → Table relationships
    {"from": "Column.Sales.Amount", "to": "Table.Sales", "type": "column_belongs_to_table", "confidence": 0.99},
    {"from": "Column.Sales.Quantity", "to": "Table.Sales", "type": "column_belongs_to_table", "confidence": 0.99},
    {"from": "Column.Sales.OrderDate", "to": "Table.Sales", "type": "column_belongs_to_table", "confidence": 0.99},
    {"from": "Column.Products.ProductName", "to": "Table.Products", "type": "column_belongs_to_table", "confidence": 0.99},
    {"from": "Column.Products.Category", "to": "Table.Products", "type": "column_belongs_to_table", "confidence": 0.99},
    {"from": "Column.Customers.CustomerName", "to": "Table.Customers", "type": "column_belongs_to_table", "confidence": 0.99},
    {"from": "Column.Customers.Region", "to": "Table.Customers", "type": "column_belongs_to_table", "confidence": 0.99},
    
    // Table → Table relationships (FK relationships)
    {"from": "Table.Sales", "to": "Table.Products", "type": "table_relationship", "relationship_type": "many_to_one", "confidence": 0.96},
    {"from": "Table.Sales", "to": "Table.Customers", "type": "table_relationship", "relationship_type": "many_to_one", "confidence": 0.96},
    {"from": "Table.Sales", "to": "Table.Date", "type": "table_relationship", "relationship_type": "many_to_one", "confidence": 0.96}
  ]
}
```

## Visual Representation

```
Page: Overview
    │
    ├─> Visual: Card (Total Revenue)
    │       │
    │       └─> Measure: TotalRevenue
    │               │
    │               └─> Column: Sales.Amount
    │                       │
    │                       └─> Table: Sales
    │
    ├─> Visual: Bar Chart (Sales by Region)
    │       │
    │       ├─> Column: Customers.Region ──> Table: Customers
    │       └─> Column: Sales.Amount ──> Table: Sales
    │
    └─> Visual: Line Chart (Revenue Trend)
            │
            ├─> Measure: TotalRevenue ──> Column: Sales.Amount
            └─> Measure: RevenueYTD ──┬─> Measure: TotalRevenue
                                       └─> Column: Date.Date ──> Table: Date

Table Relationships:
    Sales ──(many-to-one)──> Products
    Sales ──(many-to-one)──> Customers
    Sales ──(many-to-one)──> Date
```

## Frontend Display

When you view the results, you'll see:

### Summary Stats
```
Total Objects: 28
├─ Pages: 3
├─ Visuals: 7
├─ Measures: 3
├─ Tables: 4
└─ Columns: 8

Total Dependencies: 32
├─ page_contains_visual: 7
├─ visual_uses_measure: 4
├─ visual_uses_column: 8
├─ measure_uses_column: 3
├─ measure_uses_measure: 1
├─ column_belongs_to_table: 8
└─ table_relationship: 3
```

### Interactive Graph
- **Green nodes**: Pages
- **Blue nodes**: Visuals
- **Purple nodes**: Measures
- **Orange nodes**: Tables
- **Yellow nodes**: Columns
- **Arrows**: Dependencies (color-coded by type)

### Filters
- Filter by object type: Show only measures
- Filter by page: Show only "Overview" page objects
- Filter by dependency type: Show only visual→measure relationships
- Search: Find "TotalRevenue"

## Real-World Use Cases

### 1. Impact Analysis
**Question:** "If I change the TotalRevenue measure, what gets affected?"

**Answer from graph:**
```
Measure.TotalRevenue is used by:
├─ Visual.CardTotalRevenue (Page: Overview)
├─ Visual.LineChartRevenueTrend (Page: Overview)
└─ Measure.RevenueYTD (which is used by Visual.LineChartRevenueTrend)

Total impact: 3 visuals across 1 page
```

### 2. Unused Objects
**Question:** "Are there any measures not used by any visual?"

**Answer from graph:**
```
Measure.SalesGrowth
├─ Defined in data model
├─ Has dependencies on: Column.Sales.Amount
└─ Used by: NONE ⚠️ (candidate for cleanup)
```

### 3. Data Lineage
**Question:** "Where does the 'Sales by Region' chart get its data?"

**Answer from graph:**
```
Visual.BarChartSalesByRegion
└─ Uses: Column.Customers.Region
    └─ From: Table.Customers
        └─ Related to: Table.Sales (via FK relationship)
└─ Uses: Column.Sales.Amount
    └─ From: Table.Sales
```

### 4. Complexity Analysis
**Question:** "Which measure has the most dependencies?"

**Answer from graph:**
```
Measure.RevenueYTD: 3 dependencies
├─ measure_uses_measure: Measure.TotalRevenue
├─ measure_uses_column: Column.Date.Date
└─ Used by 1 visual

Measure.TotalRevenue: 2 dependencies
├─ measure_uses_column: Column.Sales.Amount
└─ Used by 2 visuals + 1 measure
```

## Comparison to SQL Extraction

| Power BI Extraction | SQL Extraction |
|---------------------|----------------|
| **Pages** (3) | **Schemas** (3) |
| **Visuals** (7) | **Views** (12) |
| **Measures** (3) | **Functions** (8) |
| **Tables** (4) | **Tables** (15) |
| **Columns** (8) | **Columns** (80) |
| **visual_uses_measure** | **view_dependency** |
| **measure_uses_column** | **function_dependency** |
| **table_relationship** | **foreign_key** |

Both produce the **same graph structure**! 🎯

