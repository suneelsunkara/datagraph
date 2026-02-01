"""
Power BI (.pbix) File Extractor
Unzips .pbix files and extracts ReportLayout.json for dependency analysis.
Uses file_operations module for compatibility with both local and Databricks Volumes.
"""

import zipfile
import json
from typing import Dict, Optional
from pathlib import Path
from . import file_operations as fops


def extract_pbix_to_json(pbix_path: str, output_dir: str) -> Optional[str]:
    """
    Extract ReportLayout.json from a .pbix file (ZIP archive).
    
    Args:
        pbix_path: Full path to the .pbix file
        output_dir: Directory where extracted files should be saved
        
    Returns:
        Path to extracted ReportLayout.json, or None if extraction fails
    """
    try:
        print(f"[PBIX] Extracting .pbix file: {pbix_path}")
        print(f"[PBIX] Output directory: {output_dir}")
        
        # Ensure output directory exists
        if not fops.ensure_directory_exists(output_dir):
            print(f"[PBIX] ❌ Failed to create output directory: {output_dir}")
            return None
        
        # Read .pbix file as bytes (it's a ZIP archive)
        pbix_bytes = fops.read_file_bytes(pbix_path)
        if not pbix_bytes:
            print(f"[PBIX] ❌ Failed to read .pbix file: {pbix_path}")
            return None
        
        print(f"[PBIX] Read .pbix file: {len(pbix_bytes)} bytes")
        
        # Create temporary file to work with zipfile module
        # (zipfile.ZipFile requires a file-like object or path)
        import io
        pbix_file = io.BytesIO(pbix_bytes)
        
        # Open as ZIP archive
        with zipfile.ZipFile(pbix_file, 'r') as zip_ref:
            # List contents
            file_list = zip_ref.namelist()
            print(f"[PBIX] ZIP contents: {len(file_list)} files")
            
            # Look for Report/Layout file
            layout_file = None
            for name in file_list:
                if 'Report/Layout' in name or name == 'Report\\Layout':
                    layout_file = name
                    break
            
            if not layout_file:
                print(f"[PBIX] ❌ No Report/Layout found in .pbix file")
                print(f"[PBIX] Available files: {file_list[:10]}")
                return None
            
            print(f"[PBIX] Found layout file: {layout_file}")
            
            # Extract ReportLayout
            layout_content = zip_ref.read(layout_file)
            
            # Try to parse as JSON to validate
            try:
                layout_json = json.loads(layout_content)
                print(f"[PBIX] ✓ Valid JSON extracted ({len(layout_content)} bytes)")
                
                # Log structure info
                if isinstance(layout_json, dict):
                    keys = list(layout_json.keys())
                    print(f"[PBIX] JSON root keys: {keys}")
                    
                    # Check for sections array (main content)
                    if 'sections' in layout_json:
                        sections_count = len(layout_json.get('sections', []))
                        print(f"[PBIX] Found {sections_count} report sections")
                
            except json.JSONDecodeError as e:
                print(f"[PBIX] ⚠️ Warning: Layout is not valid JSON: {e}")
                # Continue anyway, might be UTF-16 or other encoding
            
            # Save to output directory as ReportLayout.json
            output_path = f"{output_dir}/ReportLayout.json"
            success = fops.write_file_bytes(output_path, layout_content)
            
            if success:
                print(f"[PBIX] ✓ Saved ReportLayout.json to: {output_path}")
                return output_path
            else:
                print(f"[PBIX] ❌ Failed to write ReportLayout.json")
                return None
                
    except zipfile.BadZipFile:
        print(f"[PBIX] ❌ Invalid .pbix file (not a valid ZIP archive)")
        return None
    except Exception as e:
        print(f"[PBIX] ❌ Unexpected error extracting .pbix: {e}")
        import traceback
        traceback.print_exc()
        return None


def extract_sections_only(json_path: str) -> Optional[Dict]:
    """
    Extract only the 'sections' array from ReportLayout.json.
    This contains the actual report pages and visualizations.
    
    Args:
        json_path: Path to ReportLayout.json
        
    Returns:
        Dictionary with only sections array, or None if extraction fails
    """
    try:
        content = fops.read_file_content(json_path)
        if not content:
            print(f"[PBIX] ❌ Failed to read JSON file: {json_path}")
            return None
        
        # Parse JSON
        full_json = json.loads(content)
        
        if not isinstance(full_json, dict):
            print(f"[PBIX] ❌ JSON root is not an object")
            return None
        
        # Extract sections array
        sections = full_json.get('sections', [])
        
        if not sections:
            print(f"[PBIX] ⚠️ Warning: No 'sections' found in ReportLayout.json")
            # Return full JSON if no sections (might be older format)
            return full_json
        
        print(f"[PBIX] Extracted {len(sections)} sections from ReportLayout.json")
        
        # Return simplified structure
        return {
            "sections": sections,
            "metadata": {
                "total_sections": len(sections),
                "source": "Power BI Report"
            }
        }
        
    except json.JSONDecodeError as e:
        print(f"[PBIX] ❌ Invalid JSON in ReportLayout.json: {e}")
        return None
    except Exception as e:
        print(f"[PBIX] ❌ Error extracting sections: {e}")
        return None

