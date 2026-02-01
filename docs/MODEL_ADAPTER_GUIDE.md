# Model Adapter Guide

## Overview

The **Model Adapter** layer provides a unified interface for calling different AI model providers while handling their unique request/response formats. This ensures the system works seamlessly with any model from your Databricks workspace without code changes.

## Supported Providers

| Provider | Models | Detection | Status |
|----------|--------|-----------|--------|
| **Databricks** | All Foundation Model APIs | URL contains `/serving-endpoints/` | ✅ Primary |
| **OpenAI** | GPT-3.5, GPT-4, GPT-4 Turbo | Name contains "gpt" or "openai" | ✅ Supported |
| **Anthropic** | Claude 2, Claude 3, Claude Sonnet 4 | Name contains "claude" or "anthropic" | ✅ Supported |
| **Meta** | Llama 2, Llama 3, Code Llama | Name contains "llama" or "meta" | ✅ Supported |
| **Google** | Gemini, PaLM 2 | Name contains "gemini", "palm", "google" | ✅ Supported |
| **Hugging Face** | Various models | Name contains "huggingface" or "hf-" | ✅ Supported |

## Architecture

### 1. **Automatic Provider Detection**

The adapter automatically detects the provider based on:
- Model name keywords
- Endpoint URL patterns
- Databricks workspace indicators

```python
from model_adapter import detect_provider

provider = detect_provider("databricks-meta-llama-3-1-70b-instruct", 
                          "https://workspace.cloud.databricks.com/serving-endpoints/...")
# Returns: ModelProvider.DATABRICKS
```

### 2. **Request Format Adaptation**

Different providers require different request formats:

#### Databricks / OpenAI Format
```json
{
  "messages": [
    {"role": "user", "content": "Your prompt"}
  ],
  "max_tokens": 4000,
  "temperature": 0.1
}
```

#### Anthropic Format
```json
{
  "messages": [
    {"role": "user", "content": "Your prompt"}
  ],
  "max_tokens": 4000,
  "temperature": 0.1,
  "anthropic_version": "2023-06-01"
}
```

#### Google Gemini Format
```json
{
  "contents": [
    {"parts": [{"text": "Your prompt"}]}
  ],
  "generationConfig": {
    "maxOutputTokens": 4000,
    "temperature": 0.1
  }
}
```

#### Hugging Face Format
```json
{
  "inputs": "Your prompt",
  "parameters": {
    "max_new_tokens": 4000,
    "temperature": 0.1,
    "return_full_text": false
  }
}
```

The adapter **automatically formats requests** based on the detected provider.

### 3. **Response Parsing**

Different providers return different response structures:

| Provider | Response Path |
|----------|---------------|
| Databricks/OpenAI | `choices[0].message.content` |
| Anthropic | `content[0].text` |
| Meta/Llama | `generation` or `choices[0].message.content` |
| Google Gemini | `candidates[0].content.parts[0].text` |
| Hugging Face | `[0].generated_text` |

The adapter **automatically parses responses** from all these formats.

### 4. **Headers Configuration**

Different providers use different authentication methods:

```python
# Databricks, OpenAI, Google, Hugging Face
{
  "Authorization": "Bearer {token}",
  "Content-Type": "application/json"
}

# Anthropic
{
  "x-api-key": "{token}",
  "Content-Type": "application/json",
  "anthropic-version": "2023-06-01"
}
```

The adapter **automatically sets correct headers** for each provider.

## How It Works

### In `sql_extractor.py` and `json_extractor.py`:

```python
from model_adapter import detect_provider, format_request, get_headers, parse_response

# 1. Detect provider automatically
provider = detect_provider(model_name, endpoint_url)

# 2. Format request for that provider
payload = format_request(provider, prompt, max_tokens, temperature)

# 3. Get provider-specific headers
headers = get_headers(provider, api_token)

# 4. Make API call
response = requests.post(endpoint_url, headers=headers, json=payload)

# 5. Parse response automatically
generated_text = parse_response(provider, response.json())
```

## Benefits

### ✅ **Zero Configuration**
- No need to configure model-specific settings
- Works with any model in your Databricks workspace
- Automatic format detection and conversion

### ✅ **Backward Compatible**
- Existing configured models continue to work
- Fallback parsing for unknown formats
- No breaking changes to current implementation

### ✅ **Extensible**
- Easy to add new providers
- Provider-specific logic is isolated
- Future-proof architecture

