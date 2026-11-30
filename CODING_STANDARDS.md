# Coding Standards

Judgement-call engineering standards for Online Toolbox. Apply every applicable rule below during code review and when authoring new modules or tests; skip checks that `tsc`, `eslint`, or `vitest` already enforce mechanically.

## Privacy & Visible Degradation

- Keep all catalog tools (totals asserted in `src/lib/tool-registry.test.ts`) browser-local: process user text and files strictly in client memory, Web APIs, or WASM, and keep user inputs out of server requests, logs, and URL query strings.
- Surface browser capability limits, parse errors, and tool storage write failures visibly in the UI via `<ToolError>` (`src/components/tools/shared.tsx`) with a recoverable path. Replace silent `catch {}` blocks with explicit error states wherever user workspace data (for example local notes) can be lost.
- Keep anonymous usage events (`/api/stats/events` and `src/lib/stats-store.ts`, see `docs/adr/0002-cloudflare-worker-popular-tools.md` & `docs/adr/0004-merge-stats-into-main-worker.md`) strictly limited to `{ slug, timestamp }`; never extend event payloads with device, query, or user data.

## Client State & React 19 Hydration

- Back `localStorage` and cross-tab synchronized client state with `useSyncExternalStore` using a stable constant `getServerSnapshot` (see `src/lib/visitor-state.ts`).
- Persist storage updates inside event handlers or store mutators rather than calling `setState` inside effects or deferring initial storage hydration via `setTimeout(..., 0)`.

## Tool Modules & Shared Seams

- Separate pure parsing, encoding, formatting, and validation in `src/lib/` from interactive React state in `src/components/tools/`.
- Reuse existing workspace primitives instead of reimplementing them locally:
  - UI & Blob lifecycle: `useObjectUrl`, `downloadBlob`, `loadImage`, `ToolIntro`, `ToolSurface`, `ToolError`, `ToolSuccess`, `CopyButton`, `DownloadButton`, `FilePicker` in `src/components/tools/shared.tsx`.
  - Formatting & safe error strings: `escapeXml`, `formatBytes`, `errorMessage` in `src/lib/format.ts`.
  - Audio PCM/WAV codecs: `src/lib/audio-pcm.ts`.
  - Electrician enums, input parsing, and rounding: `parseField`, `roundTo`, `SQRT3` in `src/lib/electrician/common.ts`.
- Give every active tool group component uniform `{ toolId: string }` props and register it once in `src/data/executor-manifest.ts` so `ToolWorkspace` (`src/components/tool-workspace.tsx`) stays exhaustive without type assertions.
- Pass only serializable primitives, icon keys, and executor string identifiers across the Server/Client boundary from `src/data/tools.ts` and `src/lib/shell-data.ts`.

## Architecture & Visual Discipline

- Preserve the blue, white, and slate visual system for the shared shell and core UI, using each category's configured accent color in `src/data/categories.ts`, layout composition, responsive behavior, and Phosphor icon family (`@phosphor-icons/react`).

## Bundle & Navigation Discipline

- Persistent shell components (`app-shell.tsx`, `sidebar-nav.tsx`, `topbar-search.tsx`), `directory-client.tsx`, and light client helpers (`visitor-state.ts`, `tool-search.ts`, `shell-navigation.ts`) stay catalog-free so category, search, and tool pages never pull `src/data/expanded-tool-seeds.ts` into their client JS bundle. `eslint.config.mjs` enforces the import fence; keep server-assembled `ShellData` (`src/lib/shell-data.ts`) as the boundary.

## Testing & Browser Verification

- Write behavior tests against public module seams (`ToolRegistry`, `visitor-state`, `popular-tools`, `shell-navigation`, `tool-search`, and pure parsers/codecs).
- Inject in-memory adapters (`StorageLike`, `fetchImpl`, in-memory D1/KV fakes) to verify contracts cleanly; avoid regex-scraping source files or duplicating implementation constants in tests.
- Cover bounds, parameter clamping, malformed inputs, and bidirectional codecs/round-trips.
- Automated browser profiles can retain `localStorage` across runs: verify clean first-visit empty-state invariants in unit tests with a fresh `StorageLike` store, and run `npm run test:e2e` (plus targeted desktop/mobile checks when UI changes).

## Domain Terminology

- Use the canonical Chinese product vocabulary defined in `GLOSSARY.md` across UI copy, specs, issues, and test descriptions (for example, distinguish `本地处理`, `服务端处理`, and `服务端渲染`, and keep `收藏`, `最近使用`, and `热门工具` distinct).
- Keep `GLOSSARY.md` strictly product-domain terminology; record architectural and implementation decisions in `docs/adr/`.
