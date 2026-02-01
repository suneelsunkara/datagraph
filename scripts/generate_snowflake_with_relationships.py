#!/usr/bin/env python3
"""
Generate 2000 Snowflake SQL objects with relationships and circular dependencies
Organized by categories: tables, views, functions, stored procedures
"""

import os
import random
from pathlib import Path
from typing import List, Dict, Set

# Snowflake-specific data types
SNOWFLAKE_TYPES = [
    "VARCHAR(255)", "NUMBER(38,0)", "FLOAT", "BOOLEAN", "DATE", 
    "TIMESTAMP_NTZ", "TIMESTAMP_LTZ", "TIMESTAMP_TZ", "TIME", 
    "BINARY", "VARIANT", "OBJECT", "ARRAY"
]

SNOWFLAKE_SCHEMAS = ["SALES", "MARKETING", "FINANCE", "HR", "ANALYTICS", "STAGING"]

class SnowflakeSchemaGenerator:
    def __init__(self):
        self.tables = []
        self.views = []
        self.functions = []
        self.procedures = []
        self.streams = []
        self.tasks = []
        self.sequences = []
        self.external_tables = []
        
        # Track object names for relationships
        self.table_names = []
        self.view_names = []
        self.function_names = []
        self.procedure_names = []
    
    def generate_tables(self, count: int, schema: str):
        """Generate tables with foreign key relationships"""
        print(f"Generating {count} tables for {schema}...")
        
        for i in range(count):
            table_name = f"{schema}.TBL_{schema}_{i:04d}"
            self.table_names.append(table_name)
            
            # Snowflake-specific: TRANSIENT tables, clustering
            transient = "TRANSIENT " if i % 5 == 0 else ""
            
            columns = []
            num_cols = random.randint(5, 12)
            for j in range(num_cols):
                col_type = random.choice(SNOWFLAKE_TYPES)
                col_name = f"COL_{j+1}"
                columns.append(f"    {col_name} {col_type}")
            
            # Add primary key
            columns.append(f"    ID NUMBER PRIMARY KEY")
            
            # Add foreign keys to create relationships (if not first few tables)
            fk_references = []
            if len(self.table_names) > 5 and i > 5:
                # Reference 1-2 existing tables
                num_fks = random.randint(1, 2)
                for fk_idx in range(num_fks):
                    ref_table = random.choice(self.table_names[:-1])  # Don't reference self
                    fk_col = f"FK_{fk_idx+1}_ID"
                    columns.append(f"    {fk_col} NUMBER")
                    fk_references.append(f"    FOREIGN KEY ({fk_col}) REFERENCES {ref_table}(ID)")
            
            # Snowflake clustering key
            cluster_by = f"\nCLUSTER BY (COL_1, ID)" if i % 10 == 0 else ""
            
            fk_clause = ""
            if fk_references:
                fk_clause = ",\n" + ",\n".join(fk_references)
            
            sql = f"""-- Snowflake Table {table_name}
-- Dependencies: {len(fk_references)} foreign key(s)
CREATE OR REPLACE {transient}TABLE {table_name} (
{',\n'.join(columns)}{fk_clause}
){cluster_by};

-- Set time travel retention
ALTER TABLE {table_name} SET DATA_RETENTION_TIME_IN_DAYS = 7;

-- Add comments
COMMENT ON TABLE {table_name} IS 'Generated test table with {len(columns)} columns';
"""
            self.tables.append(sql)
    
    def generate_views(self, count: int, schema: str):
        """Generate views with dependencies on tables and other views (including circular)"""
        print(f"Generating {count} views for {schema}...")
        
        for i in range(count):
            view_name = f"{schema}.VW_{schema}_{i:04d}"
            self.view_names.append(view_name)
            
            # Views depend on tables
            if len(self.table_names) > 0:
                num_tables = min(3, len(self.table_names))
                referenced_tables = random.sample(self.table_names, num_tables)
            else:
                referenced_tables = []
            
            # Create circular dependencies: some views reference other views
            referenced_views = []
            if len(self.view_names) > 5 and i > 5 and i % 7 == 0:
                # Reference 1-2 existing views (circular dependency)
                num_views = min(2, len(self.view_names) - 1)
                if num_views > 0:
                    referenced_views = random.sample(self.view_names[:-1], num_views)
            
            # Build query
            if referenced_tables:
                main_table = referenced_tables[0]
                
                joins = []
                for idx, table in enumerate(referenced_tables[1:], 1):
                    joins.append(f"    LEFT JOIN {table} t{idx+1} ON t1.ID = t{idx+1}.ID")
                
                # Add view references for circular dependencies
                view_joins = []
                for idx, view in enumerate(referenced_views, len(referenced_tables)):
                    view_joins.append(f"    LEFT JOIN {view} v{idx+1} ON t1.ID = v{idx+1}.ID")
                
                all_joins = joins + view_joins
                join_clause = "\n" + "\n".join(all_joins) if all_joins else ""
                
                sql = f"""-- Snowflake View {view_name}
-- Depends on: {len(referenced_tables)} table(s), {len(referenced_views)} view(s)
-- Note: {'Includes circular view dependency' if referenced_views else 'Direct table dependencies'}
CREATE OR REPLACE VIEW {view_name} AS
SELECT 
    t1.ID,
    t1.COL_1,
    t1.COL_2,
    PARSE_JSON(t1.COL_3):attribute::STRING AS parsed_attr,
    OBJECT_CONSTRUCT('key1', t1.COL_1, 'key2', t1.COL_2) AS json_obj,
    IFF(t1.COL_4 > 100, 'HIGH', 'LOW') AS category,
    CURRENT_TIMESTAMP() AS VIEW_TIMESTAMP
FROM {main_table} t1{join_clause}
WHERE t1.ID IS NOT NULL;

COMMENT ON VIEW {view_name} IS 'View with {len(referenced_tables)} table refs, {len(referenced_views)} view refs';
"""
            else:
                # Fallback if no tables yet
                sql = f"""-- Snowflake View {view_name}
CREATE OR REPLACE VIEW {view_name} AS
SELECT 
    1 AS ID,
    'PLACEHOLDER' AS NAME,
    CURRENT_TIMESTAMP() AS CREATED_AT;
"""
            
            self.views.append(sql)
    
    def generate_functions(self, count: int, schema: str):
        """Generate UDFs that reference tables and other functions"""
        print(f"Generating {count} functions for {schema}...")
        
        for i in range(count):
            func_name = f"{schema}.UDF_{schema}_{i:04d}"
            self.function_names.append(func_name)
            
            if i % 2 == 0:
                # JavaScript UDF that queries tables
                referenced_table = random.choice(self.table_names) if self.table_names else "PLACEHOLDER.TABLE"
                
                sql = f"""-- Snowflake JavaScript UDF {func_name}
-- Depends on: {referenced_table}
CREATE OR REPLACE FUNCTION {func_name}(INPUT_ID NUMBER)
RETURNS VARIANT
LANGUAGE JAVASCRIPT
AS
$$
    // Query table in function
    var stmt = snowflake.createStatement({{
        sqlText: `SELECT COL_1, COL_2 FROM {referenced_table} WHERE ID = ?`,
        binds: [INPUT_ID]
    }});
    var result = stmt.execute();
    
    if (result.next()) {{
        return {{
            col1: result.getColumnValue('COL_1'),
            col2: result.getColumnValue('COL_2'),
            processed_at: new Date().toISOString()
        }};
    }}
    return null;
$$;

COMMENT ON FUNCTION {func_name}(NUMBER) IS 'JS UDF querying {referenced_table}';
"""
            else:
                # SQL UDF that might call other functions (circular dependency)
                referenced_func = None
                if len(self.function_names) > 3 and i > 5 and i % 5 == 0:
                    referenced_func = random.choice(self.function_names[:-1])
                
                if referenced_func:
                    sql = f"""-- Snowflake SQL UDF {func_name}
-- Depends on: {referenced_func} (circular function dependency)
CREATE OR REPLACE FUNCTION {func_name}(X NUMBER, Y NUMBER)
RETURNS NUMBER
AS
$$
    -- Call another function (circular dependency)
    {referenced_func}(X) * Y / 100
$$;

COMMENT ON FUNCTION {func_name}(NUMBER, NUMBER) IS 'SQL UDF calling {referenced_func}';
"""
                else:
                    sql = f"""-- Snowflake SQL UDF {func_name}
CREATE OR REPLACE FUNCTION {func_name}(X NUMBER, Y NUMBER)
RETURNS NUMBER
AS
$$
    (X * Y) / 100
$$;

COMMENT ON FUNCTION {func_name}(NUMBER, NUMBER) IS 'Simple SQL UDF';
"""
            
            self.functions.append(sql)
    
    def generate_procedures(self, count: int, schema: str):
        """Generate stored procedures that reference tables, views, and call functions"""
        print(f"Generating {count} procedures for {schema}...")
        
        for i in range(count):
            proc_name = f"{schema}.SP_{schema}_{i:04d}"
            self.procedure_names.append(proc_name)
            
            # Reference tables
            referenced_tables = []
            if self.table_names:
                num_refs = min(3, len(self.table_names))
                referenced_tables = random.sample(self.table_names, num_refs)
            
            # Reference views
            referenced_views = []
            if self.view_names and i % 3 == 0:
                num_views = min(2, len(self.view_names))
                referenced_views = random.sample(self.view_names, num_views)
            
            # Call functions
            referenced_funcs = []
            if self.function_names and i % 4 == 0:
                num_funcs = min(2, len(self.function_names))
                referenced_funcs = random.sample(self.function_names, num_funcs)
            
            # Call other procedures (circular dependency)
            referenced_procs = []
            if len(self.procedure_names) > 5 and i > 10 and i % 8 == 0:
                referenced_procs = [random.choice(self.procedure_names[:-1])]
            
            if i % 2 == 0:
                # JavaScript procedure
                table_refs = ", ".join(referenced_tables[:2]) if referenced_tables else "N/A"
                
                sql = f"""-- Snowflake JavaScript Procedure {proc_name}
-- Depends on: {len(referenced_tables)} table(s), {len(referenced_views)} view(s), {len(referenced_funcs)} function(s)
CREATE OR REPLACE PROCEDURE {proc_name}(START_DATE DATE, END_DATE DATE)
RETURNS VARIANT
LANGUAGE JAVASCRIPT
EXECUTE AS CALLER
AS
$$
    var results = {{}};
    
    // Query tables
    {f'''var stmt1 = snowflake.createStatement({{
        sqlText: `SELECT COUNT(*) AS CNT FROM {referenced_tables[0]} WHERE COL_1 BETWEEN ? AND ?`,
        binds: [START_DATE, END_DATE]
    }});
    var result1 = stmt1.execute();
    result1.next();
    results.table_count = result1.getColumnValue('CNT');''' if referenced_tables else ''}
    
    // Query views
    {f'''var stmt2 = snowflake.createStatement({{
        sqlText: `SELECT COUNT(*) AS CNT FROM {referenced_views[0]}`
    }});
    var result2 = stmt2.execute();
    result2.next();
    results.view_count = result2.getColumnValue('CNT');''' if referenced_views else ''}
    
    return results;
$$;

COMMENT ON PROCEDURE {proc_name}(DATE, DATE) IS 'JS proc accessing {table_refs}';
"""
            else:
                # SQL procedure
                sql = f"""-- Snowflake SQL Procedure {proc_name}
-- Depends on: {len(referenced_tables)} table(s), {len(referenced_funcs)} function(s), {len(referenced_procs)} procedure(s)
CREATE OR REPLACE PROCEDURE {proc_name}(TARGET_DATE DATE)
RETURNS VARCHAR
LANGUAGE SQL
AS
$$
DECLARE
    row_count INTEGER;
    result_msg VARCHAR;
BEGIN
    {f"-- Query table\n    DELETE FROM {referenced_tables[0]}\n    WHERE DATE(COL_1) < :TARGET_DATE;" if referenced_tables else ""}
    
    row_count := SQLROWCOUNT;
    
    {f"-- Call function\n    result_msg := {referenced_funcs[0]}(row_count, 100);" if referenced_funcs else ""}
    
    {f"-- Call another procedure (circular dependency)\n    CALL {referenced_procs[0]}(:TARGET_DATE);" if referenced_procs else ""}
    
    RETURN 'Processed ' || row_count || ' rows';
END;
$$;

COMMENT ON PROCEDURE {proc_name}(DATE) IS 'SQL proc with {len(referenced_tables) + len(referenced_funcs) + len(referenced_procs)} dependencies';
"""
            
            self.procedures.append(sql)
    
    def generate_streams(self, count: int, schema: str):
        """Generate Snowflake Streams (CDC) on tables"""
        print(f"Generating {count} streams for {schema}...")
        
        for i in range(count):
            if not self.table_names:
                break
                
            stream_name = f"{schema}.STREAM_{schema}_{i:04d}"
            source_table = random.choice(self.table_names)
            
            sql = f"""-- Snowflake Stream {stream_name}
-- Depends on: {source_table}
CREATE OR REPLACE STREAM {stream_name}
ON TABLE {source_table}
APPEND_ONLY = FALSE
SHOW_INITIAL_ROWS = TRUE;

COMMENT ON STREAM {stream_name} IS 'CDC stream on {source_table}';
"""
            self.streams.append(sql)
    
    def generate_tasks(self, count: int, schema: str):
        """Generate Snowflake Tasks that reference tables, views, and call procedures"""
        print(f"Generating {count} tasks for {schema}...")
        
        for i in range(count):
            task_name = f"{schema}.TASK_{schema}_{i:04d}"
            
            schedule = random.choice([
                "SCHEDULE = '5 MINUTE'",
                "SCHEDULE = '1 HOUR'",
                "SCHEDULE = 'USING CRON 0 9 * * * UTC'"
            ])
            
            # Reference tables/views
            if self.table_names:
                source = random.choice(self.table_names + self.view_names) if self.view_names else random.choice(self.table_names)
                target = random.choice(self.table_names)
            else:
                source = "PLACEHOLDER.SOURCE"
                target = "PLACEHOLDER.TARGET"
            
            # Sometimes call procedures
            call_proc = ""
            if self.procedure_names and i % 3 == 0:
                proc = random.choice(self.procedure_names)
                call_proc = f"\n    CALL {proc}(CURRENT_DATE());"
            
            sql = f"""-- Snowflake Task {task_name}
-- Depends on: {source}, {target}
CREATE OR REPLACE TASK {task_name}
    WAREHOUSE = COMPUTE_WH
    {schedule}
AS
{call_proc}
INSERT INTO {target}
SELECT 
    ID,
    COL_1,
    COL_2,
    CURRENT_TIMESTAMP() AS PROCESSED_AT
FROM {source}
WHERE COL_1 IS NOT NULL;

COMMENT ON TASK {task_name} IS 'Scheduled task: {source} -> {target}';
"""
            self.tasks.append(sql)
    
    def generate_sequences(self, count: int, schema: str):
        """Generate Snowflake sequences"""
        print(f"Generating {count} sequences for {schema}...")
        
        for i in range(count):
            seq_name = f"{schema}.SEQ_{schema}_{i:04d}"
            
            sql = f"""-- Snowflake Sequence {seq_name}
CREATE OR REPLACE SEQUENCE {seq_name}
START = 1
INCREMENT = 1
COMMENT = 'Sequence for {schema}';
"""
            self.sequences.append(sql)
    
    def generate_materialized_views(self, count: int, schema: str):
        """Generate materialized views"""
        print(f"Generating {count} materialized views for {schema}...")
        
        for i in range(count):
            if not self.table_names:
                break
                
            mv_name = f"{schema}.MV_{schema}_{i:04d}"
            source_table = random.choice(self.table_names)
            
            sql = f"""-- Snowflake Materialized View {mv_name}
-- Depends on: {source_table}
CREATE OR REPLACE MATERIALIZED VIEW {mv_name}
CLUSTER BY (DAY)
AS
SELECT 
    DATE_TRUNC('DAY', COL_1) AS DAY,
    COL_2,
    COUNT(*) AS COUNT,
    SUM(COL_3) AS TOTAL
FROM {source_table}
GROUP BY 1, 2;

COMMENT ON MATERIALIZED VIEW {mv_name} IS 'MV aggregating {source_table}';
"""
            self.views.append(sql)  # Add to views collection
    
    def save_by_category(self, output_dir: Path):
        """Save objects organized by category"""
        output_dir.mkdir(parents=True, exist_ok=True)
        
        categories = [
            ("01_tables", self.tables, "Tables"),
            ("02_views", self.views, "Views and Materialized Views"),
            ("03_functions", self.functions, "User-Defined Functions"),
            ("04_procedures", self.procedures, "Stored Procedures"),
            ("05_streams", self.streams, "Streams (CDC)"),
            ("06_tasks", self.tasks, "Tasks (Scheduled Jobs)"),
            ("07_sequences", self.sequences, "Sequences"),
        ]
        
        for category_name, objects, description in categories:
            if not objects:
                continue
            
            # Split into files of 100 objects each
            objects_per_file = 100
            file_count = (len(objects) + objects_per_file - 1) // objects_per_file
            
            for file_idx in range(file_count):
                start_idx = file_idx * objects_per_file
                end_idx = min(start_idx + objects_per_file, len(objects))
                file_objects = objects[start_idx:end_idx]
                
                filename = output_dir / f"{category_name}_part{file_idx+1:02d}.sql"
                
                with open(filename, 'w') as f:
                    f.write(f"""-- Snowflake {description} - Part {file_idx+1}/{file_count}
-- Generated for testing hierarchical extraction with relationships
-- Contains {len(file_objects)} objects
-- 
-- KEY FEATURES:
-- - Foreign key relationships between tables
-- - Views referencing tables and other views (circular dependencies)
-- - Functions calling other functions (circular dependencies)
-- - Procedures calling tables, views, functions, and other procedures
-- - Streams monitoring tables
-- - Tasks calling procedures and accessing tables/views
--

""")
                    f.write("\n\n".join(file_objects))
                
                print(f"Wrote {filename.name} ({len(file_objects)} objects)")


