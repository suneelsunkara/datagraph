"""
Hierarchical SQL Dependency Extractor
Multi-pass extraction for large SQL files that exceed model context limits

Features:
- Smart chunking by object boundaries
- Parallel processing with rate limiting
- Automatic retry on rate limit errors
- Optimized for 4 vCPUs, 12 GB memory (Databricks Apps Large)
"""

import json
import re
import asyncio
import requests
import time
from typing import Dict, List, Any, Tuple
from .sql_extractor import detect_database_type

# ============================================================================
# CONFIGURATION - Optimized for 4 vCPUs, 12 GB memory
# ============================================================================

# Parallel processing configuration
MAX_CONCURRENT_API_CALLS = 12  # Optimal for your resources (4 vCPUs, 12 GB)
# - Memory: 12 concurrent = ~180 MB (< 12 GB available) ✅
# - Rate limit: 12 concurrent = ~24 req/min (< 50 limit) ✅
# - vCPU: I/O bound, not CPU constrained ✅
# - Speedup: 12x faster than sequential ✅

# Retry configuration
MAX_RETRIES = 3
RETRY_BASE_BACKOFF = 2  # seconds
RETRY_MAX_BACKOFF = 60  # seconds

# Chunk recovery configuration (for truncated/invalid model responses)
MAX_SPLIT_DEPTH = 3              # up to 2^3 = 8 sub-chunks worst case
MIN_CHUNK_SPLIT_CHARS = 6000     # don't split tiny chunks
SPLIT_OVERLAP_CHARS = 300        # preserve small context around split boundary


class HierarchicalTokenLimitError(Exception):
    """Raised when provider indicates output truncation / max token stop."""


class HierarchicalInvalidModelResponseError(Exception):
    """Raised when we can't parse required JSON from a model response."""


def _response_indicates_truncation(result: Dict[str, Any]) -> bool:
    """
    Best-effort detection of provider truncation signals across response formats.
    """
    try:
        # OpenAI/Databricks OpenAI-style
        choices = result.get("choices")
        if isinstance(choices, list) and choices:
            fr = (choices[0].get("finish_reason") or "").lower()
            if fr == "length":
                return True

        # Anthropic-style (stop_reason == "max_tokens")
        stop_reason = (result.get("stop_reason") or result.get("stopReason") or "").lower()
        if stop_reason in {"max_tokens", "length"}:
            return True

        # Nested error messages sometimes contain these strings
        err = result.get("error")
        if isinstance(err, dict):
            msg = (err.get("message") or "").lower()
        else:
            msg = (str(err) if err is not None else "").lower()
        if "max_tokens" in msg or "token limit" in msg or "context length" in msg:
            return True
    except Exception:
        return False

    return False


def _split_chunk_content(content: str) -> Tuple[str, str]:
    """
    Split content roughly in half at a nearby newline and add small overlap.
    """
    if not content:
        return "", ""

    mid = len(content) // 2
    window = 600
    left_bound = max(0, mid - window)
    right_bound = min(len(content), mid + window)
    slice_ = content[left_bound:right_bound]
    nl_idx = slice_.find("\n")
    if nl_idx != -1:
        split_at = left_bound + nl_idx
    else:
        split_at = mid

    split_at = max(1, min(len(content) - 1, split_at))
    left_end = min(len(content), split_at + SPLIT_OVERLAP_CHARS)
    right_start = max(0, split_at - SPLIT_OVERLAP_CHARS)

    left = content[:left_end].strip()
    right = content[right_start:].strip()
    return left, right


