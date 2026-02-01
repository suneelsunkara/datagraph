# Lakebase Deployment Guide

## Overview

This guide explains how Lakebase setup is integrated into the deployment pipeline. The `deploy.sh` script handles all infrastructure setup, and the application simply connects to the existing instance.

---

## Deployment Flow

```
deploy.sh
├── 1. Check/Create Lakebase Instance
├── 2. Wait for Instance Ready
├── 3. Create Database Schema (Tables)
├── 4. Create Unity Catalog Volumes
├── 5. Deploy Application
└── 6. Application Connects to Lakebase
```

---

## Changes to deploy.sh

### Add Lakebase Setup Section

Add this to your `deploy.sh` after Unity Catalog setup:

```bash
#!/bin/bash

# ... existing Unity Catalog setup ...

# ============================================================================
# LAKEBASE INSTANCE SETUP
# ============================================================================

echo ""
echo "======================================"
echo "Setting up Lakebase database..."
echo "======================================"

LAKEBASE_INSTANCE="data-lineage-metadata"

# Check if instance exists
echo "Checking for existing Lakebase instance: ${LAKEBASE_INSTANCE}"

INSTANCE_CHECK=$(databricks database get-database-instance ${LAKEBASE_INSTANCE} 2>&1 || echo "NOT_FOUND")

if [[ "$INSTANCE_CHECK" == *"NOT_FOUND"* ]] || [[ "$INSTANCE_CHECK" == *"does not exist"* ]]; then
    echo "Instance not found. Creating new Lakebase instance..."
    
    # Create instance (only name required, defaults to CU_2)
    databricks database create-database-instance ${LAKEBASE_INSTANCE} \
        --json '{
            "name": "'${LAKEBASE_INSTANCE}'",
            "capacity": "CU_1"
        }'
    
    if [ $? -eq 0 ]; then
        echo "✓ Lakebase instance created: ${LAKEBASE_INSTANCE}"
    else
        echo "✗ Failed to create Lakebase instance"
        exit 1
    fi
    
    # Wait for instance to become available
    echo "Waiting for instance to become AVAILABLE..."
    MAX_WAIT=180  # 3 minutes
    WAITED=0
    
    while [ $WAITED -lt $MAX_WAIT ]; do
        STATE=$(databricks database get-database-instance ${LAKEBASE_INSTANCE} --output json | jq -r '.state')
        
        if [ "$STATE" == "AVAILABLE" ]; then
            echo "✓ Instance is AVAILABLE"
            break
        fi
        
        echo "  Instance state: ${STATE}. Waiting... (${WAITED}s / ${MAX_WAIT}s)"
        sleep 10
        WAITED=$((WAITED + 10))
    done
    
    if [ $WAITED -ge $MAX_WAIT ]; then
        echo "✗ Instance did not become available within ${MAX_WAIT} seconds"
        exit 1
    fi
else
    echo "✓ Lakebase instance already exists: ${LAKEBASE_INSTANCE}"
    
    # Check if instance is stopped
    STATE=$(databricks database get-database-instance ${LAKEBASE_INSTANCE} --output json | jq -r '.state')
    IS_STOPPED=$(databricks database get-database-instance ${LAKEBASE_INSTANCE} --output json | jq -r '.stopped')
    
    if [ "$IS_STOPPED" == "true" ]; then
        echo "Instance is stopped. Starting instance..."
        databricks database update-database-instance ${LAKEBASE_INSTANCE} \
            --json '{"stopped": false}'
        
        echo "Waiting for instance to start..."
        sleep 30
    fi
    
    echo "  State: ${STATE}"
fi

# Get connection endpoint
ENDPOINT=$(databricks database get-database-instance ${LAKEBASE_INSTANCE} --output json | jq -r '.read_write_dns')
echo "✓ Lakebase endpoint: ${ENDPOINT}"

# ============================================================================
# CREATE DATABASE SCHEMA
# ============================================================================

echo ""
echo "======================================"
echo "Creating database schema..."
echo "======================================"

# Create schema using Python script
python3 << 'PYTHON_SCRIPT'
import os
import sys
import asyncio
import asyncpg
from databricks.sdk import WorkspaceClient

async def create_schema():
    """Create database schema in Lakebase"""
    
    # Get Databricks connection
    w = WorkspaceClient()
    instance_name = "data-lineage-metadata"
    
    # Get instance details
    instance = w.database.get_database_instance(name=instance_name)
    
    # Get OAuth token
    token = w.config.token or os.environ.get("DATABRICKS_TOKEN")
    
    # Connect to PostgreSQL
    print(f"Connecting to Lakebase: {instance.read_write_dns}")
    conn = await asyncpg.connect(
        host=instance.read_write_dns,
        port=5432,
        database=instance_name,
        user="token",
        password=token,
        timeout=60
    )
    
    print("✓ Connected to Lakebase")
    
    # Schema SQL
    schema_sql = """
    -- Drop existing tables if they exist (for redeployment)
    DROP TABLE IF EXISTS cross_source_mappings CASCADE;
    DROP TABLE IF EXISTS extractions CASCADE;
    DROP TABLE IF EXISTS folders CASCADE;
    DROP TABLE IF EXISTS project_members CASCADE;
    DROP TABLE IF EXISTS projects CASCADE;
    DROP TABLE IF EXISTS workspaces CASCADE;
    
    -- Workspaces (multi-tenancy)
    CREATE TABLE workspaces (
        workspace_id VARCHAR(50) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        owner_email VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        settings JSONB
    );
    
    -- Projects
    CREATE TABLE projects (
        project_id VARCHAR(50) PRIMARY KEY,
        workspace_id VARCHAR(50) REFERENCES workspaces(workspace_id) ON DELETE CASCADE,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        status VARCHAR(20) DEFAULT 'active',
        tags TEXT[],
        business_context JSONB,
        settings JSONB,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        created_by VARCHAR(255),
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    
    CREATE INDEX idx_projects_workspace ON projects(workspace_id);
    CREATE INDEX idx_projects_status ON projects(status);
    CREATE INDEX idx_projects_updated ON projects(updated_at DESC);
    CREATE INDEX idx_projects_search ON projects USING gin(to_tsvector('english', name || ' ' || COALESCE(description, '')));
    
    -- Folders
    CREATE TABLE folders (
        folder_id VARCHAR(50) PRIMARY KEY,
        project_id VARCHAR(50) REFERENCES projects(project_id) ON DELETE CASCADE,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        folder_type VARCHAR(50),
        icon VARCHAR(50),
        color VARCHAR(20),
        business_context JSONB,
        unified_graph_path VARCHAR(500),
        unified_graph_updated_at TIMESTAMP,
        display_order INT DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    
    CREATE INDEX idx_folders_project ON folders(project_id);
    CREATE INDEX idx_folders_search ON folders USING gin(to_tsvector('english', name || ' ' || COALESCE(description, '')));
    
    -- Extractions (metadata only, full data in volumes)
    CREATE TABLE extractions (
        extraction_id VARCHAR(50) PRIMARY KEY,
        folder_id VARCHAR(50) REFERENCES folders(folder_id) ON DELETE CASCADE,
        project_id VARCHAR(50) REFERENCES projects(project_id) ON DELETE CASCADE,
        workspace_id VARCHAR(50) REFERENCES workspaces(workspace_id) ON DELETE CASCADE,
        
        name VARCHAR(255) NOT NULL,
        description TEXT,
        source_type VARCHAR(20),
        source_product VARCHAR(50),
        model_used VARCHAR(100),
        extracted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        tags TEXT[],
        
        input_path VARCHAR(500),
        extract_path VARCHAR(500),
        
        total_nodes INT,
        total_edges INT,
        confidence FLOAT,
        
        connection_info JSONB,
        business_context JSONB,
        migration_context JSONB
    );
    
    CREATE INDEX idx_extractions_folder ON extractions(folder_id);
    CREATE INDEX idx_extractions_project ON extractions(project_id);
    CREATE INDEX idx_extractions_type ON extractions(source_type);
    CREATE INDEX idx_extractions_date ON extractions(extracted_at DESC);
    CREATE INDEX idx_extractions_search ON extractions USING gin(to_tsvector('english', name || ' ' || COALESCE(description, '')));
    
    -- Cross-source mappings
    CREATE TABLE cross_source_mappings (
        mapping_id VARCHAR(50) PRIMARY KEY,
        folder_id VARCHAR(50) REFERENCES folders(folder_id) ON DELETE CASCADE,
        mapping_type VARCHAR(50),
        source_extraction_id VARCHAR(50) REFERENCES extractions(extraction_id),
        target_extraction_id VARCHAR(50) REFERENCES extractions(extraction_id),
        mapping_path VARCHAR(500),
        validation_path VARCHAR(500),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        created_by VARCHAR(255),
        confidence FLOAT
    );
    
    -- Project members (access control)
    CREATE TABLE project_members (
        project_id VARCHAR(50) REFERENCES projects(project_id) ON DELETE CASCADE,
        user_email VARCHAR(255),
        role VARCHAR(20),
        added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        added_by VARCHAR(255),
        PRIMARY KEY (project_id, user_email)
    );
    
    -- Insert default workspace
    INSERT INTO workspaces (workspace_id, name, owner_email)
    VALUES ('ws_default', 'Default Workspace', 'admin@databricks.com')
    ON CONFLICT (workspace_id) DO NOTHING;
    """
    
    # Execute schema
    print("Creating tables...")
    await conn.execute(schema_sql)
    
    print("✓ Database schema created successfully")
    
    # Verify tables
    tables = await conn.fetch("""
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_schema = 'public'
        ORDER BY table_name
    """)
    
    print(f"✓ Created {len(tables)} tables:")
    for table in tables:
        print(f"  - {table['table_name']}")
    
    await conn.close()

# Run schema creation
try:
    asyncio.run(create_schema())
    print("✓ Schema setup complete")
    sys.exit(0)
except Exception as e:
    print(f"✗ Schema setup failed: {e}")
    import traceback
    traceback.print_exc()
    sys.exit(1)

PYTHON_SCRIPT

if [ $? -eq 0 ]; then
    echo "✓ Database schema created successfully"
else
    echo "✗ Failed to create database schema"
    exit 1
fi

# ... continue with rest of deployment (volumes, app deployment, etc.) ...
```

