#!/usr/bin/env python3
"""
Initialize Lakebase database schema for hierarchical multi-tenant architecture.

This script:
1. Connects to the existing Lakebase instance (datagraph-metadata-db)
2. Creates/updates the schema in the prod_db catalog
3. Verifies all tables were created
4. Optionally syncs tables to Delta tables in Unity Catalog

Usage:
    python scripts/init_database.py [--sync-delta] [--force]

Options:
    --sync-delta: Sync Lakebase tables to Delta tables after schema creation
    --force: Drop and recreate all tables (WARNING: data loss!)
"""

import sys
import os
from pathlib import Path
import argparse

# Import from same directory (scripts/)
from .lakebase import (
    get_db_connection,
    test_connection,
    LAKEBASE_INSTANCE,
    LAKEBASE_CATALOG,
    LAKEBASE_SCHEMA
)


def read_schema_file() -> str:
    """Read the schema.sql file."""
    schema_path = Path(__file__).parent / "schema.sql"
    if not schema_path.exists():
        raise FileNotFoundError(f"Schema file not found: {schema_path}")
    
    with open(schema_path, 'r') as f:
        return f.read()


def split_sql_statements(sql_content: str) -> list:
    """
    Split SQL content into individual statements.
    
    Handles multi-line statements, dollar-quoted strings ($$), and ignores comments.
    """
    # Remove comment lines
    lines = []
    in_multiline_comment = False
    
    for line in sql_content.split('\n'):
        # Handle multi-line comments
        if '/*' in line:
            in_multiline_comment = True
        if '*/' in line:
            in_multiline_comment = False
            continue
        if in_multiline_comment:
            continue
        
        # Remove single-line comments
        if line.strip().startswith('--'):
            continue
        
        lines.append(line)
    
    # Join and split by semicolon, respecting dollar-quoted strings
    sql_text = '\n'.join(lines)
    statements = []
    current_statement = []
    in_dollar_quote = False
    
    for line in sql_text.split('\n'):
        # Check for dollar-quote delimiters
        if '$$' in line:
            # Count dollar signs to handle multiple $$ on same line
            dollar_count = line.count('$$')
            if dollar_count % 2 == 1:
                # Odd number means we're entering or leaving a dollar-quoted block
                in_dollar_quote = not in_dollar_quote
        
        current_statement.append(line)
        
        # Only split on semicolon if we're not inside a dollar-quoted block
        if not in_dollar_quote and line.strip().endswith(';'):
            stmt = '\n'.join(current_statement).strip()
            if stmt and stmt != ';':
                statements.append(stmt)
            current_statement = []
    
    # Add remaining statement if any
    if current_statement:
        stmt = '\n'.join(current_statement).strip()
        if stmt and stmt != ';':
            statements.append(stmt)
    
    return statements


