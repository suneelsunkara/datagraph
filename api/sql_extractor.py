"""
SQL Dependency Extractor
Uses the same prompt format as training data to call AI models
"""

import json
import requests
from typing import Dict, List, Any
from pathlib import Path


# Exact same instruction as used in training (from 02_train_model.py)
EXTRACTION_INSTRUCTION = """Extract ALL SQL objects and their dependencies from the provided SQL code.

**Object Types to Identify:**
- Tables: Base tables with persistent data
- Views: Virtual tables based on SELECT queries
- Materialized Views: Views with physical storage and refresh schedules
- Functions: User-defined functions that return values
- Procedures: Stored procedures that perform actions
- Triggers: Automatic actions that fire on table events
- CTEs: Common Table Expressions (WITH clauses), temporary named result sets
- Foreign Keys: Constraints enforcing referential integrity
- Indexes: Index structures for performance
- Sequences: Auto-incrementing value generators
- User-Defined Types: Custom data types and ENUMs
- Temporary Tables: Session-scoped temporary storage

**Dependency Types to Detect:**
- view_dependency: View reads from table or another view (via any mechanism: direct query, subquery, etc.)
- function_dependency: Function queries table or view (via any mechanism: SELECT, cursor, subquery, etc.)
- procedure_dependency: Procedure accesses table, view, or function (via any mechanism: cursor, subquery, direct query, etc.)
- cte_dependency: CTE reads from table or view
- view_uses_cte: View defines and uses CTE
- function_uses_cte: Function defines and uses CTE
- trigger_on_table: Trigger attached to and fires on table events
- trigger_executes_function: Trigger calls function when fired
- trigger_modifies_table: Trigger modifies data in another table
- foreign_key: Table has FK referencing another table
- mview_dependency: Materialized view queries table or view
- temp_table_dependency: Procedure creates and uses temporary table
- self_reference: Table/temp table references itself (e.g., UPDATE table FROM table AS alias)
- circular_dependency: Two temp tables reference each other (bidirectional dependency)
- function_calls_function: Function calls another function
- procedure_calls_procedure: Procedure calls another procedure
- recursive_cte: CTE references itself (recursive query)
- cross_schema_dependency: Object in one schema references object in another
- cross_database_dependency: Object crosses database boundaries
- index_on_table: Index defined on table columns
- sequence_used_by_table: Table uses sequence for default values
- type_used_by_table: Table column uses custom data type

**Output Format:**
JSON object with:
1. "nodes": Array of objects with:
   - id: Fully qualified name (schema.object_name)
   - type: Object type (table, view, cte, trigger, function, procedure, etc.)
   - source_file: Which SQL file contains this object
   - confidence: Float 0.0-1.0 indicating certainty this object exists and is correctly identified
   - **IMPORTANT - Include metadata for ALL objects:**
     * columns: Array of column names for tables, views, materialized_views, temp_tables (extract from CREATE TABLE, SELECT INTO, CREATE VIEW, etc.)
     * parameters: Array of {name, type, direction, default} for functions and procedures (works for SQL Server @params, PostgreSQL, Oracle, Snowflake, any SQL dialect)
     * return_type: Return type string for functions
     * schema: Schema name if object is schema-qualified (e.g., "dbo" from dbo.TableName)
   - Optional fields:
     * parent_object: For CTEs (which view/query contains it)
     * trigger_timing: For triggers (before/after)
     * trigger_events: For triggers (insert/update/delete)
     * is_trigger_function: For trigger functions (PostgreSQL)

2. "edges": Array of dependencies with:
   - from: Source object ID (who depends)
   - to: Target object ID (what is depended on)
   - type: Dependency type (from list above)
   - confidence: Float 0.0-1.0 indicating certainty this relationship exists

3. "confidence": Overall extraction confidence as float 0.0-1.0 (NOT 0-100)

4. "metadata": Optional metadata about complexity and features

**Confidence Scoring Guidelines:**
- High confidence (0.9-1.0): Direct, explicit relationships (e.g., CREATE TABLE, explicit FK constraints)
- Medium confidence (0.7-0.9): Clear but inferred relationships (e.g., JOIN conditions, procedure calls)
- Low confidence (0.5-0.7): Ambiguous or complex relationships (e.g., dynamic SQL, complex CTEs)
- Provide overall confidence as float 0.0-1.0 based on code complexity and ambiguity

**METADATA EXTRACTION (Critical - Works for ALL SQL Dialects):**

Extract columns and parameters for every object type:

1. **Tables & Temp Tables** - Extract column names:
   - SQL Server: `CREATE TABLE #Branch (Col1 INT, Col2 VARCHAR(50))` OR `SELECT Col1, Col2 INTO #Branch FROM ...`
   - PostgreSQL: `CREATE TABLE branch (col1 INT, col2 VARCHAR(50))`
   - Snowflake: `CREATE TABLE branch (col1 NUMBER, col2 VARCHAR(50))`
   → Extract: columns: ["Col1", "Col2"] (preserve case as written)

2. **Procedures** - Extract parameters (works for ALL dialects):
   - SQL Server: `CREATE PROCEDURE proc @param1 INT, @param2 AS VARCHAR(100) = NULL AS ...`
   - PostgreSQL: `CREATE PROCEDURE proc(param1 INT, param2 VARCHAR(100) DEFAULT NULL) AS ...`
   - Snowflake: `CREATE PROCEDURE proc(param1 NUMBER, param2 VARCHAR) AS ...`
   → Extract: parameters: [{name: "@param1", type: "INT", direction: "IN", default: null}]

3. **Functions** - Extract parameters AND return type:
   - All dialects: Parse naturally, extract parameters array and return_type string

4. **Views/Materialized Views** - Extract columns from SELECT clause

**The AI model understands ALL SQL dialects. Parse syntax naturally.**

**CRITICAL - PARSE ALL TABLE REFERENCES:**

1. **ORACLE CURSOR PATTERN - LOOK INSIDE THE SELECT:**
   ```sql
   OPEN p_cursor FOR
       SELECT col1, col2 FROM TABLE_A
       JOIN TABLE_B ON ...
       WHERE col IN (SELECT ... FROM TABLE_C)
   ```
   Extract edges: procedure → TABLE_A, procedure → TABLE_B, procedure → TABLE_C

2. **ALL ACCESS MECHANISMS (look inside each for table references):**
   - Direct SELECT: `SELECT * FROM employees`
   - Subqueries: `WHERE id IN (SELECT id FROM departments)`
   - Cursors: `OPEN cur FOR SELECT * FROM orders`
   - JOINs: `FROM customers JOIN orders ON ...`
   - CTEs: `WITH temp AS (SELECT * FROM products)`
   - INSERT/UPDATE/DELETE: Also reference tables!
   - SELECT INTO: `SELECT * INTO #temp FROM source_table`

3. **TEMP TABLE PATTERNS (SQL Server/T-SQL):**
   - Creation: `CREATE TABLE #temp_name (...)` OR `SELECT * INTO #temp FROM table`
   - Self-reference: `UPDATE #PL SET ... FROM #PL PL2 WHERE ...` → Create BOTH:
     * Node: #PL (type: temp_table)
     * Edge: dbo.ProcedureName → #PL (type: temp_table_dependency)
     * Edge: #PL → #PL (type: self_reference, confidence: 0.9)
   - Circular deps: If #PL creates #PLCopy, then #PLCopy affects #PL → detect BOTH edges
   - Always track: Which procedure creates temp table (parent_object field)

4. **SELF-REFERENTIAL UPDATE/INSERT PATTERNS:**
   ```sql
   UPDATE #PL SET CurrentPeriod = Sums.Total
   FROM (SELECT SUM(Amount) Total FROM #PL PL2 WHERE ...) Sums
   WHERE #PL.AccountPK = @AccountPK
   ```
   This is #PL referencing ITSELF (aliased as PL2) → Create edge: #PL → #PL (type: self_reference)

5. **CIRCULAR TEMP TABLE DEPENDENCIES:**
   ```sql
   SELECT * INTO #ABSTotalPL FROM #PL
   DELETE FROM #PL WHERE AccountPK IN (SELECT AccountPK FROM #ABSTotalPL WHERE ...)
   ```
   Create edges: #ABSTotalPL → #PL (reads), #PL → #ABSTotalPL (circular_dependency)

6. **MUST EXTRACT BOTH:**
   - Table/view/temp table NODES (even if not explicitly created in the file)
   - Procedure/function → table/view/temp table EDGES
   - Self-reference edges (table → itself)
   - Circular dependency edges (between temp tables)

7. **Cross-file dependencies:** Tables defined in one file, used in procedures in another file

8. **Function calls:** If procedure calls a function, create procedure→function edge

9. **Trigger relationships:** trigger → table, trigger → function, trigger → modified table

10. **ALWAYS include confidence scores** for nodes, edges, and overall extraction"""


