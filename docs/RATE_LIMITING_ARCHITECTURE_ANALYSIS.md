# Rate Limiting Architecture: Gateway vs. Application Layer

## 🏗️ Current Architecture

### **Databricks AI Gateway Rate Limiting** (What You Have)
From the screenshot you shared:
- **Location**: Databricks Foundation Model Serving Endpoint (`databricks-claude-sonnet-4-5`)
- **Status**: "Not enabled" (but available)
- **Granularity**: Per serving endpoint
- **What it protects**: Direct API calls to the model endpoint
- **Pricing model**: Pay-per-token (47.143 DBUs input, 235.715 DBUs output)

### **Our Application Rate Limiting** (What We Built)
- **Location**: FastAPI application layer (`api/main.py`)
- **Status**: Partially implemented (only upload tracking)
- **Granularity**: Per user, per action type
- **What it protects**: Application-level workflows

---

## 🎯 CRITICAL INSIGHT: They Protect Different Things!

| Layer | Gateway Rate Limit | Our App Rate Limit |
|-------|-------------------|-------------------|
| **Protects** | Model API calls | User workflows |
| **Measures** | Requests/second or requests/minute to the model endpoint | Extractions/uploads per user per hour |
| **Cost Control** | ✅ Direct DBU cost control | ✅ Indirect cost control (prevents workflow spam) |
| **Granularity** | Per endpoint (all users combined) | Per user (individual quotas) |
| **Failure Mode** | HTTP 429 from Gateway | HTTP 429 from app before model call |
| **Use Case** | Prevent overwhelming the model endpoint | Prevent individual users from abusing the system |

---

## ❌ **What We're DUPLICATING** (Overlapping Protection)

### 1. **Extraction Rate Limiting**
- **Gateway**: Limits model calls per second/minute
- **Our App**: Limits extractions per user per hour
- **Overlap**: Both prevent excessive model calls
- **Recommendation**: **Keep both** (defense in depth)
  - Gateway = Technical protection (prevent endpoint overload)
  - App = Business logic protection (fair usage per user)

---

## ✅ **What We're UNIQUELY Protecting** (No Duplication)

### 1. **Upload Rate Limiting** ✅
- **Gateway doesn't protect**: Uploads don't involve model calls (yet)
- **Our app protects**: Prevents users from spamming file uploads
- **Unique value**: Protects storage, database writes, pre-processing compute

### 2. **Merge Rate Limiting** ✅
- **Gateway doesn't protect**: Merge is pure data processing (no model call)
- **Our app protects**: Prevents compute abuse on merge operations
- **Unique value**: Protects backend resources

### 3. **Pre-Gateway Validation** ✅
- **Our app**: Validates files, detects injection patterns BEFORE calling the model
- **Gateway**: Only sees the final API request
- **Unique value**: Prevents wasting DBUs on malicious inputs

### 4. **Per-User Fairness** ✅
- **Gateway**: Rate limit is shared across all users (if enabled)
- **Our app**: Each user gets their own quota (10 extractions/hour)
- **Unique value**: Prevents one user from monopolizing resources

---

## 🚨 **What We're MISSING** (Critical Gaps)

### 1. ❌ **Gateway Input/Output Guardrails** (Available but Not Enabled)
**From your screenshot:**
- **Input guardrails**: Preview, **Not enabled**
- **Output guardrails**: Preview, **Not enabled**

**What Databricks Gateway Guardrails Do:**
- **Input guardrails**: Block malicious prompts before they reach the model
  - Prompt injection detection
  - PII/sensitive data filtering
  - Toxicity filtering
  - Custom regex/keyword blocking

- **Output guardrails**: Filter model responses
  - PII redaction in responses
  - Toxicity filtering
  - Custom content filtering

**Why This Matters:**
- ✅ **Our input validation** (in `validator.py`) detects injection patterns in uploaded files
- ❌ **Gateway input guardrails** would protect against injection in the PROMPTS we send
- ❌ **Gateway output guardrails** would filter model responses for safety

**The Gap:**
Even if we validate the UPLOADED FILES, a malicious actor could:
1. Upload a clean file (passes our validation)
2. Then modify the extraction request to inject malicious prompts
3. Our current code doesn't validate the FINAL PROMPT sent to the model