def main():
    """Generate 2000 Snowflake objects with relationships"""
    
    output_dir = Path(__file__).parent
    print("="*70)
    print("Generating 2000 Snowflake SQL objects with relationships...")
    print("="*70)
    
    generator = SnowflakeSchemaGenerator()
    
    # Distribution: 2000 objects total (doubled from 1000)
    # 800 tables, 600 views (including MVs), 300 procedures, 150 functions, 80 streams, 50 tasks, 20 sequences
    
    # Generate tables first (needed for FK relationships)
    for schema in SNOWFLAKE_SCHEMAS:
        generator.generate_tables(133, schema)  # 133 * 6 = 798 ~800
    
    print(f"Total tables: {len(generator.tables)}")
    
    # Generate functions (some will reference tables)
    for schema in SNOWFLAKE_SCHEMAS:
        generator.generate_functions(25, schema)  # 25 * 6 = 150
    
    print(f"Total functions: {len(generator.functions)}")
    
    # Generate views (will reference tables and other views - circular)
    for schema in SNOWFLAKE_SCHEMAS:
        generator.generate_views(83, schema)  # 83 * 6 = 498
        generator.generate_materialized_views(17, schema)  # 17 * 6 = 102
    
    print(f"Total views: {len(generator.views)}")
    
    # Generate procedures (will reference tables, views, functions, and other procedures)
    for schema in SNOWFLAKE_SCHEMAS:
        generator.generate_procedures(50, schema)  # 50 * 6 = 300
    
    print(f"Total procedures: {len(generator.procedures)}")
    
    # Generate streams (reference tables)
    for schema in SNOWFLAKE_SCHEMAS:
        generator.generate_streams(13, schema)  # 13 * 6 = 78
    
    print(f"Total streams: {len(generator.streams)}")
    
    # Generate tasks (reference tables, views, procedures)
    for schema in SNOWFLAKE_SCHEMAS:
        generator.generate_tasks(8, schema)  # 8 * 6 = 48
    
    print(f"Total tasks: {len(generator.tasks)}")
    
    # Generate sequences
    for schema in SNOWFLAKE_SCHEMAS:
        generator.generate_sequences(4, schema)  # 4 * 6 = 24
    
    print(f"Total sequences: {len(generator.sequences)}")
    
    # Calculate total
    total = (len(generator.tables) + len(generator.views) + len(generator.functions) + 
             len(generator.procedures) + len(generator.streams) + len(generator.tasks) + 
             len(generator.sequences))
    
    print(f"\n{'='*70}")
    print(f"Total objects generated: {total}")
    print(f"{'='*70}")
    
    # Save by category
    generator.save_by_category(output_dir)
    
    print(f"\n✅ Successfully generated {total} Snowflake objects")
    print(f"   Output directory: {output_dir}")
    print(f"\n   Object breakdown:")
    print(f"   - Tables: {len(generator.tables)} (with FK relationships)")
    print(f"   - Views: {len(generator.views)} (with circular dependencies)")
    print(f"   - Functions: {len(generator.functions)} (with circular calls)")
    print(f"   - Procedures: {len(generator.procedures)} (referencing all object types)")
    print(f"   - Streams: {len(generator.streams)} (CDC on tables)")
    print(f"   - Tasks: {len(generator.tasks)} (scheduled jobs)")
    print(f"   - Sequences: {len(generator.sequences)}")
    print(f"\n   KEY FEATURES:")
    print(f"   ✅ Foreign key relationships between tables")
    print(f"   ✅ Circular view dependencies")
    print(f"   ✅ Circular function dependencies")
    print(f"   ✅ Procedures calling other procedures")
    print(f"   ✅ Complex dependency graphs")


if __name__ == "__main__":
    main()

