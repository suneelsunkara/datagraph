"""
Unified File Operations Module
Handles both local filesystem and Databricks Volumes

For Databricks Volumes: Uses Databricks SDK (WorkspaceClient)
For Local development: Uses standard Python file operations
"""

import os
import json
from pathlib import Path
from typing import List, Dict, Any, Optional

# HTTP library for REST API calls
try:
    import requests
    REQUESTS_AVAILABLE = True
except ImportError:
    REQUESTS_AVAILABLE = False
    requests = None

# Databricks SDK for Volume operations
try:
    from databricks.sdk import WorkspaceClient
    DATABRICKS_SDK_AVAILABLE = True
except ImportError:
    DATABRICKS_SDK_AVAILABLE = False
    WorkspaceClient = None


# ============================================================================
# ENVIRONMENT & PATH CONFIGURATION
# ============================================================================

# Unity Catalog configuration (for Databricks Volumes)
UC_CATALOG = os.environ.get("UC_CATALOG", "")
UC_SCHEMA = os.environ.get("UC_SCHEMA", "")
UC_VOLUME = os.environ.get("UC_VOLUME", "")

# Detect environment - if UC variables are set, we're in Databricks Apps mode
# Note: Don't check for /Workspace as that doesn't exist in Apps containers
IS_DATABRICKS_APP = (
    os.environ.get("DATABRICKS_HOST") is not None and 
    bool(UC_CATALOG) and bool(UC_SCHEMA) and bool(UC_VOLUME)
)

# Check if we should use local files (for local development override)
USE_LOCAL_FILES = os.environ.get("USE_LOCAL_FILES", "").lower() == "true"

# Initialize Databricks Workspace Client for Volume operations
WORKSPACE_CLIENT: Optional[WorkspaceClient] = None
if IS_DATABRICKS_APP and DATABRICKS_SDK_AVAILABLE and not USE_LOCAL_FILES:
    try:
        WORKSPACE_CLIENT = WorkspaceClient()
        print(f"[FILE_OPS] ✓ Databricks SDK initialized for Volume operations")
    except Exception as e:
        print(f"[FILE_OPS] ⚠️ Could not initialize Databricks SDK: {e}")

# Debug: Print environment detection
print(f"[FILE_OPS] Environment Detection:")
print(f"  DATABRICKS_HOST: {os.environ.get('DATABRICKS_HOST', 'NOT SET')[:50]}")
print(f"  UC_CATALOG: {UC_CATALOG}")
print(f"  UC_SCHEMA: {UC_SCHEMA}")
print(f"  UC_VOLUME: {UC_VOLUME}")
print(f"  IS_DATABRICKS_APP: {IS_DATABRICKS_APP}")
print(f"  USE_LOCAL_FILES: {USE_LOCAL_FILES}")
print(f"  DATABRICKS_SDK_AVAILABLE: {DATABRICKS_SDK_AVAILABLE}")
print(f"  WORKSPACE_CLIENT: {'Initialized' if WORKSPACE_CLIENT else 'Not initialized'}")


def build_volume_path(*path_parts: str) -> str:
    """
    Build a Databricks Volume path from components.
    
    Format: /Volumes/<catalog>/<schema>/<volume>/<subpath>
    
    Args:
        *path_parts: Path components within the volume (e.g., "training", "sql_sources", "file.json")
    
    Returns:
        Full Volume path like /Volumes/catalog/schema/volume/training/sql_sources/file.json
    
    Example:
        >>> build_volume_path("training", "sql_sources", "schema1.sql")
        '/Volumes/partner_demo_catalog/ai_extraction_demo/sources/training/sql_sources/schema1.sql'
    """
    if not UC_CATALOG or not UC_SCHEMA or not UC_VOLUME:
        raise ValueError(
            "Unity Catalog configuration missing. "
            "Set UC_CATALOG, UC_SCHEMA, and UC_VOLUME environment variables."
        )
    
    # Start with base Volume path
    base_path = f"/Volumes/{UC_CATALOG}/{UC_SCHEMA}/{UC_VOLUME}"
    
    # Add any additional path components
    if path_parts:
        # Join path parts and ensure we don't have double slashes
        subpath = "/".join(str(p).strip("/") for p in path_parts if p)
        if subpath:
            return f"{base_path}/{subpath}"
    
    return base_path


