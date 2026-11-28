// Popular-tools stats worker (see docs/adr/0002).
// Records anonymous aggregate usage events (tool slug + timestamp only) into
// D1 and serves a time-windowed popularity ranking. Never stores user input,
// IP addresses, or anything person-identifiable.

const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;
const MAX_BODY_CHARS = 256;
const THROTTLE_TTL_SECONDS = 60;
const DEFAULT_WINDOW_DAYS = 30;
const MAX_WINDOW_DAYS = 365;
const DEFAULT_TOP_LIMIT = 100;
const MAX_TOP_LIMIT = 250;
const RETENTION_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

const CORS_BASE = {
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
  Vary: "Origin",
};

function corsHeaders(origin, allowedOrigin) {
  const headers = { ...CORS_BASE };
  if (allowedOrigin && origin === allowedOrigin) {
    headers["Access-Control-Allow-Origin"] = allowedOrigin;
  }
  return headers;
}

function jsonResponse(body, status, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...extra },
  });
}

function clampInt(value, fallback, min, max) {
  const parsed = Number.parseInt(value ?? "", 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

async function throttleKey(ip, slug) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${ip}:${slug}`));
  const hex = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `throttle:${hex}`;
}

async function handleEvent(request, env, origin, allowedOrigin) {
  const cors = corsHeaders(origin, allowedOrigin);
  // Browsers always attach Origin to beacons; fail closed when the origin
  // allowlist is not configured, so the endpoint never degrades to
  // throttle-only.
  if (!allowedOrigin || origin !== allowedOrigin) {
    return jsonResponse({ error: "origin_not_allowed" }, 403, cors);
  }
  const text = await request.text();
  if (text.length > MAX_BODY_CHARS) {
    return jsonResponse({ error: "invalid_payload" }, 400, cors);
  }
  let slug = null;
  try {
    slug = JSON.parse(text)?.slug ?? null;
  } catch {
    slug = null;
  }
  if (typeof slug !== "string" || !SLUG_PATTERN.test(slug)) {
    return jsonResponse({ error: "invalid_slug" }, 400, cors);
  }
  // Throttle per IP+slug: the IP only feeds a short-lived KV key, never storage.
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  const key = await throttleKey(ip, slug);
  const seen = await env.THROTTLE.get(key);
  if (seen) {
    return new Response(null, { status: 204, headers: cors });
  }
  await env.THROTTLE.put(key, "1", { expirationTtl: THROTTLE_TTL_SECONDS });
  await env.DB.prepare("INSERT INTO usage_events (slug, ts) VALUES (?1, ?2)").bind(slug, Date.now()).run();
  return new Response(null, { status: 204, headers: cors });
}

async function handleTop(url, env, origin, allowedOrigin) {
  const cors = corsHeaders(origin, allowedOrigin);
  const days = clampInt(url.searchParams.get("days"), DEFAULT_WINDOW_DAYS, 1, MAX_WINDOW_DAYS);
  const limit = clampInt(url.searchParams.get("limit"), DEFAULT_TOP_LIMIT, 1, MAX_TOP_LIMIT);
  const cutoff = Date.now() - days * DAY_MS;
  const { results } = await env.DB.prepare(
    "SELECT slug, COUNT(*) AS count FROM usage_events WHERE ts >= ?1 GROUP BY slug ORDER BY count DESC, slug ASC LIMIT ?2",
  )
    .bind(cutoff, limit)
    .all();
  return jsonResponse(
    {
      windowDays: days,
      generatedAt: new Date().toISOString(),
      top: results.map((row) => ({ slug: row.slug, count: row.count })),
    },
    200,
    { "Cache-Control": "public, max-age=300", ...cors },
  );
}

const worker = {
  async fetch(request, env) {
    const url = new URL(request.url);
    const allowedOrigin = env.ALLOWED_ORIGIN ?? "";
    const origin = request.headers.get("Origin") ?? "";
    const cors = corsHeaders(origin, allowedOrigin);
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }
    if (url.pathname === "/events" && request.method === "POST") {
      return handleEvent(request, env, origin, allowedOrigin);
    }
    if (url.pathname === "/top" && request.method === "GET") {
      return handleTop(url, env, origin, allowedOrigin);
    }
    if (url.pathname === "/" && request.method === "GET") {
      return jsonResponse({ ok: true, service: "online-toolbox-stats" }, 200, cors);
    }
    return jsonResponse({ error: "not_found" }, 404, cors);
  },
  async scheduled(event, env) {
    const cutoff = Date.now() - RETENTION_DAYS * DAY_MS;
    await env.DB.prepare("DELETE FROM usage_events WHERE ts < ?1").bind(cutoff).run();
  },
};

export default worker;
