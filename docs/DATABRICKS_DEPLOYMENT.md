# Databricks Apps Deployment Guide

## Overview

This guide covers deploying the SQL Dependency Extraction system as a **Databricks App**, which provides a fully managed hosting environment for your application.

---

## Prerequisites

### 1. Databricks Workspace Setup
- ✅ **Databricks workspace** (AWS, Azure, or GCP)
- ✅ **Unity Catalog** enabled
- ✅ **Workspace admin access** (required for Apps deployment)

### 2. Model Endpoints
You need at least one Foundation Model API endpoint configured:

**Recommended Models:**
- **Meta Llama 3.1 8B** (fast, cost-effective)
- **Meta Llama 3.3 70B** (balanced performance)
- **Anthropic Claude Sonnet 4** (highest accuracy, large context)

**To create endpoints:**
1. Navigate to **Serving** in Databricks workspace
2. Click **Create serving endpoint**
3. Select **Foundation Model APIs**
4. Choose model and configure

### 3. Unity Catalog Volumes
Create volumes for data storage:

```sql
-- Create catalog (if not exists)
CREATE CATALOG IF NOT EXISTS partner_demo_catalog;

-- Create schema
CREATE SCHEMA IF NOT EXISTS partner_demo_catalog.ai_extraction_demo;

-- Create volumes
CREATE VOLUME IF NOT EXISTS partner_demo_catalog.ai_extraction_demo.training_data;
CREATE VOLUME IF NOT EXISTS partner_demo_catalog.ai_extraction_demo.test_results;
CREATE VOLUME IF NOT EXISTS partner_demo_catalog.ai_extraction_demo.app_assets;
```

---

## Deployment Steps

### Step 1: Prepare Application Code

#### 1.1 Upload Data to Unity Catalog Volumes

```bash
# From your local machine
databricks fs cp -r phase1_training_data/data/sql_sources/ \
  /Volumes/partner_demo_catalog/ai_extraction_demo/training_data/sql_sources/ \
  --recursive
```

Or use the Databricks UI:
1. Navigate to **Catalog** → **partner_demo_catalog** → **ai_extraction_demo** → **training_data**
2. Click **Upload** and select your data files

#### 1.2 Package Frontend Application

```bash
cd frontend

# Install dependencies
npm install

# Build production bundle
npm run build

# This creates an optimized build in .next/ folder
```

#### 1.3 Package Backend API

```bash
cd api

# Create requirements.txt if updated
pip freeze > requirements.txt

# Test locally first
uvicorn main:app --host 0.0.0.0 --port 8000
```

---

### Step 2: Create Databricks App Configuration

Create `databricks-app.yml` in project root:

```yaml
name: sql-dependency-extractor
display_name: "SQL Dependency Extraction"

# Application configuration
app:
  # Backend API (FastAPI)
  api:
    runtime: python:3.10
    command: "uvicorn api.main:app --host 0.0.0.0 --port 8000"
    port: 8000
    requirements: api/requirements.txt
    env:
      - DATABRICKS_HOST: "{{workspace.host}}"
      - DATABRICKS_TOKEN: "{{secrets.app-scope.databricks-token}}"
      - LLAMA_8B_ENDPOINT: "{{secrets.app-scope.llama-8b-endpoint}}"
      - LLAMA_70B_ENDPOINT: "{{secrets.app-scope.llama-70b-endpoint}}"
      - CLAUDE_SONNET_4_ENDPOINT: "{{secrets.app-scope.claude-endpoint}}"
      - LOCAL_DATA_PATH: "/Volumes/partner_demo_catalog/ai_extraction_demo/training_data/sql_sources"
      - LOCAL_RESULTS_PATH: "/Volumes/partner_demo_catalog/ai_extraction_demo/test_results"
  
  # Frontend (Next.js)
  frontend:
    runtime: nodejs:18
    command: "npm run start"
    port: 3000
    working_directory: frontend
    env:
      - NEXT_PUBLIC_API_URL: "http://localhost:8000"

# Resource requirements
resources:
  memory: "4Gi"
  cpu: "2"

# Networking
networking:
  ingress:
    enabled: true
    path: "/"
    port: 3000  # Route traffic to frontend
```

---

### Step 3: Configure Secrets

Store sensitive information in Databricks Secrets:

```bash
# Create secret scope
databricks secrets create-scope app-scope

# Add secrets
databricks secrets put-secret app-scope databricks-token --string-value "YOUR_TOKEN"
databricks secrets put-secret app-scope llama-8b-endpoint --string-value "YOUR_ENDPOINT_URL"
databricks secrets put-secret app-scope llama-70b-endpoint --string-value "YOUR_ENDPOINT_URL"
databricks secrets put-secret app-scope claude-endpoint --string-value "YOUR_ENDPOINT_URL"
```

Or via UI:
1. **Settings** → **Developer** → **Secrets**
2. Create scope `app-scope`
3. Add each secret with key and value

---

### Step 4: Deploy to Databricks Apps

#### Option A: Using Databricks CLI

```bash
# Install/update Databricks CLI
pip install --upgrade databricks-cli

# Configure CLI (first time only)
databricks configure

# Deploy app
databricks apps deploy sql-dependency-extractor \
  --source-path . \
  --config databricks-app.yml
```

#### Option B: Using Databricks UI

1. **Navigate to Apps:**
   - Click **Apps** in left sidebar
   - Click **Create App**

2. **Configure App:**
   - **Name:** sql-dependency-extractor
   - **Display Name:** SQL Dependency Extraction
   - **Runtime:** Multi-service (Python + Node.js)

3. **Upload Code:**
   - Upload entire project folder or connect to Git repository
   - Specify `databricks-app.yml` location

4. **Configure Resources:**
   - **Memory:** 4Gi
   - **CPU:** 2 cores
   - **Storage:** Mount Unity Catalog volumes

5. **Set Environment Variables:**
   - Add all required environment variables
   - Reference secrets from secret scope

6. **Deploy:**
   - Click **Deploy**
   - Wait for build and deployment (5-10 minutes)

---

### Step 5: Access Your App

Once deployed, Databricks provides a URL:

```
https://<workspace>.cloud.databricks.com/apps/<app-id>
```

**Verify deployment:**
1. Open app URL in browser
2. Check API health: `https://<your-app-url>/api/health`
3. Test a simple extraction workflow

---

## Configuration Details

### Environment Variables

The app needs these environment variables:

| Variable | Description | Example |
|----------|-------------|---------|
| `DATABRICKS_HOST` | Workspace URL | `https://your-workspace.cloud.databricks.com` |
| `DATABRICKS_TOKEN` | Personal access token | From secrets |
| `LLAMA_8B_ENDPOINT` | Llama 8B serving endpoint | From secrets |
| `LLAMA_70B_ENDPOINT` | Llama 70B serving endpoint | From secrets |
| `CLAUDE_SONNET_4_ENDPOINT` | Claude serving endpoint | From secrets |
| `LOCAL_DATA_PATH` | Path to training data | `/Volumes/.../training_data/sql_sources` |
| `LOCAL_RESULTS_PATH` | Path to results | `/Volumes/.../test_results` |

### Resource Sizing

**Minimum (Development):**
- Memory: 4Gi
- CPU: 2 cores
- Storage: 10Gi

**Recommended (Production):**
- Memory: 8Gi
- CPU: 4 cores
- Storage: 20Gi
- Auto-scaling: Enabled

**High Traffic:**
- Memory: 16Gi
- CPU: 8 cores
- Multiple replicas (2-4)
- Load balancing

---

## Cost Estimation

### DBU Consumption

Databricks Apps consume DBUs based on:
1. **Compute:** App runtime (CPU/memory usage)
2. **Model Serving:** API calls to foundation models
3. **Storage:** Unity Catalog volumes

**Example Monthly Cost (Moderate Use):**

```
App Hosting:
- 4Gi memory, 2 CPU, 24/7 runtime
- ~720 hours/month × DBU rate
- Estimated: $100-200/month (varies by cloud provider)

Model Serving (per 100 schemas):
- Llama 8B: ~260K tokens × $0.0001/1K tokens = $0.026
- Llama 70B: ~260K tokens × $0.001/1K tokens = $0.26
- Claude Sonnet: ~260K tokens × $0.003/1K tokens = $0.78

Storage:
- Training data: ~1GB
- Results history: ~500MB
- Estimated: $0.20-0.35/GB/month

Total for 1,000 schemas/month: ~$150-250/month
```

