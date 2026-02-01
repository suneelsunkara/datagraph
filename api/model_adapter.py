"""
Model Adapter Layer for Different AI Providers

Handles request/response format variations across:
- OpenAI (GPT models)
- Anthropic (Claude models)
- Meta (Llama models)
- Google (Gemini models)
- Hugging Face models

When accessed through Databricks Foundation Model APIs, all models use
a unified chat completions interface, but this adapter provides flexibility
for direct API access and future extensibility.
"""

from typing import Dict, Any, Optional
from enum import Enum


class ModelProvider(Enum):
    """Supported model providers"""
    OPENAI = "openai"
    ANTHROPIC = "anthropic"
    META = "meta"
    GOOGLE = "google"
    HUGGINGFACE = "huggingface"
    DATABRICKS = "databricks"  # Unified interface for all Databricks FM APIs
    UNKNOWN = "unknown"


def detect_provider(model_name: str, endpoint_url: str) -> ModelProvider:
    """
    Detect model provider from model name and endpoint URL
    
    Args:
        model_name: Name of the model
        endpoint_url: Model endpoint URL
    
    Returns:
        ModelProvider enum
    """
    name_lower = model_name.lower()
    url_lower = endpoint_url.lower()
    
    # Databricks Foundation Model APIs - unified interface
    if "databricks" in url_lower and "/serving-endpoints/" in url_lower:
        return ModelProvider.DATABRICKS
    
    # Provider-specific detection (for direct API access)
    if "gpt" in name_lower or "openai" in name_lower or "api.openai.com" in url_lower:
        return ModelProvider.OPENAI
    
    if "claude" in name_lower or "anthropic" in name_lower or "anthropic.com" in url_lower:
        return ModelProvider.ANTHROPIC
    
    if "llama" in name_lower or "meta" in name_lower:
        return ModelProvider.META
    
    if "gemini" in name_lower or "palm" in name_lower or "google" in name_lower:
        return ModelProvider.GOOGLE
    
    if "huggingface" in name_lower or "hf-" in name_lower or "huggingface.co" in url_lower:
        return ModelProvider.HUGGINGFACE
    
    return ModelProvider.UNKNOWN


def get_safe_parameters(model_name: str, max_tokens: int = 4000, temperature: float = 0.1) -> Dict[str, Any]:
    """
    Get safe parameters for a specific model, handling model-specific constraints
    
    Some models don't support certain parameters or have restrictions on values.
    This function returns only the parameters that are safe for the given model.
    
    Args:
        model_name: Name of the model
        max_tokens: Desired max tokens
        temperature: Desired temperature
    
    Returns:
        Dict of safe parameters
    """
    params = {}
    name_lower = model_name.lower()
    
    # Some models only support default temperature=1
    # Check for patterns that indicate temperature restrictions
    temperature_restricted_patterns = [
        'gpt-5',        # All GPT-5 variants (including mini)
        'gpt-4o-mini',  # GPT-4o-mini
        'gpt-4-mini',   # GPT-4-mini
    ]
    
    has_temperature_restriction = any(pattern in name_lower for pattern in temperature_restricted_patterns)
    
    if has_temperature_restriction:
        # These models only support temperature=1 (default)
        # Don't include temperature parameter to use default
        print(f"[MODEL_ADAPTER] Model {model_name} has temperature restrictions, using default")
    else:
        # Most models support custom temperature
        params['temperature'] = temperature
    
    # Max tokens is generally supported by all models
    params['max_tokens'] = max_tokens
    
    return params


