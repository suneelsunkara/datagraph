# Metadata Extraction Architecture
## Universal AI-First Approach for ALL Source Types

## Problem: Hardcoded Source-Specific Patterns Don't Scale

### ❌ Old Approach (Wrong) - Applies to ALL Source Types

**For SQL Sources:**
```
1. AI extracts nodes (no metadata)
2. Regex post-processing for each database:
   ├─ SQL Server patterns (@params, SELECT INTO, etc.)
   ├─ PostgreSQL patterns ((params), CREATE TABLE AS, etc.)
   ├─ Oracle patterns (IS/AS, RETURN, etc.)
   ├─ Snowflake patterns (need to add...)
   └─ ...infinite variations
```

**For BI Tool Sources:**
```
1. AI extracts nodes (no metadata)
2. JSON parsing for each tool:
   ├─ Power BI JSON structure patterns
   ├─ Tableau TWB/TDS patterns
   ├─ Looker LookML patterns
   ├─ Qlik JSON patterns
   └─ ...infinite tool variations
```

**For Image Sources:**
```
1. Vision AI extracts nodes (no metadata)
2. Manual pattern matching:
   ├─ OCR text extraction
   ├─ Position-based column detection
   ├─ Line-following for relationships
   └─ ...unreliable and fragile
```

**Universal Problems:**
- ❌ **Unsustainable**: Every new source/tool requires new hardcoded patterns
- ❌ **Brittle**: Patterns break with variations and edge cases
- ❌ **Maintenance nightmare**: Hundreds of source-specific patterns to maintain
- ❌ **Duplicated work**: AI already understood the source, why re-parse?
- ❌ **Never complete**: Can't cover every tool, database, diagram format
- ❌ **Blocks innovation**: Can't support new tools quickly

### ✅ New Approach (Correct)

```
1. AI extracts nodes WITH metadata (columns, parameters, return types, schema)
   └─ AI is database-agnostic - understands ALL SQL dialects naturally
   
2. Simple regex fallback ONLY for cases where AI missed metadata
   └─ Minimal patterns, not comprehensive
```

**Benefits:**
- ✅ **Database-agnostic**: AI understands SQL Server, PostgreSQL, Oracle, Snowflake, MySQL, T-SQL, PL/SQL, etc.
- ✅ **No maintenance burden**: No need to add patterns for new databases
- ✅ **Handles edge cases**: AI understands context and complex syntax
- ✅ **Future-proof**: Works with any SQL dialect without code changes
- ✅ **Single source of truth**: AI does the parsing once

## Implementation Details

### Updated AI Extraction Prompt

The prompt now **explicitly requests metadata** for all object types:

```json
{
  "nodes": [
    {
      "id": "dbo.ProfitAndLossReport",
      "type": "procedure",
      "source_file": "dbo.ProfitAndLossReport.sql",
      "schema": "dbo",
      "parameters": [
        {
          "name": "@Period",
          "type": "INT",
          "direction": "IN"
        },
        {
          "name": "@BranchManagementCode",
          "type": "VARCHAR(3)",
          "direction": "IN",
          "default": "NULL"
        }
      ]
    },
    {
      "id": "#BRANCH",
      "type": "temp_table",
      "source_file": "dbo.ProfitAndLossReport.sql",
      "columns": ["GBPK", "GBCode", "GBName", "GBAccGroupCode"]
    }
  ]
}
```

**Key metadata requested:**
1. **Tables/Temp Tables**: `columns` array, `schema` string
2. **Procedures**: `parameters` array with name/type/direction/default
3. **Functions**: `parameters` array + `return_type` string
4. **Views**: `columns` array, `schema` string

### Fallback Regex Extractor

The `metadata_extractor.py` module is now **fallback only**:

```python
# ONLY extract metadata if AI didn't provide it
if not node_copy.get('columns'):
    columns = extract_table_columns(sql_content, node_id)
    if columns:
        node_copy['columns'] = columns
        fallback_used += 1
```

**Role:**
- ✅ Fill gaps when AI misses metadata
- ✅ Simple patterns for common cases
- ✅ Logs when fallback is used (for monitoring)
- ❌ NOT meant to be comprehensive for all databases

### Monitoring AI Metadata Quality

The system logs when fallback is used:

```
[METADATA] Enriched 45/50 nodes with metadata from AI
[METADATA FALLBACK] Used regex extraction for 5 nodes where AI didn't provide metadata
```

