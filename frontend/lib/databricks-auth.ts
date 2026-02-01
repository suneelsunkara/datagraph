/**
 * Databricks Apps OAuth Authentication Utilities
 * 
 * This module provides utilities for working with Databricks Apps OAuth tokens
 * when deployed in Databricks Apps environment.
 */

// Type definitions for Databricks Apps OAuth
declare global {
  interface Window {
    databricksApp?: {
      getAccessToken: () => string | null;
      getUserInfo: () => {
        id: string;
        email: string;
        displayName: string;
      } | null;
    };
  }
}

/**
 * Get the OAuth access token from Databricks Apps
 * 
 * @returns The access token or null if not available
 */
export function getAccessToken(): string | null {
  if (typeof window === 'undefined') {
    // Server-side rendering
    return null;
  }

  // In Databricks Apps, the token is available via window.databricksApp
  if (window.databricksApp?.getAccessToken) {
    return window.databricksApp.getAccessToken();
  }

  // Fallback for local development (no auth)
  return null;
}

/**
 * Get user information from Databricks Apps
 * 
 * @returns User info or null if not available
 */
export function getUserInfo() {
  if (typeof window === 'undefined') {
    return null;
  }

  if (window.databricksApp?.getUserInfo) {
    return window.databricksApp.getUserInfo();
  }

  return null;
}

/**
 * Check if the app is running in Databricks Apps environment
 * 
 * @returns true if running in Databricks Apps, false otherwise
 */
export function isDatabricksAppsEnvironment(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }

  return !!window.databricksApp;
}

/**
 * Create authenticated fetch headers for API calls
 * 
 * @param additionalHeaders - Additional headers to include
 * @returns Headers object with authentication token
 */
export function getAuthHeaders(additionalHeaders?: Record<string, string>): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...additionalHeaders,
  };

  const token = getAccessToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  return headers;
}

/**
 * Authenticated fetch wrapper that automatically includes OAuth token
 * 
 * @param url - The URL to fetch
 * @param options - Fetch options
 * @returns Promise with the response
 */
export async function authenticatedFetch(
  url: string,
  options: RequestInit = {}
): Promise<Response> {
  const headers = getAuthHeaders(
    options.headers as Record<string, string> | undefined
  );

  return fetch(url, {
    ...options,
    headers,
  });
}

/**
 * Hook to check if user is authenticated
 * Use this in components to conditionally render based on auth status
 * 
 * @returns true if authenticated, false otherwise
 */
export function useIsAuthenticated(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }

  const token = getAccessToken();
  return !!token;
}

/**
 * Get the current user's email
 * 
 * @returns User's email or null
 */
export function getUserEmail(): string | null {
  const userInfo = getUserInfo();
  return userInfo?.email || null;
}

/**
 * Get the current user's display name
 * 
 * @returns User's display name or null
 */
export function getUserDisplayName(): string | null {
  const userInfo = getUserInfo();
  return userInfo?.displayName || null;
}

/**
 * Example usage in a component:
 * 
 * ```typescript
 * import { authenticatedFetch, getAuthHeaders, getUserInfo } from '@/lib/databricks-auth';
 * 
 * // Option 1: Use authenticatedFetch wrapper
 * const response = await authenticatedFetch(`${API_URL}/api/extract`, {
 *   method: 'POST',
 *   body: JSON.stringify(data),
 * });
 * 
 * // Option 2: Use getAuthHeaders with regular fetch
 * const response = await fetch(`${API_URL}/api/extract`, {
 *   method: 'POST',
 *   headers: getAuthHeaders(),
 *   body: JSON.stringify(data),
 * });
 * 
 * // Get user info
 * const userInfo = getUserInfo();
 * console.log(`Logged in as: ${userInfo?.displayName}`);
 * ```
 */

