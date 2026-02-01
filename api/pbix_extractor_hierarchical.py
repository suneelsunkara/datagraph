"""
Hierarchical Power BI Dependency Extractor
Multi-pass extraction for large Power BI files following the SQL hierarchical pattern

Features:
- Smart chunking by report sections
- Parallel processing with rate limiting
- Automatic retry on rate limit errors  
- Follows exact same pattern as sql_extractor_hierarchical.py
- AI-first metadata extraction (columns, measures, expressions, data types)

Note: While optimized for Power BI, the AI-first architecture may work with
other BI tools (Tableau, Looker, Qlik) that export to JSON/XML formats.
"""

import json
import re
import asyncio
import requests
import time
from typing import Dict, List, Any, Tuple

# Import shared configuration from SQL hierarchical extractor
MAX_CONCURRENT_API_CALLS = 12
MAX_RETRIES = 3
RETRY_BASE_BACKOFF = 2
RETRY_MAX_BACKOFF = 60


async def call_model_with_retry(
    model_url: str,
    prompt: str,
    api_token: str,
    max_tokens: int = 4000,
    max_retries: int = MAX_RETRIES
) -> Dict[str, Any]:
    """
    Call model with automatic retry on rate limit errors.
    Identical to SQL hierarchical pattern.
    """
    from .model_adapter import detect_provider, format_request, get_headers, parse_response
    
    provider = detect_provider("Unknown", model_url)
    payload = format_request(provider, prompt, max_tokens, temperature=0.1, model_name="hierarchical")
    headers = get_headers(provider, api_token)
    
    last_error = None
    
    for attempt in range(max_retries):
        try:
            response = requests.post(
                model_url,
                headers=headers,
                json=payload,
                timeout=600
            )
            
            if response.status_code == 200:
                result = response.json()
                generated_text = parse_response(provider, result)
                
                try:
                    if isinstance(generated_text, str):
                        json_match = re.search(r'\{[\s\S]*\}', generated_text)
                        if json_match:
                            return json.loads(json_match.group(0))
                    return generated_text if isinstance(generated_text, dict) else {}
                except:
                    return {}
            
            elif response.status_code == 429:
                backoff = min(RETRY_BASE_BACKOFF * (2 ** attempt), RETRY_MAX_BACKOFF)
                print(f"[PBIX HIERARCHICAL] Rate limit hit (429), retrying in {backoff}s... (attempt {attempt + 1}/{max_retries})")
                await asyncio.sleep(backoff)
                last_error = f"Rate limit exceeded (429)"
                continue
            
            else:
                error_text = response.text[:200]
                print(f"[PBIX HIERARCHICAL] API error {response.status_code}: {error_text}")
                last_error = f"HTTP {response.status_code}: {error_text}"
                
                if attempt < max_retries - 1:
                    backoff = min(RETRY_BASE_BACKOFF * (2 ** attempt), RETRY_MAX_BACKOFF)
                    print(f"[PBIX HIERARCHICAL] Retrying in {backoff}s...")
                    await asyncio.sleep(backoff)
                else:
                    break
                    
        except requests.exceptions.Timeout:
            print(f"[PBIX HIERARCHICAL] Request timeout (attempt {attempt + 1}/{max_retries})")
            last_error = "Request timeout"
            if attempt < max_retries - 1:
                await asyncio.sleep(RETRY_BASE_BACKOFF * (2 ** attempt))
        except Exception as e:
            print(f"[PBIX HIERARCHICAL] Unexpected error: {e}")
            last_error = str(e)
            break
    
    raise Exception(f"Failed after {max_retries} attempts: {last_error}")


def smart_chunk_powerbi_sections(sections: List[Dict], max_chunk_size: int = 80000) -> List[Dict[str, Any]]:
    """
    Chunk Power BI sections intelligently.
    Similar to SQL chunking but for report sections.
    
    Args:
        sections: List of Power BI report sections
        max_chunk_size: Maximum characters per chunk
        
    Returns:
        List of chunks with metadata
    """
    chunks = []
    current_chunk = []
    current_size = 0
    
    for idx, section in enumerate(sections):
        section_json = json.dumps(section, indent=2)
        section_size = len(section_json)
        
        # If single section is too large, include it alone
        if section_size > max_chunk_size:
            if current_chunk:
                chunks.append({
                    "sections": current_chunk,
                    "size": current_size,
                    "section_indices": list(range(len(chunks) * 10, len(chunks) * 10 + len(current_chunk)))
                })
                current_chunk = []
                current_size = 0
            
            chunks.append({
                "sections": [section],
                "size": section_size,
                "section_indices": [idx],
                "oversized": True
            })
            continue
        
        # Check if adding this section exceeds limit
        if current_size + section_size > max_chunk_size and current_chunk:
            # Save current chunk
            chunks.append({
                "sections": current_chunk,
                "size": current_size,
                "section_indices": list(range(len(chunks) * 10, len(chunks) * 10 + len(current_chunk)))
            })
            current_chunk = []
            current_size = 0
        
        # Add section to current chunk
        current_chunk.append(section)
        current_size += section_size
    
    # Add final chunk
    if current_chunk:
        chunks.append({
            "sections": current_chunk,
            "size": current_size,
            "section_indices": list(range(len(chunks) * 10, len(chunks) * 10 + len(current_chunk)))
        })
    
    return chunks


