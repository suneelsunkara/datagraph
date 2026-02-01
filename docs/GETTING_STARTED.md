# Getting Started: Hierarchical Multi-Tenant Implementation

**Your First Week Action Items**

---

## 🎯 Goal for Week 1

Set up Lakebase (PostgreSQL) and create the hierarchical database schema.

**By end of week, you should have:**
- ✅ Lakebase instance running
- ✅ Database schema created
- ✅ CRUD functions working
- ✅ Test data inserted

---

## 📋 Prerequisites

### Required Access
- [ ] Databricks workspace admin access
- [ ] Ability to provision Lakebase (Databricks SQL Serverless with Unity Catalog)
- [ ] Access to Unity Catalog (catalog, schema, volume)
- [ ] Git repository access

### Required Tools
```bash
# Python 3.10+
python --version

# pip packages
pip install psycopg[binary] psycopg-pool python-dotenv

# Optional: Database client (DBeaver, pgAdmin, or psql)
```

---

## 🚀 Step-by-Step Setup

### Day 1: Provision Lakebase

**Option 1: Using Databricks UI**

1. **Go to SQL in Databricks workspace**
   ```
   Workspace → SQL → Create → SQL Warehouse
   ```

2. **Configure SQL Warehouse:**
   ```yaml
   Name: data-model-extraction-db
   Cluster Size: Small (for now)
   Auto Stop: After 10 minutes
   Type: Serverless (recommended)
   ```

3. **Note connection details:**
   ```
   Server Hostname: [your-workspace].cloud.databricks.com
   HTTP Path: /sql/1.0/warehouses/[warehouse-id]
   ```

**Option 2: Using Databricks CLI**

```bash
# Install Databricks CLI
pip install databricks-cli

# Configure authentication
databricks configure --token

# Create SQL warehouse (Lakebase)
databricks sql-warehouses create \
  --name "data-model-extraction-db" \
  --cluster-size "Small" \
  --enable-serverless-compute
```

---

### Day 1 (continued): Set Up Database Connection

**1. Create `.env` file in `api/` folder:**

```bash
cd api
cp env.template .env
```

**2. Update `.env` with your credentials:**

```bash
# Lakebase (Databricks SQL) Connection
LAKEBASE_HOST=your-workspace.cloud.databricks.com
LAKEBASE_PORT=443
LAKEBASE_HTTP_PATH=/sql/1.0/warehouses/abc123xyz
LAKEBASE_ACCESS_TOKEN=dapi1234567890abcdef...

# OR if using username/password:
LAKEBASE_DATABASE=default
LAKEBASE_USER=your-email@company.com
LAKEBASE_PASSWORD=your-password

# Unity Catalog (existing - don't change)
UC_CATALOG=partner_demo_catalog
UC_SCHEMA=ai_extraction_demo
UC_VOLUME=data
```

**3. Test connection:**

```python
# api/test_connection.py
import os
from dotenv import load_dotenv
from databricks import sql

load_dotenv()

connection = sql.connect(
    server_hostname=os.getenv("LAKEBASE_HOST"),
    http_path=os.getenv("LAKEBASE_HTTP_PATH"),
    access_token=os.getenv("LAKEBASE_ACCESS_TOKEN")
)

cursor = connection.cursor()
cursor.execute("SELECT 'Hello from Lakebase!' AS message")
result = cursor.fetchone()
print(result)

cursor.close()
connection.close()
```

Run it:
```bash
cd api
python test_connection.py
```

Expected output:
```
('Hello from Lakebase!',)
```

✅ If you see this, connection works!

---

### Day 2: Create Database Schema

**1. Create `api/database.py`:**

```python
import os
from dotenv import load_dotenv
from databricks import sql
from typing import Dict, Any

load_dotenv()

# Connection parameters
LAKEBASE_HOST = os.getenv("LAKEBASE_HOST")
LAKEBASE_HTTP_PATH = os.getenv("LAKEBASE_HTTP_PATH")
LAKEBASE_ACCESS_TOKEN = os.getenv("LAKEBASE_ACCESS_TOKEN")

def get_db_connection():
    """Get a connection to Lakebase"""
    return sql.connect(
        server_hostname=LAKEBASE_HOST,
        http_path=LAKEBASE_HTTP_PATH,
        access_token=LAKEBASE_ACCESS_TOKEN
    )

def execute_query(query: str, params: tuple = None) -> Any:
    """Execute a query and return results"""
    with get_db_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute(query, params or ())
            try:
                return cursor.fetchall()
            except:
                return None

def execute_update(query: str, params: tuple = None) -> None:
    """Execute an INSERT/UPDATE/DELETE query"""
    with get_db_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute(query, params or ())
        conn.commit()
```

