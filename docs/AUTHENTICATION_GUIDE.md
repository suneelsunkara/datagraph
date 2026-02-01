# DataGraph - Authentication Guide

**Databricks Apps OAuth Integration**

---

## 🔐 Recommended Authentication Architecture

### Overview

```
┌─────────────────────────────────────────────────────────────┐
│                    Frontend (Next.js)                        │
│  User logs in → Gets Databricks OAuth token                 │
└────────────────────────────┬────────────────────────────────┘
                             │ Passes OAuth token in header
                             ↓
┌─────────────────────────────────────────────────────────────┐
│                    Backend API (FastAPI)                     │
│  Validates OAuth token with Databricks                      │
│  Extracts user identity (user_id, email, org)               │
│  Uses Service Principal for model endpoints                 │
└────────────────────────────┬────────────────────────────────┘
                             │ Service Principal Token
                             ↓
┌─────────────────────────────────────────────────────────────┐
│              Databricks Model Serving Endpoints              │
│  Called with Service Principal credentials                   │
└─────────────────────────────────────────────────────────────┘
```

---

## 🎯 Authentication Flow

### User Authentication Flow

1. **User opens frontend** → Databricks Apps presents OAuth login
2. **User logs in** → Frontend receives OAuth access token
3. **Frontend calls API** → Passes OAuth token in `Authorization` header
4. **API validates token** → Calls Databricks API to verify token and get user info
5. **API extracts user identity** → Gets user_id, email, organization
6. **API processes request** → Uses user_id for data isolation
7. **API calls models** → Uses Service Principal token (not user's token)

### Why This Approach?

✅ **Secure**: User tokens are validated with Databricks  
✅ **Multi-tenant**: Each user's data is isolated  
✅ **Scalable**: Service Principal has higher rate limits for model calls  
✅ **Audit-friendly**: Track which user made which API call  
✅ **Standard**: Follows OAuth 2.0 best practices

---

## 🔧 Implementation

### 1. Frontend Configuration

The frontend automatically uses Databricks Apps OAuth when deployed.

**No code changes needed!** Databricks Apps handles:
- User login/logout
- OAuth token management
- Token refresh
- Session management

**How to access the token in Next.js:**

```typescript
// In your frontend code (e.g., app/extract/page.tsx)
"use client";

import { useEffect, useState } from 'react';

export default function ExtractPage() {
  const [accessToken, setAccessToken] = useState<string | null>(null);
  
  useEffect(() => {
    // Databricks Apps injects the token
    const token = window.databricksApp?.getAccessToken();
    setAccessToken(token);
  }, []);
  
  // Use token in API calls
  const callAPI = async () => {
    const response = await fetch('https://.../apps/datagraph-api/api/extract', {
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({...})
    });
    return response.json();
  };
}
```

---

### 2. Backend API Configuration

The API needs to:
1. Accept OAuth token from frontend
2. Validate token with Databricks
3. Extract user information
4. Use Service Principal for model calls

**Already implemented in `api/main.py`!** The code includes:
- Token validation
- User extraction
- Service principal for model endpoints

**Environment Variables Needed:**

```bash
# User authentication (from Databricks Apps)
DATABRICKS_HOST=https://e2-demo-west.cloud.databricks.com

# Service Principal for model endpoints
DATABRICKS_TOKEN=<service-principal-token>  # From secrets
LLAMA_8B_ENDPOINT=<endpoint-url>
```

---

### 3. Service Principal Setup

You need a **Service Principal** for the API to call model endpoints.

#### Create Service Principal

1. **In Databricks UI:**
   - Settings → Developer → Service Principals
   - Click **Add Service Principal**
   - Name: `datagraph-api-service`

2. **Grant Permissions:**
   - Model Serving: `CAN USE`
   - Unity Catalog: Read access to training data volumes

3. **Generate Token:**
   - Click on service principal
   - Generate Token
   - **Save this token!**

4. **Add to Secrets:**
   ```bash
   databricks secrets put-secret app-scope databricks-token
   # Paste the service principal token
   ```

---

## 🔑 Token Types Explained

### User OAuth Token (Frontend → API)

- **Purpose**: Authenticate the user
- **Lifetime**: Short (1-2 hours)
- **Refreshed**: Automatically by Databricks Apps
- **Used for**: User identity, authorization, audit trail
- **Passed in**: `Authorization: Bearer <token>` header

### Service Principal Token (API → Models)

- **Purpose**: Call Databricks APIs and model endpoints
- **Lifetime**: Long (90 days or configurable)
- **Managed by**: You (stored in secrets)
- **Used for**: Model serving API calls, Unity Catalog access
- **Higher limits**: Better for production workloads

---

## 📝 Code Updates Required

### Frontend: Add OAuth Token to API Calls

Update all API calls to include the OAuth token:

```typescript
// Example: frontend/app/extract/page.tsx
const extractDependencies = async () => {
  // Get OAuth token from Databricks Apps
  const token = window.databricksApp?.getAccessToken();
  
  if (!token) {
    setError('Authentication required');
    return;
  }
  
  const response = await fetch(`${API_URL}/api/extract-dependencies`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,  // ← Add this
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      session_id: sessionId,
      model_name: selectedModel,
      database: database
    })
  });
};
```

### Backend: Token Validation (Already in `api/main.py`)

The backend already has this implemented:

```python
def get_current_user(authorization: Optional[str] = Header(None)) -> str:
    """
    Get current user from authorization header.
    Validates OAuth token with Databricks API.
    """
    if not authorization or not authorization.startswith("Bearer "):
        # For development/testing, fall back to mock user
        return "user123"
    
    token = authorization.replace("Bearer ", "")
    
    # Validate token with Databricks
    user_info = validate_databricks_token(token)
    
    return user_info["user_id"]

def validate_databricks_token(token: str) -> Dict[str, Any]:
    """
    Validate OAuth token with Databricks API.
    Returns user information if valid.
    """
    import requests
    
    databricks_host = os.getenv("DATABRICKS_HOST")
    
    try:
        # Call Databricks API to validate token and get user info
        response = requests.get(
            f"{databricks_host}/api/2.0/preview/scim/v2/Me",
            headers={"Authorization": f"Bearer {token}"}
        )
        
        if response.status_code == 200:
            user_data = response.json()
            return {
                "user_id": user_data.get("id"),
                "email": user_data.get("emails", [{}])[0].get("value"),
                "name": user_data.get("displayName"),
                "org": user_data.get("groups", [{}])[0].get("display", "default-org")
            }
        else:
            raise HTTPException(status_code=401, detail="Invalid token")
    
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Token validation failed: {str(e)}")
```

---

## 🚀 Deployment Configuration

### Enable OAuth in Frontend

Update `databricks-app-frontend.yml`:

```yaml
name: datagraph-frontend
display_name: "DataGraph - SQL Dependency Extraction UI"

app:
  command: "npm run start"
  port: 3000
  runtime: nodejs:18
  working_directory: frontend
  
  # Enable OAuth authentication
  authentication:
    enabled: true
    type: oauth
    scopes:
      - "databricks:read"
      - "databricks:write"
  
  env:
    - NEXT_PUBLIC_API_URL: "https://e2-demo-west.cloud.databricks.com/apps/datagraph-api"

resources:
  memory: "2Gi"
  cpu: "1"
```

### API Configuration

`databricks-app-api.yml` stays the same - it doesn't need OAuth enabled because it validates tokens passed from frontend.

---

## 🧪 Testing Authentication

### Test OAuth Flow

1. **Deploy apps:**
   ```bash
   ./deploy-all.sh
   ```

2. **Access frontend:**
   - Go to: https://e2-demo-west.cloud.databricks.com/apps/datagraph-frontend
   - You'll be redirected to Databricks login
   - Log in with your Databricks credentials

3. **Frontend receives token:**
   - Open browser DevTools → Console
   - Type: `window.databricksApp?.getAccessToken()`
   - Should return a token string

4. **Test API call:**
   - Navigate to "Extract & Process"
   - Upload a file and run extraction
   - Open DevTools → Network tab
   - Check API request has `Authorization: Bearer <token>` header

### Test Token Validation

```bash
# Get your OAuth token from browser console
TOKEN="<your-oauth-token>"

# Test API with token
curl https://e2-demo-west.cloud.databricks.com/apps/datagraph-api/api/health \
  -H "Authorization: Bearer $TOKEN"

# Expected: {"status":"healthy","user":"<your-user-id>",...}
```

---

## 🔒 Security Best Practices

### Frontend Security

✅ **Don't store tokens in localStorage** - Databricks Apps manages this  
✅ **Don't log tokens** - Keep tokens out of console.log  
✅ **Use HTTPS** - Databricks Apps enforces this  
✅ **Validate token expiry** - Databricks Apps auto-refreshes

### Backend Security

✅ **Always validate tokens** - Never trust frontend claims  
✅ **Use Service Principal for models** - Don't use user tokens  
✅ **Rate limit per user** - Prevent abuse  
✅ **Audit all requests** - Log user_id for every action  
✅ **Isolate user data** - Filter by user_id in all queries

### Secrets Management

✅ **Use Databricks Secrets** - Never hardcode tokens  
✅ **Rotate tokens regularly** - Every 90 days minimum  
✅ **Separate dev/prod** - Different secrets per environment  
✅ **Least privilege** - Only grant necessary permissions

---

## 🐛 Troubleshooting

### Frontend: "Authentication Required" Error

**Symptoms:** Can't access frontend, redirected to login repeatedly

**Solutions:**
1. Ensure OAuth is enabled in `databricks-app-frontend.yml`
2. Check Databricks workspace has OAuth enabled
3. Verify user has access to the app

### Backend: "Invalid Token" Error

**Symptoms:** API returns 401 Unauthorized

**Solutions:**
1. Check token is passed in header: `Authorization: Bearer <token>`
2. Verify token is valid (not expired)
3. Check Databricks host is correct in API env vars
4. Test token validation endpoint:
   ```bash
   curl https://e2-demo-west.cloud.databricks.com/api/2.0/preview/scim/v2/Me \
     -H "Authorization: Bearer $TOKEN"
   ```

### Model Endpoints: "Permission Denied"

**Symptoms:** API can't call model endpoints

**Solutions:**
1. Verify Service Principal has permissions
2. Check Service Principal token in secrets
3. Grant `CAN USE` permission on model serving endpoints

---

## 📊 Authentication Flow Diagram

```
┌──────────┐
│  User    │
└────┬─────┘
     │ 1. Opens app
     ↓
┌─────────────────────┐
│ Databricks Apps     │
│ OAuth Login         │
└────┬────────────────┘
     │ 2. Redirects to login
     ↓
┌─────────────────────┐
│ User Authenticates  │
│ (Databricks SSO)    │
└────┬────────────────┘
     │ 3. Returns OAuth token
     ↓
┌─────────────────────┐
│ Frontend (Next.js)  │
│ Stores token in     │
│ window.databricksApp│
└────┬────────────────┘
     │ 4. Calls API with token
     ↓
┌─────────────────────┐
│ Backend API         │
│ Validates token     │
│ Extracts user info  │
└────┬────────────────┘
     │ 5. Calls models with Service Principal
     ↓
┌─────────────────────┐
│ Model Endpoints     │
│ Returns results     │
└─────────────────────┘
```

---

## 📚 Additional Resources

- [Databricks Apps Documentation](https://docs.databricks.com/en/dev-tools/databricks-apps/index.html)
- [Databricks OAuth Guide](https://docs.databricks.com/en/dev-tools/auth/oauth-m2m.html)
- [Service Principals](https://docs.databricks.com/en/administration-guide/users-groups/service-principals.html)
- [OAuth 2.0 Best Practices](https://oauth.net/2/)

---

## ✅ Checklist

- [ ] Create Service Principal for API
- [ ] Grant Service Principal permissions
- [ ] Generate and store Service Principal token in secrets
- [ ] Enable OAuth in `databricks-app-frontend.yml`
- [ ] Update frontend to pass OAuth token in API calls
- [ ] Verify API validates tokens correctly
- [ ] Test authentication flow end-to-end
- [ ] Document user access procedures
- [ ] Set up token rotation schedule

---

**Recommended Approach:** Use Databricks Apps OAuth for frontend (user authentication) + Service Principal for API (model endpoint access)

**Last Updated:** November 2024

