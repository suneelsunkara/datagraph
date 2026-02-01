#!/usr/bin/env python3
"""
Debug script to trace the extraction flow from usecase detail page
"""
import sys
import os

# Add project root to path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from api.scripts.lakebase import get_lakebase_connection
import json

def debug_extraction_flow(usecase_id: str = None):
    """Debug the complete extraction flow"""
    
    print("=" * 80)
    print("EXTRACTION FLOW DEBUG")
    print("=" * 80)
    
    conn = get_lakebase_connection()
    cursor = conn.cursor()
    
    # Step 1: Check if usecase exists in Lakebase
    if usecase_id:
        print(f"\n1. CHECKING USECASE: {usecase_id}")
        print("-" * 80)
        cursor.execute("""
            SELECT u.usecase_id, u.usecase_name, u.bu_id,
                   b.bu_name, b.customer_id, c.customer_name, c.created_by
            FROM usecases u
            JOIN business_units b ON u.bu_id = b.bu_id
            JOIN customers c ON b.customer_id = c.customer_id
            WHERE u.usecase_id = %s
        """, (usecase_id,))
        
        usecase_row = cursor.fetchone()
        if usecase_row:
            print(f"✅ Usecase found:")
            print(f"   usecase_id: {usecase_row[0]}")
            print(f"   usecase_name: {usecase_row[1]}")
            print(f"   bu_id: {usecase_row[2]}")
            print(f"   bu_name: {usecase_row[3]}")
            print(f"   customer_id: {usecase_row[4]}")
            print(f"   customer_name: {usecase_row[5]}")
            print(f"   created_by: {usecase_row[6]}")
            
            # Step 2: Check extractions for this usecase
            print(f"\n2. CHECKING EXTRACTIONS FOR THIS USECASE")
            print("-" * 80)
            cursor.execute("""
                SELECT session_id, source_type, status, usecase_id, bu_id, customer_id,
                       created_by, node_count, edge_count, created_at
                FROM extractions
                WHERE usecase_id = %s
                ORDER BY created_at DESC
                LIMIT 5
            """, (usecase_id,))
            
            extractions = cursor.fetchall()
            if extractions:
                print(f"✅ Found {len(extractions)} extraction(s):")
                for ext in extractions:
                    print(f"\n   Session: {ext[0]}")
                    print(f"   Type: {ext[1]}, Status: {ext[2]}")
                    print(f"   usecase_id: {ext[3]} {'← NULL!' if ext[3] is None else ''}")
                    print(f"   bu_id: {ext[4]} {'← NULL!' if ext[4] is None else ''}")
                    print(f"   customer_id: {ext[5]} {'← NULL!' if ext[5] is None else ''}")
                    print(f"   created_by: {ext[6]}")
                    print(f"   Nodes: {ext[7]}, Edges: {ext[8]}")
                    print(f"   Created: {ext[9]}")
            else:
                print(f"❌ No extractions found for this usecase")
                print(f"\n   This means:")
                print(f"   - Either no extraction has been run yet, OR")
                print(f"   - Extraction completed but Lakebase record was NOT created")
                print(f"\n   To diagnose:")
                print(f"   1. Check backend logs for '[UPLOAD] Hierarchical context added'")
                print(f"   2. Check backend logs for '[EXTRACTION] WARNING: Incomplete hierarchy'")
                print(f"   3. Check data/sessions/ folder for session JSON files")
                print(f"   4. Check data/customers/{usecase_row[4]}/{usecase_row[2]}/{usecase_id}/extracts/")
        else:
            print(f"❌ Usecase not found: {usecase_id}")
            return
    else:
        # Show all usecases
        print(f"\nALL USECASES:")
        print("-" * 80)
        cursor.execute("""
            SELECT u.usecase_id, u.usecase_name, c.customer_name, b.bu_name
            FROM usecases u
            JOIN business_units b ON u.bu_id = b.bu_id
            JOIN customers c ON b.customer_id = c.customer_id
            ORDER BY c.customer_name, b.bu_name, u.usecase_name
        """)
        usecases = cursor.fetchall()
        for uc in usecases:
            print(f"   {uc[0]}: {uc[2]} > {uc[3]} > {uc[1]}")
    
    # Step 3: Check all extractions with missing hierarchy
    print(f"\n3. CHECKING FOR EXTRACTIONS WITH MISSING HIERARCHY")
    print("-" * 80)
    cursor.execute("""
        SELECT session_id, source_type, usecase_id, bu_id, customer_id, created_at
        FROM extractions
        WHERE usecase_id IS NULL OR bu_id IS NULL OR customer_id IS NULL
        ORDER BY created_at DESC
        LIMIT 5
    """)
    
    broken_extractions = cursor.fetchall()
    if broken_extractions:
        print(f"⚠️  Found {len(broken_extractions)} extraction(s) with missing hierarchy:")
        for ext in broken_extractions:
            print(f"\n   Session: {ext[0]}")
            print(f"   Type: {ext[1]}")
            print(f"   usecase_id: {ext[2] or '← NULL'}")
            print(f"   bu_id: {ext[3] or '← NULL'}")
            print(f"   customer_id: {ext[4] or '← NULL'}")
            print(f"   Created: {ext[5]}")
    else:
        print(f"✅ No extractions with missing hierarchy fields")
    
    cursor.close()
    conn.close()
    
    print("\n" + "=" * 80)
    print("DEBUG COMPLETE")
    print("=" * 80)


if __name__ == "__main__":
    usecase_id = sys.argv[1] if len(sys.argv) > 1 else None
    debug_extraction_flow(usecase_id)

