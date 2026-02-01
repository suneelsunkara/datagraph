# Project Storage Strategy: Databricks Volumes Mapping

## Question

Should projects/folders be mapped to actual Databricks Unity Catalog Volume directories, or just stored as metadata?

## Answer: Hybrid Approach (Recommended)

**Projects/Folders = Metadata (Database)**  
**Extractions = Physical Files (Volumes with Organized Paths)**

---

## Storage Architecture

### Current State (Before Projects/Folders)

```
Unity Catalog Volume: /Volumes/{catalog}/{schema}/{volume_name}/
├── inputs/
│   ├── sql_sources/
│   │   ├── session_abc123/
│   │   │   ├── file1.sql
│   │   │   └── file2.sql
│   │   └── session_xyz789/
│   │       └── data.sql
│   ├── non_sql_sources/
│   │   └── session_def456/
│   │       └── powerbi.json
│   └── image_sources/
│       └── session_ghi789/
│           └── diagram.png
├── extracts/
│   ├── sql_sources/
│   │   ├── session_abc123.json
│   │   └── session_xyz789.json
│   ├── non_sql_sources/
│   │   └── session_def456.json
│   └── image_sources/
│       └── session_ghi789.json
└── sessions/
    ├── session_abc123.json (metadata)
    ├── session_xyz789.json
    └── session_def456.json

Problems:
❌ Flat structure - all sessions mixed together
❌ No organization by project or business context
❌ Hard to find related extractions
❌ Can't bulk manage (e.g., "archive all Sales System extractions")
```

### New State (With Projects/Folders)

```
Unity Catalog Volume: /Volumes/{catalog}/{schema}/{volume_name}/

├── projects/                           ← NEW: Organized by project
│   ├── proj_oracle_migration_2024/    ← Project directory
│   │   ├── metadata.json              ← Project-level metadata
│   │   │   {
│   │   │     "project_id": "proj_oracle_migration_2024",
│   │   │     "name": "Oracle to Databricks Migration 2024",
│   │   │     "created_at": "2024-01-15",
│   │   │     "folders": ["folder_sales", "folder_finance", ...]
│   │   │   }
│   │   │
│   │   ├── folders/
│   │   │   ├── folder_sales/          ← Folder directory
│   │   │   │   ├── metadata.json      ← Folder-level metadata
│   │   │   │   │   {
│   │   │   │   │     "folder_id": "folder_sales",
│   │   │   │   │     "name": "Sales System",
│   │   │   │   │     "criticality": "CRITICAL",
│   │   │   │   │     "business_owner": "Sarah Chen",
│   │   │   │   │     "extractions": ["ext_001", "ext_002", "ext_003"]
│   │   │   │   │   }
│   │   │   │   │
│   │   │   │   ├── inputs/            ← Source files per extraction
│   │   │   │   │   ├── ext_001_sql/
│   │   │   │   │   │   ├── schema.sql
│   │   │   │   │   │   ├── views.sql
│   │   │   │   │   │   └── procedures.sql
│   │   │   │   │   ├── ext_002_powerbi/
│   │   │   │   │   │   └── sales_analytics.json
│   │   │   │   │   └── ext_003_diagram/
│   │   │   │   │       └── sales_erd.pdf
│   │   │   │   │
│   │   │   │   ├── extracts/          ← Extraction results
│   │   │   │   │   ├── ext_001.json   ← SQL extraction
│   │   │   │   │   │   {
│   │   │   │   │   │     "extraction_id": "ext_001",
│   │   │   │   │   │     "name": "PROD-SALES-01 Database",
│   │   │   │   │   │     "source_type": "sql",
│   │   │   │   │   │     "nodes": [...],
│   │   │   │   │   │     "edges": [...]
│   │   │   │   │   │   }
│   │   │   │   │   ├── ext_002.json   ← Power BI extraction
│   │   │   │   │   └── ext_003.json   ← Diagram extraction
│   │   │   │   │
│   │   │   │   ├── mappings/          ← Cross-source mappings
│   │   │   │   │   ├── powerbi_to_sql.json
│   │   │   │   │   │   {
│   │   │   │   │   │     "source_extraction": "ext_002",
│   │   │   │   │   │     "target_extraction": "ext_001",
│   │   │   │   │   │     "mappings": [
│   │   │   │   │   │       {"powerbi": "Table.Sales", "sql": "Table.sales_transactions", "confidence": 0.95}
│   │   │   │   │   │     ]
│   │   │   │   │   │   }
│   │   │   │   │   └── diagram_validation.json
│   │   │   │   │
│   │   │   │   └── unified_graph.json ← Merged graph for folder
│   │   │   │       {
│   │   │   │         "folder_id": "folder_sales",
│   │   │   │         "source_extractions": ["ext_001", "ext_002", "ext_003"],
│   │   │   │         "merge_strategy": "union",
│   │   │   │         "nodes": [...],  ← All 3 sources merged
│   │   │   │         "edges": [...],
│   │   │   │         "provenance": {...}
│   │   │   │       }
│   │   │   │
│   │   │   ├── folder_finance/
│   │   │   │   ├── metadata.json
│   │   │   │   ├── inputs/
│   │   │   │   ├── extracts/
│   │   │   │   ├── mappings/
│   │   │   │   └── unified_graph.json
│   │   │   │
│   │   │   ├── folder_hr/
│   │   │   └── folder_customer_service/
│   │   │
│   │   └── unified_graph.json         ← Project-wide unified graph
│   │       {
│   │         "project_id": "proj_oracle_migration_2024",
│   │         "folders": ["folder_sales", "folder_finance", ...],
│   │         "total_nodes": 3500,
│   │         "total_edges": 6200,
│   │         "nodes": [...],  ← All folders merged
│   │         "edges": [...]
│   │       }
│   │
│   ├── proj_tech_debt_q4/
│   │   ├── metadata.json
│   │   ├── folders/
│   │   └── unified_graph.json
│   │
│   └── proj_multi_tenant_analysis/
│       ├── metadata.json
│       ├── folders/
│       └── unified_graph.json
│
├── legacy/                              ← OLD: Backward compatibility
│   ├── inputs/
│   │   ├── sql_sources/
│   │   ├── non_sql_sources/
│   │   └── image_sources/
│   ├── extracts/
│   └── sessions/
│
└── temp/                                ← Temporary uploads (pre-project assignment)
    └── upload_xyz123/
        └── pending_files/

Benefits:
✅ Organized hierarchy matching UI structure
✅ Easy to find all files for a project/folder
✅ Bulk operations: "Archive entire Sales System folder"
✅ Clear ownership and context
✅ Cross-source files grouped together
✅ Cached unified graphs for performance
```

