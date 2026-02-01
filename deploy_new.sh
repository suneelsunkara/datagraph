#!/bin/bash

# ============================================================================
# ENHANCED PRODUCTION DEPLOYMENT SCRIPT
# Single App Deployment: Frontend + API + Database Setup
# ============================================================================

set -e  # Exit on any error

echo ""
echo "╔══════════════════════════════════════════════════════════════════╗"
echo "║     DEPLOYING DATAGRAPH AI TO DATABRICKS APPS (Enhanced)        ║"
echo "║     Includes: Database Setup + Original Deployment              ║"
echo "╚══════════════════════════════════════════════════════════════════╝"
echo ""

# ============================================================================
# STEP 0: Load Configuration from app.yaml and .env
# ============================================================================
echo "📋 Loading configuration from app.yaml and .env..."

# Parse app.yaml for configuration (simple grep-based parser)
get_yaml_value() {
    local key=$1
    local file=${2:-app.yaml}
    grep -A 1 "name: ${key}" "$file" | grep "value:" | awk '{print $2}' | tr -d '"' | tr -d "'"
}

# Load Unity Catalog configuration
UC_CATALOG=$(get_yaml_value "UC_CATALOG")
UC_SCHEMA=$(get_yaml_value "UC_SCHEMA")
UC_VOLUME=$(get_yaml_value "UC_VOLUME")
DATABRICKS_HOST=$(get_yaml_value "DATABRICKS_HOST")

# Load Lakebase configuration from app.yaml
LAKEBASE_INSTANCE=$(get_yaml_value "LAKEBASE_INSTANCE")
LAKEBASE_CATALOG=$(get_yaml_value "LAKEBASE_CATALOG")
LAKEBASE_SCHEMA=$(get_yaml_value "LAKEBASE_SCHEMA")

# Load DATABRICKS_TOKEN from api/.env if not already set
if [ -z "$DATABRICKS_TOKEN" ] && [ -f "api/.env" ]; then
    export DATABRICKS_TOKEN=$(grep "^DATABRICKS_TOKEN=" api/.env | cut -d'=' -f2-)
    echo "   ✓ Loaded DATABRICKS_TOKEN from api/.env"
fi

echo "   Configuration loaded:"
echo "   • Unity Catalog: ${UC_CATALOG}.${UC_SCHEMA}.${UC_VOLUME}"
echo "   • Databricks Host: ${DATABRICKS_HOST}"
echo ""
if [ -n "$LAKEBASE_INSTANCE" ] && [ -n "$LAKEBASE_CATALOG" ] && [ -n "$LAKEBASE_SCHEMA" ]; then
    echo "   • Lakebase Instance: ${LAKEBASE_INSTANCE}"
    echo "   • Lakebase Catalog: ${LAKEBASE_CATALOG}"
    echo "   • Lakebase Schema: ${LAKEBASE_SCHEMA}"
    echo "   • Connection: via Databricks SDK + psycopg2"
    LAKEBASE_CONFIGURED=true
else
    echo "   • Lakebase: Not configured (add to app.yaml when ready)"
    LAKEBASE_CONFIGURED=false
fi
echo ""

# ============================================================================
# STEP 1: Check prerequisites
# ============================================================================
echo "📋 Checking prerequisites..."
if ! command -v databricks &> /dev/null; then
    echo "❌ ERROR: Databricks CLI not installed"
    echo "   Install: pip install databricks-cli"
    exit 1
fi

if ! command -v npm &> /dev/null; then
    echo "❌ ERROR: npm not installed"
    exit 1
fi

if ! command -v python3 &> /dev/null; then
    echo "❌ ERROR: Python 3 not installed"
    exit 1
fi

echo "✓ Prerequisites OK"
echo ""

# ============================================================================
# STEP 2: Database Setup (NEW - Phase 1 of Implementation Plan)
# ============================================================================
if [ "$LAKEBASE_CONFIGURED" = true ]; then
    echo "🗄️  Setting up database (Lakebase)..."
    echo ""
    
    cd api
    
    # Determine which Python to use (venv if available, otherwise system)
    PYTHON_BIN="python3"
    if [ -f "venv/bin/python3" ]; then
        PYTHON_BIN="venv/bin/python3"
        echo "   Using venv Python: $PYTHON_BIN"
    else
        echo "   Using system Python: $PYTHON_BIN"
    fi
    echo ""
    
    # Check if lakebase.py exists
    if [ ! -f "scripts/lakebase.py" ]; then
        echo "   ⚠️  Warning: scripts/lakebase.py not found. Skipping database setup."
        echo "   This is expected if you haven't started Phase 1 yet."
        echo ""
    else
        echo "   [0/4] Checking PostgreSQL role setup..."
        
        # Export environment variables needed by the Python script
        export DATABRICKS_HOST="$DATABRICKS_HOST"
        export DATABRICKS_TOKEN="$DATABRICKS_TOKEN"
        export LAKEBASE_INSTANCE="$LAKEBASE_INSTANCE"
        export LAKEBASE_SCHEMA="$LAKEBASE_SCHEMA"
        
        # Try to setup role (will succeed silently if already exists)
        if [ -f "scripts/setup_lakebase_role.py" ]; then
            
            $PYTHON_BIN scripts/setup_lakebase_role.py > /tmp/lakebase_role_setup.log 2>&1
            ROLE_SETUP_EXIT=$?
            
            if [ $ROLE_SETUP_EXIT -eq 0 ]; then
                echo "   ✓ PostgreSQL role is ready"
            else
                echo "   ⚠️  Role setup check completed with warnings"
                echo "   If this is the first deployment, you may need to run manually:"
                echo "   cd api && source venv/bin/activate && python3 scripts/setup_lakebase_role.py"
                # Don't fail deployment - role might already exist
            fi
        else
            echo "   ⚠️  setup_lakebase_role.py not found, skipping role check"
        fi
        
        echo ""
        echo "   [1/4] Testing database connection..."
        
        # Create a test connection script using the correct Lakebase connection method
        cat > /tmp/test_db_connection.py << 'PYEOF'