**2. Create `api/schema.sql`:**

Copy the schema from `IMPLEMENTATION_PLAN.md` Phase 1.2, or use this abbreviated version:

```sql
-- Customers table
CREATE TABLE IF NOT EXISTS customers (
    customer_id VARCHAR(255) PRIMARY KEY,
    customer_name VARCHAR(255) NOT NULL UNIQUE,
    industry VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_by VARCHAR(255) NOT NULL,
    active BOOLEAN DEFAULT TRUE
);

-- Business Units table
CREATE TABLE IF NOT EXISTS business_units (
    bu_id VARCHAR(255) PRIMARY KEY,
    bu_name VARCHAR(255) NOT NULL,
    customer_id VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_by VARCHAR(255) NOT NULL,
    active BOOLEAN DEFAULT TRUE,
    CONSTRAINT fk_customer FOREIGN KEY (customer_id) REFERENCES customers(customer_id),
    CONSTRAINT unique_bu_per_customer UNIQUE (customer_id, bu_name)
);

-- Usecases table
CREATE TABLE IF NOT EXISTS usecases (
    usecase_id VARCHAR(255) PRIMARY KEY,
    usecase_name VARCHAR(255) NOT NULL,
    usecase_description TEXT,
    bu_id VARCHAR(255) NOT NULL,
    customer_id VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_by VARCHAR(255) NOT NULL,
    active BOOLEAN DEFAULT TRUE,
    CONSTRAINT fk_bu FOREIGN KEY (bu_id) REFERENCES business_units(bu_id),
    CONSTRAINT fk_usecase_customer FOREIGN KEY (customer_id) REFERENCES customers(customer_id),
    CONSTRAINT unique_usecase_per_bu UNIQUE (bu_id, usecase_name)
);

-- Extractions metadata table
CREATE TABLE IF NOT EXISTS extractions (
    session_id VARCHAR(255) PRIMARY KEY,
    usecase_id VARCHAR(255) NOT NULL,
    bu_id VARCHAR(255) NOT NULL,
    customer_id VARCHAR(255) NOT NULL,
    source_type VARCHAR(50) NOT NULL,
    status VARCHAR(50) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_by VARCHAR(255) NOT NULL,
    file_count INT DEFAULT 0,
    node_count INT,
    edge_count INT,
    input_path VARCHAR(500),
    result_file_path VARCHAR(500),
    CONSTRAINT fk_extraction_usecase FOREIGN KEY (usecase_id) REFERENCES usecases(usecase_id)
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_bu_customer ON business_units(customer_id);
CREATE INDEX IF NOT EXISTS idx_usecase_bu ON usecases(bu_id);
CREATE INDEX IF NOT EXISTS idx_extraction_usecase ON extractions(usecase_id);
CREATE INDEX IF NOT EXISTS idx_extraction_created_at ON extractions(created_at DESC);
```

**3. Create `api/scripts/init_lakebase_metadata.py`:**

```python
#!/usr/bin/env python3
"""Initialize Lakebase metadata database schema"""

import sys
from pathlib import Path

# Import from same directory
from lakebase import get_db_connection

def init_database():
    """Create tables and indexes"""
    print("=" * 60)
    print("Initializing Database Schema")
    print("=" * 60)
    
    # Read schema file
    schema_path = Path(__file__).parent.parent / "schema.sql"
    with open(schema_path) as f:
        schema_sql = f.read()
    
    # Split into individual statements
    statements = [s.strip() for s in schema_sql.split(';') if s.strip()]
    
    # Execute each statement
    with get_db_connection() as conn:
        with conn.cursor() as cursor:
            for i, statement in enumerate(statements, 1):
                print(f"[{i}/{len(statements)}] Executing: {statement[:50]}...")
                try:
                    cursor.execute(statement)
                    print(f"    ✅ Success")
                except Exception as e:
                    print(f"    ❌ Error: {e}")
        conn.commit()
    
    print("\n" + "=" * 60)
    print("✅ Database schema initialized!")
    print("=" * 60)
    
    # Verify tables created
    verify_tables()

def verify_tables():
    """Verify tables were created"""
    print("\nVerifying tables...")
    
    with get_db_connection() as conn:
        with conn.cursor() as cursor:
            # Note: Syntax varies by database
            # For Databricks SQL/Unity Catalog:
            cursor.execute("SHOW TABLES")
            tables = cursor.fetchall()
            
            print(f"Found {len(tables)} tables:")
            for table in tables:
                print(f"  - {table}")

if __name__ == "__main__":
    init_database()
```

**4. Run the script:**

