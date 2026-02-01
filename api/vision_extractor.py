"""
Vision-based Data Model Extraction

Uses multi-modal LLMs (Claude Vision, GPT-4V) to extract data models from diagrams.
This is for scenarios where only images are available (no JSON/SQL source).

Follows the same pattern as sql_extractor.py and json_extractor.py.

Supports:
- Databricks vision endpoints (via OpenAI SDK format)
- Anthropic API direct
"""

import base64
import json
import logging
import re
from typing import Dict, Any, List, Optional, Tuple
import requests
from pathlib import Path

logger = logging.getLogger(__name__)


# Image encoding is now done inline in call_model_endpoint_vision()


def create_vision_prompt() -> str:
    """
    Create detailed prompt for diagram extraction
    
    Returns:
        Prompt string optimized for vision models
    """
    return """You are analyzing a data model diagram (ERD, Power BI model, database schema, Tableau schema, architectural diagram).

Your task: Extract ALL tables/entities, their columns/attributes (with data types if visible), and relationships.

IMPORTANT RULES:
1. Look for BOXES or RECTANGLES → These are tables/entities
2. Look for LINES or ARROWS connecting boxes → These are relationships
3. Examine TEXT inside boxes → These are column names
4. Look for DATA TYPES next to columns (INT, VARCHAR, DATE, DECIMAL, etc.)
5. Check LINE ENDPOINTS → Determine which columns participate in relationships
6. Look for SYMBOLS:
   - PK/🔑 → Primary key
   - FK → Foreign key
   - 1, *, ∞ → Cardinality (one, many)
   - NOT NULL, UNIQUE → Constraints
7. Look for SCHEMAS/NAMESPACES if visible (dbo, public, analytics, etc.)

**METADATA EXTRACTION (Critical):**

Extract complete metadata for every object:

1. **Tables/Entities** - Extract ALL visible information:
   - Table name
   - Schema prefix if visible (e.g., "dbo", "public")
   - ALL column names
   - Data types for each column (if visible)
   - Primary keys
   - Foreign keys
   - Constraints (NOT NULL, UNIQUE, etc.)

2. **Relationships** - Extract ALL visible information:
   - Source table and column
   - Target table and column
   - Cardinality (1:1, 1:N, N:M)
   - Relationship type (identifying vs non-identifying)

Output MUST be valid JSON following this EXACT schema:

{
  "nodes": [
    {
      "name": "TableName",
      "type": "table",
      "schema": "dbo",
      "columns": [
        {
          "name": "column1",
          "data_type": "INT",
          "is_primary_key": true,
          "is_nullable": false
        },
        {
          "name": "column2",
          "data_type": "VARCHAR(100)",
          "is_foreign_key": true
        }
      ],
      "primary_keys": ["column1"],
      "description": "Brief description if visible"
    }
  ],
  "edges": [
    {
      "from": "SourceTable",
      "to": "TargetTable",
      "from_column": "source_col",
      "to_column": "target_col",
      "type": "one_to_many | many_to_one | many_to_many | one_to_one | foreign_key",
      "cardinality": "1:N",
      "confidence": 0.95
    }
  ],
  "metadata": {
    "diagram_type": "power_bi | erd | database_schema | tableau | architecture_diagram",
    "total_tables": 0,
    "total_relationships": 0,
    "confidence": "high | medium | low"
  }
}

**WORKS FOR ALL DIAGRAM TYPES:**
- SQL Server diagrams (T-SQL syntax)
- PostgreSQL/MySQL diagrams  
- Snowflake/BigQuery diagrams
- Power BI data models
- Tableau data models
- Generic ERD diagrams
- Hand-drawn diagrams
- Whiteboard photos

**The vision model understands ALL diagram formats. Extract what you see naturally.**

CRITICAL JSON FORMATTING RULES:
- Return ONLY the JSON object, no other text before or after
- Use proper JSON syntax: double quotes for strings, no trailing commas
- If the diagram is complex with many tables, prioritize COMPLETENESS over detail
- For large diagrams: You have 16000 tokens available - use them wisely
- **If response might be truncated, prioritize extracting ALL tables first, then add column details**
- Ensure JSON is properly closed (matching braces and brackets)
- Test your JSON is valid before returning

EXTRACTION PRIORITIES (in order):
1. Extract ALL table names (most important)
2. Extract ALL relationship connections
3. Add primary keys for each table
4. Add foreign keys for relationships
5. Add remaining columns with data types
6. Add optional metadata

If you're running out of space:
- Extract all tables with just their names and primary keys
- Save detailed columns for most important tables only
- Always close JSON properly!

**REMEMBER: Valid JSON is better than detailed but broken JSON!**
"""


