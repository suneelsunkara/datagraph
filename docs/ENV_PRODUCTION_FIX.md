# .env.production Fix - NEXT_PUBLIC_ Variables Need Build-Time Configuration ✅

## 🎯 The Problem

Frontend was deployed but still trying to connect to `localhost:8000`:

```
Access to fetch at 'http://localhost:8000/api/training-data' 
from origin 'https://datagraph-frontend-2556758628403379.aws.databricksapps.com' 
has been blocked by CORS policy
```

**Root Cause:**  
Next.js `NEXT_PUBLIC_` environment variables are baked into the JavaScript bundle **at BUILD time**, not runtime. Setting them in `app.yml` only makes them available at runtime, which is too late!

---

## ✅ Solution

### 1. Created `.env.production` File
Added a committed production environment file:

**`frontend/.env.production`:**
```bash
# Production environment variables for Next.js
# These are baked into the build at compile time

NEXT_PUBLIC_API_URL=https://e2-demo-west.cloud.databricks.com/apps/datagraph-api
```

### 2. Updated `.gitignore`
Allowed `.env.production` to be committed (it contains no secrets):

```gitignore
.env*
# But allow .env.production since it contains non-secret build-time config
!.env.production
```

---

## 🔧 How Next.js Environment Variables Work

### Build-Time vs Runtime

| Variable Type | When Available | Example |
|--------------|----------------|---------|
| `NEXT_PUBLIC_*` | **Build time** | `NEXT_PUBLIC_API_URL` |
| Regular env vars | Runtime (server only) | `API_SECRET_KEY` |

### The Problem with Databricks Apps

```yaml
# app.yml - Sets env at RUNTIME
app:
  env:
    - name: NEXT_PUBLIC_API_URL        # ❌ Too late!
      value: https://...                # Build already happened
```

### The Solution

```bash
# .env.production - Available at BUILD time
NEXT_PUBLIC_API_URL=https://...        # ✅ Baked into bundle
```

---

## 📋 Build Process

### Before (Broken)
1. ❌ Build runs: `npm run build`
2. ❌ `NEXT_PUBLIC_API_URL` not found → defaults to `localhost:8000`
3. ❌ App deployed with wrong URL baked in
4. ❌ CORS errors in production

### After (Fixed)
1. ✅ Next.js reads `.env.production`
2. ✅ `NEXT_PUBLIC_API_URL` = production API
3. ✅ Build creates bundle with correct URL
4. ✅ Frontend connects to production API

---

## 🔒 Security Note

**Why is it safe to commit `.env.production`?**

- ✅ Contains only **public** URLs (API endpoints)
- ✅ No secrets, tokens, or passwords
- ✅ Frontend code is public anyway (sent to browsers)
- ✅ Users can inspect network requests and see the URL

**What should NOT be committed:**
- ❌ `.env.local` (local dev secrets)
- ❌ `.env` (personal tokens)
- ❌ Backend secrets (Databricks tokens, API keys)

---

## 🚀 Deploy Now!

```bash
# Commit the changes
git add frontend/.env.production frontend/.gitignore
git commit -m "Add .env.production for build-time API URL configuration"
git push

# Wait for Git sync, then redeploy
./deploy-all.sh
```

**What will happen:**
1. Next.js build reads `.env.production`
2. `NEXT_PUBLIC_API_URL` gets baked into the JavaScript bundle
3. Frontend connects to `https://e2-demo-west.cloud.databricks.com/apps/datagraph-api`
4. No more CORS errors!

---

## 🔍 Verify After Deployment

### Check in Browser Console
```javascript
// Should print the production API URL, not localhost
console.log(process.env.NEXT_PUBLIC_API_URL)
```

### Check Network Tab
- Open DevTools → Network
- Refresh page
- Look for API calls → should go to `https://e2-demo-west.cloud.databricks.com/apps/datagraph-api`
- NOT `localhost:8000`

---

## 📁 Related Files

- `frontend/.env.production` - Production build config (committed)
- `frontend/.gitignore` - Updated to allow `.env.production`
- `frontend/lib/api-config.ts` - Reads `NEXT_PUBLIC_API_URL`
- `frontend/app.yml` - Runtime config (still has env var for consistency)

---

## 🎓 Key Takeaway

**For Next.js in Databricks Apps:**
- Use `.env.production` for `NEXT_PUBLIC_*` variables (build-time)
- Use `app.yml` for server-side runtime variables
- Commit `.env.production` (no secrets!)
- Keep `.env.local` in `.gitignore` (secrets!)

---

**Status:** ✅ FIXED - Frontend will now connect to production API after rebuild/redeploy!

**Commits:**
- Updated `.gitignore` to allow `.env.production`
- Created `frontend/.env.production` with production API URL

