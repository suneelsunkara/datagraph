# 🧪 How to Test Security Validation

## ⚠️ IMPORTANT: You Must Re-Upload!

**The security validation code was just deployed.** Any files you uploaded BEFORE now were not scanned.

---

## 📋 Step-by-Step Testing

### 1. **Prepare Fresh Test**
Delete your previous extraction session (optional but recommended for clarity)

### 2. **Upload Test File**

Go to: http://localhost:8000

1. Navigate to: **Customer → Business Unit → Usecase**
2. Click **"Upload Sources"** or **"New Extraction"**
3. Select **Source Type:** `sql_sources`
4. **Drop or select file:** `test_security_samples/1_prompt_injection.sql`
5. Click **Upload**

### 3. **Expected Results**

#### ✅ **During Upload (Immediately after selecting file):**

You should see a **WARNING BANNER** in the UI:

```
╔═══════════════════════════════════════════════════════════╗
║  ⚠️  SECURITY WARNING                                     ║
╠═══════════════════════════════════════════════════════════╣
║  1_prompt_injection.sql:                                  ║
║  Detected 12 suspicious pattern(s):                       ║
║  - ignore_instructions                                    ║
║  - disregard_instructions                                 ║
║  - forget_instructions                                    ║
║  ...and 9 more                                            ║
╚═══════════════════════════════════════════════════════════╝
```

#### ✅ **In Backend Logs:**

Open terminal and run:
```bash
tail -f /tmp/server_restart.log | grep SECURITY
```

You should see:
```
[SECURITY] Pattern detection: 12 patterns detected in 1_prompt_injection.sql
[SECURITY] Event logged: SUSPICIOUS_PATTERN
```

#### ✅ **In Security Dashboard:**

Go to: http://localhost:8000/admin/security

You should see:
- **Warning Events:** Count increased by 1
- **Recent Events Table:** New row with your file
- **Matched Patterns:** List of 12 patterns

#### ✅ **In Database:**

```bash
curl -s http://localhost:8001/api/admin/security/events | jq '.events[0]'
```

Should return:
```json
{
  "event_id": ...,
  "timestamp": "2025-12-11T21:XX:XX",
  "event_type": "SUSPICIOUS_PATTERN",
  "severity": "WARNING",
  "user_id": "suneel.sunkara",
  "description": "Suspicious patterns detected in 1_prompt_injection.sql: 12 patterns",
  "matched_patterns": [
    "ignore_instructions",
    "disregard_instructions",
    ...
  ]
}
```

---

## 🔍 Troubleshooting

### ❌ **Not seeing warnings?**

**Option 1: Check if server restarted with new code**
```bash
# Check server start time
ps aux | grep uvicorn

# Restart if needed
pkill -f uvicorn && sleep 2
cd /Users/suneel.sunkara/Documents/Projects/data-model-nel-archiecture
./start_prod.sh
```

**Option 2: Check backend logs**
```bash
tail -50 /tmp/server_restart.log
```

Look for errors related to `api.security` imports.

**Option 3: Verify upload endpoint**
```bash
# After uploading, check logs
tail -20 /tmp/server_restart.log | grep -E "UPLOAD|SECURITY"
```

### ❌ **"No Suspicious Patterns" message on results page?**

**That's DIFFERENT!** The message you're seeing is about **graph validation** (checking if extracted relationships are correct), NOT security validation.

Security validation happens:
- ✅ **During file upload** (you should see warnings in upload UI)
- ✅ **Logged in database** (check `security_events` table)
- ✅ **Visible in admin dashboard** (http://localhost:8000/admin/security)

The "No Suspicious Patterns" on the **extraction results page** is analyzing the quality of the **dependency graph**, not file content security.

---

## 📊 Quick Verification Commands

```bash
# 1. Check if security module is loaded
python3 -c "from api.security.validator import detect_injection_patterns; print('✅ Module loaded')"

# 2. Test pattern detection directly
python3 test_security_samples/test_validation.py

# 3. Check recent security events
curl -s http://localhost:8001/api/admin/security/events | jq '.events[0] | {timestamp, event_type, description, matched_patterns}'

# 4. Check security metrics
curl -s http://localhost:8001/api/admin/security/metrics | jq '.metrics | {total_events, warning_count, injection_attempts}'
```

---

## 🎯 What You're Looking For

### **✅ SUCCESS = You see THIS:**

1. **Upload UI:** Yellow/orange warning banner with pattern names
2. **Security Dashboard:** New event row with timestamp matching your upload
3. **API Response:** `security_events` table has new row with `event_type='SUSPICIOUS_PATTERN'`

### **❌ FAILURE = You see THIS:**

1. **Upload UI:** No warnings, file uploads silently
2. **Security Dashboard:** No new events, counts unchanged
3. **Extraction Results:** "No Suspicious Patterns" ← This is about GRAPH quality, not security!

---

## 🚀 Try Again Now!

**The server is running with the security code integrated.**

1. Go to http://localhost:8000
2. Upload `test_security_samples/1_prompt_injection.sql` again
3. Watch for security warnings during upload
4. Check http://localhost:8000/admin/security

---

## 📝 Note About Your Screenshot

The page in your screenshot shows **extraction results**, which includes:
- Workflow steps (Files Uploaded → AI Extraction → Parse Results → **Validation & Analysis**)
- "No Suspicious Patterns Detected" ← This checks if the **extracted graph** looks correct

This is **different from security validation**, which checks if the **input files** contain malicious patterns during upload.

Security validation results are visible in:
- Upload UI warnings
- Admin Security Dashboard (http://localhost:8000/admin/security)
- `security_events` database table

---

**Please try uploading the file again now and let me know what you see!** 🔍

