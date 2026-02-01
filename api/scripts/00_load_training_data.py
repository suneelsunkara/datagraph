#!/usr/bin/env python3
"""
ENHANCED Training Data Generator - Phases 1, 2, 3
Generates comprehensive SQL schemas with ALL dependency types:
- Phase 1: Tables, Views, Functions, Procedures
- Phase 2: CTEs, Subqueries, Triggers, Materialized Views, Foreign Keys
- Phase 3: Temp Tables, Cross-Schema, Recursive CTEs, etc.

Usage:
  python 00_load_training_data_ENHANCED.py --output-dir ./data/sql_sources --num-schemas 700
"""

print("[TRAINING_SCRIPT] Module loading started...")

import json
import random
from pathlib import Path
from typing import Dict, List
import argparse
import os
import sys
import requests

print("[TRAINING_SCRIPT] Basic imports complete...")

# Import centralized type definitions
# Add scripts directory to path so we can import dependency_types_config
script_dir = Path(__file__).parent
if str(script_dir) not in sys.path:
    sys.path.insert(0, str(script_dir))

from dependency_types_config import (
    PHASE_3_NODE_TYPES, PHASE_3_EDGE_TYPES,
    get_supported_types_for_database
)

# ============================================================================
# VOLUME ACCESS - Use centralized file_operations module
# ============================================================================
# Import the centralized file operations that already have a working WorkspaceClient
try:
    # When called from main.py, import from parent package
    import sys
    from pathlib import Path as PathLib
    parent_dir = PathLib(__file__).parent.parent
    if str(parent_dir) not in sys.path:
        sys.path.insert(0, str(parent_dir))
    
    print("[TRAINING_SCRIPT] Attempting to import file_operations...")
    import file_operations as fops
    print("[TRAINING_SCRIPT] file_operations imported successfully!")
    
    # Use the centralized functions
    ensure_directory_exists = fops.ensure_directory_exists
    write_file_content = fops.write_file_content
    
    print(f"[TRAINING_GEN] ✓ Using centralized file_operations module")
    print(f"[TRAINING_GEN]   IS_DATABRICKS_APP: {fops.IS_DATABRICKS_APP}")
    print(f"[TRAINING_GEN]   WORKSPACE_CLIENT: {'Initialized' if fops.WORKSPACE_CLIENT else 'Not initialized'}")
    
except ImportError as e:
    print(f"[TRAINING_GEN] ⚠️ Could not import file_operations: {e}")
    print(f"[TRAINING_GEN]    Falling back to basic file operations")
    
    # Fallback for standalone execution (should not happen in production)
def ensure_directory_exists(path_str: str) -> bool:
        """Fallback: Only works for local paths"""
        try:
            Path(path_str).mkdir(parents=True, exist_ok=True)
            return True
        except Exception as e:
            print(f"[TRAINING_GEN] ⚠️ Error with directory {path_str}: {e}")
            return False

def write_file_content(path_str: str, content: str) -> bool:
        """Fallback: Only works for local paths"""
        try:
            Path(path_str).parent.mkdir(parents=True, exist_ok=True)
            Path(path_str).write_text(content)
            return True
        except Exception as e:
            print(f"[TRAINING_GEN] ⚠️ Error writing {path_str}: {e}")
            return False