def detect_database_type(sql_content: str) -> str:
    """Detect database type from SQL syntax"""
    sql_upper = sql_content.upper()
    
    # Snowflake-specific keywords (most distinctive first)
    snowflake_indicators = [
        # Data types
        "VARIANT", "OBJECT_CONSTRUCT", "PARSE_JSON", 
        "TIMESTAMP_NTZ", "TIMESTAMP_LTZ", "TIMESTAMP_TZ",
        # Functions
        "FLATTEN", "TABLE(FLATTEN", "ARRAY_CONSTRUCT",
        # Objects
        "CREATE OR REPLACE STREAM", "CREATE OR REPLACE TASK",
        "TRANSIENT TABLE", "STREAM ON TABLE", "EXTERNAL TABLE",
        # Syntax
        "CLUSTER BY", "DATA_RETENTION_TIME", 
        "WAREHOUSE =", "AUTO_REFRESH =", "FILE_FORMAT =",
        # Procedures (Snowflake-specific)
        "RETURNS TABLE()", "EXECUTE AS OWNER", "EXECUTE AS CALLER",
        "RESULTSET DEFAULT", "LANGUAGE SQL",
        # Database/Schema comments
        "CREATE OR REPLACE DATABASE", "CREATE OR REPLACE SCHEMA"
    ]
    
    # Count matches for better accuracy
    snowflake_score = sum(1 for indicator in snowflake_indicators if indicator in sql_upper)
    
    if snowflake_score >= 2:  # At least 2 Snowflake indicators
        return "SNOWFLAKE"
    elif any(indicator in sql_upper for indicator in snowflake_indicators):
        return "SNOWFLAKE"
    elif "SYSDATE" in sql_upper or "NUMBER" in sql_upper or "VARCHAR2" in sql_upper:
        return "ORACLE"
    elif "SERIAL" in sql_upper or "PLPGSQL" in sql_upper or "LATERAL" in sql_upper:
        return "POSTGRESQL"
    elif "AUTO_INCREMENT" in sql_upper or ("LIMIT" in sql_upper and "OFFSET" in sql_upper):
        return "MYSQL"
    elif "IDENTITY" in sql_upper or "TOP" in sql_upper or "CROSS APPLY" in sql_upper:
        return "SQLSERVER"
    else:
        return "POSTGRESQL"  # Default


