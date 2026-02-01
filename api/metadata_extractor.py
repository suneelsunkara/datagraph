"""
Metadata Extractor - FALLBACK ENRICHMENT ONLY

**Primary Role:** Fallback enrichment when AI model doesn't return complete metadata

**Architecture:**
1. PRIMARY: AI model extracts nodes WITH metadata (columns, parameters, etc.)
   - AI is database-agnostic and understands ALL SQL dialects
   - Works for SQL Server, PostgreSQL, Oracle, Snowflake, MySQL, etc.
   
2. FALLBACK: This module fills gaps when AI misses metadata
   - Simple regex patterns for common cases
   - NOT meant to be comprehensive for all databases
   - Augments AI results, doesn't replace them

**Why This Approach:**
- AI model sees full SQL context and understands syntax naturally
- Adding regex patterns for every database dialect is unsustainable
- Regex can't handle complex SQL variations and edge cases
- This module should do MINIMAL work, just fill obvious gaps

This runs AFTER AI extraction to enrich nodes that are missing metadata.
"""

import re
from typing import Dict, List, Any, Optional


def extract_table_columns(sql_content: str, table_name: str) -> List[str]:
    """
    Extract column names from CREATE TABLE statement
    Supports: Regular CREATE TABLE, CREATE TABLE AS SELECT (CTAS), CREATE GLOBAL TEMPORARY TABLE, SELECT ... INTO
    
    Args:
        sql_content: Full SQL file content
        table_name: Name of the table to find (with or without schema)
        
    Returns:
        List of column names
    """
    columns = []
    
    # Handle schema-qualified names (e.g., ANALYTICS.CUSTOMER_SUMMARY -> CUSTOMER_SUMMARY)
    table_pattern = table_name.split('.')[-1] if '.' in table_name else table_name
    
    # Check for SELECT ... INTO pattern first (SQL Server temp tables)
    # Pattern: SELECT col1 AS alias1, col2, ... INTO #table FROM ...
    select_into_pattern = rf'SELECT\s+(.*?)\s+INTO\s+{re.escape(table_pattern)}\s+FROM'
    
    select_into_match = re.search(select_into_pattern, sql_content, re.IGNORECASE | re.DOTALL)
    if select_into_match:
        # Extract columns from SELECT clause
        select_clause = select_into_match.group(1)
        columns = parse_select_columns(select_clause)
        if columns:
            return columns
    
    # Check for CREATE TABLE AS SELECT (CTAS) - common in Oracle/PostgreSQL
    ctas_pattern = rf'CREATE\s+(?:GLOBAL\s+TEMPORARY\s+)?TABLE(?:\s+IF\s+NOT\s+EXISTS)?\s+(?:\w+\.)?{re.escape(table_pattern)}\s+AS\s+SELECT\s+(.*?)\s+FROM'
    
    ctas_match = re.search(ctas_pattern, sql_content, re.IGNORECASE | re.DOTALL)
    if ctas_match:
        # Extract columns from SELECT clause
        select_clause = ctas_match.group(1)
        columns = parse_select_columns(select_clause)
        if columns:
            return columns
    
    # Standard CREATE TABLE with column definitions in parentheses
    create_pattern = rf'CREATE\s+(?:GLOBAL\s+TEMPORARY\s+)?TABLE(?:\s+IF\s+NOT\s+EXISTS)?\s+(?:\w+\.)?{re.escape(table_pattern)}\s*\('
    
    match = re.search(create_pattern, sql_content, re.IGNORECASE)
    if not match:
        return columns
    
    # Find the matching closing parenthesis by counting parens
    start_pos = match.end()
    paren_count = 1
    pos = start_pos
    
    while pos < len(sql_content) and paren_count > 0:
        if sql_content[pos] == '(':
            paren_count += 1
        elif sql_content[pos] == ')':
            paren_count -= 1
        pos += 1
    
    if paren_count != 0:
        return columns
    
    table_def = sql_content[start_pos:pos-1]
    
    # Split by comma, but be careful with nested parentheses (for data types)
    lines = table_def.split('\n')
    
    for line in lines:
        line = line.strip()
        if not line or line.upper().startswith(('CONSTRAINT', 'PRIMARY KEY', 'FOREIGN KEY', 'UNIQUE', 'CHECK', 'INDEX', 'ON COMMIT')):
            continue
            
        # Extract column name (first word before space or comma)
        parts = re.split(r'\s+', line.strip(','), maxsplit=1)
        if parts:
            col_name = parts[0].strip('`"[]')  # Remove quotes/brackets
            if col_name and not col_name.upper() in ['PRIMARY', 'FOREIGN', 'UNIQUE', 'CHECK', 'CONSTRAINT', 'REFERENCES']:
                columns.append(col_name)
    
    return columns