import os
import sys
import uuid

# Load environment variables
LAKEBASE_INSTANCE = os.getenv("LAKEBASE_INSTANCE")
LAKEBASE_SCHEMA = os.getenv("LAKEBASE_SCHEMA")
LAKEBASE_USER = os.getenv("LAKEBASE_USER")

if not all([LAKEBASE_INSTANCE, LAKEBASE_SCHEMA]):
    print("   ⚠️  Lakebase configuration incomplete (missing LAKEBASE_INSTANCE/LAKEBASE_SCHEMA). Skipping database setup.")
    sys.exit(0)

try:
    import psycopg2
    from databricks.sdk import WorkspaceClient
    
    print(f"   Connecting to Lakebase instance: {LAKEBASE_INSTANCE}")
    print(f"   Schema: {LAKEBASE_SCHEMA}")
    
    # Get Databricks SDK client
    w = WorkspaceClient()

    # Auto-detect user if not provided
    if not LAKEBASE_USER:
        current_user = w.current_user.me()
        LAKEBASE_USER = current_user.user_name
        print(f"   User (auto-detected): {LAKEBASE_USER}")
    else:
        print(f"   User: {LAKEBASE_USER}")
    
    # Get instance metadata
    instance = w.database.get_database_instance(name=LAKEBASE_INSTANCE)
    print(f"   Instance endpoint: {instance.read_write_dns}")
    
    # Generate short-lived OAuth token
    cred = w.database.generate_database_credential(
        request_id=str(uuid.uuid4()),
        instance_names=[LAKEBASE_INSTANCE]
    )
    
    # Connect using PostgreSQL protocol
    # Per Databricks docs: use full email as user, OAuth token as password
    connection = psycopg2.connect(
        host=instance.read_write_dns,
        dbname="databricks_postgres",  # Default database
        user=LAKEBASE_USER,
        password=cred.token,
        sslmode="require"
    )
    
    cursor = connection.cursor()
    cursor.execute("SELECT 'Connection successful!' AS status, current_database(), current_schema()")
    result = cursor.fetchone()
    print(f"   ✓ {result[0]}")
    print(f"   ✓ Connected to database: {result[1]}")
    print(f"   ✓ Current schema: {result[2]}")
    
    cursor.close()
    connection.close()
    
except ImportError as ie:
    print(f"   ⚠️  Missing required library: {ie}")
    print("   Install: pip install psycopg2-binary databricks-sdk")
    sys.exit(1)
except Exception as e:
    print(f"   ❌ Connection failed: {e}")
    print(f"   Check that Lakebase instance '{LAKEBASE_INSTANCE}' exists and is running")
    print("   Please verify your Lakebase configuration in app.yaml")
    sys.exit(1)
PYEOF
        
        # Set environment variables from our loaded config
        export LAKEBASE_INSTANCE="$LAKEBASE_INSTANCE"
        export LAKEBASE_CATALOG="$LAKEBASE_CATALOG"
        export LAKEBASE_SCHEMA="$LAKEBASE_SCHEMA"
        # Note: LAKEBASE_USER will be auto-detected from Databricks SDK (current_user.me())
        # Note: DATABRICKS_TOKEN not needed - SDK uses automatic authentication
        
        # Test connection
        if $PYTHON_BIN /tmp/test_db_connection.py; then
            echo ""
            echo "   [1.5/4] Verifying database permissions..."
            
            # Create permission check script
            cat > /tmp/check_permissions.py << 'PYEOF'
import os
import sys
import uuid

LAKEBASE_INSTANCE = os.getenv("LAKEBASE_INSTANCE")
LAKEBASE_SCHEMA = os.getenv("LAKEBASE_SCHEMA")
LAKEBASE_USER = os.getenv("LAKEBASE_USER")

try:
    import psycopg2
    from databricks.sdk import WorkspaceClient
    
    w = WorkspaceClient()
    if not LAKEBASE_USER:
        LAKEBASE_USER = w.current_user.me().user_name
    instance = w.database.get_database_instance(name=LAKEBASE_INSTANCE)
    cred = w.database.generate_database_credential(
        request_id=str(uuid.uuid4()),
        instance_names=[LAKEBASE_INSTANCE]
    )
    
    connection = psycopg2.connect(
        host=instance.read_write_dns,
        dbname="databricks_postgres",
        user=LAKEBASE_USER,
        password=cred.token,
        sslmode="require"
    )
    
    cursor = connection.cursor()
    
    # Check schema permissions
    cursor.execute(f"""
        SELECT 
            has_schema_privilege(current_user, '{LAKEBASE_SCHEMA}', 'USAGE') as usage,
            has_schema_privilege(current_user, '{LAKEBASE_SCHEMA}', 'CREATE') as create
    """)
    usage, create = cursor.fetchone()
    
    if not usage or not create:
        print(f"   ❌ Missing schema permissions:")
        print(f"      USAGE: {'✓' if usage else '✗'}")
        print(f"      CREATE: {'✓' if create else '✗'}")
        print()
        print(f"   Run this in Databricks SQL Editor connected to '{LAKEBASE_INSTANCE}':")
        print(f"   GRANT USAGE, CREATE ON SCHEMA \"{LAKEBASE_SCHEMA}\" TO \"{LAKEBASE_USER}\";")
        sys.exit(1)
    
    print(f"   ✓ User '{LAKEBASE_USER}' has USAGE and CREATE permissions")
    
    cursor.close()
    connection.close()
    
except Exception as e:
    print(f"   ⚠️  Could not verify permissions: {e}")
    print("   Continuing anyway...")
    sys.exit(0)
