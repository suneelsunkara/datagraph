# Authentication System

## Overview

The DataGraph AI app uses a **dual-mode authentication system** that works seamlessly in both **Databricks Apps** (production) and **localhost** (development).

## How It Works

### 🔐 Databricks Apps (Production)

When deployed as a Databricks App:

1. **Automatic OAuth**: Databricks handles authentication automatically
2. **User Identity**: Retrieved via `WorkspaceClient.current_user.me()`
3. **User Data**:
   - User ID: Databricks user email or ID
   - Name: Display name from workspace
   - Email: User's workspace email
   - Org: "Databricks Workspace"
4. **Session Isolation**: Each user's files are isolated using their user ID

**Example Output**:
```json
{
  "user_id": "john.doe@company.com",
  "name": "John Doe",
  "email": "john.doe@company.com",
  "org": "databricks",
  "org_name": "Databricks Workspace",
  "role": "user",
  "active": true
}
```

### 💻 Localhost (Development)

When running on localhost:

1. **System User Detection**: Uses `getpass.getuser()` to get laptop username
2. **Git Config**: Retrieves name and email from git configuration
3. **User Data**:
   - User ID: System username (e.g., `suneel.sunkara`)
   - Name: Git user.name (e.g., `Suneel Sunkara`)
   - Email: Git user.email (e.g., `suneel.sunkara@databricks.com`)
   - Org: "Local Development"
4. **Session Isolation**: Each laptop user's files are isolated by system username

**Example Output**:
```json
{
  "user_id": "suneel.sunkara",
  "name": "Suneel Sunkara",
  "email": "suneel.sunkara@databricks.com",
  "org": "localhost",
  "org_name": "Local Development",
  "role": "admin",
  "active": true
}
```

## API Endpoints

### GET `/api/auth/current-user`

Returns the currently authenticated user's profile information.

**Response**:
```json
{
  "success": true,
  "user": {
    "user_id": "string",
    "name": "string",
    "email": "string",
    "org": "string",
    "org_name": "string",
    "role": "string",
    "active": boolean
  },
  "authenticated": true,
  "environment": "databricks" | "localhost"
}
```

## Backend Implementation

### Helper Functions

#### `get_current_user_id() -> str`

Returns the current user's ID for file isolation:

- **Databricks Apps**: Returns workspace user email/ID
- **Localhost**: Returns system username

Used in all file upload and extraction endpoints to ensure user isolation.

#### `get_databricks_token() -> str`

Returns authentication token for API calls:

- **Databricks Apps**: Extracted from OAuth via WorkspaceClient
- **Localhost**: Retrieved from environment variables (`DATABRICKS_TOKEN`)

### Usage in Endpoints

All endpoints that handle user-specific data (uploads, extractions, sessions) call `get_current_user_id()`:

```python
@app.post("/api/upload-sources")
async def upload_sources(...):
    # Get authenticated user
    user_id = get_current_user_id()
    
    # Generate session ID with user context
    session_id = f"{user_id}_session_{timestamp}"
    
    # Files are isolated per user
    ...
```

## Frontend Integration

### User Profile Display

The `UserBadge` component fetches and displays the current user's profile:

```typescript
// Fetch user on component mount
useEffect(() => {
  const loadUser = async () => {
    const currentUser = await fetchCurrentUser();
    setUser(currentUser);
  };
  loadUser();
}, []);
```

### Authentication Library

`frontend/lib/auth.ts` provides:

- `fetchCurrentUser()`: Fetches user from backend API
- `getCurrentUser()`: Returns cached user (synchronous)
- `clearUserCache()`: Clears user cache

**No localStorage or manual token management needed** - authentication is handled by the platform (Databricks OAuth) or system identity (localhost).

## Multi-Tenant Isolation

### File Organization

All user files are organized by user ID:

```
/Volumes/catalog/schema/volume/
├── extracts/
│   ├── sql_sources/
│   │   ├── suneel.sunkara_session_1234_extraction.json
│   │   └── john.doe@company.com_session_5678_extraction.json
├── training/
│   └── sql_sources/
│       ├── train/
│       ├── val/
│       └── test/
```

### Session IDs

Session IDs include user ID prefix for complete isolation:

```python
session_id = f"{user_id}_session_{timestamp}"
# Examples:
# - suneel.sunkara_session_1699459283
# - john.doe@company.com_session_1699459284
```

## Security

### Databricks Apps
- ✅ OAuth 2.0 authentication
- ✅ Workspace-level permissions
- ✅ Unity Catalog access control
- ✅ Automatic credential rotation
- ✅ No passwords or tokens stored

### Localhost
- ✅ System user identity
- ✅ File-based isolation
- ✅ No authentication bypass
- ✅ Tokens in environment variables only
- ⚠️ For development only - not for production

## Testing

### Test Localhost Authentication

```bash
# Start the app
./start.sh

# In browser, check user badge in sidebar
# Should show your git name and email
```

### Test Databricks Authentication

```bash
# Deploy to Databricks
./deploy.sh

# Access the app in Databricks
# User badge should show your workspace identity
```

## Migration Notes

### Removed Components

The following mock/test user components have been removed:

1. ❌ Mock login page with user selection
2. ❌ Hardcoded `public_user` in API endpoints
3. ❌ Mock tokens (`mock-token-user123`)
4. ❌ localStorage-based authentication
5. ❌ Manual Authorization headers in frontend

### Updated Components

1. ✅ All API endpoints use `get_current_user_id()`
2. ✅ Frontend uses real API authentication
3. ✅ User badge fetches real user data
4. ✅ Login/register pages redirect (auth handled by platform)

## Benefits

1. **Seamless Experience**: Same app works in both environments
2. **No Configuration**: Automatic user detection
3. **True Multi-Tenancy**: Real user isolation
4. **Better Security**: No hardcoded credentials
5. **Production-Ready**: Uses Databricks OAuth standards
6. **Developer-Friendly**: Uses your actual identity in local dev