```bash
cd api
python scripts/init_lakebase_metadata.py
```

Expected output:
```
============================================================
Initializing Database Schema
============================================================
[1/20] Executing: CREATE TABLE IF NOT EXISTS customers...
    ✅ Success
[2/20] Executing: CREATE TABLE IF NOT EXISTS business_units...
    ✅ Success
...
============================================================
✅ Database schema initialized!
============================================================

Verifying tables...
Found 4 tables:
  - customers
  - business_units
  - usecases
  - extractions
```

✅ If you see this, schema is created!

---

### Day 3: Create CRUD Functions

**1. Create `api/db_operations.py`:**

Start with customer operations:

```python
"""Database CRUD operations"""

import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))

from database import get_db_connection
from typing import List, Dict, Optional
import uuid

# ============================================================================
# CUSTOMERS
# ============================================================================

def create_customer(customer_name: str, created_by: str, 
                   industry: str = None) -> Dict:
    """Create a new customer"""
    # Generate ID from name
    customer_id = customer_name.lower().replace(" ", "_")
    
    query = """
        INSERT INTO customers (customer_id, customer_name, industry, created_by)
        VALUES (?, ?, ?, ?)
    """
    
    with get_db_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute(query, (customer_id, customer_name, industry, created_by))
        conn.commit()
    
    return get_customer(customer_id)

def get_customer(customer_id: str) -> Optional[Dict]:
    """Get customer by ID"""
    query = "SELECT * FROM customers WHERE customer_id = ?"
    
    with get_db_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute(query, (customer_id,))
            row = cursor.fetchone()
            
            if not row:
                return None
            
            # Convert to dict (column names from cursor.description)
            columns = [desc[0] for desc in cursor.description]
            return dict(zip(columns, row))

def list_customers(active_only: bool = True) -> List[Dict]:
    """List all customers"""
    query = "SELECT * FROM customers"
    if active_only:
        query += " WHERE active = TRUE"
    query += " ORDER BY customer_name"
    
    with get_db_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute(query)
            rows = cursor.fetchall()
            
            # Convert to list of dicts
            columns = [desc[0] for desc in cursor.description]
            return [dict(zip(columns, row)) for row in rows]

# ============================================================================
# BUSINESS UNITS
# ============================================================================

def create_business_unit(bu_name: str, customer_id: str, 
                        created_by: str, description: str = None) -> Dict:
    """Create a new business unit"""
    bu_id = bu_name.lower().replace(" ", "_")
    
    query = """
        INSERT INTO business_units (bu_id, bu_name, customer_id, created_by)
        VALUES (?, ?, ?, ?)
    """
    
    with get_db_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute(query, (bu_id, bu_name, customer_id, created_by))
        conn.commit()
    
    return get_business_unit(bu_id)

def get_business_unit(bu_id: str) -> Optional[Dict]:
    """Get business unit by ID"""
    query = "SELECT * FROM business_units WHERE bu_id = ?"
    
    with get_db_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute(query, (bu_id,))
            row = cursor.fetchone()
            
            if not row:
                return None
            
            columns = [desc[0] for desc in cursor.description]
            return dict(zip(columns, row))

def list_business_units(customer_id: str) -> List[Dict]:
    """List business units for a customer"""
    query = """
        SELECT * FROM business_units 
        WHERE customer_id = ? AND active = TRUE 
        ORDER BY bu_name
    """
    
    with get_db_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute(query, (customer_id,))
            rows = cursor.fetchall()
            
            columns = [desc[0] for desc in cursor.description]
            return [dict(zip(columns, row)) for row in rows]

# Add more functions for usecases, extractions...
```

**2. Test CRUD functions:**

```python
# api/test_crud.py
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))

from db_operations import (
    create_customer, get_customer, list_customers,
    create_business_unit, list_business_units
)

def test_crud():
    print("\n=== Testing Customer CRUD ===")
    
    # Create customer
    print("\n1. Creating customer...")
    customer = create_customer(
        customer_name="Acme Corporation",
        industry="Technology",
        created_by="admin@test.com"
    )
    print(f"✅ Created: {customer}")
    
    # Get customer
    print("\n2. Getting customer...")
    customer = get_customer("acme_corporation")
    print(f"✅ Retrieved: {customer}")
    
    # List customers
    print("\n3. Listing customers...")
    customers = list_customers()
    print(f"✅ Found {len(customers)} customers")
    for c in customers:
        print(f"   - {c['customer_name']}")
    
    print("\n=== Testing Business Unit CRUD ===")
    
    # Create BU
    print("\n4. Creating business unit...")
    bu = create_business_unit(
        bu_name="Engineering",
        customer_id="acme_corporation",
        created_by="admin@test.com"
    )
    print(f"✅ Created: {bu}")
    
    # List BUs
    print("\n5. Listing business units...")
    bus = list_business_units("acme_corporation")
    print(f"✅ Found {len(bus)} business units")
    for b in bus:
        print(f"   - {b['bu_name']}")
    
    print("\n" + "=" * 60)
    print("✅ ALL CRUD TESTS PASSED!")
    print("=" * 60)

if __name__ == "__main__":
    test_crud()
```

