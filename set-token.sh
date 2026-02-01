#!/bin/bash

# DataGraph AI - Token Setup Script
# Securely sets DATABRICKS_TOKEN environment variable

set -e

GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

echo ""
echo -e "${BLUE}╔════════════════════════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║          DataGraph AI - Databricks Token Setup                ║${NC}"
echo -e "${BLUE}╚════════════════════════════════════════════════════════════════╝${NC}"
echo ""

# Check if token is already set
if [ ! -z "$DATABRICKS_TOKEN" ]; then
    echo -e "${YELLOW}⚠️  DATABRICKS_TOKEN is already set${NC}"
    echo ""
    read -p "Do you want to override it? (y/N): " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        echo -e "${GREEN}✓ Keeping existing token${NC}"
        exit 0
    fi
fi

echo -e "${BLUE}Please enter your Databricks token:${NC}"
echo -e "${YELLOW}(It will not be displayed as you type)${NC}"
echo ""
read -s DATABRICKS_TOKEN

if [ -z "$DATABRICKS_TOKEN" ]; then
    echo -e "${RED}❌ No token provided${NC}"
    exit 1
fi

# Get project root
PROJECT_ROOT="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"

# Write token to API .env file so it persists
if ! grep -q "^DATABRICKS_TOKEN=" "$PROJECT_ROOT/api/.env" 2>/dev/null; then
    echo "" >> "$PROJECT_ROOT/api/.env"
    echo "# Token set by set-token.sh" >> "$PROJECT_ROOT/api/.env"
    echo "DATABRICKS_TOKEN=$DATABRICKS_TOKEN" >> "$PROJECT_ROOT/api/.env"
else
    # Update existing token line
    sed -i.bak "s|^DATABRICKS_TOKEN=.*|DATABRICKS_TOKEN=$DATABRICKS_TOKEN|" "$PROJECT_ROOT/api/.env"
    rm -f "$PROJECT_ROOT/api/.env.bak"
fi

# Export the token for current shell session
export DATABRICKS_TOKEN

echo ""
echo -e "${GREEN}✓ DATABRICKS_TOKEN set successfully and saved to api/.env!${NC}"
echo ""
echo -e "${YELLOW}To use in your current shell session:${NC}"
echo -e "  ${BLUE}source set-token.sh${NC}"
echo ""
echo -e "${YELLOW}The token is now saved in api/.env for the API server${NC}"
echo -e "${YELLOW}⚠️  NEVER commit tokens to git! (api/.env is in .gitignore)${NC}"
echo ""

