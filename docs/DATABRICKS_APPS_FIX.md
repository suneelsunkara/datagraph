# Databricks Apps Configuration - Fixed! ✅

## 🎯 The Problem

Databricks Apps looks for a file specifically named `app.yml` (not `databricks-app-api.yml`) at the **root of the source code path**.

Since we have TWO apps (API + Frontend) in the same Git repo, we can't have two files both named `app.yml` at the root.

## ✅ The Solution

**Put each app's `app.yml` in its own subdirectory:**

```
project/
├── api/
│   ├── app.yml          ← API configuration
│   ├── main.py
│   └── requirements.txt
├── frontend/
│   ├── app.yml          ← Frontend configuration
│   ├── package.json
│   └── ...
```

**Then point each Databricks App to its respective subdirectory.**

---

## 📝 New File Structure

### API: `api/app.yml`

```yaml
name: datagraph-api

command:
  - uvicorn
  - main:app              # Note: "main:app" not "api.main:app" (we're already in api/)
env:
  - name: DATABRICKS_HOST
    value: https://e2-demo-west.cloud.databricks.com
  - name: DATABRICKS_TOKEN
    value: "{{secrets/app-scope/databricks-token}}"
  - name: LLAMA_8B_ENDPOINT
    value: "{{secrets/app-scope/llama-8b-endpoint}}"
  # ... etc
```

**Key Point:** Command is `main:app` because when source path is `/path/to/api/`, the file is just `main.py`.

### Frontend: `frontend/app.yml`

```yaml
name: datagraph-frontend

command:
  - npm
  - start
env:
  - name: NEXT_PUBLIC_API_URL
    value: https://e2-demo-west.cloud.databricks.com/apps/datagraph-api
```

---

## 🚀 Deployment

### Updated Deployment Paths:

**API Deployment:**
```bash
# Source path points to api/ subdirectory
databricks apps deploy datagraph-api \
  --source-code-path /Workspace/Users/.../data-model-extraction-finetuner/api
```

**Frontend Deployment:**
```bash
# Source path points to frontend/ subdirectory
databricks apps deploy datagraph-frontend \
  --source-code-path /Workspace/Users/.../data-model-extraction-finetuner/frontend
```

### Scripts Updated:

- ✅ `deploy-api.sh` → Now deploys from `$WORKSPACE_CODE_PATH/api`
- ✅ `deploy-frontend.sh` → Now deploys from `$WORKSPACE_CODE_PATH/frontend`

---

## 🎯 How to Deploy Now

### 1. Wait for Git Sync (or Pull in UI)

Check that the new structure is synced to Databricks Workspace:
- `...data-model-extraction-finetuner/api/app.yml` exists
- `...data-model-extraction-finetuner/frontend/app.yml` exists

### 2. Run Deployment

```bash
./deploy-all.sh
```

Or individually:
```bash
./deploy-api.sh
./deploy-frontend.sh
```

---

## ✅ What's Fixed

1. **Correct Filename** ✅
   - Was: `databricks-app-api.yml`
   - Now: `api/app.yml`

2. **Correct Command** ✅
   - No hardcoded ports/hosts
   - Simple command format: `["uvicorn", "main:app"]`

3. **Correct Source Paths** ✅
   - API deploys from `/api` subdirectory
   - Frontend deploys from `/frontend` subdirectory

4. **Minimal Configuration** ✅
   - No `port`, `runtime`, `requirements`, `resources`, `networking`
   - Databricks handles these automatically

5. **Proper Secrets Syntax** ✅
   - Using `{{secrets/scope/key}}` format
   - Not hardcoding credentials

---

## 📋 Checklist Before Deployment

- ✅ Code pushed to Git
- ✅ Git synced to Databricks Workspace
- ✅ `api/app.yml` exists in Workspace
- ✅ `frontend/app.yml` exists in Workspace
- ✅ Secrets configured (`./setup-secrets.sh`)
- ✅ Apps created in Databricks UI (datagraph-api, datagraph-frontend)
- ✅ `.env` file has DATABRICKS_TOKEN

---

## 🎉 Ready to Deploy!

Now when you run `./deploy-all.sh`:

1. API will deploy from `...data-model-extraction-finetuner/api/`
   - Finds `app.yml` ✅
   - Runs `uvicorn main:app` ✅
   - Loads environment variables ✅

2. Frontend will deploy from `...data-model-extraction-finetuner/frontend/`
   - Finds `app.yml` ✅
   - Runs `npm start` ✅
   - Loads API URL ✅

---

**Last Updated:** November 3, 2025  
**Status:** ✅ Fixed and Ready to Deploy