def format_request(
    provider: ModelProvider,
    prompt: str,
    max_tokens: int = 4000,
    temperature: float = 0.1,
    model_name: str = "Unknown",
    **kwargs
) -> Dict[str, Any]:
    """
    Format request payload based on provider and model-specific constraints
    
    Args:
        provider: Model provider
        prompt: User prompt
        max_tokens: Maximum tokens to generate
        temperature: Sampling temperature
        model_name: Model name (for parameter validation)
        **kwargs: Additional provider-specific parameters
    
    Returns:
        Formatted request payload
    """
    
    # Get safe parameters for this specific model
    safe_params = get_safe_parameters(model_name, max_tokens, temperature)
    
    # Databricks Foundation Model APIs use unified chat completions format
    if provider == ModelProvider.DATABRICKS:
        payload = {
            "messages": [
                {
                    "role": "user",
                    "content": prompt
                }
            ]
        }
        # Add safe parameters
        payload.update(safe_params)
        return payload
    
    # OpenAI format (also used by many Databricks models)
    if provider == ModelProvider.OPENAI:
        payload = {
            "messages": [
                {
                    "role": "user",
                    "content": prompt
                }
            ]
        }
        payload.update(safe_params)
        return payload
    
    # Anthropic format
    if provider == ModelProvider.ANTHROPIC:
        payload = {
            "messages": [
                {
                    "role": "user",
                    "content": prompt
                }
            ],
            "anthropic_version": "2023-06-01"  # Anthropic-specific
        }
        payload.update(safe_params)
        return payload
    
    # Meta/Llama format (when accessed directly, not through Databricks)
    if provider == ModelProvider.META:
        payload = {
            "messages": [
                {
                    "role": "user",
                    "content": prompt
                }
            ]
        }
        payload.update(safe_params)
        return payload
    
    # Google Gemini format
    if provider == ModelProvider.GOOGLE:
        gen_config = {"maxOutputTokens": safe_params.get('max_tokens', max_tokens)}
        if 'temperature' in safe_params:
            gen_config['temperature'] = safe_params['temperature']
        
        return {
            "contents": [
                {
                    "parts": [
                        {"text": prompt}
                    ]
                }
            ],
            "generationConfig": gen_config
        }
    
    # Hugging Face Inference API format
    if provider == ModelProvider.HUGGINGFACE:
        hf_params = {
            "max_new_tokens": safe_params.get('max_tokens', max_tokens),
            "return_full_text": False
        }
        if 'temperature' in safe_params:
            hf_params['temperature'] = safe_params['temperature']
        
        return {
            "inputs": prompt,
            "parameters": hf_params
        }
    
    # Default: use chat completions format (most common)
    payload = {
        "messages": [
            {
                "role": "user",
                "content": prompt
            }
        ]
    }
    payload.update(safe_params)
    return payload


def parse_response(provider: ModelProvider, response_data: Dict[str, Any]) -> Optional[str]:
    """
    Parse model response based on provider format
    
    Args:
        provider: Model provider
        response_data: Raw response from API
    
    Returns:
        Generated text, or None if parsing failed
    """
    
    # Databricks Foundation Model APIs (unified format)
    if provider == ModelProvider.DATABRICKS:
        # Try OpenAI chat format (most common for Databricks)
        if "choices" in response_data and len(response_data["choices"]) > 0:
            choice = response_data["choices"][0]
            if "message" in choice:
                return choice["message"].get("content", "")
            elif "text" in choice:
                return choice["text"]
        
        # Try MLflow format
        if "predictions" in response_data and len(response_data["predictions"]) > 0:
            return response_data["predictions"][0]
        
        # Try direct text
        if "generated_text" in response_data:
            return response_data["generated_text"]
        if "text" in response_data:
            return response_data["text"]
    
    # OpenAI format
    if provider == ModelProvider.OPENAI:
        if "choices" in response_data and len(response_data["choices"]) > 0:
            choice = response_data["choices"][0]
            if "message" in choice:
                return choice["message"].get("content", "")
            elif "text" in choice:
                return choice["text"]
    
    # Anthropic format
    if provider == ModelProvider.ANTHROPIC:
        if "content" in response_data:
            content = response_data["content"]
            if isinstance(content, list) and len(content) > 0:
                return content[0].get("text", "")
            elif isinstance(content, str):
                return content
    
    # Meta/Llama format
    if provider == ModelProvider.META:
        if "generation" in response_data:
            return response_data["generation"]
        if "choices" in response_data and len(response_data["choices"]) > 0:
            return response_data["choices"][0].get("message", {}).get("content", "")
    
    # Google Gemini format
    if provider == ModelProvider.GOOGLE:
        if "candidates" in response_data and len(response_data["candidates"]) > 0:
            candidate = response_data["candidates"][0]
            if "content" in candidate:
                parts = candidate["content"].get("parts", [])
                if parts and "text" in parts[0]:
                    return parts[0]["text"]
    
    # Hugging Face format
    if provider == ModelProvider.HUGGINGFACE:
        if isinstance(response_data, list) and len(response_data) > 0:
            return response_data[0].get("generated_text", "")
        if "generated_text" in response_data:
            return response_data["generated_text"]
    
    # Fallback: try common response formats
    # This ensures backward compatibility with existing code
    if "choices" in response_data and len(response_data["choices"]) > 0:
        choice = response_data["choices"][0]
        if "message" in choice:
            return choice["message"].get("content", "")
        elif "text" in choice:
            return choice["text"]
    
    if "predictions" in response_data and len(response_data["predictions"]) > 0:
        return response_data["predictions"][0]
    
    if "generated_text" in response_data:
        return response_data["generated_text"]
    
    if "text" in response_data:
        return response_data["text"]
    
    # If all else fails, return None
    return None