class EnhancedSQLGenerator:
    """
    Enhanced SQL generator with comprehensive dependency types.
    Generates realistic SQL constructs across all database systems.
    """
    
    def __init__(self, output_dir: str):
        self.output_dir = Path(output_dir)
        self.databases = ["postgresql", "oracle", "mysql", "sqlserver"]
        random.seed(42)  # Reproducible generation
        
        # Domain-specific schemas
        self.domain_schemas = {
            "healthcare": {
                "tables": ["patients", "doctors", "appointments", "prescriptions", "medical_records", "insurance_claims"],
                "description": "Medical practice management"
            },
            "finance": {
                "tables": ["accounts", "customers", "transactions", "portfolios", "securities", "loans"],
                "description": "Banking and investment management"
            },
            "ecommerce": {
                "tables": ["customers", "products", "orders", "order_items", "payments", "shipments"],
                "description": "Online retail platform"
            },
            "logistics": {
                "tables": ["warehouses", "shipments", "routes", "drivers", "vehicles", "deliveries"],
                "description": "Supply chain and delivery"
            },
            "manufacturing": {
                "tables": ["plants", "machines", "production_runs", "materials", "quality_checks", "inventory"],
                "description": "Production and quality control"
            },
            "insurance": {
                "tables": ["policies", "policyholders", "claims", "premiums", "agents", "beneficiaries"],
                "description": "Insurance policy management"
            },
            "retail": {
                "tables": ["stores", "employees", "inventory", "sales", "suppliers", "products"],
                "description": "Retail store operations"
            },
            "education": {
                "tables": ["students", "teachers", "courses", "enrollments", "grades", "departments"],
                "description": "Academic institution management"
            },
            "telecom": {
                "tables": ["customers", "subscriptions", "call_records", "towers", "devices", "bills"],
                "description": "Telecommunications services"
            },
            "realestate": {
                "tables": ["properties", "agents", "listings", "offers", "buyers", "transactions"],
                "description": "Real estate management"
            }
        }
    
    def generate_all_schemas(self, num_schemas: int, train_ratio=0.70, val_ratio=0.15, test_ratio=0.15):
        """Generate all schemas with train/val/test splits"""
        
        print(f"\n🎯 Generating {num_schemas} ENHANCED schemas (Phases 1+2+3)")
        print(f"   Train: {int(num_schemas * train_ratio)} schemas ({train_ratio:.0%})")
        print(f"   Val:   {int(num_schemas * val_ratio)} schemas ({val_ratio:.0%})")
        print(f"   Test:  {int(num_schemas * test_ratio)} schemas ({test_ratio:.0%})")
        print(f"\n   ✨ NEW FEATURES:")
        print(f"      • CTEs (Common Table Expressions)")
        print(f"      • Subqueries (inline, correlated)")
        print(f"      • Triggers (AFTER/BEFORE)")
        print(f"      • Foreign Keys")
        print(f"      • Materialized Views")
        print(f"      • Temp Tables")
        print(f"      • Recursive CTEs")
        print()
        
        # Calculate split sizes
        train_size = int(num_schemas * train_ratio)
        val_size = int(num_schemas * val_ratio)
        test_size = num_schemas - train_size - val_size
        
        splits = [
            ('train', train_size),
            ('val', val_size),
            ('test', test_size)
        ]
        
        schema_counter = 1
        total_generated = 0
        
        for split_name, split_size in splits:
            print(f"\n📂 Generating {split_name} set ({split_size} schemas)...")
            split_dir = self.output_dir / split_name
            # Use Volume-compatible directory creation
            if not ensure_directory_exists(str(split_dir)):
                print(f"   ⚠️ Failed to create split directory: {split_dir}")
                continue
            
            generated = 0
            while generated < split_size:
                # Cycle through databases and domains
                domain = list(self.domain_schemas.keys())[generated % len(self.domain_schemas)]
                database = self.databases[generated % len(self.databases)]
                
                schema_name = f"{database}_{domain}_schema_{schema_counter:03d}"
                
                try:
                    self.generate_complete_schema(split_name, database, domain, schema_name)
                    generated += 1
                    schema_counter += 1
                    total_generated += 1
                    
                    if generated % 50 == 0:
                        print(f"   ✅ Generated {generated}/{split_size} schemas...")
                
                except Exception as e:
                    print(f"   ⚠️  Error generating {schema_name}: {e}")
                    generated += 1
                    schema_counter += 1
                    continue
            
            print(f"✅ {split_name} set complete: {generated} schemas")
        
        print(f"\n🎉 Total enhanced schemas generated: {total_generated}")
        return total_generated
    
    def generate_complete_schema(self, split: str, database: str, domain: str, schema_name: str):
        """Generate one complete enhanced schema"""
        
        schema_dir = self.output_dir / split / schema_name
        # Use Volume-compatible directory creation
        if not ensure_directory_exists(str(schema_dir)):
            raise RuntimeError(f"Failed to create schema directory: {schema_dir}")
        
        domain_info = self.domain_schemas[domain]
        tables = domain_info["tables"]
        
        # Generate SQL files with enhanced constructs
        self.generate_tables_with_fks(schema_dir, database, domain, tables)
        self.generate_views_with_ctes(schema_dir, database, domain, tables)
        self.generate_functions_with_subqueries(schema_dir, database, domain, tables)
        self.generate_procedures_with_logic(schema_dir, database, domain, tables)
        self.generate_triggers(schema_dir, database, domain, tables)
        
        # Generate comprehensive dependency JSON
        self.generate_comprehensive_dependency_json(schema_dir, database, domain, schema_name, tables)
    
    def generate_tables_with_fks(self, schema_dir: Path, database: str, domain: str, tables: List[str]):
        """Generate tables with FOREIGN KEY relationships"""
        file_name = f"{database}-tables.sql"
        sql_content = f"-- {database.upper()} Tables with Foreign Keys for {domain} domain\n\n"
        
        # First table (no FK)
        sql_content += f"CREATE TABLE {domain}.{tables[0]} (\n"
        sql_content += f"    {tables[0][:-1]}_id INT PRIMARY KEY,\n"
        sql_content += f"    name VARCHAR(100),\n"
        sql_content += f"    status VARCHAR(20) DEFAULT 'active',\n"
        sql_content += f"    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,\n"
        sql_content += f"    updated_at TIMESTAMP\n"
        sql_content += f");\n\n"
        
        # Remaining tables with FKs
        for i in range(1, len(tables)):
            sql_content += f"CREATE TABLE {domain}.{tables[i]} (\n"
            sql_content += f"    {tables[i][:-1]}_id INT PRIMARY KEY,\n"
            sql_content += f"    {tables[i-1][:-1]}_id INT,\n"
            sql_content += f"    name VARCHAR(100),\n"
            sql_content += f"    amount DECIMAL(10,2),\n"
            sql_content += f"    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,\n"
            sql_content += f"    FOREIGN KEY ({tables[i-1][:-1]}_id) REFERENCES {domain}.{tables[i-1]}({tables[i-1][:-1]}_id)\n"
            sql_content += f");\n\n"
        
        # Audit log table (used by triggers)
        sql_content += f"CREATE TABLE {domain}.audit_log (\n"
        sql_content += f"    audit_id INT PRIMARY KEY,\n"
        sql_content += f"    table_name VARCHAR(100),\n"
        sql_content += f"    action VARCHAR(20),\n"
        sql_content += f"    row_id INT,\n"
        sql_content += f"    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP\n"
        sql_content += f");\n\n"
        
        # Use Volume-compatible file write
        file_path = str(schema_dir / file_name)
        if not write_file_content(file_path, sql_content):
            raise RuntimeError(f"Failed to write {file_name}")
    
    def generate_views_with_ctes(self, schema_dir: Path, database: str, domain: str, tables: List[str]):
        """Generate views that use CTEs and subqueries"""
        file_name = f"{database}-views.sql"
        sql_content = f"-- {database.upper()} Views with CTEs for {domain} domain\n\n"
        
        # View with simple CTE
        if database in ['postgresql', 'oracle', 'sqlserver']:
            sql_content += f"""-- View with CTE
CREATE VIEW {domain}.{tables[0]}_summary AS
WITH active_{tables[0]} AS (
    SELECT * FROM {domain}.{tables[0]}
    WHERE status = 'active'
),
recent_{tables[1]} AS (
    SELECT * FROM {domain}.{tables[1]}
    WHERE created_at > CURRENT_TIMESTAMP - INTERVAL '30 days'
)
SELECT 
    a.{tables[0][:-1]}_id,
    a.name,
    a.status,
    COUNT(r.{tables[1][:-1]}_id) as recent_count
FROM active_{tables[0]} a
LEFT JOIN recent_{tables[1]} r ON a.{tables[0][:-1]}_id = r.{tables[0][:-1]}_id
GROUP BY a.{tables[0][:-1]}_id, a.name, a.status;

"""
        else:
            # MySQL fallback without CTE
            sql_content += f"""-- View with subquery (MySQL fallback)
CREATE VIEW {domain}.{tables[0]}_summary AS
SELECT 
    a.{tables[0][:-1]}_id,
    a.name,
    a.status,
    (SELECT COUNT(*) FROM {domain}.{tables[1]} r 
     WHERE r.{tables[0][:-1]}_id = a.{tables[0][:-1]}_id) as recent_count
FROM {domain}.{tables[0]} a
WHERE a.status = 'active';

"""
        
        # View with subquery in WHERE clause
        sql_content += f"""-- View with subquery
CREATE VIEW {domain}.above_average_{tables[2]} AS
SELECT * FROM {domain}.{tables[2]}
WHERE amount > (
    SELECT AVG(amount) FROM {domain}.{tables[2]}
);

"""
        
        # Recursive CTE (PostgreSQL/Oracle/SQL Server)
        if database in ['postgresql', 'oracle', 'sqlserver']:
            sql_content += f"""-- Recursive CTE
CREATE VIEW {domain}.hierarchy AS
WITH RECURSIVE hierarchy_tree AS (
    SELECT 
        {tables[0][:-1]}_id,
        name,
        {tables[0][:-1]}_id as root_id,
        1 as level
    FROM {domain}.{tables[0]}
    WHERE {tables[0][:-1]}_id IN (SELECT MIN({tables[0][:-1]}_id) FROM {domain}.{tables[0]})
    
    UNION ALL
    
    SELECT 
        t.{tables[0][:-1]}_id,
        t.name,
        ht.root_id,
        ht.level + 1
    FROM {domain}.{tables[0]} t
    JOIN hierarchy_tree ht ON t.{tables[0][:-1]}_id = ht.{tables[0][:-1]}_id + 1
    WHERE ht.level < 5
)
SELECT * FROM hierarchy_tree;

"""
        
        # Materialized View (PostgreSQL/Oracle)
        if database in ['postgresql', 'oracle']:
            sql_content += f"""-- Materialized View
CREATE MATERIALIZED VIEW {domain}.{tables[1]}_stats AS
SELECT 
    {tables[0][:-1]}_id,
    COUNT(*) as total_count,
    SUM(amount) as total_amount,
    AVG(amount) as avg_amount
FROM {domain}.{tables[1]}
GROUP BY {tables[0][:-1]}_id;

"""
        
        # Use Volume-compatible file write
        file_path = str(schema_dir / file_name)
        if not write_file_content(file_path, sql_content):
            raise RuntimeError(f"Failed to write {file_name}")
    
    def generate_functions_with_subqueries(self, schema_dir: Path, database: str, domain: str, tables: List[str]):
        """Generate functions with subqueries"""
        file_name = f"{database}-functions.sql"
        sql_content = f"-- {database.upper()} Functions with subqueries for {domain} domain\n\n"
        
        if database == "postgresql":
            sql_content += f"""-- Function with subquery
CREATE FUNCTION {domain}.get_above_average_count() RETURNS INT AS $$
BEGIN
    RETURN (
        SELECT COUNT(*) 
        FROM {domain}.{tables[2]} 
        WHERE amount > (
            SELECT AVG(amount) FROM {domain}.{tables[2]}
        )
    );
END;
$$ LANGUAGE plpgsql;

-- Function with correlated subquery
CREATE FUNCTION {domain}.get_rank(target_id INT) RETURNS INT AS $$
BEGIN
    RETURN (
        SELECT COUNT(*) + 1
        FROM {domain}.{tables[2]} t1
        WHERE t1.amount > (
            SELECT t2.amount 
            FROM {domain}.{tables[2]} t2 
            WHERE t2.{tables[2][:-1]}_id = target_id
        )
    );
END;
$$ LANGUAGE plpgsql;

-- Function with CTE
CREATE FUNCTION {domain}.get_active_total() RETURNS DECIMAL AS $$
BEGIN
    RETURN (
        WITH active_records AS (
            SELECT * FROM {domain}.{tables[0]}
            WHERE status = 'active'
        )
        SELECT COALESCE(SUM((SELECT COUNT(*) FROM {domain}.{tables[1]} t WHERE t.{tables[0][:-1]}_id = ar.{tables[0][:-1]}_id)), 0)
        FROM active_records ar
    );
END;
$$ LANGUAGE plpgsql;

"""
        elif database == "oracle":
            sql_content += f"""-- Oracle function with subquery
CREATE OR REPLACE FUNCTION {domain}.get_above_average_count RETURN NUMBER IS
    v_count NUMBER;
BEGIN
    SELECT COUNT(*) INTO v_count
    FROM {domain}.{tables[2]}
    WHERE amount > (SELECT AVG(amount) FROM {domain}.{tables[2]});
    RETURN v_count;
END;
/

-- Oracle function calling another function
CREATE OR REPLACE FUNCTION {domain}.get_total_active RETURN NUMBER IS
    v_count NUMBER;
BEGIN
    v_count := {domain}.get_above_average_count();
    RETURN v_count * 2;
END;
/

"""
        else:
            # SQL Server / MySQL
            sql_content += f"""-- Function with subquery
CREATE FUNCTION {domain}.get_above_average_count() RETURNS INT AS
BEGIN
    DECLARE @count INT;
    SELECT @count = COUNT(*) 
    FROM {domain}.{tables[2]}
    WHERE amount > (SELECT AVG(amount) FROM {domain}.{tables[2]});
    RETURN @count;
END;

"""
        
        # Use Volume-compatible file write
        file_path = str(schema_dir / file_name)
        if not write_file_content(file_path, sql_content):
            raise RuntimeError(f"Failed to write {file_name}")
    
    def generate_procedures_with_logic(self, schema_dir: Path, database: str, domain: str, tables: List[str]):
        """Generate procedures with temp tables and complex logic"""
        file_name = f"{database}-procedures.sql"
        sql_content = f"-- {database.upper()} Procedures for {domain} domain\n\n"
        
        if database == "postgresql":
            sql_content += f"""-- Procedure with temp table
CREATE PROCEDURE {domain}.update_{tables[0]}_batch() AS $$
BEGIN
    -- Create temp table
    CREATE TEMP TABLE IF NOT EXISTS temp_{tables[0]}_updates (
        {tables[0][:-1]}_id INT,
        new_status VARCHAR(20)
    );
    
    -- Populate temp table
    INSERT INTO temp_{tables[0]}_updates
    SELECT {tables[0][:-1]}_id, 'processed'
    FROM {domain}.{tables[0]}
    WHERE status = 'pending';
    
    -- Update from temp table
    UPDATE {domain}.{tables[0]} t
    SET status = tu.new_status, updated_at = NOW()
    FROM temp_{tables[0]}_updates tu
    WHERE t.{tables[0][:-1]}_id = tu.{tables[0][:-1]}_id;
    
    -- Clean up
    DROP TABLE temp_{tables[0]}_updates;
END;
$$ LANGUAGE plpgsql;

-- Procedure calling function
CREATE PROCEDURE {domain}.process_and_log() AS $$
DECLARE
    v_count INT;
BEGIN
    v_count := {domain}.get_above_average_count();
    
    INSERT INTO {domain}.audit_log (table_name, action, row_id, timestamp)
    VALUES ('{tables[0]}', 'PROCESSED', v_count, NOW());
END;
$$ LANGUAGE plpgsql;

"""
        elif database == "oracle":
            sql_content += f"""-- Oracle procedure
CREATE OR REPLACE PROCEDURE {domain}.update_{tables[0]}_stats IS
    v_count NUMBER;
BEGIN
    -- Use function
    v_count := {domain}.get_above_average_count();
    
    UPDATE {domain}.{tables[0]} SET updated_at = SYSDATE;
    
    INSERT INTO {domain}.audit_log (table_name, action, row_id, timestamp)
    VALUES ('{tables[0]}', 'UPDATE', v_count, SYSDATE);
    
    COMMIT;
END;
/

"""
        else:
            sql_content += f"""-- Procedure
CREATE PROCEDURE {domain}.update_{tables[0]}_stats AS
BEGIN
    UPDATE {domain}.{tables[0]} SET updated_at = GETDATE();
    
    INSERT INTO {domain}.audit_log (table_name, action, timestamp)
    VALUES ('{tables[0]}', 'UPDATE', GETDATE());
END;

"""
        
        # Use Volume-compatible file write
        file_path = str(schema_dir / file_name)
        if not write_file_content(file_path, sql_content):
            raise RuntimeError(f"Failed to write {file_name}")
    
    def generate_triggers(self, schema_dir: Path, database: str, domain: str, tables: List[str]):
        """Generate triggers"""
        file_name = f"{database}-triggers.sql"
        sql_content = f"-- {database.upper()} Triggers for {domain} domain\n\n"
        
        if database == "postgresql":
            # Trigger function
            sql_content += f"""-- Trigger function for audit
CREATE FUNCTION {domain}.audit_{tables[0]}_changes()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO {domain}.audit_log (table_name, action, row_id, timestamp)
    VALUES ('{tables[0]}', TG_OP, NEW.{tables[0][:-1]}_id, NOW());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger
CREATE TRIGGER {tables[0]}_audit_trigger
AFTER INSERT OR UPDATE OR DELETE ON {domain}.{tables[0]}
FOR EACH ROW
EXECUTE FUNCTION {domain}.audit_{tables[0]}_changes();

-- Trigger that modifies another table
CREATE FUNCTION {domain}.update_{tables[1]}_on_{tables[0]}_change()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE {domain}.{tables[1]}
    SET updated_at = NOW()
    WHERE {tables[0][:-1]}_id = NEW.{tables[0][:-1]}_id;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER {tables[0]}_cascade_update
AFTER UPDATE ON {domain}.{tables[0]}
FOR EACH ROW
EXECUTE FUNCTION {domain}.update_{tables[1]}_on_{tables[0]}_change();

"""
        elif database == "oracle":
            sql_content += f"""-- Oracle trigger
CREATE OR REPLACE TRIGGER {domain}.{tables[0]}_audit_trigger
AFTER INSERT OR UPDATE OR DELETE ON {domain}.{tables[0]}
FOR EACH ROW
BEGIN
    INSERT INTO {domain}.audit_log (table_name, action, row_id, timestamp)
    VALUES ('{tables[0]}', CASE 
        WHEN INSERTING THEN 'INSERT'
        WHEN UPDATING THEN 'UPDATE'
        WHEN DELETING THEN 'DELETE'
    END, :NEW.{tables[0][:-1]}_id, SYSDATE);
END;
/

"""
        else:
            # SQL Server / MySQL
            sql_content += f"""-- Trigger
CREATE TRIGGER {tables[0]}_audit_trigger
ON {domain}.{tables[0]}
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
    INSERT INTO {domain}.audit_log (table_name, action, timestamp)
    VALUES ('{tables[0]}', 'CHANGE', GETDATE());
END;

"""
        
        # Use Volume-compatible file write
        file_path = str(schema_dir / file_name)
        if not write_file_content(file_path, sql_content):
            raise RuntimeError(f"Failed to write {file_name}")
    
    def generate_comprehensive_dependency_json(self, schema_dir: Path, database: str, domain: str, schema_name: str, tables: List[str]):
        """Generate comprehensive dependency JSON with ALL types"""
        
        nodes = []
        edges = []
        
        # Get database-specific supported types
        db_support = get_supported_types_for_database(database.upper())
        
        # ========== NODES ==========
        
        # 1. Tables (Phase 1)
        for table in tables:
            nodes.append({
                "id": f"{domain}.{table}",
                "type": "table",
                "source_file": f"{database}-tables.sql"
            })
        
        # Audit log table
        nodes.append({
            "id": f"{domain}.audit_log",
            "type": "table",
            "source_file": f"{database}-tables.sql"
        })
        
        # 2. Views with CTEs (Phase 1 & 2)
        if database in ['postgresql', 'oracle', 'sqlserver']:
            # CTEs
            nodes.append({
                "id": f"{domain}.active_{tables[0]}",
                "type": "cte",
                "source_file": f"{database}-views.sql",
                "parent_object": f"{domain}.{tables[0]}_summary"
            })
            nodes.append({
                "id": f"{domain}.recent_{tables[1]}",
                "type": "cte",
                "source_file": f"{database}-views.sql",
                "parent_object": f"{domain}.{tables[0]}_summary"
            })
            
            # View using CTEs
            nodes.append({
                "id": f"{domain}.{tables[0]}_summary",
                "type": "view",
                "source_file": f"{database}-views.sql"
            })
            
            # Recursive CTE view
            nodes.append({
                "id": f"{domain}.hierarchy",
                "type": "view",
                "source_file": f"{database}-views.sql"
            })
        else:
            # MySQL fallback
            nodes.append({
                "id": f"{domain}.{tables[0]}_summary",
                "type": "view",
                "source_file": f"{database}-views.sql"
            })
        
        # View with subquery
        nodes.append({
            "id": f"{domain}.above_average_{tables[2]}",
            "type": "view",
            "source_file": f"{database}-views.sql"
        })
        
        # 3. Materialized View (PostgreSQL/Oracle)
        if database in ['postgresql', 'oracle']:
            nodes.append({
                "id": f"{domain}.{tables[1]}_stats",
                "type": "materialized_view",
                "source_file": f"{database}-views.sql"
            })
        
        # 4. Functions (Phase 1 & 2)
        nodes.append({
            "id": f"{domain}.get_above_average_count",
            "type": "function",
            "source_file": f"{database}-functions.sql"
        })
        
        if database == "postgresql":
            nodes.append({
                "id": f"{domain}.get_rank",
                "type": "function",
                "source_file": f"{database}-functions.sql"
            })
            nodes.append({
                "id": f"{domain}.get_active_total",
                "type": "function",
                "source_file": f"{database}-functions.sql"
            })
        elif database == "oracle":
            nodes.append({
                "id": f"{domain}.get_total_active",
                "type": "function",
                "source_file": f"{database}-functions.sql"
            })
        
        # 5. Procedures (Phase 1 & 3)
        if database == "postgresql":
            nodes.append({
                "id": f"{domain}.update_{tables[0]}_batch",
                "type": "procedure",
                "source_file": f"{database}-procedures.sql"
            })
            nodes.append({
                "id": f"{domain}.process_and_log",
                "type": "procedure",
                "source_file": f"{database}-procedures.sql"
            })
        else:
            nodes.append({
                "id": f"{domain}.update_{tables[0]}_stats",
                "type": "procedure",
                "source_file": f"{database}-procedures.sql"
            })
        
        # 6. Triggers (Phase 2)
        if database == "postgresql":
            # Trigger functions
            nodes.append({
                "id": f"{domain}.audit_{tables[0]}_changes",
                "type": "function",
                "source_file": f"{database}-triggers.sql",
                "is_trigger_function": True
            })
            nodes.append({
                "id": f"{domain}.update_{tables[1]}_on_{tables[0]}_change",
                "type": "function",
                "source_file": f"{database}-triggers.sql",
                "is_trigger_function": True
            })
            
            # Triggers
            nodes.append({
                "id": f"{domain}.{tables[0]}_audit_trigger",
                "type": "trigger",
                "source_file": f"{database}-triggers.sql",
                "trigger_timing": "after",
                "trigger_events": ["insert", "update", "delete"]
            })
            nodes.append({
                "id": f"{domain}.{tables[0]}_cascade_update",
                "type": "trigger",
                "source_file": f"{database}-triggers.sql",
                "trigger_timing": "after",
                "trigger_events": ["update"]
            })
        elif database == "oracle":
            nodes.append({
                "id": f"{domain}.{tables[0]}_audit_trigger",
                "type": "trigger",
                "source_file": f"{database}-triggers.sql",
                "trigger_timing": "after",
                "trigger_events": ["insert", "update", "delete"]
            })
        else:
            nodes.append({
                "id": f"{domain}.{tables[0]}_audit_trigger",
                "type": "trigger",
                "source_file": f"{database}-triggers.sql",
                "trigger_timing": "after",
                "trigger_events": ["insert", "update", "delete"]
            })
        
        # ========== EDGES ==========
        
        # 1. Foreign Key relationships (Phase 2)
        for i in range(1, len(tables)):
            edges.append({
                "from": f"{domain}.{tables[i]}",
                "to": f"{domain}.{tables[i-1]}",
                "type": "foreign_key"
            })
        
        # 2. CTE dependencies (Phase 2)
        if database in ['postgresql', 'oracle', 'sqlserver']:
            edges.append({
                "from": f"{domain}.active_{tables[0]}",
                "to": f"{domain}.{tables[0]}",
                "type": "cte_dependency"
            })
            edges.append({
                "from": f"{domain}.recent_{tables[1]}",
                "to": f"{domain}.{tables[1]}",
                "type": "cte_dependency"
            })
            
            # View uses CTEs
            edges.append({
                "from": f"{domain}.{tables[0]}_summary",
                "to": f"{domain}.active_{tables[0]}",
                "type": "view_uses_cte"
            })
            edges.append({
                "from": f"{domain}.{tables[0]}_summary",
                "to": f"{domain}.recent_{tables[1]}",
                "type": "view_uses_cte"
            })
            
            # Recursive CTE (Phase 3)
            edges.append({
                "from": f"{domain}.hierarchy",
                "to": f"{domain}.{tables[0]}",
                "type": "recursive_cte"
            })
        else:
            # MySQL: View with subquery
            edges.append({
                "from": f"{domain}.{tables[0]}_summary",
                "to": f"{domain}.{tables[0]}",
                "type": "subquery_dependency"
            })
            edges.append({
                "from": f"{domain}.{tables[0]}_summary",
                "to": f"{domain}.{tables[1]}",
                "type": "correlated_subquery"
            })
        
        # 3. Subquery dependencies (Phase 2)
        edges.append({
            "from": f"{domain}.above_average_{tables[2]}",
            "to": f"{domain}.{tables[2]}",
            "type": "subquery_dependency"
        })
        
        # 4. Materialized View dependencies (Phase 2)
        if database in ['postgresql', 'oracle']:
            edges.append({
                "from": f"{domain}.{tables[1]}_stats",
                "to": f"{domain}.{tables[1]}",
                "type": "mview_dependency"
            })
        
        # 5. Function dependencies (Phase 1 & 2)
        edges.append({
            "from": f"{domain}.get_above_average_count",
            "to": f"{domain}.{tables[2]}",
            "type": "subquery_dependency"
        })
        
        if database == "postgresql":
            edges.append({
                "from": f"{domain}.get_rank",
                "to": f"{domain}.{tables[2]}",
                "type": "correlated_subquery"
            })
            edges.append({
                "from": f"{domain}.get_active_total",
                "to": f"{domain}.{tables[0]}",
                "type": "function_uses_cte"
            })
            edges.append({
                "from": f"{domain}.get_active_total",
                "to": f"{domain}.{tables[1]}",
                "type": "subquery_dependency"
            })
        elif database == "oracle":
            # Function calls function (Phase 3)
            edges.append({
                "from": f"{domain}.get_total_active",
                "to": f"{domain}.get_above_average_count",
                "type": "function_calls_function"
            })
        
        # 6. Procedure dependencies (Phase 1 & 3)
        if database == "postgresql":
            edges.append({
                "from": f"{domain}.update_{tables[0]}_batch",
                "to": f"{domain}.{tables[0]}",
                "type": "procedure_dependency"
            })
            edges.append({
                "from": f"{domain}.process_and_log",
                "to": f"{domain}.get_above_average_count",
                "type": "procedure_dependency"
            })
            edges.append({
                "from": f"{domain}.process_and_log",
                "to": f"{domain}.audit_log",
                "type": "procedure_dependency"
            })
        else:
            edges.append({
                "from": f"{domain}.update_{tables[0]}_stats",
                "to": f"{domain}.{tables[0]}",
                "type": "procedure_dependency"
            })
            if database == "oracle":
                edges.append({
                    "from": f"{domain}.update_{tables[0]}_stats",
                    "to": f"{domain}.get_above_average_count",
                    "type": "procedure_dependency"
                })
            edges.append({
                "from": f"{domain}.update_{tables[0]}_stats",
                "to": f"{domain}.audit_log",
                "type": "procedure_dependency"
            })
        
        # 7. Trigger dependencies (Phase 2)
        if database == "postgresql":
            edges.append({
                "from": f"{domain}.{tables[0]}_audit_trigger",
                "to": f"{domain}.{tables[0]}",
                "type": "trigger_on_table"
            })
            edges.append({
                "from": f"{domain}.{tables[0]}_audit_trigger",
                "to": f"{domain}.audit_{tables[0]}_changes",
                "type": "trigger_executes_function"
            })
            edges.append({
                "from": f"{domain}.audit_{tables[0]}_changes",
                "to": f"{domain}.audit_log",
                "type": "function_dependency"
            })
            
            edges.append({
                "from": f"{domain}.{tables[0]}_cascade_update",
                "to": f"{domain}.{tables[0]}",
                "type": "trigger_on_table"
            })
            edges.append({
                "from": f"{domain}.{tables[0]}_cascade_update",
                "to": f"{domain}.update_{tables[1]}_on_{tables[0]}_change",
                "type": "trigger_executes_function"
            })
            edges.append({
                "from": f"{domain}.update_{tables[1]}_on_{tables[0]}_change",
                "to": f"{domain}.{tables[1]}",
                "type": "trigger_modifies_table"
            })
        else:
            edges.append({
                "from": f"{domain}.{tables[0]}_audit_trigger",
                "to": f"{domain}.{tables[0]}",
                "type": "trigger_on_table"
            })
            edges.append({
                "from": f"{domain}.{tables[0]}_audit_trigger",
                "to": f"{domain}.audit_log",
                "type": "trigger_modifies_table"
            })
        
        # Create comprehensive JSON
        dependency_json = {
            "schema_name": schema_name,
            "database": database.upper(),
            "domain": domain,
            "files": [
                f"{database}-tables.sql",
                f"{database}-views.sql",
                f"{database}-functions.sql",
                f"{database}-procedures.sql",
                f"{database}-triggers.sql"
            ],
            "nodes": nodes,
            "edges": edges,
            "metadata": {
                "phase": "1+2+3",
                "has_ctes": database in ['postgresql', 'oracle', 'sqlserver'],
                "has_triggers": True,
                "has_subqueries": True,
                "has_foreign_keys": True,
                "has_materialized_views": database in ['postgresql', 'oracle'],
                "has_recursive_ctes": database in ['postgresql', 'oracle', 'sqlserver'],
                "complexity_level": "advanced",
                "total_node_types": len(set(n["type"] for n in nodes)),
                "total_edge_types": len(set(e["type"] for e in edges))
            }
        }
        
        # Use Volume-compatible file write
        file_path = str(schema_dir / "schema_dependencies.json")
        json_content = json.dumps(dependency_json, indent=2)
        if not write_file_content(file_path, json_content):
            raise RuntimeError(f"Failed to write schema_dependencies.json")