---

## Application Code (Simplified)

### api/database.py

Application just connects to existing instance:

```python
# api/database.py

from databricks.sdk import WorkspaceClient
import asyncpg
import os
from typing import Optional
from contextlib import asynccontextmanager

class LakebaseConnection:
    """Connection to Lakebase instance (already created by deploy.sh)"""
    
    def __init__(self):
        self.instance_name = os.environ.get("LAKEBASE_INSTANCE_NAME", "data-lineage-metadata")
        self.w = WorkspaceClient()
        self.pool: Optional[asyncpg.Pool] = None
    
    async def connect(self):
        """Connect to existing Lakebase instance"""
        try:
            # Get instance details from Databricks
            instance = self.w.database.get_database_instance(name=self.instance_name)
            
            # Get OAuth token
            token = self.w.config.token or os.environ.get("DATABRICKS_TOKEN")
            
            # Create connection pool
            self.pool = await asyncpg.create_pool(
                host=instance.read_write_dns,
                port=5432,
                database=self.instance_name,
                user="token",
                password=token,
                min_size=5,
                max_size=20,
                command_timeout=60
            )
            
            print(f"✓ Connected to Lakebase: {self.instance_name}")
            
        except Exception as e:
            print(f"✗ Failed to connect to Lakebase: {e}")
            raise
    
    async def disconnect(self):
        """Close connection pool"""
        if self.pool:
            await self.pool.close()
            print("✓ Disconnected from Lakebase")
    
    @asynccontextmanager
    async def transaction(self):
        """Transaction context manager"""
        async with self.pool.acquire() as conn:
            async with conn.transaction():
                yield conn
    
    async def fetch(self, query: str, *args):
        """Convenience method for SELECT queries"""
        async with self.pool.acquire() as conn:
            return await conn.fetch(query, *args)
    
    async def fetchrow(self, query: str, *args):
        """Convenience method for single row SELECT"""
        async with self.pool.acquire() as conn:
            return await conn.fetchrow(query, *args)
    
    async def execute(self, query: str, *args):
        """Convenience method for INSERT/UPDATE/DELETE"""
        async with self.pool.acquire() as conn:
            return await conn.execute(query, *args)

# Global instance
db = LakebaseConnection()
```