def extract_expected_objects(sql_files: Dict[str, str]) -> Dict[str, list]:
    """
    Extract all CREATE statements from SQL to validate model completeness.
    Returns dict with expected procedures, functions, tables, views.
    """
    import re
    
    expected = {
        "procedures": [],
        "functions": [],
        "tables": [],
        "views": [],
        "total": 0
    }
    
    for filename, content in sql_files.items():
        # Match CREATE OR REPLACE PROCEDURE/FUNCTION
        proc_pattern = r'CREATE\s+(?:OR\s+REPLACE\s+)?PROCEDURE\s+([A-Za-z0-9_\.]+)'
        func_pattern = r'CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+([A-Za-z0-9_\.]+)'
        table_pattern = r'CREATE\s+TABLE\s+([A-Za-z0-9_\.]+)'
        view_pattern = r'CREATE\s+(?:OR\s+REPLACE\s+)?VIEW\s+([A-Za-z0-9_\.]+)'
        
        procs = re.findall(proc_pattern, content, re.IGNORECASE)
        funcs = re.findall(func_pattern, content, re.IGNORECASE)
        tables = re.findall(table_pattern, content, re.IGNORECASE)
        views = re.findall(view_pattern, content, re.IGNORECASE)
        
        expected["procedures"].extend([{"name": p.upper(), "file": filename} for p in procs])
        expected["functions"].extend([{"name": f.upper(), "file": filename} for f in funcs])
        expected["tables"].extend([{"name": t.upper(), "file": filename} for t in tables])
        expected["views"].extend([{"name": v.upper(), "file": filename} for v in views])
    
    expected["total"] = sum([len(expected[k]) for k in ["procedures", "functions", "tables", "views"]])
    
    return expected