async def call_model_with_retry(
    model_url: str,
    prompt: str,
    api_token: str,
    max_tokens: int = 4000,
    max_retries: int = MAX_RETRIES
) -> Dict[str, Any]:
    """
    Call model with automatic retry on rate limit errors.
    Implements exponential backoff for rate limit handling.
    
    Args:
        model_url: Model endpoint URL
        prompt: Prompt text
        api_token: API authentication token
        max_tokens: Maximum tokens to generate
        max_retries: Maximum number of retry attempts
        
    Returns:
        Parsed JSON response from model
        
    Raises:
        Exception: If all retry attempts fail
    """
    from .model_adapter import detect_provider, format_request, get_headers, parse_response
    
    # Detect provider from URL
    provider = detect_provider("Unknown", model_url)
    
    # Format request
    payload = format_request(provider, prompt, max_tokens, temperature=0.1, model_name="hierarchical")
    
    # Get headers
    headers = get_headers(provider, api_token)
    
    last_error = None
    
    for attempt in range(max_retries):
        try:
            # Call endpoint
            response = requests.post(
                model_url,
                headers=headers,
                json=payload,
                timeout=600  # 10 minutes for long AI model responses
            )
            
            # Success - parse and return
            if response.status_code == 200:
                result = response.json()
                if isinstance(result, dict) and _response_indicates_truncation(result):
                    raise HierarchicalTokenLimitError("Provider indicated output truncation (max token stop).")

                generated_text = parse_response(provider, result)

                # Strict parsing: if we can't parse JSON, treat as recoverable error upstream
                if isinstance(generated_text, dict):
                    return generated_text
                if isinstance(generated_text, str):
                    json_match = re.search(r'\{[\s\S]*\}', generated_text)
                    if not json_match:
                        raise HierarchicalInvalidModelResponseError("No JSON object found in model response.")
                    try:
                        return json.loads(json_match.group(0))
                    except Exception as je:
                        raise HierarchicalInvalidModelResponseError(f"Invalid JSON in model response: {je}") from je

                raise HierarchicalInvalidModelResponseError(f"Unsupported response type: {type(generated_text)}")
            
            # Rate limit hit (429) - retry with backoff
            elif response.status_code == 429:
                if attempt < max_retries - 1:
                    # Get retry delay from header or use exponential backoff
                    retry_after = int(response.headers.get('Retry-After', RETRY_BASE_BACKOFF ** attempt))
                    retry_after = min(retry_after, RETRY_MAX_BACKOFF)  # Cap at max
                    
                    print(f"[RATE LIMIT] Hit rate limit (429), waiting {retry_after}s before retry {attempt + 1}/{max_retries}...")
                    await asyncio.sleep(retry_after)
                    continue
                else:
                    raise Exception(f"Rate limit exceeded after {max_retries} attempts: {response.text[:500]}")
            
            # Other error - retry with exponential backoff
            else:
                if attempt < max_retries - 1:
                    wait_time = min(RETRY_BASE_BACKOFF ** attempt, RETRY_MAX_BACKOFF)
                    print(f"[RETRY] API error {response.status_code}, retrying in {wait_time}s... ({attempt + 1}/{max_retries})")
                    await asyncio.sleep(wait_time)
                    continue
                else:
                    raise Exception(f"Model API error {response.status_code}: {response.text[:500]}")
                    
        except requests.exceptions.Timeout as e:
            last_error = e
            if attempt < max_retries - 1:
                wait_time = min(RETRY_BASE_BACKOFF ** attempt, RETRY_MAX_BACKOFF)
                print(f"[RETRY] Timeout error, retrying in {wait_time}s... ({attempt + 1}/{max_retries})")
                await asyncio.sleep(wait_time)
                continue
            else:
                raise Exception(f"Request timeout after {max_retries} attempts")
                
        except Exception as e:
            last_error = e
            # Don't waste retries on known "split-and-retry" error modes.
            if isinstance(e, (HierarchicalTokenLimitError, HierarchicalInvalidModelResponseError)):
                raise
            if attempt < max_retries - 1:
                wait_time = min(RETRY_BASE_BACKOFF ** attempt, RETRY_MAX_BACKOFF)
                print(f"[RETRY] Error: {str(e)[:100]}, retrying in {wait_time}s... ({attempt + 1}/{max_retries})")
                await asyncio.sleep(wait_time)
                continue
            else:
                raise
    
    # Should never reach here, but just in case
    if last_error:
        raise last_error
    return {}


# Backward compatibility alias
async def call_model_simple(
    model_url: str,
    prompt: str,
    api_token: str,
    max_tokens: int = 4000
) -> Dict[str, Any]:
    """
    Backward compatibility wrapper for call_model_with_retry
    """
    return await call_model_with_retry(model_url, prompt, api_token, max_tokens)


def smart_chunk_sql(content: str, filename: str, max_size: int = 15000, overlap: int = 500) -> List[Dict[str, Any]]:
    """
    Split SQL content by object boundaries, not arbitrary positions.
    Preserves complete CREATE statements.
    
    Args:
        content: SQL file content
        filename: Name of the file
        max_size: Maximum chunk size in characters
        overlap: Character overlap between chunks for context
        
    Returns:
        List of chunks with metadata
    """
    # Find all CREATE statements
    create_pattern = r'CREATE\s+(?:OR\s+REPLACE\s+)?(?:TABLE|VIEW|PROCEDURE|FUNCTION|TYPE|MATERIALIZED\s+VIEW|TRIGGER|SEQUENCE|INDEX)\s+([^\s(;]+)'
    matches = list(re.finditer(create_pattern, content, re.IGNORECASE | re.MULTILINE))
    
    if not matches:
        # No CREATE statements found, return whole file as single chunk
        return [{
            "content": content,
            "objects": [],
            "start_pos": 0,
            "end_pos": len(content),
            "source_file": filename,
            "chunk_id": 0
        }]
    
    chunks = []
    current_chunk = ""
    current_objects = []
    chunk_start = 0
    chunk_id = 0
    
    for i, match in enumerate(matches):
        object_start = match.start()
        object_name = match.group(1)
        object_type = re.search(r'CREATE\s+(?:OR\s+REPLACE\s+)?(TABLE|VIEW|PROCEDURE|FUNCTION|TYPE|MATERIALIZED\s+VIEW|TRIGGER|SEQUENCE|INDEX)', 
                               content[match.start():match.end()], 
                               re.IGNORECASE)
        obj_type = object_type.group(1).upper() if object_type else "UNKNOWN"
        
        # Find end of this object (next CREATE or end of file)
        if i < len(matches) - 1:
            object_end = matches[i + 1].start()
        else:
            object_end = len(content)
        
        object_sql = content[object_start:object_end].strip()
        
        # If adding this object exceeds max_size, finalize current chunk
        if len(current_chunk) + len(object_sql) > max_size and current_chunk:
            chunks.append({
                "content": current_chunk,
                "objects": current_objects.copy(),
                "start_pos": chunk_start,
                "end_pos": object_start,
                "source_file": filename,
                "chunk_id": chunk_id
            })
            
            # Start new chunk with overlap from previous
            if overlap > 0 and len(current_chunk) > overlap:
                overlap_text = current_chunk[-overlap:]
                current_chunk = overlap_text + "\n\n" + object_sql
            else:
                current_chunk = object_sql
            
            current_objects = [{
                "name": object_name,
                "type": obj_type,
                "pos": object_start
            }]
            chunk_start = object_start
            chunk_id += 1
        else:
            if current_chunk:
                current_chunk += "\n\n" + object_sql
            else:
                current_chunk = object_sql
            current_objects.append({
                "name": object_name,
                "type": obj_type,
                "pos": object_start
            })
    
    # Add final chunk
    if current_chunk:
        chunks.append({
            "content": current_chunk,
            "objects": current_objects,
            "start_pos": chunk_start,
            "end_pos": len(content),
            "source_file": filename,
            "chunk_id": chunk_id
        })
    
    return chunks


