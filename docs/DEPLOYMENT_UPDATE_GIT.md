# Deployment Scripts Updated for Git-Based Deployment

## ✅ What Was Changed

Updated deployment scripts to use **Databricks Workspace path** (Git-synced code) instead of local filesystem.

---

## 📝 Files Modified

### 1. `deploy-api.sh`
**Line 131:** Now deploys from Workspace path
```bash
WORKSPACE_CODE_PATH="${DATABRICKS_WORKSPACE_PATH:-/Workspace/Users/suneel.sunkara@databricks.com/databricks_apps/data-model-extraction-finetuner}"
databricks apps deploy "$APP_NAME" --source-code-path "$WORKSPACE_CODE_PATH"
```

### 2. `deploy-frontend.sh`
**Line 177:** Now deploys from Workspace path
```bash
WORKSPACE_CODE_PATH="${DATABRICKS_WORKSPACE_PATH:-/Workspace/Users/suneel.sunkara@databricks.com/databricks_apps/data-model-extraction-finetuner}"
databricks apps deploy "$APP_NAME" --source-code-path "$WORKSPACE_CODE_PATH"
```

### 3. `env.template`
**Line 14-17:** Added workspace path configuration
```bash
# Databricks Workspace Code Path (for Git-synced deployments)
DATABRICKS_WORKSPACE_PATH=/Workspace/Users/suneel.sunkara@databricks.com/databricks_apps/data-model-extraction-finetuner
```

### 4. `QUICKSTART.md`
- Added Step 0: Verify Git Sync
- Added Step 3: Create Apps in UI
- Updated deployment instructions for Git-based workflow
- Added link to Git deployment guide

---

## 🎯 How It Works Now

### Before (❌ Didn't Work):
```bash
databricks apps deploy datagraph-api --source-code-path .
# Error: Source code path must be a valid workspace path
```

### After (✅ Works):
```bash
# Code is in: /Workspace/Users/.../databricks_apps/data-model-extraction-finetuner
databricks apps deploy datagraph-api \
  --source-code-path /Workspace/Users/suneel.sunkara@databricks.com/databricks_apps/data-model-extraction-finetuner
```

---

## 🚀 Your Deployment Workflow

### 1. Code Changes → Git Push
```bash
# Make changes locally
git add .
git commit -m "Your changes"
git push origin main

# Databricks auto-syncs (or sync manually in UI)
```

### 2. Deploy to Databricks Apps
```bash
# Deploy both apps
./deploy-all.sh

# Or individually
./deploy-api.sh
./deploy-frontend.sh
```

---

## 📂 Workspace Path Configuration

### Default Path (hardcoded in scripts):
```
/Workspace/Users/suneel.sunkara@databricks.com/databricks_apps/data-model-extraction-finetuner
```

### Override in `.env` (optional):
```bash
DATABRICKS_WORKSPACE_PATH=/Workspace/Users/your@email.com/your-path
```

Scripts will:
1. Check `.env` for `DATABRICKS_WORKSPACE_PATH`
2. Fall back to default if not found
3. Display the path being used during deployment

---

## 🆕 New Documentation

### Created:
1. **[GIT_DEPLOYMENT_SETUP.md](GIT_DEPLOYMENT_SETUP.md)**
   - Complete Git-based deployment guide
   - Workflow instructions
   - Troubleshooting tips

2. **[DATABRICKS_APPS_DEPLOYMENT_METHODS.md](DATABRICKS_APPS_DEPLOYMENT_METHODS.md)**
   - All deployment options (Git, UI, Workspace Upload)
   - Comparison and recommendations
   - Why CLI can't deploy from local filesystem

### Updated:
1. **[QUICKSTART.md](QUICKSTART.md)**
   - Added Git sync verification step
   - Added app creation step
   - Updated deployment instructions

2. **[env.template](env.template)**
   - Added `DATABRICKS_WORKSPACE_PATH` variable

---

## ✅ Prerequisites Checklist

Before running `./deploy-all.sh`:

- ✅ Code synced to Databricks Workspace via Git
  - Location: `/Workspace/Users/suneel.sunkara@databricks.com/databricks_apps/data-model-extraction-finetuner`
  
- ✅ `.env` file configured
  ```bash
  DATABRICKS_TOKEN=dapi...
  ```

- ✅ Secrets configured
  ```bash
  ./setup-secrets.sh
  ```

- ✅ Apps created in Databricks UI
  - `datagraph-api`
  - `datagraph-frontend`

---

## 🔍 Verify Git Sync

**Check in Databricks UI:**
1. Navigate to: Workspace → Users → suneel.sunkara@databricks.com → databricks_apps
2. Look for: `data-model-extraction-finetuner` folder
3. Verify: Git branch indicator (shows "main" or your branch)
4. Check: All folders present (`api/`, `frontend/`, `docs/`, etc.)

**Or use CLI:**
```bash
databricks workspace ls /Workspace/Users/suneel.sunkara@databricks.com/databricks_apps/data-model-extraction-finetuner
```

---

## 🎯 Next Steps

### Ready to Deploy:

```bash
# 1. Verify your .env
cat .env | grep DATABRICKS_TOKEN

# 2. Setup secrets (if not done)
./setup-secrets.sh

# 3. Create apps in UI
# https://e2-demo-west.cloud.databricks.com/ → Apps → Create App (2x)

# 4. Deploy!
./deploy-all.sh
```

### After Deployment:

**Check API:**
```bash
curl https://e2-demo-west.cloud.databricks.com/apps/datagraph-api/api/health
```

**Check Frontend:**
- Open: https://e2-demo-west.cloud.databricks.com/apps/datagraph-frontend
- Test: Extract & Process page

---

## 💡 Key Improvements

1. **No More Local Deployment Errors**
   - ✅ Uses Git-synced code in Workspace
   - ✅ Correct CLI syntax for Databricks Apps

2. **Configurable Workspace Path**
   - ✅ Can override via `.env`
   - ✅ Displays path during deployment

3. **Better Documentation**
   - ✅ Clear Git workflow guide
   - ✅ Updated quick start
   - ✅ Troubleshooting tips

4. **Version Control Benefits**
   - ✅ Track all changes
   - ✅ Easy rollbacks
   - ✅ Team collaboration ready

---

## 🚨 Remember

**The deployment scripts now require:**
1. Code to be in Databricks Workspace (via Git sync)
2. Apps to be created in UI first
3. Correct Workspace path configured

**You cannot deploy from local filesystem with Databricks Apps CLI!**

---

**Last Updated:** November 3, 2025  
**Your Workspace:** https://e2-demo-west.cloud.databricks.com/  
**Code Location:** `/Workspace/Users/suneel.sunkara@databricks.com/databricks_apps/data-model-extraction-finetuner`

