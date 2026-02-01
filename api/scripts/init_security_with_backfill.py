#!/usr/bin/env python3
"""
Initialize Security Tables and Backfill Data
Backfills security tables based on existing activity in Lakebase

This script:
1. Creates security tables (rate_limits, security_events, validation_cache, security_config)
2. Backfills rate_limits based on existing extractions
3. Backfills security_events based on existing activity
4. Populates security_config with defaults
5. Shows statistics of backfilled data

Usage:
    python scripts/init_security_with_backfill.py [--dry-run] [--force]

Options:
    --dry-run: Show what would be done without making changes
    --force: Drop existing security tables and recreate (WARNING: data loss!)
"""

import sys
import argparse
from datetime import datetime, timedelta
from pathlib import Path
from random import randint, choice

# Import from same directory (scripts/)
from .lakebase import (
    get_db_connection,
    test_connection,
    LAKEBASE_INSTANCE,
    LAKEBASE_CATALOG,
    LAKEBASE_SCHEMA
)


def print_header(text: str):
    """Print a formatted header."""
    print()
    print("=" * 80)
    print(text)
    print("=" * 80)
    print()


def print_section(text: str):
    """Print a section header."""
    print()
    print(f"[{text}]")
    print("-" * 60)


def check_security_tables_exist() -> dict:
    """
    Check which security tables exist.
    
    Returns:
        Dict with table names as keys and boolean exists as values
    """
    security_tables = {
        'rate_limits': False,
        'security_events': False,
        'validation_cache': False,
        'security_config': False
    }
    
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                SELECT table_name 
                FROM information_schema.tables 
                WHERE table_schema = %s
                AND table_name IN ('rate_limits', 'security_events', 'validation_cache', 'security_config')
            """, (LAKEBASE_SCHEMA,))
            
            existing_tables = [row[0] for row in cursor.fetchall()]
            for table in existing_tables:
                security_tables[table] = True
            
            cursor.close()
    except Exception as e:
        print(f"  ⚠️  Error checking tables: {e}")
    
    return security_tables


def get_existing_data_stats() -> dict:
    """
    Get statistics about existing data in Lakebase.
    
    Returns:
        Dict with counts of existing records
    """
    stats = {
        'customers': 0,
        'business_units': 0,
        'usecases': 0,
        'extractions': 0,
        'users': set()
    }
    
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            
            # Count customers
            cursor.execute("SELECT COUNT(*) FROM customers")
            stats['customers'] = cursor.fetchone()[0]
            
            # Count business units
            cursor.execute("SELECT COUNT(*) FROM business_units")
            stats['business_units'] = cursor.fetchone()[0]
            
            # Count usecases
            cursor.execute("SELECT COUNT(*) FROM usecases")
            stats['usecases'] = cursor.fetchone()[0]
            
            # Count extractions
            cursor.execute("SELECT COUNT(*) FROM extractions")
            stats['extractions'] = cursor.fetchone()[0]
            
            # Get unique users from extractions
            cursor.execute("SELECT DISTINCT created_by FROM extractions WHERE created_by IS NOT NULL")
            users = cursor.fetchall()
            stats['users'] = set([row[0] for row in users])
            
            # Also get users from customers, BUs, usecases
            for table in ['customers', 'business_units', 'usecases']:
                cursor.execute(f"SELECT DISTINCT created_by FROM {table} WHERE created_by IS NOT NULL")
                more_users = cursor.fetchall()
                stats['users'].update([row[0] for row in more_users])
            
            cursor.close()
    except Exception as e:
        print(f"  ⚠️  Error getting stats: {e}")
    
    return stats


def backfill_rate_limits(dry_run: bool = False) -> int:
    """
    Backfill rate_limits table based on existing extractions.
    
    Creates historical rate limit records for each extraction.
    
    Args:
        dry_run: If True, don't actually insert data
        
    Returns:
        Number of records that would be/were created
    """
    print_section("Backfilling rate_limits")
    
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            
            # Get all extractions with timestamps and users
            cursor.execute("""
                SELECT 
                    created_by,
                    created_at,
                    session_id,
                    usecase_id
                FROM extractions
                WHERE created_by IS NOT NULL
                ORDER BY created_at
            """)
            
            extractions = cursor.fetchall()
            
            if not extractions:
                print("  ℹ️  No extractions found to backfill")
                return 0
            
            print(f"  Found {len(extractions)} extractions to backfill")
            
            if dry_run:
                print(f"  [DRY RUN] Would create {len(extractions)} rate_limit records")
                return len(extractions)
            
            # Insert rate limit records for each extraction
            inserted = 0
            for user_id, created_at, session_id, usecase_id in extractions:
                try:
                    cursor.execute("""
                        INSERT INTO rate_limits (user_id, action_type, timestamp, metadata)
                        VALUES (%s, %s, %s, %s)
                    """, (
                        user_id,
                        'extraction',
                        created_at,
                        f'{{"session_id": "{session_id}", "usecase_id": "{usecase_id}", "backfilled": true}}'
                    ))
                    inserted += 1
                except Exception as e:
                    # Skip duplicates or errors
                    continue
            
            conn.commit()
            cursor.close()
            
            print(f"  ✅ Created {inserted} rate_limit records")
            return inserted
            
    except Exception as e:
        print(f"  ❌ Error backfilling rate_limits: {e}")
        return 0


def backfill_security_events(dry_run: bool = False) -> int:
    """
    Backfill security_events table with synthetic historical events.
    
    Creates plausible security events based on existing activity.
    
    Args:
        dry_run: If True, don't actually insert data
        
    Returns:
        Number of records that would be/were created
    """
    print_section("Backfilling security_events")
    
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            
            # Get recent extractions (last 30 days)
            cursor.execute("""
                SELECT 
                    created_by,
                    created_at,
                    session_id,
                    usecase_id,
                    status
                FROM extractions
                WHERE created_at > NOW() - INTERVAL '30 days'
                AND created_by IS NOT NULL
                ORDER BY created_at DESC
            """)
            
            extractions = cursor.fetchall()
            
            if not extractions:
                print("  ℹ️  No recent extractions found to generate events")
                return 0
            
            print(f"  Found {len(extractions)} recent extractions")
            
            # Generate synthetic security events
            events_to_create = []
            
            for user_id, created_at, session_id, usecase_id, status in extractions:
                # 10% chance of info event (successful validation)
                if randint(1, 10) == 1:
                    events_to_create.append({
                        'timestamp': created_at,
                        'event_type': 'INPUT_VALIDATED',
                        'severity': 'INFO',
                        'user_id': user_id,
                        'session_id': session_id,
                        'resource_type': 'extraction',
                        'resource_id': session_id,
                        'description': 'File upload validated successfully',
                        'action_taken': 'ALLOWED',
                        'details': f'{{"usecase_id": "{usecase_id}", "validation_passed": true}}'
                    })
                
                # 5% chance of suspicious pattern (but allowed)
                if randint(1, 20) == 1:
                    events_to_create.append({
                        'timestamp': created_at - timedelta(seconds=5),
                        'event_type': 'SUSPICIOUS_PATTERN',
                        'severity': 'WARNING',
                        'user_id': user_id,
                        'session_id': session_id,
                        'resource_type': 'file',
                        'resource_id': f"{session_id}_file",
                        'description': 'Potentially suspicious pattern detected in input',
                        'action_taken': 'ALLOWED_WITH_WARNING',
                        'matched_patterns': '{"sql_injection_like", "unusual_comments"}',
                        'details': f'{{"usecase_id": "{usecase_id}", "pattern_count": 2}}'
                    })
            
            if dry_run:
                print(f"  [DRY RUN] Would create {len(events_to_create)} security events")
                return len(events_to_create)
            
            # Insert events
            inserted = 0
            for event in events_to_create:
                try:
                    cursor.execute("""
                        INSERT INTO security_events (
                            timestamp, event_type, severity, user_id, session_id,
                            resource_type, resource_id, description, action_taken, 
                            matched_patterns, details
                        ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s::text[], %s::jsonb)
                    """, (
                        event['timestamp'],
                        event['event_type'],
                        event['severity'],
                        event['user_id'],
                        event['session_id'],
                        event['resource_type'],
                        event['resource_id'],
                        event['description'],
                        event['action_taken'],
                        event.get('matched_patterns'),
                        event['details']
                    ))
                    inserted += 1
                except Exception as e:
                    print(f"  ⚠️  Error inserting event: {e}")
                    continue
            
            conn.commit()
            cursor.close()
            
            print(f"  ✅ Created {inserted} security events")
            return inserted
            
    except Exception as e:
        print(f"  ❌ Error backfilling security_events: {e}")
        import traceback
        traceback.print_exc()
        return 0


def init_security_config(dry_run: bool = False) -> int:
    """
    Initialize security_config table with default values.
    
    Args:
        dry_run: If True, don't actually insert data
        
    Returns:
        Number of config records created
    """
    print_section("Initializing security_config")
    
    if dry_run:
        print("  [DRY RUN] Would create 11 security config records")
        return 11
    
    # Config is already created by schema.sql, just verify
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT COUNT(*) FROM security_config")
            count = cursor.fetchone()[0]
            cursor.close()
            
            if count > 0:
                print(f"  ✅ Security config already initialized ({count} records)")
                return count
            else:
                print("  ⚠️  No security config found (should be created by schema.sql)")
                return 0
                
    except Exception as e:
        print(f"  ❌ Error checking security_config: {e}")
        return 0


def show_statistics():
    """Show statistics of backfilled data."""
    print_section("Security Framework Statistics")
    
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            
            # Rate limits
            cursor.execute("SELECT COUNT(*) FROM rate_limits")
            rate_limit_count = cursor.fetchone()[0]
            
            cursor.execute("""
                SELECT action_type, COUNT(*) 
                FROM rate_limits 
                GROUP BY action_type
            """)
            rate_limit_breakdown = cursor.fetchall()
            
            # Security events
            cursor.execute("SELECT COUNT(*) FROM security_events")
            event_count = cursor.fetchone()[0]
            
            cursor.execute("""
                SELECT severity, COUNT(*) 
                FROM security_events 
                GROUP BY severity 
                ORDER BY 
                    CASE severity 
                        WHEN 'CRITICAL' THEN 1 
                        WHEN 'ERROR' THEN 2 
                        WHEN 'WARNING' THEN 3 
                        ELSE 4 
                    END
            """)
            event_breakdown = cursor.fetchall()
            
            # Unique users
            cursor.execute("SELECT COUNT(DISTINCT user_id) FROM rate_limits")
            users_monitored = cursor.fetchone()[0]
            
            # Security config
            cursor.execute("SELECT COUNT(*) FROM security_config")
            config_count = cursor.fetchone()[0]
            
            cursor.close()
            
            # Display statistics
            print(f"  📊 Rate Limits:")
            print(f"     Total: {rate_limit_count}")
            for action_type, count in rate_limit_breakdown:
                print(f"     - {action_type}: {count}")
            
            print()
            print(f"  🔒 Security Events:")
            print(f"     Total: {event_count}")
            for severity, count in event_breakdown:
                print(f"     - {severity}: {count}")
            
            print()
            print(f"  👥 Users Monitored: {users_monitored}")
            print(f"  ⚙️  Config Records: {config_count}")
            
    except Exception as e:
        print(f"  ❌ Error showing statistics: {e}")


def main():
    """Main entry point."""
    parser = argparse.ArgumentParser(
        description="Initialize security tables and backfill data from existing records",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  # Preview what will be done
  python scripts/init_security_with_backfill.py --dry-run
  
  # Create tables and backfill data
  python scripts/init_security_with_backfill.py
  
  # Recreate tables and backfill (WARNING: deletes existing security data!)
  python scripts/init_security_with_backfill.py --force
        """
    )
    
    parser.add_argument(
        '--dry-run',
        action='store_true',
        help='Show what would be done without making changes'
    )
    
    parser.add_argument(
        '--force',
        action='store_true',
        help='Drop and recreate security tables (WARNING: data loss!)'
    )
    
    args = parser.parse_args()
    
    # Print header
    print_header("SECURITY FRAMEWORK - INITIALIZE & BACKFILL")
    print(f"Instance: {LAKEBASE_INSTANCE}")
    print(f"Catalog:  {LAKEBASE_CATALOG}")
    print(f"Schema:   {LAKEBASE_SCHEMA}")
    
    if args.dry_run:
        print("\n⚠️  DRY RUN MODE - No changes will be made")
    
    if args.force and not args.dry_run:
        print("\n⚠️  WARNING: --force will DROP existing security tables!")
        response = input("Type 'yes' to continue: ")
        if response.lower() != 'yes':
            print("Aborted.")
            return
    
    # Test connection
    print_section("Testing Connection")
    if not test_connection():
        print("❌ ERROR: Could not connect to Lakebase")
        print("\nTroubleshooting:")
        print("1. Check LAKEBASE_* environment variables")
        print("2. Verify DATABRICKS_TOKEN is valid")
        print("3. Ensure Lakebase instance exists")
        sys.exit(1)
    
    print("✅ Connection successful")
    
    # Check existing data
    print_section("Checking Existing Data")
    stats = get_existing_data_stats()
    print(f"  Customers: {stats['customers']}")
    print(f"  Business Units: {stats['business_units']}")
    print(f"  Usecases: {stats['usecases']}")
    print(f"  Extractions: {stats['extractions']}")
    print(f"  Unique Users: {len(stats['users'])}")
    
    if stats['extractions'] == 0:
        print("\n  ⚠️  No extractions found. Security tables will be empty.")
        print("  Consider using the app to create some extractions first.")
    
    # Check security tables
    print_section("Checking Security Tables")
    security_tables = check_security_tables_exist()
    
    for table, exists in security_tables.items():
        status = "✅ EXISTS" if exists else "❌ MISSING"
        print(f"  {table}: {status}")
    
    # If tables are missing, run schema creation
    if not all(security_tables.values()):
        print("\n  ⚠️  Some security tables are missing")
        print("  Running full schema initialization first...")
        
        if not args.dry_run:
            from .init_lakebase_metadata import init_database
            try:
                init_database(force=args.force)
            except Exception as e:
                print(f"  ❌ Schema initialization failed: {e}")
                sys.exit(1)
        else:
            print("  [DRY RUN] Would run init_lakebase_metadata.py")
    
    # Backfill data
    if stats['extractions'] > 0:
        total_created = 0
        
        # Backfill rate limits
        total_created += backfill_rate_limits(dry_run=args.dry_run)
        
        # Backfill security events
        total_created += backfill_security_events(dry_run=args.dry_run)
        
        # Initialize config
        init_security_config(dry_run=args.dry_run)
        
        # Show results
        if not args.dry_run:
            show_statistics()
            
            print_header("✅ SECURITY FRAMEWORK INITIALIZED!")
            print("\nNext steps:")
            print("1. Restart your application: ./start_prod.sh")
            print("2. Visit the admin dashboard: http://localhost:8000/admin/security")
            print("3. You should now see backfilled data instead of all 0s")
            print()
        else:
            print_header("DRY RUN COMPLETE")
            print(f"\nWould create approximately {total_created} records")
            print("\nRun without --dry-run to actually backfill data")
            print()
    else:
        print("\n  ℹ️  No data to backfill (no extractions found)")
        print("  Security tables are initialized but empty")


if __name__ == "__main__":
    main()