### api/main.py (FastAPI startup)

```python
# api/main.py

from fastapi import FastAPI
from api.database import db

app = FastAPI()

@app.on_event("startup")
async def startup():
    """Connect to Lakebase on application startup"""
    print("Starting application...")
    
    # Connect to Lakebase (already created by deploy.sh)
    await db.connect()
    
    print("✓ Application ready")

@app.on_event("shutdown")
async def shutdown():
    """Disconnect from Lakebase on shutdown"""
    print("Shutting down application...")
    await db.disconnect()
    print("✓ Application stopped")

# Health check
@app.get("/api/health")
async def health_check():
    """Health check endpoint"""
    try:
        # Check Lakebase connection
        result = await db.fetchrow("SELECT 1 as healthy")
        lakebase_status = "connected" if result else "error"
    except Exception as e:
        lakebase_status = f"error: {str(e)}"
    
    return {
        "status": "healthy",
        "lakebase": lakebase_status,
        "instance": db.instance_name
    }

# Example API endpoint using Lakebase
@app.get("/api/projects")
async def list_projects():
    """List all projects from Lakebase"""
    projects = await db.fetch("""
        SELECT 
            p.project_id,
            p.name,
            p.description,
            p.status,
            p.created_at,
            COUNT(DISTINCT f.folder_id) as total_folders,
            COUNT(DISTINCT e.extraction_id) as total_extractions
        FROM projects p
        LEFT JOIN folders f ON p.project_id = f.project_id
        LEFT JOIN extractions e ON p.project_id = e.project_id
        WHERE p.status = 'active'
        GROUP BY p.project_id
        ORDER BY p.updated_at DESC
    """)
    
    return [dict(project) for project in projects]
```

