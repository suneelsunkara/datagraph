import type { NextConfig } from "next";

/**
 * In local dev (`start.sh`):
 * - Next.js: :3000
 * - FastAPI: :8000
 *
 * In Databricks Apps (`app.yaml`, `start_prod.sh`):
 * - Next.js (exposed): :8000
 * - FastAPI (internal): :8001
 *
 * If we hardcode the wrong target here, Next will proxy to the wrong service
 * (or even back to itself), causing `ECONNRESET` / "socket hang up".
 */
const isDatabricksAppLike =
  // Mirrors backend env detection pattern (UC_* are set in Apps deployments)
  !!process.env.DATABRICKS_HOST &&
  !!process.env.UC_CATALOG &&
  !!process.env.UC_SCHEMA &&
  !!process.env.UC_VOLUME;

const apiProxyTarget =
  process.env.API_PROXY_TARGET ??
  (isDatabricksAppLike ? "http://127.0.0.1:8001" : "http://127.0.0.1:8000");

const nextConfig: NextConfig = {
  // NO static export - we run Next.js server
  // NO output: 'export'
  
  // Proxy API requests to FastAPI.
  // Local dev uses FastAPI on :8000 (see start.sh).
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${apiProxyTarget}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