### ✅ **Robust Error Handling**
- Multiple parsing strategies (primary + fallback)
- Detailed error messages with provider context
- Graceful degradation

## Context Limit Detection

The system automatically estimates context limits based on model names:

| Model Pattern | Context Limit |
|---------------|---------------|
| Contains "claude" | 150,000 chars |
| Contains "gpt-4" | 120,000 chars |
| Contains "gemini" | 120,000 chars |
| Contains "llama" or "meta" | 96,000 chars |
| Default | 96,000 chars |

## Usage Examples

### Using Databricks Foundation Models (Recommended)

```python
# Models accessed through Databricks workspace
# Adapter automatically detects: ModelProvider.DATABRICKS

model_name = "databricks-meta-llama-3-3-70b-instruct"
endpoint_url = "https://workspace.cloud.databricks.com/serving-endpoints/llama-70b/invocations"

# The adapter handles everything automatically!
result = await call_model_endpoint(endpoint_url, sql_files, api_token, model_name=model_name)
```

### Direct Provider Access (Advanced)

If you want to access providers directly (not through Databricks):

```python
# OpenAI Direct
model_name = "gpt-4"
endpoint_url = "https://api.openai.com/v1/chat/completions"
# Adapter detects: ModelProvider.OPENAI

# Anthropic Direct  
model_name = "claude-3-sonnet"
endpoint_url = "https://api.anthropic.com/v1/messages"
# Adapter detects: ModelProvider.ANTHROPIC
```

## Debugging

The adapter logs helpful information:

```
[MODEL] Detected provider: databricks for endpoint: https://workspace.cloud.databricks.com/...
[MODEL] Request format: databricks, prompt length: 15234 chars
[MODEL] Response status: 200
[MODEL] Response keys: ['id', 'object', 'created', 'model', 'choices', 'usage']
[MODEL] Generated text length: 2345 chars
```

If parsing fails:
```
[MODEL] WARNING: Adapter couldn't parse response, trying fallback parsing
[MODEL] ERROR: Unknown response format. Provider: databricks, Keys: [...]
```

## Implementation Files

| File | Purpose |
|------|---------|
| `api/model_adapter.py` | Core adapter logic with provider detection and format conversion |
| `api/sql_extractor.py` | SQL extraction using adapter |
| `api/json_extractor.py` | Power BI JSON extraction using adapter |

## Migration Impact

### **✅ No Changes Required**

The adapter is **fully backward compatible**:

1. **Configured models** (in environment variables) continue to work
2. **Workspace models** (from Databricks) now work automatically
3. **Response parsing** has multiple fallbacks
4. **Error handling** is enhanced with provider context

### **✨ New Capabilities**

- ✅ Use **any foundation model** from your Databricks workspace
- ✅ No configuration needed for new models
- ✅ Automatic format handling for all providers
- ✅ Better error messages with provider information

## Testing

To test with different providers:

1. **Select a model** from any provider in the Extract Dependencies page
2. **Provider is auto-detected** from model name and URL
3. **Request/response** is automatically formatted
4. **Extraction works** regardless of provider

## Future Enhancements

Potential additions to the adapter:

- [ ] **Streaming responses** for real-time extraction
- [ ] **Retry logic** with exponential backoff
- [ ] **Token counting** for cost optimization
- [ ] **Rate limiting** per provider
- [ ] **Caching** of provider detection
- [ ] **Provider-specific optimizations** (e.g., Claude's long context)

## Troubleshooting

### Issue: "Unknown response format"

**Solution**: Check the provider logs to see what format was returned. The adapter will show the response keys. You may need to add a new parsing strategy.

### Issue: "Model API call failed: 401"

**Solution**: Check authentication headers. Some providers use different auth methods (Bearer token vs API key).

### Issue: Context too large

**Solution**: The adapter automatically estimates context limits. If you hit limits, split your files or use a model with larger context (Claude, GPT-4).

### Issue: Provider not detected correctly

**Solution**: The adapter relies on model names and URLs. Ensure your model name contains recognizable keywords ("llama", "claude", "gpt", etc.).

## Summary

The Model Adapter provides a **seamless, zero-configuration** way to work with any AI model provider. It automatically:

1. ✅ **Detects** the provider from model name and URL
2. ✅ **Formats** requests in provider-specific format
3. ✅ **Sets** correct authentication headers
4. ✅ **Parses** responses from any format
5. ✅ **Handles** errors with provider context

**Result**: You can use any foundation model from your Databricks workspace without changing any code! 🎉

