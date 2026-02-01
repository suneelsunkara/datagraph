"""
Central Configuration for SQL Dependency Types
Single source of truth for all node and edge types across the entire system.

Import this file everywhere to ensure consistency:
- Data generation
- Validation
- Training
- UI
- Testing
"""

# ============================================================================
# VALID NODE TYPES (SQL Objects)
# ============================================================================

VALID_NODE_TYPES = {
    # Phase 1: Basic Types (Already Implemented)
    "table",
    "view", 
    "function",
    "procedure",
    
    # Phase 2: High Priority Types
    "cte",                    # Common Table Expression
    "materialized_view",      # Materialized view
    "trigger",                # Database trigger
    "foreign_key",            # Foreign key constraint
    
    # Phase 3: Advanced Types
    "temp_table",             # Temporary table
    "index",                  # Index on table
    "sequence",               # Sequence/identity
    "user_defined_type",      # Custom type/ENUM
    "partition",              # Table partition
    "synonym",                # Synonym (Oracle)
    "package",                # Package (Oracle)
    
    # Power BI Types
    "page",                   # Report page/section
    "visual",                 # Chart, table, card, etc.
    "measure",                # DAX calculation/measure
    "dataset",                # Power BI dataset
}

# ============================================================================
# VALID EDGE TYPES (Dependencies/Relationships)
# ============================================================================

VALID_EDGE_TYPES = {
    # Phase 1: Basic Dependencies (Already Implemented)
    "view_dependency",           # View -> Table/View
    "function_dependency",       # Function -> Table/View
    "procedure_dependency",      # Procedure -> Table/View/Function
    
    # Phase 2: High Priority Dependencies
    "cte_dependency",            # CTE -> Table/View
    "view_uses_cte",             # View -> CTE
    "function_uses_cte",         # Function -> CTE
    "subquery_dependency",       # Object contains subquery -> Table
    "correlated_subquery",       # Correlated subquery dependency
    "trigger_on_table",          # Trigger -> Table (attached to)
    "trigger_executes_function", # Trigger -> Function (executes)
    "trigger_modifies_table",    # Trigger -> Table (modifies different table)
    "foreign_key",               # Table -> Table (FK relationship)
    "mview_dependency",          # Materialized View -> Table/View
    
    # Phase 3: Advanced Dependencies
    "temp_table_dependency",     # Procedure -> Temp Table
    "self_reference",            # Table/Temp Table -> itself (e.g., UPDATE table FROM table AS alias)
    "circular_dependency",       # Two temp tables reference each other (bidirectional)
    "function_calls_function",   # Function -> Function
    "procedure_calls_procedure", # Procedure -> Procedure
    "recursive_cte",             # CTE -> itself (recursive)
    "cross_schema_dependency",   # Object -> Object in different schema
    "cross_database_dependency", # Object -> Object in different database
    "index_on_table",            # Index -> Table
    "sequence_used_by_table",    # Sequence -> Table
    "type_used_by_table",        # User-Defined Type -> Table
    "partition_of_table",        # Partition -> Table
    "synonym_target",            # Synonym -> Target Object
    
    # Power BI Dependencies
    "page_contains_visual",      # Page -> Visual
    "visual_uses_table",         # Visual -> Table (visual uses columns from table)
    "visual_uses_measure",       # Visual -> Measure
    "measure_uses_table",        # Measure -> Table (measure uses columns from table)
    "measure_uses_measure",      # Measure -> Measure (calculated measure)
    "table_relationship",        # Table ↔ Table (FK relationships in data model)
}

# ============================================================================
# NODE TYPE DESCRIPTIONS (For UI and Documentation)
# ============================================================================