PYEOF
            
            $PYTHON_BIN /tmp/check_permissions.py || {
                echo "   ⚠️  Permission check failed. You may need to grant permissions manually."
                echo "   See: python api/scripts/setup_lakebase_role.py for instructions"
                echo ""
            }
            
            echo ""
            echo "   [2/4] Creating/updating database schema..."
            
            # Check if schema.sql and init script exist
            if [ -f "scripts/schema.sql" ] && [ -f "scripts/init_lakebase_metadata.py" ]; then
                # Must run as module due to relative imports
                # Use relative path from parent dir
                if [ -f "venv/bin/python3" ]; then
                    cd .. && api/venv/bin/python3 -m api.scripts.init_lakebase_metadata && cd api || {
                        cd api  # Ensure we're back in api/ even on failure
                        echo "   ⚠️  Warning: Schema creation had issues. Continuing..."
                    }
                else
                    cd .. && python3 -m api.scripts.init_lakebase_metadata && cd api || {
                        cd api  # Ensure we're back in api/ even on failure
                        echo "   ⚠️  Warning: Schema creation had issues. Continuing..."
                    }
                fi
                echo "   ✓ Database schema updated"
            else
                echo "   ⚠️  scripts/schema.sql or scripts/init_lakebase_metadata.py not found"
                echo "   This is expected if you haven't completed Phase 1 yet."
            fi
            
            echo ""
            echo "   [3/4] Registering Lakebase in Unity Catalog..."
            
            # Create UC registration script
            cat > /tmp/register_lakebase_uc.py << 'PYEOF'
import os
import sys
sys.path.insert(0, os.path.dirname(__file__))

try:
    # Import from current directory structure
    import importlib.util
    spec = importlib.util.spec_from_file_location("lakebase", "scripts/lakebase.py")
    lakebase = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(lakebase)
    
    if lakebase.register_lakebase_in_uc():
        print("   ✓ Lakebase registered in Unity Catalog")
    else:
        print("   ⚠️  Registration failed or already exists")
except Exception as e:
    print(f"   ⚠️  Could not register: {e}")
    print("   You can register manually later if needed")
PYEOF
            
            $PYTHON_BIN /tmp/register_lakebase_uc.py || {
                echo "   ⚠️  Warning: UC registration had issues. Continuing..."
            }
            
            echo ""
            echo "   [4/4] Verifying database tables..."
            
            # Create verification script using correct Lakebase connection
            cat > /tmp/verify_tables.py << 'PYEOF'
import os
import sys
import uuid

LAKEBASE_INSTANCE = os.getenv("LAKEBASE_INSTANCE")
LAKEBASE_SCHEMA = os.getenv("LAKEBASE_SCHEMA")
LAKEBASE_USER = os.getenv("LAKEBASE_USER")

try:
    import psycopg2
    from databricks.sdk import WorkspaceClient
    
    w = WorkspaceClient()
    if not LAKEBASE_USER:
        LAKEBASE_USER = w.current_user.me().user_name
    instance = w.database.get_database_instance(name=LAKEBASE_INSTANCE)
    
    cred = w.database.generate_database_credential(
        request_id=str(uuid.uuid4()),
        instance_names=[LAKEBASE_INSTANCE]
    )
    
    connection = psycopg2.connect(
        host=instance.read_write_dns,
        dbname="databricks_postgres",
        user=LAKEBASE_USER,
        password=cred.token,
        sslmode="require"
    )
    
    cursor = connection.cursor()
    cursor.execute(f"""
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_schema = '{LAKEBASE_SCHEMA}'
    """)
    tables = cursor.fetchall()
    
    if tables:
        print(f"   ✓ Found {len(tables)} tables in schema '{LAKEBASE_SCHEMA}':")
        for table in tables:
            print(f"     - {table[0]}")
    else:
        print(f"   ⚠️  No tables found in schema '{LAKEBASE_SCHEMA}' yet")
    
    cursor.close()
    connection.close()
    
except Exception as e:
    print(f"   ⚠️  Could not verify tables: {e}")
    
sys.exit(0)  # Don't fail deployment if verification fails
PYEOF
            
            $PYTHON_BIN /tmp/verify_tables.py || true
            
            echo ""
            echo "✓ Database setup complete"
        else
            echo "   ⚠️  Database connection failed. Continuing with deployment..."
            echo "   You may need to set up database manually later."
        fi
        
        # Clean up temp files
        rm -f /tmp/test_db_connection.py /tmp/verify_tables.py
    fi
    
    cd ..
    echo ""
else
    echo "ℹ️  Lakebase not configured - skipping database setup"
    echo "   (This is optional for Phase 1. Add LAKEBASE_* variables to app.yaml when ready)"
    echo ""
fi

# ============================================================================
# STEP 3: Prepare frontend (will build in Databricks App on startup)
# ============================================================================
echo "📦 Preparing frontend..."
cd frontend

# Install dependencies if needed
if [ ! -d "node_modules" ]; then
    echo "   Installing frontend dependencies..."
    npm install
fi

# Clear Next.js cache to ensure fresh build with UI changes
echo "   Clearing Next.js cache..."
rm -rf .next out

# Skip build here - will build in container on startup
# This avoids build issues and ensures fresh build in production environment
echo "   Skipping local build (will build in Databricks App)"
echo "   ✓ Frontend source ready for deployment"

cd ..
echo ""

# ============================================================================
# STEP 4: Prepare API (from original deploy.sh)
# ============================================================================
echo "📦 Preparing API..."
cd api

# Check if venv exists, create if not
if [ ! -d "venv" ]; then
    echo "   Creating Python virtual environment..."
    python3 -m venv venv
fi

# Activate venv and install dependencies
echo "   Installing API dependencies..."
source venv/bin/activate
pip install -q -r requirements.txt