def parse_select_columns(select_clause: str) -> List[str]:
    """
    Parse column names from SELECT clause (for CREATE TABLE AS SELECT)
    
    Args:
        select_clause: The SELECT part before FROM
        
    Returns:
        List of column names or aliases
    """
    columns = []
    
    # Split by comma, handling nested functions/subqueries
    parts = []
    current = ""
    paren_depth = 0
    
    for char in select_clause:
        if char == '(':
            paren_depth += 1
            current += char
        elif char == ')':
            paren_depth -= 1
            current += char
        elif char == ',' and paren_depth == 0:
            parts.append(current.strip())
            current = ""
        else:
            current += char
    
    if current.strip():
        parts.append(current.strip())
    
    # Extract column names or aliases from each part
    for part in parts:
        part = part.strip()
        if not part:
            continue
        
        # Check for "AS alias" or "expression alias" pattern
        # Match: "COUNT(o.order_id) as total_orders" or "SUM(amount) lifetime_value"
        as_match = re.search(r'(?:AS\s+)?(\w+)\s*$', part, re.IGNORECASE)
        if as_match:
            col_name = as_match.group(1)
            if col_name.upper() not in ['FROM', 'WHERE', 'GROUP', 'ORDER', 'HAVING', 'AS']:
                columns.append(col_name)
        else:
            # No alias, extract the last identifier
            # e.g., "c.customer_id" -> "customer_id"
            identifiers = re.findall(r'\b(\w+)\b', part)
            if identifiers:
                columns.append(identifiers[-1])
    
    return columns


def extract_view_columns(sql_content: str, view_name: str) -> List[str]:
    """
    Extract column names from CREATE VIEW statement
    
    Args:
        sql_content: Full SQL file content
        view_name: Name of the view to find
        
    Returns:
        List of column names (empty if can't parse)
    """
    columns = []
    
    view_pattern = view_name.split('.')[-1] if '.' in view_name else view_name
    
    # Pattern to match CREATE VIEW
    pattern = rf'CREATE(?:\s+OR\s+REPLACE)?\s+VIEW\s+(?:\w+\.)?{re.escape(view_pattern)}\s*(?:\((.*?)\))?\s+AS'
    
    match = re.search(pattern, sql_content, re.IGNORECASE | re.DOTALL)
    if not match:
        return columns
    
    # Check if columns are explicitly defined in parentheses
    col_list = match.group(1)
    if col_list:
        # Explicitly defined columns
        columns = [c.strip().strip('`"[]') for c in col_list.split(',')]
    else:
        # Try to extract from SELECT clause (basic parsing)
        # Find the AS keyword and get the SELECT after it
        view_start = match.end()
        select_pattern = r'SELECT\s+(.*?)\s+FROM'
        select_match = re.search(select_pattern, sql_content[view_start:view_start+2000], re.IGNORECASE | re.DOTALL)
        
        if select_match:
            select_clause = select_match.group(1)
            # Basic extraction - split by comma and get aliases or column names
            for item in select_clause.split(','):
                item = item.strip()
                # Check for "AS alias" pattern
                as_match = re.search(r'(?:AS\s+)?(\w+)\s*$', item, re.IGNORECASE)
                if as_match:
                    col_name = as_match.group(1)
                    if col_name.upper() not in ['FROM', 'WHERE', 'GROUP', 'ORDER', 'HAVING']:
                        columns.append(col_name)
    
    return columns


