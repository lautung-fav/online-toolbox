# ADR 0001: Next.js App Router for crawlable local-first tools

## Decision

Use Next.js App Router with Server Components for the catalog, page content, and SEO metadata. Use Client Components only for browser-local tool execution, local preferences, clipboard, canvas, and file APIs.

## Consequences

- Home, category, search, and every tool page have meaningful initial HTML and stable metadata.
- The app can use Vercel's managed SSR/runtime without creating a business API.
- Local-only tool logic stays out of the server rendering path.
- The prototype remains a design reference rather than the production runtime.
