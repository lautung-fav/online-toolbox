# Online Toolbox Instructions

## Product & Privacy Boundary

This repository contains the Chinese online-toolbox Next.js App Router MVP (home, category, search, tool-detail pages, and theme switching). The catalog mirrors a public directory snapshot plus locally added categories; authoritative tool and per-category totals are asserted in `src/lib/tool-registry.test.ts`. `ToolDefinition.coverage` must accurately report `full`, `partial`, or `catalog-only` execution.

- **Browser-local execution**: All catalog tools process user text and files strictly in the browser, keeping user inputs out of server requests, logs, URL query strings, and silent upload fallbacks. Copy and download stay local, and browser capability limits or storage failures must surface visibly and recoverably.
- **No accounts or user-data backend**: Never add login, a user database, a CMS, a business API, or analytics containing user input. The sole persistence boundary is the built-in popular-tools stats bindings (`DB` D1 + `THROTTLE` KV in `wrangler.jsonc`, see `docs/adr/0002-cloudflare-worker-popular-tools.md` & `docs/adr/0004-merge-stats-into-main-worker.md`), which record only `{ slug, timestamp }` usage events and feed an expiring 60-second rate-limit key from the caller IP without persisting personal data.

## Architecture Rules

- Keep the typed catalog in `src/data/tools.ts`, with `ToolDefinition` and `ToolRegistry` as the catalog seam.
- Keep catalog pages, metadata, structured content, and stable copy in Server Components; keep browser APIs, `localStorage`, clipboard, canvas, and file processing in Client Components.
- Pass only serializable values (stable icon and executor identifiers) across the Server/Client catalog boundary.
- Use async `params` and `searchParams` types for App Router pages.
- Preserve the blue, white, and slate visual system, layout composition, responsive behavior, and Phosphor icon family.

## Core Seams

- `src/data/tools.ts` & `src/data/executor-manifest.ts`: Typed catalog, active tool executor groups, coverage overrides, and `ToolWorkspace` dispatch (`{ toolId: string }`).
- `src/data/categories.ts`: Single source of truth for categories, colors, and navigation icons.
- `src/lib/visitor-state.ts`: Catalog-free `useSyncExternalStore` store for device favorites (`[]` default) and MRU-8 recent tools.
- `src/lib/popular-tools.ts`, `src/lib/stats-store.ts`, `src/lib/popular-tools-server.ts` & `app/api/stats/*/route.ts`: Popular-tools client protocol, D1/KV stats storage/validation, server query helper, and same-origin Route Handlers.
- `worker.mjs`: Minimal custom Worker entrypoint wrapping `.open-next/worker.js` to re-export `DOQueueHandler` and run the daily `scheduled` D1 retention cleanup.
- `src/lib/shell-navigation.ts` & `src/lib/tool-search.ts`: Zero-catalog shell view/URL/keyboard helpers and shared search predicate.
- `src/lib/audio-pcm.ts`, `src/lib/format.ts` & `src/components/tools/shared.tsx`: Shared PCM/WAV codecs, XML/byte/error helpers, `useObjectUrl`, `ToolIntro`, and `ToolError`.

## Workflow

Work vertically by ticket; finish verification, standards/spec review, and commit one coherent change before starting the next refactor:

1. Add or update behavior tests at the public seam.
2. Run `npm run typecheck`, `npm run lint`, and `npm test` (also `npm run build` when changing routing or bundling).
3. Verify rendered desktop and mobile flows in a browser when UI changes.
4. Review the diff against `CODING_STANDARDS.md`, then commit one coherent change.

## Deployment

The app and popular-tools stats run together in a single Cloudflare Worker via `@opennextjs/cloudflare` (`npm run deploy`; Next >= 16.4.5, ISR incremental cache on `NEXT_INC_CACHE_KV` + `DOQueueHandler`, D1 `DB`, KV `THROTTLE`, and daily cron in `worker.mjs` — see `docs/adr/0003-cloudflare-workers-migration.md` & `docs/adr/0004-merge-stats-into-main-worker.md`). D1 schema lives at `db/schema.sql`. Keep `.env*`, `.vercel/`, `.wrangler/`, and `.open-next/` untracked.

## References

- **Coding standards (reviewing diffs, adding tools, or writing cross-seam tests)**: Read `CODING_STANDARDS.md`.
- **Domain glossary & ADRs (product terms, copy, or design decisions)**: Read `CONTEXT.md`, `docs/adr/`, and `docs/agents/domain.md`.
- **Issues & triage labels (`lautung/online-toolbox`)**: Read `docs/agents/issue-tracker.md` and `docs/agents/triage-labels.md`.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