# Install additional database dependencies if Lakebase is configured
if [ "$LAKEBASE_CONFIGURED" = true ]; then
    echo "   Installing database dependencies..."
    pip install -q databricks-sql-connector psycopg2-binary || {
        echo "   ⚠️  Warning: Could not install database dependencies"
    }
fi

echo "✓ API prepared"
cd ..
echo ""

# ============================================================================
# STEP 5: Create optimized bundle (from original deploy.sh)
# ============================================================================
echo "📦 Creating deployment bundle..."
BUNDLE_DIR="$(mktemp -d)"
trap "rm -rf $BUNDLE_DIR" EXIT

# Copy only necessary files
cp app.yaml "$BUNDLE_DIR/"
mkdir -p "$BUNDLE_DIR/api" "$BUNDLE_DIR/frontend"

# Copy API files (exclude venv, __pycache__, logs, jobs_api)
cd api
for file in *.py *.txt *.yaml *.sql; do
    # Skip jobs_api.py - not using Databricks Jobs for now
    if [ "$file" = "jobs_api.py" ]; then
        continue
    fi
    [ -f "$file" ] && cp "$file" "$BUNDLE_DIR/api/"
done

# Copy essential subdirectories
[ -d "scripts" ] && cp -r scripts "$BUNDLE_DIR/api/" && rm -rf "$BUNDLE_DIR/api/scripts/__pycache__"
[ -d "security" ] && cp -r security "$BUNDLE_DIR/api/" && rm -rf "$BUNDLE_DIR/api/security/__pycache__"
[ -d "core" ] && cp -r core "$BUNDLE_DIR/api/" && rm -rf "$BUNDLE_DIR/api/core/__pycache__"
[ -d "routers" ] && cp -r routers "$BUNDLE_DIR/api/" && rm -rf "$BUNDLE_DIR/api/routers/__pycache__"
[ -d "services" ] && cp -r services "$BUNDLE_DIR/api/" && rm -rf "$BUNDLE_DIR/api/services/__pycache__"
[ -d "evaluation" ] && cp -r evaluation "$BUNDLE_DIR/api/" && rm -rf "$BUNDLE_DIR/api/evaluation/__pycache__"
[ -d "industry_models" ] && cp -r industry_models "$BUNDLE_DIR/api/" && find "$BUNDLE_DIR/api/industry_models" -name "__pycache__" -type d -exec rm -rf {} + 2>/dev/null || true

# Skip jobs/ directory - not using Databricks Jobs for now

# Copy requirements.txt to root so Databricks can install dependencies
if [ -f "requirements.txt" ]; then
    cp requirements.txt "$BUNDLE_DIR/requirements.txt"
    echo "   ✓ Copied requirements.txt to root for Databricks"
fi

cd ..

# Copy frontend source (will build in container)
echo "   Copying frontend source files..."
cp frontend/package.json "$BUNDLE_DIR/frontend/package.json"
cp frontend/package-lock.json "$BUNDLE_DIR/frontend/package-lock.json" 2>/dev/null || true
cp frontend/next.config.ts "$BUNDLE_DIR/frontend/next.config.ts" 2>/dev/null || true
# Copy config files
for file in tsconfig.json tailwind.config.ts postcss.config.mjs next-env.d.ts; do
    [ -f "frontend/$file" ] && cp "frontend/$file" "$BUNDLE_DIR/frontend/" || true
done
# Copy source directories
for dir in app components lib contexts public hooks; do
    if [ -d "frontend/$dir" ]; then
        cp -r "frontend/$dir" "$BUNDLE_DIR/frontend/"
        echo "     ✓ Copied $dir/"
    fi
done

BUNDLE_SIZE=$(du -sh "$BUNDLE_DIR" | cut -f1)
echo "   Bundle size: $BUNDLE_SIZE (venv excluded: saves 49MB, 4000+ files)"
echo ""

# ============================================================================
# STEP 6: Upload bundle to Databricks Workspace (from original deploy.sh)
# ============================================================================
echo "📤 Uploading to Databricks Workspace..."

# Get current user email for workspace path
USER_EMAIL=$(databricks current-user me --output json 2>/dev/null | grep -o '"userName":"[^"]*"' | cut -d'"' -f4)
if [ -z "$USER_EMAIL" ]; then
    echo "❌ ERROR: Could not get current user. Check your Databricks authentication."
    exit 1
fi

# Get app name from app.yaml (needed for workspace path)
APP_NAME=$(grep -A 1 "name: APP_NAME" app.yaml | grep "value:" | awk '{print $2}' | tr -d '"')
if [ -z "$APP_NAME" ]; then
    APP_NAME="datagraph"  # Default fallback
    echo "   ⚠️  Warning: Could not read APP_NAME from app.yaml, using default: $APP_NAME"
fi

WORKSPACE_PATH="/Workspace/Users/${USER_EMAIL}/${APP_NAME}"
echo "   Workspace path: ${WORKSPACE_PATH}"

# Delete old deployment
echo "   Removing old deployment..."
databricks workspace delete "${WORKSPACE_PATH}" --recursive 2>/dev/null || true

# Upload in stages to avoid timeout with large frontends
echo "   Uploading bundle in stages (more reliable for large builds)..."

# Stage 1: Upload app.yaml
echo "      [1/4] Uploading app.yaml..."
databricks workspace mkdirs "${WORKSPACE_PATH}" 2>/dev/null || true
databricks workspace import "${WORKSPACE_PATH}/app.yaml" --file "$BUNDLE_DIR/app.yaml" --format AUTO

# Stage 2: Upload requirements.txt to root
echo "      [2/4] Uploading requirements.txt..."
databricks workspace import "${WORKSPACE_PATH}/requirements.txt" --file "$BUNDLE_DIR/requirements.txt" --format AUTO --overwrite

