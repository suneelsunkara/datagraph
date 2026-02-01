"""
JSON/Power BI Dependency Extractor
Uses AI models to extract dependencies from Power BI and other JSON-based sources
"""

import json
import requests
from typing import Dict, List, Any
from pathlib import Path


# Instruction for extracting dependencies from Power BI JSON
POWERBI_EXTRACTION_INSTRUCTION = """Extract ALL data objects and their dependencies from the provided Power BI JSON metadata.

**Power BI Object Types to Identify:**
- Reports: Power BI report files (.pbix)
- Dashboards: Collections of visualizations
- Datasets: Data models with tables and relationships
- Dataflows: ETL processes that transform data
- Tables: Tables within datasets
- Columns: Columns within tables
- Measures: DAX calculations and metrics
- Relationships: Foreign key relationships between tables
- Data Sources: External data connections (SQL Server, Azure, Excel, etc.)
- Queries: M/Power Query transformations
- Visuals: Charts, tables, and other visualizations
- Pages: Report pages containing visuals

**Dependency Types to Detect:**
- report_uses_dataset: Report consumes data from dataset
- dashboard_uses_report: Dashboard contains tiles from report
- dataset_uses_dataflow: Dataset pulls data from dataflow
- table_in_dataset: Table belongs to dataset
- column_in_table: Column belongs to table
- measure_uses_column: Measure (DAX calculation) references column
- measure_uses_measure: Measure references another measure
- relationship: Foreign key relationship between two tables
- visual_uses_measure: Visualization uses measure/calculated field
- visual_uses_column: Visualization uses column
- query_uses_source: Power Query references data source
- table_uses_source: Table pulls from data source
- dataflow_uses_source: Dataflow connects to external source
- page_contains_visual: Report page contains visualization
- calculated_column: Column defined by DAX expression
- calculated_table: Table defined by DAX expression

**Output Format:**
JSON object with:
1. "nodes": Array of objects with:
   - id: Unique identifier (e.g., "Dataset.Sales", "Report.SalesDashboard", "Table.Customers")
   - type: Object type (report, dataset, table, column, measure, visual, etc.)
   - source_file: Which JSON file contains this object
   - confidence: Float 0.0-1.0 indicating certainty
   - **IMPORTANT - Include metadata for ALL objects:**
     * columns: Array of column objects [{name, dataType}] for tables
     * expression: DAX formula string for measures and calculated columns (REQUIRED for measures)
     * display_name: Human-readable name
     * description: Object description if available
     * data_source_type: For data sources (SQL Server, Azure, Excel, Web, etc.)
     * data_type: For columns (int64, decimal, string, date, boolean, etc.)
     * is_hidden: Boolean for visibility
     * format_string: For columns/measures display format

2. "edges": Array of dependencies with:
   - from: Source object ID (who depends)
   - to: Target object ID (what is depended on)
   - type: Dependency type (from list above)
   - confidence: Float 0.0-1.0 indicating certainty

3. "confidence": Overall extraction confidence as float 0.0-1.0

4. "metadata": Optional metadata about the Power BI model

**Confidence Scoring Guidelines:**
- High confidence (0.9-1.0): Explicit relationships from metadata (e.g., dataset ID references, table relationships)
- Medium confidence (0.7-0.9): Inferred relationships (e.g., DAX expressions referencing columns)
- Low confidence (0.5-0.7): Ambiguous relationships (e.g., dynamic references, complex DAX)

**CRITICAL - Power BI Specific Patterns:**

1. **Dataset Structure:**
   - Look for "tables" array in dataset
   - Extract table names, columns, measures
   - Identify relationships in "relationships" array

2. **DAX Expressions:**
   - Parse DAX formulas in measures and calculated columns
   - Extract table and column references
   - Handle CALCULATE, SUMX, RELATED, and other DAX functions

3. **Data Sources:**
   - Identify connection strings and source types
   - Map tables to their source connections
   - Track dataflow dependencies

4. **Report Structure:**
   - Extract pages and visuals
   - Map visuals to fields (columns/measures)
   - Identify drill-through and bookmark dependencies

5. **Power Query (M) Code:**
   - Parse M expressions for data transformations
   - Identify source references
   - Track merge/append operations

**Example Power BI JSON Structure:**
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
      },
      {
        "name": "Customers",
        "columns": [
          {"name": "CustomerID", "dataType": "int64"}
        ]
      }
    ],
    "relationships": [
      {
        "name": "Sales_Customers",
        "fromTable": "Sales",
        "fromColumn": "CustomerID",
        "toTable": "Customers",
        "toColumn": "CustomerID"
      }
    ]
  },
  "pages": [
    {
      "name": "Overview",
      "visuals": [
        {
          "type": "card",
          "fields": ["TotalSales"]
        }
      ]
    }
  ]
}
```

**Expected Output for Above Example:**
```json
{
  "nodes": [
    {"id": "Dataset.SalesAnalytics", "type": "dataset", "source_file": "sales.json", "confidence": 0.98},
    {"id": "Table.Sales", "type": "table", "source_file": "sales.json", "confidence": 0.98},
    {"id": "Table.Customers", "type": "table", "source_file": "sales.json", "confidence": 0.98},
    {"id": "Column.Sales.OrderID", "type": "column", "source_file": "sales.json", "confidence": 0.98},
    {"id": "Column.Sales.Amount", "type": "column", "source_file": "sales.json", "confidence": 0.98},
    {"id": "Measure.TotalSales", "type": "measure", "source_file": "sales.json", "confidence": 0.95, "expression": "SUM(Sales[Amount])"},
    {"id": "Visual.Card1", "type": "visual", "source_file": "sales.json", "confidence": 0.92}
  ],
  "edges": [
    {"from": "Table.Sales", "to": "Dataset.SalesAnalytics", "type": "table_in_dataset", "confidence": 0.98},
    {"from": "Column.Sales.Amount", "to": "Table.Sales", "type": "column_in_table", "confidence": 0.98},
    {"from": "Measure.TotalSales", "to": "Column.Sales.Amount", "type": "measure_uses_column", "confidence": 0.95},
    {"from": "Table.Sales", "to": "Table.Customers", "type": "relationship", "confidence": 0.98},
    {"from": "Visual.Card1", "to": "Measure.TotalSales", "type": "visual_uses_measure", "confidence": 0.92}
  ],
  "confidence": 0.96
}
```

**METADATA EXTRACTION (Critical - Works for ALL BI Tools):**

Extract complete metadata for every object type:

1. **Tables** - Extract columns array:
   - Power BI: `{"name": "Sales", "columns": [{"name": "OrderID", "dataType": "int64"}, {"name": "Amount", "dataType": "decimal"}]}`
   - Tableau: Similar structure from workbook JSON
   - Any BI tool: Parse naturally from JSON structure
   → Extract: columns: [{name: "OrderID", dataType: "int64"}, {name: "Amount", dataType: "decimal"}]

2. **Measures** - Extract DAX/calculation expressions:
   - Power BI: `{"name": "TotalSales", "expression": "SUM(Sales[Amount])"}`
   - Tableau: `{"name": "TotalSales", "formula": "SUM([Amount])"}`
   → Extract: expression: "SUM(Sales[Amount])" or "SUM([Amount])"

3. **Columns** - Extract data types and properties:
   - `{"name": "OrderDate", "dataType": "dateTime", "isHidden": false, "formatString": "Short Date"}`
   → Extract: data_type, is_hidden, format_string

4. **Data Sources** - Extract connection details:
   - Type (SQL Server, Azure, Excel, Web, SharePoint, etc.)
   - Connection strings, database names, table references
   
**The AI model understands ALL BI tool formats (Power BI, Tableau, Looker, Qlik). Parse JSON naturally.**

**IMPORTANT INSTRUCTIONS:**
- Parse the ENTIRE JSON structure from top to bottom
- Extract ALL tables with their columns (including data types)
- Extract ALL measures with their expressions/formulas (REQUIRED)
- Extract ALL relationships between tables
- Pay attention to nested objects and arrays
- Parse DAX/calculation expressions to find column/table references
- Create both node entries AND dependency edges
- Include confidence scores for ALL nodes and edges
- Include metadata (columns, expressions, data types) in node objects
- Overall confidence should reflect JSON parsing certainty (usually high for JSON)
"""


