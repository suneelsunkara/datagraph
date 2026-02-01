# Configuration Guide

Simple, maintainable configuration. No generation scripts. No complexity.

## 📁 Configuration Files

```
frontend/
├── .env.local          ← Edit for local development
└── app.yaml            ← Edit for Databricks deployment

api/
├── .env                ← Edit for local development
└── app.yaml            ← Edit for Databricks deployment
```

## 🏠 Local Development

### Frontend Configuration
**File:** `frontend/.env.local`

```env
PRODUCTION_API_URL=http://localhost:8000
PRODUCTION_DATABRICKS_WORKSPACE=https://your-workspace.cloud.databricks.com
NODE_ENV=development
```

**That's it!** Frontend only needs the API URL.

**Note:** No `NEXT_PUBLIC_` prefix needed - we use `PRODUCTION_` for cleaner naming.

### API Configuration
**File:** `api/.env`

```env
# Databricks
DATABRICKS_HOST=https://fe-vm-vdm-classic-rcn6ip.cloud.databricks.com
# DATABRICKS_TOKEN - DO NOT hardcode here! Use set-token.sh instead

# Model Endpoints  
LLAMA_8B_ENDPOINT=https://workspace/serving-endpoints/llama-8b/invocations
LLAMA_70B_ENDPOINT=https://workspace/serving-endpoints/llama-70b/invocations
CLAUDE_SONNET_4_ENDPOINT=https://workspace/serving-endpoints/claude/invocations
CODELLAMA_7B_SQL_EXTRACTION_ENDPOINT=https://workspace/serving-endpoints/codellama/invocations

# Data Paths
LOCAL_DATA_PATH=./phase1_training_data/data/sql_sources
LOCAL_RESULTS_PATH=./local_test_results

# Environment
APP_ENV=development
LOG_LEVEL=INFO
```

**⚠️ Security: Setting Databricks Token**

**NEVER** hardcode your Databricks token in `.env` or `app.yaml` files!

Use the token setup script:
```bash
source set-token.sh
```

This will securely prompt for your token and export it as an environment variable.

### Setting Up Databricks Token (First Time)

**IMPORTANT:** Never hardcode tokens in files!

```bash
# Set your Databricks token securely
source set-token.sh
```

This will:
- Prompt for your token (hidden input)
- Export `DATABRICKS_TOKEN` to your environment
- Keep your token secure (not in files)

### Running Locally

**Option 1: Single Command (Recommended)**
```bash
source set-token.sh  # First time only, or in new shell
./start.sh
```
This starts both API and Frontend together. Press `Ctrl+C` to stop both.

**Option 2: Separate Terminals**
```bash
# Terminal 1 - API
cd api
source venv/bin/activate
uvicorn main:app --host 0.0.0.0 --port 8000 --reload

# Terminal 2 - Frontend
cd frontend
npm run dev
```

**Stop Services:**
```bash
./stop.sh  # Kills all running services
```

**Access:**
- Frontend: http://localhost:3000
- API: http://localhost:8000
- API Docs: http://localhost:8000/docs

## ☁️ Databricks Apps Deployment

### Frontend Deployment
**File:** `frontend/app.yaml`

```yaml
env:
  - name: PRODUCTION_API_URL
    value: "https://datagraph-api.your-workspace.databricks.com"  # ← Deployed API URL (no /apps/ path)
```

**Important:** Databricks Apps URLs don't use `/apps/` in the path. Use the app-specific subdomain.

**Deploy:**
```bash
cd frontend
databricks apps create datagraph-frontend --config app.yaml
```

### API Deployment
**File:** `api/app.yaml`

```yaml
env:
  - name: DATABRICKS_HOST
    value: "https://your-workspace.cloud.databricks.com"
  - name: DATABRICKS_TOKEN
    value: "your-token"
  # ... all model endpoints ...
  # ... data paths (use /Volumes/... for Databricks) ...
```

**Deploy:**
```bash
cd api
databricks apps create datagraph-api --config app.yaml
```

## 🔄 Updating Configuration

### For Local Development
1. Edit `.env.local` (frontend) or `.env` (api)
2. Restart the server
3. Done!

### For Production
1. Edit `app.yaml` (frontend or api)
2. Update deployment:
   ```bash
   databricks apps update datagraph-frontend --config app.yaml
   databricks apps update datagraph-api --config app.yaml
   ```
3. Done!

## 📝 Key Principles

1. **Frontend is simple** - It only needs to know where the API is
2. **API has all the config** - It talks to Databricks, models, data
3. **Clean naming** - `PRODUCTION_` prefix instead of `NEXT_PUBLIC_`
4. **No generation** - Just edit the file you need
5. **Clear separation** - `.env` for local, `app.yaml` for deployment
6. **Correct URLs** - No `/apps/` path in Databricks Apps URLs

## ✅ Checklist

**First Time Setup:**
- [ ] Copy `frontend/.env.example` → `frontend/.env.local`
- [ ] Copy `api/.env.example` → `api/.env`
- [ ] Fill in your Databricks endpoints (NO TOKEN!)
- [ ] Run `source set-token.sh` to securely set your Databricks token
- [ ] Run `./start.sh` to start both servers

**Daily Development:**
- [ ] `source set-token.sh` (if token not set in current shell)
- [ ] `./start.sh` to start everything
- [ ] Make your changes
- [ ] `Ctrl+C` or `./stop.sh` to stop

**⚠️ NEVER:**
- [ ] Hardcode `DATABRICKS_TOKEN` in `.env` files
- [ ] Commit tokens to git
- [ ] Share tokens in Slack/email

**Adding a New Model:**
- [ ] Add endpoint to `api/.env` (for local)
- [ ] Add endpoint to `api/app.yaml` (for deployment)
- [ ] Update API code to use it
- [ ] Restart API server

**Deploying:**
- [ ] Edit `app.yaml` files (both frontend and api)
- [ ] Run `databricks apps create` or `update`
- [ ] Done!

## 🚫 What We Removed

- ❌ `config.yaml` - Overcomplicated single source
- ❌ `scripts/deploy.sh` - Generation complexity
- ❌ `NEXT_PUBLIC_` prefix - Using cleaner `PRODUCTION_` instead
- ❌ `/apps/` path confusion - Using correct Databricks URLs
- ❌ `USE_LOCALHOST` flags - Just use different files
- ❌ Path resolution nightmares - Simple, direct paths
- ❌ Duplicate model endpoints in frontend - API has them all

## 💡 Why This is Better

- **Fewer files** - 4 config files instead of 8+
- **No generation** - Edit directly, see exactly what runs
- **No confusion** - Local uses `.env`, deployment uses `app.yaml`
- **Fast changes** - Edit one file, restart, done
- **Easy deployment** - One command, no scripts
- **Maintainable** - Simple enough for anyone to understand