---

## Why Hybrid Approach?

### Metadata in Database
**Projects and Folders** → Stored in database tables

**Reasons**:
1. **Fast Queries**: List projects, search folders, filter by tags
2. **Relationships**: Foreign keys, joins, complex queries
3. **Access Control**: User permissions, sharing, roles
4. **Versioning**: Track changes to project/folder metadata
5. **Transactions**: Atomic updates across multiple entities

**Database Tables**:
```sql
CREATE TABLE projects (
    project_id VARCHAR(50) PRIMARY KEY,
    workspace_id VARCHAR(50),
    name VARCHAR(255),
    description TEXT,
    status VARCHAR(20),
    tags TEXT[],
    business_context JSON,
    settings JSON,
    created_at TIMESTAMP,
    updated_at TIMESTAMP
);

CREATE TABLE folders (
    folder_id VARCHAR(50) PRIMARY KEY,
    project_id VARCHAR(50) REFERENCES projects(project_id),
    name VARCHAR(255),
    folder_type VARCHAR(50),
    business_context JSON,
    display_order INT,
    created_at TIMESTAMP
);

CREATE TABLE extractions (
    extraction_id VARCHAR(50) PRIMARY KEY,
    folder_id VARCHAR(50) REFERENCES folders(folder_id),
    project_id VARCHAR(50) REFERENCES projects(project_id),
    name VARCHAR(255),
    source_type VARCHAR(20),
    -- File paths in volume
    input_path VARCHAR(500),      -- e.g., /projects/proj_123/folders/folder_456/inputs/ext_001_sql/
    extract_path VARCHAR(500),    -- e.g., /projects/proj_123/folders/folder_456/extracts/ext_001.json
    -- Extraction metadata
    extracted_at TIMESTAMP,
    model_used VARCHAR(100),
    object_counts JSON
);
```

### Files in Volumes
**Extraction data, source files, mappings** → Stored in Unity Catalog Volumes