def get_full_path(*path_parts: str) -> str:
    """
    Get the appropriate file path based on environment.
    
    For local dev: Returns local project path (project_root/data/...)
    For Databricks: Returns Volume path (/Volumes/catalog/schema/volume/...)
    
    Args:
        *path_parts: Path components (e.g., "training", "sql_sources", "file.json")
    
    Returns:
        Full path appropriate for the current environment
    
    Example:
        Local:      /Users/you/project/data/training/sql_sources/file.json
        Databricks: /Volumes/catalog/schema/volume/training/sql_sources/file.json
    """
    if IS_DATABRICKS_APP and not USE_LOCAL_FILES:
        # Use Databricks Volume
        return build_volume_path(*path_parts)
    else:
        # Use local filesystem relative to project root
        project_root = Path(__file__).parent.parent
        return str(project_root / "data" / Path(*path_parts))


# ============================================================================
# FILE OPERATIONS
# Uses Databricks SDK (WorkspaceClient) for Volumes, standard Python for local
# ============================================================================

def read_file_content(path_str: str) -> str:
    """
    Read file content as text with automatic encoding detection.
    Handles UTF-8, UTF-8 with BOM, UTF-16, and Latin-1 encodings.
    
    Args:
        path_str: Full file path (local or Volume path)
    
    Returns:
        File content as string
    """
    # Use Databricks REST API for Volume paths (SDK download has HTTP 500 timeout issues)
    if IS_DATABRICKS_APP and path_str.startswith("/Volumes/"):
        try:
            import requests
            from databricks.sdk.core import Config
            
            # Get OAuth credentials using Config (same pattern as SQL connector)
            cfg = Config()
            headers = cfg.authenticate()
            
            # Use Files REST API instead of SDK
            url = f"{cfg.host}/api/2.0/fs/files{path_str}"
            print(f"[FILE_OPS] Reading {path_str} via REST API")
            
            response = requests.get(url, headers=headers, timeout=30)
            response.raise_for_status()
            data = response.content
            
            print(f"[FILE_OPS] ✅ Read {len(data)} bytes via REST API")
            
            # Try multiple encodings (common for SQL files from SSMS)
            encodings = ['utf-8-sig', 'utf-8', 'utf-16', 'utf-16-le', 'utf-16-be', 'latin-1']
            for encoding in encodings:
                try:
                    return data.decode(encoding)
                except (UnicodeDecodeError, AttributeError):
                    continue
            
            # If all encodings fail, return with replacement characters
            return data.decode('utf-8', errors='replace')
        except Exception as e:
            print(f"[FILE_OPS] ❌ REST API read failed: {e}")
            raise IOError(f"Failed to read Volume file {path_str}: {e}")
    
    # Use standard Python for local paths with encoding detection
    encodings = ['utf-8-sig', 'utf-8', 'utf-16', 'utf-16-le', 'utf-16-be', 'latin-1']
    for encoding in encodings:
        try:
            with open(path_str, 'r', encoding=encoding) as f:
                return f.read()
        except (UnicodeDecodeError, UnicodeError):
            continue
    
    # Fallback: read with replacement characters
    with open(path_str, 'r', encoding='utf-8', errors='replace') as f:
        return f.read()


def read_file_bytes(path_str: str) -> bytes:
    """
    Read file content as bytes.
    
    Args:
        path_str: Full file path (local or Volume path)
    
    Returns:
        File content as bytes
    """
    # Use Databricks SDK for Volume paths
    if IS_DATABRICKS_APP and path_str.startswith("/Volumes/") and WORKSPACE_CLIENT:
        try:
            response = WORKSPACE_CLIENT.files.download(path_str)
            # The response has a .contents attribute which is a StreamingResponse/bytes
            if hasattr(response, 'contents'):
                contents = response.contents
                # If contents is already bytes, return it
                if isinstance(contents, bytes):
                    return contents
                # If it has a read() method (file-like), read it
                elif hasattr(contents, 'read'):
                    return contents.read()
                # Otherwise try to convert to bytes
                else:
                    return bytes(contents)
            else:
                raise IOError(f"Unexpected response type from SDK: {type(response)}")
        except Exception as e:
            raise IOError(f"Failed to read Volume file {path_str}: {e}")
    
    # Use standard Python for local paths
    with open(path_str, 'rb') as f:
        return f.read()


