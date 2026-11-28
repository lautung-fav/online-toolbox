# ADR 0002: Cloudflare Worker for aggregate popular-tools ranking

## Decision

Add the project's first backend: a standalone Cloudflare Worker (`worker/`) that records anonymous aggregate usage events (tool slug + timestamp, nothing else) into D1 and serves a time-windowed popularity ranking over them. The Next.js app stays on Vercel and reads the ranking server-side via `fetch` with `next: { revalidate: 3600 }`. This amends the "no database, no business API" boundary of ADR 0001 as one deliberate exception: a popularity ranking requires aggregating across visitors, which browser-local storage cannot do, and slug-only events keep the "user input never leaves the browser" rule intact.

## Considered Options

- Full migration to Cloudflare (OpenNext): one platform, but a large unrelated project for a counter-sized feature.
- localStorage-only popularity: cannot aggregate across visitors, which is the entire point.
- Third-party analytics service: heavier payloads and less control than slug+timestamp events.

## Consequences

- Two deploy targets from now on (Vercel app + Cloudflare Worker); deploy steps in `worker/README.md`, wired to the app via `NEXT_PUBLIC_STATS_URL`.
- `POST /events` is Origin-checked (requests without a matching Origin — including Origin-less non-browser requests — are rejected with 403; browsers always attach Origin to beacons, so legitimate reporting is unaffected) and KV-throttled (per IP+slug per minute); the IP only feeds a short-lived KV rate-limit key (60-second TTL) and is never persisted.
- A scheduled job prunes events older than 90 days.
- When the worker is absent, unreachable, or empty, the home page falls back to the existing catalog order.