def extract_materialized_view_columns(sql_content: str, mview_name: str) -> List[str]:
    """
    Extract column names from CREATE MATERIALIZED VIEW statement
    Supports Oracle syntax with BUILD, REFRESH, QUERY REWRITE clauses
    
    Examples:
    - CREATE MATERIALIZED VIEW ... AS SELECT ...
    - CREATE MATERIALIZED VIEW ... BUILD IMMEDIATE REFRESH COMPLETE ON DEMAND AS SELECT ...
    """
    mview_pattern = mview_name.split('.')[-1] if '.' in mview_name else mview_name
    
    # Oracle materialized view pattern - handles BUILD, REFRESH, QUERY REWRITE clauses
    # Pattern: CREATE MATERIALIZED VIEW name [BUILD ...] [REFRESH ...] [ENABLE/DISABLE QUERY REWRITE] AS SELECT ...
    pattern = rf'CREATE\s+MATERIALIZED\s+VIEW\s+(?:\w+\.)?{re.escape(mview_pattern)}\s*(?:\((.*?)\))?\s+(?:BUILD\s+\w+\s+)?(?:REFRESH\s+\w+(?:\s+ON\s+\w+)?\s+)?(?:(?:ENABLE|DISABLE)\s+QUERY\s+REWRITE\s+)?AS\s+SELECT\s+(.*?)\s+FROM'
    
    match = re.search(pattern, sql_content, re.IGNORECASE | re.DOTALL)
    if match:
        # Check if explicit column list was provided
        col_list = match.group(1)
        if col_list and col_list.strip():
            return [c.strip().strip('`"[]') for c in col_list.split(',')]
        
        # Otherwise extract from SELECT clause
        select_clause = match.group(2)
        if select_clause:
            columns = parse_select_columns(select_clause)
            if columns:
                return columns
    
    # Fallback: Try simpler pattern without Oracle-specific clauses
    simple_pattern = rf'CREATE\s+MATERIALIZED\s+VIEW\s+(?:\w+\.)?{re.escape(mview_pattern)}\s*(?:\((.*?)\))?\s+.*?AS\s+SELECT\s+(.*?)\s+FROM'
    
    simple_match = re.search(simple_pattern, sql_content, re.IGNORECASE | re.DOTALL)
    if simple_match:
        col_list = simple_match.group(1)
        if col_list and col_list.strip():
            return [c.strip().strip('`"[]') for c in col_list.split(',')]
        
        select_clause = simple_match.group(2)
        if select_clause:
            return parse_select_columns(select_clause)
    
    return []


def extract_function_signature(sql_content: str, function_name: str) -> Dict[str, Any]:
    """
    Extract function parameters and return type
    Supports SQL Server, PostgreSQL, Oracle, MySQL formats
    
    Args:
        sql_content: Full SQL file content
        function_name: Name of the function
        
    Returns:
        Dict with 'parameters' and 'return_type'
    """
    func_pattern = function_name.split('.')[-1] if '.' in function_name else function_name
    
    # SQL Server style - parameters with @ prefix, RETURNS before AS
    # Pattern: CREATE FUNCTION [schema].[name] (@param1 type, ...) RETURNS type AS
    sqlserver_pattern = rf'CREATE(?:\s+OR\s+REPLACE)?\s+FUNCTION\s+(?:\[?\w+\]?\.)?\[?{re.escape(func_pattern)}\]?\s*\((.*?)\)\s+RETURNS\s+([^\s]+)(?:\s+AS|\s+BEGIN)'
    
    match = re.search(sqlserver_pattern, sql_content, re.IGNORECASE | re.DOTALL)
    if match:
        params_str = match.group(1)
        return_type = match.group(2).strip().rstrip(';').strip()
        
        # Check if SQL Server style parameters (with @)
        if '@' in params_str:
            parameters = parse_sqlserver_parameters(params_str)
        else:
            parameters = parse_parameters(params_str)
        
        return {
            'parameters': parameters,
            'return_type': return_type
        }
    
    # Standard style with parentheses - PostgreSQL, Oracle, MySQL
    # Pattern: CREATE FUNCTION name (param type, ...) RETURN/RETURNS type
    pattern = rf'CREATE(?:\s+OR\s+REPLACE)?\s+FUNCTION\s+(?:\w+\.)?{re.escape(func_pattern)}\s*\((.*?)\)\s+(?:RETURN|RETURNS)\s+([^\s]+)'
    
    match = re.search(pattern, sql_content, re.IGNORECASE | re.DOTALL)
    if not match:
        return {'parameters': [], 'return_type': None}
    
    params_str = match.group(1)
    return_type = match.group(2).strip().rstrip(';').strip()
    
    parameters = parse_parameters(params_str)
    
    return {
        'parameters': parameters,
        'return_type': return_type
    }