def main():
    parser = argparse.ArgumentParser(description='Generate enhanced training data with comprehensive dependency types')
    parser.add_argument('--output-dir', type=str, default='./data/sql_sources',
                       help='Output directory for generated schemas')
    parser.add_argument('--num-schemas', type=int, default=700,
                       help='Total number of schemas to generate')
    parser.add_argument('--train-ratio', type=float, default=0.70,
                       help='Training set ratio')
    parser.add_argument('--val-ratio', type=float, default=0.15,
                       help='Validation set ratio')
    parser.add_argument('--test-ratio', type=float, default=0.15,
                       help='Test set ratio')
    
    args = parser.parse_args()
    
    print("=" * 80)
    print("🚀 ENHANCED TRAINING DATA GENERATOR (Phases 1+2+3)")
    print("=" * 80)
    print(f"Output: {args.output_dir}")
    print(f"Schemas: {args.num_schemas}")
    print(f"Split: {args.train_ratio:.0%} train / {args.val_ratio:.0%} val / {args.test_ratio:.0%} test")
    print("=" * 80)
    
    generator = EnhancedSQLGenerator(args.output_dir)
    total = generator.generate_all_schemas(
        num_schemas=args.num_schemas,
        train_ratio=args.train_ratio,
        val_ratio=args.val_ratio,
        test_ratio=args.test_ratio
    )
    
    print("\n" + "=" * 80)
    print(f"✅ GENERATION COMPLETE!")
    print(f"✅ Generated {total} enhanced schemas")
    print(f"✅ Output directory: {args.output_dir}")
    print("\n📋 Next Steps:")
    print("   1. Run: python validate_training_data.py")
    print("   2. Review validation report")
    print("   3. Train model with enhanced data")
    print("=" * 80)


if __name__ == "__main__":
    main()

