# Deployment Options: Choose Your Speed 🚀

This document compares three deployment methods for your Databricks App, from fastest to slowest.

## Quick Comparison

| Method | Speed | Upload Size | Best For |
|--------|-------|-------------|----------|
| **Git-based** (`deploy-git.sh`) | ⚡⚡⚡ Fastest | ~0MB (uses Git) | Production, teams |
| **Bundled** (`deploy-fast.sh`) | ⚡⚡ Fast | ~5-10MB | Quick deploys |
| **Original** (`deploy.sh`) | ⚡ Slow | ~50MB+ | Legacy/testing |

---

## Option 1: Git-Based Deployment ⚡⚡⚡ (RECOMMENDED)

**Speed**: ~1-2 minutes  
**Upload**: No file uploads needed

### How it works
- Databricks pulls code directly from your Git repository
- No manual file uploads = much faster
- Full version control integration

### Setup (one-time)

```bash
# 1. Ensure your repo is pushed to GitHub/GitLab
git remote -v  # Should show your remote URL

# 2. Make sure frontend/out is in Git (add to .gitignore exception if needed)
echo "!frontend/out" >> .gitignore

# 3. Deploy
./deploy-git.sh
```

### Pros
✅ **Fastest deployment** - No file uploads  
✅ **Version controlled** - Full Git history  
✅ **Easy rollbacks** - Just deploy an older commit  
✅ **Team friendly** - Everyone deploys the same way  
✅ **CI/CD ready** - Easy to automate  

### Cons
❌ Requires Git setup  
❌ Must commit frontend builds  

### When to use
- Production deployments
- Team environments
- Regular deployments
- CI/CD pipelines

---

## Option 2: Bundled Deployment ⚡⚡ (GOOD ALTERNATIVE)

**Speed**: ~3-5 minutes  
**Upload**: ~5-10MB

### How it works
- Creates a clean bundle with only necessary files
- Excludes `venv/` (49MB), `__pycache__`, logs, data
- Single bulk upload instead of 50+ individual file uploads

### Usage

```bash
./deploy-fast.sh
```

### What gets bundled
```
Bundle contents (~5-10MB):
├── app.yaml
├── api/
│   ├── *.py (Python files)
│   ├── requirements.txt
│   ├── app.yaml
│   ├── scripts/
│   └── jobs/
└── frontend/
    └── out/ (4.5MB)
```

### What gets excluded
```
Excluded (~50MB):
├── api/venv/ (49MB, 4000+ files) ❌
├── api/__pycache__/ ❌
├── data/ ❌ (uses Volumes)
├── phase1_*/ ❌
└── web_ui/ ❌
```

### Pros
✅ **Much faster than original** (~5x speedup)  
✅ **No Git required** - Works immediately  
✅ **Automatic exclusions** - No manual cleanup  
✅ **Clear bundle size** - Shows what's uploaded  

### Cons
❌ Still uploads files (slower than Git)  
❌ No version control integration  

### When to use
- Quick one-off deploys
- No Git repository
- Testing deployments
- Emergency hotfixes

---

## Option 3: Original Deployment ⚡ (LEGACY)

**Speed**: ~10-15 minutes  
**Upload**: ~50MB+ with individual file operations

### Issues with original approach
```bash
# deploy.sh has these problems:
databricks workspace import file1  # ← Individual uploads (slow)
databricks workspace import file2
databricks workspace import file3
# ... 50+ times ...

databricks workspace import-dir scripts/  # ← Could catch venv
databricks workspace import-dir api/      # ← No exclusions
```

### Problems
❌ **Uploads 50+ files individually** - Each requires API call  
❌ **Risk of uploading venv** (49MB, 4000 files)  
❌ **No caching** - Re-uploads everything every time  
❌ **Slow** - 10-15 minutes per deploy  

### When to use
- Only for backward compatibility
- If other methods fail

---

## Migration Guide

### From `deploy.sh` → `deploy-fast.sh`

```bash
# No setup needed, just use it
./deploy-fast.sh
```

**Expected improvement**: 5-10x faster

### From `deploy.sh` → `deploy-git.sh`

```bash
# 1. Ensure you have a Git remote
git remote add origin https://github.com/your-username/your-repo.git
git push -u origin main

# 2. Allow frontend/out in Git
echo "!frontend/out" >> .gitignore
git add .gitignore frontend/out
git commit -m "Enable frontend builds in Git"
git push

# 3. Deploy
./deploy-git.sh
```

**Expected improvement**: 10-15x faster

---

## Troubleshooting

### "Frontend build failed"
```bash
cd frontend
rm -rf node_modules .next out
npm install
npm run build
cd ..
```

### "Databricks authentication failed"
```bash
# Check authentication
databricks auth login

# Or set token
export DATABRICKS_TOKEN="your-token"
```

### "Git remote not found" (deploy-git.sh)
```bash
# Add remote
git remote add origin https://github.com/your-username/your-repo.git
git push -u origin main
```

### "Upload too slow"
If `deploy-fast.sh` is still slow, check:
```bash
# Check bundle size
du -sh api/venv/  # Should NOT be included
du -sh frontend/out/  # Should be ~4.5MB

# If venv exists in bundle, use .databricksignore
cat .databricksignore  # Should exclude venv/
```

---

## Performance Metrics

### Typical deployment times

| Method | First Deploy | Subsequent | Files Uploaded |
|--------|-------------|------------|----------------|
| **Git** | 2-3 min | 1-2 min | 0 (uses Git) |
| **Fast** | 4-5 min | 3-4 min | ~100 files |
| **Original** | 15-20 min | 10-15 min | 1000+ files |

### Why Git is fastest
```
Original:   Upload 4000+ files → 10-15 min
Bundled:    Upload 100 files → 3-5 min  
Git:        No upload → 1-2 min ⚡
```

---

## Best Practices

### For Production
1. **Use Git-based deployment** (`deploy-git.sh`)
2. Keep `frontend/out` in Git
3. Tag releases: `git tag v1.0.0`
4. Easy rollbacks: `git checkout v1.0.0 && ./deploy-git.sh`

### For Development
1. **Use bundled deployment** (`deploy-fast.sh`)
2. Quick iterations without Git commits
3. Test changes rapidly

### General
1. **Always exclude**:
   - `venv/` - Databricks installs from requirements.txt
   - `__pycache__/` - Python cache
   - `data/` - Use Databricks Volumes
   - `*.log` - Logs not needed in deployment

2. **Monitor bundle size**:
   ```bash
   # Bundle should be < 15MB
   # If larger, check for:
   du -sh api/venv/  # Should be excluded
   du -sh data/      # Should be excluded
   du -sh frontend/node_modules/  # Should be excluded
   ```

---

## Additional Optimizations

### Use .databricksignore
A `.databricksignore` file has been created to automatically exclude unnecessary files:

```bash
cat .databricksignore
```

### Incremental Frontend Builds
If frontend builds are slow:

```bash
# Cache node_modules
cd frontend
npm ci  # Faster than npm install

# Use Next.js cache
# Don't delete .next between builds (only for deploy)
```

### Parallel uploads (advanced)
For the bundled approach, you could parallelize uploads:

```bash
# Upload API and frontend simultaneously
databricks workspace import-dir api/ /Workspace/.../api &
databricks workspace import-dir frontend/ /Workspace/.../frontend &
wait
```

---

## Summary

**For most users**: Use `deploy-git.sh` (fastest, most reliable)  
**For quick tests**: Use `deploy-fast.sh` (no Git needed)  
**Avoid**: Original `deploy.sh` (10x slower)

**Questions?** Check the troubleshooting section above.