def extract_procedure_signature(sql_content: str, procedure_name: str) -> Dict[str, Any]:
    """
    Extract procedure parameters (IN, OUT, INOUT)
    Supports:
    - SQL Server syntax: CREATE PROCEDURE name @param1 type, @param2 AS type, ... AS
    - Oracle/PostgreSQL syntax: CREATE PROCEDURE name (param1 type, ...) IS/AS
    
    Args:
        sql_content: Full SQL file content
        procedure_name: Name of the procedure
        
    Returns:
        Dict with 'parameters' and optional 'return_type'
    """
    proc_pattern = procedure_name.split('.')[-1] if '.' in procedure_name else procedure_name
    
    # SQL Server style - no parentheses, parameters between procedure name and AS
    # Pattern: CREATE PROCEDURE [schema].[name] @param1 type, @param2 AS type, ... AS
    sqlserver_pattern = rf'CREATE(?:\s+OR\s+REPLACE)?\s+PROCEDURE\s+(?:\[?\w+\]?\.)?\[?{re.escape(proc_pattern)}\]?\s+(.*?)\s+AS\s*$'
    
    match = re.search(sqlserver_pattern, sql_content, re.IGNORECASE | re.MULTILINE | re.DOTALL)
    if match:
        params_str = match.group(1).strip()
        # Check if this looks like SQL Server parameters (starts with @)
        if params_str and '@' in params_str:
            parameters = parse_sqlserver_parameters(params_str)
            if parameters:
                return {'parameters': parameters}
    
    # Oracle/PostgreSQL style - with parentheses
    # Pattern: CREATE PROCEDURE name (param1 type, ...) IS/AS
    pattern_with_params = rf'CREATE(?:\s+OR\s+REPLACE)?\s+PROCEDURE\s+(?:\w+\.)?{re.escape(proc_pattern)}\s*\((.*?)\)\s+(?:IS|AS|BEGIN)'
    
    match = re.search(pattern_with_params, sql_content, re.IGNORECASE | re.DOTALL)
    if match:
        params_str = match.group(1)
        parameters = parse_parameters(params_str)
        return {'parameters': parameters}
    
    # Match CREATE PROCEDURE without parameters (no parentheses)
    pattern_no_params = rf'CREATE(?:\s+OR\s+REPLACE)?\s+PROCEDURE\s+(?:\w+\.)?{re.escape(proc_pattern)}\s+(?:IS|AS)(?!\()'
    
    match_no_params = re.search(pattern_no_params, sql_content, re.IGNORECASE)
    if match_no_params:
        # Procedure exists but has no parameters
        return {'parameters': []}
    
    return {'parameters': []}


def parse_sqlserver_parameters(params_str: str) -> List[Dict[str, str]]:
    """
    Parse SQL Server parameter string (with @ prefix and optional AS keyword)
    
    Examples:
    - @Period INT
    - @DepartmentList AS VARCHAR(8000)
    - @InclZeroBal CHAR(1) = 'Y'
    - @BranchManagementCode VARCHAR(3) = NULL
    
    Args:
        params_str: Parameter list from SQL Server procedure
        
    Returns:
        List of dicts with 'name', 'type', 'direction', 'default'
    """
    if not params_str.strip():
        return []
    
    parameters = []
    
    # Split by comma, handling nested parentheses
    param_parts = []
    current = ""
    paren_depth = 0
    
    for char in params_str:
        if char == '(':
            paren_depth += 1
        elif char == ')':
            paren_depth -= 1
        elif char == ',' and paren_depth == 0:
            param_parts.append(current.strip())
            current = ""
            continue
        current += char
    
    if current.strip():
        param_parts.append(current.strip())
    
    for param in param_parts:
        param = param.strip()
        if not param or not param.startswith('@'):
            continue
        
        # Pattern: @name [AS] type [= default]
        # Remove @, then split by whitespace
        param = param[1:]  # Remove @
        
        # Check for default value
        default_value = None
        if '=' in param:
            param, default_part = param.split('=', 1)
            default_value = default_part.strip()
        
        # Split by whitespace, handling AS keyword
        parts = param.strip().split()
        if len(parts) >= 2:
            name = parts[0]
            # Skip 'AS' if present
            if parts[1].upper() == 'AS' and len(parts) >= 3:
                param_type = ' '.join(parts[2:])
            else:
                param_type = ' '.join(parts[1:])
            
            parameters.append({
                'name': f'@{name}',  # Add @ back
                'type': param_type.strip(),
                'direction': 'IN',  # SQL Server default
                'default': default_value
            })
    
    return parameters