**Reasons**:
1. **Large Files**: Source SQL files, diagrams, PDFs can be 100+ MB
2. **Unstructured Data**: JSON extraction results with nested objects
3. **Databricks Integration**: Native volume support, DBFS access
4. **Scalability**: Volumes handle large datasets better than database BLOBs
5. **Direct Access**: Can be accessed by Databricks notebooks, jobs
6. **Cost**: Cheaper storage than database for large files

**Volume Path Structure**:
```
/Volumes/{catalog}/{schema}/{volume}/projects/{project_id}/folders/{folder_id}/
```

---

## Path Generation Examples

### Example 1: Create New Extraction

```python
# User creates extraction in folder
project_id = "proj_oracle_migration_2024"
folder_id = "folder_sales"
extraction_id = "ext_001"
extraction_name = "PROD-SALES-01 Database"
source_type = "sql"

# Generate volume paths
base_path = f"/Volumes/{catalog}/{schema}/{volume}/projects/{project_id}/folders/{folder_id}"

input_path = f"{base_path}/inputs/{extraction_id}_{source_type}/"
extract_path = f"{base_path}/extracts/{extraction_id}.json"

# Save to database
db.execute("""
    INSERT INTO extractions 
    (extraction_id, folder_id, project_id, name, source_type, input_path, extract_path)
    VALUES (?, ?, ?, ?, ?, ?, ?)
""", (extraction_id, folder_id, project_id, extraction_name, source_type, input_path, extract_path))

# Save files to volume
save_uploaded_files(uploaded_files, input_path)
save_extraction_result(extraction_result, extract_path)
```

### Example 2: List All Extractions in Folder

```python
# Query database for metadata
extractions = db.query("""
    SELECT * FROM extractions 
    WHERE folder_id = ? 
    ORDER BY extracted_at DESC
""", (folder_id,))

# For each extraction, read result from volume
for extraction in extractions:
    result = read_json_from_volume(extraction.extract_path)
    # Display in UI
```

### Example 3: Generate Unified Graph

```python
# Get all extractions in folder
extractions = db.query("""
    SELECT extraction_id, extract_path 
    FROM extractions 
    WHERE folder_id = ?
""", (folder_id,))

# Read extraction results from volume
extraction_results = []
for ext in extractions:
    result = read_json_from_volume(ext.extract_path)
    extraction_results.append(result)

# Merge into unified graph
unified_graph = merge_extractions(extraction_results, strategy="union")

# Save unified graph to volume (cached)
unified_graph_path = f"{base_path}/unified_graph.json"
save_json_to_volume(unified_graph, unified_graph_path)

# Update folder metadata in database
db.execute("""
    UPDATE folders 
    SET unified_graph_path = ?, 
        unified_graph_updated_at = ?
    WHERE folder_id = ?
""", (unified_graph_path, now(), folder_id))
```

---

## Volume Path Patterns

### Pattern 1: Organized by Project/Folder (Recommended)

**Pros**:
- ✅ Intuitive structure matching UI
- ✅ Easy to find all files for a project
- ✅ Bulk operations (archive entire project)
- ✅ Clear ownership and context
- ✅ Can set permissions at folder level

**Cons**:
- ❌ Path length can get long
- ❌ Need to update paths if project/folder renamed

**When to Use**: Production use (always)

### Pattern 2: Flat by Extraction ID (Alternative)

```
/Volumes/{catalog}/{schema}/{volume}/
├── extractions/
│   ├── ext_001/
│   │   ├── inputs/
│   │   └── result.json
│   ├── ext_002/
│   └── ext_003/
```

**Pros**:
- ✅ Simple path structure
- ✅ Independent of project/folder changes
- ✅ Easy to reference by ID

**Cons**:
- ❌ Lost context (which project/folder?)
- ❌ Hard to find related extractions
- ❌ Can't bulk operate by project

**When to Use**: Not recommended (loses organizational benefits)

---

## Implementation Details

### 1. Path Utilities Module