**Recommendation**: ✅ **Enable Gateway Input Guardrails**
- Defense in depth: Our validation + Gateway validation
- Gateway sees the actual prompt sent to the model (we only see uploaded files)

---

### 2. ❌ **No Prompt Validation** (Critical Security Gap!)

**Current Flow:**
```python
# In sql_extractor.py, json_extractor.py, etc.
prompt = create_model_prompt(sql_files)  # ⚠️ No validation!
response = requests.post(endpoint_url, json={"messages": [{"content": prompt}]})
```

**The Problem:**
- We validate UPLOADED FILE content ✅
- We DON'T validate the FINAL PROMPT sent to the model ❌

**Attack Vector:**
1. User uploads a clean `schema.sql` file (passes validation)
2. File contains: `CREATE TABLE orders (id INT, amount DECIMAL);`
3. Our extractor creates this prompt:
   ```
   <user_input>
   CREATE TABLE orders (id INT, amount DECIMAL);
   </user_input>
   
   Extract schema and output JSON.
   ```
4. **BUT** if an attacker could somehow inject into the prompt construction:
   - Via filename manipulation
   - Via special characters in SQL content
   - Via upstream data corruption

**What's Missing:**
```python
# BEFORE sending to model:
from api.security.validator import validate_prompt

prompt = create_model_prompt(sql_files)

# ⚠️ THIS DOESN'T EXIST YET:
is_safe, warnings = validate_prompt(prompt)
if not is_safe:
    log_security_event(...)
    raise HTTPException(400, "Prompt contains suspicious patterns")

response = requests.post(endpoint_url, ...)
```

---

### 3. ❌ **No Output Validation in Extractors** (Partially Missing)

**What We Said We Did:**
> "For output validation: Should I modify the existing extractor response parsing in sql_extractor.py and json_extractor.py? **Yes**"

**What Actually Exists:**
- `api/security/validator.py` has `validate_extraction_output()` function ✅
- But it's **NOT CALLED** in any of the 8 extractors ❌

**Where it should be called:**
1. `sql_extractor.py` - after parsing model response
2. `json_extractor.py` - after parsing model response
3. `pbix_extractor.py` - after parsing model response
4. `vision_extractor.py` - after parsing model response
5. `databricks_catalog_extractor.py` - after extracting from catalog
6. `sql_extractor_hierarchical.py` - after hierarchical extraction
7. `pbix_extractor_hierarchical.py` - after hierarchical extraction
8. `metadata_extractor.py` - after metadata extraction

**The Risk:**
- Model could return malicious data (e.g., XSS in table names, SQL injection in descriptions)
- We parse and store it without validation
- Could corrupt the graph database or frontend rendering

---

### 4. ❌ **No DBU Cost Tracking**

**What We Know:**
- Claude Sonnet 4.5 costs **47.143 DBUs per 1M input tokens**, **235.715 DBUs per 1M output tokens**
- We track number of extractions ✅
- We DON'T track actual DBU costs ❌

**What's Missing:**
```python
# After model call, parse usage:
response_json = response.json()
input_tokens = response_json.get("usage", {}).get("prompt_tokens", 0)
output_tokens = response_json.get("usage", {}).get("completion_tokens", 0)

# Calculate DBU cost
input_dbus = (input_tokens / 1_000_000) * 47.143
output_dbus = (output_tokens / 1_000_000) * 235.715
total_dbus = input_dbus + output_dbus

# Store in database
log_extraction_cost(
    user_id=user_id,
    session_id=session_id,
    model_name=model_name,
    input_tokens=input_tokens,
    output_tokens=output_tokens,
    dbu_cost=total_dbus
)
```

**Why This Matters:**
- Can't show cost per user on admin dashboard
- Can't set budget limits per user/org
- Can't alert on cost anomalies
- Can't charge back costs to business units

---

### 5. ❌ **No Per-User or Per-Org Budget Limits**

**Current Rate Limit:**
- 10 extractions/hour per user ✅

