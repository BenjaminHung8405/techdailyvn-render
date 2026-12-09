#!/usr/bin/env bash
# scripts/pre-push.sh — the blocking local gate for techdailyvn-render.
#
# INSTALL (Git hooks live in .git/hooks, which is NOT versioned):
#   cp scripts/pre-push.sh .git/hooks/pre-push
#   chmod +x .git/hooks/pre-push
#
# What it does: runs `npm run verify` (node --check on render.mjs,
# upload.mjs and the 6 lib/*.mjs files, then the node:test suite including
# the golden-master smoke test), then `npm run check-boundaries`
# (dependency-boundary check, R1–R4, see docs/boundaries.md), and exits
# non-zero if anything fails, so the push is rejected.
#
# KNOWN LIMITATION: there is no pre-receive hook on the bare remote
# (~/git-remotes/techdailyvn-render.git). A bare repo has no worktree and no
# checkout, so it cannot run node checks. This pre-push hook is therefore the
# enforced gate, and it only protects pushes made from a clone that has it
# installed (e.g. `git push --no-verify` or a fresh clone bypasses it).
set -euo pipefail

# node/npm live in /opt/homebrew/bin, which is NOT on PATH for
# non-interactive shells — the gate must not depend on the caller.
if ! command -v npm >/dev/null 2>&1; then
  export PATH="/opt/homebrew/bin:$PATH"
fi

cd "$(git rev-parse --show-toplevel)"

echo "pre-push: running npm run verify ..."
if ! npm run verify; then
  echo "pre-push: npm run verify FAILED — push rejected." >&2
  echo "pre-push: fix the failure or push with --no-verify to bypass the gate." >&2
  exit 1
fi
echo "pre-push: npm run verify passed."

echo "pre-push: running npm run check-boundaries ..."
if ! npm run check-boundaries; then
  echo "pre-push: check-boundaries FAILED — push rejected." >&2
  exit 1
fi
echo "pre-push: check-boundaries passed."
