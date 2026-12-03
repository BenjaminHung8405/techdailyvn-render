# Hosted CI (GitHub Actions)

- **Status:** workflow built 2026-12-03 on branch `ci/pyr-2-4-render` (PYR-2.4 of the inverted-pyramid plan, Phase 2). **BLOCKED — no GitHub repo yet:** the clone's origin is a local bare repo (`/Users/benjaminhung8405/git-remotes/techdailyvn-render.git`) and no `BenjaminHung8405/techdailyvn-render` repo exists on GitHub (verified 2026-12-03 by authenticated search). This workflow cannot run until Ben creates the GitHub repo and adds it as a remote (public or private — Ben's decision). Merge to `main` only after a green run on the branch, once the remote exists.
- **Workflow file:** `.github/workflows/ci.yml`
- **Runners:** GitHub-hosted `ubuntu-latest` (decision D1, 2026-11-26: no Mac-hosted runner, no self-hosted runner).
- **Cost:** runs are short (one `npm ci` + verify). GitHub Free includes 2,000 Actions minutes per month for private repos; a run takes about a minute, so even daily runs use a negligible share.

## Jobs

| Job | What it runs | What fails it |
| --- | --- | --- |
| `verify` | `npm ci` + `npm run verify` (`node --check` on entry points + lib files, then `node --test`) | Any syntax error or failing test |
| `secret-scan` | `gitleaks/gitleaks-action` over the full checkout | Any secret found in any commit |

Both jobs must pass. CI fails means no merge.

The workflow runs with top-level permissions `contents: read` plus `pull-requests: read`. The second is required because gitleaks in ScanPullRequest mode lists the PR commits via the API; without it the secret-scan job fails 403 on `pull_request` events (found on ai-coworkers PR #1, run #3, 2026-12-03).

## Triggers

`push` on any branch plus `pull_request` to `main`. Push is deliberately not restricted to `main`: every branch push runs CI so a branch is proven green before it is merged.

## Pins (never `@latest`)

| Action | Pinned | Why this version |
| --- | --- | --- |
| `actions/checkout` | `v6` | Current major; same pin as ai-coworkers PYR-2.2 |
| `actions/setup-node` | `v6` | Current major; same pin as ai-coworkers PYR-2.2 |
| `gitleaks/gitleaks-action` | `v2` | Current major line; same pin as ai-coworkers PYR-2.2 |

Node in CI is major `26` (the Mac uses Node v26.10.0; the repo has no `engines` field or `.nvmrc`). Bump a pin only with a recorded reason; a bump is itself a CI change and must go green first.

## Why no markdown-lint job

The plan's PYR-2.4 acceptance is `npm run verify` + secret scan only. Markdown lint (used in ai-coworkers PYR-2.2) is not added: this repo's markdown is one README plus notes, and adding a lint job would be scope beyond the plan row. If the repo later wants it, add `DavidAnson/markdownlint-cli2-action@v22` as a third job with its own config file.

## Local verification

- `npm run verify` passes on the Mac (2026-12-03, Node v26.10.0): 95 tests, 0 fail.
- Gitleaks pre-check (2026-12-03, local, 33 commits scanned): no leaks found, exit 0.
- Negative demo: branch `ci-negative-demo-render` seeds a deliberately failing test; it fails locally (see commit message). Its GitHub run cannot be verified until the repo exists on GitHub.

## Branch protection

Not set — there is no GitHub repo to protect yet. When the repo exists on GitHub, set a ruleset like ai-coworkers `main-ci-gate` (target `main`, required checks `verify` + `secret-scan`, no PR requirement, restrict deletions + block force pushes on).