```python
# api/volume_paths.py

from typing import Optional
import os

class VolumePaths:
    """Centralized path management for Unity Catalog Volumes"""
    
    def __init__(self, volume_path: str):
        """
        Args:
            volume_path: Base volume path, e.g., /Volumes/catalog/schema/data_lineage
        """
        self.volume_path = volume_path
    
    def project_base(self, project_id: str) -> str:
        """Get base path for project"""
        return os.path.join(self.volume_path, "projects", project_id)
    
    def folder_base(self, project_id: str, folder_id: str) -> str:
        """Get base path for folder"""
        return os.path.join(self.project_base(project_id), "folders", folder_id)
    
    def extraction_inputs(self, project_id: str, folder_id: str, 
                         extraction_id: str, source_type: str) -> str:
        """Get path for extraction input files"""
        folder_path = self.folder_base(project_id, folder_id)
        return os.path.join(folder_path, "inputs", f"{extraction_id}_{source_type}")
    
    def extraction_result(self, project_id: str, folder_id: str, 
                         extraction_id: str) -> str:
        """Get path for extraction result JSON"""
        folder_path = self.folder_base(project_id, folder_id)
        return os.path.join(folder_path, "extracts", f"{extraction_id}.json")
    
    def folder_mappings(self, project_id: str, folder_id: str) -> str:
        """Get path for cross-source mappings in folder"""
        folder_path = self.folder_base(project_id, folder_id)
        return os.path.join(folder_path, "mappings")
    
    def folder_unified_graph(self, project_id: str, folder_id: str) -> str:
        """Get path for folder unified graph (cached)"""
        folder_path = self.folder_base(project_id, folder_id)
        return os.path.join(folder_path, "unified_graph.json")
    
    def project_unified_graph(self, project_id: str) -> str:
        """Get path for project-wide unified graph (cached)"""
        return os.path.join(self.project_base(project_id), "unified_graph.json")
    
    def folder_metadata(self, project_id: str, folder_id: str) -> str:
        """Get path for folder metadata JSON (backup, not primary)"""
        folder_path = self.folder_base(project_id, folder_id)
        return os.path.join(folder_path, "metadata.json")
    
    def project_metadata(self, project_id: str) -> str:
        """Get path for project metadata JSON (backup)"""
        return os.path.join(self.project_base(project_id), "metadata.json")


# Usage example
volume_paths = VolumePaths("/Volumes/main/default/data_lineage")

# Create extraction
input_path = volume_paths.extraction_inputs("proj_123", "folder_456", "ext_001", "sql")
# /Volumes/main/default/data_lineage/projects/proj_123/folders/folder_456/inputs/ext_001_sql

result_path = volume_paths.extraction_result("proj_123", "folder_456", "ext_001")
# /Volumes/main/default/data_lineage/projects/proj_123/folders/folder_456/extracts/ext_001.json
```

### 2. Volume Operations Module

```python
# api/volume_operations.py

import os
import json
from pathlib import Path
from typing import Dict, List, Any

class VolumeOperations:
    """Operations for reading/writing to Unity Catalog Volumes"""
    
    @staticmethod
    def ensure_dir(path: str):
        """Create directory if it doesn't exist"""
        Path(path).mkdir(parents=True, exist_ok=True)
    
    @staticmethod
    def write_json(path: str, data: Dict[str, Any]):
        """Write JSON data to volume"""
        VolumeOperations.ensure_dir(os.path.dirname(path))
        with open(path, 'w') as f:
            json.dump(data, f, indent=2)
    
    @staticmethod
    def read_json(path: str) -> Dict[str, Any]:
        """Read JSON data from volume"""
        if not os.path.exists(path):
            raise FileNotFoundError(f"File not found: {path}")
        with open(path, 'r') as f:
            return json.load(f)
    
    @staticmethod
    def list_files(path: str, extension: Optional[str] = None) -> List[str]:
        """List files in directory, optionally filtered by extension"""
        if not os.path.exists(path):
            return []
        files = os.listdir(path)
        if extension:
            files = [f for f in files if f.endswith(extension)]
        return files
    
    @staticmethod
    def copy_uploaded_files(uploaded_files: List[Any], destination: str):
        """Copy uploaded files to volume"""
        VolumeOperations.ensure_dir(destination)
        for file in uploaded_files:
            file_path = os.path.join(destination, file.filename)
            with open(file_path, 'wb') as f:
                f.write(file.file.read())
    
    @staticmethod
    def delete_directory(path: str):
        """Delete directory and all contents (use with caution!)"""
        if os.path.exists(path):
            import shutil
            shutil.rmtree(path)
    
    @staticmethod
    def move_directory(source: str, destination: str):
        """Move directory to new location"""
        if os.path.exists(source):
            import shutil
            VolumeOperations.ensure_dir(os.path.dirname(destination))
            shutil.move(source, destination)
```

### 3. Database Schema Integration

