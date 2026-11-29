import {
  POPULARITY_TOP_LIMIT,
  POPULARITY_WINDOW_DAYS,
  STATS_SLUG_PATTERN,
  type PopularityEntry,
} from "./popular-tools";

// Pure Worker/D1/KV storage & request logic shared by Next.js Route Handlers
// and the top-level Worker scheduled cron handler (no Next.js imports).

const MAX_BODY_BYTES = 256;
const THROTTLE_TTL_SECONDS = 60;
const MAX_WINDOW_DAYS = 365;
const DEFAULT_TOP_LIMIT = 100;
const RETENTION_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface StatsD1PreparedStatement {
  bind(...values: unknown[]): StatsD1PreparedStatement;
  run(): Promise<{ success: boolean }>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
}

export interface StatsD1Database {
  prepare(query: string): StatsD1PreparedStatement;
}

export interface StatsKVNamespace {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

export interface StatsBindings {
  ALLOWED_ORIGIN?: string;
  DB?: StatsD1Database;
  THROTTLE?: StatsKVNamespace;
}

export interface TopPopularityPayload {
  windowDays: number;
  generatedAt: string;
  top: PopularityEntry[];
}

function jsonResponse(body: unknown, status: number, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...extra },
  });
}

function clampInt(value: string | number | null | undefined, fallback: number, min: number, max: number): number {
  const parsed = typeof value === "number" ? Math.trunc(value) : Number.parseInt(value ?? "", 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

function isLoopbackHostname(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

function resolveRequestHost(request: Request, fallbackUrl: URL): string {
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const hostHeader = request.headers.get("host")?.split(",")[0]?.trim();
  return (forwardedHost || hostHeader || fallbackUrl.host).toLowerCase();
}

function isAllowedEventOrigin(request: Request, configuredAllowedOrigin?: string): boolean {
  const origin = request.headers.get("Origin")?.trim() ?? "";
  if (!origin) return false;

  const configured = configuredAllowedOrigin?.trim();
  if (configured) {
    return origin === configured;
  }

  try {
    const originUrl = new URL(origin);
    const requestUrl = new URL(request.url);
    const requestHost = resolveRequestHost(request, requestUrl);
    if (originUrl.host.toLowerCase() !== requestHost) {
      return false;
    }

    const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
    if (forwardedProto === "http" || forwardedProto === "https") {
      return originUrl.protocol === `${forwardedProto}:`;
    }

    if (originUrl.protocol === requestUrl.protocol) {
      return true;
    }

    // Next.js trustHostHeader under OpenNext forces request.url to https:// even on local HTTP wrangler dev.
    return originUrl.protocol === "http:" && isLoopbackHostname(originUrl.hostname);
  } catch {
    return false;
  }
}

async function readBoundedText(request: Request, maxBytes: number): Promise<string | null> {
  const contentLengthHeader = request.headers.get("Content-Length");
  if (contentLengthHeader) {
    const declaredLength = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      return null;
    }
  }

  if (!request.body) {
    return "";
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
}

async function throttleKey(ip: string, slug: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${ip}:${slug}`));
  const hex = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `throttle:${hex}`;
}

export async function queryTopPopularTools(
  db: StatsD1Database,
  options: { days?: number | string | null; limit?: number | string | null; now?: number } = {},
): Promise<TopPopularityPayload> {
  const days = clampInt(options.days, POPULARITY_WINDOW_DAYS, 1, MAX_WINDOW_DAYS);
  const limit = clampInt(options.limit, DEFAULT_TOP_LIMIT, 1, POPULARITY_TOP_LIMIT);
  const now = options.now ?? Date.now();
  const cutoff = now - days * DAY_MS;

  const { results } = await db
    .prepare(
      "SELECT slug, COUNT(*) AS count FROM usage_events WHERE ts >= ?1 GROUP BY slug ORDER BY count DESC, slug ASC LIMIT ?2",
    )
    .bind(cutoff, limit)
    .all<{ slug: string; count: number }>();

  return {
    windowDays: days,
    generatedAt: new Date(now).toISOString(),
    top: results.map((row) => ({ slug: row.slug, count: row.count })),
  };
}

export async function pruneExpiredUsageEvents(db: StatsD1Database, now = Date.now()): Promise<void> {
  const cutoff = now - RETENTION_DAYS * DAY_MS;
  await db.prepare("DELETE FROM usage_events WHERE ts < ?1").bind(cutoff).run();
}

export async function handleStatsEventRequest(request: Request, env: StatsBindings): Promise<Response> {
  if (!isAllowedEventOrigin(request, env.ALLOWED_ORIGIN)) {
    return jsonResponse({ error: "origin_not_allowed" }, 403, { "Cache-Control": "no-store" });
  }

  const text = await readBoundedText(request, MAX_BODY_BYTES);
  if (text === null) {
    return jsonResponse({ error: "invalid_payload" }, 400, { "Cache-Control": "no-store" });
  }

  let slug: unknown = null;
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === "object" && "slug" in parsed) {
      slug = (parsed as { slug?: unknown }).slug ?? null;
    }
  } catch {
    slug = null;
  }

  if (typeof slug !== "string" || !STATS_SLUG_PATTERN.test(slug)) {
    return jsonResponse({ error: "invalid_slug" }, 400, { "Cache-Control": "no-store" });
  }

  if (!env.THROTTLE || !env.DB) {
    console.error(JSON.stringify({ message: "stats bindings unavailable on /api/stats/events" }));
    return jsonResponse({ error: "stats_unavailable" }, 503, { "Cache-Control": "no-store" });
  }

  // Throttle per IP+slug: the IP only feeds a short-lived KV key, never storage.
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  const key = await throttleKey(ip, slug);
  const seen = await env.THROTTLE.get(key);
  if (seen) {
    return new Response(null, { status: 204 });
  }

  await env.THROTTLE.put(key, "1", { expirationTtl: THROTTLE_TTL_SECONDS });
  await env.DB.prepare("INSERT INTO usage_events (slug, ts) VALUES (?1, ?2)").bind(slug, Date.now()).run();
  return new Response(null, { status: 204 });
}

export async function handleStatsTopRequest(request: Request, env: StatsBindings): Promise<Response> {
  if (!env.DB) {
    console.error(JSON.stringify({ message: "stats DB binding unavailable on /api/stats/top" }));
    return jsonResponse({ error: "stats_unavailable" }, 503, { "Cache-Control": "no-store" });
  }

  const url = new URL(request.url);
  const payload = await queryTopPopularTools(env.DB, {
    days: url.searchParams.get("days"),
    limit: url.searchParams.get("limit"),
  });

  return jsonResponse(payload, 200, { "Cache-Control": "public, max-age=300, s-maxage=3600" });
}
