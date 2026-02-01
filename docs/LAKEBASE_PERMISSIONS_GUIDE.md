# Lakebase Permissions Guide

**Question:** What guarantees that `suneel.sunkara@databricks.com` has permission to run schema DDL in Lakebase?

---

## 🔍 **Answer: There Are Two Scenarios**

### **Scenario 1: Fresh Lakebase Instance (First-Time Setup)**

**❌ NO AUTOMATIC GUARANTEE**

When you create a new Lakebase instance, your Databricks user (`suneel.sunkara@databricks.com`) does **NOT** automatically have PostgreSQL role or permissions.

#### **What Happens:**

1. You run `deploy_new.sh`
2. Script tries to connect with `user=suneel.sunkara@databricks.com`
3. **Connection fails:** `FATAL: role "suneel.sunkara@databricks.com" does not exist`
4. Script tells you to run manual setup

#### **Manual Setup Required:**

Run this first-time setup script:

```bash
cd api
source venv/bin/activate
python scripts/setup_lakebase_role.py
```

If the role doesn't exist, it will print SQL commands to run in **Databricks SQL Editor**:

```sql
-- Connect to Lakebase instance in SQL Editor
-- Run these commands:

-- 1) Install the Databricks auth extension
CREATE EXTENSION IF NOT EXISTS databricks_auth;

-- 2) Create a Postgres role for your Databricks identity
SELECT databricks_create_role('suneel.sunkara@databricks.com', 'USER');

-- 3) Grant database permissions
GRANT CONNECT ON DATABASE "databricks_postgres" TO "suneel.sunkara@databricks.com";

-- 4) Create and grant schema permissions
CREATE SCHEMA IF NOT EXISTS "datagraph_metadata";
GRANT USAGE, CREATE ON SCHEMA "datagraph_metadata" TO "suneel.sunkara@databricks.com";

-- 5) Grant default privileges for future tables
ALTER DEFAULT PRIVILEGES IN SCHEMA "datagraph_metadata" 
GRANT ALL ON TABLES TO "suneel.sunkara@databricks.com";
```

---

### **Scenario 2: Existing Setup (Your Current State)**

**✅ PERMISSIONS ALREADY EXIST**

In your case, permissions were already set up (either manually or you ran the setup before).

#### **Current Permissions Verified:**

```
Schema Permissions (datagraph_metadata):
  ✅ USAGE  - Can access the schema
  ✅ CREATE - Can create tables/views/functions

Table Permissions (all tables):
  ✅ SELECT - Can read data
  ✅ INSERT - Can add data
  ✅ UPDATE - Can modify data
  ✅ DELETE - Can remove data

Database Permissions:
  ✅ CONNECT - Can connect to database
  ✅ CREATE  - Can create schemas
```

#### **How They Got There:**

One of these happened:
1. ✅ You ran `python scripts/setup_lakebase_role.py` manually
2. ✅ Someone ran the SQL commands in SQL Editor
3. ✅ Databricks Lakebase may grant default permissions to workspace users (depending on instance config)

---

## 🛡️ **NEW: Automatic Permission Check in deploy_new.sh**

**Added:** Step [1.5/4] - Verifying database permissions

The deploy script now **checks permissions before attempting schema creation**:

```bash
[1/4] Testing database connection...
  ✓ Connection successful!

[1.5/4] Verifying database permissions...
  ✓ User 'suneel.sunkara@databricks.com' has USAGE and CREATE permissions

[2/4] Creating/updating database schema...
  # Proceeds only if permissions verified
```

**If permissions are missing:**
```bash
[1.5/4] Verifying database permissions...
  ❌ Missing schema permissions:
     USAGE: ✗
     CREATE: ✗

  Run this in Databricks SQL Editor connected to 'datagraph-metadata-db':
  GRANT USAGE, CREATE ON SCHEMA "datagraph_metadata" TO "suneel.sunkara@databricks.com";

  ⚠️  Permission check failed. You may need to grant permissions manually.
  See: python api/scripts/setup_lakebase_role.py for instructions
```

