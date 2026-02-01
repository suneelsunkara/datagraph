# Two-App Deployment Guide for Databricks

## Overview

This guide covers deploying the SQL Dependency Extraction system as **two separate Databricks Apps**:
1. **Backend API** (FastAPI)
2. **Frontend UI** (Next.js)

This is the **recommended approach** for production deployment.

---

## Why Two Apps?

### Benefits

✅ **Simpler Configuration**: Each app has single runtime and clear responsibilities  
✅ **Independent Scaling**: Scale API and UI independently based on demand  
✅ **Easier Debugging**: Isolated logs and metrics per service  
✅ **Better Resource Management**: Allocate resources specifically for each service  
✅ **Independent Deployments**: Update API without redeploying UI (and vice versa)  
✅ **More Reliable**: One service failing doesn't bring down the other

### Comparison

| Aspect | Two Apps | Single Multi-Service App |
|--------|----------|--------------------------|
| Configuration | ✅ Simple | ⚠️ Complex |
| Scaling | ✅ Independent | ❌ Coupled |
| Debugging | ✅ Easy | ⚠️ Harder |
| Deployment | ✅ Independent | ❌ All-or-nothing |
| Resource Usage | ✅ Optimized | ⚠️ May waste resources |
| Cost | ~Same | ~Same |

---

## Architecture

```
┌─────────────────────────────────────────────────┐
│         Databricks App 1: Frontend              │
│  ┌──────────────────────────────────────────┐   │
│  │         Next.js Application              │   │
│  │  (Port 3000, Node.js 18 runtime)        │   │
│  └──────────────────────────────────────────┘   │
│    Public URL: https://workspace/.../app1       │
└─────────────────────┬───────────────────────────┘
                      │ HTTP Requests
                      ↓
┌─────────────────────────────────────────────────┐
│         Databricks App 2: Backend API           │
│  ┌──────────────────────────────────────────┐   │
│  │         FastAPI Application              │   │
│  │  (Port 8000, Python 3.10 runtime)       │   │
│  └──────────────────────────────────────────┘   │
│    Public URL: https://workspace/.../app2       │
└─────────────────────┬───────────────────────────┘
                      │ API Calls
                      ↓
┌─────────────────────────────────────────────────┐
│      Databricks Model Serving Endpoints         │
│  ┌─────────┐  ┌─────────┐  ┌──────────────┐   │
│  │Llama 8B │  │Llama 70B│  │Claude Sonnet│   │
│  └─────────┘  └─────────┘  └──────────────┘   │
└─────────────────────────────────────────────────┘
```

---

## Deployment Steps

### Step 1: Deploy Backend API (First)

#### 1.1 Create API Configuration

Create `databricks-app-api.yml`:

```yaml
name: sql-extractor-api
display_name: "SQL Dependency Extractor - API"

app:
  command: "uvicorn api.main:app --host 0.0.0.0 --port 8000"
  port: 8000
  runtime: python:3.10
  requirements: api/requirements.txt
  
  env:
    - DATABRICKS_HOST: "{{workspace.host}}"
    - DATABRICKS_TOKEN: "{{secrets.app-scope.databricks-token}}"
    - LLAMA_8B_ENDPOINT: "{{secrets.app-scope.llama-8b-endpoint}}"
    - LLAMA_70B_ENDPOINT: "{{secrets.app-scope.llama-70b-endpoint}}"
    - CLAUDE_SONNET_4_ENDPOINT: "{{secrets.app-scope.claude-endpoint}}"
    - LOCAL_DATA_PATH: "/Volumes/partner_demo_catalog/ai_extraction_demo/training_data/sql_sources"
    - LOCAL_RESULTS_PATH: "/Volumes/partner_demo_catalog/ai_extraction_demo/test_results"

resources:
  memory: "4Gi"
  cpu: "2"

networking:
  ingress:
    enabled: true
    path: "/"
    port: 8000
```

#### 1.2 Deploy API

```bash
# Deploy backend API
databricks apps deploy sql-extractor-api \
  --source-path . \
  --config databricks-app-api.yml
```

#### 1.3 Get API URL

After deployment completes:
```bash
# Via CLI
databricks apps get sql-extractor-api

# Or find in UI
# Apps → sql-extractor-api → Copy URL
```

**Example API URL:**
```
https://your-workspace.cloud.databricks.com/apps/sql-extractor-api-abc123
```

#### 1.4 Test API

```bash
# Test health endpoint
curl https://your-workspace.cloud.databricks.com/apps/sql-extractor-api-abc123/api/health

# Expected response
{"status":"healthy","version":"1.0.0","timestamp":"2024-11-03T..."}
```

---

### Step 2: Deploy Frontend UI (Second)

#### 2.1 Update Frontend Configuration

Edit `frontend/.env.production`:

```bash
# Use the actual API URL from Step 1.3
NEXT_PUBLIC_API_URL=https://your-workspace.cloud.databricks.com/apps/sql-extractor-api-abc123
```

#### 2.2 Build Frontend

```bash
cd frontend

# Install dependencies
npm install

# Build with production API URL
npm run build
```

This creates an optimized production build in `.next/` with the correct API URL baked in.

#### 2.3 Create Frontend Configuration

Create `databricks-app-frontend.yml`:

```yaml
name: sql-extractor-frontend
display_name: "SQL Dependency Extractor - UI"

app:
  command: "npm run start"
  port: 3000
  runtime: nodejs:18
  working_directory: frontend
  
  env:
    - NEXT_PUBLIC_API_URL: "https://your-workspace.cloud.databricks.com/apps/sql-extractor-api-abc123"

resources:
  memory: "2Gi"
  cpu: "1"

networking:
  ingress:
    enabled: true
    path: "/"
    port: 3000
```

#### 2.4 Deploy Frontend

```bash
# Deploy frontend
databricks apps deploy sql-extractor-frontend \
  --source-path . \
  --config databricks-app-frontend.yml
```

#### 2.5 Get Frontend URL

```bash
# Via CLI
databricks apps get sql-extractor-frontend

# Or find in UI
# Apps → sql-extractor-frontend → Copy URL
```

**Example Frontend URL:**
```
https://your-workspace.cloud.databricks.com/apps/sql-extractor-frontend-xyz789
```

---

### Step 3: Configure CORS (Important!)

The API needs to allow requests from the frontend domain.

#### 3.1 Update API CORS Configuration

Edit `api/main.py`:

```python
from fastapi.middleware.cors import CORSMiddleware

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",  # Local development
        "https://your-workspace.cloud.databricks.com",  # Production (Databricks Apps)
        # Or be more specific:
        # "https://your-workspace.cloud.databricks.com/apps/sql-extractor-frontend-xyz789"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
```

#### 3.2 Redeploy API

```bash
# After updating CORS, redeploy API
databricks apps deploy sql-extractor-api \
  --source-path . \
  --config databricks-app-api.yml
```

---

### Step 4: Verification

#### 4.1 Test Frontend

1. Open frontend URL in browser
2. Verify: Landing page loads
3. Check: Navigation works

#### 4.2 Test API Connection

1. Navigate to "Extract & Process" page
2. Check: Model endpoints load (API call successful)
3. Upload: Test SQL file
4. Verify: Extraction works end-to-end

#### 4.3 Test Batch Testing

1. Navigate to "Run Tests" page
2. Select: 1 model, 5 samples
3. Click: Run Tests
4. Verify: Real-time progress updates
5. Check: Results display correctly

---

## Resource Allocation Recommendations

### Backend API

**Minimum (Development):**
- Memory: 4Gi
- CPU: 2 cores

**Recommended (Production):**
- Memory: 8Gi
- CPU: 4 cores
- Enable auto-scaling: 2-4 replicas for high traffic

**Why more resources:**
- Model API calls can be memory-intensive
- Handles batch testing (100+ concurrent requests)
- Streaming responses need buffer space

### Frontend UI

**Minimum (Development):**
- Memory: 2Gi
- CPU: 1 core

**Recommended (Production):**
- Memory: 4Gi
- CPU: 2 cores
- Enable auto-scaling: 2-3 replicas for high traffic

**Why less resources:**
- Static rendering (Next.js)
- Minimal server-side processing
- Most work happens in browser

---

## Cost Estimation

### Monthly Costs (Moderate Usage)

**Backend API App:**
- Resources: 8Gi memory, 4 CPU, 24/7 runtime
- Estimated: $150-250/month
- Model API calls: Variable based on usage

**Frontend UI App:**
- Resources: 4Gi memory, 2 CPU, 24/7 runtime
- Estimated: $75-125/month

**Total Hosting:** ~$225-375/month

**Plus Model API usage:**
- 1,000 schemas/month with Llama 8B: ~$26
- 1,000 schemas/month with Claude: ~$780

**Total System Cost:** ~$250-1,150/month depending on model choice and volume

---

## Updating Deployments

### Update API Only

```bash
# Make changes to API code
# No need to touch frontend

# Redeploy API
databricks apps deploy sql-extractor-api \
  --source-path . \
  --config databricks-app-api.yml

# Frontend continues running unchanged
```

### Update Frontend Only

```bash
# Make changes to frontend code
cd frontend
npm run build

# Redeploy frontend
databricks apps deploy sql-extractor-frontend \
  --source-path . \
  --config databricks-app-frontend.yml

# API continues running unchanged
```

### Update Both

Deploy them sequentially:
1. Update API first (if API changes)
2. Update frontend second (if needed)

---

## Monitoring

