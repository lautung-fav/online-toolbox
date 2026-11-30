import type { ToolDefinition } from "@/data/types";
import type {
  StorageEventLike,
  StorageEventTargetLike,
  StorageLike,
} from "./visitor-state";

/**
 * Aggregate popularity data: slug -> usage count inside the popularity window.
 * Tools without events are absent from the index.
 */
export type PopularityIndex = Readonly<Record<string, number>>;

// Shared slug contract validated by both client reporting and /api/stats/events.
export const STATS_SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;

// Popularity window in days; the「热度窗口」term in GLOSSARY.md.
export const POPULARITY_WINDOW_DAYS = 30;

// Maximum entries fetched for home popularity ranking.
export const POPULARITY_TOP_LIMIT = 250;

export const POPULARITY_REVALIDATE_SECONDS = 3600;

export const STATS_EVENTS_PATH = "/api/stats/events";

export const STATS_TOP_PATH = "/api/stats/top";

export const POPULARITY_CACHE_KEY = "toolbox:popularity:v1";

export const POPULARITY_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export type StatsBeacon = (url: string, data: BodyInit) => boolean;

export type StatsFetch = (
  input: string,
  init?: RequestInit & { next?: { revalidate?: number } }
) => Promise<Response>;

export interface ReportToolUsageOptions {
  /** Optional base URL override for tests; null/empty disables reporting. */
  statsUrl?: string | null;
  sendBeacon?: StatsBeacon | null;
  fetchImpl?: StatsFetch;
}

export interface FetchTopPopularityOptions {
  statsUrl?: string | null;
  fetchImpl?: StatsFetch;
  signal?: AbortSignal;
}

export interface PopularityEntry {
  slug: string;
  count: number;
}

export interface PopularityStoreOptions {
  storage?: StorageLike | null;
  eventTarget?: StorageEventTargetLike | null;
  now?: () => number;
  maxAgeMs?: number;
}

export interface PopularityStore {
  getSnapshot(): PopularityIndex | null;
  getServerSnapshot(): PopularityIndex | null;
  subscribe(listener: () => void): () => void;
  update(entries: readonly PopularityEntry[]): PopularityIndex | null;
}

function normalizeStatsBaseUrl(
  statsUrl: string | null | undefined
): string | null {
  if (!statsUrl) return null;
  const normalized = statsUrl.trim().replace(/\/+$/u, "");
  return normalized || null;
}

function resolveStatsEndpoint(
  path: string,
  statsUrl?: string | null,
  hasOverride = false
): string | null {
  if (hasOverride) {
    const baseUrl = normalizeStatsBaseUrl(statsUrl);
    return baseUrl ? `${baseUrl}${path}` : null;
  }
  return path;
}

function normalizeEntries(raw: unknown): PopularityEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: PopularityEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const { slug, count } = item as { slug?: unknown; count?: unknown };
    if (
      typeof slug === "string" &&
      STATS_SLUG_PATTERN.test(slug) &&
      typeof count === "number" &&
      Number.isFinite(count) &&
      count > 0
    ) {
      entries.push({ slug, count });
    }
  }
  return entries;
}

function popularityEqual(
  a: PopularityIndex | null,
  b: PopularityIndex | null
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  return keysA.every((key) => a[key] === b[key]);
}

function defaultStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function defaultEventTarget(): StorageEventTargetLike | null {
  return typeof window === "undefined" ? null : window;
}

export function buildPopularityIndex(
  entries: readonly PopularityEntry[]
): PopularityIndex {
  const popularity: Record<string, number> = {};
  for (const entry of entries) {
    if (
      typeof entry.slug === "string" &&
      typeof entry.count === "number" &&
      Number.isFinite(entry.count)
    ) {
      popularity[entry.slug] = entry.count;
    }
  }
  return popularity;
}

export function hasPopularityData(
  popularity: PopularityIndex | null | undefined
): boolean {
  return Boolean(popularity && Object.keys(popularity).length > 0);
}

/**
 * Client-side popularity cache backed by localStorage + useSyncExternalStore.
 * getServerSnapshot always returns null so static HTML hydration stays deterministic;
 * cached popularity takes over immediately after hydration while /api/stats/top refreshes.
 */
