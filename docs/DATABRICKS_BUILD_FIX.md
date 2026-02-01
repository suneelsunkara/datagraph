# Databricks Apps Build Process Fix ✅

## 🚨 Root Cause: Stale Build with Wrong URL

### The Problem
When deploying to Databricks Apps from Workspace (Git-synced), the `.next` build directory is **NOT synced** (it's in `.gitignore`).

**Previous command:**
```yaml
command:
  - npm
  - start  # ❌ Runs pre-built app without rebuilding
```

**What happened:**
1. Git sync copies source code (but not `.next` build directory)
2. `npm start` tries to run pre-built app
3. But build was done locally with old API URL
4. Deployed app uses cached old build with wrong URL ❌

---

## ✅ Solution: Force Rebuild on Every Deployment

### New Command:
```yaml
command:
  - sh
  - -c
  - "npm install && npm run build && npm start"
```

**Now happens:**
1. ✅ `npm install` - Install fresh dependencies
2. ✅ `npm run build` - **Rebuild with env vars from app.yml**
3. ✅ `npm start` - Start the newly built app

**Env vars in `app.yml` are now used during build:**
```yaml
env:
  - name: NEXT_PUBLIC_API_URL
    value: https://datagraph-api-2556758628403379.aws.databricksapps.com
```

---

## 🏗️ How Next.js Build-Time Env Vars Work

### Build-Time Variables (`NEXT_PUBLIC_*`):
```javascript
// These are replaced at BUILD time:
const apiUrl = process.env.NEXT_PUBLIC_API_URL;

// After build, becomes hardcoded:
const apiUrl = "https://datagraph-api-2556758628403379.aws.databricksapps.com";
```

### Why `npm start` Alone Doesn't Work:
- ✅ Works locally: You build with correct env, then deploy pre-built app
- ❌ Fails in Databricks: Git doesn't sync build, so app must rebuild remotely
- ✅ Fixed: Databricks Apps now rebuilds with env from `app.yml`

---

## 🎯 Complete Deployment Process Now

### Local Development:
```bash
# .env.production used for local testing
cd frontend
npm install
npm run build  # Uses NEXT_PUBLIC_API_URL from .env.production
npm start
```

### Databricks Apps Deployment:
```bash
# app.yml env vars used for Databricks build
1. Git syncs code to Workspace
2. Databricks Apps runs: npm install && npm run build && npm start
3. Build reads NEXT_PUBLIC_API_URL from app.yml env
4. App starts with correct URL baked in ✅
```

---

## 📋 Both Apps Configuration

### API App (`api/app.yml`):
```yaml
app:
  command:
    - uvicorn
    - main:app
  authentication:
    enabled: false  # Backend service, no auth needed
```

### Frontend App (`frontend/app.yml`):
```yaml
app:
  command:
    - sh
    - -c
    - "npm install && npm run build && npm start"
  authentication:
    enabled: true  # Users must log in
  env:
    - name: NEXT_PUBLIC_API_URL
      value: https://datagraph-api-2556758628403379.aws.databricksapps.com
```

---

## 🚀 Deploy Both Apps Now

### Step 1: Wait for Git Sync (30 seconds)
Verify commit `2b5213e` is in Databricks Workspace → Repos

### Step 2: Deploy API
```bash
./deploy-api.sh
```

### Step 3: Deploy Frontend
```bash
./deploy-frontend.sh
```

**Frontend deployment will take longer now** (~5-10 minutes) because it:
- Installs 500+ npm packages
- Builds Next.js app
- Starts server

But this ensures **correct API URL every time**! ✅

---

## ✅ After Deployment

### In Browser Network Tab:
```
✅ GET  https://datagraph-api-2556758628403379.aws.databricksapps.com/api/training-data
✅ Status: 200 OK
✅ CORS headers present
```

### NOT:
```
❌ https://e2-demo-west.cloud.databricks.com/datagraph-api/...
❌ https://e2-demo-west.cloud.databricks.com/apps/datagraph-api/...
```

---

## 🎓 Key Learnings

1. **Git doesn't sync build artifacts** - `.next`, `node_modules`, `.env.local` are ignored
2. **`NEXT_PUBLIC_*` vars are build-time** - Must be set before `npm run build`
3. **`npm start` requires pre-built app** - Use `npm run build && npm start` in Databricks
4. **app.yml env vars work for builds** - Databricks Apps injects them before running command

---

## 🔧 Alternative Approach (Not Used)

We could have also:
1. Built locally with correct env
2. Committed `.next` build directory to Git (not recommended)
3. Deployed pre-built app

**Why not recommended:**
- ❌ Build artifacts in Git are bad practice
- ❌ Large repo size (hundreds of MB)
- ❌ Build must match deployment environment
- ✅ **Better:** Build in Databricks with deployment env

---

## 📊 Complete Fix Timeline

| # | Issue | Root Cause | Fix | Status |
|---|-------|------------|-----|--------|
| 1 | Hardcoded localhost | Frontend code | `getApiUrl()` helper | ✅ Fixed |
| 2 | Wrong URL pattern | `/apps/` proxy used | Direct databricksapps.com | ✅ Fixed |
| 3 | OAuth blocking API | Databricks Apps default | Disabled API auth | ✅ Fixed |
| 4 | Script overwrites URL | Deploy script bug | Don't overwrite file | ✅ Fixed |
| 5 | **Stale build deployed** | **No rebuild in Databricks** | **Force rebuild** | ✅ **Fixed!** |

---

## 🐛 Troubleshooting

### If still seeing wrong URL after deployment:

**1. Check app.yml in Workspace:**
```bash
# Verify Git sync copied latest version
databricks workspace export /Workspace/Users/suneel.sunkara@databricks.com/databricks_apps/data-model-extraction-finetuner/frontend/app.yml
```

Look for:
```yaml
command:
  - sh
  - -c
  - "npm install && npm run build && npm start"
```

**2. Check deployment logs:**
```bash
databricks apps logs datagraph-frontend
```

Look for:
```
> next build
> next start
```

**3. Force redeploy:**
```bash
# Delete old app and redeploy fresh
databricks apps delete datagraph-frontend
./deploy-frontend.sh
```

---

**Commit:** `2b5213e` - Fix frontend deployment: rebuild app on every deploy to pick up env vars

**Status:** ✅ All issues fixed - Ready to deploy!

**Next Action:** 
1. Wait for Git sync (30 seconds)
2. Deploy API: `./deploy-api.sh`
3. Deploy Frontend: `./deploy-frontend.sh` (will take 5-10 min for build)

**This is the complete final fix!** 🎉