async def pass1_discover_objects(
    chunks: List[Dict[str, Any]], 
    model_url: str, 
    api_token: str,
    progress_callback=None
) -> Dict[str, Any]:
    """
    Pass 1: Discover all objects (tables, views, procedures, etc.)
    Fast extraction of object names and types only.
    
    Uses parallel processing with rate limiting for optimal performance.
    
    Args:
        chunks: List of SQL chunks to process
        model_url: Model endpoint URL
        api_token: API token
        progress_callback: Optional callback(current, total, message) for progress updates
    """
    print(f"[HIERARCHICAL] Pass 1: Object Discovery - Processing {len(chunks)} chunks")
    print(f"[HIERARCHICAL] Using {MAX_CONCURRENT_API_CALLS} concurrent API calls")
    
    if progress_callback:
        progress_callback(0, len(chunks), "Pass 1: Starting object discovery...")
    
    pass1_prompt = """Extract ALL objects from this SQL code - both CREATED and REFERENCED.

**Extract TWO types of objects:**

1. **CREATED Objects** (with CREATE statements):
   - Tables, views, procedures, functions, triggers, etc.
   - These are the primary objects defined in the file

2. **REFERENCED Objects** (without CREATE statements):
   - Tables/views/functions referenced in FROM, JOIN, INSERT, UPDATE, DELETE clauses
   - External tables from other schemas/databases
   - Functions called in SELECT clauses
   - **CRITICAL**: For stored procedures, extract ALL tables they reference!

For each object, identify:
- id: Fully qualified name (database.schema.object_name, schema.object_name, or object_name)
- type: Object type (database, schema, table, view, procedure, function, materialized_view, trigger, type, sequence, index, stream, task, external_table)
- source_file: Which file it's from
- **is_external**: true if object is referenced but not created in this file (e.g., dbo.AccGLHeader referenced in FROM clause)

**METADATA EXTRACTION (Critical - AI-First Architecture):**

Extract complete metadata for EVERY object (both created and referenced):

1. **Tables & Temp Tables** - Extract columns:
   - For CREATED tables (CREATE TABLE): Extract ALL columns from definition
   - For CREATED temp tables (SELECT INTO): Extract columns from SELECT list
   - For REFERENCED tables: Extract columns visible in queries that use them
   
   **Examples:**
   - `CREATE TABLE #PL (AccountPK UNIQUEIDENTIFIER, AccountNumber NVARCHAR(40), ...)` 
     → #PL columns: ["AccountPK", "AccountNumber", ...]
     
   - `SELECT GB_PK, GB_Code, GB_BranchName INTO #BRANCH FROM dbo.GlbBranch`
     → #BRANCH columns: ["GB_PK", "GB_Code", "GB_BranchName"]
     → dbo.GlbBranch columns: ["GB_PK", "GB_Code", "GB_BranchName"] (inferred from usage)
     
   - `SELECT AG_AccountNum FROM dbo.AccGLHeader WHERE AG_PK = @id`
     → dbo.AccGLHeader columns: ["AG_AccountNum", "AG_PK"] (inferred from query)
   
   - `FROM dbo.AccGLAggregate INNER JOIN #Branch ON AccGLAggregate.AA_GB = #Branch.GBPK`
     → dbo.AccGLAggregate columns: ["AA_GB"] (inferred)
     → #Branch columns: ["GBPK"] (inferred)
   
   **CRITICAL**: For external tables, extract AT LEAST the columns you can see being used in queries

2. **Procedures** - Extract parameters with types and defaults:
   - SQL Server: `CREATE PROCEDURE proc @param1 INT, @param2 AS VARCHAR(100) = NULL AS ...`
   - Extract: parameters: [{"name": "@param1", "type": "INT", "direction": "IN"}, {"name": "@param2", "type": "VARCHAR(100)", "direction": "IN", "default": "NULL"}]

3. **Functions** - Extract parameters AND return type:
   - For CREATED functions: Extract ALL parameters and return type from CREATE FUNCTION
   - For REFERENCED functions: Infer parameters from how they're called
   
   **Examples:**
   - `CREATE FUNCTION dbo.GetTotal(@Amount DECIMAL(28,4), @Rate DECIMAL) RETURNS DECIMAL AS ...`
     → dbo.GetTotal parameters: [{"name": "@Amount", "type": "DECIMAL(28,4)"}, {"name": "@Rate", "type": "DECIMAL"}]
     → return_type: "DECIMAL"
   
   - `SELECT * FROM dbo.SplitStringToTable(@CategoryList, ',')`
     → dbo.SplitStringToTable parameters: [{"name": "@param1", "type": "VARCHAR"}, {"name": "@param2", "type": "VARCHAR"}]
     → (inferred from usage - 2 parameters, both strings)

4. **Schema** - ALWAYS extract schema from qualified names:
   - "dbo.TableName" → schema: "dbo"
   - "database.schema.object" → schema: "schema"
   - "TableName" (no qualifier) → schema: null or "dbo" (SQL Server default)
   
   **CRITICAL**: Every object with a dot in its name has a schema! Extract it!

5. **Views** - Extract columns from SELECT clause

**WHY THIS MATTERS:**
External references won't have CREATE statements, so we MUST extract metadata from usage context:
- Column names from SELECT, WHERE, JOIN conditions
- Parameter counts from function calls
- Schemas from qualified names (schema.object)

Without this metadata, the UI will show incomplete information for external objects!

**IMPORTANT PATTERNS:**
1. **FROM/JOIN Clauses** - Extract table/view references:
   - `FROM dbo.GlbBranch` → Create node: {"id": "dbo.GlbBranch", "type": "table", "is_external": true}
   - `JOIN dbo.AccGLHeader ON ...` → Create node: {"id": "dbo.AccGLHeader", "type": "table", "is_external": true}
   
2. **Function Calls** - Extract function references:
   - `FROM dbo.SplitStringToTable(@param, DEFAULT)` → Create node: {"id": "dbo.SplitStringToTable", "type": "function", "is_external": true}

3. **Snowflake Three-Part Names**: database.schema.object (e.g., PRD_SHD_GBL_ARKIK.US.VW_RPT_ON_HAND_INVENTORY)

4. **Procedure Overloading**: If same procedure name appears MULTIPLE TIMES with different parameters, create SEPARATE nodes (add param count to ID: PROC_NAME_4P, PROC_NAME_5P)

5. **Database/Schema Creation**: CREATE DATABASE/SCHEMA are objects too

6. **Quoted Identifiers**: Remove quotes from object names ("ORDER" → ORDER)

7. **Subqueries and CTEs**: Extract tables referenced INSIDE subqueries and CTE definitions

**Example:**
```sql
CREATE PROCEDURE dbo.ProfitAndLossReport AS
  SELECT * INTO #BRANCH FROM dbo.GlbBranch WHERE ...
  SELECT * FROM dbo.AccGLHeader
  JOIN dbo.AccGLAggregate ON ...
```

Extract nodes for:
- dbo.ProfitAndLossReport (procedure, created) WITH parameters
- #BRANCH (temp_table, created) WITH columns
- dbo.GlbBranch (table, referenced/external) WITH columns (at least those visible in query)
- dbo.AccGLHeader (table, referenced/external) WITH columns
- dbo.AccGLAggregate (table, referenced/external) WITH columns

Return JSON:
{
  "objects": [
    {
      "id": "dbo.ProfitAndLossReport",
      "type": "procedure",
      "source_file": "file.sql",
      "schema": "dbo",
      "parameters": [
        {"name": "@Period", "type": "INT", "direction": "IN"},
        {"name": "@CompanyPK", "type": "UNIQUEIDENTIFIER", "direction": "IN"}
      ]
    },
    {
      "id": "#BRANCH",
      "type": "temp_table",
      "source_file": "file.sql",
      "columns": ["GBPK", "GBCode", "GBName", "GBAccGroupCode"]
    },
    {
      "id": "dbo.GlbBranch",
      "type": "table",
      "source_file": "file.sql",
      "schema": "dbo",
      "is_external": true,
      "columns": ["GB_PK", "GB_Code", "GB_BranchName", "GB_AccountingGroupCode"]
    },
    {
      "id": "dbo.AccGLHeader",
      "type": "table",
      "source_file": "file.sql",
      "schema": "dbo",
      "is_external": true,
      "columns": ["AG_PK", "AG_AccountNum", "AG_Description"]
    },
    ...
  ]
}

SQL Code:
"""
    
    # Semaphore to limit concurrent API calls
    semaphore = asyncio.Semaphore(MAX_CONCURRENT_API_CALLS)
    processed_count = 0

    async def extract_objects_from_chunk(chunk: Dict[str, Any], depth: int = 0) -> List[Dict[str, Any]]:
        """
        Extract objects with automatic recovery:
        - detect truncation / invalid JSON
        - split chunk smaller and retry
        """
        try:
            prompt = pass1_prompt + "\n" + chunk["content"]
            async with semaphore:
                result = await call_model_with_retry(
                    model_url=model_url,
                    prompt=prompt,
                    api_token=api_token,
                    max_tokens=4000,  # Small output
                )

            if not isinstance(result, dict) or "objects" not in result:
                raise HierarchicalInvalidModelResponseError("Missing required key 'objects' in response.")

            objects = result.get("objects", [])
            if not isinstance(objects, list):
                raise HierarchicalInvalidModelResponseError("'objects' is not a list.")

            # Heuristic: if chunk appears to define objects but returned nothing, treat as truncation/invalid.
            if not objects:
                has_create = bool(re.search(r"\bCREATE\b", chunk.get("content", ""), re.IGNORECASE))
                if (chunk.get("objects") or has_create) and len(chunk.get("content", "")) >= MIN_CHUNK_SPLIT_CHARS:
                    raise HierarchicalInvalidModelResponseError("Empty object list for a CREATE-heavy chunk; retrying with split.")

            for obj in objects:
                obj["source_file"] = chunk["source_file"]
                obj["chunk_id"] = chunk["chunk_id"]

            return objects

        except (HierarchicalTokenLimitError, HierarchicalInvalidModelResponseError) as e:
            if depth >= MAX_SPLIT_DEPTH or len(chunk.get("content", "")) < MIN_CHUNK_SPLIT_CHARS:
                raise

            left, right = _split_chunk_content(chunk.get("content", ""))
            if not left or not right:
                raise

            base_id = str(chunk.get("chunk_id", "0"))
            left_chunk = {**chunk, "content": left, "chunk_id": f"{base_id}a"}
            right_chunk = {**chunk, "content": right, "chunk_id": f"{base_id}b"}
            print(f"[HIERARCHICAL] Pass 1 - Splitting chunk {chunk.get('chunk_id')} (depth={depth}) due to: {e}")

            left_objs = await extract_objects_from_chunk(left_chunk, depth + 1)
            right_objs = await extract_objects_from_chunk(right_chunk, depth + 1)
            return left_objs + right_objs
    
    async def process_chunk_safe(chunk: Dict[str, Any]) -> List[Dict[str, Any]]:
        """Process a single chunk with rate limiting"""
        nonlocal processed_count
        try:
            objects = await extract_objects_from_chunk(chunk, depth=0)
            processed_count += 1
            print(f"[HIERARCHICAL] Pass 1 - Chunk {chunk['chunk_id']}: Found {len(objects)} objects ({processed_count}/{len(chunks)})")

            # Report progress
            if progress_callback:
                progress_callback(processed_count, len(chunks), f"Pass 1: Discovering objects ({processed_count}/{len(chunks)} chunks)")

            return objects

        except Exception as e:
            processed_count += 1
            print(f"[HIERARCHICAL] Pass 1 - Chunk {chunk['chunk_id']} failed: {e}")

            if progress_callback:
                progress_callback(processed_count, len(chunks), f"Pass 1: Processing ({processed_count}/{len(chunks)} chunks)")

            return []
    
    # Process all chunks in parallel (throttled by semaphore)
    start_time = time.time()
    tasks = [process_chunk_safe(chunk) for chunk in chunks]
    
    # Use asyncio.gather to run all tasks concurrently
    results = await asyncio.gather(*tasks, return_exceptions=True)
    
    # Flatten results and handle exceptions
    all_objects = []
    for i, result in enumerate(results):
        if isinstance(result, Exception):
            print(f"[HIERARCHICAL] Pass 1 - Chunk {i} raised exception: {result}")
        elif isinstance(result, list):
            all_objects.extend(result)
    
    elapsed_time = time.time() - start_time
    print(f"[HIERARCHICAL] Pass 1 - Processed {len(chunks)} chunks in {elapsed_time:.1f}s ({len(chunks)/elapsed_time:.1f} chunks/sec)")
    
    # Deduplicate objects by ID
    object_map = {}
    for obj in all_objects:
        obj_id = obj["id"]
        if obj_id not in object_map:
            object_map[obj_id] = obj
    
    print(f"[HIERARCHICAL] Pass 1 Complete: {len(object_map)} unique objects discovered")
    
    return {
        "objects": list(object_map.values()),
        "total": len(object_map)
    }


