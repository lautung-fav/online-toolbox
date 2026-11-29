import { afterEach, describe, expect, it, vi } from "vitest";
import { toolRegistry } from "@/lib/tool-registry";
import {
  buildPopularityIndex,
  createPopularityStore,
  fetchTopPopularity,
  hasPopularityData,
  POPULARITY_CACHE_KEY,
  POPULARITY_TOP_LIMIT,
  refreshPopularity,
  reportToolUsage,
  sortToolsByPopularity,
  STATS_EVENTS_PATH,
  STATS_SLUG_PATTERN,
  STATS_TOP_PATH,
  type StatsFetch,
} from "./popular-tools";
import {
  handleStatsEventRequest,
  handleStatsTopRequest,
  pruneExpiredUsageEvents,
  type StatsBindings,
  type StatsD1PreparedStatement,
} from "./stats-store";
import type { StorageEventLike, StorageEventTargetLike, StorageLike } from "./visitor-state";

interface UsageRow {
  slug: string;
  ts: number;
}

function createFakeStatsBindings(allowedOrigin?: string) {
  const rows: UsageRow[] = [];
  const throttle = new Map<string, { value: string; ttl: number | undefined }>();
  let lastTopLimit: number | null = null;

  const env: Required<Pick<StatsBindings, "DB" | "THROTTLE">> & Pick<StatsBindings, "ALLOWED_ORIGIN"> = {
    ...(allowedOrigin !== undefined ? { ALLOWED_ORIGIN: allowedOrigin } : {}),
    THROTTLE: {
      async get(key) {
        return throttle.get(key)?.value ?? null;
      },
      async put(key, value, options) {
        throttle.set(key, { value, ttl: options?.expirationTtl });
      },
    },
    DB: {
      prepare(query: string) {
        const bound: unknown[] = [];
        const statement: StatsD1PreparedStatement = {
          bind(...values) {
            bound.push(...values);
            return statement;
          },
          async run() {
            if (query.startsWith("INSERT INTO usage_events")) {
              rows.push({ slug: String(bound[0]), ts: Number(bound[1]) });
            } else if (query.startsWith("DELETE FROM usage_events WHERE ts < ?1")) {
              const cutoff = Number(bound[0]);
              for (let index = rows.length - 1; index >= 0; index -= 1) {
                if (rows[index].ts < cutoff) rows.splice(index, 1);
              }
            } else {
              throw new Error(`Unexpected SQL run query: ${query}`);
            }
            return { success: true };
          },
          async all<T>() {
            if (!query.includes("SELECT slug, COUNT(*) AS count FROM usage_events")) {
              throw new Error(`Unexpected SQL all query: ${query}`);
            }
            const cutoff = Number(bound[0]);
            const limit = Number(bound[1]);
            lastTopLimit = limit;
            const counts = new Map<string, number>();
            for (const row of rows) {
              if (row.ts >= cutoff) counts.set(row.slug, (counts.get(row.slug) ?? 0) + 1);
            }
            const results = [...counts.entries()]
              .map(([slug, count]) => ({ slug, count }))
              .sort((a, b) => b.count - a.count || a.slug.localeCompare(b.slug))
              .slice(0, limit);
            return { results: results as T[] };
          },
        };
        return statement;
      },
    },
  };

  return { env, rows, throttle, getLastTopLimit: () => lastTopLimit };
}

function createEventFetchAdapter(
  env: StatsBindings,
  headers: Record<string, string> = {},
): StatsFetch {
  return (input, init) => {
    const mergedHeaders = new Headers(init?.headers);
    for (const [key, value] of Object.entries(headers)) {
      if (!mergedHeaders.has(key)) mergedHeaders.set(key, value);
    }
    const url = input.startsWith("/") ? `https://toolbox.example.test${input}` : input;
    return handleStatsEventRequest(new Request(url, { ...init, headers: mergedHeaders }), env);
  };
}