async def pass1_discover_powerbi_objects(
    chunks: List[Dict[str, Any]],
    model_url: str,
    api_token: str,
    progress_callback=None
) -> List[Dict[str, Any]]:
    """
    Pass 1: Discover all Power BI objects (pages, visuals, measures, etc.)
    """
    pass1_prompt_template = """Extract Power BI objects WITH SCHEMA DETAILS from these report sections.

**CRITICAL: Extract schema information from the 'query' and 'dataTransforms' fields!**

For each visualContainer, parse:
1. **query.Commands[].SemanticQueryDataShapeCommand.Query.Select[]**: Column/Measure definitions
2. **dataTransforms.selects[]**: Detailed metadata (displayName, type, format, expr)
3. **query.Commands[].SemanticQueryDataShapeCommand.Query.From[]**: Table references

Extract:
- **Pages** (sections): name, displayName
- **Visuals** (visualContainers): 
  - visualType, title
  - **Schema**: All columns/measures used (from query.Select and dataTransforms.selects)
- **Tables** (From clause entities): Entity names
- **Columns**: 
  - displayName, queryName
  - type/underlyingType (integer, text, decimal, date, etc.)
  - DataCategory (City, Country, etc.)
- **Measures**: 
  - displayName, queryName
  - DAX expression (from expr field)
  - format (currency, percentage, etc.)
  - type information

**Example from query field:**
"Select": [
  {{"Column": {{"Expression": {{"SourceRef": {{"Source": "d"}}}}, "Property": "Mon"}}, "Name": "select"}},
  {{"Measure": {{"Expression": {{"SourceRef": {{"Source": "i1"}}}}, "Property": "Total Invoice"}}, "Name": "select2"}}
]

**Example from dataTransforms.selects:**
{{
  "displayName": "Total Invoice",
  "format": "\\\\$#,0.00",
  "queryName": "select2",
  "type": {{"underlyingType": 258}},
  "expr": {{"Measure": {{"Expression": {{"SourceRef": {{"Entity": "Invoice Line Item"}}}}, "Property": "Total Invoice"}}}}
}}

Return JSON with schema embedded in nodes (DO NOT create separate column nodes):
{{
  "nodes": [
    {{"id": "Page.Overview", "type": "page", "name": "Spend Overview", "confidence": 0.98}},
    {{
      "id": "Visual.LineChart1", 
      "type": "visual", 
      "visualType": "lineChart",
      "title": "Total Invoice by Month and Category",
      "columns": [
        {{"name": "Mon", "table": "Date", "dataType": "text", "role": "Category"}},
        {{"name": "Category", "table": "Item", "dataType": "text", "role": "Series"}}
      ],
      "measures": [
        {{"name": "Total Invoice", "table": "Invoice Line Item"}}
      ],
      "confidence": 0.95
    }},
    {{"id": "Table.Date", "type": "table", "name": "Date", "confidence": 0.98}},
    {{"id": "Table.Item", "type": "table", "name": "Item", "confidence": 0.98}},
    {{"id": "Table.InvoiceLineItem", "type": "table", "name": "Invoice Line Item", "confidence": 0.98}},
    {{
      "id": "Measure.TotalInvoice", 
      "type": "measure", 
      "name": "Total Invoice",
      "table": "Invoice Line Item",
      "dataType": "decimal",
      "format": "$#,0.00",
      "expression": "SUM('Invoice Line Item'[Amount])",
      "columns": [
        {{"name": "Amount", "table": "Invoice Line Item", "dataType": "decimal"}}
      ],
      "confidence": 0.95
    }}
  ]
}}

**IMPORTANT**: 
- DO NOT create separate column nodes (no "type": "column")
- Store columns as properties within Visual/Measure nodes
- Columns will be displayed in the Object Details panel in the UI

Power BI Sections (parse the 'query' and 'dataTransforms' JSON strings):
"""

    semaphore = asyncio.Semaphore(MAX_CONCURRENT_API_CALLS)
    processed_count = 0
    
    async def process_chunk_safe(chunk: Dict[str, Any]) -> List[Dict[str, Any]]:
        nonlocal processed_count
        async with semaphore:
            try:
                sections_json = json.dumps(chunk["sections"], indent=2)
                prompt = pass1_prompt_template + sections_json
                
                result = await call_model_with_retry(
                    model_url,
                    prompt,
                    api_token,
                    max_tokens=16000  # Large for Power BI objects
                )
                
                processed_count += 1
                if progress_callback:
                    progress = int((processed_count / len(chunks)) * 50)  # Pass 1 = 0-50%
                    progress_callback(progress, f"Pass 1: Discovered objects from {processed_count}/{len(chunks)} chunks")
                
                return result.get("nodes", [])
            except Exception as e:
                print(f"[PBIX PASS1] Error processing chunk: {e}")
                return []
    
    # Process all chunks in parallel
    tasks = [process_chunk_safe(chunk) for chunk in chunks]
    results = await asyncio.gather(*tasks)
    
    # Merge all nodes
    all_nodes = []
    seen_ids = set()
    for nodes in results:
        for node in nodes:
            node_id = node.get("id")
            if node_id and node_id not in seen_ids:
                all_nodes.append(node)
                seen_ids.add(node_id)
    
    print(f"[PBIX PASS1] Discovered {len(all_nodes)} unique objects")
    return all_nodes