This helps us:
1. **Monitor AI quality**: How often does AI miss metadata?
2. **Identify patterns**: Which object types or databases need prompt improvement?
3. **Improve prompts**: Update prompts to get better metadata from AI

## Benefits for Multi-Database Support

### SQL Server
```sql
CREATE PROCEDURE [dbo].[ProfitAndLossReport]
    @Period INT,
    @DepartmentList AS VARCHAR(8000),
    @BranchManagementCode VARCHAR(3) = NULL
AS
```
✅ AI extracts: `@Period`, `@DepartmentList`, `@BranchManagementCode` with types and defaults

### PostgreSQL
```sql
CREATE PROCEDURE analytics.generate_report(
    period_id INT,
    department_list VARCHAR(8000),
    branch_code VARCHAR(3) DEFAULT NULL
) AS
```
✅ AI extracts: `period_id`, `department_list`, `branch_code` with types and defaults

### Snowflake
```sql
CREATE PROCEDURE DB.SCHEMA.PROCESS_DATA(
    INPUT_DATE DATE,
    FILTER_TEXT VARCHAR
) RETURNS VARCHAR AS
```
✅ AI extracts: `INPUT_DATE`, `FILTER_TEXT` with types + return type

### Oracle
```sql
CREATE PROCEDURE pkg.process_orders(
    p_order_id IN NUMBER,
    p_status OUT VARCHAR2
) IS
```
✅ AI extracts: `p_order_id`, `p_status` with types and IN/OUT directions

**All handled by the same AI model with no code changes!**

## Migration Path

### For Users
No changes needed. The system works immediately with all SQL dialects.

### For Developers
1. **If AI metadata quality is low**: Improve the extraction prompt
2. **If specific patterns fail**: Add minimal fallback patterns as last resort
3. **Monitor logs**: Check `[METADATA FALLBACK]` messages to identify issues

## Future Improvements

### Option 1: Use SQL Parser Libraries
If AI metadata quality is insufficient, add SQL parsers as fallback:
- `sqlglot` - Multi-dialect SQL parser (Snowflake, BigQuery, Postgres, etc.)
- `sqlparse` - Python SQL parser
- Database-specific parsers (pg_query, etc.)

**Benefits:**
- More reliable than regex
- Still database-agnostic
- Better error handling

### Option 2: Fine-Tune AI for Metadata
Train AI models specifically on metadata extraction:
- More training data with complete metadata examples
- Higher weight on metadata extraction in loss function
- Evaluation metrics for metadata completeness

## All Source Types: Universal AI-First Approach

The same architecture applies to **ALL source types**:

### 1. SQL Sources (SQL Server, PostgreSQL, Snowflake, Oracle, MySQL, etc.)

**AI Extracts:**
```json
{
  "id": "dbo.ProfitAndLossReport",
  "type": "procedure",
  "schema": "dbo",
  "parameters": [
    {"name": "@Period", "type": "INT", "direction": "IN"},
    {"name": "@BranchCode", "type": "VARCHAR(3)", "default": "NULL"}
  ]
}
```

**Fallback:** Regex patterns (minimal) when AI misses parameters

✅ Works for: T-SQL, PL/SQL, PL/pgSQL, Snowflake SQL, any SQL dialect

---

### 2. Power BI / BI Tool Sources (.pbix, .twb, JSON exports)

**AI Extracts:**
```json
{
  "id": "Table.Sales",
  "type": "table",
  "columns": [
    {"name": "OrderID", "dataType": "int64"},
    {"name": "Amount", "dataType": "decimal"}
  ]
},
{
  "id": "Measure.TotalSales",
  "type": "measure",
  "expression": "SUM(Sales[Amount])",
  "display_name": "Total Sales",
  "format_string": "$#,##0.00"
}
```

**Fallback:** JSON parsing when AI misses columns or expressions

✅ Works for: Power BI, Tableau, Looker, Qlik, any BI tool with JSON/XML exports

---

### 3. Image Sources (Diagrams, ERDs, Screenshots)

**AI Extracts (via Vision Models):**
```json
{
  "name": "Customers",
  "type": "table",
  "schema": "dbo",
  "columns": [
    {"name": "CustomerID", "data_type": "INT", "is_primary_key": true},
    {"name": "Name", "data_type": "VARCHAR(100)", "is_nullable": false}
  ],
  "primary_keys": ["CustomerID"]
}
```

**Fallback:** None needed - vision models read what's visible