async def call_model_endpoint_vision(
    endpoint_url: str,
    image_files: Dict[str, bytes],
    api_token: str,
    model_name: str,
    max_tokens: int = 16000,  # Increased for complex diagrams with many tables/columns
    temperature: float = 0.1
) -> Dict[str, Any]:
    """
    Call vision model endpoint with images.
    Uses OpenAI SDK format for Databricks compatibility.
    
    Args:
        endpoint_url: Databricks base URL (e.g., https://xxx.databricks.com/serving-endpoints)
        image_files: Dict of {filename: image_bytes}
        api_token: Databricks API token
        model_name: Model name (e.g., "databricks-claude-sonnet-4-5")
        max_tokens: Maximum tokens to generate
        temperature: Sampling temperature
        
    Returns:
        Structured extraction result with nodes and edges
    """
    logger.info(f"[VISION] Calling model: {model_name}")
    logger.info(f"[VISION] Processing {len(image_files)} image(s)")
    logger.info(f"[VISION] Endpoint: {endpoint_url[:80]}...")
    
    # Check if using Anthropic direct API
    use_anthropic_direct = endpoint_url == "anthropic_direct" or "anthropic.com" in endpoint_url
    use_databricks_openai = "databricks" in endpoint_url.lower() or "serving-endpoints" in endpoint_url
    
    if use_anthropic_direct:
        logger.info(f"[VISION] Using Anthropic API directly")
        return await call_anthropic_vision_api(image_files, api_token, max_tokens, temperature)
    elif use_databricks_openai:
        logger.info(f"[VISION] Using Databricks OpenAI SDK format")
        return await call_databricks_vision_api(endpoint_url, image_files, api_token, max_tokens, temperature, model_name)
    else:
        logger.warning(f"[VISION] Unknown endpoint format, trying Databricks format")
        return await call_databricks_vision_api(endpoint_url, image_files, api_token, max_tokens, temperature, model_name)