export function createPopularityStore(
  options?: PopularityStoreOptions
): PopularityStore {
  const hasExplicitStorage = options !== undefined && "storage" in options;
  const hasExplicitEventTarget =
    options !== undefined && "eventTarget" in options;
  const now = options?.now ?? (() => Date.now());
  const maxAgeMs = options?.maxAgeMs ?? POPULARITY_CACHE_TTL_MS;

  let hydrated = false;
  let cached: PopularityIndex | null = null;
  const listeners = new Set<() => void>();
  let attachedTarget: StorageEventTargetLike | null = null;

  const resolveStorage = (): StorageLike | null =>
    hasExplicitStorage ? (options?.storage ?? null) : defaultStorage();

  const resolveEventTarget = (): StorageEventTargetLike | null =>
    hasExplicitEventTarget
      ? (options?.eventTarget ?? null)
      : defaultEventTarget();

  const readCache = (): PopularityIndex | null => {
    const storage = resolveStorage();
    if (!storage) return null;
    try {
      const raw = storage.getItem(POPULARITY_CACHE_KEY);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return null;
      const { cachedAt, top } = parsed as { cachedAt?: unknown; top?: unknown };
      if (typeof cachedAt !== "number" || !Number.isFinite(cachedAt))
        return null;
      if (now() - cachedAt > maxAgeMs) return null;
      const entries = normalizeEntries(top);
      return entries.length > 0
        ? Object.freeze(buildPopularityIndex(entries))
        : null;
    } catch {
      return null;
    }
  };

  const notify = () => {
    listeners.forEach((listener) => listener());
  };

  const onStorage = (event: StorageEventLike) => {
    if (event.key !== null && event.key !== POPULARITY_CACHE_KEY) return;
    const next = readCache();
    hydrated = true;
    if (popularityEqual(cached, next)) return;
    cached = next;
    notify();
  };

  const getSnapshot = (): PopularityIndex | null => {
    if (hydrated) return cached;
    if (!hasExplicitStorage && typeof window === "undefined") return null;
    cached = readCache();
    hydrated = true;
    return cached;
  };

  const getServerSnapshot = (): PopularityIndex | null => null;

  const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    if (listeners.size === 1) {
      const target = resolveEventTarget();
      if (target) {
        target.addEventListener("storage", onStorage);
        attachedTarget = target;
      }
    }
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0 && attachedTarget) {
        attachedTarget.removeEventListener("storage", onStorage);
        attachedTarget = null;
      }
    };
  };

  const update = (
    entries: readonly PopularityEntry[]
  ): PopularityIndex | null => {
    const validEntries = normalizeEntries(entries);
    const next =
      validEntries.length > 0
        ? Object.freeze(buildPopularityIndex(validEntries))
        : null;
    const changed = !hydrated || !popularityEqual(cached, next);
    cached = next;
    hydrated = true;

    const storage = resolveStorage();
    if (storage) {
      try {
        storage.setItem(
          POPULARITY_CACHE_KEY,
          JSON.stringify({ cachedAt: now(), top: validEntries })
        );
      } catch {
        // Non-critical server cache write failure; keep in-memory state.
      }
    }

    if (changed) notify();
    return next;
  };

  return {
    getSnapshot,
    getServerSnapshot,
    subscribe,
    update,
  };
}

export const popularityStore = createPopularityStore();

export async function fetchTopPopularity(
  options: FetchTopPopularityOptions = {}
): Promise<PopularityEntry[] | null> {
  const endpoint = resolveStatsEndpoint(
    STATS_TOP_PATH,
    options.statsUrl,
    "statsUrl" in options
  );
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  if (!endpoint || !fetchImpl) return null;

  try {
    const response = await fetchImpl(endpoint, {
      method: "GET",
      signal: options.signal,
    });
    if (!response.ok) return null;
    const parsed: unknown = await response.json();
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !Array.isArray((parsed as { top?: unknown }).top)
    ) {
      return null;
    }
    return normalizeEntries((parsed as { top: unknown }).top);
  } catch {
    return null;
  }
}

export async function refreshPopularity(
  store: Pick<PopularityStore, "update"> = popularityStore,
  options: FetchTopPopularityOptions = {}
): Promise<boolean> {
  const entries = await fetchTopPopularity(options);
  if (entries === null) return false;
  store.update(entries);
  return true;
}

/**
 * Report one anonymous usage event (slug only, no user input; docs/adr/0002, 0004).
 * Uses navigator.sendBeacon when available and falls back to keepalive POST fetch.
 * Never throws so reporting cannot interfere with local tool usage.
 */
export function reportToolUsage(
  slug: string,
  options: ReportToolUsageOptions = {}
): boolean {
  const endpoint = resolveStatsEndpoint(
    STATS_EVENTS_PATH,
    options.statsUrl,
    "statsUrl" in options
  );
  if (!endpoint || !STATS_SLUG_PATTERN.test(slug)) return false;

  const payload = JSON.stringify({ slug });
  const sendBeacon =
    "sendBeacon" in options
      ? (options.sendBeacon ?? null)
      : typeof navigator !== "undefined" &&
          typeof navigator.sendBeacon === "function"
        ? (url: string, data: BodyInit) => navigator.sendBeacon(url, data)
        : null;

  try {
    if (sendBeacon) {
      return Boolean(
        sendBeacon(endpoint, new Blob([payload], { type: "text/plain" }))
      );
    }
    const fetchImpl = options.fetchImpl ?? globalThis.fetch;
    if (!fetchImpl) return false;
    void Promise.resolve(
      fetchImpl(endpoint, {
        body: payload,
        headers: { "Content-Type": "text/plain" },
        keepalive: true,
        method: "POST",
      })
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
  popularity: PopularityIndex | null
): ToolDefinition[] {
  if (!popularity) return [...tools];
  return [...tools].sort(
    (a, b) => (popularity[b.slug] ?? 0) - (popularity[a.slug] ?? 0)
  );
}
