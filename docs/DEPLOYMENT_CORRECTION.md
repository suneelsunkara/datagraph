# Databricks Apps Deployment Correction

## ✅ Fixed CLI Syntax

The deployment scripts have been updated with the **correct** Databricks Apps CLI syntax.

---

## 🔧 Correct Command

```bash
databricks apps deploy APP_NAME --source-code-path .
```

**What this does:**
- Deploys your application code to Databricks Apps
- `APP_NAME` is the name of your app (`datagraph-api` or `datagraph-frontend`)
- `--source-code-path .` tells it to upload code from current directory
- Databricks Apps reads configuration from `databricks-app-api.yml` or `databricks-app-frontend.yml`

---

## ⚠️ Important: App Must Exist First

The `databricks apps deploy` command requires the app to already exist in your workspace.

### Two Options:

### Option 1: Create App via UI First (Recommended for First Time)

**For API App:**
1. Go to: https://e2-demo-west.cloud.databricks.com/
2. Click: **Apps** → **Create App**
3. Configure:
   - **Name:** `datagraph-api`
   - **Source:** Upload code or connect Git
   - Leave other settings as default for now
4. Click: **Create**

**For Frontend App:**
1. Same steps with:
   - **Name:** `datagraph-frontend`
   - **Source:** Upload code or connect Git

**Then run deployment scripts:**
```bash
./deploy-api.sh      # Updates existing app
./deploy-frontend.sh  # Updates existing app
```

### Option 2: Create App via CLI

```bash
# For API
databricks apps create datagraph-api \
  --json @databricks-app-api.yml

# For Frontend  
databricks apps create datagraph-frontend \
  --json @databricks-app-frontend.yml
```

Then deploy:
```bash
./deploy-api.sh
./deploy-frontend.sh
```

---

## 📋 Complete Deployment Workflow

### First Time Setup:

```bash
# Step 1: Configure token
cp env.template .env
nano .env  # Add DATABRICKS_TOKEN

# Step 2: Setup Databricks secrets
./setup-secrets.sh  # Add model endpoint URLs

# Step 3: Create apps via UI
# Go to Databricks UI and create empty apps:
# - datagraph-api
# - datagraph-frontend

# Step 4: Deploy code
./deploy-api.sh
./deploy-frontend.sh
```

### Subsequent Updates:

```bash
# Just deploy - apps already exist
./deploy-api.sh
./deploy-frontend.sh
```

---

## 🎯 What Each File Does

| File | Purpose | Used By |
|------|---------|---------|
| `databricks-app-api.yml` | API configuration | Databricks Apps (auto-loaded) |
| `databricks-app-frontend.yml` | Frontend configuration | Databricks Apps (auto-loaded) |
| `deploy-api.sh` | Deploys API code | You run this |
| `deploy-frontend.sh` | Deploys frontend code | You run this |
| `.env` | Your token | All deployment scripts |

---

## ✅ Expected Output

When running `./deploy-api.sh`:

```bash
🚀 Deploying API to Databricks Apps...
Note: First deployment may take 5-10 minutes...

Uploading source code...
Building application...
Deploying to Databricks Apps...

✅ API Deployment Successful!
API URL: https://e2-demo-west.cloud.databricks.com/apps/datagraph-api
```

---

## 🐛 If You Get Errors

### "App not found"

**Error:**
```
Error: app 'datagraph-api' not found
```

**Solution:** Create the app first via UI (Option 1 above)

### "Permission denied"

**Error:**
```
Error: permission denied
```

**Solution:** 
1. Verify your token has appropriate permissions
2. Check you're a workspace admin or have Apps permissions

### "Invalid configuration"

**Error:**
```
Error: invalid app configuration
```

**Solution:**
1. Check `databricks-app-api.yml` syntax
2. Verify all required fields are present

---

## 📝 Checking App Status

```bash
# List all apps
databricks apps list

# Get app details
databricks apps get datagraph-api

# View deployment status
databricks apps get datagraph-api --output json | grep status

# View logs
databricks apps logs datagraph-api --follow
```

---

## 🔄 Updated vs Original

**What changed:**

| Aspect | Before (Wrong) | After (Correct) |
|--------|---------------|----------------|
| Command | `databricks apps deploy --config` | `databricks apps deploy --source-code-path` |
| Flags | `--source-path`, `--config` | `--source-code-path` |
| Approach | Direct deploy | App must exist first |

---

## 💡 Quick Reference

**Deploy API:**
```bash
./deploy-api.sh
# Runs: databricks apps deploy datagraph-api --source-code-path .
```

**Deploy Frontend:**
```bash
./deploy-frontend.sh  
# Runs: databricks apps deploy datagraph-frontend --source-code-path .
```

**Check Status:**
```bash
databricks apps get datagraph-api
databricks apps get datagraph-frontend
```

**View Logs:**
```bash
databricks apps logs datagraph-api --follow
databricks apps logs datagraph-frontend --follow
```

---

## ✅ Try It Now

```bash
# If apps don't exist yet, create them via UI first
# Then run:

./deploy-api.sh
```

This should now work correctly!

---

**Last Updated:** November 2024  
**Status:** ✅ CLI Syntax Fixed

