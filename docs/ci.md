# Hosted CI (GitHub Actions)

- **Status:** workflow built 2026-12-03 on branch `ci/pyr-2-4-render` (PYR-2.4 of the inverted-pyramid plan, Phase 2). The GitHub repo `BenjaminHung8405/techdailyvn-render` (public) was created 2026-12-03 and the workflow runs there. Run #1 (47102199661) failed on the 3 smoke subtests because the runner has no system Chrome (see Browser below); run #2 (47102202337, negative demo) is red as designed but also shows the same smoke failures. Fix (this branch, 2026-12-03): `render.mjs` falls back to Playwright's bundled Chromium + CI installs it before Verify. Merge to `main` only after a green run on the branch.
- **Workflow file:** `.github/workflows/ci.yml`
- **Runners:** GitHub-hosted `ubuntu-latest` (decision D1, 2026-11-26: no Mac-hosted runner, no self-hosted runner).
- **Cost:** runs are short (one `npm ci` + verify). GitHub Free includes 2,000 Actions minutes per month for private repos; a run takes about a minute, so even daily runs use a negligible share.

## Jobs

| Job | What it runs | What fails it |
| --- | --- | --- |
| `verify` | `npm ci` + `npm run verify` (`node --check` on entry points + lib files, then `node --test`) | Any syntax error or failing test |
| `dependency-graph` | `npm run check-boundaries` (no `npm ci` — the checker uses Node builtins only) | Any boundary violation (R1–R4, unresolved relative import, import cycle, missing config) — see docs/boundaries.md |
| `secret-scan` | `gitleaks/gitleaks-action` over the full checkout | Any secret found in any commit |

All three jobs must pass. CI fails means no merge.

The workflow runs with top-level permissions `contents: read` plus `pull-requests: read`. The second is required because gitleaks in ScanPullRequest mode lists the PR commits via the API; without it the secret-scan job fails 403 on `pull_request` events (found on ai-coworkers PR #1, run #3, 2026-12-03).

## Browser (system Chrome vs Playwright Chromium)

- **Locally on the Mac**, `render.mjs` launches the system Google Chrome via the hardcoded path `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome` (`CHROME_PATH`, line 29).
- **In CI** (`ubuntu-latest`) that path does not exist, so `render.mjs` now falls back to Playwright's bundled Chromium: it passes `executablePath` only when `fs.existsSync(CHROME_PATH)` is true, otherwise it launches without it (fix 2026-12-03, after run #1 failed its 3 smoke subtests on the missing path). The CI `verify` job installs the bundled browser first (`npx playwright install chromium --with-deps`, after `npm ci`).
- The Mac behavior is unchanged: the path exists there, so the system Chrome is still used.

## Triggers

`push` on any branch plus `pull_request` to `main`. Push is deliberately not restricted to `main`: every branch push runs CI so a branch is proven green before it is merged.

## Pins (never `@latest`)

| Action | Pinned | Why this version |
| --- | --- | --- |
| `actions/checkout` | `v6` | Current major; same pin as ai-coworkers PYR-2.2 |
| `actions/setup-node` | `v6` | Current major; same pin as ai-coworkers PYR-2.2 |
| `gitleaks/gitleaks-action` | `v2` | Current major line; same pin as ai-coworkers PYR-2.2 |

Node in CI is major `26` (the Mac uses Node v26.10.0; the repo has no `engines` field or `.nvmrc`). Bump a pin only with a recorded reason; a bump is itself a CI change and must go green first.

The `dependency-graph` job (PYR-3.1) adds no new pins: it reuses
`actions/checkout@v6` and `actions/setup-node@v6`, and runs no `npm ci`
(the checker uses Node builtins only, so the job should run in ~15–20s).

## Why no markdown-lint job

The plan's PYR-2.4 acceptance is `npm run verify` + secret scan only. Markdown lint (used in ai-coworkers PYR-2.2) is not added: this repo's markdown is one README plus notes, and adding a lint job would be scope beyond the plan row. If the repo later wants it, add `DavidAnson/markdownlint-cli2-action@v22` as a third job with its own config file.

## Local verification

- `npm run verify` passes on the Mac (2026-12-03, Node v26.10.0): 95 tests, 0 fail.
- Post-fix (2026-12-03): `npm run verify` still passes on the Mac after the Chromium fallback (95 tests, 0 fail); the system Chrome path exists on the Mac, so the fallback is not triggered locally.
- Gitleaks pre-check (2026-12-03, local, 33 commits scanned): no leaks found, exit 0.
- Negative demo: branch `ci-negative-demo-render` seeds a deliberately failing test; it fails locally (see commit message). Its GitHub run cannot be verified until the repo exists on GitHub.
- `npm run check-boundaries` (PYR-3.1, 2026-12-09, Node v26.10.0): expected output `check-boundaries: OK — 18 file(s), 65 import(s) checked, 0 violations`, exit 0. Run it locally before pushing; the pre-push hook runs it after `npm run verify`, and the `dependency-graph` CI job runs it without `npm ci`.

## Branch protection

Set: ruleset `main-ci-gate` (settings/rules/28710306, target `main`,
required checks `verify` + `secret-scan`, no PR requirement, restrict
deletions + block force pushes on) — per the ai-coworkers status record
(PYR-2.4, verified 2026-12-04). This was NOT re-verified live on GitHub
for this change; re-verify before relying on it.

`dependency-graph` will be added to the required checks only after its
first green run on `main`.
