# User Filtering and Workspace Admin Group Implementation

## Overview

This document describes the implementation of two key features:
1. **User-specific extraction history filtering** - Users now only see their own extraction jobs
2. **Workspace group-based admin access** - Admin access is now controlled by Databricks workspace group membership instead of hardcoded email

## Changes Summary

### 1. Extraction History Filtering (Backend)

**File**: `api/main.py`

**Endpoint**: `GET /api/extraction-history`

**Changes**:
- Added `request: Request` parameter to access current user context
- Retrieves current user ID using `get_current_user_id(request)`
- Filters extraction jobs to only include those belonging to the current user
- Skips extractions from other users with appropriate logging

**Impact**:
- Users can only view their own extraction history
- Improves data privacy and multi-tenancy support
- Maintains data isolation between users

### 2. Workspace Group-Based Admin Access (Backend)

**File**: `api/main.py`

**Function**: `is_admin(request: Request) -> bool`

**Changes**:
- **Databricks Apps**: Checks if user is a member of the "admins" workspace group
  - Uses Databricks SDK (`WORKSPACE_CLIENT.groups.list()`) to query group membership
  - Filters groups by user email using SCIM filter: `members.value eq "user@email.com"`
  - Returns `True` if user is in "admins" group
  
- **Local Development**: Checks `ADMIN_USERS` environment variable
  - Reads comma-separated list of admin emails from environment
  - Compares git email with admin list
  - Returns `True` if git email is in the list

**Removed**: Hardcoded `ADMIN_EMAIL = "suneel.sunkara@databricks.com"`

**Updated Functions**:
- `get_current_user()` endpoint now uses `is_admin(request)` to determine user role
- Both Databricks and localhost paths updated

### 3. Frontend Admin Checks

**Files Updated**:
- `frontend/components/app-sidebar.tsx`
- `frontend/app/admin/analytics/page.tsx`
- `frontend/app/settings/page.tsx`

**Changes**:
- Removed hardcoded `ADMIN_EMAIL` constant
- Changed admin checks from `user.email === ADMIN_EMAIL` to `user.role === "admin"`
- Admin status now determined by backend via workspace group membership
- Frontend relies on `role` field returned from `/api/auth/current-user` endpoint

### 4. Configuration Updates

**File**: `api/env.template`

**Added**:
```bash
# ============================================================================
# Admin User Configuration
# ============================================================================
# Admin access for local development only (comma-separated list of emails)
# In Databricks Apps: Admin access is controlled by workspace "admins" group membership
#
# Example: ADMIN_USERS=john.doe@company.com,jane.smith@company.com
ADMIN_USERS=
```

### 5. Documentation Updates

**File**: `docs/ADMIN_FEATURES.md`

**Changes**:
- Updated admin access section to describe workspace group-based access
- Documented `ADMIN_USERS` environment variable for local development
- Updated code examples to show new `is_admin()` implementation
- Updated troubleshooting guide for new admin check system

## Usage

### Databricks Apps (Production)

1. **Grant Admin Access**:
   - Navigate to Databricks workspace admin console
   - Add users to the "admins" workspace group
   - Users in "admins" group will automatically have admin access

2. **User Access**:
   - All users see only their own extraction history
   - Admin users can access admin features (analytics, settings)

### Local Development

1. **Configure Admin Users**:
   ```bash
   # In .env file or environment
   export ADMIN_USERS=your.email@company.com,another.admin@company.com
   ```

2. **User Filtering**:
   - Uses git email to identify current user
   - Extraction history filtered by system username
   - Admin access granted if git email in ADMIN_USERS list

## Benefits

### Security
- No more hardcoded admin credentials
- Admin access controlled through proper identity management
- Leverages Databricks workspace RBAC

### Multi-Tenancy
- Users can only see their own data
- Proper data isolation between users
- Prevents information leakage

### Maintainability
- Admin management through Databricks workspace console
- No code changes needed to add/remove admins
- Centralized access control

### Flexibility
- Easy to add multiple admins
- Different admin users for different environments
- Workspace group can be easily managed

## Testing

### Test User Filtering
1. Create extractions as User A
2. Login as User B
3. Verify User B cannot see User A's extractions

### Test Admin Access (Databricks)
1. Add user to "admins" workspace group
2. Login as that user
3. Verify admin menu appears and admin pages are accessible
4. Remove user from "admins" group
5. Verify admin access is revoked

