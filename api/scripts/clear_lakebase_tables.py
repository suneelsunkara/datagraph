#!/usr/bin/env python3
"""
Clear all entries from Lakebase tables for fresh testing.
Deletes in correct order to respect foreign key constraints.
"""

import sys
import os

# Add parent directory to path for imports
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..'))

from api.scripts.lakebase import get_lakebase_connection

def clear_all_tables():
    """Clear all data from Lakebase tables in correct order."""
    print("=" * 80)
    print("🗑️  CLEARING ALL LAKEBASE TABLES")
    print("=" * 80)
    print()
    
    try:
        conn = get_lakebase_connection()
        cursor = conn.cursor()
        
        # Delete in reverse order of dependencies
        tables = [
            "extractions",      # No foreign keys pointing TO it
            "usecases",         # Referenced by extractions
            "business_units",   # Referenced by usecases
            "customers"         # Referenced by business_units
        ]
        
        for table in tables:
            print(f"Clearing table: {table}...")
            cursor.execute(f"SELECT COUNT(*) FROM {table}")
            count_before = cursor.fetchone()[0]
            print(f"  Rows before: {count_before}")
            
            cursor.execute(f"DELETE FROM {table}")
            conn.commit()
            
            cursor.execute(f"SELECT COUNT(*) FROM {table}")
            count_after = cursor.fetchone()[0]
            print(f"  Rows after:  {count_after}")
            print(f"  ✅ Deleted {count_before} rows from {table}")
            print()
        
        cursor.close()
        conn.close()
        
        print("=" * 80)
        print("✅ ALL TABLES CLEARED SUCCESSFULLY")
        print("=" * 80)
        print()
        print("You can now test the app with a fresh database.")
        print()
        
    except Exception as e:
        print(f"❌ Error clearing tables: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)

if __name__ == "__main__":
    import argparse
    
    parser = argparse.ArgumentParser(description="Clear all Lakebase tables")
    parser.add_argument("--yes", "-y", action="store_true", help="Skip confirmation prompt")
    args = parser.parse_args()
    
    if not args.yes:
        print()
        response = input("⚠️  This will DELETE ALL DATA from Lakebase tables. Continue? (yes/no): ")
        print()
        
        if response.lower() != "yes":
            print("❌ Operation cancelled.")
            sys.exit(0)
    
    clear_all_tables()

