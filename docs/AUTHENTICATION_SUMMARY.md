# Authentication Configuration Summary

## ✅ What's Been Configured

### 1. Frontend OAuth Authentication ✅

**Configuration File:** `databricks-app-frontend.yml`

```yaml
authentication:
  enabled: true
  type: oauth
  scopes:
    - sql
    - all-apis
```

**What this does:**
- Users must log in with Databricks credentials
- OAuth token is automatically managed
- Token available via `window.databricksApp.getAccessToken()`

---

### 2. Frontend Auth Utilities ✅

**New File:** `frontend/lib/databricks-auth.ts`

**Helper functions:**
```typescript
getAccessToken()        // Get OAuth token
getUserInfo()           // Get user details
getAuthHeaders()        // Create headers with auth
authenticatedFetch()    // Fetch with automatic auth
```

**Usage in your components:**
```typescript
import { authenticatedFetch } from '@/lib/databricks-auth';

const response = await authenticatedFetch(`${API_URL}/api/extract`, {
  method: 'POST',
  body: JSON.stringify(data)
});
```

---

### 3. Backend OAuth Validation ✅

**Updated File:** `api/main.py`

**New function:** `validate_databricks_oauth_token()`
- Validates OAuth token with Databricks SCIM API
- Extracts user_id, email, name
- Returns user information

**Updated function:** `get_current_user()`
- Accepts OAuth token from frontend
- Validates with Databricks API
- Falls back to mock tokens for local development

**How it works:**
1. Frontend sends: `Authorization: Bearer <oauth-token>`
2. API calls: `https://e2-demo-west.cloud.databricks.com/api/2.0/preview/scim/v2/Me`
3. Databricks returns user info
4. API extracts user_id for request processing

---

### 4. CORS Updated ✅

**File:** `api/main.py`

```python
allow_origins=[
    "http://localhost:3000",  # Local dev
    "https://e2-demo-west.cloud.databricks.com"  # Production
]
```

---

## 🎯 Your Authentication Architecture

```
┌──────────────────────────────────┐
│  User                            │
│  Logs in via Databricks OAuth    │
└────────────┬─────────────────────┘
             │
             ↓
┌──────────────────────────────────┐
│  Frontend (Next.js)              │
│  • OAuth enabled                 │
│  • Token from databricksApp      │
│  • Passes token to API           │
└────────────┬─────────────────────┘
             │ Authorization: Bearer <token>
             ↓
┌──────────────────────────────────┐
│  Backend API (FastAPI)           │
│  • Validates OAuth token         │
│  • Extracts user_id              │
│  • Uses Service Principal token  │
│    for model endpoints           │
└────────────┬─────────────────────┘
             │ Service Principal
             ↓
┌──────────────────────────────────┐
│  Model Serving Endpoints         │
│  • Llama 8B, Llama 70B, Claude   │
└──────────────────────────────────┘
```

---

## 📋 What You Need to Do

### 1. Create Service Principal

**In Databricks UI:**
1. Go to: **Settings** → **Developer** → **Service Principals**
2. Click: **Add Service Principal**
3. Name: `datagraph-api-service`

### 2. Grant Permissions

**For each model endpoint:**
1. Go to: **Serving** → **Serving Endpoints**
2. Click endpoint → **Permissions**
3. Add `datagraph-api-service`
4. Grant: `CAN USE`

### 3. Generate Token

1. Click on `datagraph-api-service`
2. Click: **Generate Token**
3. **Copy the token**

### 4. Store Token

```bash
./setup-secrets.sh
```

When prompted for `databricks-token`, paste the **Service Principal token**.

### 5. Deploy

```bash
./deploy-all.sh
```

---

## 🔑 Token Types

| Token | Purpose | Lifetime | Where |
|-------|---------|----------|-------|
| **User OAuth Token** | Authenticate user | 1-2 hours (auto-refresh) | Frontend → API |
| **Service Principal Token** | Call models | 90 days | API → Models |

---

## 🧪 Test Authentication

### Test Frontend Login

1. Open: https://e2-demo-west.cloud.databricks.com/apps/datagraph-frontend
2. Log in with Databricks credentials
3. Check console:
   ```javascript
   window.databricksApp.getAccessToken()
   // Should return token string
   ```

### Test API Validation

```bash
TOKEN="<your-oauth-token-from-browser>"

curl https://e2-demo-west.cloud.databricks.com/apps/datagraph-api/api/auth/me \
  -H "Authorization: Bearer $TOKEN"

# Should return your user info
```

---

## 📚 Documentation Files

| File | Purpose |
|------|---------|
| **AUTHENTICATION_GUIDE.md** | Complete technical guide |
| **AUTHENTICATION_SETUP.md** | Quick setup instructions |
| **AUTHENTICATION_SUMMARY.md** | This file - quick reference |

---

## ✅ Checklist

- [x] Frontend OAuth enabled in `databricks-app-frontend.yml`
- [x] Frontend auth utilities created (`databricks-auth.ts`)
- [x] Backend OAuth validation implemented (`api/main.py`)
- [x] CORS configured for workspace
- [ ] Service Principal created
- [ ] Service Principal permissions granted
- [ ] Service Principal token stored in secrets
- [ ] Applications deployed
- [ ] Authentication tested

---

## 💡 Quick Reference

### Frontend: Get Token
```typescript
import { getAccessToken } from '@/lib/databricks-auth';
const token = getAccessToken();
```

### Frontend: Authenticated API Call
```typescript
import { authenticatedFetch } from '@/lib/databricks-auth';
const response = await authenticatedFetch(url, options);
```

### Backend: Token Validation
```python
# Automatic in all endpoints using:
def my_endpoint(user_id: str = Depends(get_current_user)):
    # user_id is automatically extracted from OAuth token
    pass
```

---

**All code is configured and ready!** Just follow the setup steps above.

**For detailed information:** See [AUTHENTICATION_GUIDE.md](AUTHENTICATION_GUIDE.md)

**Workspace:** https://e2-demo-west.cloud.databricks.com/