async def call_databricks_vision_api(
    base_url: str,
    image_files: Dict[str, bytes],
    api_token: str,
    max_tokens: int,
    temperature: float,
    model_name: str
) -> Dict[str, Any]:
    """
    Call Databricks vision endpoint using OpenAI SDK format.
    Based on: https://docs.databricks.com/en/machine-learning/foundation-models/api-reference.html
    
    Args:
        base_url: Databricks base URL (e.g., https://xxx.databricks.com/serving-endpoints)
        image_files: Dict of {filename: image_bytes}
        api_token: Databricks API token
        max_tokens: Maximum tokens to generate
        temperature: Sampling temperature
        model_name: Model name (e.g., "databricks-claude-3-7-sonnet")
        
    Returns:
        Structured extraction result
    """
    try:
        from openai import OpenAI
    except ImportError:
        logger.error("[VISION] OpenAI package not installed. Install with: pip install openai")
        raise Exception("OpenAI package required. Run: pip install openai")
    
    # Initialize OpenAI client with Databricks endpoint
    client = OpenAI(
        api_key=api_token,
        base_url=base_url
    )
    
    logger.info(f"[VISION] Initialized OpenAI client with Databricks endpoint")
    
    prompt = create_vision_prompt()
    
    # Process each image
    all_nodes = []
    all_edges = []
    all_metadata = []
    
    for filename, image_bytes in image_files.items():
        logger.info(f"[VISION] Processing: {filename}")
        
        try:
            # Encode image to base64
            image_base64 = base64.standard_b64encode(image_bytes).decode('utf-8')
            
            # Detect media type from filename
            if filename.lower().endswith('.jpg') or filename.lower().endswith('.jpeg'):
                media_type = "image/jpeg"
            elif filename.lower().endswith('.png'):
                media_type = "image/png"
            else:
                media_type = "image/png"  # default
            
            logger.info(f"[VISION] Calling OpenAI client with model: {model_name}")
            
            # Call using OpenAI SDK (Databricks format)
            completion = client.chat.completions.create(
                model=model_name,
                messages=[
                    {
                        "role": "user",
                        "content": [
                            {"type": "text", "text": prompt},
                            {
                                "type": "image_url",
                                "image_url": {"url": f"data:{media_type};base64,{image_base64}"},
                            },
                        ],
                    }
                ],
                max_tokens=max_tokens,
                temperature=temperature
            )
            
            logger.info(f"[VISION] Got response from model")
            
            # Extract generated text
            generated_text = completion.choices[0].message.content
            logger.info(f"[VISION] Generated text length: {len(generated_text)}")
            logger.info(f"[VISION] Generated text preview: {generated_text[:500]}")
            
            # Parse JSON from response
            try:
                extracted_data = parse_json_from_response(generated_text)
            except Exception as json_error:
                logger.error(f"[VISION] JSON parsing failed for {filename}: {json_error}")
                logger.info(f"[VISION] Retrying with simplified prompt (table names only)...")
                
                # Retry with simpler prompt that requests minimal JSON
                simple_prompt = """Extract ONLY table names and basic relationships from this diagram.

Return minimal JSON (no columns, just table names and connections):

{
  "nodes": [
    {"name": "TableName1", "type": "table"},
    {"name": "TableName2", "type": "table"}
  ],
  "edges": [
    {"from": "TableName1", "to": "TableName2", "type": "foreign_key"}
  ]
}

Keep it simple - just table names and connections. Ensure valid JSON!"""
                
                try:
                    # Retry with simpler prompt
                    completion_retry = client.chat.completions.create(
                        model=model_name,
                        messages=[
                            {
                                "role": "user",
                                "content": [
                                    {"type": "text", "text": simple_prompt},
                                    {
                                        "type": "image_url",
                                        "image_url": {"url": f"data:{media_type};base64,{image_base64}"},
                                    },
                                ],
                            }
                        ],
                        max_tokens=8000,  # Smaller for simplified extraction
                        temperature=temperature
                    )
                    
                    generated_text_retry = completion_retry.choices[0].message.content
                    logger.info(f"[VISION] Retry generated text length: {len(generated_text_retry)}")
                    
                    extracted_data = parse_json_from_response(generated_text_retry)
                    logger.info(f"[VISION] ✅ Retry succeeded with simplified prompt")
                except Exception as retry_error:
                    logger.error(f"[VISION] Retry also failed: {retry_error}")
                    raise  # Re-raise to trigger outer exception handler
            
            # Add source file to all nodes and edges
            nodes = extracted_data.get("nodes", [])
            edges = extracted_data.get("edges", [])
            
            for node in nodes:
                node["source_file"] = filename
                # Transform name to id if needed (for consistency with SQL/JSON extraction)
                if "name" in node and "id" not in node:
                    node["id"] = node["name"]
                # Ensure id field exists
                if "id" not in node:
                    logger.warning(f"Node missing 'id' field: {node}")
                    node["id"] = f"unknown_{len(all_nodes)}"
            
            for edge in edges:
                edge["source_file"] = filename
                # Ensure type field exists
                if "type" not in edge or not edge["type"]:
                    edge["type"] = "relationship"
                # Transform source/target to from/to if needed (for consistency)
                if "source" in edge and "from" not in edge:
                    edge["from"] = edge.pop("source")
                if "target" in edge and "to" not in edge:
                    edge["to"] = edge.pop("target")
                # Ensure from/to fields exist
                if "from" not in edge:
                    logger.warning(f"Edge missing 'from' field: {edge}")
                if "to" not in edge:
                    logger.warning(f"Edge missing 'to' field: {edge}")
            
            all_nodes.extend(nodes)
            all_edges.extend(edges)
            all_metadata.append(extracted_data.get("metadata", {}))
            
            logger.info(f"[VISION] Extracted {len(nodes)} nodes, {len(edges)} edges from {filename}")
            
        except Exception as e:
            logger.error(f"[VISION] Error processing {filename}: {str(e)}")
            import traceback
            logger.error(f"[VISION] Traceback: {traceback.format_exc()}")
            logger.error(f"[VISION] ⚠️ Skipping {filename} - no data extracted")
            continue
    
    # Return structured result
    return {
        "nodes": all_nodes,
        "edges": all_edges,
        "metadata": {
            "total_images": len(image_files),
            "extraction_method": "vision_model",
            "model_used": model_name,
            "individual_metadata": all_metadata
        }
    }


