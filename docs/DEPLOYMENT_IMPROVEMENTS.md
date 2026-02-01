# Deployment Script Improvements ✅

## Problem

The `deploy-frontend.sh` script was prompting for the API URL **every single deployment**, which was:
- Annoying and repetitive
- Error-prone (typos in URL)
- Slowed down the deployment workflow

---

## ✅ Solution: Smart Defaults

### 1. **Added API_URL to Environment Configuration**

**`env.template` (and your `.env`):**
```bash
# Databricks Apps URLs (frontend will call the backend API)
# Default: https://<workspace>/apps/<app-name>
API_URL=https://e2-demo-west.cloud.databricks.com/apps/datagraph-api
```

### 2. **Updated `deploy-frontend.sh` to Use Defaults**

**Before:**
```bash
# Prompted EVERY time:
read -p "Enter the API URL: " API_URL
```

**After:**
```bash
# Smart default based on workspace URL:
DEFAULT_API_URL="$WORKSPACE_URL/apps/datagraph-api"
API_URL="${API_URL:-$DEFAULT_API_URL}"
```

**Priority Order:**
1. Uses `API_URL` from `.env` file (if set)
2. Falls back to `$WORKSPACE_URL/apps/datagraph-api`
3. Displays the URL during deployment (no prompt)

---

## 🎯 What You See Now

When you run `./deploy-frontend.sh`:

```bash
📋 Configuration:
   Workspace: https://e2-demo-west.cloud.databricks.com
   App Name: datagraph-frontend
   API URL: https://e2-demo-west.cloud.databricks.com/apps/datagraph-api  ← Shown automatically!
   Config: frontend/app.yml (in Databricks Workspace)

💡 Tip: To change API URL, set API_URL in .env file

🔧 Configuring frontend environment...
   Using API URL: https://e2-demo-west.cloud.databricks.com/apps/datagraph-api
```

**No prompt!** ✅

---

## 🔧 How to Override (if needed)

### Option 1: Update `.env` File
```bash
# Edit .env
API_URL=https://my-custom-workspace.databricks.com/apps/my-api
```

### Option 2: Set Environment Variable
```bash
export API_URL=https://my-custom-workspace.databricks.com/apps/my-api
./deploy-frontend.sh
```

### Option 3: One-time Override
```bash
API_URL=https://dev.databricks.com/apps/dev-api ./deploy-frontend.sh
```

---

## 📋 Complete `.env` Template

Your `.env` file should now have:

```bash
# Databricks Configuration
DATABRICKS_HOST=https://e2-demo-west.cloud.databricks.com
DATABRICKS_TOKEN=your-token-here
DATABRICKS_WORKSPACE_PATH=/Workspace/Users/suneel.sunkara@databricks.com/databricks_apps/data-model-extraction-finetuner

# API URL (frontend → backend communication)
API_URL=https://e2-demo-west.cloud.databricks.com/apps/datagraph-api

# Model Endpoints (optional - set via setup-secrets.sh)
LLAMA_8B_ENDPOINT=https://your-endpoint-url
LLAMA_70B_ENDPOINT=https://your-endpoint-url
CLAUDE_SONNET_4_ENDPOINT=https://your-endpoint-url
```

---

## ✅ Benefits

1. **Faster Deployments** - No manual input required
2. **Fewer Errors** - No typos in URLs
3. **Better DevOps** - Works in CI/CD pipelines
4. **Transparent** - Shows what URL is being used
5. **Flexible** - Easy to override when needed

---

## 🚀 Deploy Now!

```bash
# Just run - no prompts!
./deploy-all.sh
```

**The script will:**
- ✅ Load `API_URL` from `.env`
- ✅ Display the configuration
- ✅ Build and deploy without prompting

---

## Related Files
- `env.template` - Template with API_URL
- `deploy-frontend.sh` - Updated to use default
- `frontend/lib/api-config.ts` - Frontend uses NEXT_PUBLIC_API_URL

---

**Status:** ✅ Complete - Deployment is now streamlined and automated!

