# Git-Based Deployment Setup

## ✅ What You've Done

You've successfully synced your code to Databricks Workspace using Git! Your code is now at:

```
/Workspace/Users/suneel.sunkara@databricks.com/databricks_apps/data-model-extraction-finetuner
```

## 🚀 How to Deploy

### Quick Start

```bash
# 1. Make sure apps are created in Databricks UI first
# Go to: https://e2-demo-west.cloud.databricks.com/
# Apps → Create App → Name: datagraph-api
# Apps → Create App → Name: datagraph-frontend

# 2. Run the deployment script
./deploy-all.sh
```

The scripts will now:
- ✅ Deploy from your Workspace Git folder
- ✅ No need to upload code manually
- ✅ Use the configured Workspace path

---

## 📂 Workspace Path Configuration

The deployment scripts are configured to use:

```
/Workspace/Users/suneel.sunkara@databricks.com/databricks_apps/data-model-extraction-finetuner
```

### Change the Path (Optional)

If your Git sync location is different:

1. **Edit `.env` file:**
   ```bash
   # Add or update this line
   DATABRICKS_WORKSPACE_PATH=/Workspace/Users/your@email.com/your-path
   ```

2. **Or edit the deployment scripts directly:**
   - `deploy-api.sh` line 131
   - `deploy-frontend.sh` line 177

---

## 🔄 Deployment Workflow

### When You Make Code Changes:

```bash
# 1. Make changes locally
# ... edit your files ...

# 2. Commit and push to Git
git add .
git commit -m "Your changes"
git push origin main

# 3. Wait for Databricks to sync (usually automatic)
# Check in UI: Workspace → Your repo → Git status

# 4. Deploy to Databricks Apps
./deploy-all.sh
```

### First Time Deployment:

```bash
# 1. Setup token (if not done)
cp env.template .env
nano .env  # Add DATABRICKS_TOKEN

# 2. Setup secrets (if not done)
./setup-secrets.sh

# 3. Create apps in UI
# https://e2-demo-west.cloud.databricks.com/
# Apps → Create App (for both api and frontend)

# 4. Deploy
./deploy-all.sh
```

---

## 📋 Prerequisites Checklist

Before deploying, ensure:

- ✅ Code is synced to Databricks Workspace (via Git)
- ✅ `.env` file has `DATABRICKS_TOKEN`
- ✅ Databricks secrets are configured (`./setup-secrets.sh`)
- ✅ Apps are created in Databricks UI:
  - `datagraph-api`
  - `datagraph-frontend`

---

## 🔍 Verify Git Sync

To check if your code is properly synced:

1. **In Databricks UI:**
   - Navigate to: Workspace → Users → suneel.sunkara@databricks.com → databricks_apps → data-model-extraction-finetuner
   - You should see all your folders: `api/`, `frontend/`, `docs/`, etc.

2. **Check Git status:**
   - Look for the Git branch icon next to your folder
   - It should show "main" branch

---

## 🎯 What Changed in Deployment Scripts

The scripts now use Databricks Workspace paths instead of local paths:

### Before:
```bash
databricks apps deploy "$APP_NAME" --source-code-path .
# ❌ This tried to use local directory (doesn't work)
```

### After:
```bash
WORKSPACE_CODE_PATH="/Workspace/Users/suneel.sunkara@databricks.com/databricks_apps/data-model-extraction-finetuner"
databricks apps deploy "$APP_NAME" --source-code-path "$WORKSPACE_CODE_PATH"
# ✅ This uses Workspace path (works!)
```

### Files Updated:
- ✅ `deploy-api.sh` - Line 131
- ✅ `deploy-frontend.sh` - Line 177
- ✅ `env.template` - Added `DATABRICKS_WORKSPACE_PATH` variable

---

## 💡 Benefits of Git-Based Deployment

1. **Version Control**
   - Track all changes
   - Easy rollbacks
   - Collaboration support

2. **No Manual Uploads**
   - Push to Git → Auto-sync to Databricks
   - No need to upload files manually

3. **Consistent Deployments**
   - Same code in Git, Workspace, and Apps
   - No sync issues

4. **CI/CD Ready**
   - Can add automated deployments
   - GitHub Actions, GitLab CI, etc.

---

## 🚨 Troubleshooting

### Error: "Source code path must be a valid workspace path"

**Solution:**
- Verify code is synced to Workspace (check UI)
- Verify path in script matches actual Workspace location
- Check `.env` file has correct `DATABRICKS_WORKSPACE_PATH`

### Error: "App not found"

**Solution:**
- Create apps in Databricks UI first:
  - Apps → Create App → `datagraph-api`
  - Apps → Create App → `datagraph-frontend`

### Git Sync Not Working

**Solution:**
- Check Git credentials in Databricks
- Settings → Developer → Git Integration
- Ensure you have access to the repository

---

## 📝 Next Steps

1. **Run Setup (if not done):**
   ```bash
   ./setup-secrets.sh
   ```

2. **Create Apps in UI:**
   - https://e2-demo-west.cloud.databricks.com/
   - Apps → Create App (2 times)

3. **Deploy:**
   ```bash
   ./deploy-all.sh
   ```

4. **Access Your Apps:**
   - API: `https://e2-demo-west.cloud.databricks.com/apps/datagraph-api`
   - Frontend: `https://e2-demo-west.cloud.databricks.com/apps/datagraph-frontend`

---

**Last Updated:** November 3, 2025
**Workspace Path:** `/Workspace/Users/suneel.sunkara@databricks.com/databricks_apps/data-model-extraction-finetuner`