NODE_TYPE_DESCRIPTIONS = {
    # Phase 1
    "table": "Base table with persistent data storage",
    "view": "Virtual table based on SELECT query",
    "function": "User-defined function that returns value(s)",
    "procedure": "Stored procedure that performs actions",
    
    # Phase 2
    "cte": "Common Table Expression (WITH clause), temporary named result set",
    "materialized_view": "Materialized view with physical storage and refresh schedule",
    "trigger": "Automatic action that fires on table events (INSERT/UPDATE/DELETE)",
    "foreign_key": "Foreign key constraint enforcing referential integrity",
    
    # Phase 3
    "temp_table": "Temporary table with session or transaction scope",
    "index": "Index structure for faster query performance",
    "sequence": "Sequence generator for auto-incrementing values",
    "user_defined_type": "Custom data type or ENUM definition",
    "partition": "Table partition for data organization",
    "synonym": "Alias for database object (Oracle)",
    "package": "Package containing related procedures/functions (Oracle)",
    
    # Power BI
    "page": "Power BI report page/section containing visualizations",
    "visual": "Power BI visualization (chart, table, card, map, etc.) with columns shown in details panel",
    "measure": "DAX calculation/measure in Power BI data model with columns shown in details panel",
    "dataset": "Power BI dataset containing tables and relationships",
}

# ============================================================================
# EDGE TYPE DESCRIPTIONS (For UI and Documentation)
# ============================================================================

EDGE_TYPE_DESCRIPTIONS = {
    # Phase 1
    "view_dependency": "View reads from table or another view",
    "function_dependency": "Function queries table or view",
    "procedure_dependency": "Procedure accesses table, view, or function",
    
    # Phase 2
    "cte_dependency": "CTE reads from table or view",
    "view_uses_cte": "View defines and uses CTE",
    "function_uses_cte": "Function defines and uses CTE",
    "subquery_dependency": "Query contains subquery that reads from table",
    "correlated_subquery": "Subquery references outer query columns",
    "trigger_on_table": "Trigger is attached to and fires on table events",
    "trigger_executes_function": "Trigger calls a function when fired",
    "trigger_modifies_table": "Trigger modifies data in another table",
    "foreign_key": "Table has foreign key referencing another table",
    "mview_dependency": "Materialized view queries table or view",
    
    # Phase 3
    "temp_table_dependency": "Procedure creates and uses temporary table",
    "self_reference": "Table or temp table references itself (e.g., UPDATE #table SET... FROM #table AS alias)",
    "circular_dependency": "Two temp tables reference each other bidirectionally",
    "function_calls_function": "Function calls another function",
    "procedure_calls_procedure": "Procedure calls another procedure",
    "recursive_cte": "CTE references itself (recursive query)",
    "cross_schema_dependency": "Object in one schema references object in another schema",
    "cross_database_dependency": "Object in one database references object in another database",
    "index_on_table": "Index is defined on table columns",
    "sequence_used_by_table": "Table uses sequence for default column values",
    "type_used_by_table": "Table column uses custom data type",
    "partition_of_table": "Partition is part of partitioned table",
    "synonym_target": "Synonym points to actual database object",
    
    # Power BI
    "page_contains_visual": "Report page contains visualization",
    "visual_uses_table": "Visual uses columns from data model table (column details in visual properties)",
    "visual_uses_measure": "Visual displays calculated measure",
    "measure_uses_table": "DAX measure uses columns from table (column details in measure properties)",
    "measure_uses_measure": "DAX measure references another measure",
    "table_relationship": "Tables are related via foreign key in data model",
}

# ============================================================================
# TYPE CATEGORIES (For UI Grouping)
# ============================================================================

NODE_TYPE_CATEGORIES = {
    "Storage Objects": ["table", "materialized_view", "temp_table", "partition"],
    "Virtual Objects": ["view", "cte", "synonym"],
    "Executable Objects": ["function", "procedure", "trigger", "package"],
    "Schema Objects": ["index", "sequence", "foreign_key", "user_defined_type"],
    "Power BI Objects": ["page", "visual", "measure", "column", "dataset"],
}

EDGE_TYPE_CATEGORIES = {
    "Read Dependencies": [
        "view_dependency", "function_dependency", "procedure_dependency",
        "cte_dependency", "subquery_dependency", "mview_dependency"
    ],
    "Execution Dependencies": [
        "trigger_executes_function", "function_calls_function", 
        "procedure_calls_procedure"
    ],
    "Structural Dependencies": [
        "foreign_key", "index_on_table", "partition_of_table",
        "sequence_used_by_table", "type_used_by_table"
    ],
    "Modification Dependencies": [
        "trigger_on_table", "trigger_modifies_table", "temp_table_dependency",
        "self_reference", "circular_dependency"
    ],
    "Cross-Boundary Dependencies": [
        "cross_schema_dependency", "cross_database_dependency"
    ],
    "Power BI Dependencies": [
        "page_contains_visual", "visual_uses_table", "visual_uses_measure",
        "measure_uses_table", "measure_uses_measure", "table_relationship"
    ],
}

