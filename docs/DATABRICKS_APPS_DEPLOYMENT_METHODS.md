# Databricks Apps - Deployment Methods

## ⚠️ Important Discovery

The Databricks Apps CLI **does not** deploy from local filesystem. The `--source-code-path` flag expects a **Databricks Workspace path** (like `/Workspace/Users/...` or `/Repos/...`), not a local directory.

---

## 🎯 Recommended Deployment Method: Git Integration

### Option 1: Deploy via Git Repository (Best for Production)

#### Step 1: Push Code to Git

```bash
# Initialize git (if not already)
git init

# Add files
git add .
git commit -m "Initial DataGraph deployment"

# Push to your Git provider (GitHub, GitLab, Azure DevOps, etc.)
git remote add origin <your-git-repo-url>
git push -u origin main
```

#### Step 2: Connect Databricks to Git

1. **In Databricks UI:**
   - Settings → Developer → Git Integration
   - Add your Git provider credentials

#### Step 3: Create Apps with Git Source

1. **Go to:** https://e2-demo-west.cloud.databricks.com/
2. **Click:** Apps → Create App

**For API App:**
```yaml
Name: datagraph-api
Source Type: Git
Repository: <your-git-repo-url>
Branch: main
Path: /  (root of repo)
Config File: databricks-app-api.yml
```

**For Frontend App:**
```yaml
Name: datagraph-frontend
Source Type: Git
Repository: <your-git-repo-url>
Branch: main
Path: /  (root of repo)
Config File: databricks-app-frontend.yml
```

#### Step 4: Updates via Git

```bash
# Make changes locally
git add .
git commit -m "Update application"
git push

# Databricks auto-deploys on git push (if configured)
# Or manually trigger redeploy in UI: Apps → Your App → Deploy
```

**Benefits:**
- ✅ Version control
- ✅ CI/CD integration
- ✅ Easy rollbacks
- ✅ Automatic deployments

---

## 🔧 Option 2: Upload to Databricks Workspace

If you don't want to use Git, upload code to Databricks Workspace first:

### Step 1: Upload Code via CLI

```bash
# Create workspace directory
databricks workspace mkdirs /Users/<your-email>/datagraph

# Upload entire project
databricks workspace import-dir . /Users/<your-email>/datagraph --overwrite
```

### Step 2: Deploy from Workspace Path

```bash
# Now deploy using workspace path
databricks apps deploy datagraph-api \
  --source-code-path /Users/<your-email>/datagraph

databricks apps deploy datagraph-frontend \
  --source-code-path /Users/<your-email>/datagraph
```

### Step 3: For Updates

```bash
# Re-upload code
databricks workspace import-dir . /Users/<your-email>/datagraph --overwrite

# Redeploy
databricks apps deploy datagraph-api \
  --source-code-path /Users/<your-email>/datagraph
```

**Drawbacks:**
- ⚠️ Manual upload each time
- ⚠️ No version control
- ⚠️ More tedious workflow

---

## 🖥️ Option 3: Deploy Entirely via UI (Easiest for Testing)

### Step 1: Create API App via UI

1. **Go to:** https://e2-demo-west.cloud.databricks.com/
2. **Click:** Apps → Create App
3. **Configure:**
   - **Name:** `datagraph-api`
   - **Display Name:** DataGraph - SQL Dependency Extraction API
   
4. **Source Tab:**
   - Click **Upload Files**
   - Upload your project files (you can zip them first)
   - Or connect Git repository
   
5. **Configuration Tab:**
   - **Runtime:** Python 3.10
   - **Command:** `uvicorn api.main:app --host 0.0.0.0 --port 8000`
   - **Port:** 8000
   - **Working Directory:** `.` (or empty)
   
6. **Environment Tab:**
   Add these environment variables:
   ```
   DATABRICKS_HOST=https://e2-demo-west.cloud.databricks.com
   DATABRICKS_TOKEN={{secrets.app-scope.databricks-token}}
   LLAMA_8B_ENDPOINT={{secrets.app-scope.llama-8b-endpoint}}
   LLAMA_70B_ENDPOINT={{secrets.app-scope.llama-70b-endpoint}}
   CLAUDE_SONNET_4_ENDPOINT={{secrets.app-scope.claude-endpoint}}
   LOCAL_DATA_PATH=/Volumes/partner_demo_catalog/ai_extraction_demo/training_data/sql_sources
   LOCAL_RESULTS_PATH=/Volumes/partner_demo_catalog/ai_extraction_demo/test_results
   ```
   
7. **Resources Tab:**
   - Memory: 4Gi
   - CPU: 2
   
8. **Click:** Create and Deploy

### Step 2: Create Frontend App via UI

Same steps with these differences:
- **Name:** `datagraph-frontend`
- **Runtime:** Node.js 18
- **Command:** `npm run start`
- **Port:** 3000
- **Working Directory:** `frontend`
- **Environment:**
  ```
  NEXT_PUBLIC_API_URL=https://e2-demo-west.cloud.databricks.com/apps/datagraph-api
  ```
- **Authentication:**
  - Enable OAuth
  - Scopes: sql, all-apis
- **Resources:**
  - Memory: 2Gi
  - CPU: 1

**Benefits:**
- ✅ No CLI needed
- ✅ Visual interface
- ✅ Good for testing

**Drawbacks:**
- ⚠️ Manual process
- ⚠️ Updates require re-uploading

---

## 🎯 My Recommendation

### For Your Situation:

**Use Option 3 (UI Deployment) for now because:**
1. ✅ Quickest to get working
2. ✅ No CLI compatibility issues
3. ✅ Easy to test and iterate
4. ✅ Can switch to Git later

**Then migrate to Option 1 (Git) for production:**
1. Push code to Git
2. Configure apps to pull from Git
3. Enable auto-deploy on push

---

## 📝 Updated Quick Start

### Recommended Workflow:

```bash
# 1. Token setup (already done ✅)
# .env file with DATABRICKS_TOKEN

# 2. Setup secrets (already done or run)
./setup-secrets.sh

# 3. Deploy via UI (do this now 👇)
```

**Deploy via Databricks UI:**

1. Go to: https://e2-demo-west.cloud.databricks.com/
2. Apps → Create App
3. Create `datagraph-api`:
   - Upload your code (zip project folder first)
   - Configure as shown above
4. Create `datagraph-frontend`:
   - Upload your code
   - Configure as shown above
5. Done! ✅

---

## 🔄 Comparison

| Method | Ease | Updates | CI/CD | Best For |
|--------|------|---------|-------|----------|
| **Git** | Medium | Easy | Yes ✅ | Production |
| **Workspace Upload** | Easy | Manual | No | Quick tests |
| **UI Upload** | Easiest | Manual | No | First deployment |

---

## 💡 Why CLI Deployment Doesn't Work

The error you're seeing:
```
Error: Source code path: . must be a valid workspace path.
```

Means:
- ❌ CLI doesn't deploy from local filesystem
- ✅ CLI expects code already in Databricks
- ✅ Must use `/Workspace/...` or `/Repos/...` path

**So our deployment scripts need a different approach.**

---

## ✅ What to Do Next

**Option A: Quick (UI Deployment)**
1. Zip your project folder
2. Go to Databricks UI
3. Create both apps via UI
4. Upload zip file as source
5. Configure and deploy

**Option B: Professional (Git Integration)**
1. Push code to Git repository
2. Connect Databricks to Git
3. Create apps pointing to Git repo
4. Future updates: just git push

**I recommend Option A for now to get working quickly!**

---

**Last Updated:** November 2024

