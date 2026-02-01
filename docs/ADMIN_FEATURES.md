# Admin Features & Analytics

## Overview

DataGraph AI now includes a dedicated **Admin section** with role-based access control (RBAC). Only designated admin users can access admin features.

## Admin User

**Admin Email**: `suneel.sunkara@databricks.com`

Only this user can:
- See the Admin menu in the sidebar
- Access the Settings page  
- View User Analytics dashboard

## Features

### 1. Admin Menu (Sidebar)

The Admin menu appears in the sidebar **only for the admin user**. It includes:

```
🛡️ ADMIN [Restricted]
  ├─ 📈 User Analytics
  └─ ⚙️ Settings
```

- **Collapsible section** with visual indicators (red shield icon, "Restricted" badge)
- **Automatically hidden** for non-admin users
- **Role detection** happens automatically via user profile API

### 2. User Analytics Dashboard

**Route**: `/admin/analytics`

#### Key Metrics (Top Cards)

1. **Total Users** - Count of unique users who have used the app
2. **Active Today** - Users active in the last 24 hours  
3. **Total Extractions** - Number of extraction jobs completed
4. **Success Rate** - Percentage of successful extractions

#### Performance Tab

Shows average performance metrics:
- **Avg Training Gen Time** - Time to generate one training schema
- **Avg Extraction Time** - Time to extract dependencies from one file
- **Avg Files Per Session** - Average number of files uploaded per session

#### Recent Activity Tab

Displays the 10 most recent user actions:
- User email
- Action performed (e.g., "Extracted 5 files")
- Timestamp
- Status (success/error/in-progress)
- Duration

Color-coded status indicators:
- 🟢 Green = Success
- 🔴 Red = Error
- 🟡 Yellow = In Progress

#### Top Users Tab

Shows the most active users ranked by:
- Number of extractions
- Number of sessions
- Last active timestamp

### 3. Settings Page (Admin Only)

**Route**: `/settings`

Now restricted to admin users only. Features:
- API endpoint configuration
- System settings
- Model endpoint management
- **Admin badge** displayed on the page
- **Automatic redirect** to home page for non-admin users

## Implementation Details

### Frontend Protection

#### AdminSection Component (`components/app-sidebar.tsx`)

```typescript
const ADMIN_EMAIL = "suneel.sunkara@databricks.com";

function AdminSection({ pathname }: { pathname: string }) {
  const [user, setUser] = useState<User | null>(null);
  
  useEffect(() => {
    const loadUser = async () => {
      const currentUser = await fetchCurrentUser();
      setUser(currentUser);
    };
    loadUser();
  }, []);

  // Don't render anything if user is not admin
  if (!user || user.email !== ADMIN_EMAIL) {
    return null;
  }

  return (
    // Admin menu items...
  );
}
```

#### Page-Level Protection

Both `/admin/analytics` and `/settings` check user role on mount:

```typescript
useEffect(() => {
  const checkAuthAndLoad = async () => {
    const user = await fetchCurrentUser();
    if (!user || user.email !== ADMIN_EMAIL) {
      router.push("/");  // Redirect non-admin users
      return;
    }
    setAuthorized(true);
    // Load page data...
  };
  checkAuthAndLoad();
}, [router]);
```

### Backend Protection

#### Admin Check Function (`api/main.py`)

```python
ADMIN_EMAIL = "suneel.sunkara@databricks.com"

def is_admin(request: Request) -> bool:
    """Check if the current user is an admin"""
    if fops.IS_DATABRICKS_APP:
        # Databricks Apps: Check request headers
        user_email = request.headers.get("X-Forwarded-Email")
        return user_email == ADMIN_EMAIL
    else:
        # Local development: Check git email
        result = subprocess.run(["git", "config", "--get", "user.email"], ...)
        git_email = result.stdout.strip()
        return git_email == ADMIN_EMAIL
```

#### Admin Analytics Endpoint

```python
@app.get("/api/admin/analytics")
async def get_admin_analytics(request: Request):
    # Check admin access
    if not is_admin(request):
        raise HTTPException(status_code=403, detail="Admin access required")
    
    # Collect analytics from extraction session files
    # - User stats from unique user_ids
    # - Performance metrics from processing_time fields
    # - Recent activity from file modification times
    # - Top users by extraction count
    
    return analytics
```

#### User Role Assignment

The `/api/auth/current-user` endpoint now assigns roles:

```python
# Check if user is admin
role = "admin" if user_email == ADMIN_EMAIL else "user"

user_data = {
    "user_id": user_email,
    "name": display_name,
    "email": user_email,
    "role": role,  # "admin" or "user"
    # ...
}
```

## Security

