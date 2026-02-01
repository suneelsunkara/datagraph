# DataGraph - Quick Start Guide

**Get DataGraph deployed to Databricks in 15 minutes**

---

## ⚡ Your Workspace

- **URL:** https://e2-demo-west.cloud.databricks.com/
- **Backend App:** `datagraph-api`
- **Frontend App:** `datagraph-frontend`
- **Code Location:** `/Workspace/Users/suneel.sunkara@databricks.com/databricks_apps/data-model-extraction-finetuner`

---

## 📂 Step 0: Verify Git Sync (1 minute)

**Your code should be synced to Databricks Workspace via Git.**

**To verify:**
1. Go to: https://e2-demo-west.cloud.databricks.com/
2. Navigate: Workspace → Users → suneel.sunkara@databricks.com → databricks_apps
3. Look for: `data-model-extraction-finetuner` with Git branch indicator

✅ **If you see your code there, you're ready!**

**Need help with Git sync?** See [GIT_DEPLOYMENT_SETUP.md](GIT_DEPLOYMENT_SETUP.md)

---

## 🔐 Step 1: Configure Token (2 minutes)

**IMPORTANT:** Set up your Databricks token first (one-time setup)

```bash
# Copy the template
cp env.template .env

# Edit .env and add your Databricks token
# Get token from: Databricks UI → Settings → Developer → Access Tokens
nano .env
```

Update the line:
```
DATABRICKS_TOKEN=your-databricks-token-here
```

**Done!** All scripts will now use this token automatically.

**See [SECURITY_SETUP.md](SECURITY_SETUP.md) for detailed instructions.**

---

## 🚀 Deploy in 3 Steps

### Step 2: Setup Secrets (5 minutes)

```bash
./setup-secrets.sh
```

**You'll need:**
- Model endpoint URLs (from Databricks → Serving → Endpoints)

The script will store your token and prompt for endpoint URLs.

---

### Step 3: Create Apps in Databricks UI (2 minutes)

Before deploying, create the app containers in Databricks:

1. **Go to:** https://e2-demo-west.cloud.databricks.com/
2. **Click:** Apps → Create App
3. **Create API App:**
   - Name: `datagraph-api`
   - Click Create (don't configure yet, deployment will handle it)
4. **Create Frontend App:**
   - Name: `datagraph-frontend`
   - Click Create

---

### Step 4: Deploy Both Apps (5 minutes)

```bash
./deploy-all.sh
```

**What happens:**
- Deploys API from Workspace Git folder
- Gets API URL
- Deploys Frontend with API configuration
- Returns both app URLs

**Or deploy separately:**
```bash
./deploy-api.sh      # Deploy API first
./deploy-frontend.sh # Then deploy frontend
```

---

## ✅ Verify Deployment

### Test API

```bash
# Replace with your actual API URL from Step 2
curl https://e2-demo-west.cloud.databricks.com/apps/datagraph-api/api/health
```

Expected: `{"status":"healthy",...}`

### Test Frontend

1. Open the frontend URL from Step 3 in your browser
2. You should see the DataGraph landing page
3. Navigate to "Extract & Process"
4. Try uploading a sample SQL file

---

## 🐛 If Something Goes Wrong

### Frontend Can't Connect to API

**Symptom:** "Failed to fetch" errors

**Fix:**
1. Edit `api/main.py`
2. Update CORS configuration:
   ```python
   allow_origins=[
       "http://localhost:3000",
       "https://e2-demo-west.cloud.databricks.com"
   ]
   ```
3. Redeploy: `./deploy-api.sh`

### Check Logs

**API logs:**
```bash
databricks apps logs datagraph-api --follow
```

**Frontend logs:**
```bash
databricks apps logs datagraph-frontend --follow
```

### Check Status

```bash
databricks apps get datagraph-api
databricks apps get datagraph-frontend
```

---

## 🔄 One-Command Deployment

Instead of running steps individually, deploy everything at once:

```bash
./deploy-all.sh
```

This will:
1. Check prerequisites
2. Setup secrets (if needed)
3. Deploy backend API
4. Deploy frontend UI
5. Show you both app URLs

---

## 📚 Need More Details?

- **[GIT_DEPLOYMENT_SETUP.md](GIT_DEPLOYMENT_SETUP.md)** - Git-based deployment guide (current method)
- **[DATABRICKS_APPS_DEPLOYMENT_METHODS.md](DATABRICKS_APPS_DEPLOYMENT_METHODS.md)** - All deployment options
- **[DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md)** - Complete deployment instructions
- **[README.md](README.md)** - Full project documentation

---

## 💡 Quick Commands

```bash
# Full deployment
./deploy-all.sh

# Update API only
./deploy-api.sh

# Update frontend only
./deploy-frontend.sh

# View API logs
databricks apps logs datagraph-api --follow

# View frontend logs
databricks apps logs datagraph-frontend --follow

# Check API health
curl https://e2-demo-west.cloud.databricks.com/apps/datagraph-api/api/health
```

---

**Next:** After deployment, test the extraction workflow and run batch tests!

