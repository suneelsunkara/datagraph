# Databricks Apps Deployment Checklist

This is a quick-reference checklist for deploying the SQL Dependency Extraction application to Databricks Apps.

**Deployment Strategy:** 2 Separate Apps (Recommended)
- App 1: Backend API (FastAPI)
- App 2: Frontend UI (Next.js)

**For detailed instructions, see:**
- [DATABRICKS_TWO_APPS_DEPLOYMENT.md](DATABRICKS_TWO_APPS_DEPLOYMENT.md) - **Recommended approach**
- [DATABRICKS_DEPLOYMENT.md](DATABRICKS_DEPLOYMENT.md) - Alternative single-app approach

---

## ✅ Pre-Deployment Activities

### 1. Unity Catalog Setup

- [ ] **Create Catalog**
  ```sql
  CREATE CATALOG IF NOT EXISTS partner_demo_catalog;
  ```

- [ ] **Create Schema**
  ```sql
  CREATE SCHEMA IF NOT EXISTS partner_demo_catalog.ai_extraction_demo;
  ```

- [ ] **Create Volumes**
  ```sql
  CREATE VOLUME IF NOT EXISTS partner_demo_catalog.ai_extraction_demo.training_data;
  CREATE VOLUME IF NOT EXISTS partner_demo_catalog.ai_extraction_demo.test_results;
  CREATE VOLUME IF NOT EXISTS partner_demo_catalog.ai_extraction_demo.app_assets;
  ```

- [ ] **Verify Volumes Created**
  ```bash
  databricks fs ls /Volumes/partner_demo_catalog/ai_extraction_demo/
  ```

---

### 2. Model Serving Endpoints

- [ ] **Create Llama 3.1 8B Endpoint**
  - Navigate to: Serving → Create Serving Endpoint
  - Select: Foundation Model APIs → Meta Llama 3.1 8B Instruct
  - Name: `llama-8b` or `meta-llama-3-1-8b-instruct`
  - Note the endpoint URL

- [ ] **Create Llama 3.3 70B Endpoint (Optional)**
  - Same steps as above
  - Select: Meta Llama 3.3 70B Instruct
  - Name: `llama-70b`

- [ ] **Create Claude Sonnet 4 Endpoint (Optional)**
  - Same steps as above
  - Select: Anthropic Claude Sonnet 4
  - Name: `claude-sonnet-4`

- [ ] **Test Endpoints**
  ```bash
  curl -X POST "YOUR_ENDPOINT_URL" \
    -H "Authorization: Bearer YOUR_TOKEN" \
    -H "Content-Type: application/json" \
    -d '{"inputs": ["SELECT * FROM test;"]}'
  ```

---

### 3. Upload Training Data

- [ ] **Generate Synthetic Data (if not done)**
  ```bash
  cd phase1_training_data
  python 00_load_training_data_BASIC_PHASE1_ONLY.py
  ```

- [ ] **Upload to Unity Catalog**
  ```bash
  databricks fs cp -r phase1_training_data/data/sql_sources/ \
    /Volumes/partner_demo_catalog/ai_extraction_demo/training_data/sql_sources/ \
    --recursive
  ```
  
  Or use Databricks UI:
  - Navigate to: Catalog → partner_demo_catalog → ai_extraction_demo → training_data
  - Click: Upload
  - Select: `phase1_training_data/data/sql_sources/` folder

- [ ] **Verify Data Upload**
  ```bash
  databricks fs ls /Volumes/partner_demo_catalog/ai_extraction_demo/training_data/sql_sources/test/
  ```
  Should see 105 schema directories

---

### 4. Configure Secrets

- [ ] **Create Secret Scope**
  ```bash
  databricks secrets create-scope app-scope
  ```
  
  Or via UI:
  - Navigate to: Settings → Developer → Secrets
  - Click: Create Scope
  - Name: `app-scope`