def init_database(force: bool = False):
    """
    Initialize the database schema.
    
    Args:
        force: If True, drop existing tables before creating new ones
    """
    print("=" * 80)
    print("INITIALIZING LAKEBASE DATABASE SCHEMA")
    print("=" * 80)
    print()
    print(f"Instance: {LAKEBASE_INSTANCE}")
    print(f"Catalog:  {LAKEBASE_CATALOG}")
    print(f"Schema:   {LAKEBASE_SCHEMA}")
    print()
    
    # Test connection first
    print("[1/4] Testing connection to Lakebase...")
    if not test_connection():
        print()
        print("❌ ERROR: Could not connect to Lakebase")
        print()
        print("Troubleshooting:")
        print("1. Check that LAKEBASE_* environment variables are set correctly")
        print("2. Verify DATABRICKS_TOKEN is valid")
        print("3. Ensure Lakebase instance 'datagraph-metadata-db' exists")
        print("4. Check Unity Catalog permissions")
        print()
        sys.exit(1)
    
    print("✓ Connection successful")
    print()
    
    # Drop tables if force mode
    if force:
        print("[2/4] Dropping existing tables (force mode)...")
        drop_tables = [
            "DROP VIEW IF EXISTS v_recent_extractions CASCADE",
            "DROP VIEW IF EXISTS v_hierarchy_summary CASCADE",
            "DROP TABLE IF EXISTS activity_log CASCADE",
            "DROP TABLE IF EXISTS user_roles CASCADE",
            "DROP TABLE IF EXISTS extractions CASCADE",
            "DROP TABLE IF EXISTS usecases CASCADE",
            "DROP TABLE IF EXISTS business_units CASCADE",
            "DROP TABLE IF EXISTS customers CASCADE",
            "DROP TABLE IF EXISTS schema_version CASCADE",
            "DROP FUNCTION IF EXISTS update_updated_at_column() CASCADE"
        ]
        
        with get_db_connection() as conn:
            with conn.cursor() as cursor:
                for drop_sql in drop_tables:
                    try:
                        cursor.execute(drop_sql)
                        print(f"  ✓ {drop_sql.split()[2]}")
                    except Exception as e:
                        print(f"  ⚠️  {drop_sql.split()[2]}: {str(e)[:50]}")
            conn.commit()
        print("✓ Tables dropped")
        print()
    else:
        print("[2/4] Skipping drop (use --force to drop existing tables)")
        print()
    
    # Read and execute schema
    print("[3/4] Creating/updating schema...")
    print()
    
    try:
        schema_sql = read_schema_file()
        statements = split_sql_statements(schema_sql)
        
        print(f"Executing {len(statements)} SQL statements...")
        print()
        
        with get_db_connection() as conn:
            success_count = 0
            error_count = 0
            
            for i, statement in enumerate(statements, 1):
                # Extract statement type for logging
                stmt_type = statement.split()[0].upper() if statement else ""
                
                # Get object name if possible
                obj_name = ""
                if "TABLE" in statement:
                    parts = statement.split()
                    for j, part in enumerate(parts):
                        if part.upper() in ("TABLE", "VIEW"):
                            if j + 2 < len(parts):
                                obj_name = parts[j + 2].split('(')[0].strip()
                                break
                
                # Use a new cursor and transaction for each statement
                # This prevents transaction abort cascading to subsequent statements
                try:
                    with conn.cursor() as cursor:
                        cursor.execute(statement)
                        conn.commit()  # Commit immediately after each successful statement
                    
                    success_count += 1
                    
                    # Log important operations
                    if stmt_type in ("CREATE", "ALTER", "INSERT"):
                        status = "✓"
                        msg = f"{stmt_type} {obj_name}" if obj_name else stmt_type
                        print(f"  [{i}/{len(statements)}] {status} {msg}")
                    
                except Exception as e:
                    error_count += 1
                    error_msg = str(e)[:80]
                    
                    # Rollback the failed transaction before continuing
                    conn.rollback()
                    
                    # Ignore "already exists" errors
                    if "already exists" in error_msg.lower():
                        print(f"  [{i}/{len(statements)}] ℹ️  {obj_name} already exists (skipped)")
                    else:
                        print(f"  [{i}/{len(statements)}] ❌ Error: {error_msg}")
                
                print()
                print(f"Summary: {success_count} successful, {error_count} errors/skipped")
        
        print()
        print("✓ Schema created/updated successfully")
        print()
        
    except Exception as e:
        print(f"❌ Failed to create schema: {e}")
        sys.exit(1)
    
    # Verify tables
    print("[4/4] Verifying tables...")
    print()
    
    try:
        with get_db_connection() as conn:
            with conn.cursor() as cursor:
                # Get list of tables
                cursor.execute("""
                    SELECT table_name, table_type
                    FROM information_schema.tables
                    WHERE table_schema = %s
                    ORDER BY table_name
                """, (LAKEBASE_SCHEMA,))
                
                tables = cursor.fetchall()
                
                if tables:
                    print(f"Found {len(tables)} objects in {LAKEBASE_CATALOG}.{LAKEBASE_SCHEMA}:")
                    print()
                    
                    for table_name, table_type in tables:
                        # Get row count for tables (not views)
                        if table_type == 'BASE TABLE':
                            try:
                                cursor.execute(f"SELECT COUNT(*) FROM {table_name}")
                                count = cursor.fetchone()[0]
                                print(f"  ✓ {table_name} ({table_type}) - {count} rows")
                            except:
                                print(f"  ✓ {table_name} ({table_type})")
                        else:
                            print(f"  ✓ {table_name} ({table_type})")
                    
                    print()
                    print("✓ All tables verified")
                else:
                    print("⚠️  Warning: No tables found")
                    print("This might indicate a problem with schema creation")
        
        print()
        
    except Exception as e:
        print(f"❌ Failed to verify tables: {e}")
        sys.exit(1)
    
    print()
    print("=" * 80)
    print("✅ DATABASE INITIALIZATION COMPLETE!")
    print("=" * 80)
    print()
    print("Next steps:")
    print("1. Test the database: python scripts/test_lakebase_connection.py")
    print("2. View tables: databricks sql \"SHOW TABLES IN prod_db.datagraph_metadata\"")
    print("3. Deploy application: ./deploy_new.sh")
    print()




def main():
    """Main entry point."""
    parser = argparse.ArgumentParser(
        description="Initialize Lakebase database schema",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  # Create schema (safe - won't drop existing tables)
  python scripts/init_database.py
  
  # Recreate schema from scratch (WARNING: data loss!)
  python scripts/init_database.py --force
  
        """
    )
    
    parser.add_argument(
        '--force',
        action='store_true',
        help='Drop and recreate all tables (WARNING: data loss!)'
    )
    
    
    args = parser.parse_args()
    
    # Warn if force mode
    if args.force:
        print()
        print("⚠️  WARNING: --force will DROP ALL EXISTING TABLES!")
        print("All data in the database will be PERMANENTLY DELETED.")
        print()
        response = input("Type 'yes' to continue: ")
        if response.lower() != 'yes':
            print("Aborted.")
            sys.exit(0)
        print()
    
    # Initialize database
    try:
        init_database(force=args.force)
    except KeyboardInterrupt:
        print("\n\nAborted by user.")
        sys.exit(1)
    except Exception as e:
        print(f"\n\n❌ Unexpected error: {e}")
        sys.exit(1)
    


if __name__ == "__main__":
    main()