def write_file_content(path_str: str, content: str) -> bool:
    """
    Write file content from text.
    
    Args:
        path_str: Full file path (local or Volume path)
        content: Text content to write
    
    Returns:
        True if successful, False otherwise
    """
    try:
        # Use REST API for Volume paths (SDK upload has timeout issues)
        if IS_DATABRICKS_APP and path_str.startswith("/Volumes/"):
            try:
                from databricks.sdk.core import Config
                cfg = Config()
                headers = cfg.authenticate()
                
                # Use direct REST API for file upload
                rest_url = f"{cfg.host}/api/2.0/fs/files{path_str}"
                print(f"[FILE_OPS] Attempting REST API upload to: {rest_url}")
                
                content_bytes = content.encode('utf-8')
                headers['Content-Type'] = 'application/octet-stream'
                
                response = requests.put(rest_url, data=content_bytes, headers=headers, params={'overwrite': 'true'}, timeout=300)
                response.raise_for_status()
                
                print(f"[FILE_OPS] ✓ Wrote file to Volume (REST API): {path_str}")
                return True
            except Exception as e:
                print(f"[FILE_OPS] ❌ Failed to write Volume file {path_str}: {e}")
                import traceback
                traceback.print_exc()
                return False
        
        # Use standard Python for local paths
        ensure_directory_exists(str(Path(path_str).parent))
        with open(path_str, 'w', encoding='utf-8') as f:
            f.write(content)
        return True
        
    except Exception as e:
        print(f"[FILE_OPS] ⚠️ Could not write file {path_str}: {e}")
        return False


def write_file_bytes(path_str: str, content: bytes) -> bool:
    """
    Write file content from bytes.
    
    Args:
        path_str: Full file path (local or Volume path)
        content: Binary content to write
    
    Returns:
        True if successful, False otherwise
    """
    try:
        # Use Databricks SDK for Volume paths
        if IS_DATABRICKS_APP and path_str.startswith("/Volumes/") and WORKSPACE_CLIENT:
            try:
                import io
                WORKSPACE_CLIENT.files.upload(path_str, io.BytesIO(content), overwrite=True)
                print(f"[FILE_OPS] ✓ Wrote bytes to Volume (SDK): {path_str}")
                return True
            except Exception as e:
                print(f"[FILE_OPS] ⚠️ Failed to write Volume file {path_str}: {e}")
                return False
        
        # Use standard Python for local paths
        ensure_directory_exists(str(Path(path_str).parent))
        with open(path_str, 'wb') as f:
            f.write(content)
        return True
        
    except Exception as e:
        print(f"[FILE_OPS] ⚠️ Could not write file {path_str}: {e}")
        return False


def file_exists(path_str: str) -> bool:
    """
    Check if file exists.
    
    Args:
        path_str: Full file path (local or Volume path)
    
    Returns:
        True if file exists, False otherwise
    """
    # Use Databricks SDK for Volume paths
    if IS_DATABRICKS_APP and path_str.startswith("/Volumes/") and WORKSPACE_CLIENT:
        try:
            WORKSPACE_CLIENT.files.get_metadata(path_str)
            return True
        except:
            return False
    
    # Use standard Python for local paths
    try:
        return Path(path_str).exists() and Path(path_str).is_file()
    except:
        return False


def delete_file(path_str: str) -> bool:
    """
    Delete a file.
    
    Args:
        path_str: Full file path (local or Volume path)
    
    Returns:
        True if successful, False otherwise
    """
    try:
        Path(path_str).unlink()
        return True
    except Exception as e:
        print(f"[FILE_OPS] ⚠️ Could not delete file {path_str}: {e}")
        return False


# ============================================================================
# DIRECTORY OPERATIONS
# ============================================================================