async def call_anthropic_vision_api(
    image_files: Dict[str, bytes],
    api_key: str,
    max_tokens: int,
    temperature: float
) -> Dict[str, Any]:
    """
    Call Anthropic API directly for vision (fallback option)
    """
    endpoint_url = "https://api.anthropic.com/v1/messages"
    prompt = create_vision_prompt()
    
    all_nodes = []
    all_edges = []
    all_metadata = []
    
    for filename, image_bytes in image_files.items():
        logger.info(f"[VISION] Processing: {filename}")
        
        image_base64 = base64.b64encode(image_bytes).decode('utf-8')
        
        if filename.lower().endswith('.jpg') or filename.lower().endswith('.jpeg'):
            media_type = "image/jpeg"
        elif filename.lower().endswith('.png'):
            media_type = "image/png"
        else:
            media_type = "image/png"
        
        payload = {
            "model": "claude-3-5-sonnet-20241022",
            "messages": [
                {
                    "role": "user",
                    "content": [
                        {
                            "type": "image",
                            "source": {
                                "type": "base64",
                                "media_type": media_type,
                                "data": image_base64
                            }
                        },
                        {
                            "type": "text",
                            "text": prompt
                        }
                    ]
                }
            ],
            "max_tokens": max_tokens,
            "temperature": temperature
        }
        
        headers = {
            "x-api-key": api_key,
            "Content-Type": "application/json",
            "anthropic-version": "2023-06-01"
        }
        
        try:
            response = requests.post(endpoint_url, headers=headers, json=payload, timeout=600)  # 10 minutes for long AI model responses
            
            if response.status_code != 200:
                logger.error(f"[VISION] Anthropic API failed: {response.text[:500]}")
                continue
            
            result = response.json()
            generated_text = result["content"][0]["text"]
            
            # Parse JSON from response with retry on failure
            try:
                extracted_data = parse_json_from_response(generated_text)
            except Exception as json_error:
                logger.error(f"[VISION] JSON parsing failed for {filename}: {json_error}")
                logger.info(f"[VISION] Retrying with simplified prompt...")
                
                # Retry with simpler prompt
                simple_prompt = """Extract ONLY table names and basic relationships from this diagram.

Return minimal JSON:

{
  "nodes": [{"name": "TableName1", "type": "table"}],
  "edges": [{"from": "TableName1", "to": "TableName2", "type": "foreign_key"}]
}

Keep it simple. Ensure valid JSON!"""
                
                try:
                    payload_retry = {
                        "model": "claude-3-5-sonnet-20241022",
                        "messages": [
                            {
                                "role": "user",
                                "content": [
                                    {
                                        "type": "image",
                                        "source": {
                                            "type": "base64",
                                            "media_type": media_type,
                                            "data": image_base64
                                        }
                                    },
                                    {
                                        "type": "text",
                                        "text": simple_prompt
                                    }
                                ]
                            }
                        ],
                        "max_tokens": 8000,
                        "temperature": temperature
                    }
                    
                    response_retry = requests.post(endpoint_url, headers=headers, json=payload_retry, timeout=600)
                    result_retry = response_retry.json()
                    generated_text_retry = result_retry["content"][0]["text"]
                    
                    extracted_data = parse_json_from_response(generated_text_retry)
                    logger.info(f"[VISION] ✅ Retry succeeded with simplified prompt")
                except Exception as retry_error:
                    logger.error(f"[VISION] Retry also failed: {retry_error}")
                    raise
            
            nodes = extracted_data.get("nodes", [])
            edges = extracted_data.get("edges", [])
            
            for node in nodes:
                node["source_file"] = filename
                # Transform name to id if needed (for consistency with SQL/JSON extraction)
                if "name" in node and "id" not in node:
                    node["id"] = node["name"]
                # Ensure id field exists
                if "id" not in node:
                    logger.warning(f"Node missing 'id' field: {node}")
                    node["id"] = f"unknown_{len(all_nodes)}"
            for edge in edges:
                edge["source_file"] = filename
                # Ensure type field exists
                if "type" not in edge or not edge["type"]:
                    edge["type"] = "relationship"
                # Transform source/target to from/to if needed (for consistency)
                if "source" in edge and "from" not in edge:
                    edge["from"] = edge.pop("source")
                if "target" in edge and "to" not in edge:
                    edge["to"] = edge.pop("target")
                # Ensure from/to fields exist
                if "from" not in edge:
                    logger.warning(f"Edge missing 'from' field: {edge}")
                if "to" not in edge:
                    logger.warning(f"Edge missing 'to' field: {edge}")
            
            all_nodes.extend(nodes)
            all_edges.extend(edges)
            all_metadata.append(extracted_data.get("metadata", {}))
            
            logger.info(f"[VISION] Extracted {len(nodes)} nodes, {len(edges)} edges")
            
        except Exception as e:
            logger.error(f"[VISION] Error: {str(e)}")
            logger.error(f"[VISION] ⚠️ Skipping {filename} - no data extracted")
            continue
    
    return {
        "nodes": all_nodes,
        "edges": all_edges,
        "metadata": {
            "total_images": len(image_files),
            "extraction_method": "anthropic_vision",
            "individual_metadata": all_metadata
        }
    }


