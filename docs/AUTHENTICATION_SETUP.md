# DataGraph - Authentication Setup Summary

## 🔐 Quick Overview

**Frontend:** Databricks Apps OAuth (user authentication)  
**Backend API:** Validates OAuth + uses Service Principal (model endpoints)

---

## ✅ What's Already Configured

### 1. Frontend OAuth ✅

**File:** `databricks-app-frontend.yml`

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
- Frontend receives OAuth token automatically
- Token is available via `window.databricksApp.getAccessToken()`

### 2. Frontend Auth Utilities ✅

**File:** `frontend/lib/databricks-auth.ts`

Provides helper functions:
- `getAccessToken()` - Get OAuth token
- `getUserInfo()` - Get user information
- `getAuthHeaders()` - Create authenticated headers
- `authenticatedFetch()` - Fetch with auth

### 3. Backend Token Validation ✅

**File:** `api/main.py`

**Function:** `validate_databricks_oauth_token()`
- Validates OAuth token with Databricks SCIM API
- Extracts user ID, email, name
- Returns user information

**Function:** `get_current_user()`
- Accepts OAuth token from frontend
- Validates with Databricks
- Falls back to mock tokens for local dev

### 4. CORS Configuration ✅

**File:** `api/main.py`

```python
allow_origins=[
    "http://localhost:3000",
    "https://e2-demo-west.cloud.databricks.com"
]
```

---

## 🚀 Setup Steps

### Step 1: Create Service Principal (For API)

The API needs a **Service Principal** to call model endpoints (separate from user auth).

**In Databricks UI:**

1. Go to: **Settings** → **Developer** → **Service Principals**
2. Click: **Add Service Principal**
3. Name: `datagraph-api-service`
4. Click: **Add**

**Grant Permissions:**
1. Go to: **Serving** → **Serving Endpoints**
2. For each endpoint (Llama 8B, etc.):
   - Click endpoint → **Permissions**
   - Add `datagraph-api-service` with `CAN USE` permission

