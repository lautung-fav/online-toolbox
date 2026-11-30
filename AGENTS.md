# Online Toolbox Instructions

## Product & Privacy Boundary

This repository contains the Chinese online-toolbox Next.js App Router MVP (home, category, search, tool-detail pages, and theme switching). Authoritative tool and per-category totals are asserted in `src/lib/tool-registry.test.ts`; `ToolDefinition.coverage` must accurately report `full`, `partial`, or `catalog-only`.

- **Browser-local execution**: Process tool inputs strictly in the browser; keep inputs out of server requests, logs, and URL query strings, and surface capability/storage errors visibly.
- **No accounts or user-data backend**: Never add login, a user database, a CMS, or analytics containing user input. The sole persistence boundary is popular-tools stats (`DB` D1 + `THROTTLE` KV in `wrangler.jsonc`, recording only `{ slug, timestamp }`).

## Architecture Rules

- Keep the typed catalog in `src/data/tools.ts` (`ToolDefinition`, `ToolRegistry`), and keep catalog pages, metadata, and stable copy in Server Components while isolating browser APIs (`localStorage`, clipboard, canvas, files) to Client Components.
- Packages are deep modules: see [src/packages/README.md](./src/packages/README.md) before adding or importing one.

## Workflow

Work vertically by ticket; finish verification, standards/spec review, and commit one coherent change before starting the next:

1. Add or update behavior tests at the public seam.
2. Run `npm run check` (`typecheck`, `lint`, `lint:boundaries`, and `test`; plus `npm run cf-typecheck` when editing `wrangler.jsonc`; `npm run build:cf` when changing routing, Worker entry, or bundling; `npm run test:e2e:fresh` for fresh static Pages E2E, or `npm run preview` for local preview with D1 migrations; `npm run worktree:setup` in new git worktrees).
3. Verify rendered desktop and mobile flows in a browser when UI changes.
4. Review the diff against `CODING_STANDARDS.md`, then commit one coherent change.

## Deployment

Static pages (`output: "export"` -> `out/`) and popular-tools stats Pages Functions (`functions/api/stats/*`) deploy together on Cloudflare Pages (`npm run deploy` / CI `deploy` job using `wrangler pages deploy out` with D1 `DB`, KV `THROTTLE`, and daily 90-day pruning in `.github/workflows/prune-stats.yml` — see `docs/adr/0005-cloudflare-pages-migration.md`). D1 migrations live in `db/migrations/`.

## References

- **Coding standards & shared seams (reviewing diffs, adding tools, or writing tests)**: Read `CODING_STANDARDS.md`.

## Agent skills

### Issue tracker

GitHub Issues on `lautung/online-toolbox` via `gh` CLI (`PRs as a request surface: no`). See `docs/agents/issue-tracker.md`.

### Triage labels

Default five canonical triage roles (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout (`GLOSSARY.md` + `docs/adr/` at repo root). See `docs/agents/domain.md`.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