def parse_json_from_response(text: str) -> Dict[str, Any]:
    """
    Parse JSON from model response, handling markdown code blocks
    
    Args:
        text: Response text from model
        
    Returns:
        Parsed JSON object
    """
    original_text = text
    logger.info(f"[VISION] Parsing response. Length: {len(text)} chars")
    
    # Remove markdown code blocks if present
    text = text.strip()
    if text.startswith("```json"):
        text = text[7:]
        logger.info("[VISION] Removed ```json prefix")
    if text.startswith("```"):
        text = text[3:]
        logger.info("[VISION] Removed ``` prefix")
    if text.endswith("```"):
        text = text[:-3]
        logger.info("[VISION] Removed ``` suffix")
    
    text = text.strip()
    
    try:
        parsed = json.loads(text)
        logger.info(f"[VISION] Successfully parsed JSON. Top-level keys: {list(parsed.keys())}")
        return parsed
    except json.JSONDecodeError as e:
        logger.error(f"[VISION] JSON parse error: {str(e)}")
        logger.error(f"[VISION] Error at position: {e.pos}")
        logger.error(f"[VISION] Cleaned text preview (first 1000 chars): {text[:1000]}")
        
        # Attempt JSON repair strategies
        logger.info("[VISION] Attempting JSON repair strategies...")
        
        # Strategy 1: Truncate at error position and try to close JSON properly
        try:
            if e.pos and e.pos > 0:
                truncated = text[:e.pos]
                
                # Count open braces/brackets
                open_braces = truncated.count('{') - truncated.count('}')
                open_brackets = truncated.count('[') - truncated.count(']')
                
                # Try to close them
                repaired = truncated
                if '"' in truncated and truncated.count('"') % 2 != 0:
                    repaired += '"'  # Close unterminated string
                repaired += ']' * open_brackets  # Close arrays
                repaired += '}' * open_braces    # Close objects
                
                logger.info(f"[VISION] Trying repaired JSON (truncated at error, closed {open_braces} braces, {open_brackets} brackets)")
                parsed = json.loads(repaired)
                logger.info(f"[VISION] ✅ Successfully parsed after repair! Keys: {list(parsed.keys())}")
                return parsed
        except:
            pass
        
        # Strategy 2: Try to find valid JSON array of nodes
        try:
            nodes_match = re.search(r'"nodes"\s*:\s*(\[[\s\S]*?\])\s*,', text, re.DOTALL)
            edges_match = re.search(r'"edges"\s*:\s*(\[[\s\S]*?\])\s*[,}]', text, re.DOTALL)
            
            if nodes_match or edges_match:
                nodes_json = nodes_match.group(1) if nodes_match else '[]'
                edges_json = edges_match.group(1) if edges_match else '[]'
                
                repaired = f'{{"nodes": {nodes_json}, "edges": {edges_json}}}'
                logger.info(f"[VISION] Trying extracted nodes/edges arrays")
                parsed = json.loads(repaired)
                logger.info(f"[VISION] ✅ Successfully parsed extracted arrays! {len(parsed.get('nodes', []))} nodes, {len(parsed.get('edges', []))} edges")
                return parsed
        except Exception as repair_error:
            logger.error(f"[VISION] Repair strategy 2 failed: {repair_error}")
        
        # Strategy 3: Last resort - return partial data if we can find any
        logger.error(f"[VISION] All repair strategies failed")
        logger.error(f"[VISION] Original text preview (first 2000 chars): {original_text[:2000]}")
        raise Exception(f"Model returned invalid JSON: {str(e)}")