### Backend API Monitoring

```bash
# View API logs
databricks apps logs sql-extractor-api --follow

# Check metrics in UI
Apps → sql-extractor-api → Metrics
```

**Key Metrics:**
- Request latency (target: <10s)
- Error rate (target: <5%)
- Memory usage (target: <80%)
- Model API call failures

### Frontend UI Monitoring

```bash
# View frontend logs
databricks apps logs sql-extractor-frontend --follow

# Check metrics in UI
Apps → sql-extractor-frontend → Metrics
```

**Key Metrics:**
- Page load time (target: <3s)
- API connection errors
- Memory usage (target: <70%)

---

## Troubleshooting

### Frontend Can't Connect to API

**Symptoms:**
- "Failed to fetch" errors
- Empty data displays
- Network errors in browser console

**Solutions:**

1. **Check API URL in frontend:**
   ```bash
   # Verify .env.production
   cat frontend/.env.production
   ```

2. **Check CORS configuration:**
   - Verify frontend domain is in `allow_origins`
   - Check API logs for CORS errors

3. **Test API directly:**
   ```bash
   curl https://.../apps/sql-extractor-api-abc123/api/health
   ```

4. **Check browser console:**
   - Open DevTools → Network tab
   - Look for failed API requests
   - Check error messages

### API Performance Issues

**Symptoms:**
- Slow responses (>30s)
- Timeouts
- High memory usage

**Solutions:**

1. **Increase resources:**
   ```yaml
   resources:
     memory: "8Gi"  # Up from 4Gi
     cpu: "4"       # Up from 2
   ```

2. **Enable caching** (future enhancement)

3. **Use faster models** for simple schemas:
   - Llama 8B instead of Claude for small schemas

### Frontend Build Issues

**Symptoms:**
- Build fails during deployment
- "Module not found" errors

**Solutions:**

1. **Test build locally first:**
   ```bash
   cd frontend
   rm -rf .next node_modules
   npm install
   npm run build
   ```

2. **Check Node.js version:**
   - Requires Node.js 18+
   - Update `databricks-app-frontend.yml` if needed

3. **Verify dependencies:**
   ```bash
   npm audit fix
   ```

---

## Security Considerations

### API Security

1. **Use secrets** for all tokens and endpoints
2. **Restrict CORS** to specific frontend domain (not wildcard)
3. **Enable request rate limiting** (if available)
4. **Monitor for suspicious activity**

### Frontend Security

1. **Never expose API keys** in frontend code
2. **Use HTTPS** for all requests (Databricks Apps default)
3. **Sanitize user inputs** before sending to API
4. **Implement CSP headers** (Content Security Policy)

---

## Rollback Strategy

### If Deployment Fails

**Backend API:**
```bash
# Redeploy previous version
databricks apps deploy sql-extractor-api \
  --source-path . \
  --config databricks-app-api.yml \
  --version previous
```

**Frontend:**
```bash
# Rebuild with previous code
git checkout previous-commit
cd frontend
npm run build

# Redeploy
databricks apps deploy sql-extractor-frontend \
  --source-path . \
  --config databricks-app-frontend.yml
```

---

## Checklist: Two-App Deployment

### Pre-Deployment
- [ ] Unity Catalog volumes created
- [ ] Model endpoints deployed and tested
- [ ] Training data uploaded
- [ ] Secrets configured

### Backend API Deployment
- [ ] Create `databricks-app-api.yml`
- [ ] Deploy API app
- [ ] Get and record API URL
- [ ] Test API health endpoint
- [ ] Configure CORS with frontend domain

### Frontend Deployment
- [ ] Update `frontend/.env.production` with API URL
- [ ] Build frontend (`npm run build`)
- [ ] Create `databricks-app-frontend.yml`
- [ ] Deploy frontend app
- [ ] Get and record frontend URL

### Verification
- [ ] Frontend loads in browser
- [ ] Frontend can call API
- [ ] Extraction workflow works end-to-end
- [ ] Batch testing works
- [ ] Check logs for both apps

### Post-Deployment
- [ ] Document both app URLs
- [ ] Set up monitoring and alerts
- [ ] Create runbook for updates
- [ ] Test rollback procedure

---

## Alternative: Single App with Proxy

If you **must** use a single app, you can use the API as a proxy for frontend static files:

```python
# In api/main.py
from fastapi.staticfiles import StaticFiles

# Serve Next.js build
app.mount("/", StaticFiles(directory="frontend/.next", html=True), name="frontend")
```

But this is **not recommended** because:
- ❌ More complex configuration
- ❌ Frontend changes require API redeploy
- ❌ Harder to scale independently
- ❌ Mixed logs (API + frontend)

---

**Recommendation:** Stick with **two separate apps** for production! 🎯

---

**Last Updated:** November 2024

