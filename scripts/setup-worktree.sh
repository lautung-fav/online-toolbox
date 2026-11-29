#!/usr/bin/env sh
set -eu

if [ -e node_modules ]; then
  echo "worktree:setup: node_modules already exists."
  exit 0
fi

main_root="$(git worktree list --porcelain | awk '/^worktree / { sub(/^worktree /, ""); print; exit }')"

if [ -n "$main_root" ] && [ -d "$main_root/node_modules" ] && [ "$(uname -s)" = "Darwin" ]; then
  echo "worktree:setup: cloning node_modules from $main_root via APFS copy-on-write (cp -Rc)..."
  cp -Rc "$main_root/node_modules" node_modules
  exit 0
fi

echo "worktree:setup: installing dependencies with npm ci..."
npm ci