def validate_extraction(data: Dict[str, Any]) -> bool:
    """
    Validate extracted data has required fields
    
    Args:
        data: Extracted data dictionary
        
    Returns:
        True if valid, False otherwise
    """
    logger.info(f"[VISION] Validating extraction. Data keys: {list(data.keys())}")
    
    required_fields = ["nodes", "edges"]
    
    if not all(field in data for field in required_fields):
        logger.warning(f"[VISION] Missing required fields. Has: {list(data.keys())}, Needs: {required_fields}")
        return False
    
    if not isinstance(data["nodes"], list):
        logger.warning(f"[VISION] 'nodes' is not a list. Type: {type(data['nodes'])}")
        return False
    
    if not isinstance(data["edges"], list):
        logger.warning(f"[VISION] 'edges' is not a list. Type: {type(data['edges'])}")
        return False
    
    logger.info(f"[VISION] Found {len(data['nodes'])} nodes and {len(data['edges'])} edges")
    
    # Validate node structure
    for idx, node in enumerate(data["nodes"]):
        if "name" not in node or "type" not in node:
            logger.warning(f"[VISION] Invalid node structure at index {idx}: {node}")
            return False
    
    # Validate edge structure
    for idx, edge in enumerate(data["edges"]):
        if "source" not in edge or "target" not in edge:
            logger.warning(f"[VISION] Invalid edge structure at index {idx}: {edge}")
            return False
    
    logger.info("[VISION] Validation passed!")
    return True


# Main extraction function is now call_model_endpoint_vision()
# It follows the same pattern as sql_extractor.py and json_extractor.py

