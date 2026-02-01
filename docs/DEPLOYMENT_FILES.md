# DataGraph - Deployment Files Summary

**All files configured for your Databricks workspace**

---

## 📦 Deployment Package

### Configuration Files

| File | Purpose | Configured For |
|------|---------|----------------|
| **`databricks-app-api.yml`** | Backend API configuration | datagraph-api |
| **`databricks-app-frontend.yml`** | Frontend UI configuration | datagraph-frontend |

### Deployment Scripts ✅ Executable

| Script | Purpose | Usage |
|--------|---------|-------|
| **`setup-secrets.sh`** | Configure Databricks secrets | One-time setup |
| **`deploy-api.sh`** | Deploy backend API | Each API update |
| **`deploy-frontend.sh`** | Deploy frontend UI | Each UI update |
| **`deploy-all.sh`** | Deploy both apps | Full deployment |

### Documentation

| Document | Purpose |
|----------|---------|
| **`QUICKSTART.md`** | 15-minute deployment guide |
| **`DEPLOYMENT_GUIDE.md`** | Complete workspace-specific instructions |
| **`DATABRICKS_TWO_APPS_DEPLOYMENT.md`** | Detailed technical deployment guide |
| **`DATABRICKS_APPS_CHECKLIST.md`** | Deployment checklist |
| **`DEPLOYMENT_FILES.md`** | This file - deployment package summary |

---

## 🎯 Your Workspace Configuration

All files are pre-configured with:

```
Workspace URL: https://e2-demo-west.cloud.databricks.com/
Token: YOUR_DATABRICKS_TOKEN
Backend App: datagraph-api
Frontend App: datagraph-frontend
```

---

## 📝 Configuration Details

### `databricks-app-api.yml`

```yaml
name: datagraph-api
display_name: "DataGraph - SQL Dependency Extraction API"

app:
  command: "uvicorn api.main:app --host 0.0.0.0 --port 8000"
  port: 8000
  runtime: python:3.10
  requirements: api/requirements.txt
  
  env:
    - DATABRICKS_HOST: "https://e2-demo-west.cloud.databricks.com"
    - DATABRICKS_TOKEN: "{{secrets.app-scope.databricks-token}}"
    - LLAMA_8B_ENDPOINT: "{{secrets.app-scope.llama-8b-endpoint}}"
    - LLAMA_70B_ENDPOINT: "{{secrets.app-scope.llama-70b-endpoint}}"
    - CLAUDE_SONNET_4_ENDPOINT: "{{secrets.app-scope.claude-endpoint}}"
    - LOCAL_DATA_PATH: "/Volumes/partner_demo_catalog/ai_extraction_demo/training_data/sql_sources"
    - LOCAL_RESULTS_PATH: "/Volumes/partner_demo_catalog/ai_extraction_demo/test_results"

resources:
  memory: "4Gi"
  cpu: "2"
```

### `databricks-app-frontend.yml`

```yaml
name: datagraph-frontend
display_name: "DataGraph - SQL Dependency Extraction UI"

app:
  command: "npm run start"
  port: 3000
  runtime: nodejs:18
  working_directory: frontend
  
  env:
    # Updated during deployment with actual API URL
    - NEXT_PUBLIC_API_URL: "https://e2-demo-west.cloud.databricks.com/apps/datagraph-api"

resources:
  memory: "2Gi"
  cpu: "1"
```

---

## 🔧 Code Updates

### Updated Files

| File | Changes | Reason |
|------|---------|--------|
| **`api/main.py`** | Added CORS for workspace domain | Allow frontend to call API |
| **`README.md`** | Added deployment scripts section | Quick access to deployment |

### CORS Configuration

`api/main.py` now includes:

```python
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",  # Local development
        "https://e2-demo-west.cloud.databricks.com",  # Production
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
```

---

## 🚀 Deployment Workflow

### First Time Deployment

```bash
# 1. Setup secrets (one-time)
./setup-secrets.sh

# 2. Deploy both apps
./deploy-all.sh
```

### Update API Only

