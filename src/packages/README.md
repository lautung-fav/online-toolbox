# Packages (`src/packages/`)

Each directory under `src/packages/` is a **deep module** enforced by `.dependency-cruiser.cjs`.

```text
src/packages/
  <name>/
    index.ts        # root entry point (public; multiple root entry points allowed)
    client.ts       # optional extra entry point (e.g. client/server split)
    lib/            # private implementation (hidden from outside)
    tests/          # co-located tests & fixtures (private)
```

**Avoid barrel files**: expose several small root entry points (such as `index.ts`, `client.ts`, `server.ts`) rather than re-exporting a whole subfolder tree from one giant index.

Run boundary verification with `npm run lint:boundaries`.

## Rules

- **Entry-point boundary from app**: code outside `src/packages/` may import only a package's root entry points, never files inside its subfolders.
- **Entry-point boundary across packages**: files inside a package may import each other freely, but may import other packages only through their root entry points.
- **Tests through entry points**: files in `<pkg>/tests/` may import any package's root entry points and their own `tests/` fixtures, never any subfolder internals (including their own `lib/`).
- **No circular dependencies**: dependency cycles are forbidden across the checked source tree.
