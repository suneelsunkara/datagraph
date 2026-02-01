# Security Setup Guide

## 🔐 Secure Token Management

**Important:** Your Databricks token has been removed from the deployment scripts for security.

---

## ✅ Quick Setup (2 Minutes)

### Step 1: Create Your .env File

```bash
# Copy the template
cp env.template .env
```

### Step 2: Add Your Token

Edit `.env` and replace `your-databricks-token-here` with your actual token:

```bash
# Get your token from: Databricks UI → Settings → Developer → Access Tokens
DATABRICKS_TOKEN=your-databricks-token-here
```

### Step 3: Done!

All deployment scripts will now automatically use your token from `.env`.

---

## 🛡️ Security Features

### ✅ What's Protected

1. **`.env` is gitignored** - Never committed to repository
2. **Tokens read from environment** - No hardcoded values in scripts
3. **Fallback prompts** - If `.env` missing, scripts prompt securely
4. **Template provided** - `env.template` shows what to configure

### ✅ How It Works

**With .env file (recommended):**
```bash
# Scripts automatically load from .env
./deploy-api.sh
# ✅ Using DATABRICKS_TOKEN from environment
```

**Without .env file:**
```bash
# Scripts will prompt for token
./deploy-api.sh
# ⚠️  DATABRICKS_TOKEN not found in environment
# Please enter your Databricks Personal Access Token:
# Token: [hidden input]
```

**With environment variable:**
```bash
# Set temporarily
export DATABRICKS_TOKEN="your-token"
./deploy-api.sh
# ✅ Using DATABRICKS_TOKEN from environment
```

---

## 📝 Configuration Options

### Option 1: .env File (Recommended)

**Best for:** Local development, persistent configuration

```bash
# Create .env
cp env.template .env

# Edit with your values
nano .env  # or your preferred editor
```

**Benefits:**
- ✅ Token persists across sessions
- ✅ All scripts automatically use it
- ✅ Can configure all settings at once
- ✅ Never committed to git

### Option 2: Environment Variables

**Best for:** CI/CD, temporary setups

```bash
# Set in current shell
export DATABRICKS_TOKEN="your-token"
export DATABRICKS_HOST="https://e2-demo-west.cloud.databricks.com"

# Run scripts
./deploy-all.sh
```

**Benefits:**
- ✅ Good for automation
- ✅ No files to manage
- ✅ Easy to rotate

### Option 3: Interactive Prompt

**Best for:** One-time use, testing

```bash
# Just run scripts
./deploy-api.sh
# They will prompt for token
```

**Benefits:**
- ✅ No setup needed
- ✅ Token not stored anywhere
- ✅ Most secure for one-off tasks

---

## 🔑 Getting Your Databricks Token

### Step 1: Open Databricks UI

Go to: https://e2-demo-west.cloud.databricks.com/

### Step 2: Generate Token