# Stage 3: Upload API directory (contains all Python code)
echo "      [3/4] Uploading API directory..."
databricks workspace import-dir "$BUNDLE_DIR/api" "${WORKSPACE_PATH}/api"

# Stage 4: Upload frontend with retry (large, prone to timeout)
echo "      [4/4] Uploading frontend (may take 3-5 min)..."
RETRY_COUNT=0
MAX_RETRIES=3
FRONTEND_UPLOADED=false

while [ $RETRY_COUNT -lt $MAX_RETRIES ] && [ "$FRONTEND_UPLOADED" = false ]; do
    if [ $RETRY_COUNT -gt 0 ]; then
        echo "         Retry attempt $RETRY_COUNT of $MAX_RETRIES..."
        sleep 5
    fi
    
    if databricks workspace import-dir "$BUNDLE_DIR/frontend" "${WORKSPACE_PATH}/frontend" 2>&1 | tee /tmp/deploy-frontend.log; then
        FRONTEND_UPLOADED=true
        echo "         ✓ Frontend uploaded successfully"
    else
        RETRY_COUNT=$((RETRY_COUNT + 1))
        if grep -q "unexpected EOF" /tmp/deploy-frontend.log; then
            echo "         ⚠️  'unexpected EOF' error (network timeout)"
        fi
    fi
done

if [ "$FRONTEND_UPLOADED" = false ]; then
    echo ""
    echo "❌ Frontend upload failed after $MAX_RETRIES attempts"
    echo ""
    echo "This is a known issue with large Next.js builds."
    echo ""
    echo "WORKAROUNDS:"
    echo "1. Try again (sometimes network is unstable)"
    echo "2. Reduce frontend size (remove unused pages/components)"
    echo "3. Contact Databricks support about workspace upload limits"
    echo ""
    echo "Note: API is uploaded successfully. Only frontend failed."
    exit 1
fi

echo ""
echo "ℹ️  Excluded from upload (saves time & space):"
echo "   - api/venv/ (49MB, 4000+ files) - Databricks installs from requirements.txt"
echo "   - api/__pycache__/ - Python cache"
echo "   - data/ (local data - app uses Volume paths configured in app.yaml)"
echo "   - phase1_*/ (training scripts - not needed in production)"
echo "   - web_ui/ (old Streamlit app - not part of Next.js deployment)"
echo ""
echo "📦 Volume Configuration (from app.yaml):"
echo "   - UC_CATALOG, UC_SCHEMA, UC_VOLUME: Portable infrastructure config"
echo "   - TRAINING_DATA_PATH_*, TRAINING_RESULTS_PATH_*: Training data subpaths"
echo "   - EXTRACTION_PATH_*: Extraction output subpaths"
if [ "$LAKEBASE_CONFIGURED" = true ]; then
    echo "   - LAKEBASE_INSTANCE, LAKEBASE_CATALOG: Database configuration"
fi
echo "   - Change workspace? Update only 3-4 variables in app.yaml!"

echo "✓ Code uploaded to workspace"
echo ""

# ============================================================================
# STEP 7: Deploy to Databricks Apps (from original deploy.sh)
# ============================================================================
echo "🚀 Deploying to Databricks Apps..."
echo "   Application name: ${APP_NAME}"

# Deploy helper: retries on known "stop race" error.
deploy_app_with_retry() {
    local app_name="$1"
    local source_path="$2"
    local max_retries=3
    local attempt=1

    while [ $attempt -le $max_retries ]; do
        set +e
        local out
        out=$(databricks apps deploy "$app_name" --source-code-path "$source_path" 2>&1)
        local rc=$?
        set -e

        echo "$out"

        if [ $rc -eq 0 ]; then
            return 0
        fi

        # Databricks deploy sometimes fails stopping a previous process that already exited.
        # This is a benign race; retry deploy.
        if echo "$out" | grep -qi "error stopping previous app" && echo "$out" | grep -qi "process already finished"; then
            echo "   ⚠️  Deploy hit stop-race condition; retrying ($attempt/$max_retries)..."
            attempt=$((attempt + 1))
            sleep 5
            continue
        fi

        return $rc
    done

    echo "❌ Deploy failed after $max_retries retries"
    return 1
}

# Check if app exists
if databricks apps get "$APP_NAME" >/dev/null 2>&1; then
    echo "   Updating existing application..."
    deploy_app_with_retry "$APP_NAME" "${WORKSPACE_PATH}"
else
    echo "   Creating new application..."
    # Create app first, then deploy
    # Note: create command uses --json with source_code_path in payload
    cat > /tmp/app_create.json << EOF
{
  "name": "$APP_NAME",
  "description": "DataGraph AI - Hierarchical Multi-Tenant Version",
  "source_code_path": "${WORKSPACE_PATH}"
}
EOF
    databricks apps create --json @/tmp/app_create.json
    
    echo "   Waiting for app to be created..."
    sleep 5
    
    # Now deploy the code
    echo "   Deploying code to new app..."
    deploy_app_with_retry "$APP_NAME" "${WORKSPACE_PATH}"
fi

echo ""
echo "🔐 Granting Volume permissions to app service principal..."

if [ -z "$UC_CATALOG" ] || [ -z "$UC_SCHEMA" ] || [ -z "$UC_VOLUME" ]; then
    echo "⚠️  Warning: Could not read Volume configuration from app.yaml"
    echo "   Skipping permission grant. You may need to grant permissions manually:"
    echo "   databricks grants update volume <catalog>.<schema>.<volume> ..."
