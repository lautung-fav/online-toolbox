import { getCloudflareContext } from "@opennextjs/cloudflare";
import {
  buildPopularityIndex,
  POPULARITY_TOP_LIMIT,
  POPULARITY_WINDOW_DAYS,
  type PopularityIndex,
} from "./popular-tools";
import { queryTopPopularTools, type StatsD1Database } from "./stats-store";

export interface FetchPopularityOptions {
  db?: StatsD1Database | null;
  now?: number;
  logger?: Pick<Console, "error">;
}

/**
 * Query aggregate popularity directly from the D1 binding (docs/adr/0004).
 * Missing bindings, uninitialized tables (e.g. clean CI build), or query
 * failures return null so callers fall back cleanly to the catalog order.
 */
export async function fetchPopularity(options: FetchPopularityOptions = {}): Promise<PopularityIndex | null> {
  const logger = options.logger ?? console;

  try {
    const db = "db" in options ? options.db : (await getCloudflareContext({ async: true })).env.DB;
    if (!db) return null;

    const payload = await queryTopPopularTools(db, {
      days: POPULARITY_WINDOW_DAYS,
      limit: POPULARITY_TOP_LIMIT,
      now: options.now,
    });
    return buildPopularityIndex(payload.top);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logger.error(`[popular-tools] D1 popularity query failed; falling back to catalog order: ${message}`);
    return null;
  }
}
