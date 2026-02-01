# Frontend API URL Configuration - Complete Fix ✅

## 🎯 Problem Solved

**All frontend pages were hardcoded to use `http://localhost:8000`** which caused:
- ❌ "TypeError: Failed to fetch" in production (Databricks Apps)
- ❌ Infinite loading spinners
- ❌ Non-functional pages

---

## ✅ Solution Implemented

### 1. Created Centralized API Configuration
**File:** `frontend/lib/api-config.ts`

```typescript
export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export function getApiUrl(endpoint: string): string {
  return `${API_URL}/${endpoint}`;
}

export async function apiFetch(endpoint: string, options?: RequestInit): Promise<Response> {
  // Includes OAuth token handling for Databricks Apps
}
```

### 2. Fixed ALL Frontend Pages (16 Files)

**Batch-fixed using automated script + manual corrections:**

| Page | Status | What Was Fixed |
|------|--------|----------------|
| ✅ `extract/page.tsx` | Fixed | Model selection, extraction sessions |
| ✅ `generate/page.tsx` | Fixed | Data generation with SSE |
| ✅ `validate/page.tsx` | Fixed | Data validation |
| ✅ `page.tsx` (home) | Fixed | Training data metrics + error handling |
| ✅ `upload/page.tsx` | Fixed | File upload |
| ✅ `test-results/page.tsx` | Fixed | Test results display |
| ✅ `model-comparison/page.tsx` | Fixed | Model metrics comparison |
| ✅ `run-tests/page.tsx` | Fixed | Test execution |
| ✅ `history/page.tsx` | Fixed | Test history |
| ✅ `visualize/page.tsx` | Fixed | Schema visualization |
| ✅ `graph-view/page.tsx` | Fixed | Dependency graphs |
| ✅ `visualize-dependencies/page.tsx` | Fixed | Extraction results |
| ✅ `review-graph/page.tsx` | Fixed | Graph editing |
| ✅ `ground-truth/page.tsx` | Fixed | Ground truth management |
| ✅ `register/page.tsx` | Fixed | Model registration |
| ✅ `settings/page.tsx` | Fixed | Settings + dynamic API URL display |

---

## 🔧 How It Works

### Local Development
```bash
# No .env.production file needed
# Automatically uses: http://localhost:8000
```

### Production (Databricks Apps)
```bash
# Created by deploy-frontend.sh:
# frontend/.env.production
NEXT_PUBLIC_API_URL=https://e2-demo-west.cloud.databricks.com/apps/datagraph-api
```

### Configuration Priority
1. **`NEXT_PUBLIC_API_URL`** from `.env.production` (production)
2. **Falls back to** `http://localhost:8000` (development)

---

## 📋 Deployment Script Integration

### Updated `deploy-frontend.sh`
```bash
# Automatically sets API URL from environment or default:
API_URL="${API_URL:-$WORKSPACE_URL/apps/datagraph-api}"

# Creates .env.production:
echo "NEXT_PUBLIC_API_URL=$API_URL" > frontend/.env.production
```

### Environment Variable (`.env` file)
```bash
# Can be customized per environment:
API_URL=https://e2-demo-west.cloud.databricks.com/apps/datagraph-api
```

---

## 🎨 Special Features

### 1. Settings Page - Dynamic Display
The Settings page now **dynamically displays** the current API URL:

```typescript
import { API_URL } from "@/lib/api-config";

// Shows actual configured URL (not hardcoded)
<p className="font-mono text-xs">{API_URL}</p>
<input value={API_URL} readOnly />
```

### 2. OAuth Token Support
All `apiFetch()` calls automatically include Databricks OAuth tokens when available:

```typescript
if (window.__DATABRICKS_OAUTH_TOKEN) {
  headers['Authorization'] = `Bearer ${window.__DATABRICKS_OAUTH_TOKEN}`;
}
```

### 3. Error Handling
Added proper error states for API failures (e.g., training data page).

---

## ✅ Verification

### Check for Remaining Hardcoded URLs
```bash
cd frontend/app
grep -r "localhost:8000" --include="*.tsx" | wc -l
# Result: 0 ✅
```

### Test Locally
```bash
cd frontend
npm run dev
# Should use http://localhost:8000 automatically
```

### Test in Production
```bash
./deploy-all.sh
# Should use https://e2-demo-west.cloud.databricks.com/apps/datagraph-api
```

---

## 📊 Impact Summary

**Before:**
- ❌ 21+ hardcoded `localhost:8000` references
- ❌ Failed in production (TypeError: Failed to fetch)
- ❌ Manual URL updates required per deployment

**After:**
- ✅ 0 hardcoded localhost URLs
- ✅ Works in both dev and production
- ✅ Single environment variable controls all API calls
- ✅ Deployment script handles configuration automatically

---

## 🚀 Deployment Checklist

1. ✅ Git sync complete (commit `e5697f3`)
2. ✅ Run `./deploy-all.sh`
3. ✅ Frontend reads `NEXT_PUBLIC_API_URL` from environment
4. ✅ All pages connect to production API

---

## 📁 Related Files

- `frontend/lib/api-config.ts` - Centralized API configuration
- `frontend/.env.production` - Created by deployment script
- `deploy-frontend.sh` - Auto-configures API URL
- `env.template` - Template for `.env` file

---

## 🔗 Related Documentation

- [Deployment Improvements](./DEPLOYMENT_IMPROVEMENTS.md)
- [API Self-Contained Fix](./API_SELF_CONTAINED_FIX.md)
- [Quick Start Guide](./QUICKSTART.md)

---

**Status:** ✅ **COMPLETE** - All frontend pages now use dynamic API URLs configured via environment variables!

**Commit:** `e5697f3` - "Fix all remaining hardcoded localhost URLs in frontend - use dynamic API_URL from environment"