def get_headers(provider: ModelProvider, api_token: str) -> Dict[str, str]:
    """
    Get HTTP headers based on provider
    
    Args:
        provider: Model provider
        api_token: API authentication token
    
    Returns:
        Dict of HTTP headers
    """
    
    # Databricks uses Bearer token
    if provider == ModelProvider.DATABRICKS:
        return {
            "Authorization": f"Bearer {api_token}",
            "Content-Type": "application/json"
        }
    
    # OpenAI uses Bearer token
    if provider == ModelProvider.OPENAI:
        return {
            "Authorization": f"Bearer {api_token}",
            "Content-Type": "application/json"
        }
    
    # Anthropic uses x-api-key header
    if provider == ModelProvider.ANTHROPIC:
        return {
            "x-api-key": api_token,
            "Content-Type": "application/json",
            "anthropic-version": "2023-06-01"
        }
    
    # Google uses different auth
    if provider == ModelProvider.GOOGLE:
        return {
            "Authorization": f"Bearer {api_token}",
            "Content-Type": "application/json"
        }
    
    # Hugging Face uses Bearer token
    if provider == ModelProvider.HUGGINGFACE:
        return {
            "Authorization": f"Bearer {api_token}",
            "Content-Type": "application/json"
        }
    
    # Default: Bearer token (most common)
    return {
        "Authorization": f"Bearer {api_token}",
        "Content-Type": "application/json"
    }


def call_model_with_adapter(
    model_name: str,
    endpoint_url: str,
    prompt: str,
    api_token: str,
    max_tokens: int = 4000,
    temperature: float = 0.1
) -> tuple[Optional[str], ModelProvider]:
    """
    High-level function to call model with automatic adapter selection
    
    Args:
        model_name: Name of the model
        endpoint_url: Model endpoint URL
        prompt: User prompt
        api_token: API token
        max_tokens: Maximum tokens
        temperature: Sampling temperature
    
    Returns:
        Tuple of (generated_text, provider)
    """
    import requests
    
    # Detect provider
    provider = detect_provider(model_name, endpoint_url)
    print(f"[MODEL_ADAPTER] Detected provider: {provider.value} for model: {model_name}")
    
    # Format request
    payload = format_request(provider, prompt, max_tokens, temperature)
    
    # Get headers
    headers = get_headers(provider, api_token)
    
    # Make API call
    response = requests.post(
        endpoint_url,
        headers=headers,
        json=payload,
        timeout=600  # 10 minutes for long AI model responses
    )
    
    if response.status_code != 200:
        raise Exception(f"Model API call failed: {response.status_code} - {response.text[:500]}")
    
    # Parse response
    result = response.json()
    generated_text = parse_response(provider, result)
    
    if generated_text is None:
        raise Exception(f"Could not parse response from {provider.value}. Response keys: {list(result.keys())}")
    
    return generated_text, provider