```sql
-- Store volume paths in database for quick lookups

CREATE TABLE extractions (
    extraction_id VARCHAR(50) PRIMARY KEY,
    folder_id VARCHAR(50) REFERENCES folders(folder_id),
    project_id VARCHAR(50) REFERENCES projects(project_id),
    
    -- Extraction metadata
    name VARCHAR(255),
    source_type VARCHAR(20),
    extracted_at TIMESTAMP,
    model_used VARCHAR(100),
    
    -- Volume paths (relative to volume base)
    input_path VARCHAR(500),      -- Where uploaded files are stored
    extract_path VARCHAR(500),    -- Where extraction JSON is stored
    
    -- Counts for UI display (avoid reading full JSON)
    total_nodes INT,
    total_edges INT,
    confidence FLOAT,
    
    -- Full extraction result stored in volume at extract_path
    -- We store counts here for quick listing, but read from volume for details
);

CREATE TABLE folders (
    folder_id VARCHAR(50) PRIMARY KEY,
    project_id VARCHAR(50) REFERENCES projects(project_id),
    
    -- Folder metadata
    name VARCHAR(255),
    folder_type VARCHAR(50),
    business_context JSON,
    
    -- Cached unified graph path
    unified_graph_path VARCHAR(500),
    unified_graph_updated_at TIMESTAMP,
    
    -- Aggregated stats (updated on extraction)
    total_extractions INT DEFAULT 0,
    total_nodes INT DEFAULT 0,
    total_edges INT DEFAULT 0
);
```

---

## Migration Strategy (Existing Sessions → Projects)

### Option 1: Auto-Migrate to Default Project

```python
def migrate_legacy_sessions():
    """
    Migrate existing sessions to default project structure
    """
    # Create default project
    default_project_id = "proj_default"
    create_project(default_project_id, "Default Project", "Auto-created for legacy sessions")
    
    # Create default folder
    default_folder_id = "folder_default"
    create_folder(default_folder_id, default_project_id, "Uncategorized")
    
    # Get all legacy sessions
    legacy_sessions = list_legacy_sessions()
    
    for session in legacy_sessions:
        # Move files to new structure
        old_input_path = f"/Volumes/.../inputs/{session.source_type}/{session.session_id}/"
        new_input_path = volume_paths.extraction_inputs(
            default_project_id, default_folder_id, session.session_id, session.source_type
        )
        
        VolumeOperations.move_directory(old_input_path, new_input_path)
        
        # Create extraction record
        create_extraction(
            extraction_id=session.session_id,
            folder_id=default_folder_id,
            project_id=default_project_id,
            name=f"Migrated: {session.session_id}",
            source_type=session.source_type,
            input_path=new_input_path,
            # ... other fields
        )
```

### Option 2: Manual Organization Tool

Provide UI for users to organize legacy sessions:
```
UI: Legacy Session Migration Tool
┌────────────────────────────────────────────────────┐
│ You have 18 legacy sessions                        │
│                                                    │
│ Select sessions to organize:                       │
│ ☑ session_abc123 (SQL, 295 objects)                │
│ ☑ session_xyz789 (Power BI, 271 objects)           │
│ ☐ session_def456 (SQL, 180 objects)                │
│                                                    │
│ Move to:                                           │
│ Project: [Oracle Migration ▼]                      │
│ Folder: [Sales System ▼]                           │
│                                                    │
│ [Migrate Selected]                                 │
└────────────────────────────────────────────────────┘
```

---

## Performance Considerations

### 1. Caching Strategy

**Problem**: Reading full extraction JSONs from volume on every page load is slow

**Solution**: Cache metadata in database, full data in volume

```python
# FAST: Get extraction counts for UI listing
extractions = db.query("""
    SELECT extraction_id, name, total_nodes, total_edges, confidence
    FROM extractions 
    WHERE folder_id = ?
""", (folder_id,))
# Returns instantly (from database)

# SLOW: Get full extraction details only when needed
extraction_detail = VolumeOperations.read_json(extraction.extract_path)
# Only do this when user clicks "View Details"
```

### 2. Unified Graph Caching

**Problem**: Merging 3-5 extractions on every page load is expensive

**Solution**: Cache unified graph in volume, invalidate on changes