def format_json_for_model(json_files: Dict[str, str]) -> str:
    """
    Format JSON files for model input
    
    Args:
        json_files: Dict of {filename: json_content_as_string}
    
    Returns:
        Formatted string for model prompt
    """
    if not json_files:
        return ""
    
    formatted_output = "[POWER_BI_JSON]\n\n"
    
    for filename, content in json_files.items():
        formatted_output += f"-- File: {filename}\n"
        
        # Try to parse and pretty-print JSON for better readability
        try:
            json_obj = json.loads(content)
            formatted_output += json.dumps(json_obj, indent=2)
        except json.JSONDecodeError:
            # If parsing fails, use raw content
            formatted_output += content
        
        formatted_output += "\n\n"
    
    return formatted_output.strip()


def create_powerbi_prompt(json_files: Dict[str, str]) -> str:
    """
    Create prompt for Power BI JSON dependency extraction
    
    Args:
        json_files: Dict of {filename: content}
    
    Returns:
        Complete prompt for the model
    """
    input_json = format_json_for_model(json_files)
    
    # Count files
    file_count = len(json_files)
    
    # Example output format
    example_output = """{
  "nodes": [
    {"id": "Dataset.SalesAnalytics", "type": "dataset", "source_file": "model.json", "confidence": 0.98},
    {"id": "Table.Sales", "type": "table", "source_file": "model.json", "confidence": 0.98},
    {"id": "Column.Sales.Amount", "type": "column", "source_file": "model.json", "confidence": 0.98},
    {"id": "Measure.TotalRevenue", "type": "measure", "expression": "SUM(Sales[Amount])", "source_file": "model.json", "confidence": 0.95}
  ],
  "edges": [
    {"from": "Table.Sales", "to": "Dataset.SalesAnalytics", "type": "table_in_dataset", "confidence": 0.98},
    {"from": "Column.Sales.Amount", "to": "Table.Sales", "type": "column_in_table", "confidence": 0.98},
    {"from": "Measure.TotalRevenue", "to": "Column.Sales.Amount", "type": "measure_uses_column", "confidence": 0.95}
  ],
  "confidence": 0.97
}"""
    
    prompt = f"""{POWERBI_EXTRACTION_INSTRUCTION}

**Standard Output Format (IMPORTANT - Include confidence for EVERY item):**
{example_output}

**Now analyze this Power BI JSON metadata:**

{input_json}

**IMPORTANT INSTRUCTIONS:**
- The JSON above contains {file_count} file(s)
- You MUST extract ALL tables, columns, measures, and relationships
- Parse DAX expressions in measures to identify column dependencies
- Look for "tables", "columns", "measures", "relationships" arrays
- Create nodes for datasets, tables, columns, measures, visuals
- Create edges showing dependencies between these objects
- Include confidence scores for ALL nodes and edges (0.0-1.0)

**Your JSON Output (must include ALL objects and confidence for ALL nodes and edges):**
"""
    return prompt