- [ ] **Add Databricks Token**
  ```bash
  databricks secrets put-secret app-scope databricks-token --string-value "YOUR_TOKEN"
  ```

- [ ] **Add Model Endpoint URLs**
  ```bash
  databricks secrets put-secret app-scope llama-8b-endpoint --string-value "YOUR_LLAMA_8B_URL"
  databricks secrets put-secret app-scope llama-70b-endpoint --string-value "YOUR_LLAMA_70B_URL"
  databricks secrets put-secret app-scope claude-endpoint --string-value "YOUR_CLAUDE_URL"
  ```

- [ ] **Verify Secrets**
  ```bash
  databricks secrets list-secrets app-scope
  ```

---

## 🚀 Deployment Activities

### 5. Package Applications (Two Apps)

#### Backend API Package

- [ ] **Package API**
  ```bash
  cd api
  pip freeze > requirements.txt  # Update if needed
  ```
  Verify: `requirements.txt` includes all dependencies

- [ ] **Create `databricks-app-api.yml`**
  
  Create this file in project root:
  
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

#### Frontend Package

- [ ] **Update API URL**
  ```bash
  # Create frontend/.env.production
  echo "NEXT_PUBLIC_API_URL=<WILL_BE_SET_AFTER_API_DEPLOYS>" > frontend/.env.production
  ```

- [ ] **Build Frontend**
  ```bash
  cd frontend
  npm install
  # NOTE: Build after API is deployed and you have the API URL
  ```

- [ ] **Create `databricks-app-frontend.yml`**
  
  Create this file in project root:
  
  ```yaml
  name: sql-extractor-frontend
  display_name: "SQL Dependency Extractor - UI"
  
  app:
    command: "npm run start"
    port: 3000
    runtime: nodejs:18
    working_directory: frontend
    
    env:
      - NEXT_PUBLIC_API_URL: "<API_URL_FROM_STEP_6>"
  
  resources:
    memory: "2Gi"
    cpu: "1"
  
  networking:
    ingress:
      enabled: true
      path: "/"
      port: 3000
  ```

- [ ] **Test Configuration**
  - Review all paths
  - Verify secret references
  - Check resource allocations

---

### 6. Deploy to Databricks (Two Apps)

**Deploy in this order: API first, then Frontend**

#### 6A. Deploy Backend API

**Using Databricks CLI:**

- [ ] **Install/Update CLI**
  ```bash
  pip install --upgrade databricks-cli
  ```

- [ ] **Configure CLI (first time only)**
  ```bash
  databricks configure
  ```
  Provide:
  - Databricks Host: `https://your-workspace.cloud.databricks.com`
  - Token: Your personal access token

- [ ] **Deploy API**
  ```bash
  databricks apps deploy sql-extractor-api \
    --source-path . \
    --config databricks-app-api.yml
  ```

- [ ] **Wait for Deployment** (5-10 minutes)

- [ ] **Get API URL**
  ```bash
  databricks apps get sql-extractor-api
  # Copy the URL (e.g., https://workspace.../apps/sql-extractor-api-abc123)
  ```

- [ ] **Test API**
  ```bash
  curl https://<api-url>/api/health
  # Should return: {"status":"healthy",...}
  ```

**Or Using Databricks UI:**

- [ ] Navigate to: Apps → Create App
- [ ] Name: `sql-extractor-api`
- [ ] Runtime: Python 3.10
- [ ] Upload code or connect Git repo
- [ ] Specify: `databricks-app-api.yml`
- [ ] Deploy and wait for completion
- [ ] Copy the API URL from app details

#### 6B. Update Frontend with API URL

- [ ] **Update `.env.production`**
  ```bash
  cd frontend
  echo "NEXT_PUBLIC_API_URL=https://<api-url-from-step-6A>" > .env.production
  ```

- [ ] **Build Frontend with correct API URL**
  ```bash
  npm run build
  ```

- [ ] **Update `databricks-app-frontend.yml`**
  Replace `<API_URL_FROM_STEP_6>` with actual API URL