1. Click **Settings** (gear icon)
2. Click **Developer**
3. Click **Access Tokens**
4. Click **Generate New Token**
5. Name: `datagraph-deployment`
6. Lifetime: 90 days (or as per policy)
7. Click **Generate**
8. **Copy the token** (you won't see it again!)

### Step 3: Save to .env

```bash
# Add to your .env file
DATABRICKS_TOKEN=dapi...your-token-here
```

---

## 🧪 Testing Your Setup

### Test 1: Verify .env is Loaded

```bash
# Run any script
./setup-secrets.sh

# Look for this message:
# ✅ Using DATABRICKS_TOKEN from environment
```

### Test 2: Check Token Works

```bash
# Export if not using .env
export DATABRICKS_HOST="https://e2-demo-west.cloud.databricks.com"
export DATABRICKS_TOKEN="your-token"

# Test with databricks CLI
databricks secrets list-scopes

# Should list your secret scopes (or empty list if none exist)
```

### Test 3: Run Deployment

```bash
# This should work without prompting for token
./deploy-all.sh
```

---

## 🔒 Best Practices

### ✅ DO

- ✅ **Use .env file** for local development
- ✅ **Add .env to .gitignore** (already done)
- ✅ **Rotate tokens regularly** (every 90 days)
- ✅ **Use Service Principal tokens** for production (see AUTHENTICATION_SETUP.md)
- ✅ **Keep token secret** - never share or commit
- ✅ **Set appropriate token lifetime** (shorter is better)

### ❌ DON'T

- ❌ **Never commit .env** to git
- ❌ **Don't share tokens** in Slack, email, etc.
- ❌ **Don't use personal tokens** in production (use Service Principal)
- ❌ **Don't hardcode tokens** in scripts
- ❌ **Don't reuse tokens** across environments

---

## 📂 File Security Checklist

### Already Configured ✅

- [x] `.env` added to `.gitignore`
- [x] `env.template` created (no secrets)
- [x] All scripts updated to read from environment
- [x] Fallback prompts for missing tokens
- [x] Secure input (passwords hidden with `read -sp`)

### You Need To Do ⏳

- [ ] Create your `.env` file: `cp env.template .env`
- [ ] Add your Databricks token to `.env`
- [ ] Verify `.env` is not tracked by git: `git status`
- [ ] Test deployment: `./setup-secrets.sh`

---

## 🐛 Troubleshooting

### "Token not found" Error

**Symptom:**
```
⚠️  DATABRICKS_TOKEN not found in environment
Please enter your Databricks Personal Access Token:
```

**Solutions:**
1. **Check .env exists:**
   ```bash
   ls -la .env
   # If not found: cp env.template .env
   ```

2. **Check .env has token:**
   ```bash
   grep DATABRICKS_TOKEN .env
   # Should show: DATABRICKS_TOKEN=dapi...
   ```

3. **Check .env format:**
   - No spaces around `=`
   - No quotes around value
   - Correct: `DATABRICKS_TOKEN=dapi123`
   - Wrong: `DATABRICKS_TOKEN = "dapi123"`

### ".env not loading" Error

**If scripts don't load .env:**

```bash
# Load manually
export $(cat .env | grep -v '^#' | xargs)

# Then run script
./deploy-api.sh
```

### "Invalid token" Error

**Symptoms:**
```
Error: token is invalid or has expired
```

**Solutions:**
1. **Generate new token** in Databricks UI
2. **Update .env** with new token
3. **Re-run script**

---

## 🔄 Rotating Tokens

### When to Rotate

- ✅ Every 90 days (at minimum)
- ✅ When token may be compromised
- ✅ When team member leaves
- ✅ After major security events

### How to Rotate

1. **Generate new token** in Databricks UI
2. **Update .env:**
   ```bash
   # Edit .env
   nano .env
   # Replace old token with new one
   ```
3. **Test new token:**
   ```bash
   ./setup-secrets.sh
   ```
4. **Revoke old token** in Databricks UI

---

## 📊 Environment Files Summary

| File | Purpose | Committed to Git? |
|------|---------|-------------------|
| `env.template` | Template showing required variables | ✅ Yes |
| `.env` | Your actual credentials | ❌ No (gitignored) |
| `.gitignore` | Ensures .env not committed | ✅ Yes |

---

## 🎯 Quick Commands

```bash
# Setup
cp env.template .env
nano .env  # Add your token

# Verify
cat .env | grep DATABRICKS_TOKEN

# Test
./setup-secrets.sh

# If working, you'll see:
# ✅ Using DATABRICKS_TOKEN from environment
```

---

## 📚 Related Documentation

- **[AUTHENTICATION_SETUP.md](AUTHENTICATION_SETUP.md)** - OAuth and Service Principal setup
- **[DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md)** - Complete deployment instructions
- **[QUICKSTART.md](QUICKSTART.md)** - 15-minute deployment guide

---

## ✅ Security Checklist

- [ ] Created `.env` file from template
- [ ] Added Databricks token to `.env`
- [ ] Verified `.env` is in `.gitignore`
- [ ] Tested token with `./setup-secrets.sh`
- [ ] Confirmed scripts load token automatically
- [ ] Set calendar reminder to rotate token in 90 days
- [ ] Documented token location for team (but not the actual token!)

---

**Your tokens are now secure!** 🔐

All hardcoded tokens have been removed and replaced with environment variable management.

**Last Updated:** November 2024