def parse_parameters(params_str: str) -> List[Dict[str, str]]:
    """
    Parse parameter string into structured list (Oracle/PostgreSQL style)
    
    Args:
        params_str: Parameter list from function/procedure signature
        
    Returns:
        List of dicts with 'name', 'type', 'direction'
    """
    if not params_str.strip():
        return []
    
    parameters = []
    
    # Split by comma, handling nested parentheses
    param_parts = []
    current = ""
    paren_depth = 0
    
    for char in params_str:
        if char == '(':
            paren_depth += 1
        elif char == ')':
            paren_depth -= 1
        elif char == ',' and paren_depth == 0:
            param_parts.append(current.strip())
            current = ""
            continue
        current += char
    
    if current.strip():
        param_parts.append(current.strip())
    
    for param in param_parts:
        param = param.strip()
        if not param:
            continue
        
        # Parse: [IN|OUT|INOUT] param_name data_type
        direction_match = re.match(r'(IN\s+OUT|OUT|IN|INOUT)\s+(.+)', param, re.IGNORECASE)
        
        if direction_match:
            direction = direction_match.group(1).strip().upper().replace(' ', '')
            rest = direction_match.group(2).strip()
        else:
            direction = 'IN'  # Default
            rest = param
        
        # Split name and type
        parts = rest.split(None, 1)
        if len(parts) >= 1:
            name = parts[0].strip()
            data_type = parts[1].strip() if len(parts) > 1 else 'UNKNOWN'
            
            parameters.append({
                'name': name,
                'type': data_type,
                'direction': direction
            })
    
    return parameters


def enrich_nodes_with_metadata(
    nodes: List[Dict[str, Any]], 
    source_files: Dict[str, str]
) -> List[Dict[str, Any]]:
    """
    FALLBACK enrichment: Only add metadata if AI didn't already extract it
    
    Args:
        nodes: List of nodes from AI extraction (may already have metadata)
        source_files: Dict of filename -> content
        
    Returns:
        Enhanced nodes with metadata (AI metadata preserved, gaps filled)
    """
    enriched_nodes = []
    fallback_used = 0
    
    for node in nodes:
        node_copy = node.copy()
        node_id = node.get('id', '')
        node_type = node.get('type', '').lower()
        source_file = node.get('source_file', '')
        
        # Get the content of the source file
        sql_content = source_files.get(source_file, '')
        
        if not sql_content:
            # Try to find in any file
            for filename, content in source_files.items():
                if node_id.lower() in content.lower():
                    sql_content = content
                    break
        
        if sql_content:
            # FALLBACK: Only extract metadata if AI didn't already provide it
            
            # Tables and temp tables - only extract columns if missing
            if node_type in ('table', 'temp_table'):
                if not node_copy.get('columns'):
                    columns = extract_table_columns(sql_content, node_id)
                    if columns:
                        node_copy['columns'] = columns
                        fallback_used += 1
                # Always try to add schema if missing
                if not node_copy.get('schema') and '.' in node_id:
                    node_copy['schema'] = node_id.split('.')[0]
                    
            # Views - only extract columns if missing
            elif node_type == 'view':
                if not node_copy.get('columns'):
                    columns = extract_view_columns(sql_content, node_id)
                    if columns:
                        node_copy['columns'] = columns
                        fallback_used += 1
                if not node_copy.get('schema') and '.' in node_id:
                    node_copy['schema'] = node_id.split('.')[0]
                    
            # Materialized views - only extract columns if missing
            elif node_type == 'materialized_view':
                if not node_copy.get('columns'):
                    columns = extract_materialized_view_columns(sql_content, node_id)
                    if columns:
                        node_copy['columns'] = columns
                        fallback_used += 1
                if not node_copy.get('schema') and '.' in node_id:
                    node_copy['schema'] = node_id.split('.')[0]
                    
            # Functions - only extract signature if missing
            elif node_type == 'function':
                if not node_copy.get('parameters') or not node_copy.get('return_type'):
                    signature = extract_function_signature(sql_content, node_id)
                    if signature['parameters'] and not node_copy.get('parameters'):
                        node_copy['parameters'] = signature['parameters']
                        fallback_used += 1
                    if signature['return_type'] and not node_copy.get('return_type'):
                        node_copy['return_type'] = signature['return_type']
                    
            # Procedures - only extract signature if missing
            elif node_type == 'procedure':
                if not node_copy.get('parameters'):
                    signature = extract_procedure_signature(sql_content, node_id)
                    if signature['parameters']:
                        node_copy['parameters'] = signature['parameters']
                        fallback_used += 1
                    if signature.get('return_type') and not node_copy.get('return_type'):
                        node_copy['return_type'] = signature.get('return_type')
        
        enriched_nodes.append(node_copy)
    
    # Log fallback usage for monitoring
    if fallback_used > 0:
        print(f"[METADATA FALLBACK] Used regex extraction for {fallback_used} nodes where AI didn't provide metadata")
    
    return enriched_nodes


