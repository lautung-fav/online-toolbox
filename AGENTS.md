# Online Toolbox Instructions

## Product boundary

This repository contains the Chinese online-toolbox MVP. The production app is the Next.js App Router application at the repository root.

The app includes home, category, search, and tool-detail pages plus theme switching. The catalog mirrors a public directory snapshot plus locally added categories (for example electronics); the authoritative tool and per-category totals are asserted in `src/lib/tool-registry.test.ts`. `ToolDefinition.coverage` must distinguish full, partial, and catalog-only execution instead of overstating support. Tools process user text and files in the browser only. Do not add login, a database, a CMS, a business API, analytics payloads containing user input, or a silent upload fallback. The single deliberate exception is the popular-tools stats worker in `worker/` (Cloudflare Worker + D1), which stores only anonymous aggregate usage events (tool slug + timestamp); the IP feeds a 60-second rate-limit key that auto-expires and is never persisted — never user input or other personal data (see `docs/adr/0002-cloudflare-worker-popular-tools.md`).

## Architecture rules

- Keep the typed catalog in `src/data/tools.ts`; `ToolDefinition` and `ToolRegistry` are the main public seam.
- Keep catalog pages, metadata, structured content, and stable copy in Server Components.
- Keep browser APIs, state, localStorage, theme, clipboard, canvas, and file processing in Client Components.
- Do not pass component instances or functions through the catalog from Server Components. Use stable icon and executor identifiers.
- Use async `params` and `searchParams` types for App Router pages.
- Any user-provided text or file must remain out of server requests, logs, and URL query strings.

## Visual rules

Preserve the clean blue, white, and slate visual system, generous spacing, sidebar/header composition, tool rows, recommendation panel, and responsive behavior. Do not invent a competing visual direction. Use the existing Phosphor icon family.

## Workflow

Work vertically by ticket. Before closing a ticket:

1. Add or update behavior tests at the public seam.
2. Run `npm run typecheck`, `npm run lint`, and the relevant test command.
3. Run the production build when the ticket changes routing or bundling.
4. Verify the rendered flow in a browser at desktop and mobile widths when UI changes.
5. Run the standards/spec review against the ticket diff, then commit one coherent change.

## Commands

```bash
npm install
npm run dev
npm run typecheck
npm run lint
npm test
npm run build
npm run start
```

## Privacy acceptance criteria

The first 15 tools must work without a network request carrying the original input or file. Browser capability limits and processing failures must be visible, actionable, and recoverable. Copy and download actions are local browser operations.

## Deployment

The root app is deployed to Cloudflare Workers via `@opennextjs/cloudflare` (`npm run deploy`; requires Next >= 16.4.5, ISR incremental cache on KV + DO queue — see `docs/adr/0003-cloudflare-workers-migration.md`). Vercel is no longer used. The popular-tools stats worker (`worker/`) deploys separately (`npx wrangler deploy --config worker/wrangler.toml`, see `worker/README.md`) and is read by the app through `NEXT_PUBLIC_STATS_URL`; `NEXT_PUBLIC_*` values are build-time inlined. Never commit `.env` files, or generated `.vercel/` / `.wrangler/` / `.open-next/` state.

## Agent skills

### Issue tracker

Issues 以 GitHub issue 记录在 `lautung/online-toolbox`，详见 `docs/agents/issue-tracker.md`。

### Triage labels

五个默认规范标签：`needs-triage`、`needs-info`、`ready-for-agent`、`ready-for-human`、`wontfix`，详见 `docs/agents/triage-labels.md`。

### Domain docs

产品术语见 `CONTEXT.md`（或按需创建的 `GLOSSARY.md`），架构决策见 `docs/adr/`，详见 `docs/agents/domain.md`。

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