**Generate Token:**
1. Click on `datagraph-api-service`
2. Click: **Generate Token**
3. Lifetime: 90 days (or as per policy)
4. **Copy the token!** (you won't see it again)

**Store in Secrets:**
```bash
# Run setup script and paste the service principal token
./setup-secrets.sh
```

When prompted for `databricks-token`, paste the **service principal token** (not your personal token).

---

### Step 2: Deploy Applications

```bash
# Deploy with OAuth enabled
./deploy-all.sh
```

The deployment scripts automatically use the configurations with OAuth enabled.

---

### Step 3: Test Authentication

#### Test Frontend OAuth

1. Open: https://e2-demo-west.cloud.databricks.com/apps/datagraph-frontend
2. You'll be redirected to Databricks login
3. Log in with your Databricks credentials
4. After login, you'll see the DataGraph app

#### Test Token in Browser

1. Open browser DevTools (F12)
2. Go to Console tab
3. Type:
   ```javascript
   window.databricksApp.getAccessToken()
   ```
4. Should return a long token string

#### Test API with OAuth

1. Get your token from browser console (above)
2. Test API:
   ```bash
   TOKEN="<your-token>"
   
   curl https://e2-demo-west.cloud.databricks.com/apps/datagraph-api/api/auth/me \
     -H "Authorization: Bearer $TOKEN"
   ```
3. Should return your user information

---

## 💡 How to Use in Frontend Code

### Option 1: Use `authenticatedFetch`

```typescript
import { authenticatedFetch } from '@/lib/databricks-auth';

const extractDependencies = async () => {
  const response = await authenticatedFetch(
    `${API_URL}/api/extract-dependencies`,
    {
      method: 'POST',
      body: JSON.stringify({
        session_id: sessionId,
        model_name: selectedModel,
        database: database
      })
    }
  );
  
  const data = await response.json();
  return data;
};
```

### Option 2: Use `getAuthHeaders`

```typescript
import { getAuthHeaders } from '@/lib/databricks-auth';

const extractDependencies = async () => {
  const response = await fetch(
    `${API_URL}/api/extract-dependencies`,
    {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({
        session_id: sessionId,
        model_name: selectedModel,
        database: database
      })
    }
  );
  
  const data = await response.json();
  return data;
};
```

### Display User Info

```typescript
import { getUserInfo } from '@/lib/databricks-auth';

export default function ProfilePage() {
  const userInfo = getUserInfo();
  
  return (
    <div>
      <h1>Welcome, {userInfo?.displayName}!</h1>
      <p>Email: {userInfo?.email}</p>
    </div>
  );
}
```

---

## 🔍 Authentication Flow

### Production Flow (Databricks Apps)

```
1. User opens frontend
   ↓
2. Databricks Apps checks authentication
   ↓
3. If not authenticated → Redirect to Databricks login
   ↓
4. User logs in with Databricks credentials
   ↓
5. Databricks redirects back to app with OAuth token
   ↓
6. Token stored in window.databricksApp
   ↓
7. Frontend calls API with token in Authorization header
   ↓
8. API validates token with Databricks SCIM API
   ↓
9. API extracts user_id from token
   ↓
10. API uses Service Principal token to call model endpoints
   ↓
11. Results returned to user
```

### Local Development Flow

```
1. User opens frontend (localhost:3000)
   ↓
2. No Databricks OAuth (local environment)
   ↓
3. Frontend calls API without token
   ↓
4. API uses default dev user (user123)
   ↓
5. API uses Service Principal token for model endpoints
   ↓
6. Results returned
```

---

## 🔑 Token Types Summary

| Token Type | Purpose | Where Used | Lifetime |
|------------|---------|------------|----------|
| **User OAuth Token** | Authenticate user | Frontend → API | 1-2 hours (auto-refresh) |
| **Service Principal Token** | Call model endpoints | API → Models | 90 days (configurable) |

### User OAuth Token
- ✅ Identifies the user
- ✅ Auto-refreshed by Databricks Apps
- ✅ Passed in `Authorization: Bearer` header
- ✅ Validated with Databricks SCIM API

### Service Principal Token
- ✅ Used for model serving API calls
- ✅ Stored in Databricks Secrets
- ✅ Higher rate limits
- ✅ Not tied to individual user

---

## 🐛 Troubleshooting

### Frontend: Can't Log In

**Symptom:** Redirect loop, can't access app

**Solutions:**
1. Check OAuth is enabled in `databricks-app-frontend.yml`
2. Verify your user has access to workspace
3. Check app permissions in Databricks

### Frontend: Token is Null

**Symptom:** `window.databricksApp.getAccessToken()` returns null

**Solutions:**
1. Make sure you're accessing the deployed app (not localhost)
2. Check you're logged in to Databricks
3. Try logging out and back in

### API: "Invalid Token"

**Symptom:** API returns 401 or can't validate token

**Solutions:**
1. Check token is in header: `Authorization: Bearer <token>`
2. Verify DATABRICKS_HOST is set correctly in API
3. Test token manually:
   ```bash
   curl https://e2-demo-west.cloud.databricks.com/api/2.0/preview/scim/v2/Me \
     -H "Authorization: Bearer $TOKEN"
   ```

### API: Can't Call Model Endpoints

**Symptom:** Permission denied on model endpoints

**Solutions:**
1. Verify Service Principal has `CAN USE` permission
2. Check Service Principal token in secrets
3. Test token:
   ```bash
   curl https://e2-demo-west.cloud.databricks.com/api/2.0/serving-endpoints \
     -H "Authorization: Bearer $SERVICE_PRINCIPAL_TOKEN"
   ```

---

## 📋 Deployment Checklist

- [ ] Created Service Principal (`datagraph-api-service`)
- [ ] Granted Service Principal permissions on model endpoints
- [ ] Generated Service Principal token
- [ ] Stored Service Principal token in secrets (`app-scope/databricks-token`)
- [ ] Verified OAuth enabled in `databricks-app-frontend.yml`
- [ ] Verified CORS configured in `api/main.py`
- [ ] Deployed both applications
- [ ] Tested frontend OAuth login
- [ ] Tested API token validation
- [ ] Tested model endpoint calls

---

## 📚 Files Modified for OAuth

| File | Changes |
|------|---------|
| `databricks-app-frontend.yml` | Added OAuth configuration |
| `frontend/lib/databricks-auth.ts` | Created auth utilities |
| `api/main.py` | Added OAuth token validation |
| `AUTHENTICATION_GUIDE.md` | Complete auth documentation |
| `AUTHENTICATION_SETUP.md` | This quick setup guide |

---

## ✅ Ready to Deploy!

All authentication is configured. Just follow these steps:

1. **Create Service Principal** (see Step 1 above)
2. **Run:** `./setup-secrets.sh` (enter service principal token)
3. **Run:** `./deploy-all.sh`
4. **Test:** Open frontend URL and log in

**For detailed information, see:** [AUTHENTICATION_GUIDE.md](AUTHENTICATION_GUIDE.md)

---

**Workspace:** https://e2-demo-west.cloud.databricks.com/  
**Last Updated:** November 2024