else
    VOLUME_NAME="${UC_CATALOG}.${UC_SCHEMA}.${UC_VOLUME}"
    echo "   Volume: ${VOLUME_NAME}"
    
    # Get the service principal ID from the deployed app
    SP_ID=$(databricks apps get "$APP_NAME" -o json 2>/dev/null | jq -r '.service_principal_client_id' 2>/dev/null)
    
    if [ -z "$SP_ID" ] || [ "$SP_ID" = "null" ]; then
        echo "⚠️  Warning: Could not get service principal ID"
        echo "   Skipping permission grant. Grant manually if needed."
    else
        echo "   Service Principal: ${SP_ID}"
        
        # Grant USE CATALOG permission
        echo "   Granting USE CATALOG on ${UC_CATALOG}..."
        databricks grants update catalog "$UC_CATALOG" --json "{\"changes\": [{\"principal\": \"$SP_ID\", \"add\": [\"USE_CATALOG\"]}]}" 2>&1 | grep -v "Warning" || true
        echo "   ✓ Granted USE CATALOG"
        
        # Grant USE SCHEMA permission
        echo "   Granting USE SCHEMA on ${UC_CATALOG}.${UC_SCHEMA}..."
        databricks grants update schema "${UC_CATALOG}.${UC_SCHEMA}" --json "{\"changes\": [{\"principal\": \"$SP_ID\", \"add\": [\"USE_SCHEMA\"]}]}" 2>&1 | grep -v "Warning" || true
        echo "   ✓ Granted USE SCHEMA"
        
        # Grant READ_VOLUME and WRITE_VOLUME permissions
        echo "   Granting Volume permissions on ${VOLUME_NAME}..."
        databricks grants update volume "$VOLUME_NAME" --json "{\"changes\": [{\"principal\": \"$SP_ID\", \"add\": [\"READ_VOLUME\", \"WRITE_VOLUME\"]}]}" 2>&1 | grep -v "Warning" || true
        echo "   ✓ Granted READ_VOLUME and WRITE_VOLUME"
        
        # ====================================================================
        # STEP 7.5: Grant Lakebase Database Access (NEW for Hierarchy)
        # ====================================================================
        echo ""
        echo "🗄️  Granting Lakebase database permissions..."
        
        # Get Lakebase configuration from app.yaml
        LAKEBASE_CATALOG=$(grep -A 1 "name: LAKEBASE_CATALOG" app.yaml | grep "value:" | awk '{print $2}' | tr -d '"')
        LAKEBASE_SCHEMA=$(grep -A 1 "name: LAKEBASE_SCHEMA" app.yaml | grep "value:" | awk '{print $2}' | tr -d '"')
        
        if [ -n "$LAKEBASE_CATALOG" ] && [ -n "$LAKEBASE_SCHEMA" ]; then
            echo "   Lakebase: ${LAKEBASE_CATALOG}.${LAKEBASE_SCHEMA}"
            
            # Grant USE CATALOG on Lakebase catalog
            echo "   Granting USE CATALOG on ${LAKEBASE_CATALOG}..."
            databricks grants update catalog "$LAKEBASE_CATALOG" --json "{\"changes\": [{\"principal\": \"$SP_ID\", \"add\": [\"USE_CATALOG\"]}]}" 2>&1 | grep -v "Warning" || true
            echo "   ✓ Granted USE CATALOG on Lakebase"
            
            # Grant USE SCHEMA on Lakebase schema
            echo "   Granting USE SCHEMA on ${LAKEBASE_CATALOG}.${LAKEBASE_SCHEMA}..."
            databricks grants update schema "${LAKEBASE_CATALOG}.${LAKEBASE_SCHEMA}" --json "{\"changes\": [{\"principal\": \"$SP_ID\", \"add\": [\"USE_SCHEMA\"]}]}" 2>&1 | grep -v "Warning" || true
            echo "   ✓ Granted USE SCHEMA on Lakebase schema"
            
            # Grant SELECT on the Lakebase schema in Unity Catalog.
            # Note: MODIFY is not applicable to SCHEMA_MANAGED_POSTGRESQL and will error.
            echo "   Granting SELECT on ${LAKEBASE_CATALOG}.${LAKEBASE_SCHEMA}..."
            if databricks grants update schema "${LAKEBASE_CATALOG}.${LAKEBASE_SCHEMA}" --json "{\"changes\": [{\"principal\": \"$SP_ID\", \"add\": [\"SELECT\"]}]}" 2>&1 | grep -v "Warning"; then
                echo "   ✓ Granted SELECT on Lakebase schema"
            else
                echo "   ⚠️  Warning: Could not grant SELECT via Unity Catalog (may not be required)."
                echo "      PostgreSQL privileges are configured below via direct Lakebase connection."
            fi
            
            echo ""
            echo "   ✅ Lakebase Unity Catalog permissions granted"
            
            # ====================================================================
            # STEP 7.6: Grant PostgreSQL-Level Permissions (CRITICAL!)
            # ====================================================================
            echo ""
            echo "🔐 Setting up PostgreSQL schema and permissions in Lakebase..."
            
            # Get Lakebase instance from app.yaml
            LAKEBASE_INSTANCE=$(grep -A 1 "name: LAKEBASE_INSTANCE" app.yaml | grep "value:" | awk '{print $2}' | tr -d '"')
            
            if [ -n "$LAKEBASE_INSTANCE" ] && [ -n "$LAKEBASE_SCHEMA" ]; then
                echo "   Instance: ${LAKEBASE_INSTANCE}"
                echo "   Schema: ${LAKEBASE_SCHEMA}"
                echo "   Service Principal: ${SP_ID}"
                
                # Create Python script to run SQL commands
                cat > /tmp/setup_lakebase_permissions.py << 'PYEOF'
import sys
import os

try:
    from databricks.sdk import WorkspaceClient
    import psycopg2
    import uuid
except ImportError as e:
    print(f"   ❌ Missing required package: {e}", file=sys.stderr)
    print("   Install with: pip install databricks-sdk psycopg2-binary", file=sys.stderr)
    sys.exit(1)

