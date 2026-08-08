# Prototype Instructions

Run the local server yourself and open the preview in the browser available to this environment. Do not give the user server-start instructions when you can run it.

Before making substantial visual changes, use the Product Design plugin's `get-context` skill when the visual source is unclear or no longer matches the current goal. When the user gives durable prototype-specific design feedback, preferences, or decisions, record them in `AGENTS.md`.

When implementing from a selected generated mock, treat that image as the source of truth for layout, component anatomy, density, spacing, color, typography, visible content, and hierarchy.

Build app UI in `src/`. Keep `.openai/hosting.json`, `worker/index.js`, `scripts/prepare-sites-build.mjs`, and `tests/sites-worker.test.mjs` intact so the same local prototype can be handed to Sites. Before a Sites handoff, run `npm run build` and `npm run test:sites`; the build must leave `dist/client/index.html`, `dist/server/index.js`, and `dist/.openai/hosting.json`.

## Confirmed product direction

- The first delivery is an online-toolbox MVP with a home page, category pages, tool detail pages, search, and theme switching.
- Initial categories are text, image, developer, PDF, and everyday calculation tools; the first catalog should contain roughly 10–20 real tools.
- The first catalog is 15 independent tool pages: JSON formatter, Base64 encoder/decoder, word counter; image compression, resize, format conversion; UUID generator, timestamp converter, regex tester; PDF merge, split, and image conversion; percentage, BMI, and date calculators.
- MVP navigation is task-first: home/category/search lead directly to a single tool page where the task is completed. Workflows and tutorials are not part of the main navigation or a standalone content center yet; keep future associations in the content model.
- All first-wave tools use browser-local processing: raw input and files must not be sent to the server, unsupported browsers and failures are explicit, and there is no silent upload fallback. Server-dependent tools are outside this 15-tool MVP.
- Deploy the MVP to Vercel with framework-managed SSR for crawlable page HTML. Do not add a business API, database, or CMS; Vercel's SSR runtime is allowed, while tool execution remains browser-local.
- Keep the tool catalog in typed static data at `src/data/tools.ts`; each tool owns its implementation page, and the SSR framework generates route HTML and SEO metadata for Vercel.
- The chosen SSR framework is Next.js App Router. Keep the page shell, catalog content, and SEO metadata in Server Components; isolate tool execution, file APIs, local storage, theme switching, and other browser-only behavior in Client Components.
- Treat this `prototype/` directory, its `AGENTS.md`, and the checked-in QA screenshots as the current design and engineering handoff; do not block implementation on a separate Figma file.
- Prefer browser-local processing and avoid uploading user input or files whenever the feature can be implemented locally. Any server-side processing must be explicit and degrade gracefully.
- Visual direction is supplied by an external designer. Treat the forthcoming design handoff as the source of truth for layout, tokens, typography, assets, and responsive states; do not invent a competing visual system in the prototype.
