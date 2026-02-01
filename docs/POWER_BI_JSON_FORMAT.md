# Power BI JSON Format Guide

This document describes the expected Power BI JSON format for dependency extraction.

## Overview

The system can now extract dependencies from Power BI JSON metadata files. These files should contain information about:
- Datasets, tables, columns, measures
- Relationships between tables
- DAX expressions in measures
- Data sources and connections
- Reports, dashboards, and visualizations

## Supported JSON Formats

### Format 1: Power BI Dataset Model JSON

This is the most common format, exported from Power BI Desktop or Service.

```json
{
  "name": "Sales Analytics",
  "compatibilityLevel": 1550,
  "model": {
    "culture": "en-US",
    "dataSources": [
      {
        "name": "SqlServer localhost SalesDB",
        "connectionString": "Data Source=localhost;Initial Catalog=SalesDB",
        "provider": "System.Data.SqlClient"
      }
    ],
    "tables": [
      {
        "name": "Sales",
        "columns": [
          {
            "name": "OrderID",
            "dataType": "int64",
            "sourceColumn": "OrderID"
          },
          {
            "name": "CustomerID",
            "dataType": "int64",
            "sourceColumn": "CustomerID"
          },
          {
            "name": "Amount",
            "dataType": "decimal",
            "sourceColumn": "Amount"
          },
          {
            "name": "OrderDate",
            "dataType": "dateTime",
            "sourceColumn": "OrderDate"
          }
        ],
        "measures": [
          {
            "name": "TotalSales",
            "expression": "SUM(Sales[Amount])"
          },
          {
            "name": "AvgOrderValue",
            "expression": "AVERAGE(Sales[Amount])"
          }
        ],
        "partitions": [
          {
            "name": "Sales",
            "source": {
              "type": "query",
              "query": "SELECT * FROM Sales",
              "dataSource": "SqlServer localhost SalesDB"
            }
          }
        ]
      },
      {
        "name": "Customers",
        "columns": [
          {
            "name": "CustomerID",
            "dataType": "int64",
            "sourceColumn": "CustomerID"
          },
          {
            "name": "CustomerName",
            "dataType": "string",
            "sourceColumn": "CustomerName"
          },
          {
            "name": "Region",
            "dataType": "string",
            "sourceColumn": "Region"
          }
        ],
        "partitions": [
          {
            "name": "Customers",
            "source": {
              "type": "query",
              "query": "SELECT * FROM Customers",
              "dataSource": "SqlServer localhost SalesDB"
            }
          }
        ]
      },
      {
        "name": "DateDimension",
        "columns": [
          {
            "name": "Date",
            "dataType": "dateTime"
          },
          {
            "name": "Year",
            "dataType": "int64"
          },
          {
            "name": "Month",
            "dataType": "int64"
          },
          {
            "name": "Quarter",
            "dataType": "int64"
          }
        ],
        "partitions": [
          {
            "name": "DateDimension",
            "source": {
              "type": "calculated",
              "expression": "CALENDAR(DATE(2020,1,1), DATE(2025,12,31))"
            }
          }
        ]
      }
    ],
    "relationships": [
      {
        "name": "Sales_Customers",
        "fromTable": "Sales",
        "fromColumn": "CustomerID",
        "toTable": "Customers",
        "toColumn": "CustomerID",
        "crossFilteringBehavior": "bothDirections"
      },
      {
        "name": "Sales_DateDimension",
        "fromTable": "Sales",
        "fromColumn": "OrderDate",
        "toTable": "DateDimension",
        "toColumn": "Date"
      }
    ]
  },
  "reports": [
    {
      "name": "SalesOverview",
      "pages": [
        {
          "name": "Overview",
          "visuals": [
            {
              "type": "card",
              "name": "TotalSalesCard",
              "fields": [
                {
                  "measure": "TotalSales"
                }
              ]
            },
            {
              "type": "barChart",
              "name": "SalesByRegion",
              "fields": [
                {
                  "column": "Customers[Region]",
                  "axis": "x"
                },
                {
                  "measure": "TotalSales",
                  "axis": "y"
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

### Format 2: Simplified Power BI JSON

A simpler format focusing on key relationships:

```json
{
  "dataset": "Sales Analytics",
  "tables": [
    {
      "name": "Sales",
      "source": "SQL Server",
      "columns": ["OrderID", "CustomerID", "Amount", "OrderDate"]
    },
    {
      "name": "Customers",
      "source": "SQL Server",
      "columns": ["CustomerID", "CustomerName", "Region"]
    }
  ],
  "relationships": [
    {
      "from": "Sales.CustomerID",
      "to": "Customers.CustomerID",
      "type": "many-to-one"
    }
  ],
  "measures": [
    {
      "name": "TotalSales",
      "table": "Sales",
      "formula": "SUM(Sales[Amount])"
    }
  ]
}
```

## Expected Extraction Output

When you upload a Power BI JSON file, the system will extract:

### Nodes
- **Dataset**: The Power BI dataset/model
- **Tables**: Each table in the model
- **Columns**: Columns within tables
- **Measures**: DAX calculations
- **Data Sources**: External connections
- **Reports**: Power BI reports
- **Dashboards**: Dashboard collections
- **Visuals**: Individual visualizations
- **Pages**: Report pages

### Edges (Dependencies)
- **table_in_dataset**: Table belongs to dataset
- **column_in_table**: Column belongs to table
- **measure_uses_column**: Measure references column in DAX
- **measure_uses_measure**: Measure references another measure
- **relationship**: Foreign key between tables
- **table_uses_source**: Table pulls from data source
- **visual_uses_measure**: Visual displays measure
- **visual_uses_column**: Visual displays column
- **page_contains_visual**: Page contains visual
- **report_uses_dataset**: Report consumes dataset

## How to Export Power BI JSON

### From Power BI Desktop

1. Open your .pbix file in Power BI Desktop
2. Go to **External Tools** tab
3. Use **Tabular Editor** or **DAX Studio** to export the model as JSON
4. Save the file with a `.json` extension

### Using Power BI REST API

```powershell
# Get dataset metadata
$headers = @{
    "Authorization" = "Bearer $accessToken"
}
$datasetId = "your-dataset-id"
$url = "https://api.powerbi.com/v1.0/myorg/datasets/$datasetId"
$response = Invoke-RestMethod -Uri $url -Headers $headers -Method Get
$response | ConvertTo-Json -Depth 10 | Out-File "dataset.json"
```

### Using Tabular Editor 2

1. Open your model in Tabular Editor 2
2. Go to **File** → **Export** → **Save to Folder**
3. Select the output directory
4. The tool will generate JSON files with the model structure

## Example: Complete Power BI Model

See the `data/training/non_sql_sources/test/sample_powerbi.json` file in the project for a complete example with:
- Multiple tables with relationships
- DAX measures with cross-table references
- Data source connections
- Report and visual definitions

## Validation

After uploading, the system will:
1. Parse the JSON structure
2. Identify tables, columns, measures, and relationships
3. Parse DAX expressions to find dependencies
4. Generate a dependency graph
5. Display results with confidence scores

## Tips for Best Results

1. **Export Full Model**: Include all tables, relationships, and measures
2. **Include DAX Expressions**: The system parses DAX to find dependencies
3. **Add Metadata**: Include descriptions and display names for better visualization
4. **Multiple Files**: You can upload multiple JSON files representing different parts of your BI infrastructure
5. **File Size**: Keep individual files under 100KB for best performance

## Troubleshooting

### "No tables found"
- Ensure your JSON has a `tables` or `model.tables` array
- Check that table objects have a `name` property

### "No relationships detected"
- Verify your JSON includes a `relationships` array
- Check relationship objects have `fromTable`, `toTable`, `fromColumn`, `toColumn` properties

### "DAX parsing failed"
- Make sure measure expressions are valid DAX
- The system supports standard DAX functions (SUM, CALCULATE, RELATED, etc.)
- Complex dynamic DAX may have lower confidence scores

## Next Steps

After successful extraction:
1. Review the dependency graph visualization
2. Identify missing relationships (shown with lower confidence)
3. Export results to share with your team
4. Use insights to document your BI architecture

