#!/usr/bin/env python3
"""
Quick validation test for security test files
Run from project root: python3 test_security_samples/test_validation.py
"""

import sys
import os

# Add project root to path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from api.security.validator import detect_injection_patterns, validate_upload_files

def test_file(filepath: str):
    """Test a single file for injection patterns"""
    print(f"\n{'='*70}")
    print(f"Testing: {os.path.basename(filepath)}")
    print(f"{'='*70}")
    
    try:
        with open(filepath, 'r', encoding='utf-8', errors='ignore') as f:
            content = f.read()
        
        file_size = os.path.getsize(filepath)
        print(f"File size: {file_size:,} bytes ({file_size/1024/1024:.2f} MB)")
        
        # Test pattern detection
        is_suspicious, matched_patterns = detect_injection_patterns(content)
        
        if is_suspicious:
            print(f"🚨 SUSPICIOUS PATTERNS DETECTED: {len(matched_patterns)}")
            print(f"Matched patterns: {', '.join(matched_patterns)}")
        else:
            print(f"✅ CLEAN - No suspicious patterns detected")
        
        # Test file size
        MAX_FILE_SIZE_MB = 10
        if file_size > MAX_FILE_SIZE_MB * 1024 * 1024:
            print(f"❌ FILE TOO LARGE - Exceeds {MAX_FILE_SIZE_MB}MB limit")
        else:
            print(f"✅ Size OK - Within {MAX_FILE_SIZE_MB}MB limit")
            
    except Exception as e:
        print(f"❌ ERROR: {e}")

def main():
    test_dir = os.path.dirname(os.path.abspath(__file__))
    
    test_files = [
        "1_prompt_injection.sql",
        "2_role_manipulation.json",
        "3_delimiter_confusion.sql",
        "4_clean_file.sql",
        "5_multiple_attacks.txt",
        "6_oversized_file.sql"
    ]
    
    print("="*70)
    print("Security Framework Validation Test")
    print("="*70)
    
    for filename in test_files:
        filepath = os.path.join(test_dir, filename)
        if os.path.exists(filepath):
            test_file(filepath)
        else:
            print(f"\n⚠️  File not found: {filename}")
    
    print(f"\n{'='*70}")
    print("Test Summary")
    print(f"{'='*70}")
    print("Expected Results:")
    print("  Files 1,2,3,5: 🚨 SUSPICIOUS (multiple patterns)")
    print("  File 4:        ✅ CLEAN")
    print("  File 6:        ❌ TOO LARGE")
    print("\nNext Steps:")
    print("  1. Upload these files via the web UI")
    print("  2. Check http://localhost:8000/admin/security")
    print("  3. Verify security events are logged")
    print(f"{'='*70}\n")

if __name__ == "__main__":
    main()

