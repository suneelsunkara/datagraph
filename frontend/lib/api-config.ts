/**
 * API Configuration
 * 
 * Simple configuration - reads PRODUCTION_API_URL from environment
 * 
 * For local development: http://localhost:8000
 * For Databricks Apps: https://datagraph-api.your-workspace.databricks.com
 */

// Get API URL from environment variable
// In production (Databricks Apps), use empty string to make relative URLs (same domain)
// In development, use localhost:8000
// NEXT_PUBLIC_ prefix is required for Next.js static export to replace at build time
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000';

/**
 * Construct a full API endpoint URL
 */
export function getApiUrl(endpoint: string): string {
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint.slice(1) : endpoint;
  
  // If API_URL is empty (production unified app), use relative path
  if (API_URL === '' || API_URL === '/') {
    return cleanEndpoint.startsWith('api/') ? `/${cleanEndpoint}` : `/api/${cleanEndpoint}`;
  }
  
  // Otherwise use full URL
  if (cleanEndpoint.startsWith('api/')) {
    return `${API_URL}/${cleanEndpoint}`;
  }
  return `${API_URL}/api/${cleanEndpoint}`;
}

/**
 * Fetch wrapper with automatic API URL construction and timeout protection
 */
export async function apiFetch(
  endpoint: string, 
  options: RequestInit & { timeout?: number } = {}
): Promise<Response> {
  const url = endpoint.startsWith('http') ? endpoint : getApiUrl(endpoint);
  const { timeout = 600000, ...fetchOptions } = options; // Default 10min timeout (for long operations like extraction, ground truth)
  
  // Don't set Content-Type if body is FormData (browser will set it with proper boundary)
  const isFormData = fetchOptions.body instanceof FormData;
  const headers = isFormData 
    ? { ...(fetchOptions.headers || {}) }  // Let browser set Content-Type for FormData
    : { 'Content-Type': 'application/json', ...(fetchOptions.headers || {}) };
  
  // Create abort controller for timeout
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);
  
  try {
    const response = await fetch(url, {
      ...fetchOptions,
    headers,
      signal: controller.signal,
  });
    clearTimeout(timeoutId);
    return response;
  } catch (error) {
    clearTimeout(timeoutId);
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error(`Request timeout after ${timeout}ms`);
    }
    throw error;
  }
}

/**
 * API_CONFIG export for compatibility with jobs-polling
 */
export const API_CONFIG = {
  apiUrl: API_URL
};
