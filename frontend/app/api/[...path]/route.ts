/**
 * Catch-all API proxy for Next.js (App Router).
 *
 * Why: In Databricks Apps we run a "dual server" setup:
 * - Next.js (exposed) on :8000
 * - FastAPI (internal) on :8001
 *
 * Next.js `rewrites()` can intermittently throw `ECONNRESET` ("socket hang up")
 * for long-running / streaming requests (notably multipart uploads like image extraction).
 * This route proxies via `fetch()` with streamed bodies and no implicit short timeout.
 *
 * This file takes precedence over `next.config.ts` rewrites for `/api/*` routes.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isDatabricksAppLikeEnv(): boolean {
  return !!process.env.DATABRICKS_HOST && !!process.env.UC_CATALOG && !!process.env.UC_SCHEMA && !!process.env.UC_VOLUME;
}

function getApiProxyTarget(): string {
  // Explicit override (recommended for Databricks Apps): set in app.yaml
  if (process.env.API_PROXY_TARGET) return process.env.API_PROXY_TARGET;

  // Fallback heuristic
  return isDatabricksAppLikeEnv() ? "http://127.0.0.1:8001" : "http://127.0.0.1:8000";
}

function filterHopByHopHeaders(headers: Headers): Headers {
  // https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers#hbh
  const hopByHop = [
    "connection",
    "keep-alive",
    "proxy-authenticate",
    "proxy-authorization",
    "te",
    "trailers",
    "transfer-encoding",
    "upgrade",
    "host",
  ];
  for (const h of hopByHop) headers.delete(h);
  // Node/undici will set content-length correctly for streamed bodies; avoid mismatches.
  headers.delete("content-length");
  return headers;
}

async function proxy(request: Request, pathParts: string[]): Promise<Response> {
  const targetBase = getApiProxyTarget().replace(/\/+$/, "");
  const url = new URL(request.url);
  const backendUrl = `${targetBase}/api/${pathParts.map(encodeURIComponent).join("/")}${url.search}`;

  const headers = filterHopByHopHeaders(new Headers(request.headers));

  // Preserve method + stream body (needed for multipart FormData uploads).
  // NOTE: `duplex: 'half'` is required by Node fetch for streaming request bodies.
  const init: RequestInit & { duplex?: "half" } = {
    method: request.method,
    headers,
    redirect: "manual",
  };

  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = request.body;
    init.duplex = "half";
  }

  try {
    const upstream = await fetch(backendUrl, init);
    const respHeaders = filterHopByHopHeaders(new Headers(upstream.headers));
    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: respHeaders,
    });
  } catch (e) {
    const msg = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
    return new Response(JSON.stringify({ error: "API proxy failed", detail: msg }), {
      status: 502,
      headers: { "Content-Type": "application/json" },
    });
  }
}

type Ctx = { params: Promise<{ path: string[] }> };

export async function GET(request: Request, ctx: Ctx) {
  const { path } = await ctx.params;
  return proxy(request, path);
}
export async function POST(request: Request, ctx: Ctx) {
  const { path } = await ctx.params;
  return proxy(request, path);
}
export async function PUT(request: Request, ctx: Ctx) {
  const { path } = await ctx.params;
  return proxy(request, path);
}
export async function PATCH(request: Request, ctx: Ctx) {
  const { path } = await ctx.params;
  return proxy(request, path);
}
export async function DELETE(request: Request, ctx: Ctx) {
  const { path } = await ctx.params;
  return proxy(request, path);
}
export async function OPTIONS(request: Request, ctx: Ctx) {
  const { path } = await ctx.params;
  return proxy(request, path);
}