describe("sortToolsByPopularity & hasPopularityData", () => {
  const tools = toolRegistry.all();

  it("orders listed tools by descending count and keeps catalog order for ties", () => {
    const popularity = { [tools[5].slug]: 9, [tools[2].slug]: 7 };
    const sorted = sortToolsByPopularity(tools, popularity);
    expect(sorted[0]).toBe(tools[5]);
    expect(sorted[1]).toBe(tools[2]);
    expect(sorted.slice(2)).toEqual(tools.filter((tool) => tool !== tools[2] && tool !== tools[5]));
  });

  it("returns an unchanged copy when no popularity data is available", () => {
    expect(sortToolsByPopularity(tools, null)).toEqual(tools);
    expect(hasPopularityData(null)).toBe(false);
    expect(hasPopularityData({})).toBe(false);
    expect(hasPopularityData({ json: 1 })).toBe(true);
  });

  it("treats slugs absent from the index as zero and keeps catalog order", () => {
    const popularity = { [tools[10].slug]: 1 };
    const sorted = sortToolsByPopularity(tools, popularity);
    expect(sorted[0]).toBe(tools[10]);
    expect(sorted.slice(1)).toEqual(tools.filter((tool) => tool !== tools[10]));
  });
});

describe("stats store route handlers & cron cleanup", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("enforces same-origin and explicit ALLOWED_ORIGIN fail-closed checks on POST /api/stats/events", async () => {
    const { env, rows } = createFakeStatsBindings();

    const missingOrigin = await handleStatsEventRequest(
      new Request("https://toolbox.example.test/api/stats/events", {
        method: "POST",
        body: JSON.stringify({ slug: "json" }),
      }),
      env,
    );
    expect(missingOrigin.status).toBe(403);

    const crossOrigin = await handleStatsEventRequest(
      new Request("https://toolbox.example.test/api/stats/events", {
        method: "POST",
        headers: { Origin: "https://evil.example.test" },
        body: JSON.stringify({ slug: "json" }),
      }),
      env,
    );
    expect(crossOrigin.status).toBe(403);

    const insecureNonLoopback = await handleStatsEventRequest(
      new Request("https://toolbox.example.test/api/stats/events", {
        method: "POST",
        headers: { Origin: "http://toolbox.example.test" },
        body: JSON.stringify({ slug: "json" }),
      }),
      env,
    );
    expect(insecureNonLoopback.status).toBe(403);

    const localHttpOrigin = await handleStatsEventRequest(
      new Request("https://127.0.0.1:8789/api/stats/events", {
        method: "POST",
        headers: { Origin: "http://127.0.0.1:8789", "CF-Connecting-IP": "127.0.0.1" },
        body: JSON.stringify({ slug: "json" }),
      }),
      env,
    );
    expect(localHttpOrigin.status).toBe(204);

    const sameOrigin = await handleStatsEventRequest(
      new Request("https://toolbox.example.test/api/stats/events", {
        method: "POST",
        headers: { Origin: "https://toolbox.example.test", "CF-Connecting-IP": "1.2.3.4" },
        body: JSON.stringify({ slug: "json" }),
      }),
      env,
    );
    expect(sameOrigin.status).toBe(204);
    expect(rows.map((row) => row.slug)).toEqual(["json", "json"]);

    const pinned = createFakeStatsBindings("https://pinned.example.test");
    const mismatchPinned = await handleStatsEventRequest(
      new Request("https://toolbox.example.test/api/stats/events", {
        method: "POST",
        headers: { Origin: "https://toolbox.example.test" },
        body: JSON.stringify({ slug: "json" }),
      }),
      pinned.env,
    );
    expect(mismatchPinned.status).toBe(403);
    expect(pinned.rows).toEqual([]);
  });

  it("validates payload size, JSON syntax, slug format, and missing bindings", async () => {
    const { env, rows } = createFakeStatsBindings();
    const post = (body: string, extraHeaders: Record<string, string> = {}) =>
      handleStatsEventRequest(
        new Request("https://toolbox.example.test/api/stats/events", {
          method: "POST",
          headers: {
            Origin: "https://toolbox.example.test",
            "CF-Connecting-IP": "1.2.3.4",
            ...extraHeaders,
          },
          body,
        }),
        env,
      );

    expect((await post("x".repeat(257))).status).toBe(400);
    expect((await post(JSON.stringify({ slug: "json" }), { "Content-Length": "9999" })).status).toBe(400);
    expect((await post("{bad json")).status).toBe(400);
    expect((await post(JSON.stringify({ slug: "Bad_Slug!" }))).status).toBe(400);
    expect(rows).toEqual([]);

    const loggerSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const unavailable = await handleStatsEventRequest(
      new Request("https://toolbox.example.test/api/stats/events", {
        method: "POST",
        headers: { Origin: "https://toolbox.example.test" },
        body: JSON.stringify({ slug: "json" }),
      }),
      {},
    );
    expect(unavailable.status).toBe(503);
    expect(loggerSpy).toHaveBeenCalledTimes(1);
  });

  it("throttles duplicate IP+slug events within 60s and accepts distinct IPs or slugs", async () => {
    const { env, rows, throttle } = createFakeStatsBindings();
    const send = (slug: string, ip: string) =>
      handleStatsEventRequest(
        new Request("https://toolbox.example.test/api/stats/events", {
          method: "POST",
          headers: { Origin: "https://toolbox.example.test", "CF-Connecting-IP": ip },
          body: JSON.stringify({ slug }),
        }),
        env,
      );

    expect((await send("json", "10.0.0.1")).status).toBe(204);
    expect((await send("json", "10.0.0.1")).status).toBe(204);
    expect((await send("json", "10.0.0.2")).status).toBe(204);
    expect((await send("bmi", "10.0.0.1")).status).toBe(204);

    expect(rows.map((row) => row.slug)).toEqual(["json", "json", "bmi"]);
    expect([...throttle.values()].every((entry) => entry.ttl === 60)).toBe(true);
  });

  it("clamps /api/stats/top parameters, filters by window, handles missing DB, and prunes >90d events", async () => {
    const now = Date.UTC(2026, 10, 29, 12, 0, 0);
    vi.spyOn(Date, "now").mockReturnValue(now);
    const dayMs = 24 * 60 * 60 * 1000;

    const { env, rows, getLastTopLimit } = createFakeStatsBindings();
    rows.push(
      { slug: "ancient", ts: now - 91 * dayMs },
      { slug: "old-window", ts: now - 40 * dayMs },
      { slug: "bmi", ts: now - 2 * dayMs },
      { slug: "json", ts: now - 1 * dayMs },
      { slug: "json", ts: now - 1000 },
      { slug: "base64", ts: now - 1000 },
    );

    const lowRes = await handleStatsTopRequest(
      new Request("https://toolbox.example.test/api/stats/top?days=0&limit=0"),
      env,
    );
    expect(lowRes.status).toBe(200);
    expect(lowRes.headers.get("Cache-Control")).toBe("public, max-age=300, s-maxage=3600");
    const lowBody = (await lowRes.json()) as { windowDays: number; top: Array<{ slug: string; count: number }> };
    expect(lowBody.windowDays).toBe(1);
    expect(getLastTopLimit()).toBe(1);
    expect(lowBody.top).toEqual([{ slug: "json", count: 2 }]);

    const invalidRes = await handleStatsTopRequest(
      new Request("https://toolbox.example.test/api/stats/top?days=invalid&limit=invalid"),
      env,
    );
    expect(invalidRes.status).toBe(200);
    const invalidBody = (await invalidRes.json()) as { windowDays: number; top: Array<{ slug: string; count: number }> };
    expect(invalidBody.windowDays).toBe(30);
    expect(getLastTopLimit()).toBe(100);
    expect(invalidBody.top).toEqual([
      { slug: "json", count: 2 },
      { slug: "base64", count: 1 },
      { slug: "bmi", count: 1 },
    ]);

    const highRes = await handleStatsTopRequest(
      new Request("https://toolbox.example.test/api/stats/top?days=999&limit=999"),
      env,
    );
    expect(highRes.status).toBe(200);
    const highBody = (await highRes.json()) as { windowDays: number; top: Array<{ slug: string; count: number }> };
    expect(highBody.windowDays).toBe(365);
    expect(getLastTopLimit()).toBe(250);
    expect(getLastTopLimit()).toBeGreaterThanOrEqual(POPULARITY_TOP_LIMIT);
    expect(highBody.top).toHaveLength(5);

    const loggerSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const unavailableTop = await handleStatsTopRequest(
      new Request("https://toolbox.example.test/api/stats/top"),
      {},
    );
    expect(unavailableTop.status).toBe(503);
    expect(loggerSpy).toHaveBeenCalledTimes(1);

    await pruneExpiredUsageEvents(env.DB, now);
    expect(rows.some((row) => row.slug === "ancient")).toBe(false);
    expect(rows.some((row) => row.slug === "old-window")).toBe(true);
  });

  it("accepts every catalog slug in POST /api/stats/events", async () => {
    const { env, rows } = createFakeStatsBindings();
    const tools = toolRegistry.all();

    for (let index = 0; index < tools.length; index += 1) {
      const slug = tools[index].slug;
      expect(slug).toMatch(STATS_SLUG_PATTERN);
      const response = await handleStatsEventRequest(
        new Request("https://toolbox.example.test/api/stats/events", {
          method: "POST",
          headers: {
            Origin: "https://toolbox.example.test",
            "CF-Connecting-IP": `198.51.100.${index}`,
          },
          body: JSON.stringify({ slug }),
        }),
        env,
      );
      expect(response.status).toBe(204);
    }

    expect(rows).toHaveLength(tools.length);
  });
});