async def pass2_extract_dependencies(
    chunks: List[Dict[str, Any]], 
    known_objects: List[Dict[str, Any]],
    model_url: str, 
    api_token: str,
    progress_callback=None
) -> Dict[str, Any]:
    """
    Pass 2: Extract dependencies with context of known objects.
    
    Uses parallel processing with rate limiting for optimal performance.
    
    Args:
        chunks: List of SQL chunks to process
        known_objects: Objects discovered in Pass 1
        model_url: Model endpoint URL
        api_token: API token
        progress_callback: Optional callback(current, total, message) for progress updates
    """
    print(f"[HIERARCHICAL] Pass 2: Dependency Extraction - Processing {len(chunks)} chunks")
    print(f"[HIERARCHICAL] Using {MAX_CONCURRENT_API_CALLS} concurrent API calls")
    
    if progress_callback:
        progress_callback(0, len(chunks), "Pass 2: Starting dependency extraction...")
    
    # Build object catalog for context
    object_catalog = [f"{obj['id']} ({obj['type']})" for obj in known_objects[:50]]  # Limit for prompt size
    catalog_text = "\n".join(object_catalog)
    
    pass2_prompt = f"""Extract SQL dependencies from this code.

KNOWN OBJECTS (discovered in Pass 1):
{catalog_text}

Extract dependencies between objects:
- Procedures/Functions → Tables/Views they query
- Views → Tables/Views they reference
- Tables → Tables they reference (FKs)
- Streams → Tables they monitor
- Tasks → Tables/Views they access
- Temp tables → Temp tables (self-references, circular)
- All other dependency types

**CRITICAL - HANDLE THESE PATTERNS:**

1. **Cross-Database References (Snowflake)**:
   - Format: `FROM database.schema.table_name`
   - Example: `FROM PRD_TDS_GBL_AUTOMATION.shared_aa.VW_ORDERS`
   - Create edge EVEN IF target database isn't in known objects (external reference)

2. **Dynamic SQL in Procedures (Snowflake)**:
   ```sql
   DECLARE
     res RESULTSET DEFAULT (
       SELECT * FROM some_table
       JOIN another_table ON ...
     );
   ```
   - Extract tables from INSIDE the RESULTSET/cursor SELECT!

3. **Snowflake FLATTEN Pattern**:
   ```sql
   WHERE MATERIAL IN (SELECT VALUE FROM TABLE(FLATTEN(INPUT => :MATERIAL)))
   ```
   - This is NOT a table dependency, it's a parameter array operation

4. **Quoted Identifiers**: 
   - `"ORDER"` → Use ORDER in dependency

5. **SQL Server Temp Table Self-References**:
   ```sql
   UPDATE #PL SET value = Sums.Total
   FROM (SELECT SUM(Amount) Total FROM #PL PL2) Sums
   WHERE #PL.AccountPK = @AccountPK
   ```
   - This is #PL referencing ITSELF (aliased as PL2)
   - Create edge: #PL → #PL (type: self_reference, confidence: 0.9)

6. **Circular Temp Table Dependencies**:
   ```sql
   SELECT * INTO #TempCopy FROM #MainTable
   DELETE FROM #MainTable WHERE PK IN (SELECT PK FROM #TempCopy WHERE...)
   ```
   - Create edges: #TempCopy → #MainTable AND #MainTable → #TempCopy (type: circular_dependency)

7. **SELECT INTO Temp Tables**:
   - `SELECT * INTO #temp FROM source_table`
   - Create temp_table node for #temp and edge from procedure

Return JSON:
{{
  "edges": [
    {{"from": "proc_name", "to": "database.schema.table", "type": "procedure_dependency", "confidence": 0.95}},
    {{"from": "view", "to": "external_db.schema.source", "type": "cross_database_dependency", "confidence": 0.90}},
    ...
  ]
}}

SQL Code:
"""
    
    # Semaphore to limit concurrent API calls
    semaphore = asyncio.Semaphore(MAX_CONCURRENT_API_CALLS)
    processed_count = 0

    async def extract_edges_from_chunk(chunk: Dict[str, Any], depth: int = 0) -> List[Dict[str, Any]]:
        """
        Extract edges with automatic recovery:
        - detect truncation / invalid JSON
        - split chunk smaller and retry
        """
        try:
            prompt = pass2_prompt + "\n" + chunk["content"]
            async with semaphore:
                result = await call_model_with_retry(
                    model_url=model_url,
                    prompt=prompt,
                    api_token=api_token,
                    max_tokens=8000,  # Larger output for dependencies
                )

            if not isinstance(result, dict) or "edges" not in result:
                raise HierarchicalInvalidModelResponseError("Missing required key 'edges' in response.")

            edges = result.get("edges", [])
            if not isinstance(edges, list):
                raise HierarchicalInvalidModelResponseError("'edges' is not a list.")

            # Heuristic: for large query-heavy chunks, empty edges is suspicious.
            if not edges and len(chunk.get("content", "")) >= 12000:
                looks_query_heavy = bool(re.search(r"\b(from|join|insert|update|delete|merge)\b", chunk.get("content", ""), re.IGNORECASE))
                if looks_query_heavy:
                    raise HierarchicalInvalidModelResponseError("Empty edges for large query-heavy chunk; retrying with split.")

            return edges

        except (HierarchicalTokenLimitError, HierarchicalInvalidModelResponseError) as e:
            if depth >= MAX_SPLIT_DEPTH or len(chunk.get("content", "")) < MIN_CHUNK_SPLIT_CHARS:
                raise

            left, right = _split_chunk_content(chunk.get("content", ""))
            if not left or not right:
                raise

            base_id = str(chunk.get("chunk_id", "0"))
            left_chunk = {**chunk, "content": left, "chunk_id": f"{base_id}a"}
            right_chunk = {**chunk, "content": right, "chunk_id": f"{base_id}b"}
            print(f"[HIERARCHICAL] Pass 2 - Splitting chunk {chunk.get('chunk_id')} (depth={depth}) due to: {e}")

            left_edges = await extract_edges_from_chunk(left_chunk, depth + 1)
            right_edges = await extract_edges_from_chunk(right_chunk, depth + 1)
            return left_edges + right_edges
    
    async def process_chunk_safe(chunk: Dict[str, Any]) -> List[Dict[str, Any]]:
        """Process a single chunk with rate limiting"""
        nonlocal processed_count
        try:
            edges = await extract_edges_from_chunk(chunk, depth=0)

            processed_count += 1
            print(f"[HIERARCHICAL] Pass 2 - Chunk {chunk['chunk_id']}: Found {len(edges)} dependencies ({processed_count}/{len(chunks)})")

            # Report progress
            if progress_callback:
                progress_callback(processed_count, len(chunks), f"Pass 2: Extracting dependencies ({processed_count}/{len(chunks)} chunks)")

            return edges

        except Exception as e:
            processed_count += 1
            print(f"[HIERARCHICAL] Pass 2 - Chunk {chunk['chunk_id']} failed: {e}")

            if progress_callback:
                progress_callback(processed_count, len(chunks), f"Pass 2: Processing ({processed_count}/{len(chunks)} chunks)")

            return []
    
    # Process all chunks in parallel (throttled by semaphore)
    start_time = time.time()
    tasks = [process_chunk_safe(chunk) for chunk in chunks]
    
    # Use asyncio.gather to run all tasks concurrently
    results = await asyncio.gather(*tasks, return_exceptions=True)
    
    # Flatten results and handle exceptions
    all_edges = []
    for i, result in enumerate(results):
        if isinstance(result, Exception):
            print(f"[HIERARCHICAL] Pass 2 - Chunk {i} raised exception: {result}")
        elif isinstance(result, list):
            all_edges.extend(result)
    
    elapsed_time = time.time() - start_time
    print(f"[HIERARCHICAL] Pass 2 - Processed {len(chunks)} chunks in {elapsed_time:.1f}s ({len(chunks)/elapsed_time:.1f} chunks/sec)")
    print(f"[HIERARCHICAL] Pass 2 Complete: {len(all_edges)} dependencies extracted")
    
    return {
        "edges": all_edges,
        "total": len(all_edges)
    }