def ensure_directory_exists(path_str: str) -> bool:
    """
    Ensure directory exists.
    - For local paths: Creates directories if needed
    - For Databricks Volumes: Checks if directory exists (directories must exist in Volume)
    
    Args:
        path_str: Full directory path (local or Volume path)
    
    Returns:
        True if directory exists, False otherwise
    """
    try:
        # For Databricks Volume paths: Use REST API (SDK has timeout issues)
        if IS_DATABRICKS_APP and path_str.startswith("/Volumes/"):
            try:
                from databricks.sdk.core import Config
                cfg = Config()
                headers = cfg.authenticate()
                
                # Check if directory exists by trying to list it
                list_url = f"{cfg.host}/api/2.0/fs/directories{path_str}"
                response = requests.get(list_url, headers=headers, timeout=30)
                
                if response.status_code == 200:
                    print(f"[FILE_OPS] ✓ Volume directory exists (REST API): {path_str}")
                    return True
                else:
                    # Directory doesn't exist - create it by uploading a .gitkeep file
                    print(f"[FILE_OPS] Creating Volume directory (REST API): {path_str}")
                    gitkeep_path = f"{path_str}/.gitkeep"
                    gitkeep_content = b"# Directory created by file_operations\n"
                    
                    upload_url = f"{cfg.host}/api/2.0/fs/files{gitkeep_path}"
                    headers['Content-Type'] = 'application/octet-stream'
                    response = requests.put(upload_url, data=gitkeep_content, headers=headers, params={'overwrite': 'true'}, timeout=30)
                    
                    if response.status_code in [200, 201, 204]:
                        print(f"[FILE_OPS] ✓ Volume directory created (REST API): {path_str}")
                        return True
                    else:
                        print(f"[FILE_OPS] ⚠️ Failed to create Volume directory: {path_str} (status {response.status_code})")
                        return False
            except Exception as e:
                print(f"[FILE_OPS] ⚠️ Error with Volume directory {path_str}: {e}")
                import traceback
                traceback.print_exc()
                return False
        
        # For local paths: Create if needed
        Path(path_str).mkdir(parents=True, exist_ok=True)
        print(f"[FILE_OPS] ✓ Local directory ready: {path_str}")
        return True
        
    except Exception as e:
        print(f"[FILE_OPS] ⚠️ Error with directory {path_str}: {e}")
        return False


def list_directory(path_str: str) -> List[str]:
    """
    List directory contents.
    
    Args:
        path_str: Full directory path (local or Volume path)
    
    Returns:
        List of file/directory paths
    """
    # Use Databricks SDK for Volume paths
    if IS_DATABRICKS_APP and path_str.startswith("/Volumes/") and WORKSPACE_CLIENT:
        try:
            contents = list(WORKSPACE_CLIENT.files.list_directory_contents(path_str))
            return [item.path for item in contents]
        except Exception as e:
            print(f"[FILE_OPS] ⚠️ Could not list Volume directory {path_str}: {e}")
            return []
    
    # Use standard Python for local paths
    try:
        path = Path(path_str)
        if not path.exists():
            return []
        return [str(p) for p in path.iterdir()]
    except Exception as e:
        print(f"[FILE_OPS] ⚠️ Could not list directory {path_str}: {e}")
        return []


def directory_exists(path_str: str) -> bool:
    """
    Check if directory exists.
    
    Args:
        path_str: Full directory path (local or Volume path)
    
    Returns:
        True if directory exists, False otherwise
    """
    # Use Databricks SDK for Volume paths
    if IS_DATABRICKS_APP and path_str.startswith("/Volumes/") and WORKSPACE_CLIENT:
        try:
            # Try to list directory contents - if it works, it's a directory
            list(WORKSPACE_CLIENT.files.list_directory_contents(path_str))
            return True
        except:
            return False
    
    # Use standard Python for local paths
    try:
        return Path(path_str).exists() and Path(path_str).is_dir()
    except:
        return False


# ============================================================================
# JSON OPERATIONS (convenience functions)
# ============================================================================

def read_json_file(path_str: str) -> Dict[Any, Any]:
    """
    Read and parse JSON file.
    
    Args:
        path_str: Full file path (local or Volume path)
    
    Returns:
        Parsed JSON data as dictionary
    """
    content = read_file_content(path_str)
    return json.loads(content)


def write_json_file(path_str: str, data: Dict[Any, Any], indent: int = 2) -> bool:
    """
    Write data to JSON file.
    
    Args:
        path_str: Full file path (local or Volume path)
        data: Data to write as JSON
        indent: JSON indentation level
    
    Returns:
        True if successful, False otherwise
    """
    try:
        content = json.dumps(data, indent=indent)
        return write_file_content(path_str, content)
    except Exception as e:
        print(f"[FILE_OPS] ⚠️ Could not write JSON file {path_str}: {e}")
        return False


# ============================================================================
# CONTEXT MANAGERS (for compatibility with existing 'with open()' patterns)
# ============================================================================

def open_file(path_str: str, mode: str = 'r', encoding: str = 'utf-8'):
    """
    Open a file - works with both local and Databricks Volumes.
    Drop-in replacement for Python's built-in open().
    
    Args:
        path_str: Full file path (local or Volume path)
        mode: File mode ('r', 'w', 'rb', 'wb', etc.)
        encoding: Text encoding (for text modes)
    
    Returns:
        File handle
    
    Usage:
        with open_file('/path/to/file.json', 'r') as f:
            data = json.load(f)
    
    Note: This is just an alias for open() since standard Python works with Volumes
    """
    if 'b' in mode:
        return open(path_str, mode)
    else:
        return open(path_str, mode, encoding=encoding)
