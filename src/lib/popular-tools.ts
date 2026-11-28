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