### app.yaml (Updated)

```yaml
# app.yaml

command: ["uvicorn", "api.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "4", "--timeout-keep-alive", "1800"]

env:
  # ... existing environment variables ...
  
  # ============================================================================
  # Lakebase Configuration (Instance created by deploy.sh)
  # ============================================================================
  - name: LAKEBASE_INSTANCE_NAME
    value: "data-lineage-metadata"
```

---

## Deployment Workflow

### 1. Initial Deployment

```bash
# Run deploy.sh
./deploy.sh

# It will:
# 1. Create Lakebase instance if not exists
# 2. Wait for instance to be AVAILABLE
# 3. Create database schema (tables, indexes)
# 4. Create Unity Catalog volumes
# 5. Deploy application
# 6. Application connects to Lakebase on startup
```

### 2. Redeployment (Schema Changes)

If you update the schema (add tables, indexes, etc.):

```bash
# deploy.sh will:
# 1. Check if Lakebase instance exists (skip creation)
# 2. Run schema SQL (with DROP IF EXISTS for safety)
# 3. Redeploy application
```

### 3. Schema Migration Strategy

For production deployments with existing data:

```python
# In deploy.sh, replace schema creation with migrations

# Instead of DROP IF EXISTS (which loses data):
python3 << 'PYTHON_SCRIPT'
# Run migrations incrementally
# migrations/001_create_projects.sql
# migrations/002_add_folders.sql
# migrations/003_add_indexes.sql
PYTHON_SCRIPT
```

