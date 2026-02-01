#!/usr/bin/env python3
"""
Path Configuration Verification Script

This script verifies that all data paths are correctly configured
to use the project root, not relative to the api folder.
"""

import os
import sys
from pathlib import Path

# Add api to path
sys.path.insert(0, str(Path(__file__).parent / 'api'))

def main():
    print("=" * 80)
    print("🔍 Path Configuration Verification")
    print("=" * 80)
    
    # Get project root
    project_root = Path(__file__).parent
    print(f"\n📁 Project Root: {project_root.absolute()}")
    
    # Simulate main.py path loading (without imports to avoid dependencies)
    PROJECT_ROOT = Path(__file__).parent
    
    # Default paths (same as main.py)
    paths = {
        "LOCAL_TRAINING_DATA_PATH_SQL": os.environ.get(
            "TRAINING_DATA_PATH_SQL", 
            str(PROJECT_ROOT / "data" / "training" / "sql_sources")
        ),
        "LOCAL_TRAINING_DATA_PATH_NON_SQL": os.environ.get(
            "TRAINING_DATA_PATH_NON_SQL", 
            str(PROJECT_ROOT / "data" / "training" / "non_sql_sources")
        ),
        "LOCAL_TRAINING_RESULTS_PATH_SQL": os.environ.get(
            "TRAINING_RESULTS_PATH_SQL", 
            str(PROJECT_ROOT / "data" / "results" / "sql_sources")
        ),
        "LOCAL_TRAINING_RESULTS_PATH_NON_SQL": os.environ.get(
            "TRAINING_RESULTS_PATH_NON_SQL", 
            str(PROJECT_ROOT / "data" / "results" / "non_sql_sources")
        ),
        "LOCAL_EXTRACTION_PATH_SQL": os.environ.get(
            "EXTRACTION_PATH_SQL", 
            str(PROJECT_ROOT / "data" / "extracts" / "sql_sources")
        ),
        "LOCAL_EXTRACTION_PATH_NON_SQL": os.environ.get(
            "EXTRACTION_PATH_NON_SQL", 
            str(PROJECT_ROOT / "data" / "extracts" / "non_sql_sources")
        ),
    }
    
    print("\n✅ Path Configuration:")
    print("-" * 80)
    
    all_valid = True
    for key, value in paths.items():
        path = Path(value)
        is_absolute = path.is_absolute()
        exists = path.exists()
        in_project = str(path).startswith(str(project_root))
        
        # Check if path is NOT in api folder
        in_api_folder = "api/data" in str(path)
        
        status = "✅" if (is_absolute and in_project and not in_api_folder) else "❌"
        if not (is_absolute and in_project and not in_api_folder):
            all_valid = False
        
        print(f"{status} {key}")
        print(f"   Path: {path}")
        print(f"   Absolute: {is_absolute}")
        print(f"   Exists: {exists}")
        print(f"   In Project Root: {in_project}")
        print(f"   In API Folder: {in_api_folder} {'❌ BAD!' if in_api_folder else '✅ Good'}")
        print()
    
    print("=" * 80)
    if all_valid:
        print("✅ SUCCESS: All paths correctly configured!")
        print("   - All paths are absolute")
        print("   - All paths are in project root")
        print("   - No paths in api folder")
        return 0
    else:
        print("❌ ERROR: Some paths are incorrectly configured!")
        print("   Check the paths marked with ❌ above")
        return 1

if __name__ == "__main__":
    sys.exit(main())

