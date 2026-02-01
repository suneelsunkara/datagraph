# Databricks CLI Compatibility Note

## 🔧 CLI Command Updated

The deployment scripts have been updated to use the correct Databricks Apps CLI syntax.

---

## ⚠️ If You See Errors

If you encounter errors like:
```
Error: unknown flag: --definition
Error: unknown command "apps create"
```

This means your Databricks CLI version may not support Databricks Apps commands yet.

---

## ✅ Solutions

### Option 1: Update Databricks CLI (Recommended)

```bash
# Update to latest version
pip install --upgrade databricks-cli

# Or if using the newer unified CLI
curl -fsSL https://raw.githubusercontent.com/databricks/setup-cli/main/install.sh | sh

# Verify installation
databricks --version
```

### Option 2: Check Your Databricks CLI Version

```bash
# Check which CLI you have
databricks --version

# You need Databricks CLI v0.200.0+ or the unified Databricks CLI
```

### Option 3: Deploy via Databricks UI (Alternative)

If CLI doesn't work, you can deploy manually via the web UI:

#### For API App:

1. Go to: https://e2-demo-west.cloud.databricks.com/
2. Click: **Apps** in left sidebar
3. Click: **Create App**
4. Fill in:
   - **Name:** `datagraph-api`
   - **Display Name:** DataGraph - SQL Dependency Extraction API
   - **Runtime:** Python 3.10
   - **Command:** `uvicorn api.main:app --host 0.0.0.0 --port 8000`
   - **Port:** 8000
   - **Working Directory:** Leave empty or `.`
5. Click: **Source** tab
   - Upload your project code or connect to Git repository
6. Click: **Environment** tab
   - Add environment variables from `databricks-app-api.yml`
7. Click: **Resources** tab
   - Memory: 4Gi
   - CPU: 2
8. Click: **Create**

#### For Frontend App:

1. Same steps as above, but with:
   - **Name:** `datagraph-frontend`
   - **Runtime:** Node.js 18
   - **Command:** `npm run start`
   - **Port:** 3000
   - **Working Directory:** `frontend`
   - Environment variables from `databricks-app-frontend.yml`
   - **Authentication:** Enable OAuth
   - Memory: 2Gi, CPU: 1

---

## 🔍 Checking If Apps Are Deployed

```bash
# List all apps
databricks apps list

# Get specific app details
databricks apps get datagraph-api
databricks apps get datagraph-frontend

# View logs
databricks apps logs datagraph-api --follow
databricks apps logs datagraph-frontend --follow
```

---

## 💡 Alternative: Use Databricks Asset Bundles (DABs)

If Databricks Apps commands don't work, you might need to use Databricks Asset Bundles instead:

### 1. Install Databricks CLI (Unified)

```bash
curl -fsSL https://raw.githubusercontent.com/databricks/setup-cli/main/install.sh | sh
```

### 2. Initialize Bundle

```bash
databricks bundle init
```

### 3. Configure and Deploy

Follow the prompts to configure your bundle, then deploy with:

```bash
databricks bundle deploy
```

---

## 📞 Getting Help

### Check Databricks CLI Documentation

- **Apps Documentation:** https://docs.databricks.com/en/dev-tools/databricks-apps/
- **CLI Documentation:** https://docs.databricks.com/en/dev-tools/cli/
- **Asset Bundles:** https://docs.databricks.com/en/dev-tools/bundles/

### Contact Databricks Support

If CLI issues persist:
1. Check your workspace version supports Databricks Apps
2. Verify your Databricks account has Apps enabled
3. Contact Databricks support with:
   - Workspace URL: https://e2-demo-west.cloud.databricks.com/
   - CLI version: `databricks --version`
   - Error message screenshots

---

## 🔄 What the Scripts Try to Do

The deployment scripts now use this approach:

```bash
# Try to create app (first deployment)
databricks apps create "$APP_NAME" --definition "$CONFIG_FILE" 2>/dev/null || \
# If app exists, update it instead
databricks apps update "$APP_NAME" --definition "$CONFIG_FILE"
```

This should work with:
- ✅ Databricks CLI v0.200.0+
- ✅ Unified Databricks CLI
- ✅ Workspaces with Apps enabled

---

## ✅ Expected Working Output

When scripts work correctly, you should see:

```bash
./deploy-api.sh

========================================
DataGraph API Deployment Script
========================================

✅ Using DATABRICKS_TOKEN from environment

🚀 Deploying API to Databricks Apps...

Creating app 'datagraph-api'...
✅ API Deployment Successful!

API URL: https://e2-demo-west.cloud.databricks.com/apps/datagraph-api
```

---

## 🆘 Still Having Issues?

If the CLI commands still don't work:

1. **Verify Databricks Apps is available:**
   - Check in UI: https://e2-demo-west.cloud.databricks.com/
   - Look for "Apps" in left sidebar
   - If not visible, your workspace may not have Apps enabled

2. **Use UI deployment:**
   - Follow Option 3 above (Deploy via UI)
   - This always works regardless of CLI version

3. **Contact me:**
   - Share the exact error message
   - Share `databricks --version` output
   - I can provide alternative deployment methods

---

**Last Updated:** November 2024

