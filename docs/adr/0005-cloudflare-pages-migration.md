# ADR 0005: Cloudflare Pages static export with Pages Functions for popular-tools stats

## Status

Supersedes ADR 0003 and ADR 0004 while preserving the privacy boundary (`{ slug, timestamp }` only, browser-local tools).

## Decision

Host the product on **Cloudflare Pages** (`online-toolbox` Pages project) so custom domains (including external DNS CNAME setups) can be attached cleanly without Workers Custom Domain constraints:

- Build the Next.js 16 application with `output: "export"` into `out/`, removing `@opennextjs/cloudflare`, `worker.mjs`, `NEXT_INC_CACHE_KV`, and `NEXT_CACHE_DO_QUEUE` (`@cloudflare/next-on-pages` is unmaintained and does not support Next.js 16).
- Parse `/search?q=` in `DirectoryClient` via `useSearchParams()` inside `<Suspense>` (matching `/?view=` in `HomeClient`), and mark `app/robots.ts` and `app/sitemap.ts` with `dynamic = "force-static"`.
- Serve `POST /api/stats/events` and `GET /api/stats/top` via same-origin **Cloudflare Pages Functions** (`functions/api/stats/events.ts`, `functions/api/stats/top.ts`) reusing `src/lib/stats-store.ts` and bound directly to `DB` (`online-toolbox-stats` D1) and `THROTTLE` (KV) in `wrangler.jsonc`.
- Return `Cache-Control: public, max-age=300, s-maxage=3600` on `GET /api/stats/top` so Cloudflare's CDN caches the 30-day popularity ranking at the edge for 1 hour.
- On the home page (`HomeClient`), hydrate deterministic catalog order on initial HTML (`getServerSnapshot() => null`), immediately apply the last cached ranking from `localStorage` (`toolbox:popularity:v1`, non-user-data read cache) via `useSyncExternalStore`, and silently refresh from `GET /api/stats/top` in the background (degrading cleanly to catalog order if unavailable).
- Replace the Workers `scheduled` cron with a daily GitHub Actions workflow (`.github/workflows/prune-stats.yml`) executing D1 retention pruning (>90 days) via `wrangler d1 execute`.

## Consequences

- Single Cloudflare Pages deployment target (`npm run deploy` / CI `wrangler pages deploy out`), with Playwright E2E running against `wrangler pages dev out` and local D1/KV simulation.
- `NEXT_PUBLIC_SITE_URL` remains build-time inlined for `robots.txt` and `sitemap.xml`; changing the custom domain requires updating `vars.NEXT_PUBLIC_SITE_URL` and redeploying.
- Removing OpenNext eliminates runtime SSR/ISR and Durable Object/KV cache bindings while preserving real cross-visitor 30-day tool popularity.