async def pass2_extract_dependencies(
    chunks: List[Dict[str, Any]],
    known_objects: List[Dict[str, Any]],
    model_url: str,
    api_token: str,
    progress_callback=None
) -> Dict[str, Any]:
    """
    Pass 2: Extract dependencies between known objects
    """
    object_catalog = [f"- {obj.get('id')} ({obj.get('type')})" for obj in known_objects[:100]]
    catalog_text = "\n".join(object_catalog)
    
    pass2_prompt = f"""Extract Power BI dependencies from these sections using SCHEMA information.

KNOWN OBJECTS:
{catalog_text}

**CRITICAL: Parse 'query' and 'dataTransforms' to extract dependencies!**

From each visualContainer:
1. **Visual → Columns/Measures**: Parse `dataTransforms.selects[]` to find what the visual uses
2. **Measure → Columns**: Parse `expr.Measure` expressions to find column references  
3. **Column → Table**: Parse `expr.Column.Expression.SourceRef.Entity` to find parent table
4. **Page → Visuals**: Parse `visualContainers[]` array in each section

**Example parsing:**
```
"selects": [
  {{
    "displayName": "Mon",
    "queryName": "select",
    "roles": {{"Category": true}},
    "expr": {{"Column": {{"Expression": {{"SourceRef": {{"Entity": "Date"}}}}, "Property": "Mon"}}}}
  }},
  {{
    "displayName": "Total Invoice",
    "queryName": "select2",
    "roles": {{"Y": true}},
    "expr": {{"Measure": {{"Expression": {{"SourceRef": {{"Entity": "Invoice Line Item"}}}}, "Property": "Total Invoice"}}}}
  }}
]
```

This tells us:
- Visual uses Column "Date.Mon" from Table "Date" → Store in Visual.columns[], Create edge: Visual → Table.Date
- Visual uses Measure "Total Invoice" → Create edge: Visual → Measure.TotalInvoice
- Measure uses Column "Amount" from Table "Invoice Line Item" → Store in Measure.columns[], Create edge: Measure → Table.InvoiceLineItem

**Dependency Types (DO NOT create column nodes or column edges):**
- page_contains_visual: Page → Visual
- visual_uses_table: Visual → Table (when visual uses columns from that table)
- visual_uses_measure: Visual → Measure
- measure_uses_table: Measure → Table (when measure uses columns from that table)
- measure_uses_measure: Measure → Measure (calculated measure)
- table_relationship: Table ↔ Table (FK relationships from data model)

**IMPORTANT**: 
- Column information is stored WITHIN the Visual/Measure node (in "columns" property)
- Create edges to TABLES (not individual columns)
- One edge per table used, even if multiple columns from that table

Return JSON with table-level dependencies:
{{{{
  "edges": [
    {{{{"from": "Page.SpendOverview", "to": "Visual.LineChart1", "type": "page_contains_visual", "confidence": 0.98}}}},
    {{{{"from": "Visual.LineChart1", "to": "Table.Date", "type": "visual_uses_table", "confidence": 0.97}}}},
    {{{{"from": "Visual.LineChart1", "to": "Table.Item", "type": "visual_uses_table", "confidence": 0.97}}}},
    {{{{"from": "Visual.LineChart1", "to": "Measure.TotalInvoice", "type": "visual_uses_measure", "confidence": 0.95}}}},
    {{{{"from": "Measure.TotalInvoice", "to": "Table.InvoiceLineItem", "type": "measure_uses_table", "confidence": 0.99}}}}
  ]
}}}}

Power BI Sections (parse the 'query' and 'dataTransforms' JSON strings):
"""
    
    semaphore = asyncio.Semaphore(MAX_CONCURRENT_API_CALLS)
    processed_count = 0
    
    async def process_chunk_safe(chunk: Dict[str, Any]) -> List[Dict[str, Any]]:
        nonlocal processed_count
        async with semaphore:
            try:
                sections_json = json.dumps(chunk["sections"], indent=2)
                prompt = pass2_prompt + sections_json
                
                result = await call_model_with_retry(
                    model_url,
                    prompt,
                    api_token,
                    max_tokens=16000
                )
                
                processed_count += 1
                if progress_callback:
                    progress = 50 + int((processed_count / len(chunks)) * 40)  # Pass 2 = 50-90%
                    progress_callback(progress, f"Pass 2: Extracted dependencies from {processed_count}/{len(chunks)} chunks")
                
                return result.get("edges", [])
            except Exception as e:
                print(f"[PBIX PASS2] Error processing chunk: {e}")
                return []
    
    tasks = [process_chunk_safe(chunk) for chunk in chunks]
    results = await asyncio.gather(*tasks)
    
    # Merge edges
    all_edges = []
    seen_edges = set()
    for edges in results:
        for edge in edges:
            edge_key = (edge.get("from"), edge.get("to"), edge.get("type"))
            if edge_key not in seen_edges:
                all_edges.append(edge)
                seen_edges.add(edge_key)
    
    print(f"[PBIX PASS2] Extracted {len(all_edges)} unique dependencies")
    
    return {"edges": all_edges}