✅ Works for:
- SQL Server Management Studio diagrams
- MySQL Workbench diagrams
- PostgreSQL/pgAdmin diagrams
- Snowflake/BigQuery schema diagrams
- Power BI data model screenshots
- Tableau relationship diagrams
- Hand-drawn whiteboard diagrams
- LucidChart/draw.io exports
- Any image with visible table/column information

---

### 4. Future Source Types (No Code Changes Needed!)

**JSON/YAML Configs:**
```yaml
# dbt models, Airflow DAGs, Kubernetes configs, etc.
```
✅ AI extracts metadata naturally from any structured format

**GraphQL Schemas:**
```graphql
type User {
  id: ID!
  name: String!
  orders: [Order]
}
```
✅ AI understands GraphQL and extracts types, fields, relationships

**NoSQL Schemas:**
```javascript
// MongoDB, Cassandra, DynamoDB
```
✅ AI parses schema definitions from any NoSQL database

**API Specifications:**
```yaml
# OpenAPI/Swagger, RAML, API Blueprint
```
✅ AI extracts endpoints, parameters, response schemas

---

## Why This Works for ALL Sources

### The Universal Pattern:

```python
# 1. AI extracts with metadata (works for ANY format)
nodes = await ai_extract(source_content, model_url)
# nodes already have: columns, parameters, expressions, data_types, etc.

# 2. Fallback enrichment (minimal, only if needed)
if not node.get('columns'):
    node['columns'] = fallback_extract_columns(source_content)
    
# 3. Monitor quality
log_fallback_usage()  # Track when AI needs help
```

### Benefits Across All Source Types:

| Source Type | AI Handles | Fallback Handles | Database-Agnostic? |
|-------------|------------|------------------|-------------------|
| **SQL** | All dialects (T-SQL, PL/SQL, Snowflake, etc.) | Edge cases only | ✅ YES |
| **Power BI** | All BI tools (Power BI, Tableau, Looker) | Missing JSON fields | ✅ YES |
| **Images** | All diagram types (ERD, UML, hand-drawn) | N/A (reads what's visible) | ✅ YES |
| **Future** | Any structured format automatically | Minimal if needed | ✅ YES |

---

## Monitoring & Quality Metrics

Track metadata extraction quality across ALL source types:

```
[EXTRACTION] SQL Server stored procedure: 100% metadata from AI
[METADATA FALLBACK] Used regex for 2/50 nodes (4%)

[EXTRACTION] Power BI dataset: 98% metadata from AI  
[METADATA FALLBACK - Power BI] Used JSON parsing for 1/25 nodes (4%)

[EXTRACTION] Vision from ERD: 100% metadata from AI
[NO FALLBACK NEEDED] Vision model extracted all visible columns
```

**Quality Indicators:**
- ✅ **<5% fallback usage** = AI is working great
- ⚠️ **5-20% fallback** = Prompt might need improvement
- ❌ **>20% fallback** = Check AI model quality or prompt

---

## Adding New Source Types

### Example: Adding Tableau Support

**Option A: Use Existing AI Extraction (Recommended)**
```python
# Tableau workbook (.twb) is XML/JSON
# Use json_extractor.py - AI already understands it!
extraction_result = await extract_dependencies_json(tableau_files, model_url, api_token)
```
✅ **Zero code changes needed!** AI extracts metadata automatically.

**Option B: Custom Extractor (Only if needed)**
```python
# Create tableau_extractor.py with AI-first prompt
TABLEAU_INSTRUCTION = """Extract ALL data objects from Tableau workbook...
IMPORTANT: Include columns, data types, calculated fields, etc.
"""
```

### Example: Adding dbt Support

```python
# dbt models are SQL + YAML
# Use sql_extractor.py for SQL, json_extractor.py for YAML
# AI handles both automatically!
```
✅ **No code changes!** Reuse existing extractors.

---

## Conclusion

**The right architecture is:**
1. **AI extracts metadata** (primary mechanism) - Works for ALL sources
2. **Fallback enrichment** fills gaps (minimal) - Source-specific when needed
3. **Monitor and improve** based on logs - Continuous quality improvement

This is **scalable, maintainable, and future-proof** for:
- ✅ Any SQL dialect (SQL Server, PostgreSQL, Snowflake, Oracle, MySQL, etc.)
- ✅ Any BI tool (Power BI, Tableau, Looker, Qlik, etc.)
- ✅ Any diagram format (ERD, UML, screenshots, hand-drawn, etc.)
- ✅ Any future data source (GraphQL, NoSQL, dbt, Airflow, etc.)

**No hardcoded patterns. No maintenance burden. Universal solution.** 🚀