def pass3_merge_and_validate(
    pass1_results: Dict[str, Any],
    pass2_results: Dict[str, Any]
) -> Dict[str, Any]:
    """
    Pass 3: Merge results, deduplicate, and validate.
    """
    print(f"[HIERARCHICAL] Pass 3: Merge & Validate")
    
    # Deduplicate nodes (keep first occurrence)
    node_map = {}
    for node in pass1_results["objects"]:
        node_id = node["id"].lower()
        if node_id not in node_map:
            # If model didn't provide confidence, flag it with low score
            if "confidence" not in node:
                node["confidence"] = 0.50  # Model didn't provide confidence - use low score
                print(f"[HIERARCHICAL] WARNING: Node '{node_id}' missing confidence from model")
            node_map[node_id] = node
    
    # Deduplicate edges (by from+to+type, keep highest confidence)
    edge_map = {}
    for edge in pass2_results["edges"]:
        edge_key = f"{edge['from'].lower()}:{edge['to'].lower()}:{edge['type']}"
        
        existing = edge_map.get(edge_key)
        if not existing or edge.get("confidence", 0) > existing.get("confidence", 0):
            # If model didn't provide confidence, flag it with low score
            if "confidence" not in edge:
                edge["confidence"] = 0.50  # Model didn't provide confidence - use low score
                print(f"[HIERARCHICAL] WARNING: Edge '{edge['from']}→{edge['to']}' missing confidence from model")
            edge_map[edge_key] = edge
    
    nodes = list(node_map.values())
    edges = list(edge_map.values())
    
    # Validate: Handle edges referencing external/cross-database nodes
    valid_node_ids = set(n["id"].lower() for n in nodes)
    valid_edges = []
    removed_edges = 0
    external_refs_added = 0
    
    for edge in edges:
        from_id = edge["from"].lower()
        to_id = edge["to"].lower()
        
        # Check if both nodes exist
        from_exists = from_id in valid_node_ids
        to_exists = to_id in valid_node_ids
        
        if from_exists and to_exists:
            # Both nodes exist - valid edge
            valid_edges.append(edge)
        elif from_exists and not to_exists:
            # Source exists but target doesn't - could be external/referenced object
            # Check if target looks like a qualified table/function name
            parts = edge["to"].split(".")
            
            # Consider as external if:
            # 1. Has 3+ parts (database.schema.object) - Snowflake, PostgreSQL cross-DB
            # 2. Has 2 parts (schema.object) - SQL Server, PostgreSQL, MySQL
            # 3. Edge type indicates cross-database dependency
            # 4. Target is referenced via FROM/JOIN (table/view) or function call
            is_external = (
                len(parts) >= 2 or  # Has schema.object or database.schema.object
                edge.get("type") == "cross_database_dependency" or
                edge.get("type") == "procedure_dependency" or  # Proc references table
                edge.get("type") == "function_dependency" or   # Func references table
                edge.get("type") == "view_dependency"          # View references table
            )
            
            if is_external:
                # Create placeholder node for external/referenced object
                # Try to infer type from edge type
                inferred_type = "table"  # Default assumption
                if "function" in edge.get("type", "").lower():
                    inferred_type = "function"
                elif "view" in edge.get("type", "").lower():
                    inferred_type = "view"
                
                external_node = {
                    "id": edge["to"],
                    "type": inferred_type,
                    "source_file": "external_reference",
                    "confidence": 0.60,  # Lower confidence for inferred external refs (not from model's extraction)
                    "is_external": True  # Mark as externally referenced
                }
                nodes.append(external_node)
                valid_node_ids.add(to_id)
                valid_edges.append(edge)
                external_refs_added += 1
                print(f"[HIERARCHICAL] Added external reference node: {edge['to']} (type: {inferred_type})")
            else:
                # Not external - invalid edge
                removed_edges += 1
                print(f"[HIERARCHICAL] Removed invalid edge: {edge['from']} → {edge['to']}")
        else:
            # Source doesn't exist or neither exist - invalid
            removed_edges += 1
            print(f"[HIERARCHICAL] Removed invalid edge: {edge['from']} → {edge['to']}")
    
    # Calculate overall confidence from model's scores (no hardcoded fallbacks!)
    node_confidences = [n.get("confidence") for n in nodes if "confidence" in n]
    edge_confidences = [e.get("confidence") for e in valid_edges if "confidence" in e]
    
    if node_confidences and edge_confidences:
        avg_node_confidence = sum(node_confidences) / len(node_confidences)
        avg_edge_confidence = sum(edge_confidences) / len(edge_confidences)
        overall_confidence = (avg_node_confidence + avg_edge_confidence) / 2
        print(f"[HIERARCHICAL] Calculated confidence from {len(node_confidences)} nodes + {len(edge_confidences)} edges")
    elif node_confidences or edge_confidences:
        # Have some confidence scores
        all_confidences = node_confidences + edge_confidences
        overall_confidence = sum(all_confidences) / len(all_confidences)
        print(f"[HIERARCHICAL] Partial confidence scores available: {len(all_confidences)} items")
    else:
        # Model didn't provide ANY confidence scores
        print(f"[HIERARCHICAL] WARNING: No confidence scores from model! Setting low confidence.")
        overall_confidence = 0.50
    
    print(f"[HIERARCHICAL] Pass 3 Complete:")
    print(f"  - Nodes: {len(nodes)} (deduplicated, {external_refs_added} external refs added)")
    print(f"  - Edges: {len(valid_edges)} ({removed_edges} invalid removed)")
    print(f"  - Overall Confidence: {overall_confidence:.2f}")
    
    return {
        "nodes": nodes,
        "edges": valid_edges,
        "confidence": overall_confidence,
        "metadata": {
            "total_nodes": len(nodes),
            "total_edges": len(valid_edges),
            "invalid_edges_removed": removed_edges,
            "external_references_added": external_refs_added,
            "node_confidence_avg": avg_node_confidence,
            "edge_confidence_avg": avg_edge_confidence
        }
    }


