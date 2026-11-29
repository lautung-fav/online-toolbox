import type { ToolDefinition } from "@/data/types";

/**
 * Aggregate popularity data: slug -> usage count inside the popularity window.
 * Tools without events are absent from the index.
 */
export type PopularityIndex = Readonly<Record<string, number>>;

// Shared slug contract validated by both client reporting and /api/stats/events.
export const STATS_SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;

// Popularity window in days; the「热度窗口」term in CONTEXT.md.
export const POPULARITY_WINDOW_DAYS = 30;

// Maximum entries fetched for home popularity ranking.
export const POPULARITY_TOP_LIMIT = 250;

export const POPULARITY_REVALIDATE_SECONDS = 3600;

export const STATS_EVENTS_PATH = "/api/stats/events";

export type StatsBeacon = (url: string, data: BodyInit) => boolean;

export type StatsFetch = (
  input: string,
  init?: RequestInit & { next?: { revalidate?: number } },
) => Promise<Response>;

export interface ReportToolUsageOptions {
  /** Optional base URL override for tests; null/empty disables reporting. */
  statsUrl?: string | null;
  sendBeacon?: StatsBeacon | null;
  fetchImpl?: StatsFetch;
}

export interface PopularityEntry {
  slug: string;
  count: number;
}

function normalizeStatsBaseUrl(statsUrl: string | null | undefined): string | null {
  if (!statsUrl) return null;
  const normalized = statsUrl.trim().replace(/\/+$/u, "");
  return normalized || null;
}

function resolveEventsEndpoint(options: ReportToolUsageOptions): string | null {
  if ("statsUrl" in options) {
    const baseUrl = normalizeStatsBaseUrl(options.statsUrl);
    return baseUrl ? `${baseUrl}${STATS_EVENTS_PATH}` : null;
  }
  return STATS_EVENTS_PATH;
}

export function buildPopularityIndex(entries: readonly PopularityEntry[]): PopularityIndex {
  const popularity: Record<string, number> = {};
  for (const entry of entries) {
    if (typeof entry.slug === "string" && typeof entry.count === "number" && Number.isFinite(entry.count)) {
      popularity[entry.slug] = entry.count;
    }
  }
  return popularity;
}

export function hasPopularityData(popularity: PopularityIndex | null | undefined): boolean {
  return Boolean(popularity && Object.keys(popularity).length > 0);
}

/**
 * Report one anonymous usage event (slug only, no user input; docs/adr/0002, 0004).
 * Uses navigator.sendBeacon when available and falls back to keepalive POST fetch.
 * Never throws so reporting cannot interfere with local tool usage.
 */
export function reportToolUsage(slug: string, options: ReportToolUsageOptions = {}): boolean {
  const endpoint = resolveEventsEndpoint(options);
  if (!endpoint || !STATS_SLUG_PATTERN.test(slug)) return false;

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
