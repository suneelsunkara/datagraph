# Deployment Script Fix ✅

## 🚨 Problem Found

The `deploy-frontend.sh` script was **overwriting** `frontend/.env.production` on every deployment with the **wrong API URL**:

```bash
# Line 32 - Wrong default:
DEFAULT_API_URL="$WORKSPACE_URL/apps/datagraph-api"  # ❌ /apps/ proxy path

# Line 107 - Overwrites .env.production:
echo "NEXT_PUBLIC_API_URL=$API_URL" > frontend/.env.production  # ❌ Overwrites committed file
```

**Result:** Even though we committed the correct URL to Git, the deployment script kept changing it back to the wrong one!

---

## ✅ Fix Applied

### 1. Updated Default API URL
```bash
# Use direct databricksapps.com URL, NOT /apps/ proxy
DEFAULT_API_URL="https://datagraph-api-2556758628403379.aws.databricksapps.com"
```

### 2. Stop Overwriting `.env.production`
```bash
# Now respects committed .env.production file
if [ -f "frontend/.env.production" ]; then
    COMMITTED_API_URL=$(grep NEXT_PUBLIC_API_URL frontend/.env.production | cut -d'=' -f2)
    echo "   Using API URL from .env.production: $COMMITTED_API_URL"
else
    # Only create if missing
    echo "NEXT_PUBLIC_API_URL=$API_URL" > frontend/.env.production
fi
```

### 3. Updated `.env.production`
```bash
NEXT_PUBLIC_API_URL=https://datagraph-api-2556758628403379.aws.databricksapps.com
```

---

## 🎯 Why This Matters

### Before Fix:
```
1. Git has correct URL in .env.production
2. Run ./deploy-frontend.sh
3. Script overwrites .env.production with wrong URL  ❌
4. Frontend builds with wrong URL
5. CORS errors!
```

### After Fix:
```
1. Git has correct URL in .env.production
2. Run ./deploy-frontend.sh
3. Script uses committed .env.production  ✅
4. Frontend builds with correct URL
5. Everything works!
```

---

## 🚀 Next Steps

### 1. Wait for Git Sync (30 seconds)
Verify commit `79d6ff0` is synced to Databricks Workspace

### 2. Deploy Both Apps
```bash
# Deploy API first (with authentication disabled)
./deploy-api.sh

# Then deploy Frontend (with correct API URL)
./deploy-frontend.sh
```

---

## ✅ Expected Result

After deployment:

### Frontend will call correct URL:
```
✅ https://datagraph-api-2556758628403379.aws.databricksapps.com/api/training-data
```

### NOT the wrong URL:
```
❌ https://e2-demo-west.cloud.databricks.com/apps/datagraph-api/api/training-data
```

### In Browser:
- ✅ No CORS errors
- ✅ Training data loads
- ✅ All features work

---

## 📊 All Fixes Summary

| Issue | Root Cause | Fix | Status |
|-------|------------|-----|--------|
| Hardcoded localhost | Frontend code | Used `getApiUrl()` helper | ✅ Fixed |
| Wrong API URL | Wrong URL pattern | Direct databricksapps.com URL | ✅ Fixed |
| CORS blocked | OAuth redirects | Disabled API authentication | ✅ Fixed |
| **Deploy script overwrites URL** | **Script bug** | **Don't overwrite .env.production** | ✅ **Fixed!** |

---

## 🎓 Key Learnings

1. **Build-time variables are permanent** - Once Next.js builds, `NEXT_PUBLIC_*` vars are baked in
2. **Deploy scripts can break committed files** - Always check if deployment scripts modify source files
3. **Git commits aren't always deployed** - If scripts modify files after checkout, Git version doesn't matter

---

## 🔍 How to Verify

### Check deployed frontend API URL:
1. Open frontend in browser
2. Open DevTools → Console
3. Run:
```javascript
// Check what API URL is baked into the build
fetch('/_next/static/chunks/app/layout.js')
  .then(r => r.text())
  .then(t => console.log(t.includes('databricksapps.com') ? '✅ Correct URL' : '❌ Wrong URL'))
```

Or simply check Network tab:
```
✅ Should see: datagraph-api-2556758628403379.aws.databricksapps.com
❌ Should NOT see: e2-demo-west.cloud.databricks.com/apps/
```

---

**Commit:** `79d6ff0` - Fix deploy script: stop overwriting .env.production, use correct API URL

**Status:** ✅ Fixed - Ready to deploy!

**Next Action:** Deploy both apps after Git sync (30 seconds)

