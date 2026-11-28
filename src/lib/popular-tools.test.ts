import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { toolRegistry } from "@/lib/tool-registry";
import { POPULARITY_TOP_LIMIT, sortToolsByPopularity, WORKER_SLUG_PATTERN } from "./popular-tools";

// The worker is plain ESM outside the TypeScript build; contract tests read
// its source so the duplicated constants cannot drift silently.
const WORKER_SOURCE = readFileSync(fileURLToPath(new URL("../../worker/src/index.js", import.meta.url)), "utf8");

function workerConstant(name: string): string {
  const match = WORKER_SOURCE.match(new RegExp(`const ${name} = (.*?);`));
  if (!match) throw new Error(`worker constant ${name} not found`);
  return match[1];
}

describe("sortToolsByPopularity", () => {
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
  });

  it("treats slugs absent from the index as zero and keeps catalog order", () => {
    const popularity = { [tools[10].slug]: 1 };
    const sorted = sortToolsByPopularity(tools, popularity);
    expect(sorted[0]).toBe(tools[10]);
    expect(sorted.slice(1)).toEqual(tools.filter((tool) => tool !== tools[10]));
  });
});

describe("worker contract", () => {
  // The worker (worker/src/index.js) only records events whose slug matches
  // WORKER_SLUG_PATTERN; every catalog slug must pass, or it can never rank.
  it("accepts every catalog slug", () => {
    for (const tool of toolRegistry.all()) {
      expect(tool.slug).toMatch(WORKER_SLUG_PATTERN);
    }
  });

  it("keeps the slug pattern in sync with the worker", () => {
    expect(workerConstant("SLUG_PATTERN")).toBe(`/${WORKER_SLUG_PATTERN.source}/`);
  });

  it("keeps the home fetch limit within the worker's top limit", () => {
    expect(Number(workerConstant("MAX_TOP_LIMIT"))).toBeGreaterThanOrEqual(POPULARITY_TOP_LIMIT);
  });
});