async def call_model_endpoint(
    endpoint_url: str,
    json_files: Dict[str, str],
    api_token: str,
    max_tokens: int = 4000,
    temperature: float = 0.1,
    model_name: str = "Unknown Model"
) -> Dict[str, Any]:
    """
    Call foundation model endpoint for Power BI JSON extraction with automatic adapter
    
    Supports multiple model providers through automatic format detection.
    
    Args:
        endpoint_url: Model serving endpoint URL
        json_files: Dict of {filename: content}
        api_token: API token
        max_tokens: Max tokens to generate
        temperature: Temperature (lower = more deterministic)
        model_name: Name of the model (for provider detection)
    
    Returns:
        Parsed JSON response with nodes and edges
    """
    from .model_adapter import detect_provider, format_request, get_headers, parse_response
    
    # Create prompt for Power BI JSON
    prompt = create_powerbi_prompt(json_files)
    
    # Detect provider and format request automatically
    provider = detect_provider(model_name, endpoint_url)
    print(f"[JSON_MODEL] Detected provider: {provider.value} for endpoint: {endpoint_url[:60]}...")
    
    # Format request based on provider and model-specific constraints
    payload = format_request(provider, prompt, max_tokens, temperature, model_name=model_name)
    print(f"[JSON_MODEL] Request format: {provider.value}, prompt length: {len(prompt)} chars")
    
    # Get provider-specific headers
    headers = get_headers(provider, api_token)
    
    # Call endpoint
    response = requests.post(
        endpoint_url,
        headers=headers,
        json=payload,
        timeout=600  # 10 minutes for long AI model responses
    )
    
    print(f"[JSON_MODEL] Response status: {response.status_code}")
    
    if response.status_code != 200:
        error_text = response.text[:500]
        raise Exception(f"Model API call failed: {response.status_code} - {error_text}")
    
    # Parse response
    result = response.json()
    print(f"[JSON_MODEL] Response keys: {list(result.keys())}")
    
    # DEBUG: Log the actual response structure
    finish_reason = None
    if "choices" in result and len(result["choices"]) > 0:
        choice = result["choices"][0]
        print(f"[JSON_MODEL_DEBUG] Choice keys: {list(choice.keys())}")
        finish_reason = choice.get("finish_reason")
        if "message" in choice:
            print(f"[JSON_MODEL_DEBUG] Message keys: {list(choice['message'].keys())}")
            print(f"[JSON_MODEL_DEBUG] Message content: {choice['message'].get('content', 'NO CONTENT')[:200]}")
        if finish_reason:
            print(f"[JSON_MODEL_DEBUG] Finish reason: {finish_reason}")
    
    # Check for token limit issues
    if finish_reason == "length":
        raise Exception(
            f"⚠️ Token Limit Exceeded: Model '{model_name}' hit max_tokens limit before completing the response. "
            f"This model may not have enough capacity for your input size. "
            f"Please choose a model with a larger context window (e.g., Claude, GPT-4, or Llama 70B)."
        )
    
    # Parse response based on provider format
    generated_text = parse_response(provider, result)
    print(f"[JSON_MODEL_DEBUG] parse_response returned: {type(generated_text)}, length: {len(generated_text) if generated_text else 0}")
    
    if generated_text is None or generated_text == "":
        # Fallback to manual parsing for backward compatibility
        print(f"[JSON_MODEL] WARNING: Adapter couldn't parse response, trying fallback parsing")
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
    
    print(f"[JSON_MODEL] Generated text length: {len(generated_text)} chars")
    
    # Parse JSON from generated text
    return parse_model_output(generated_text)


