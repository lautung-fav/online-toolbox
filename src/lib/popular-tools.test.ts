import { afterEach, describe, expect, it, vi } from "vitest";
import { toolRegistry } from "@/lib/tool-registry";
import statsWorker, { type StatsD1PreparedStatement, type StatsWorkerEnv } from "../../worker/src/index.js";
import {
  fetchPopularity,
  hasPopularityData,
  POPULARITY_TOP_LIMIT,
  reportToolUsage,
  sortToolsByPopularity,
  type StatsFetch,
  WORKER_SLUG_PATTERN,
} from "./popular-tools";

interface UsageRow {
  slug: string;
  ts: number;
}

function createFakeWorkerEnv(allowedOrigin = "https://toolbox.example.test") {
  const rows: UsageRow[] = [];
  const throttle = new Map<string, { value: string; ttl: number | undefined }>();
  let lastTopLimit: number | null = null;

  const env: StatsWorkerEnv = {
    ALLOWED_ORIGIN: allowedOrigin,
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

function createWorkerFetchAdapter(
  env: StatsWorkerEnv,
  headers: Record<string, string> = {},
): StatsFetch {
  return (input, init) => {
    const mergedHeaders = new Headers(init?.headers);
    for (const [key, value] of Object.entries(headers)) {
      if (!mergedHeaders.has(key)) mergedHeaders.set(key, value);
    }
    return statsWorker.fetch(new Request(input, { ...init, headers: mergedHeaders }), env);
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

describe("stats worker runtime contract", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("enforces Origin fail-closed checks on POST /events", async () => {
    const { env, rows } = createFakeWorkerEnv("https://toolbox.example.test");

    const missingOrigin = await statsWorker.fetch(
      new Request("https://stats.example.test/events", {
        method: "POST",
        body: JSON.stringify({ slug: "json" }),
      }),
      env,
    );
    expect(missingOrigin.status).toBe(403);

    const wrongOrigin = await statsWorker.fetch(
      new Request("https://stats.example.test/events", {
        method: "POST",
        headers: { Origin: "https://evil.example.test" },
        body: JSON.stringify({ slug: "json" }),
      }),
      env,
    );
    expect(wrongOrigin.status).toBe(403);

    const unconfigured = createFakeWorkerEnv("");
    const failClosed = await statsWorker.fetch(
      new Request("https://stats.example.test/events", {
        method: "POST",
        headers: { Origin: "https://toolbox.example.test" },
        body: JSON.stringify({ slug: "json" }),
      }),
      unconfigured.env,
    );
    expect(failClosed.status).toBe(403);
    expect(rows).toEqual([]);
  });

  it("validates payload size, JSON syntax, and slug format on POST /events", async () => {
    const { env, rows } = createFakeWorkerEnv("https://toolbox.example.test");
    const post = (body: string) =>
      statsWorker.fetch(
        new Request("https://stats.example.test/events", {
          method: "POST",
          headers: { Origin: "https://toolbox.example.test", "CF-Connecting-IP": "1.2.3.4" },
          body,
        }),
        env,
      );

    expect((await post("x".repeat(257))).status).toBe(400);
    expect((await post("{bad json")).status).toBe(400);
    expect((await post(JSON.stringify({ slug: "Bad_Slug!" }))).status).toBe(400);
    expect(rows).toEqual([]);
  });

  it("throttles duplicate IP+slug events within 60s and accepts distinct IPs or slugs", async () => {
    const { env, rows, throttle } = createFakeWorkerEnv("https://toolbox.example.test");
    const send = (slug: string, ip: string) =>
      statsWorker.fetch(
        new Request("https://stats.example.test/events", {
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

  it("clamps /top query parameters, filters by window, and prunes events older than 90 days", async () => {
    const now = Date.UTC(2026, 10, 29, 12, 0, 0);
    vi.spyOn(Date, "now").mockReturnValue(now);
    const dayMs = 24 * 60 * 60 * 1000;

    const { env, rows, getLastTopLimit } = createFakeWorkerEnv();
    rows.push(
      { slug: "ancient", ts: now - 91 * dayMs },
      { slug: "old-window", ts: now - 40 * dayMs },
      { slug: "bmi", ts: now - 2 * dayMs },
      { slug: "json", ts: now - 1 * dayMs },
      { slug: "json", ts: now - 1000 },
      { slug: "base64", ts: now - 1000 },
    );

    const lowRes = await statsWorker.fetch(
      new Request("https://stats.example.test/top?days=0&limit=0"),
      env,
    );
    expect(lowRes.status).toBe(200);
    const lowBody = (await lowRes.json()) as { windowDays: number; top: Array<{ slug: string; count: number }> };
    expect(lowBody.windowDays).toBe(1);
    expect(getLastTopLimit()).toBe(1);
    expect(lowBody.top).toEqual([{ slug: "json", count: 2 }]);

    const invalidRes = await statsWorker.fetch(
      new Request("https://stats.example.test/top?days=invalid&limit=invalid"),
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

    const highRes = await statsWorker.fetch(
      new Request("https://stats.example.test/top?days=999&limit=999"),
      env,
    );
    expect(highRes.status).toBe(200);
    const highBody = (await highRes.json()) as { windowDays: number; top: Array<{ slug: string; count: number }> };
    expect(highBody.windowDays).toBe(365);
    expect(getLastTopLimit()).toBe(250);
    expect(getLastTopLimit()).toBeGreaterThanOrEqual(POPULARITY_TOP_LIMIT);
    expect(highBody.top).toHaveLength(5);

    await statsWorker.scheduled({}, env);
    expect(rows.some((row) => row.slug === "ancient")).toBe(false);
    expect(rows.some((row) => row.slug === "old-window")).toBe(true);
  });

  it("accepts every catalog slug in POST /events", async () => {
    const { env, rows } = createFakeWorkerEnv("https://toolbox.example.test");
    const tools = toolRegistry.all();

    for (let index = 0; index < tools.length; index += 1) {
      const slug = tools[index].slug;
      expect(slug).toMatch(WORKER_SLUG_PATTERN);
      const response = await statsWorker.fetch(
        new Request("https://stats.example.test/events", {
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

describe("popular-tools protocol module", () => {
  it("completes reportToolUsage → worker → fetchPopularity → sortToolsByPopularity round-trip with trailing slashes", async () => {
    const origin = "https://toolbox.example.test";
    const { env } = createFakeWorkerEnv(origin);
    const pending: Array<Promise<Response>> = [];

    const sendBeacon = (url: string, data: BodyInit) => {
      pending.push(
        statsWorker.fetch(
          new Request(url, {
            method: "POST",
            headers: { Origin: origin, "CF-Connecting-IP": "203.0.113.1" },
            body: data,
          }),
          env,
        ),
      );
      return true;
    };

    expect(
      reportToolUsage("bmi", {
        statsUrl: "https://stats.example.test///",
        sendBeacon,
      }),
    ).toBe(true);

    expect(
      reportToolUsage("bmi", {
        statsUrl: "https://stats.example.test/",
        sendBeacon: null,
        fetchImpl: createWorkerFetchAdapter(env, {
          Origin: origin,
          "CF-Connecting-IP": "203.0.113.2",
        }),
      }),
    ).toBe(true);

    expect(
      reportToolUsage("json", {
        statsUrl: "https://stats.example.test",
        sendBeacon: null,
        fetchImpl: createWorkerFetchAdapter(env, {
          Origin: origin,
          "CF-Connecting-IP": "203.0.113.3",
        }),
      }),
    ).toBe(true);

    const responses = await Promise.all(pending);
    expect(responses.every((res) => res.status === 204)).toBe(true);

    // Wait a microtask for fire-and-forget fetchImpl events to finish inserting.
    await new Promise((resolve) => setTimeout(resolve, 0));

    const fetchSpy = vi.fn<StatsFetch>(createWorkerFetchAdapter(env));
    const popularity = await fetchPopularity({
      statsUrl: "https://stats.example.test///",
      fetchImpl: fetchSpy,
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      `https://stats.example.test/top?days=30&limit=${POPULARITY_TOP_LIMIT}`,
      { next: { revalidate: 3600 } },
    );
    expect(popularity).toEqual({ bmi: 2, json: 1 });

    const sorted = sortToolsByPopularity(toolRegistry.all(), popularity);
    expect(sorted[0].slug).toBe("bmi");
    expect(sorted[1].slug).toBe("json");
  });

  it("degrades silently on missing statsUrl and logs fallback on worker errors or malformed payloads", async () => {
    const logger = { error: vi.fn() };
    const fetchNever = vi.fn<StatsFetch>();

    expect(await fetchPopularity({ statsUrl: null, fetchImpl: fetchNever, logger })).toBeNull();
    expect(await fetchPopularity({ statsUrl: "   ", fetchImpl: fetchNever, logger })).toBeNull();
    expect(fetchNever).not.toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();

    const serverError = await fetchPopularity({
      statsUrl: "https://stats.example.test",
      fetchImpl: async () => new Response("boom", { status: 500 }),
      logger,
    });
    expect(serverError).toBeNull();
    expect(logger.error).toHaveBeenCalledTimes(1);

    const badShape = await fetchPopularity({
      statsUrl: "https://stats.example.test",
      fetchImpl: async () => Response.json({ top: "not-an-array" }),
      logger,
    });
    expect(badShape).toBeNull();
    expect(logger.error).toHaveBeenCalledTimes(2);

    const filteredEntries = await fetchPopularity({
      statsUrl: "https://stats.example.test",
      fetchImpl: async () =>
        Response.json({
          top: [
            { slug: "json", count: 5 },
            { slug: "bad-count", count: Number.NaN },
            { slug: 123, count: 2 },
          ],
        }),
      logger,
    });
    expect(filteredEntries).toEqual({ json: 5 });

    const rejected = await fetchPopularity({
      statsUrl: "https://stats.example.test",
      fetchImpl: async () => {
        throw new Error("network down");
      },
      logger,
    });
    expect(rejected).toBeNull();
    expect(logger.error).toHaveBeenCalledTimes(3);
  });

  it("guards invalid slugs and swallows reporting errors without throwing", async () => {
    const beacon = vi.fn(() => true);
    expect(reportToolUsage("json", { statsUrl: "", sendBeacon: beacon })).toBe(false);
    expect(reportToolUsage("INVALID_SLUG", { statsUrl: "https://stats.example.test", sendBeacon: beacon })).toBe(false);
    expect(beacon).not.toHaveBeenCalled();

    expect(
      reportToolUsage("json", {
        statsUrl: "https://stats.example.test",
        sendBeacon: () => {
          throw new Error("beacon blocked");
        },
      }),
    ).toBe(false);

    expect(
      reportToolUsage("json", {
        statsUrl: "https://stats.example.test",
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