```python
def get_folder_unified_graph(folder_id: str):
    """Get cached unified graph or regenerate if stale"""
    folder = db.get_folder(folder_id)
    
    # Check if cached graph exists and is up-to-date
    if folder.unified_graph_path and is_cache_valid(folder):
        return VolumeOperations.read_json(folder.unified_graph_path)
    
    # Cache miss or stale - regenerate
    unified_graph = generate_unified_graph(folder_id)
    
    # Save to volume
    unified_path = volume_paths.folder_unified_graph(folder.project_id, folder_id)
    VolumeOperations.write_json(unified_path, unified_graph)
    
    # Update database
    db.update_folder(folder_id, {
        "unified_graph_path": unified_path,
        "unified_graph_updated_at": now()
    })
    
    return unified_graph

def is_cache_valid(folder):
    """Check if cached unified graph is still valid"""
    if not folder.unified_graph_updated_at:
        return False
    
    # Check if any extraction has been updated since cache
    latest_extraction = db.query("""
        SELECT MAX(extracted_at) as latest 
        FROM extractions 
        WHERE folder_id = ?
    """, (folder.folder_id,))[0].latest
    
    return folder.unified_graph_updated_at > latest_extraction
```

### 3. Lazy Loading

**UI Pattern**: Load only what's visible

```python
# Page 1: Projects list - Only load project metadata
GET /api/projects
→ Returns: [{"project_id", "name", "total_folders", "total_extractions"}]
→ Fast: Database query only, no volume reads

# Page 2: Project detail - Load folder metadata
GET /api/projects/{project_id}/folders
→ Returns: [{"folder_id", "name", "total_extractions", "total_nodes"}]
→ Fast: Database query only

# Page 3: Folder detail - Load extraction metadata
GET /api/folders/{folder_id}/extractions
→ Returns: [{"extraction_id", "name", "total_nodes", "total_edges"}]
→ Fast: Database query only

# Page 4: Extraction detail - Load full extraction
GET /api/extractions/{extraction_id}
→ Returns: Full extraction JSON with all nodes/edges
→ Slower: Read from volume, but only when user explicitly views details
```

---

## Databricks Volume Permissions

### Volume Access Control

```sql
-- Grant permissions to service principal (for API backend)
GRANT READ, WRITE ON VOLUME {catalog}.{schema}.{volume} TO `service-principal-id`;

-- Grant read-only to end users (for notebooks)
GRANT READ ON VOLUME {catalog}.{schema}.{volume} TO `user-group`;
```

### Path-Based Security (Future Enhancement)

```python
# Check if user has access to project
def check_project_access(user_id: str, project_id: str) -> bool:
    # Query project_members table
    return db.query("""
        SELECT 1 FROM project_members 
        WHERE project_id = ? AND user_email = ?
    """, (project_id, user_id)) is not None

# Before reading from volume
if not check_project_access(current_user.email, project_id):
    raise PermissionError("Access denied")
```

---

## Summary

### Storage Strategy

| Data Type | Storage Location | Reason |
|-----------|------------------|--------|
| **Project metadata** | Database | Fast queries, relationships |
| **Folder metadata** | Database | Fast queries, relationships |
| **Extraction metadata** | Database (counts) + Volume (full data) | Fast listing, detailed on-demand |
| **Source files** | Volume (organized by project/folder) | Large files, structured storage |
| **Extraction results** | Volume (organized by project/folder) | JSON with nested data |
| **Cross-source mappings** | Volume (organized by folder) | Complex JSON structures |
| **Unified graphs** | Volume (cached, organized by folder) | Large merged graphs |

### Volume Path Structure

```
/Volumes/{catalog}/{schema}/{volume}/
└── projects/
    └── {project_id}/
        ├── metadata.json (backup)
        ├── folders/
        │   └── {folder_id}/
        │       ├── metadata.json (backup)
        │       ├── inputs/{extraction_id}_{type}/ (source files)
        │       ├── extracts/{extraction_id}.json (results)
        │       ├── mappings/ (cross-source links)
        │       └── unified_graph.json (cached merge)
        └── unified_graph.json (project-wide merge)
```

### Key Benefits

✅ **Organized**: Intuitive structure matching UI  
✅ **Performant**: Metadata in DB, large data in volume  
✅ **Scalable**: Handles 1000+ projects, 10000+ extractions  
✅ **Maintainable**: Clear paths, easy debugging  
✅ **Databricks-Native**: Uses Unity Catalog Volumes properly  
✅ **Cached**: Unified graphs cached for fast access  

---

This strategy gives you the best of both worlds: fast queries via database, scalable storage via volumes, and clear organization matching your UI structure.