def format_sql_for_model(sql_files: Dict[str, str]) -> str:
    """
    Format SQL files exactly as in training data
    
    Format: [DATABASE]
    -- File: filename.sql
    {content}
    
    -- File: filename2.sql
    {content2}
    """
    if not sql_files:
        return ""
    
    # Detect database from first file
    first_content = list(sql_files.values())[0]
    database = detect_database_type(first_content)
    
    # Format with file markers (same as training)
    formatted_sql = f"[{database}]\n"
    
    for filename, content in sql_files.items():
        formatted_sql += f"-- File: {filename}\n{content}\n\n"
    
    return formatted_sql.strip()


def create_model_prompt(sql_files: Dict[str, str]) -> str:
    """
    Create prompt for foundation models (no special formatting needed)
    
    Foundation models (Llama 3.x, Claude, etc.) don't need the <s>[INST] wrapper.
    Just provide the instruction and SQL directly.
    """
    input_sql = format_sql_for_model(sql_files)
    
    # Add example output to show model exactly what we want
    example_output = """{
  "nodes": [
    {"id": "hr.employees", "type": "table", "source_file": "tables.sql", "confidence": 0.98},
    {"id": "hr.departments", "type": "table", "source_file": "tables.sql", "confidence": 0.97},
    {"id": "hr.employee_view", "type": "view", "source_file": "views.sql", "confidence": 0.92},
    {"id": "hr.get_employee_data", "type": "procedure", "source_file": "procedures.sql", "confidence": 0.94}
  ],
  "edges": [
    {"from": "hr.employee_view", "to": "hr.employees", "type": "view_dependency", "confidence": 0.95},
    {"from": "hr.employee_view", "to": "hr.departments", "type": "view_dependency", "confidence": 0.88},
    {"from": "hr.get_employee_data", "to": "hr.employees", "type": "procedure_dependency", "confidence": 0.92},
    {"from": "hr.get_employee_data", "to": "hr.departments", "type": "procedure_dependency", "confidence": 0.89}
  ],
  "confidence": 0.93,
  "metadata": {"complexity": "medium", "mechanisms_used": ["cursor", "subquery", "direct_select"]}
}"""
    
    # Oracle cursor example to show model exactly how to parse cursors
    oracle_cursor_example = """
**EXAMPLE: Oracle Procedure with Cursor**

```sql
CREATE OR REPLACE PROCEDURE get_billing_summary(p_cursor OUT SYS_REFCURSOR) IS
BEGIN
    OPEN p_cursor FOR
        SELECT ba.status_code, sl.status_name, COUNT(*) 
        FROM BILLING_ACCOUNT ba
        LEFT JOIN STATUS_LOOKUP sl ON ba.status_code = sl.status_code
        GROUP BY ba.status_code, sl.status_name;
END;
```

**Must extract:**
- Node: {"id": "get_billing_summary", "type": "procedure", ...}
- Node: {"id": "BILLING_ACCOUNT", "type": "table", ...}  (even if CREATE TABLE is in another file!)
- Node: {"id": "STATUS_LOOKUP", "type": "table", ...}
- Edge: {"from": "get_billing_summary", "to": "BILLING_ACCOUNT", "type": "procedure_dependency"}
- Edge: {"from": "get_billing_summary", "to": "STATUS_LOOKUP", "type": "procedure_dependency"}
"""
    
    # Count how many CREATE statements to expect
    import re
    proc_count = len(re.findall(r'CREATE\s+(?:OR\s+REPLACE\s+)?PROCEDURE', input_sql, re.IGNORECASE))
    func_count = len(re.findall(r'CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION', input_sql, re.IGNORECASE))
    
    # Simple format for foundation models with example
    prompt = f"""{EXTRACTION_INSTRUCTION}

{oracle_cursor_example}

**Standard Output Format (IMPORTANT - Include confidence for EVERY item):**
{example_output}

**Now analyze this SQL code:**

{input_sql}

**IMPORTANT INSTRUCTIONS:**
- The SQL above contains {proc_count} procedures and {func_count} functions
- You MUST extract ALL of them, from the beginning to the END of the file
- Pay special attention to procedures/functions in the SECOND HALF of the file
- For each procedure, look inside for table references in: FROM, JOIN, subqueries, cursors
- Create nodes for ALL tables referenced, even if CREATE TABLE is not in these files

**Your JSON Output (must include ALL {proc_count + func_count} procedures/functions and confidence for ALL nodes and edges):**
"""
    return prompt