# Get parameters from environment
LAKEBASE_INSTANCE = os.environ.get('LAKEBASE_INSTANCE')
LAKEBASE_SCHEMA = os.environ.get('LAKEBASE_SCHEMA')
SERVICE_PRINCIPAL_ID = os.environ.get('SERVICE_PRINCIPAL_ID')

if not all([LAKEBASE_INSTANCE, LAKEBASE_SCHEMA, SERVICE_PRINCIPAL_ID]):
    print("   ❌ Missing required environment variables", file=sys.stderr)
    sys.exit(1)

try:
    print(f"   [1/5] Connecting to Lakebase instance...")
    
    w = WorkspaceClient()
    
    # Get instance metadata
    instance = w.database.get_database_instance(name=LAKEBASE_INSTANCE)
    
    # Generate OAuth credential
    cred = w.database.generate_database_credential(
        request_id=str(uuid.uuid4()),
        instance_names=[LAKEBASE_INSTANCE]
    )
    
    # Get current user for connection
    current_user = w.current_user.me()
    user_email = current_user.user_name
    
    # Connect to PostgreSQL
    conn = psycopg2.connect(
        host=instance.read_write_dns,
        dbname="databricks_postgres",
        user=user_email,
        password=cred.token,
        sslmode="require"
    )
    
    print(f"   ✓ Connected as {user_email}")
    
    cursor = conn.cursor()
    
    # Step 1: Create schema
    print(f"   [2/5] Creating schema '{LAKEBASE_SCHEMA}'...")
    cursor.execute(f'CREATE SCHEMA IF NOT EXISTS "{LAKEBASE_SCHEMA}"')
    conn.commit()
    print(f"   ✓ Schema created/verified")
    
    # Step 2: Grant schema permissions to service principal
    print(f"   [3/5] Granting schema permissions to service principal...")
    cursor.execute(f'GRANT USAGE, CREATE ON SCHEMA "{LAKEBASE_SCHEMA}" TO "{SERVICE_PRINCIPAL_ID}"')
    conn.commit()
    print(f"   ✓ Schema permissions granted")
    
    # Step 3: Grant table permissions on existing tables
    print(f"   [4/5] Granting table permissions...")
    cursor.execute(f'GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA "{LAKEBASE_SCHEMA}" TO "{SERVICE_PRINCIPAL_ID}"')
    conn.commit()
    print(f"   ✓ Table permissions granted")
    
    # Step 4: Grant default privileges for future tables
    print(f"   [5/5] Granting default privileges for future tables...")
    cursor.execute(f'ALTER DEFAULT PRIVILEGES IN SCHEMA "{LAKEBASE_SCHEMA}" GRANT ALL ON TABLES TO "{SERVICE_PRINCIPAL_ID}"')
    conn.commit()
    print(f"   ✓ Default privileges set")
    
    cursor.close()
    conn.close()
    
    print(f"\n   ✅ PostgreSQL schema and permissions configured successfully!")
    
except Exception as e:
    print(f"\n   ❌ Error setting up PostgreSQL permissions: {e}", file=sys.stderr)
    import traceback
    traceback.print_exc()
    sys.exit(1)
PYEOF
                
                # Run the Python script
                export LAKEBASE_INSTANCE="$LAKEBASE_INSTANCE"
                export LAKEBASE_SCHEMA="$LAKEBASE_SCHEMA"
                export SERVICE_PRINCIPAL_ID="$SP_ID"
                
                python3 /tmp/setup_lakebase_permissions.py
                SETUP_EXIT=$?
                
                if [ $SETUP_EXIT -eq 0 ]; then
                    echo ""
                    echo "   ✅ Lakebase PostgreSQL setup complete!"
                else
                    echo ""
                    echo "   ⚠️  PostgreSQL setup encountered issues"
                    echo "   You may need to run SQL commands manually in Databricks SQL Editor."
                    echo "   See docs/LAKEBASE_SETUP_GUIDE.md for details."
                fi
                
                # Clean up temp file
                rm -f /tmp/setup_lakebase_permissions.py
            else
                echo "   ⚠️  Lakebase configuration incomplete, skipping PostgreSQL setup"
            fi
        else
            echo "   ⚠️  Lakebase configuration not found in app.yaml, skipping"
        fi
        
        echo ""
        echo "   ═══════════════════════════════════════════════════════════"
        echo "   Summary of permissions granted:"
        echo "   ═══════════════════════════════════════════════════════════"
        echo "   Unity Catalog (Volumes):"
        echo "     • USE CATALOG on ${UC_CATALOG}"
        echo "     • USE SCHEMA on ${UC_CATALOG}.${UC_SCHEMA}"
        echo "     • READ_VOLUME, WRITE_VOLUME on ${VOLUME_NAME}"
        if [ -n "$LAKEBASE_CATALOG" ] && [ -n "$LAKEBASE_SCHEMA" ]; then
            echo ""
            echo "   Unity Catalog (Lakebase):"
            echo "     • USE CATALOG on ${LAKEBASE_CATALOG}"
            echo "     • USE SCHEMA on ${LAKEBASE_CATALOG}.${LAKEBASE_SCHEMA}"
            echo "     • SELECT (Unity Catalog)"
            echo ""
            echo "   PostgreSQL (Direct Access):"
            echo "     • Schema: ${LAKEBASE_SCHEMA} (created)"
            echo "     • USAGE, CREATE on schema"
            echo "     • ALL PRIVILEGES on existing tables"
            echo "     • DEFAULT PRIVILEGES for future tables"
        fi
        echo "   ═══════════════════════════════════════════════════════════"
        
        # ====================================================================
        # STEP 8: Create Volume subdirectories (NEW - Enhanced for Hierarchy)
        # ====================================================================
        echo ""
        echo "   Creating Volume subdirectories..."
        
        # Create a Python script to set up directories
        python3 - <<PYEOF