```bash
./deploy-api.sh
```

### Update Frontend Only

```bash
./deploy-frontend.sh
```

---

## 📊 What Gets Deployed

### Backend API (datagraph-api)

**Includes:**
- `api/main.py` - FastAPI application
- `api/sql_extractor.py` - Extraction logic
- `api/backfill_complexity.py` - Utility script
- `api/requirements.txt` - Python dependencies

**Deployed to:**
- App name: `datagraph-api`
- Runtime: Python 3.10
- Resources: 4Gi RAM, 2 CPU
- Port: 8000

**Expected URL:**
```
https://e2-demo-west.cloud.databricks.com/apps/datagraph-api
```

### Frontend UI (datagraph-frontend)

**Includes:**
- `frontend/app/` - Next.js pages
- `frontend/components/` - React components
- `frontend/.next/` - Production build (generated)
- `frontend/package.json` - Node dependencies

**Deployed to:**
- App name: `datagraph-frontend`
- Runtime: Node.js 18
- Resources: 2Gi RAM, 1 CPU
- Port: 3000

**Expected URL:**
```
https://e2-demo-west.cloud.databricks.com/apps/datagraph-frontend
```

---

## 🔐 Secrets Configuration

### Secret Scope: `app-scope`

| Secret Name | Purpose | Set By |
|-------------|---------|--------|
| `databricks-token` | Databricks authentication | `setup-secrets.sh` (auto) |
| `llama-8b-endpoint` | Llama 8B model URL | `setup-secrets.sh` (manual) |
| `llama-70b-endpoint` | Llama 70B model URL | `setup-secrets.sh` (manual) |
| `claude-endpoint` | Claude Sonnet 4 URL | `setup-secrets.sh` (manual) |

**View secrets:**
```bash
databricks secrets list --scope app-scope
```

---

## ✅ Verification Steps

### After Deployment

1. **Check API:**
   ```bash
   curl https://e2-demo-west.cloud.databricks.com/apps/datagraph-api/api/health
   ```

2. **Check Frontend:**
   - Open: https://e2-demo-west.cloud.databricks.com/apps/datagraph-frontend
   - Verify: Page loads

3. **Check Connection:**
   - Navigate to "Extract & Process"
   - Check: Model endpoints load (API call successful)

4. **View Logs:**
   ```bash
   databricks apps logs datagraph-api --follow
   databricks apps logs datagraph-frontend --follow
   ```

---

## 📦 File Checklist

Before deployment, verify these files exist:

- [ ] `databricks-app-api.yml`
- [ ] `databricks-app-frontend.yml`
- [ ] `setup-secrets.sh` (executable)
- [ ] `deploy-api.sh` (executable)
- [ ] `deploy-frontend.sh` (executable)
- [ ] `deploy-all.sh` (executable)
- [ ] `api/requirements.txt`
- [ ] `frontend/package.json`
- [ ] `QUICKSTART.md`
- [ ] `DEPLOYMENT_GUIDE.md`

All files are present and configured! ✅

---

## 💡 Quick Commands Reference

```bash
# Deploy everything
./deploy-all.sh

# Deploy API only
./deploy-api.sh

# Deploy frontend only
./deploy-frontend.sh

# Setup/update secrets
./setup-secrets.sh

# Check API status
databricks apps get datagraph-api

# Check frontend status
databricks apps get datagraph-frontend

# View API logs
databricks apps logs datagraph-api --follow

# View frontend logs
databricks apps logs datagraph-frontend --follow

# Test API health
curl https://e2-demo-west.cloud.databricks.com/apps/datagraph-api/api/health
```

---

## 🎯 Next Steps

1. **Read:** [QUICKSTART.md](QUICKSTART.md) for 15-minute deployment
2. **Deploy:** Run `./deploy-all.sh`
3. **Verify:** Test both apps are running
4. **Use:** Start extracting SQL dependencies!

---

**All deployment files are ready to use!** 🚀

**Workspace:** https://e2-demo-west.cloud.databricks.com/  
**Last Updated:** November 2024

