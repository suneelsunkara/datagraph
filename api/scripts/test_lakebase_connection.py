#!/usr/bin/env python3
"""
Quick script to test Lakebase connection.

Usage:
    python scripts/test_lakebase_connection.py
"""

import sys
from pathlib import Path

# Add scripts directory to path
sys.path.insert(0, str(Path(__file__).parent))

from lakebase import test_connection

if __name__ == "__main__":
    print("Testing Lakebase connection...")
    print()
    
    success = test_connection()
    
    if success:
        print()
        print("✅ Connection test passed!")
        sys.exit(0)
    else:
        print()
        print("❌ Connection test failed!")
        print("   Check your LAKEBASE_* environment variables in .env")
        sys.exit(1)