Run it:
```bash
cd api
python test_crud.py
```

Expected output:
```
=== Testing Customer CRUD ===

1. Creating customer...
✅ Created: {'customer_id': 'acme_corporation', 'customer_name': 'Acme Corporation', ...}

2. Getting customer...
✅ Retrieved: {'customer_id': 'acme_corporation', ...}

3. Listing customers...
✅ Found 1 customers
   - Acme Corporation

=== Testing Business Unit CRUD ===

4. Creating business unit...
✅ Created: {'bu_id': 'engineering', 'bu_name': 'Engineering', ...}

5. Listing business units...
✅ Found 1 business units
   - Engineering

============================================================
✅ ALL CRUD TESTS PASSED!
============================================================
```

✅ If you see this, CRUD functions work!

---

### Day 4-5: Complete All CRUD Functions

Add the remaining functions to `api/db_operations.py`:

**Usecases:**
- `create_usecase()`
- `get_usecase()`
- `list_usecases()`

**Extractions:**
- `create_extraction_metadata()`
- `update_extraction_status()`
- `get_extraction()`
- `list_extractions()`

**Hierarchy:**
- `get_full_hierarchy()` - Returns complete tree

(See `IMPLEMENTATION_PLAN.md` Phase 1.3 for full code)

**Test everything:**
```bash
python test_crud.py
```

---

## ✅ Week 1 Checklist

By end of week, you should have completed:

- [ ] Lakebase instance provisioned
- [ ] Connection tested (`test_connection.py` works)
- [ ] Schema created (`init_database.py` completed)
- [ ] Tables verified (4 tables exist)
- [ ] CRUD functions implemented (`db_operations.py` complete)
- [ ] CRUD tests passing (`test_crud.py` passes)
- [ ] Documentation updated (added connection details to README)

**If all checked, you're ready for Week 2! 🎉**

---

## 🆘 Troubleshooting

### Issue: Connection fails

**Symptoms:**
```
Error: Could not connect to Lakebase
```

**Solutions:**
1. Verify credentials in `.env`
2. Check SQL warehouse is running (not stopped)
3. Verify access token hasn't expired
4. Check network/firewall settings

### Issue: Schema creation fails

**Symptoms:**
```
Error: Syntax error near 'CREATE TABLE'
```

**Solutions:**
1. Verify SQL syntax for your database version
2. Check for missing semicolons
3. Run statements one at a time to find the issue
4. Check table names don't conflict with reserved words

### Issue: CRUD tests fail

**Symptoms:**
```
Error: Table 'customers' doesn't exist
```

**Solutions:**
1. Re-run `init_database.py`
2. Verify tables exist: `SHOW TABLES`
3. Check schema was actually committed
4. Check you're connecting to the right database

---

## 📚 Resources

### Documentation
- **Implementation Plan:** `IMPLEMENTATION_PLAN.md`
- **Roadmap:** `IMPLEMENTATION_ROADMAP.md`
- **Architecture:** `HIERARCHICAL_ARCHITECTURE_DIAGRAM.md` (if created earlier)

### API References
- Databricks SQL Python API: https://docs.databricks.com/sql/api/python.html
- psycopg3 docs: https://www.psycopg.org/psycopg3/docs/
- FastAPI docs: https://fastapi.tiangolo.com/

### Team Contacts
- Backend Lead: [Name]
- DevOps: [Name]
- Product Manager: [Name]

---

## 🎯 Next Steps (Week 2)

Once Week 1 is complete, start on Phase 2:

1. **Add FastAPI endpoints** to `api/main.py`:
   - `POST /api/customers`
   - `GET /api/customers`
   - `GET /api/customers/{id}`

2. **Test with Postman/curl:**
   ```bash
   curl -X POST http://localhost:8000/api/customers \
     -F "customer_name=Test Corp" \
     -F "industry=Tech" \
     -F "created_by=admin@test.com"
   ```

3. **Create Postman collection** for all APIs

4. **Deploy to dev environment**

See `IMPLEMENTATION_PLAN.md` Phase 2 for details.

---

**Good luck! 🚀**

If you have questions, ask in #dme-dev Slack channel.