### Multi-Layer Protection

1. **Frontend**: Admin menu hidden for non-admin users
2. **Routing**: Admin pages redirect non-admin users to home
3. **API**: Admin endpoints return 403 for non-admin users
4. **Role-Based**: User role assigned based on email match

### Access Control Matrix

| Feature | Admin | Regular User |
|---------|-------|--------------|
| View Admin Menu | ✅ Yes | ❌ No (hidden) |
| Access Analytics | ✅ Yes | ❌ No (403) |
| Access Settings | ✅ Yes | ❌ No (redirect) |
| Upload Files | ✅ Yes | ✅ Yes |
| Extract Dependencies | ✅ Yes | ✅ Yes |
| View Own Sessions | ✅ Yes | ✅ Yes |

## Analytics Data Sources

Currently, analytics are collected from:

1. **Extraction Session Files** (`data/extracts/sql_sources/*_extraction.json`)
   - User IDs from session file names
   - Processing times from session data
   - File counts from session metadata
   - Timestamps from file modification times

2. **Planned Enhancements** (TODO):
   - Dedicated analytics tracking in Unity Catalog Volumes
   - Real-time activity logging
   - Training data generation metrics
   - Model performance tracking
   - Error rate tracking with details

## Data Structure

### Analytics Response

```json
{
  "user_stats": {
    "total_users": 5,
    "active_users_today": 3,
    "active_users_week": 5,
    "new_users_week": 2
  },
  "usage_stats": {
    "total_uploads": 45,
    "total_extractions": 42,
    "total_sessions": 45,
    "avg_files_per_session": 3.2
  },
  "performance_stats": {
    "avg_training_gen_time": 2.5,
    "avg_extraction_time": 5.3,
    "success_rate": 0.92,
    "error_rate": 0.08
  },
  "recent_activity": [
    {
      "user": "user@company.com",
      "action": "Extracted 5 files",
      "timestamp": "2025-11-14 15:30",
      "status": "success",
      "duration": 12.5
    }
  ],
  "top_users": [
    {
      "email": "user@company.com",
      "sessions": 15,
      "extractions": 14,
      "last_active": "2025-11-14 15:30"
    }
  ]
}
```

## Testing

### Local Development

When running locally with `./start.sh`:

1. **If your git email is `suneel.sunkara@databricks.com`**:
   - ✅ Admin menu will appear
   - ✅ Can access analytics and settings
   - ✅ Role: "admin"

2. **If your git email is different**:
   - ❌ Admin menu hidden
   - ❌ Cannot access admin pages (redirected)
   - ✅ Role: "user"

### Databricks Apps

When deployed to Databricks:

1. **If logged in as `suneel.sunkara@databricks.com`**:
   - ✅ Admin menu appears
   - ✅ Full admin access
   - ✅ Analytics dashboard shows real data

2. **Any other Databricks user**:
   - ❌ Admin menu hidden
   - ❌ Admin pages return 403
   - ✅ Regular features work normally

## Future Enhancements

### Planned Features

1. **Enhanced Analytics**:
   - Real-time activity dashboard
   - Interactive charts (using Chart.js or Recharts)
   - Date range filters
   - Export analytics to CSV
   - Detailed error logs

2. **Admin Tools**:
   - User management (view all users, manage permissions)
   - System health monitoring
   - Cache management
   - Bulk operations

3. **Notifications**:
   - Email alerts for system errors
   - Usage threshold warnings
   - Weekly summary reports

4. **Audit Logging**:
   - Track all admin actions
   - User activity audit trail
   - Compliance reporting

## Troubleshooting

### Admin Menu Not Showing

**Check**:
1. Are you logged in as `suneel.sunkara@databricks.com`?
2. In local dev: Does `git config user.email` return the admin email?
3. Check browser console for errors
4. Verify user profile API returns `"role": "admin"`

**Debug**:
```bash
# Check your git email
git config user.email

# Test user API
curl http://localhost:8000/api/auth/current-user
```

### 403 Forbidden on Analytics

**Cause**: Backend admin check failed

**Solutions**:
- Verify request headers include correct user email (Databricks)
- Check git email matches ADMIN_EMAIL (localhost)
- Check API logs for `[ADMIN]` messages

### Analytics Data Empty

**Cause**: No extraction session files found

**Solution**:
- Run some extractions to generate session files
- Check `data/extracts/sql_sources/` directory exists
- Verify file permissions

## Summary

The admin system provides a secure, role-based way to:
- ✅ Monitor app usage and performance
- ✅ Manage system settings
- ✅ Track user activity
- ✅ Ensure only authorized access to sensitive features

All admin features work seamlessly in both localhost (development) and Databricks Apps (production).