async def call_model_endpoint(
    endpoint_url: str,
    sql_files: Dict[str, str],
    api_token: str,
    max_tokens: int = 4000,
    temperature: float = 0.1,
    model_name: str = "Unknown Model"
) -> Dict[str, Any]:
    """
    Call foundation model endpoint with automatic adapter for different providers
    
    Supports multiple model providers:
    - OpenAI (GPT models)
    - Anthropic (Claude models)
    - Meta (Llama models)
    - Google (Gemini models)
    - Databricks Foundation Model APIs (unified interface)
    
    Args:
        endpoint_url: Model serving endpoint URL
        sql_files: Dict of {filename: content}
        api_token: API token
        max_tokens: Max tokens to generate
        temperature: Temperature (lower = more deterministic)
        model_name: Name of the model (for provider detection)
    
    Returns:
        Parsed JSON response with nodes and edges
    """
    from .model_adapter import detect_provider, format_request, get_headers, parse_response
    
    # Create prompt for foundation models
    prompt = create_model_prompt(sql_files)
    
    # Detect provider and format request automatically
    provider = detect_provider(model_name, endpoint_url)
    print(f"[MODEL] Detected provider: {provider.value} for endpoint: {endpoint_url[:60]}...")
    
    # Format request based on provider and model-specific constraints
    payload = format_request(provider, prompt, max_tokens, temperature, model_name=model_name)
    print(f"[MODEL] Request format: {provider.value}, prompt length: {len(prompt)} chars")
    
    # Get provider-specific headers
    headers = get_headers(provider, api_token)
    
    # Call endpoint
    response = requests.post(
        endpoint_url,
        headers=headers,
        json=payload,
        timeout=600  # 10 minutes for long AI model responses
    )
    
    print(f"[MODEL] Response status: {response.status_code}")
    
    if response.status_code != 200:
        error_text = response.text[:500]  # Limit error text
        raise Exception(f"Model API call failed: {response.status_code} - {error_text}")
    
    # Parse response
    result = response.json()
    print(f"[MODEL] Response keys: {list(result.keys())}")
    
    # DEBUG: Log the actual response structure
    finish_reason = None
    if "choices" in result and len(result["choices"]) > 0:
        choice = result["choices"][0]
        print(f"[MODEL_DEBUG] Choice keys: {list(choice.keys())}")
        finish_reason = choice.get("finish_reason")
        if "message" in choice:
            print(f"[MODEL_DEBUG] Message keys: {list(choice['message'].keys())}")
            print(f"[MODEL_DEBUG] Message content: {choice['message'].get('content', 'NO CONTENT')[:200]}")
        if finish_reason:
            print(f"[MODEL_DEBUG] Finish reason: {finish_reason}")
    
    # Check for token limit issues
    if finish_reason == "length":
        raise Exception(
            f"⚠️ Token Limit Exceeded: Model '{model_name}' hit max_tokens limit before completing the response. "
            f"This model may not have enough capacity for your input size. "
            f"Please choose a model with a larger context window (e.g., Claude, GPT-4, or Llama 70B)."
        )
    
    # Parse response based on provider format
    generated_text = parse_response(provider, result)
    print(f"[MODEL_DEBUG] parse_response returned: {type(generated_text)}, length: {len(generated_text) if generated_text else 0}")
    
    if generated_text is None or generated_text == "":
        # Fallback to manual parsing for backward compatibility
        print(f"[MODEL] WARNING: Adapter couldn't parse response, trying fallback parsing")
        if "choices" in result and len(result["choices"]) > 0:
            choice = result["choices"][0]
            if "message" in choice:
                generated_text = choice["message"].get("content", "")
            elif "text" in choice:
                generated_text = choice["text"]
        elif "predictions" in result and len(result["predictions"]) > 0:
            generated_text = result["predictions"][0]
        elif "generated_text" in result:
            generated_text = result["generated_text"]
        elif "text" in result:
            generated_text = result["text"]
        else:
            raise Exception(f"Unknown response format. Provider: {provider.value}, Keys: {list(result.keys())}")
    
    print(f"[MODEL] Generated text length: {len(generated_text)} chars")
    print(f"[MODEL] Generated text preview: {generated_text[:200]}...")
    
    # Parse JSON from generated text
    return parse_model_output(generated_text)