def parse_model_output(generated_text: str) -> Dict[str, Any]:
    """Parse JSON output from model"""
    try:
        # Find JSON block in output
        generated_text = generated_text.strip()
        
        # Remove markdown code blocks if present
        if generated_text.startswith("```"):
            lines = generated_text.split("\n")
            # Find first line that's not markdown tag
            start_line = 1
            for i, line in enumerate(lines):
                if line.strip() and not line.strip().startswith("```"):
                    start_line = i
                    break
            # Find last ```
            end_line = len(lines) - 1
            for i in range(len(lines) - 1, -1, -1):
                if lines[i].strip() == "```":
                    end_line = i
                    break
            generated_text = "\n".join(lines[start_line:end_line])
        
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
    json_files: Dict[str, str],
    api_token: str,
    strategy: str = "ensemble"
) -> Dict[str, Any]:
    """
    Run extraction with multiple models and aggregate results
    
    Args:
        endpoint_urls: Dict of {model_name: url}
        json_files: Dict of {filename: content}
        api_token: API token
        strategy: "single" or "ensemble"
    
    Returns:
        Aggregated results with confidence scores
    """
    print(f"[JSON_EXTRACTION] Processing {len(json_files)} JSON file(s)")
    
    if strategy == "single" or len(endpoint_urls) == 1:
        # Use first model only
        model_name = list(endpoint_urls.keys())[0]
        url = endpoint_urls[model_name]
        
        print(f"[JSON_EXTRACTION] Using single model: {model_name}")
        
        result = await call_model_endpoint(url, json_files, api_token, model_name=model_name)
        
        # Check for overall confidence
        overall_confidence = result.get("confidence")
        print(f"[JSON_CONFIDENCE] Model returned overall confidence: {overall_confidence}")
        
        # If model didn't provide confidence, calculate from items or use reasonable default
        if overall_confidence is None or overall_confidence == 0:
            print(f"[JSON_CONFIDENCE] Model did not provide overall confidence, calculating...")
            all_items = result.get("nodes", []) + result.get("edges", [])
            items_with_conf = [item.get("confidence", 0) for item in all_items if "confidence" in item]
            
            if items_with_conf:
                avg_confidence = sum(items_with_conf) / len(items_with_conf)
                result["confidence"] = avg_confidence
                print(f"[JSON_CONFIDENCE] Calculated: {avg_confidence}")
            else:
                print(f"[JSON_CONFIDENCE] No confidence scores, using default 0.9")
                result["confidence"] = 0.9  # JSON parsing is usually reliable
        
        print(f"[JSON_EXTRACTION] Extracted {len(result.get('nodes', []))} nodes, {len(result.get('edges', []))} edges")
        
        return result
    
    # Ensemble: Call all models
    results = []
    for model_name, url in endpoint_urls.items():
        try:
            print(f"[JSON_EXTRACTION] Calling model: {model_name}")
            result = await call_model_endpoint(url, json_files, api_token, model_name=model_name)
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
    Confidence = votes / total_models
    """
    if not results:
        return {"nodes": [], "edges": []}
    
    if len(results) == 1:
        results[0]["confidence"] = results[0].get("confidence", 0.9)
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
            node = votes[0].copy()
            node["confidence"] = len(votes) / len(results)
            final_nodes.append(node)
    
    final_edges = []
    for (from_, to_, type_), votes in edge_votes.items():
        if len(votes) > threshold:
            edge = votes[0].copy()
            edge["confidence"] = len(votes) / len(results)
            final_edges.append(edge)
    
    # Calculate overall confidence
    total_items = len(final_nodes) + len(final_edges)
    if total_items == 0:
        overall_confidence = 0.0
    else:
        confidence_sum = sum(n.get("confidence", 0) for n in final_nodes) + \
                        sum(e.get("confidence", 0) for e in final_edges)
        overall_confidence = confidence_sum / total_items
    
    return {
        "nodes": final_nodes,
        "edges": final_edges,
        "confidence": overall_confidence,
        "models_used": len(results),
        "ensemble_strategy": "majority_voting"
    }