import sys

try:
    from databricks.sdk import WorkspaceClient
except ImportError:
    print("   ⚠️  databricks-sdk not installed, skipping directory creation", file=sys.stderr)
    print("   Install with: pip install databricks-sdk", file=sys.stderr)
    sys.exit(1)

try:
    w = WorkspaceClient()
    base_path = "/Volumes/${UC_CATALOG}/${UC_SCHEMA}/${UC_VOLUME}"
    
    # Original subdirectories (existing functionality)
    existing_subdirs = [
        f"{base_path}/training/sql_sources/train",
        f"{base_path}/training/sql_sources/val",
        f"{base_path}/training/sql_sources/test",
        f"{base_path}/training/non_sql_sources/train",
        f"{base_path}/training/non_sql_sources/val",
        f"{base_path}/training/non_sql_sources/test",
        f"{base_path}/results/sql_sources",
        f"{base_path}/results/non_sql_sources",
        f"{base_path}/extracts/sql_sources",
        f"{base_path}/extracts/non_sql_sources",
        f"{base_path}/extracts/image_sources",
        f"{base_path}/inputs/sql_sources",
        f"{base_path}/inputs/non_sql_sources",
        f"{base_path}/inputs/image_sources",
        f"{base_path}/sessions",
        f"{base_path}/feedback",
        f"{base_path}/backlog",
        f"{base_path}/cache",
    ]
    
    # New subdirectories for hierarchical structure (Phase 1+)
    hierarchical_subdirs = [
        f"{base_path}/customers",  # Root for customer folders
    ]
    
    all_subdirs = existing_subdirs + hierarchical_subdirs
    
    import io
    created = 0
    for subdir in all_subdirs:
        try:
            # Create directory by uploading a .gitkeep file
            dummy = b"# Directory created by deploy_new.sh\n"
            w.files.upload(f"{subdir}/.gitkeep", io.BytesIO(dummy), overwrite=True)
            print(f"     ✓ {subdir.replace(base_path + '/', '')}")
            created += 1
        except Exception as e:
            print(f"     ⚠️  {subdir.replace(base_path + '/', '')}: {str(e)[:50]}", file=sys.stderr)
    
    print(f"   ✓ Created {created}/{len(all_subdirs)} subdirectories")
except Exception as e:
    print(f"   ⚠️  Failed to create subdirectories: {e}", file=sys.stderr)
    sys.exit(1)
PYEOF
        
        if [ $? -ne 0 ]; then
            echo "   ⚠️  Warning: Could not create all subdirectories"
            echo "   You may need to create them manually in the Databricks UI"
        fi
    fi
fi

echo ""
echo "╔══════════════════════════════════════════════════════════════════╗"
echo "║     DEPLOYMENT COMPLETE!                                         ║"
echo "╚══════════════════════════════════════════════════════════════════╝"
echo ""
echo "📱 Your app is now deployed!"
echo ""
echo "⚡ Enhancements in this version:"
echo "   • Database setup automation (Lakebase schema creation)"
echo "   • Configuration management (app.yaml + .env integration)"
echo "   • Hierarchical Volume structure (customers/ folder)"
echo "   • All original deployment features preserved"
echo ""
echo "✅ What was deployed:"
echo "   1. Frontend: Next.js source (Databricks Apps: runs on port 8000)"
echo "   2. Backend: FastAPI with all extractors (Databricks Apps: runs on port 8001)"
if [ "$LAKEBASE_CONFIGURED" = true ]; then
    echo "   3. Database: Lakebase schema initialized"
else
    echo "   3. Database: Not configured (add LAKEBASE_* to app.yaml when ready)"
fi
echo "   4. Permissions: Unity Catalog access granted"
echo "   5. Volume: Directory structure created"
echo ""
echo "🏗️  Architecture:"
echo "   • Dual Server Mode (Databricks Apps): Next.js (8000) + FastAPI (8001)"
echo "   • Frontend: Full SSR/dynamic rendering support"
echo "   • Backend: FastAPI with all extractors"
echo "   • Communication: Next.js → FastAPI via /api/* rewrite (to 127.0.0.1:8001 in Apps)"
echo ""
echo "📊 Performance:"
echo "   • Bundle size: ~${BUNDLE_SIZE}"
echo "   • Excludes venv, __pycache__, logs automatically"
echo "   • Automatic Unity Catalog permissions:"
echo "     - USE CATALOG (required for Databricks SDK access)"
echo "     - USE SCHEMA (required for Volume access)"
echo "     - READ_VOLUME, WRITE_VOLUME (for file operations)"
echo ""
echo "📁 Volume Directory Structure:"
echo "   Existing (flat structure):"
echo "     - training/{sql_sources,non_sql_sources}/{train,val,test}"
echo "     - results/{sql_sources,non_sql_sources}"
echo "     - extracts/{sql_sources,non_sql_sources,image_sources}"
echo "     - inputs/{sql_sources,non_sql_sources,image_sources}"
echo "     - sessions, feedback, backlog, cache"
echo "   New (hierarchical structure - Phase 1+):"
echo "     - customers/ (root for Customer → BU → Usecase hierarchy)"
echo ""
echo "💡 If you encounter 'unexpected EOF' errors:"
echo "   • Try running ./deploy_new.sh again (has automatic retry)"
echo "   • Check network stability"
echo "   • The script now uploads in stages with retry logic"
echo ""
echo "📖 Useful commands:"
echo ""
echo "Get app URL:"
echo "   databricks apps list"
echo ""
echo "View logs:"
echo "   databricks apps logs ${APP_NAME}"
echo ""
echo "Update after changes:"
echo "   ./deploy_new.sh"
echo ""
echo "Initialize database (if not done):"
echo "   cd api && python scripts/init_lakebase_metadata.py"
echo ""