async def hierarchical_powerbi_extraction(
    json_content: str,
    model_url: str,
    api_token: str,
    progress_callback=None
) -> Dict[str, Any]:
    """
    Main entry point for hierarchical Power BI extraction.
    Follows exact same pattern as SQL hierarchical extraction.
    """
    try:
        print(f"[PBIX HIERARCHICAL] Starting extraction")
        
        # Parse JSON
        powerbi_data = json.loads(json_content)
        sections = powerbi_data.get("sections", [])
        
        if not sections:
            print(f"[PBIX HIERARCHICAL] ⚠️ No sections found, treating as single chunk")
            sections = [powerbi_data]
        
        print(f"[PBIX HIERARCHICAL] Found {len(sections)} sections")
        
        # Chunk sections
        chunks = smart_chunk_powerbi_sections(sections)
        print(f"[PBIX HIERARCHICAL] Created {len(chunks)} chunks")
        
        # Pass 1: Discover objects
        if progress_callback:
            progress_callback(5, "Pass 1: Discovering Power BI objects...")
        
        discovered_objects = await pass1_discover_powerbi_objects(
            chunks,
            model_url,
            api_token,
            progress_callback
        )
        
        # Pass 2: Extract dependencies  
        if progress_callback:
            progress_callback(50, "Pass 2: Extracting dependencies...")
        
        dependencies_result = await pass2_extract_dependencies(
            chunks,
            discovered_objects,
            model_url,
            api_token,
            progress_callback
        )
        
        # Pass 3: Merge and validate
        if progress_callback:
            progress_callback(90, "Pass 3: Merging and validating...")
        
        # Calculate overall confidence from model's individual scores (no hardcoded fallbacks!)
        node_confidences = [n["confidence"] for n in discovered_objects if isinstance(n, dict) and "confidence" in n]
        edge_confidences = [e["confidence"] for e in dependencies_result.get("edges", []) if isinstance(e, dict) and "confidence" in e]
        all_confidences = node_confidences + edge_confidences
        
        if all_confidences:
            overall_confidence = sum(all_confidences) / len(all_confidences)
        else:
            # Model didn't provide ANY confidence scores
            print(f"[PBIX] WARNING: No confidence scores from model!")
            overall_confidence = 0.50  # Low score to flag model didn't follow instructions
        
        print(f"[PBIX] Calculated confidence from {len(all_confidences)} model scores: {overall_confidence:.2f}")
        
        final_result = {
            "nodes": discovered_objects,
            "edges": dependencies_result.get("edges", []),
            "confidence": overall_confidence,  # Use model's confidence, not hardcoded
            "metadata": {
                "extraction_method": "hierarchical_powerbi",
                "total_sections": len(sections),
                "chunks": len(chunks),
                "objects_discovered": len(discovered_objects),
                "dependencies_found": len(dependencies_result.get("edges", []))
            }
        }
        
        if progress_callback:
            progress_callback(100, "✓ Extraction complete")
        
        print(f"[PBIX HIERARCHICAL] ✓ Complete: {len(discovered_objects)} objects, {len(final_result['edges'])} dependencies")
        
        return final_result
        
    except Exception as e:
        print(f"[PBIX HIERARCHICAL] ❌ Extraction failed: {e}")
        import traceback
        traceback.print_exc()
        raise

