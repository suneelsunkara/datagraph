#!/bin/bash

# DataGraph AI - Stop Script
# Stops all running services

echo "🛑 Stopping DataGraph AI services..."

# Kill processes on common ports:
# - Local dev: frontend 3000, api 8000
# - Databricks/App-sim: frontend 8000, api 8001
lsof -ti:3000 | xargs kill -9 2>/dev/null && echo "✓ Stopped frontend (port 3000)" || echo "✓ Frontend (3000) not running"
lsof -ti:8000 | xargs kill -9 2>/dev/null && echo "✓ Stopped service (port 8000)" || echo "✓ Nothing running on 8000"
lsof -ti:8001 | xargs kill -9 2>/dev/null && echo "✓ Stopped API (port 8001)" || echo "✓ API (8001) not running"

echo "✓ All services stopped"