---

## Requirements

### Python Dependencies (add to api/requirements.txt)

```txt
# Existing dependencies...

# Lakebase / PostgreSQL
asyncpg==0.29.0          # Async PostgreSQL driver
databricks-sdk>=0.17.0   # Databricks SDK (for Lakebase API)
```

### System Dependencies

```bash
# Already installed in Databricks Apps environment:
# - Python 3.9+
# - databricks-cli
# - jq (for JSON parsing in deploy.sh)
```

---

## Testing Locally

### 1. Create Lakebase Instance

```bash
# From your local machine with Databricks CLI configured
databricks database create-database-instance data-lineage-metadata \
    --json '{"name": "data-lineage-metadata", "capacity": "CU_1"}'
```

### 2. Update .env for Local Development

```bash
# api/.env

LAKEBASE_INSTANCE_NAME=data-lineage-metadata
DATABRICKS_HOST=https://your-workspace.cloud.databricks.com
DATABRICKS_TOKEN=your_pat_token
```

### 3. Run Locally

```bash
cd api
source venv/bin/activate
uvicorn main:app --reload
```

---

## Monitoring & Management

### Check Instance Status

```bash
# Via CLI
databricks database get-database-instance data-lineage-metadata

# Via API endpoint
curl http://localhost:8000/api/health
```

### Stop Instance (Save Costs)

```bash
# Stop when not in use
databricks database update-database-instance data-lineage-metadata \
    --json '{"stopped": true}'

# Start when needed
databricks database update-database-instance data-lineage-metadata \
    --json '{"stopped": false}'
```

### Query Database Directly

```bash
# Using psql (get credentials from Databricks UI)
psql -h <endpoint> -p 5432 -U token -d data-lineage-metadata

# Password: Your Databricks PAT token
```

---

## Error Handling

### If Instance Creation Fails in deploy.sh

```bash
# deploy.sh checks for errors and exits
if [ $? -ne 0 ]; then
    echo "✗ Failed to create Lakebase instance"
    # Logs are in deploy.log
    exit 1
fi
```

### If Schema Creation Fails

```bash
# Python script exits with error code
# deploy.sh will catch and stop deployment
echo "✗ Failed to create database schema"
exit 1
```

### If Application Can't Connect

```python
# Application startup fails, logs show:
# "✗ Failed to connect to Lakebase: <error>"

# Check:
# 1. Is instance AVAILABLE? (not STARTING or STOPPED)
# 2. Is DATABRICKS_TOKEN set correctly?
# 3. Are there network issues?
```

---

## Best Practices

### 1. Instance Naming
- Use descriptive names: `data-lineage-metadata`, not `db1`
- Include environment if needed: `data-lineage-prod`, `data-lineage-dev`

### 2. Capacity Sizing
- Start with `CU_1` for development/testing
- Monitor query performance and scale up if needed
- Lakebase auto-scales within CU tier

### 3. Schema Migrations
- Use version-controlled SQL migration files
- Never DROP tables in production (use ALTER)
- Test migrations on dev instance first

### 4. Connection Pooling
- Min size: 5 (for low load)
- Max size: 20 (adjust based on workload)
- Command timeout: 60s (for long queries)

### 5. Cost Optimization
- Stop instance when not in use (dev/test)
- Use smaller CU tier for non-prod environments
- Monitor query performance and optimize

---

## Summary

| Component | Responsibility |
|-----------|----------------|
| **deploy.sh** | Creates Lakebase instance, creates schema, deploys app |
| **Application** | Connects to existing instance, runs queries |
| **app.yaml** | Stores instance name only |
| **Databricks SDK** | Handles authentication, gets connection endpoint |

**Key Principles:**
- ✅ Infrastructure setup in deployment script
- ✅ Application code simple and stateless
- ✅ No hardcoded credentials or endpoints
- ✅ Idempotent deployments (rerunnable)
- ✅ Automatic error handling and validation

This approach ensures clean separation between infrastructure provisioning and application logic!