---

## 📊 **Permission Verification Command**

**Check your current permissions at any time:**

```bash
cd api
python3 << 'PYEOF'
import sys
sys.path.insert(0, '.')
from scripts.lakebase import get_db_connection

with get_db_connection() as conn:
    with conn.cursor() as cursor:
        cursor.execute("SELECT current_user")
        print(f"Connected as: {cursor.fetchone()[0]}")
        
        cursor.execute("""
            SELECT 
                has_schema_privilege(current_user, 'datagraph_metadata', 'USAGE') as usage,
                has_schema_privilege(current_user, 'datagraph_metadata', 'CREATE') as create
        """)
        usage, create = cursor.fetchone()
        print(f"USAGE:  {'✅' if usage else '❌'}")
        print(f"CREATE: {'✅' if create else '❌'}")
PYEOF
```

---

## 🔑 **Key Takeaways**

1. **Fresh Instance:**
   - ❌ No automatic permissions
   - ⚠️ Must run manual setup first
   - 📝 Deploy script will detect and tell you

2. **Existing Instance (Your Case):**
   - ✅ Permissions already configured
   - ✅ Deploy script verifies them automatically
   - ✅ Schema operations will succeed

3. **New Feature:**
   - ✅ `deploy_new.sh` now checks permissions before proceeding
   - ✅ Fails early with helpful error message if permissions missing
   - ✅ Prevents cryptic schema creation errors

---

## 🏗️ **How Lakebase Authentication Works**

### **Databricks Auth Extension:**

Lakebase uses PostgreSQL's `databricks_auth` extension which:

1. Maps Databricks identities to PostgreSQL roles
2. Validates OAuth tokens issued by Databricks
3. Enforces Unity Catalog permissions at the database level

### **Connection Flow:**

```
1. App generates OAuth token via Databricks SDK
   ↓
2. Connects to Lakebase with:
   - user: suneel.sunkara@databricks.com (Databricks identity)
   - password: <OAuth token> (short-lived, 1 hour)
   ↓
3. databricks_auth extension validates:
   - Token is valid and not expired
   - User identity matches token
   - User has corresponding PostgreSQL role
   ↓
4. PostgreSQL grants access based on role permissions
```

---

## 🚨 **Common Issues & Solutions**

### **Issue 1: "role does not exist"**

**Error:**
```
FATAL: role "suneel.sunkara@databricks.com" does not exist
```

**Solution:**
```bash
python api/scripts/setup_lakebase_role.py
# Follow instructions to create role in SQL Editor
```

---

### **Issue 2: "permission denied for schema"**

**Error:**
```
ERROR: permission denied for schema datagraph_metadata
```

**Solution:**
```sql
-- In Databricks SQL Editor connected to Lakebase:
GRANT USAGE, CREATE ON SCHEMA "datagraph_metadata" TO "suneel.sunkara@databricks.com";
```

---

### **Issue 3: "permission denied for table"**

**Error:**
```
ERROR: permission denied for table customers
```

**Solution:**
```sql
-- In Databricks SQL Editor:
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA "datagraph_metadata" 
TO "suneel.sunkara@databricks.com";

-- For future tables:
ALTER DEFAULT PRIVILEGES IN SCHEMA "datagraph_metadata" 
GRANT ALL ON TABLES TO "suneel.sunkara@databricks.com";
```

---

## ✅ **Summary**

**Your Current Status:**
- ✅ Permissions are correctly configured
- ✅ Role exists and has all required privileges
- ✅ Deploy script now verifies permissions automatically
- ✅ No action needed

**For New Deployments:**
- ⚠️ First-time setup requires manual role creation
- ✅ Deploy script will detect missing permissions and provide instructions
- ✅ After initial setup, deployments are fully automated

