import type { ToolDefinition } from "@/data/types";

/**
 * Aggregate popularity data: slug → usage count inside the popularity window.
 * Built server-side from the stats worker's GET /top response; tools without
 * events are absent from the index.
 */
export type PopularityIndex = Readonly<Record<string, number>>;

// Keep in sync with SLUG_PATTERN in worker/src/index.js: the worker only
// accepts events whose slug matches this shape. (Contract-tested.)
export const WORKER_SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;

// Popularity window in days; the「热度窗口」term in CONTEXT.md.
export const POPULARITY_WINDOW_DAYS = 30;

// Entries fetched for the home ranking; MAX_TOP_LIMIT in worker/src/index.js
// must stay >= this value. (Contract-tested.)
export const POPULARITY_TOP_LIMIT = 250;

export const POPULARITY_REVALIDATE_SECONDS = 3600;

export type StatsFetch = (
  input: string,
  init?: RequestInit & { next?: { revalidate?: number } },
) => Promise<Response>;

export type StatsBeacon = (url: string, data: BodyInit) => boolean;

export interface FetchPopularityOptions {
  statsUrl?: string | null;
  fetchImpl?: StatsFetch;
  logger?: Pick<Console, "error">;
}

export interface ReportToolUsageOptions {
  statsUrl?: string | null;
  sendBeacon?: StatsBeacon | null;
  fetchImpl?: StatsFetch;
}

function normalizeStatsBaseUrl(statsUrl: string | null | undefined): string | null {
  if (!statsUrl) return null;
  const normalized = statsUrl.trim().replace(/\/+$/u, "");
  return normalized || null;
}

function parseTopResponse(data: unknown): PopularityIndex | null {
  if (!data || typeof data !== "object") return null;
  const top = (data as { top?: unknown }).top;
  if (!Array.isArray(top)) return null;

  const popularity: Record<string, number> = {};
  for (const entry of top) {
    if (!entry || typeof entry !== "object") continue;
    const { slug, count } = entry as { slug?: unknown; count?: unknown };
    if (typeof slug === "string" && typeof count === "number" && Number.isFinite(count)) {
      popularity[slug] = count;
    }
  }
  return popularity;
}

export function hasPopularityData(popularity: PopularityIndex | null | undefined): boolean {
  return Boolean(popularity && Object.keys(popularity).length > 0);
}

/**
 * Fetch aggregate popularity from the stats worker (docs/adr/0002).
 * Missing configuration, non-2xx responses, or unexpected payloads return null
 * so callers fall back cleanly to the catalog order.
 */
export async function fetchPopularity(options: FetchPopularityOptions = {}): Promise<PopularityIndex | null> {
  const rawUrl = "statsUrl" in options ? options.statsUrl : process.env.NEXT_PUBLIC_STATS_URL;
  const baseUrl = normalizeStatsBaseUrl(rawUrl);
  if (!baseUrl) return null;

  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const logger = options.logger ?? console;

  try {
    const response = await fetchImpl(`${baseUrl}/top?days=${POPULARITY_WINDOW_DAYS}&limit=${POPULARITY_TOP_LIMIT}`, {
      next: { revalidate: POPULARITY_REVALIDATE_SECONDS },
    });
    if (!response.ok) {
      logger.error(`[popular-tools] /top responded ${response.status}; falling back to catalog order`);
      return null;
    }
    const data: unknown = await response.json();
    const popularity = parseTopResponse(data);
    if (!popularity) {
      logger.error("[popular-tools] /top response shape unexpected; falling back to catalog order");
      return null;
    }
    return popularity;
  } catch (error) {
    logger.error("[popular-tools] /top fetch failed:", error);
    return null;
  }
}

/**
 * Report one anonymous usage event (slug only, no user input; docs/adr/0002).
 * Uses navigator.sendBeacon when available and falls back to keepalive POST fetch.
 * Never throws so reporting cannot interfere with local tool usage.
 */
export function reportToolUsage(slug: string, options: ReportToolUsageOptions = {}): boolean {
  const rawUrl = "statsUrl" in options ? options.statsUrl : process.env.NEXT_PUBLIC_STATS_URL;
  const baseUrl = normalizeStatsBaseUrl(rawUrl);
  if (!baseUrl || !WORKER_SLUG_PATTERN.test(slug)) return false;

  const endpoint = `${baseUrl}/events`;
  const payload = JSON.stringify({ slug });
  const sendBeacon =
    "sendBeacon" in options
      ? (options.sendBeacon ?? null)
      : typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function"
        ? (url: string, data: BodyInit) => navigator.sendBeacon(url, data)
        : null;

  try {
    if (sendBeacon) {
      return Boolean(sendBeacon(endpoint, new Blob([payload], { type: "text/plain" })));
    }
    const fetchImpl = options.fetchImpl ?? globalThis.fetch;
    if (!fetchImpl) return false;
    void Promise.resolve(
      fetchImpl(endpoint, {
        body: payload,
        headers: { "Content-Type": "text/plain" },
        keepalive: true,
        method: "POST",
      }),
    ).catch(() => {});
    return true;
  } catch {
    return false;
  }
}

/**
 * Stable-sort tools by aggregate popularity (descending). Tools without a
 * recorded count keep their catalog order relative to each other.
 */
export function sortToolsByPopularity(
  tools: readonly ToolDefinition[],
  popularity: PopularityIndex | null,
): ToolDefinition[] {
  if (!popularity) return [...tools];
  return [...tools].sort((a, b) => (popularity[b.slug] ?? 0) - (popularity[a.slug] ?? 0));
}
