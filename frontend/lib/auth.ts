/**
 * Authentication utilities for Databricks Apps
 * 
 * Production: Uses Databricks OAuth via backend API
 * Development: Uses mock authentication
 */

import { getApiUrl, apiFetch } from './api-config';

export interface User {
  user_id: string;
  name: string;
  email: string;
  org: string;
  org_name?: string; // Display name for organization
  role?: string; // user, admin, etc.
  active?: boolean;
}

// Cache user info in memory (not localStorage for security)
let cachedUser: User | null = null;
let userFetchPromise: Promise<User | null> | null = null;

/**
 * Fetch current authenticated user from Databricks backend
 * Uses OAuth authentication automatically handled by Databricks Apps
 */
export async function fetchCurrentUser(): Promise<User | null> {
  // Return cached user if available
  if (cachedUser) {
    return cachedUser;
  }

  // Return existing fetch promise if already fetching
  if (userFetchPromise) {
    return userFetchPromise;
  }

  // Create new fetch promise
  userFetchPromise = (async () => {
    try {
      const response = await apiFetch("auth/current-user");
      
      if (!response.ok) {
        console.error("Failed to fetch current user:", response.statusText);
        return null;
      }

      const data = await response.json();
      
      if (data.success && data.user) {
        cachedUser = data.user;
        console.log("[AUTH] Current user loaded:", data.user.name);
        return cachedUser;
      }

      return null;
    } catch (error) {
      console.error("[AUTH] Error fetching current user:", error);
      return null;
    } finally {
      // Clear promise after completion
      userFetchPromise = null;
    }
  })();

  return userFetchPromise;
}

/**
 * Get current user (synchronous - returns cached value)
 * Use fetchCurrentUser() for initial load
 */
export function getCurrentUser(): User | null {
  return cachedUser;
}

/**
 * Clear user cache (for logout or refresh)
 */
export function clearUserCache(): void {
  cachedUser = null;
  userFetchPromise = null;
}

/**
 * Check if user is authenticated
 * In Databricks Apps, all users are authenticated via OAuth
 */
export function isAuthenticated(): boolean {
  return cachedUser !== null;
}

/**
 * Logout - Clear cached user
 * Note: In Databricks Apps, actual logout is handled by Databricks
 */
export function logout(): void {
  clearUserCache();
  console.log("[AUTH] User cache cleared");
}

/**
 * Legacy functions for backward compatibility
 */
export function getToken(): string | null {
  // In Databricks Apps, token is managed by OAuth
  return null;
}

export function setToken(token: string): void {
  // No-op: OAuth handles tokens
  console.warn("[AUTH] setToken called but OAuth manages tokens automatically");
}

export function removeToken(): void {
  clearUserCache();
}

export function setCurrentUser(user: User): void {
  // No-op: User is fetched from backend
  console.warn("[AUTH] setCurrentUser called but user is fetched from backend");
}

export async function login(userId: string): Promise<{ token: string; user: User }> {
  // In Databricks Apps, login is handled by OAuth
  const user = await fetchCurrentUser();
  return {
    token: "",
    user: user || {
      user_id: "",
      name: "",
      email: "",
      org: "",
    }
  };
}

export function getAuthHeaders(): Record<string, string> {
  // OAuth handles authentication automatically
  return {};
}

export async function fetchWithAuth(url: string, options: RequestInit = {}): Promise<Response> {
  // OAuth handles auth automatically
  return fetch(url, options);
}