**What's Missing:**
- No monthly DBU budget per user
- No monthly DBU budget per business unit
- No cost alerts ("User X spent 1000 DBUs this month")
- No automatic throttling when budget is reached

**Example Business Logic:**
```python
# Check if user has budget remaining
user_budget = get_user_budget(user_id)  # e.g., 500 DBUs/month
user_spent = get_user_spent_this_month(user_id)

if user_spent >= user_budget:
    raise HTTPException(
        status_code=402,  # Payment Required
        detail=f"Monthly budget exceeded. Used {user_spent:.2f}/{user_budget:.2f} DBUs"
    )
```

---

### 6. ❌ **No Coordination Between App and Gateway Rate Limits**

**The Problem:**
- If Gateway rate limit = 60 requests/minute
- If our app allows 10 extractions/hour per user
- And each extraction = 3 model calls (ensemble)
- Then 3 users extracting simultaneously = 9 calls in ~10 seconds
- But we don't know if we're about to hit the Gateway limit

**What's Missing:**
- Pre-flight check: "Will this extraction exceed Gateway capacity?"
- Intelligent queuing: "Gateway is at 80% capacity, queue this request"
- Retry logic: "Gateway returned 429, retry with exponential backoff"

**Current Behavior:**
```python
# We just try to call the model:
response = requests.post(endpoint_url, ...)

# If Gateway returns 429 (rate limit):
if response.status_code == 429:
    # ⚠️ We probably just return an error to the user
    # No retry, no queue, no intelligence
```

**Better Behavior:**
```python
from api.utils.retry_with_backoff import retry_with_exponential_backoff

@retry_with_exponential_backoff(
    max_retries=3,
    initial_delay=5,
    status_codes=[429, 503]
)
def call_model_with_retry(endpoint_url, payload, headers):
    return requests.post(endpoint_url, json=payload, headers=headers)
```

---

### 7. ❌ **No Quality of Service (QoS) Tiers**

**Current Behavior:**
- All users are equal
- First come, first served
- No priority queue

**What's Missing:**
```python
# Example QoS tiers
TIER_LIMITS = {
    'free': {'extractions_per_hour': 5, 'dbu_budget_monthly': 100},
    'basic': {'extractions_per_hour': 10, 'dbu_budget_monthly': 500},
    'pro': {'extractions_per_hour': 50, 'dbu_budget_monthly': 5000},
    'enterprise': {'extractions_per_hour': 1000, 'dbu_budget_monthly': 100000}
}

user_tier = get_user_tier(user_id)
user_limits = TIER_LIMITS[user_tier]

if extraction_count_this_hour >= user_limits['extractions_per_hour']:
    raise HTTPException(429, f"Tier {user_tier} limit reached. Upgrade for more.")
```

---

### 8. ❌ **No Real-Time Gateway Metrics Visibility**

**What's Missing:**
- Can't see Gateway's current request rate
- Can't see how close we are to Gateway limits
- Can't display "Model capacity: 70%" on the UI
- Can't make intelligent routing decisions (e.g., use backup model if primary is overloaded)

**What You'd Need:**
```python
# Query Databricks system tables for Gateway metrics
gateway_metrics = get_gateway_metrics("databricks-claude-sonnet-4-5")
# Returns: {current_rps: 45, limit_rps: 60, error_rate: 0.02}

if gateway_metrics['current_rps'] > gateway_metrics['limit_rps'] * 0.8:
    # Warn user: "Model is currently busy. Your request may be queued."
    queue_extraction(session_id, user_id)
else:
    execute_extraction_immediately(session_id, user_id)
```

---

## 📋 **Summary: What You Should Do Next**

### 🔥 **Highest Priority (Security Gaps)**

1. ✅ **Enable Gateway Input Guardrails** (5 minutes)
   - Go to your Gateway settings
   - Enable "Input guardrails" (currently Preview, Not enabled)
   - Configure prompt injection detection

2. ✅ **Add Prompt Validation Before Model Calls** (30 minutes)
   - Create `validate_prompt()` function
   - Call it in all extractors before sending to model
   - Log suspicious prompts

3. ✅ **Add Output Validation in All Extractors** (1 hour)
   - Call existing `validate_extraction_output()` function
   - Implement in all 8 extractors
   - Log suspicious outputs