def enrich_powerbi_nodes_with_metadata(
    nodes: List[Dict[str, Any]], 
    json_files: Dict[str, str]
) -> List[Dict[str, Any]]:
    """
    FALLBACK enrichment for Power BI/JSON sources: Only add metadata if AI didn't extract it
    
    **AI-First Architecture:**
    - Primary: AI extracts nodes WITH metadata (columns, expressions, data types)
    - Fallback: This function fills gaps using JSON parsing
    
    Works for: Power BI, Tableau, Looker, Qlik, any BI tool with JSON/XML exports
    
    Args:
        nodes: List of nodes from AI extraction (may already have metadata)
        json_files: Dict of filename -> JSON content (as string)
        
    Returns:
        Enhanced nodes with metadata (AI metadata preserved, gaps filled)
    """
    import json as json_lib
    
    enriched_nodes = []
    fallback_used = 0
    
    for node in nodes:
        node_copy = node.copy()
        node_type = node.get('type', '').lower()
        source_file = node.get('source_file', '')
        
        # Get the JSON content
        json_content = json_files.get(source_file, '')
        
        if not json_content:
            enriched_nodes.append(node_copy)
            continue
        
        try:
            data = json_lib.loads(json_content)
            
            # FALLBACK: Only extract metadata if AI didn't provide it
            
            # Tables - only extract columns if missing
            if node_type == 'table' and not node_copy.get('columns'):
                columns = extract_columns_from_powerbi_table(data, node.get('id', ''))
                if columns:
                    node_copy['columns'] = columns
                    fallback_used += 1
                    
            # Measures - only extract expression if missing
            elif node_type == 'measure' and not node_copy.get('expression'):
                expression = extract_measure_expression(data, node.get('id', ''))
                if expression:
                    node_copy['expression'] = expression
                    fallback_used += 1
                    
        except json_lib.JSONDecodeError:
            pass
        
        enriched_nodes.append(node_copy)
    
    # Log fallback usage for monitoring
    if fallback_used > 0:
        print(f"[METADATA FALLBACK - Power BI] Used JSON parsing for {fallback_used} nodes where AI didn't provide metadata")
    
    return enriched_nodes


def extract_columns_from_powerbi_table(data: Dict, table_name: str) -> List[str]:
    """Extract column names from Power BI table in JSON"""
    columns = []
    
    # Navigate common Power BI JSON structures
    if 'model' in data and 'tables' in data['model']:
        for table in data['model']['tables']:
            if table.get('name') == table_name or f"Table.{table.get('name')}" == table_name:
                if 'columns' in table:
                    columns = [col.get('name', '') for col in table['columns'] if col.get('name')]
                break
    
    return columns


def extract_measure_expression(data: Dict, measure_name: str) -> Optional[str]:
    """Extract DAX expression from Power BI measure"""
    
    if 'model' in data and 'tables' in data['model']:
        for table in data['model']['tables']:
            if 'measures' in table:
                for measure in table['measures']:
                    if measure.get('name') == measure_name or f"Measure.{measure.get('name')}" == measure_name:
                        return measure.get('expression', '')
    
    return None