#### 6C. Deploy Frontend

**Using Databricks CLI:**

- [ ] **Deploy Frontend**
  ```bash
  databricks apps deploy sql-extractor-frontend \
    --source-path . \
    --config databricks-app-frontend.yml
  ```

- [ ] **Wait for Deployment** (5-10 minutes)

- [ ] **Get Frontend URL**
  ```bash
  databricks apps get sql-extractor-frontend
  # Copy the URL (e.g., https://workspace.../apps/sql-extractor-frontend-xyz789)
  ```

**Or Using Databricks UI:**

- [ ] Navigate to: Apps → Create App
- [ ] Name: `sql-extractor-frontend`
- [ ] Runtime: Node.js 18
- [ ] Upload code or connect Git repo
- [ ] Specify: `databricks-app-frontend.yml`
- [ ] Deploy and wait for completion

#### 6D. Configure CORS

- [ ] **Update API CORS**
  Edit `api/main.py`:
  ```python
  allow_origins=[
      "http://localhost:3000",
      "https://your-workspace.cloud.databricks.com"  # Add this
  ]
  ```

- [ ] **Redeploy API with CORS update**
  ```bash
  databricks apps deploy sql-extractor-api \
    --source-path . \
    --config databricks-app-api.yml
  ```

---

## ✅ Post-Deployment Activities

### 7. Verification & Testing

- [ ] **Record Both App URLs**
  - API URL: `https://<workspace>.../apps/sql-extractor-api-abc123`
  - Frontend URL: `https://<workspace>.../apps/sql-extractor-frontend-xyz789`

- [ ] **Test API Health**
  ```bash
  curl https://<api-url>/api/health
  ```
  Expected: `{"status": "healthy", ...}`

- [ ] **Test Frontend**
  - Open frontend URL in browser
  - Verify: Landing page loads
  - Check: All navigation links work
  - Open browser DevTools → Network tab

- [ ] **Test Extraction Workflow**
  - Navigate to: Extract & Process
  - Upload: Sample SQL files (from test data)
  - Select: Model (Llama 8B)
  - Click: Extract
  - Verify: Results display correctly

- [ ] **Test Batch Testing**
  - Navigate to: Run Tests
  - Select: 1 model, 5 samples, test split
  - Click: Run Tests
  - Verify: Progress updates in real-time
  - Check: Results appear correctly

- [ ] **Review Logs (Both Apps)**
  
  API Logs:
  ```bash
  # Via CLI
  databricks apps logs sql-extractor-api --follow
  
  # Via UI
  Apps → sql-extractor-api → Logs tab
  ```
  
  Frontend Logs:
  ```bash
  # Via CLI
  databricks apps logs sql-extractor-frontend --follow
  
  # Via UI
  Apps → sql-extractor-frontend → Logs tab
  ```
  
  Check for:
  - Any errors or warnings
  - API call logs
  - Model endpoint responses
  - Frontend-to-API connection errors

---

### 8. Monitoring & Alerts

- [ ] **Configure Health Check Alerts**
  - Set up: High error rate alert (>5%)
  - Set up: Slow response time alert (>30s)
  - Set up: Resource exhaustion alert (>90% memory)

- [ ] **Monitor Resource Usage (Both Apps)**
  
  API Metrics:
  - Navigate to: Apps → sql-extractor-api → Metrics
  - Check: CPU usage (<80% target)
  - Check: Memory usage (<80% target)
  - Check: Request latency (<10s target)
  
  Frontend Metrics:
  - Navigate to: Apps → sql-extractor-frontend → Metrics
  - Check: CPU usage (<70% target)
  - Check: Memory usage (<70% target)
  - Check: Page load time (<3s target)

- [ ] **Test Scalability (if needed)**
  - Run: Batch test with 100 schemas
  - Monitor: Resource usage during test
  - Adjust: Resources if needed (increase memory/CPU)