def parse_model_output(generated_text: str) -> Dict[str, Any]:
    """Parse JSON output from model"""
    try:
        # Find JSON block in output
        # Model might output: ```json\n{...}\n``` or just {...}
        generated_text = generated_text.strip()
        
        # Remove markdown code blocks if present
        if generated_text.startswith("```"):
            lines = generated_text.split("\n")
            generated_text = "\n".join(lines[1:-1])  # Remove first and last line
        
        # Find start and end of JSON
        start_idx = generated_text.find("{")
        end_idx = generated_text.rfind("}") + 1
        
        if start_idx == -1 or end_idx == 0:
            raise ValueError("No JSON found in output")
        
        json_text = generated_text[start_idx:end_idx]
        result = json.loads(json_text)
        
        # Validate structure
        if "nodes" not in result or "edges" not in result:
            raise ValueError("Invalid JSON structure: missing nodes or edges")
        
        return result
    
    except Exception as e:
        print(f"Error parsing model output: {e}")
        print(f"Generated text: {generated_text[:500]}")
        return {"nodes": [], "edges": [], "error": str(e)}


async def ensemble_extraction(
    endpoint_urls: Dict[str, str],
    sql_files: Dict[str, str],
    api_token: str,
    strategy: str = "ensemble"
) -> Dict[str, Any]:
    """
    Run extraction with multiple models and aggregate results
    
    Args:
        endpoint_urls: Dict of {model_name: url}
        sql_files: Dict of {filename: content}
        api_token: API token
        strategy: "single" or "ensemble"
    
    Returns:
        Aggregated results with confidence scores
    """
    # Validate expected objects from SQL
    expected = extract_expected_objects(sql_files)
    print(f"[VALIDATION] Expected objects from SQL: {expected['total']} total")
    print(f"  - Procedures: {len(expected['procedures'])}")
    print(f"  - Functions: {len(expected['functions'])}")
    print(f"  - Tables: {len(expected['tables'])}")
    print(f"  - Views: {len(expected['views'])}")
    
    if strategy == "single" or len(endpoint_urls) == 1:
        # Use first model only
        model_name = list(endpoint_urls.keys())[0]
        url = endpoint_urls[model_name]
        result = await call_model_endpoint(url, sql_files, api_token, model_name=model_name)
        
        # Validate extraction completeness
        extracted_nodes = result.get("nodes", [])
        extracted_node_ids = {n.get("id", "").upper() for n in extracted_nodes}
        
        # Check for missing procedures
        missing_procs = [p for p in expected["procedures"] if p["name"] not in extracted_node_ids]
        if missing_procs:
            print(f"[VALIDATION] ⚠️  MISSING {len(missing_procs)} PROCEDURES:")
            for proc in missing_procs:
                print(f"  - {proc['name']} (from {proc['file']})")
        
        # Check for missing functions
        missing_funcs = [f for f in expected["functions"] if f["name"] not in extracted_node_ids]
        if missing_funcs:
            print(f"[VALIDATION] ⚠️  MISSING {len(missing_funcs)} FUNCTIONS:")
            for func in missing_funcs:
                print(f"  - {func['name']} (from {func['file']})")
        
        print(f"[VALIDATION] Extracted {len(extracted_nodes)} nodes (expected ~{expected['total']})")
        
        # Check what model returned
        overall_confidence = result.get("confidence")
        print(f"[CONFIDENCE] Model returned overall confidence: {overall_confidence}")
        
        # Check individual item confidence
        nodes_with_conf = [n for n in result.get("nodes", []) if "confidence" in n]
        nodes_without_conf = len(result.get("nodes", [])) - len(nodes_with_conf)
        
        edges_with_conf = [e for e in result.get("edges", []) if "confidence" in e]
        edges_without_conf = len(result.get("edges", [])) - len(edges_with_conf)
        
        if nodes_without_conf > 0:
            print(f"[CONFIDENCE] {nodes_without_conf}/{len(result.get('nodes', []))} nodes missing confidence - model not following instructions")
        else:
            sample_confidences = [n.get("confidence") for n in result.get("nodes", [])[:3]]
            print(f"[CONFIDENCE] Sample node confidences: {sample_confidences}")
        
        if edges_without_conf > 0:
            print(f"[CONFIDENCE] {edges_without_conf}/{len(result.get('edges', []))} edges missing confidence - model not following instructions")
        else:
            sample_confidences = [e.get("confidence") for e in result.get("edges", [])[:3]]
            print(f"[CONFIDENCE] Sample edge confidences: {sample_confidences}")
        
        # If model didn't provide confidence, calculate from items or use reasonable default
        if overall_confidence is None or overall_confidence == 0:
            print(f"[CONFIDENCE] Model did not provide overall confidence, calculating from items...")
            all_items = result.get("nodes", []) + result.get("edges", [])
            items_with_conf = [item.get("confidence", 0) for item in all_items if "confidence" in item]
            
            if items_with_conf:
                # Calculate average of item confidences
                avg_confidence = sum(items_with_conf) / len(items_with_conf)
                result["confidence"] = avg_confidence
                print(f"[CONFIDENCE] Calculated overall confidence from {len(items_with_conf)} items: {avg_confidence:.2f}")
            else:
                # No confidence scores at all - model didn't follow instructions
                print(f"[CONFIDENCE] ERROR: Model provided no confidence scores!")
                print(f"[CONFIDENCE] This indicates the model ignored instructions. Setting low confidence.")
                result["confidence"] = 0.50  # Low score to flag that model didn't follow instructions
        
        return result
    
    # Ensemble: Call all models
    results = []
    for model_name, url in endpoint_urls.items():
        try:
            result = await call_model_endpoint(url, sql_files, api_token, model_name=model_name)
            results.append(result)
        except Exception as e:
            print(f"Error calling {model_name}: {e}")
            continue
    
    if not results:
        return {"nodes": [], "edges": [], "error": "All model calls failed"}
    
    # Aggregate results with voting
    return aggregate_ensemble_results(results)


