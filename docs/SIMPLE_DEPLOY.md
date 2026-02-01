# Simple Deployment - No Scripts, No Logic

## ✅ Step 1: Edit Files in Databricks UI

### Edit API app.yml:
1. Go to: `/Workspace/Users/suneel.sunkara@databricks.com/data-model-extraction-finetuner/api/app.yml`
2. Replace entire content with:

```yaml
name: datagraph-api

app:
  command:
    - uvicorn
    - main:app
  
  authentication:
    enabled: false
  
  env:
    - name: DATABRICKS_HOST
      value: https://e2-demo-west.cloud.databricks.com
    - name: DATABRICKS_TOKEN
      value: "{{secrets/app-scope/databricks-token}}"
    - name: LLAMA_8B_ENDPOINT
      value: "{{secrets/app-scope/llama-8b-endpoint}}"
    - name: LLAMA_70B_ENDPOINT
      value: "{{secrets/app-scope/llama-70b-endpoint}}"
    - name: CLAUDE_SONNET_4_ENDPOINT
      value: "{{secrets/app-scope/claude-endpoint}}"
    - name: LOCAL_DATA_PATH
      value: /tmp/datagraph/sql_sources
    - name: LOCAL_RESULTS_PATH
      value: /tmp/datagraph/test_results
```

3. **Save**

### Edit Frontend app.yml:
1. Go to: `/Workspace/Users/suneel.sunkara@databricks.com/data-model-extraction-finetuner/frontend/app.yml`
2. Replace entire content with:

```yaml
name: datagraph-frontend

app:
  command:
    - sh
    - -c
    - "npm install && npm run build && npm start"
  
  authentication:
    enabled: false
  
  env:
    - name: NEXT_PUBLIC_API_URL
      value: https://datagraph-api-2556758628403379.aws.databricksapps.com
```

3. **Save**

---

## ✅ Step 2: Deploy Using CLI

### Deploy API:
```bash
databricks apps deploy datagraph-api --source-code-path /Workspace/Users/suneel.sunkara@databricks.com/data-model-extraction-finetuner/api
```

### Deploy Frontend:
```bash
databricks apps deploy datagraph-frontend --source-code-path /Workspace/Users/suneel.sunkara@databricks.com/data-model-extraction-finetuner/frontend
```

---

## ✅ Step 3: Test

### Test API:
```bash
curl https://datagraph-api-2556758628403379.aws.databricksapps.com/
```

**Expected:** JSON response with status 200 (NOT 302 redirect)

### Test Frontend:
Open in browser:
```
https://datagraph-frontend-2556758628403379.aws.databricksapps.com
```

**Expected:** App loads without login, no CORS errors

---

## 🎯 That's It!

No scripts. No environment variables. No logic.

Just:
1. Edit files in UI
2. Run deploy commands
3. Test

If it still doesn't work, the issue is with Databricks Apps configuration itself, not our code.