**Use [Databricks Pricing Calculator](https://www.databricks.com/product/pricing/product-pricing/instance-types) for accurate estimates.**

---

## Monitoring & Maintenance

### Application Logs

```bash
# View logs via CLI
databricks apps logs sql-dependency-extractor --follow

# Or in UI
Apps → Your App → Logs tab
```

### Health Checks

The API includes health check endpoints:

```bash
# App health
curl https://your-app-url/api/health

# Model endpoint status
curl https://your-app-url/api/endpoints
```

### Performance Monitoring

Monitor in Databricks workspace:
1. **Apps** → Your app → **Metrics**
2. View:
   - Request latency
   - Error rates
   - Resource usage (CPU, memory)
   - API call volumes

### Alerts

Set up alerts for:
- High error rates (>5%)
- Slow response times (>30s)
- Resource exhaustion (>90% memory)
- Model endpoint failures

---

## Scaling & Optimization

### Horizontal Scaling

```yaml
# In databricks-app.yml
scaling:
  min_replicas: 2
  max_replicas: 5
  target_cpu_utilization: 70%
```

### Caching

Enable caching for frequent queries:

```python
# In api/main.py
from functools import lru_cache

@lru_cache(maxsize=100)
def get_schema_result(schema_name: str):
    # Cache results for common schemas
    pass
```

### Model Endpoint Optimization

1. **Use appropriate models:**
   - Small schemas (<10K chars): Llama 8B
   - Medium schemas (<80K chars): Llama 70B
   - Large schemas: Claude Sonnet 4

2. **Batch requests** when possible

3. **Monitor token usage** to optimize costs

---

## Troubleshooting

### App Won't Start

**Check logs:**
```bash
databricks apps logs sql-dependency-extractor
```

**Common issues:**
- Missing environment variables
- Invalid secret references
- Port conflicts
- Insufficient resources

### Model Endpoint Errors

1. **Verify endpoints are active:**
   - Serving → Endpoints → Check status

2. **Test endpoint directly:**
   ```bash
   curl -X POST "YOUR_ENDPOINT_URL" \
     -H "Authorization: Bearer YOUR_TOKEN" \
     -d '{"inputs": ["test"]}'
   ```

3. **Check token permissions:**
   - Token needs access to serving endpoints

### High Latency

1. **Increase resources** (memory/CPU)
2. **Enable caching** for repeated queries
3. **Use faster models** (Llama 8B) for simpler schemas
4. **Add horizontal scaling**

### Data Not Found

1. **Verify volume paths:**
   ```bash
   databricks fs ls /Volumes/partner_demo_catalog/ai_extraction_demo/training_data/
   ```

2. **Check permissions:**
   - App service principal needs READ access to volumes

3. **Update paths in environment variables**

---

## Updating the App

### Code Updates

```bash
# Make changes locally
# Test thoroughly

# Redeploy
databricks apps deploy sql-dependency-extractor \
  --source-path . \
  --config databricks-app.yml
```

### Data Updates

```bash
# Upload new schemas
databricks fs cp new_schema.sql \
  /Volumes/partner_demo_catalog/ai_extraction_demo/training_data/sql_sources/test/
```

### Configuration Updates

```bash
# Update secrets
databricks secrets put-secret app-scope new-secret-key

# Update app configuration
# Edit databricks-app.yml
databricks apps deploy sql-dependency-extractor --config databricks-app.yml
```

---

## Security Best Practices

1. **Use Secrets** for all sensitive data (tokens, API keys)
2. **Restrict access** to app using workspace permissions
3. **Enable authentication** for production deployments
4. **Audit logs** regularly for unusual activity
5. **Rotate tokens** periodically (every 90 days)
6. **Use service principals** instead of personal tokens

---

## Checklist for Production Deployment

- [ ] Unity Catalog configured with proper volumes
- [ ] Model serving endpoints created and tested
- [ ] Secrets configured in Databricks
- [ ] Training data uploaded to Unity Catalog
- [ ] App configuration file (`databricks-app.yml`) created
- [ ] Resource requirements estimated
- [ ] Health checks configured
- [ ] Monitoring and alerts set up
- [ ] Backup strategy for results data
- [ ] Documentation updated with production URLs
- [ ] User access and permissions configured

---

## Next Steps After Deployment

1. **Test thoroughly** with real data
2. **Monitor performance** for first week
3. **Optimize based on usage patterns**
4. **Document any deployment-specific configurations**
5. **Train users** on the deployed application

---

**Last Updated:** November 2024
**Databricks Apps Version:** Public Preview / GA (check current status)