def aggregate_ensemble_results(results: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Aggregate results from multiple models using voting
    
    Items detected by >50% of models are included
    Confidence = (votes / total_models) * 100
    """
    if not results:
        return {"nodes": [], "edges": []}
    
    if len(results) == 1:
        results[0]["confidence"] = 100
        return results[0]
    
    # Count node occurrences
    node_votes: Dict[tuple, List[Dict]] = {}
    for result in results:
        for node in result.get("nodes", []):
            key = (node["id"], node["type"])
            if key not in node_votes:
                node_votes[key] = []
            node_votes[key].append(node)
    
    # Count edge occurrences
    edge_votes: Dict[tuple, List[Dict]] = {}
    for result in results:
        for edge in result.get("edges", []):
            key = (edge["from"], edge["to"], edge["type"])
            if key not in edge_votes:
                edge_votes[key] = []
            edge_votes[key].append(edge)
    
    # Include items with >50% votes
    threshold = len(results) / 2
    
    final_nodes = []
    for (id, type_), votes in node_votes.items():
        if len(votes) > threshold:
            # Use most common version of node
            node = votes[0].copy()
            # Confidence as 0.0-1.0 (consistent with model output)
            node["confidence"] = len(votes) / len(results)
            final_nodes.append(node)
    
    final_edges = []
    for (from_, to_, type_), votes in edge_votes.items():
        if len(votes) > threshold:
            edge = votes[0].copy()
            # Confidence as 0.0-1.0 (consistent with model output)
            edge["confidence"] = len(votes) / len(results)
            final_edges.append(edge)
    
    # Calculate overall confidence as 0-100 integer
    total_items = len(final_nodes) + len(final_edges)
    if total_items == 0:
        overall_confidence = 0
    else:
        # Calculate average confidence (keep as 0.0-1.0 decimal for consistency)
        confidence_sum = sum(n.get("confidence", 0) for n in final_nodes) + \
                        sum(e.get("confidence", 0) for e in final_edges)
        overall_confidence = confidence_sum / total_items  # Keep as 0.0-1.0
    
    return {
        "nodes": final_nodes,
        "edges": final_edges,
        "confidence": overall_confidence,  # Return decimal 0.0-1.0 (main.py will convert to 0-100)
        "models_used": len(results),
        "ensemble_strategy": "majority_voting"
    }