# ============================================================================
# DATABASE-SPECIFIC TYPE SUPPORT
# ============================================================================

DATABASE_SUPPORT = {
    "POSTGRESQL": {
        "supported_node_types": {
            "table", "view", "materialized_view", "function", "procedure",
            "trigger", "cte", "temp_table", "index", "sequence", "user_defined_type"
        },
        "supported_edge_types": {
            "view_dependency", "function_dependency", "procedure_dependency",
            "cte_dependency", "view_uses_cte", "subquery_dependency",
            "trigger_on_table", "trigger_executes_function", "foreign_key",
            "mview_dependency", "recursive_cte", "function_calls_function"
        },
    },
    "ORACLE": {
        "supported_node_types": {
            "table", "view", "materialized_view", "function", "procedure",
            "trigger", "cte", "index", "sequence", "package", "synonym"
        },
        "supported_edge_types": {
            "view_dependency", "function_dependency", "procedure_dependency",
            "cte_dependency", "subquery_dependency", "trigger_on_table",
            "trigger_executes_function", "foreign_key", "mview_dependency",
            "recursive_cte", "synonym_target"
        },
    },
    "MYSQL": {
        "supported_node_types": {
            "table", "view", "function", "procedure", "trigger",
            "temp_table", "index"
        },
        "supported_edge_types": {
            "view_dependency", "function_dependency", "procedure_dependency",
            "subquery_dependency", "trigger_on_table", "foreign_key"
        },
    },
    "SQLSERVER": {
        "supported_node_types": {
            "table", "view", "function", "procedure", "trigger",
            "temp_table", "index", "user_defined_type"
        },
        "supported_edge_types": {
            "view_dependency", "function_dependency", "procedure_dependency",
            "cte_dependency", "view_uses_cte", "subquery_dependency",
            "trigger_on_table", "trigger_executes_function", "foreign_key",
            "cross_schema_dependency", "temp_table_dependency",
            "self_reference", "circular_dependency"
        },
    },
}

# ============================================================================
# VALIDATION RULES
# ============================================================================

# Node types that require a parent_object field
NODE_TYPES_REQUIRING_PARENT = {"cte"}

# Node types that require timing information
NODE_TYPES_REQUIRING_TIMING = {"trigger"}

# Edge types that should be bidirectional
BIDIRECTIONAL_EDGE_TYPES = {"foreign_key"}

# Edge types that represent hierarchies or self-references
HIERARCHICAL_EDGE_TYPES = {"partition_of_table", "recursive_cte", "self_reference"}

# ============================================================================
# PRIORITY LEVELS (For Phased Implementation)
# ============================================================================

PHASE_1_NODE_TYPES = {"table", "view", "function", "procedure"}
PHASE_1_EDGE_TYPES = {"view_dependency", "function_dependency", "procedure_dependency"}

PHASE_2_NODE_TYPES = PHASE_1_NODE_TYPES | {
    "cte", "materialized_view", "trigger", "foreign_key"
}
PHASE_2_EDGE_TYPES = PHASE_1_EDGE_TYPES | {
    "cte_dependency", "view_uses_cte", "function_uses_cte",
    "subquery_dependency", "correlated_subquery",
    "trigger_on_table", "trigger_executes_function", "trigger_modifies_table",
    "foreign_key", "mview_dependency"
}

PHASE_3_NODE_TYPES = VALID_NODE_TYPES  # All types
PHASE_3_EDGE_TYPES = VALID_EDGE_TYPES  # All types

# ============================================================================
# HELPER FUNCTIONS
# ============================================================================

