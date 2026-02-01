# Configuration Files - Quick Reference

## 🎯 Which File For What?

### ✅ FOR LOCALHOST DEVELOPMENT (what you use daily)

```
frontend/.env.local      ← Frontend config (3 variables)
api/.env                 ← API config (all model endpoints, data paths)
```

**How to set up:**
1. Edit these files directly
2. Set token: `source set-token.sh`
3. Start: `./start.sh`

### ☁️ FOR DATABRICKS APPS DEPLOYMENT (production)

```
frontend/app.yaml        ← Frontend deployment config
api/app.yaml             ← API deployment config  
```

**How to deploy:**
1. Edit these files directly
2. Deploy: `databricks apps create ...`

### ❌ NOT USED

These files exist but are **NOT USED** by the application:
- `frontend/.env.example` - Template only (copy to .env.local)
- `api/.env.example` - Template only (copy to .env)

---

## 📋 Configuration Matrix

| Environment | Frontend Uses | API Uses | Token From |
|-------------|---------------|----------|------------|
| **Localhost** | `frontend/.env.local` | `api/.env` | Environment variable (`source set-token.sh`) |
| **Production** | `frontend/app.yaml` | `api/app.yaml` | Databricks Secrets |

---

## 🔑 Key Points

1. **Localhost = `.env` files**
   - Simple, direct editing
   - Token in environment variable only
   - Gitignored (safe)

2. **Production = `app.yaml` files**
   - For Databricks deployment
   - Token uses Databricks Secrets
   - Committed to git (no secrets)

3. **No generation scripts!**
   - Edit the file you need
   - Restart the service
   - Done!

---

## 🚀 Quick Commands

```bash
# Development
source set-token.sh    # Set token (once per shell)
./start.sh             # Start both services
./stop.sh              # Stop everything

# Production
databricks apps create frontend --config frontend/app.yaml
databricks apps create api --config api/app.yaml
```

---

## 🎨 Data Paths

### Localhost Development
Data stored in project root:
```
data-model-nel-archiecture/
├── data/
│   ├── training/                     ← Generated training data
│   │   ├── sql_sources/              ← SQL-based schemas
│   │   │   ├── train/
│   │   │   ├── val/
│   │   │   └── test/
│   │   └── non_sql_sources/          ← Non-SQL sources (future)
│   │       ├── train/
│   │       ├── val/
│   │       └── test/
│   └── results/                      ← Test results
│       ├── sql_sources/              ← SQL test results
│       └── non_sql_sources/          ← Non-SQL test results
```

Configured in `api/.env`:
```env
LOCAL_DATA_PATH=./data/training/sql_sources
LOCAL_RESULTS_PATH=./data/results/sql_sources
```

### Production (Databricks)
Data stored in Unity Catalog Volumes:
```
/Volumes/partner_demo_catalog/ai_extraction_demo/training_data/sql_sources/
/Volumes/partner_demo_catalog/ai_extraction_demo/test_results/sql_sources/
```

Configured in `api/app.yaml`:
```yaml
- name: LOCAL_DATA_PATH
  value: "/Volumes/partner_demo_catalog/ai_extraction_demo/training_data/sql_sources"
- name: LOCAL_RESULTS_PATH
  value: "/Volumes/partner_demo_catalog/ai_extraction_demo/test_results/sql_sources"
```

---

## 🔒 Security

**NEVER:**
- Hardcode `DATABRICKS_TOKEN` in any file
- Commit tokens to git
- Share tokens via Slack/email

**ALWAYS:**
- Use `source set-token.sh` for localhost
- Use Databricks Secrets for production
- Keep tokens in password managers

---

See `CONFIGURATION.md` for detailed documentation.