---

### 9. Documentation & Handoff

- [ ] **Document Both App URLs**
  - API URL: Record in internal docs
  - Frontend URL: Share with users
  - Add to internal wiki/documentation

- [ ] **Document Access**
  - Who has access?
  - How to request access?

- [ ] **Document Secrets Location**
  - Secret scope: `app-scope`
  - Keys: `databricks-token`, `llama-8b-endpoint`, etc.

- [ ] **Create Runbook**
  - How to restart apps (both API and frontend)
  - How to update API code (independent of frontend)
  - How to update frontend code (requires rebuild)
  - How to check logs for both apps
  - CORS troubleshooting steps
  - Who to contact for issues

---

## 📊 Success Criteria

### Deployment Success

- ✅ Both apps deploy without errors
- ✅ API app: Health check returns 200 OK
- ✅ Frontend app: Loads and is accessible
- ✅ Frontend can connect to API (CORS configured)
- ✅ Model endpoints are reachable from API
- ✅ Can upload SQL files successfully
- ✅ Extraction returns results
- ✅ Batch testing completes without errors

### Performance Success

- ✅ Page load time: < 3 seconds
- ✅ Extraction time (small schema): < 10 seconds
- ✅ Batch test (100 schemas): < 15 minutes
- ✅ Memory usage: < 80% of allocated
- ✅ CPU usage: < 80% of allocated

### Accuracy Success

- ✅ Overall F1 score: ≥ 90%
- ✅ Node F1 score: ≥ 93%
- ✅ Edge F1 score: ≥ 87%

---

## 🐛 Troubleshooting

### App Won't Deploy

- **Check:** All required files are present
- **Check:** `databricks-app.yml` syntax is correct
- **Check:** Secrets are configured properly
- **Review:** Build logs for errors

### App Deployed But Not Working

- **Check:** Environment variables are set correctly
- **Check:** Model endpoints are active
- **Check:** Unity Catalog volumes are accessible
- **Review:** Application logs for errors

### Slow Performance

- **Increase:** Memory allocation (4Gi → 8Gi)
- **Increase:** CPU allocation (2 cores → 4 cores)
- **Enable:** Horizontal scaling (2-4 replicas)
- **Optimize:** Use faster model (Llama 8B for simple schemas)

---

## 📚 Additional Resources

- **[DATABRICKS_DEPLOYMENT.md](DATABRICKS_DEPLOYMENT.md)** - Complete deployment guide
- **[SETUP_GUIDE.md](SETUP_GUIDE.md)** - Local setup instructions
- **[api/README.md](api/README.md)** - API documentation
- **[frontend/README.md](frontend/README.md)** - Frontend documentation

---

## 🎯 Quick Reference

### Essential URLs
- **Databricks Workspace:** `https://your-workspace.cloud.databricks.com`
- **API App URL:** `https://your-workspace.cloud.databricks.com/apps/sql-extractor-api-abc123`
- **Frontend App URL:** `https://your-workspace.cloud.databricks.com/apps/sql-extractor-frontend-xyz789`
- **API Docs:** `https://<api-app-url>/docs`

### Essential Commands
```bash
# Deploy API (first)
databricks apps deploy sql-extractor-api --source-path . --config databricks-app-api.yml

# Deploy Frontend (second, after updating with API URL)
databricks apps deploy sql-extractor-frontend --source-path . --config databricks-app-frontend.yml

# View API logs
databricks apps logs sql-extractor-api --follow

# View Frontend logs
databricks apps logs sql-extractor-frontend --follow

# List secrets
databricks secrets list-secrets app-scope

# Check data
databricks fs ls /Volumes/partner_demo_catalog/ai_extraction_demo/training_data/
```

---

**Last Updated:** November 2024  
**Deployment Strategy:** 2 Separate Apps (API + Frontend)  
**Estimated Deployment Time:** 3-5 hours (including verification and CORS configuration)