def get_supported_types_for_database(database: str) -> dict:
    """Get node and edge types supported by a specific database"""
    db_upper = database.upper()
    if db_upper in DATABASE_SUPPORT:
        return DATABASE_SUPPORT[db_upper]
    return {
        "supported_node_types": PHASE_1_NODE_TYPES,
        "supported_edge_types": PHASE_1_EDGE_TYPES
    }

def get_types_for_phase(phase: int) -> dict:
    """Get node and edge types for a specific phase"""
    if phase == 1:
        return {"node_types": PHASE_1_NODE_TYPES, "edge_types": PHASE_1_EDGE_TYPES}
    elif phase == 2:
        return {"node_types": PHASE_2_NODE_TYPES, "edge_types": PHASE_2_EDGE_TYPES}
    elif phase == 3:
        return {"node_types": PHASE_3_NODE_TYPES, "edge_types": PHASE_3_EDGE_TYPES}
    else:
        return {"node_types": PHASE_1_NODE_TYPES, "edge_types": PHASE_1_EDGE_TYPES}

def validate_node(node: dict, database: str = None) -> tuple[bool, list[str]]:
    """Validate a node has required fields and valid type"""
    errors = []
    
    # Check required fields
    if "id" not in node:
        errors.append("Node missing 'id' field")
    if "type" not in node:
        errors.append("Node missing 'type' field")
    if "source_file" not in node:
        errors.append("Node missing 'source_file' field")
    
    # Check type is valid globally
    node_type = node.get("type")
    if node_type and node_type not in VALID_NODE_TYPES:
        errors.append(f"Invalid node type: {node_type}")
    
    # NOTE: Database-specific support checking removed
    # Reason: Database-specific features are a generation concern, not validation
    # If a type is in VALID_NODE_TYPES, it's valid for training regardless of DB
    
    # Check type-specific requirements
    if node_type in NODE_TYPES_REQUIRING_PARENT and "parent_object" not in node:
        errors.append(f"Node type '{node_type}' requires 'parent_object' field")
    
    if node_type in NODE_TYPES_REQUIRING_TIMING and "trigger_timing" not in node:
        errors.append(f"Node type '{node_type}' requires 'trigger_timing' field")
    
    return len(errors) == 0, errors

def validate_edge(edge: dict, available_nodes: set, database: str = None) -> tuple[bool, list[str]]:
    """Validate an edge has required fields and valid type"""
    errors = []
    
    # Check required fields
    if "from" not in edge:
        errors.append("Edge missing 'from' field")
    if "to" not in edge:
        errors.append("Edge missing 'to' field")
    if "type" not in edge:
        errors.append("Edge missing 'type' field")
    
    # Check type is valid globally
    edge_type = edge.get("type")
    if edge_type and edge_type not in VALID_EDGE_TYPES:
        errors.append(f"Invalid edge type: {edge_type}")
    
    # NOTE: Database-specific support checking removed
    # Reason: Database-specific features are a generation concern, not validation
    # If a type is in VALID_EDGE_TYPES, it's valid for training regardless of DB
    
    # Check nodes exist
    from_id = edge.get("from")
    to_id = edge.get("to")
    if from_id and from_id not in available_nodes:
        errors.append(f"Edge references non-existent 'from' node: {from_id}")
    if to_id and to_id not in available_nodes:
        errors.append(f"Edge references non-existent 'to' node: {to_id}")
    
    return len(errors) == 0, errors

def get_coverage_stats(node_types: set, edge_types: set, target_phase: int = 3) -> dict:
    """Calculate coverage statistics for given types"""
    target_types = get_types_for_phase(target_phase)
    
    node_coverage = len(node_types.intersection(target_types["node_types"])) / len(target_types["node_types"]) * 100
    edge_coverage = len(edge_types.intersection(target_types["edge_types"])) / len(target_types["edge_types"]) * 100
    overall_coverage = (node_coverage + edge_coverage) / 2
    
    return {
        "node_coverage": node_coverage,
        "edge_coverage": edge_coverage,
        "overall_coverage": overall_coverage,
        "phase": target_phase,
        "missing_node_types": target_types["node_types"] - node_types,
        "missing_edge_types": target_types["edge_types"] - edge_types,
    }

