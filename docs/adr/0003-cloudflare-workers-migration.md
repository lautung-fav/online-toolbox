# ADR 0003: Single-platform deployment on Cloudflare Workers

## Status

Supersedes ADR 0001 (Vercel-managed Next.js SSR) and ADR 0002 (Vercel app + standalone stats Worker).

## Decision

Host the whole product on one Cloudflare account. The Next.js app runs on Cloudflare Workers via `@opennextjs/cloudflare` (requires Next >= 16.4.5), with the ISR incremental cache on KV and the revalidation queue on a Durable Object. The popular-tools stats worker (`worker/`) remains a separate Worker on the same account. Vercel is removed.

Why: the owner wants a single platform. Cloudflare Pages is not viable for this app — its Next.js adapter (`@cloudflare/next-on-pages`) does not support Next.js 16 and is no longer developed; Workers with static assets is Cloudflare's own successor for full-stack Next.js. R2 was not enabled on the account, so the KV incremental cache backs ISR instead — the ~1-hour revalidate cadence makes KV's eventual consistency irrelevant.

## Consequences

- App deploy: `npm run deploy` from the repo root (opennextjs-cloudflare build + deploy). Stats worker deploy must pass `--config worker/wrangler.toml`, because the root `wrangler.jsonc` now exists and wrangler otherwise finds the wrong config.
- Next.js must stay >= 16.4.5 (adapter peer range); `eslint-config-next` tracks the Next version.
- `NEXT_PUBLIC_SITE_URL` and `NEXT_PUBLIC_STATS_URL` are build-time inlined; changing domains or the worker URL requires a rebuild and redeploy.
- Time-based ISR (home popularity revalidate: 3600) depends on the KV incremental cache (`NEXT_INC_CACHE_KV`) + DO queue (`NEXT_CACHE_DO_QUEUE`); no tag cache — the app never uses `revalidateTag`/`revalidatePath`.
