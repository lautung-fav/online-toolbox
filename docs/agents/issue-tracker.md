# GitHub Issue Tracker

This project uses GitHub Issues in `lautung/online-toolbox` for the implementation map and tickets.

## Labels

Use these labels where available:

- `wayfinder:map` — the parent route map/spec issue
- `ready-for-agent` — implementation-ready work
- `in-progress` — claimed work
- `blocked` — work waiting on another issue
- `done` — completed and verified work

## Ticket workflow

1. Read the parent spec and all blocker issues before starting.
2. Claim a ticket with `gh issue edit <number> --add-assignee @me --add-label in-progress`.
3. Implement one vertical slice with tests and browser evidence.
4. Comment the verification commands and result.
5. Close the ticket and add the `done` label.
6. Continue only after its dependents are unblocked.

Native issue dependencies can be set with the GitHub API after issue creation. The issue body must also include a readable `Part of #<map>` and `Blocked by #<issue>` line so the graph remains understandable in plain Markdown.

## Scope

The GitHub issue map mirrors `.scratch/online-toolbox/spec.md` and the nine implementation tickets in the project plan. The repository is private and the main branch is the deployable branch.