### Test Admin Access (Localhost)
1. Set `ADMIN_USERS=your.email@company.com`
2. Verify git email matches
3. Verify admin menu appears and admin pages are accessible
4. Remove email from ADMIN_USERS
5. Verify admin access is revoked

## Migration Notes

### For Existing Deployments

1. **Create "admins" workspace group** (if not exists):
   ```
   Workspace Settings > Identity and Access > Groups > Create Group
   Name: admins
   ```

2. **Add admin users to the group**:
   - Add current admin users to "admins" group
   - Previous hardcoded admin will need to be added to group

3. **Update local development environment**:
   ```bash
   # Add to .env file
   ADMIN_USERS=your.email@company.com
   ```

4. **Redeploy application**:
   - Deploy updated backend code
   - Deploy updated frontend code
   - No database changes needed

### Backward Compatibility

- **Breaking Change**: Hardcoded admin email no longer works
- **Action Required**: Add users to "admins" workspace group
- **Frontend**: Automatically updated via role field in user object
- **API**: No breaking changes to endpoint signatures

## Troubleshooting

### Admin Access Not Working (Databricks)

**Check**:
1. User is added to "admins" workspace group
2. Group name is exactly "admins" (case-sensitive)
3. Check backend logs for `[ADMIN]` messages
4. Verify `WORKSPACE_CLIENT` is initialized

**Logs**:
```
[ADMIN] Checking admin status for user: user@email.com
[ADMIN] User groups: ['admins', 'users']
[ADMIN] User is admin: True
```

### Admin Access Not Working (Localhost)

**Check**:
1. `ADMIN_USERS` environment variable is set
2. Git email matches an email in the list
3. Check backend logs for `[ADMIN]` messages

**Verify**:
```bash
git config --get user.email
echo $ADMIN_USERS
```

### User Seeing Other Users' Extractions

**Check**:
1. Backend logs show correct user ID
2. Extraction files have correct `user_id` field
3. Check for old extraction files without `user_id`

**Logs**:
```
[HISTORY] Fetching extraction history for user: user@email.com
[HISTORY] Skipping extraction xyz (belongs to user: other@email.com)
[HISTORY] Returning 5 extraction jobs for user user@email.com
```

## API Changes

### Modified Endpoints

#### `GET /api/extraction-history`
- **Before**: Returned all extraction jobs
- **After**: Returns only current user's extraction jobs
- **Breaking**: Yes - behavior change (improved security)

#### `GET /api/auth/current-user`
- **Before**: Role determined by hardcoded email comparison
- **After**: Role determined by workspace group membership
- **Breaking**: No - response format unchanged

### New Requirements

- `WORKSPACE_CLIENT` must be available in Databricks Apps
- User headers (`X-Forwarded-Email`) must be present in requests
- Databricks SDK must have permissions to query workspace groups

## Code Examples

### Checking Admin Status (Backend)

```python
from fastapi import Request

@app.get("/api/admin-only-endpoint")
async def admin_endpoint(request: Request):
    if not is_admin(request):
        raise HTTPException(status_code=403, detail="Admin access required")
    
    # Admin logic here
    return {"status": "success"}
```

### Checking Admin Status (Frontend)

```typescript
import { fetchCurrentUser } from "@/lib/auth";

const user = await fetchCurrentUser();
if (user?.role === "admin") {
  // Show admin features
}
```

### Filtering by User (Backend)

```python
@app.get("/api/user-specific-data")
def get_user_data(request: Request):
    current_user_id = get_current_user_id(request)
    
    # Filter data by user
    user_data = [
        item for item in all_data
        if item.get("user_id") == current_user_id
    ]
    
    return {"data": user_data}
```

## Future Enhancements

### Potential Improvements

1. **Admin Levels**: Support different admin roles (super admin, admin, moderator)
2. **Group Configuration**: Make admin group name configurable
3. **Audit Logging**: Log all admin actions
4. **User Impersonation**: Allow admins to view as another user (for support)
5. **Shared Extractions**: Allow users to share specific extractions with others
6. **Team Support**: Group users into teams with shared access

### Security Enhancements

1. **Rate Limiting**: Add rate limiting per user
2. **Session Management**: Track active sessions per user
3. **Access Logs**: Log all data access with user context
4. **Data Encryption**: Encrypt user-specific data at rest

## Conclusion

These changes improve the security, maintainability, and multi-tenancy support of the DataGraph AI application. Admin access is now properly controlled through Databricks workspace groups, and users can only access their own data.

For questions or issues, check the troubleshooting section or review the backend logs for detailed error messages.

