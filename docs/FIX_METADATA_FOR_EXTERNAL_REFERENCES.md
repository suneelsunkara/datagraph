# Fix: Missing Metadata for External References

## Problem

After fixing the missing referenced tables issue, objects ARE loading but **WITHOUT metadata**:
- ✅ Objects appear in graph (dbo.AccGLBudget, dbo.GlbBranch, etc.)
- ❌ **No columns** for external tables
- ❌ **No parameters** for external functions
- ✅ Schemas ARE extracted (the screenshot shows "dbo" correctly)

## Root Cause

The **Pass 1 prompt** in hierarchical extraction was asking the AI to extract:
- ✅ Object ID
- ✅ Object type
- ✅ is_external flag

But **NOT asking for**:
- ❌ Columns (for tables/views)
- ❌ Parameters (for functions/procedures)
- ❌ Return types (for functions)

## Why This Matters for External References

**External references** don't have CREATE statements in the file, so:
- **No CREATE TABLE** → Can't use regex to parse column definitions
- **No CREATE FUNCTION** → Can't use regex to parse parameters
- **Must infer from usage** → AI must extract columns/parameters from how they're used

**Example:**
```sql
-- This file references dbo.GlbBranch but doesn't define it
SELECT GB_PK, GB_Code, GB_BranchName INTO #BRANCH FROM dbo.GlbBranch

-- The AI must infer that dbo.GlbBranch has columns:
-- ["GB_PK", "GB_Code", "GB_BranchName"]
```

## The Fix

Updated **Pass 1 prompt** to explicitly request metadata extraction with examples:

### 1. Tables & Temp Tables - Extract Columns

```
- For CREATED tables (CREATE TABLE): Extract ALL columns from definition
- For CREATED temp tables (SELECT INTO): Extract columns from SELECT list
- For REFERENCED tables: Extract columns visible in queries that use them

Examples:
- `SELECT GB_PK, GB_Code INTO #BRANCH FROM dbo.GlbBranch`
  → #BRANCH columns: ["GB_PK", "GB_Code"]
  → dbo.GlbBranch columns: ["GB_PK", "GB_Code"] (inferred from usage)

- `SELECT AG_AccountNum FROM dbo.AccGLHeader WHERE AG_PK = @id`
  → dbo.AccGLHeader columns: ["AG_AccountNum", "AG_PK"] (inferred)
```

### 2. Procedures - Extract Parameters

```
- SQL Server: CREATE PROCEDURE proc @param1 INT, @param2 VARCHAR(100) = NULL AS
  → parameters: [
      {"name": "@param1", "type": "INT", "direction": "IN"},
      {"name": "@param2", "type": "VARCHAR(100)", "direction": "IN", "default": "NULL"}
    ]
```

### 3. Functions - Extract Parameters & Return Type

```
For CREATED functions: Extract ALL parameters and return type
For REFERENCED functions: Infer parameters from how they're called

Examples:
- `CREATE FUNCTION dbo.GetTotal(@Amount DECIMAL, @Rate DECIMAL) RETURNS DECIMAL`
  → parameters: [{"name": "@Amount", "type": "DECIMAL"}, ...]
  → return_type: "DECIMAL"

- `FROM dbo.SplitStringToTable(@CategoryList, ',')`
  → parameters: [{"name": "@param1", "type": "VARCHAR"}, {"name": "@param2", "type": "VARCHAR"}]
  → (inferred - 2 string parameters)
```

### 4. Schema - ALWAYS Extract

```
- "dbo.TableName" → schema: "dbo"
- "database.schema.object" → schema: "schema"

CRITICAL: Every object with a dot has a schema!
```

## Expected JSON Output

**Before Fix:**
```json
{
  "objects": [
    {
      "id": "dbo.AccGLBudget",
      "type": "table",
      "is_external": true
    }
  ]
}
```
❌ No columns, no schema

**After Fix:**
```json
{
  "objects": [
    {
      "id": "dbo.AccGLBudget",
      "type": "table",
      "schema": "dbo",
      "is_external": true,
      "columns": ["AU_PK", "AU_AG", "AU_GB", "AU_GE", "AU_Opening"]
    }
  ]
}
```
✅ Has columns and schema!

## Testing Recommendations

### Test Case 1: External Table with Columns
```sql
SELECT AA_AG, AA_Period, AA_Amount 
FROM dbo.AccGLAggregate
WHERE AA_GC = @CompanyPK
```

**Expected:**
```json
{
  "id": "dbo.AccGLAggregate",
  "type": "table",
  "schema": "dbo",
  "is_external": true,
  "columns": ["AA_AG", "AA_Period", "AA_Amount", "AA_GC"]
}
```

### Test Case 2: External Function with Parameters
```sql
SELECT * FROM dbo.SplitStringToTable(@TransactionCategoryForQuery, DEFAULT)
```

**Expected:**
```json
{
  "id": "dbo.SplitStringToTable",
  "type": "function",
  "schema": "dbo",
  "is_external": true,
  "parameters": [
    {"name": "@param1", "type": "VARCHAR"},
    {"name": "@param2", "type": "VARCHAR"}
  ]
}
```

### Test Case 3: Temp Table with Full Columns
```sql
CREATE TABLE #PL (
  AccountPK UNIQUEIDENTIFIER,
  AccountNumber NVARCHAR(40),
  AccountName NVARCHAR(160),
  AccountType CHAR(3)
)
```

**Expected:**
```json
{
  "id": "#PL",
  "type": "temp_table",
  "columns": ["AccountPK", "AccountNumber", "AccountName", "AccountType"]
}
```

## Fallback Mechanism

If the AI misses metadata, the **fallback enrichment** in `api/metadata_extractor.py` will:
- ✅ Work for CREATED objects (has CREATE statements to parse)
- ❌ **NOT work for external references** (no CREATE statements in file)

This is why **AI extraction is critical** for external references!

## Performance Impact

- **No performance impact** - Same number of API calls
- **Better results** - More complete metadata in one pass
- **Less fallback needed** - AI extracts metadata directly

## Rollback Plan

If this causes issues, revert to simpler prompt:

```python
For each object, identify:
- id: Fully qualified name
- type: Object type
- source_file: Which file it's from
- is_external: true if referenced
```

But this will result in incomplete metadata for external references.

## Related Documentation

- `docs/FIX_MISSING_REFERENCED_TABLES.md` - Previous fix for missing objects
- `docs/METADATA_EXTRACTION_ARCHITECTURE.md` - AI-first metadata extraction
- `docs/UNIVERSAL_METADATA_EXTRACTION.md` - Universal extraction across sources

---

## Summary

This fix ensures that **external references have complete metadata** by:
1. ✅ Explicitly asking AI to extract columns from query context
2. ✅ Asking AI to infer function parameters from usage
3. ✅ Emphasizing schema extraction from qualified names
4. ✅ Providing clear examples of what to extract and how

**Result:** Complete metadata for ALL objects, whether created or referenced! 🎉