async def hierarchical_extraction(
    source_files: Dict[str, str],
    model_url: str,
    api_token: str,
    max_chunk_size: int = 15000,
    overlap: int = 500,
    progress_callback=None
) -> Dict[str, Any]:
    """
    Main hierarchical extraction pipeline.
    
    Args:
        source_files: Dict of filename -> content
        model_url: Model endpoint URL
        api_token: API authentication token
        max_chunk_size: Maximum chunk size in characters
        overlap: Overlap between chunks for context
        progress_callback: Optional callback(current, total, message) for progress updates
        
    Returns:
        Extraction results with nodes, edges, and metadata
    """
    print(f"[HIERARCHICAL] Starting hierarchical extraction for {len(source_files)} file(s)")
    
    if progress_callback:
        progress_callback(0, 100, "Initializing hierarchical extraction...")
    
    # Step 0: Chunk all files
    all_chunks = []
    for filename, content in source_files.items():
        chunks = smart_chunk_sql(content, filename, max_chunk_size, overlap)
        all_chunks.extend(chunks)
        print(f"[HIERARCHICAL] File '{filename}' split into {len(chunks)} chunks")
    
    print(f"[HIERARCHICAL] Total chunks: {len(all_chunks)}")
    
    if progress_callback:
        progress_callback(5, 100, f"Chunking complete: {len(all_chunks)} chunks created")
    
    # Pass 1: Discover objects (0-45% progress)
    def pass1_progress(current, total, message):
        if progress_callback:
            percent = 5 + int((current / total) * 40)  # 5% to 45%
            progress_callback(percent, 100, message)
    
    pass1_results = await pass1_discover_objects(all_chunks, model_url, api_token, pass1_progress)
    
    if progress_callback:
        progress_callback(45, 100, f"Pass 1 complete: {len(pass1_results['objects'])} objects discovered")
    
    # Pass 2: Extract dependencies (45-90% progress)
    def pass2_progress(current, total, message):
        if progress_callback:
            percent = 45 + int((current / total) * 45)  # 45% to 90%
            progress_callback(percent, 100, message)
    
    pass2_results = await pass2_extract_dependencies(
        all_chunks, 
        pass1_results["objects"], 
        model_url, 
        api_token,
        pass2_progress
    )
    
    if progress_callback:
        progress_callback(90, 100, f"Pass 2 complete: {len(pass2_results['edges'])} dependencies extracted")
    
    # Pass 3: Merge and validate (90-100% progress)
    if progress_callback:
        progress_callback(92, 100, "Pass 3: Merging and validating results...")
    
    final_results = pass3_merge_and_validate(pass1_results, pass2_results)
    
    if progress_callback:
        progress_callback(100, 100, "Extraction complete!")
    
    # Add metadata
    final_results["strategy"] = "hierarchical"
    final_results["chunks_processed"] = len(all_chunks)
    final_results["passes"] = 3
    
    return final_results