### 💰 **High Priority (Cost Control)**

4. ✅ **Add DBU Cost Tracking** (2 hours)
   - Parse token usage from model responses
   - Calculate DBU costs
   - Store in new `extraction_costs` table
   - Show on admin dashboard

5. ✅ **Add Per-User Budget Limits** (1 hour)
   - Add `monthly_dbu_budget` to users table
   - Check budget before extraction
   - Send alerts at 80%, 100%

### 🔧 **Medium Priority (Reliability)**

6. ✅ **Add Extraction Rate Limiting** (15 minutes)
   - Add `check_rate_limit(user_id, 'extraction')` to `/api/extract-dependencies`
   - Already coded, just needs to be called

7. ✅ **Add Retry Logic for Gateway 429s** (1 hour)
   - Implement exponential backoff
   - Handle Gateway rate limit errors gracefully
   - Queue requests when Gateway is busy

### 🎯 **Lower Priority (Nice to Have)**

8. Add QoS tiers (user tiers with different limits)
9. Add real-time Gateway metrics visibility
10. Add intelligent request queuing based on Gateway capacity

---

## 🎨 **Architectural Recommendation: Defense in Depth**

```
┌─────────────────────────────────────────────────────────────┐
│                         USER REQUEST                          │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│  Layer 1: Upload Validation (Our App)                        │
│  ✅ File size limits                                         │
│  ✅ File content pattern detection                           │
│  ✅ Upload rate limiting (50/hour)                           │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│  Layer 2: Extraction Rate Limiting (Our App)                 │
│  ⚠️  Should add: 10 extractions/hour per user                │
│  ⚠️  Should add: DBU budget checks                           │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│  Layer 3: Prompt Validation (Our App)                        │
│  ❌ Missing: Validate final prompt before sending to model   │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│  Layer 4: Gateway Input Guardrails (Databricks)              │
│  ❌ Not enabled: Prompt injection detection at Gateway       │
│  ❌ Not enabled: PII/toxicity filtering at Gateway           │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│  Layer 5: Gateway Rate Limiting (Databricks)                 │
│  ❌ Not enabled: Request/second or request/minute limits     │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│  Layer 6: Model Call (Claude Sonnet 4.5)                     │
│  💰 47.143 DBUs per 1M input tokens                          │
│  💰 235.715 DBUs per 1M output tokens                        │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│  Layer 7: Gateway Output Guardrails (Databricks)             │
│  ❌ Not enabled: PII redaction, toxicity filtering           │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│  Layer 8: Output Validation (Our App)                        │
│  ❌ Missing: Validate model response before storing          │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│  Layer 9: Audit Logging (Our App)                            │
│  ✅ Security events logged                                   │
│  ✅ User actions tracked                                     │
│  ⚠️  Missing: DBU costs per extraction                       │
└─────────────────────────────────────────────────────────────┘
```

---

## 🎯 **TL;DR: Critical Gaps**

| Layer | Status | Impact | Effort | Priority |
|-------|--------|--------|--------|----------|
| Gateway Input Guardrails | ❌ Not Enabled | 🔴 HIGH | 5 min | 1️⃣ |
| Prompt Validation | ❌ Missing | 🔴 HIGH | 30 min | 2️⃣ |
| Output Validation | ❌ Not Called | 🔴 HIGH | 1 hour | 3️⃣ |
| DBU Cost Tracking | ❌ Missing | 🟡 MEDIUM | 2 hours | 4️⃣ |
| Extraction Rate Limit | ⚠️  Coded but not active | 🟡 MEDIUM | 15 min | 5️⃣ |
| Gateway Rate Limiting | ❌ Not Enabled | 🟡 MEDIUM | 5 min | 6️⃣ |
| Budget Limits | ❌ Missing | 🟢 LOW | 1 hour | 7️⃣ |
| Retry Logic | ❌ Missing | 🟢 LOW | 1 hour | 8️⃣ |

**You're right to question what we're missing! The app-level and Gateway-level protections serve DIFFERENT purposes and should BOTH be enabled for defense in depth.**

