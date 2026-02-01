#!/bin/bash

# DataGraph AI - Start Script
# Runs both API and Frontend together

set -e

PROJECT_ROOT="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"

# Colors
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo ""
echo -e "${BLUE}╔════════════════════════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║              DataGraph AI - Starting Services                  ║${NC}"
echo -e "${BLUE}╚════════════════════════════════════════════════════════════════╝${NC}"
echo ""

# Cleanup function
cleanup() {
    echo ""
    echo -e "${YELLOW}Shutting down services...${NC}"
    kill $(jobs -p) 2>/dev/null
    exit
}

trap cleanup SIGINT SIGTERM

# Check if API venv exists
if [ ! -d "$PROJECT_ROOT/api/venv" ]; then
    echo -e "${YELLOW}⚠️  API virtual environment not found${NC}"
    echo "Creating virtual environment..."
    cd "$PROJECT_ROOT/api"
    python3 -m venv venv
    source venv/bin/activate
    pip install -r requirements.txt
    cd "$PROJECT_ROOT"
fi

# Check if frontend node_modules exists
if [ ! -d "$PROJECT_ROOT/frontend/node_modules" ]; then
    echo -e "${YELLOW}⚠️  Frontend dependencies not found${NC}"
    echo "Installing dependencies..."
    cd "$PROJECT_ROOT/frontend"
    npm install
    cd "$PROJECT_ROOT"
fi

# Check if DATABRICKS_TOKEN is set
if [ -z "$DATABRICKS_TOKEN" ]; then
    # Check if it exists in .env file
    if grep -q "^DATABRICKS_TOKEN=" "$PROJECT_ROOT/api/.env" 2>/dev/null; then
        echo -e "${GREEN}✓ Token found in api/.env${NC}"
        DATABRICKS_TOKEN=$(grep "^DATABRICKS_TOKEN=" "$PROJECT_ROOT/api/.env" | cut -d'=' -f2-)
        export DATABRICKS_TOKEN
        echo -e "${GREEN}✓ Token loaded from api/.env (${DATABRICKS_TOKEN:0:10}...)${NC}"
        echo ""
    else
        echo -e "${YELLOW}⚠️  DATABRICKS_TOKEN not set${NC}"
        echo ""
        echo -e "${BLUE}Please enter your Databricks token:${NC}"
        echo -e "${YELLOW}(It will not be displayed as you type)${NC}"
        echo ""
        read -s DATABRICKS_TOKEN
        
        if [ -z "$DATABRICKS_TOKEN" ]; then
            echo ""
            echo -e "${YELLOW}No token provided. Starting without token...${NC}"
            echo -e "${YELLOW}API calls will fail. Press Ctrl+C to stop and set token.${NC}"
            echo ""
            sleep 2
        else
            # Write token to API .env file so it persists across uvicorn reloads
            if ! grep -q "^DATABRICKS_TOKEN=" "$PROJECT_ROOT/api/.env" 2>/dev/null; then
                echo "" >> "$PROJECT_ROOT/api/.env"
                echo "# Token set by start.sh" >> "$PROJECT_ROOT/api/.env"
                echo "DATABRICKS_TOKEN=$DATABRICKS_TOKEN" >> "$PROJECT_ROOT/api/.env"
            else
                # Update existing token line
                sed -i.bak "s|^DATABRICKS_TOKEN=.*|DATABRICKS_TOKEN=$DATABRICKS_TOKEN|" "$PROJECT_ROOT/api/.env"
                rm -f "$PROJECT_ROOT/api/.env.bak"
            fi
            export DATABRICKS_TOKEN
            echo ""
            echo -e "${GREEN}✓ Token set successfully and saved to api/.env!${NC}"
            echo ""
        fi
    fi
fi

echo -e "${GREEN}🚀 Starting API Server...${NC}"
cd "$PROJECT_ROOT"
source api/venv/bin/activate

# Load all environment variables from api/.env for the API process
if [ -f "$PROJECT_ROOT/api/.env" ]; then
    export $(grep -v '^#' "$PROJECT_ROOT/api/.env" | grep -v '^$' | xargs)
fi

# Explicitly pass DATABRICKS_TOKEN to uvicorn environment (for backwards compatibility)
export DATABRICKS_TOKEN="$DATABRICKS_TOKEN"

uvicorn api.main:app --host 0.0.0.0 --port 8000 --reload 2>&1 | sed 's/^/[API] /' &
API_PID=$!

echo -e "${GREEN}🚀 Starting Frontend...${NC}"
cd "$PROJECT_ROOT/frontend"
npm run dev 2>&1 | sed 's/^/[FRONTEND] /' &
FRONTEND_PID=$!

echo ""
echo -e "${GREEN}═══════════════════════════════════════════════════════════════${NC}"
echo -e "${GREEN}✓ Services Started!${NC}"
echo -e "${GREEN}═══════════════════════════════════════════════════════════════${NC}"
echo ""
echo -e "${BLUE}Access your application:${NC}"
echo -e "  Frontend: ${YELLOW}http://localhost:3000${NC}"
echo -e "  API:      ${YELLOW}http://localhost:8000${NC}"
echo -e "  API Docs: ${YELLOW}http://localhost:8000/docs${NC}"
echo ""
echo -e "${YELLOW}Press Ctrl+C to stop all services${NC}"
echo ""

# Wait for all background processes
wait