function createMemoryStorage(): { storage: StorageLike; data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    storage: {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => {
        data.set(key, value);
      },
    },
  };
}

function createFakeEventTarget(): StorageEventTargetLike & { dispatch(key: string | null): void } {
  const listeners = new Set<(event: StorageEventLike) => void>();
  return {
    addEventListener(_type, listener) {
      listeners.add(listener);
    },
    removeEventListener(_type, listener) {
      listeners.delete(listener);
    },
    dispatch(key) {
      listeners.forEach((listener) => listener({ key }));
    },
  };
}

describe("popular-tools client & Pages Functions integration", () => {
  it("completes reportToolUsage -> Pages Function -> fetchTopPopularity -> popularityStore -> sortToolsByPopularity round-trip", async () => {
    const origin = "https://toolbox.example.test";
    const { env } = createFakeStatsBindings();
    const pending: Array<Promise<Response>> = [];
    const beaconUrls: string[] = [];

    const sendBeacon = (url: string, data: BodyInit) => {
      beaconUrls.push(url);
      pending.push(
        handleStatsEventRequest(
          new Request(`${origin}${url}`, {
            method: "POST",
            headers: { Origin: origin, "CF-Connecting-IP": "203.0.113.1" },
            body: data,
          }),
          env,
        ),
      );
      return true;
    };

    expect(reportToolUsage("bmi", { sendBeacon })).toBe(true);
    expect(beaconUrls).toEqual([STATS_EVENTS_PATH]);

    expect(
      reportToolUsage("bmi", {
        statsUrl: "https://toolbox.example.test///",
        sendBeacon: null,
        fetchImpl: createEventFetchAdapter(env, {
          Origin: origin,
          "CF-Connecting-IP": "203.0.113.2",
        }),
      }),
    ).toBe(true);

    expect(
      reportToolUsage("json", {
        sendBeacon: null,
        fetchImpl: createEventFetchAdapter(env, {
          Origin: origin,
          "CF-Connecting-IP": "203.0.113.3",
        }),
      }),
    ).toBe(true);

    const responses = await Promise.all(pending);
    expect(responses.every((res) => res.status === 204)).toBe(true);

    // Wait a microtask for fire-and-forget fetchImpl events to finish inserting.
    await new Promise((resolve) => setTimeout(resolve, 0));

    const { storage, data } = createMemoryStorage();
    const store = createPopularityStore({ storage, eventTarget: null, now: () => 1_000_000 });
    expect(store.getServerSnapshot()).toBeNull();
    expect(store.getSnapshot()).toBeNull();

    const ok = await refreshPopularity(store, {
      fetchImpl: (input) => {
        expect(input).toBe(STATS_TOP_PATH);
        return handleStatsTopRequest(new Request(`${origin}${input}`), env);
      },
    });
    expect(ok).toBe(true);
    expect(store.getSnapshot()).toEqual({ bmi: 2, json: 1 });
    expect(data.has(POPULARITY_CACHE_KEY)).toBe(true);

    const sorted = sortToolsByPopularity(toolRegistry.all(), store.getSnapshot());
    expect(sorted[0].slug).toBe("bmi");
    expect(sorted[1].slug).toBe("json");
  });

  it("hydrates from localStorage cache, expires stale entries, syncs storage events, and keeps cache on fetch failure", async () => {
    let now = 10_000;
    const { storage, data } = createMemoryStorage();
    const eventTarget = createFakeEventTarget();
    storage.setItem(
      POPULARITY_CACHE_KEY,
      JSON.stringify({
        cachedAt: 5_000,
        top: [
          { slug: "json", count: 4 },
          { slug: "INVALID!", count: 99 },
          { slug: "bmi", count: 0 },
        ],
      }),
    );

    const store = createPopularityStore({
      storage,
      eventTarget,
      now: () => now,
      maxAgeMs: 10_000,
    });
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    expect(store.getServerSnapshot()).toBeNull();
    expect(store.getSnapshot()).toEqual({ json: 4 });

    // Network failure preserves cached popularity instead of clearing it.
    const failed = await refreshPopularity(store, {
      fetchImpl: async () => new Response(JSON.stringify({ error: "stats_unavailable" }), { status: 503 }),
    });
    expect(failed).toBe(false);
    expect(store.getSnapshot()).toEqual({ json: 4 });

    // Cross-tab storage update refreshes subscribers.
    data.set(
      POPULARITY_CACHE_KEY,
      JSON.stringify({ cachedAt: now, top: [{ slug: "base64", count: 7 }] }),
    );
    eventTarget.dispatch(POPULARITY_CACHE_KEY);
    expect(store.getSnapshot()).toEqual({ base64: 7 });
    expect(listener).toHaveBeenCalledTimes(1);

    // Expired cache resolves to null on a fresh store instance.
    now = 30_000;
    const expiredStore = createPopularityStore({ storage, eventTarget: null, now: () => now, maxAgeMs: 10_000 });
    expect(expiredStore.getSnapshot()).toBeNull();

    // Valid empty server payload clears cached popularity.
    const cleared = await refreshPopularity(store, {
      fetchImpl: async () => new Response(JSON.stringify({ top: [] }), { status: 200 }),
    });
    expect(cleared).toBe(true);
    expect(store.getSnapshot()).toBeNull();
    expect(buildPopularityIndex([{ slug: "json", count: 2 }])).toEqual({ json: 2 });

    unsubscribe();
  });

  it("handles malformed /api/stats/top responses and missing fetch gracefully", async () => {
    expect(
      await fetchTopPopularity({
        statsUrl: "",
        fetchImpl: async () => new Response("{}", { status: 200 }),
      }),
    ).toBeNull();

    expect(
      await fetchTopPopularity({
        fetchImpl: async () => new Response("not-json", { status: 200 }),
      }),
    ).toBeNull();

    expect(
      await fetchTopPopularity({
        fetchImpl: async () => new Response(JSON.stringify({ unexpected: true }), { status: 200 }),
      }),
    ).toBeNull();

    expect(
      await fetchTopPopularity({
        fetchImpl: async () => {
          throw new Error("network down");
        },
      }),
    ).toBeNull();
  });

  it("guards invalid slugs or disabled reporting and swallows errors without throwing", async () => {
    const beacon = vi.fn(() => true);
    expect(reportToolUsage("json", { statsUrl: "", sendBeacon: beacon })).toBe(false);
    expect(reportToolUsage("json", { statsUrl: null, sendBeacon: beacon })).toBe(false);
    expect(reportToolUsage("INVALID_SLUG", { sendBeacon: beacon })).toBe(false);
    expect(beacon).not.toHaveBeenCalled();

    expect(
      reportToolUsage("json", {
        sendBeacon: () => {
          throw new Error("beacon blocked");
        },
      }),
    ).toBe(false);

    expect(
      reportToolUsage("json", {
        sendBeacon: null,
        fetchImpl: async () => {
          throw new Error("offline");
        },
      }),
    ).toBe(true);

    // Ensure rejected fetch does not produce an unhandled rejection.
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
});
