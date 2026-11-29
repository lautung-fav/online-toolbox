# ADR 0004: Merge popular-tools stats into the main Cloudflare Worker

## Status

Supersedes the two-Worker split of ADR 0002 and ADR 0003 while preserving the privacy boundary (`{ slug, timestamp }` only, browser-local tools).

## Decision

Merge `online-toolbox-stats` into the single `online-toolbox` Cloudflare Worker:

- Bind `DB` (`online-toolbox-stats` D1 database) and `THROTTLE` (KV namespace) directly in the root `wrangler.jsonc`, alongside `NEXT_INC_CACHE_KV` and `NEXT_CACHE_DO_QUEUE`.
- Serve `POST /api/stats/events` and `GET /api/stats/top` via Next.js App Router Route Handlers (`app/api/stats/*/route.ts`) using `@opennextjs/cloudflare` `getCloudflareContext({ async: true })`.
- Query `env.DB` directly inside `fetchPopularity()` (`src/lib/popular-tools-server.ts`) and keep `export const revalidate = 3600` on `app/(shell)/page.tsx` for ISR.
- Report client usage events to same-origin `/api/stats/events` with fail-closed `Origin` checks (same-origin by default, or `ALLOWED_ORIGIN` when explicitly set), removing `NEXT_PUBLIC_STATS_URL` and CORS overhead.
- Keep a minimal custom Worker entrypoint (`worker.mjs`) wrapping `.open-next/worker.js` solely to re-export `DOQueueHandler` and handle the daily `scheduled` cron that prunes `usage_events` older than 90 days.

## Consequences

- Single deployment target (`npm run deploy` from repo root) and single Worker on Cloudflare.
- Local `npm run dev` exercises both UI and stats Route Handlers against local Wrangler D1/KV simulation via `initOpenNextCloudflareForDev()`.
- The legacy `worker/` directory and `NEXT_PUBLIC_STATS_URL` build env var are removed; D1 schema lives in `db/schema.sql`.

## Amendment (2026-11-29)

D1 schema management has moved from the standalone `db/schema.sql` file to Wrangler D1 migrations under `db/migrations/` (`migrations_dir` in `wrangler.jsonc`), applied automatically before Worker deployment in CI.
