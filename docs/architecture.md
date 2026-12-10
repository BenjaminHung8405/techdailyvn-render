# Architecture (PYR-3.2)

Frozen 2026-12-10 (PYR-3.2-render). This doc states the architecture of
techdailyvn-render as enforced rules. It is a companion to
[docs/boundaries.md](boundaries.md) (the detail spec: rules R1–R4, layer
diagram, allowlist tables) and [docs/ci.md](ci.md) (the CI jobs). It does
NOT duplicate the boundary tables — where a boundary is named here, the
tables in `docs/boundaries.md` are authoritative and the checker config
(`scripts/check-boundaries.config.json`) wins at runtime if doc and config
ever disagree.

Origin: PYR-3.2 of the inverted-pyramid plan
(`docs/plans/inverted-pyramid.md` in ai-coworkers) targets fuel
("Freeze fuel architecture as enforced rules"). Fuel is off-limits
(Ben 2026-12-03), so this task applies the same row to techdailyvn-render
(the fuel-free Phase 3 path, Ben 2026-12-09). Acceptance is the plan's
criterion 1.3: zero architecture rules enforced by prose alone without a
recorded reason — see the audit in §4.

## 1. System overview

techdailyvn-render is a local Node.js renderer for the techdailyvn
carousel. It turns one day's news — a JSON file written from the Google
Sheet — into 1080x1350 (4:5) JPEG carousel images in the techdailyvn
style (cover + news cards), ready to upload to Google Drive. It replaces
the Pipedream Satori step (timed out, burned credits) and the HCTI cloud
step (free quota exhausted). Rendering is done by the installed Google
Chrome via Playwright — real CSS, so there is no Satori-style centering
bug and emoji render correctly (README.md:1–10).

It is a LIVE pipeline component: the newsBot n8n workflow writes the
article JSON and the daily 07:15 Asia/Saigon run renders and publishes
it. This doc freezes the architecture; it never changes render behaviour,
the publish path, or the cron.

### Entry points

| File | Role |
| --- | --- |
| `render.mjs` | Renders one day: reads `articles-<date>.json` (or `--input` / `articles.json` fallback), downloads + downscales thumbnails, renders cover + cards in Chrome via Playwright, writes `output/<date>/01.jpg` (cover) + `02..NN.jpg` (cards) + `caption.txt`, then self-verifies dimensions (render.mjs:103–279). |
| `upload.mjs` | Uploads one rendered day to Google Drive via the rclone binary: guards (source dir exists, at least one `.jpg`, `rclone version` + remote reachable), then `rclone sync` to `gdrive:techdailyvn/latest` (upload.mjs:21–63). `sync` makes Drive match the local folder — old `NN.jpg` files are removed. |

Neither entry point imports the other. Both run `main()` on import, so
tests exercise them as subprocesses, never by import (R3).

### Components

| Layer | Files | Role |
| --- | --- | --- |
| Pure functions | `lib/*.mjs` (6 files) | No imports, no I/O: `sanitize-tiktok.mjs` (TikTok word/emoji sanitising), `validate-input.mjs` (article-JSON contract), `slide-html.mjs` (cardHtml/coverHtml, decodeEntities, escHtml), `parse-render-args.mjs`, `parse-upload-args.mjs` (CLI arg parsing), `cover-date.mjs` (cover date string + edition labels). |
| Tooling (out of scope) | `scripts/` | `check-boundaries.mjs` + `check-boundaries.config.json` (the boundary checker, §3), `pre-push.sh` (local gate: `npm run verify` then `npm run check-boundaries`). |
| Tests | `test/*.test.mjs` (10 files) | `node --test`, run by `npm run verify` (95 tests, 2026-12-03 — see docs/ci.md). Includes property tests (fast-check), byte-golden HTML tests (`slide-html.test.mjs`), the golden-master smoke test (`render.smoke.test.mjs`), and upload-guard tests (`upload-guards.test.mjs`). |

### Data inputs and outputs

| Direction | What | Where |
| --- | --- | --- |
| In | Article JSON | `articles-<date>.json` (dated; `articles.json` fallback) — written from the Google Sheet by the newsBot pipeline, not by this repo. Contract enforced by `lib/validate-input.mjs`. |
| In | Fonts + cover + logo | `assets/` (`Montserrat-Bold.ttf`, `NotoSans-Bold.ttf`, `begin_page_45.png`, `logo-362.png`) — read by path and inlined as base64 data URIs (render.mjs:45, 168–169). |
| In (reference only) | HCTI template + Satori reference | `reference/` — read by humans, imported by nothing (R4). See §4 rule 4. |
| Out | Rendered day | `output/<date>/01.jpg` + `02..NN.jpg` + `caption.txt` (git-ignored). |
| Out | Published day | `gdrive:techdailyvn/latest` on Google Drive, via `rclone sync` (upload.mjs:14, 63). |

Runtime dependencies (`package.json`): `playwright` (browser),
`sharp` (thumbnail downscale + output metadata). Dev dependencies:
`fast-check` (property tests), `prettier`. No other dependencies exist;
anything new must land in the R2/R3 allowlists first (docs/boundaries.md,
"How to add/change a boundary").

## 2. Boundaries and import bans

Four boundaries, R1–R4, defined in full in docs/boundaries.md. The
enforcement is `scripts/check-boundaries.mjs`, configured by
`scripts/check-boundaries.config.json` (the config is the enforcement;
the checker reads it on every run). Every boundary below names its
checker — that mapping is the point of this doc.

## 3. Boundary → checker mapping

| ID | Boundary (one line) | Checker | CI job | Local command |
| --- | --- | --- | --- | --- |
| R1 | lib-purity — `lib/*.mjs` imports nothing (pure functions only) | `scripts/check-boundaries.mjs`, rule `R1` (config `allowlist["lib/*.mjs"]` is empty) | `dependency-graph` | `npm run check-boundaries` |
| R2 | render-upload-separation — entry points import only lib/ + their own declared deps; render.mjs never imports `child_process`, upload.mjs never imports playwright/sharp, neither imports the other | `scripts/check-boundaries.mjs`, rule `R2` (config allowlists for `render.mjs` and `upload.mjs`) | `dependency-graph` | `npm run check-boundaries` |
| R3 | test-isolation — tests import lib/ + Node builtins + declared devDeps only; never render.mjs, upload.mjs or reference/ | `scripts/check-boundaries.mjs`, rule `R3` (config class allowlist for `test/*.test.mjs`, with per-file restrictions for fast-check and sharp) | `dependency-graph` | `npm run check-boundaries` |
| R4 | frozen-reference-and-data — nothing in scope imports reference/, scripts/, output/, assets/ or any .json; no dynamic `import()` and no `require()` anywhere in scope | `scripts/check-boundaries.mjs`, rule `R4` (config `bannedEverywhere`) | `dependency-graph` | `npm run check-boundaries` |
| — | Acyclic relative-import graph (invariant, not a named boundary) | `scripts/check-boundaries.mjs` (cycle check over relative-import edges) | `dependency-graph` | `npm run check-boundaries` |

Scope (fixed): `render.mjs`, `upload.mjs`, `lib/*.mjs` (6 files),
`test/*.test.mjs` (10 files) — 18 files, 65 static imports. The checker
itself and its config are OUTSIDE the scope (tooling, like
`scripts/pre-push.sh`). Never scanned: `reference/`, `scripts/`,
`.github/`, `docs/`, `articles*.json`, `output/`.

Enforcement chain for every boundary: `npm run check-boundaries`
(locally) → `scripts/pre-push.sh` (on every push, after
`npm run verify`) → the `dependency-graph` job in `.github/workflows/ci.yml`
(on every push + PR; a required check in the `main-ci-gate` ruleset
alongside `verify` and `secret-scan` (ruleset main-ci-gate, id 28710306, verified live 2026-12-10)). Exit 0 = pass,
exit 1 = fail. No auto-fix, no file modification. Current state
(2026-12-10): `check-boundaries: OK — 18 file(s), 65 import(s) checked,
0 violations`.

Banned everywhere (no allowlist opens these): `./reference/*` and
`../reference/*`, `./scripts/*`, `./output/*`, `./assets/*`, any `.json`
import, dynamic `import()`, `require()`.

## 4. Criterion 1.3 audit — every rule in the brief, enforced or prose-only

This table re-verifies the 10-rule audit from docs/boundaries.md against
the actual code (2026-12-10, branch `pyr-3-2-render`). Each rule was
spot-checked at a real file:line; where the check changed the picture,
the row says so instead of copying the old audit. Conclusion: 10/10
verified; zero prose-only rules without a recorded reason.

| # | Rule (source) | Status | Covered by / evidence |
| --- | --- | --- | --- |
| 1 | lib is pure: no fs, no process, no console (lib/validate-input.mjs:2–3; lib/parse-render-args.mjs:2, lib/parse-upload-args.mjs:2) | Enforced | R1. Strict grep over `lib/*.mjs` finds zero real `import` / `require(` / `process.` / `console.` / `fs.` — the only hits are the word `process.argv` inside two header comments describing the argv parameter. Checker run 2026-12-10: OK, 0 violations. |
| 2 | Do NOT switch back to file:// URLs — all images/fonts inline base64 data URI (README.md:161, render.mjs:11–13) | Prose-only | Import checker sees only import edges, not string literals. Indirect coverage only: the smoke test (`test/render.smoke.test.mjs:90–129`) asserts exit 0, files written, and 1080x1350 + >10 KB per JPEG — it does NOT assert that images/fonts actually loaded, so a file:// regression would likely still pass. The `dataUri` helper is render.mjs:45, used at render.mjs:168–169 (`setContent` at 201, 213). |
| 3 | Thumbnails ALWAYS use the article's own image (README.md, "Thumbnail rule REVERTED 18/11"; render.mjs:176–182) | Prose-only | Data-flow/behaviour rule; no test asserts thumbnail source. See follow-up note F1 below: the code has an Unsplash fallback, so the rule as worded ("ALWAYS") is not what the code does. |
| 4 | reference/ is reference ONLY, do NOT copy (brief.md:22–23) | Half enforced | R4 bans importing reference/ (nothing in scope imports it; checker OK). Copy-paste detection is out of scope for the checker; the Reviewer gate covers it. Note the sanctioned exception: `lib/slide-html.mjs:2` says `decodeEntities` is an "exact copy of the verified version in v2/07-satori-render-github.mjs" — data-cleaning reuse, not rendering, as brief.md:22–23 allows. |
| 5 | Do not store secrets/tokens in project files (brief.md:16) | Enforced by another job | `secret-scan` (gitleaks-action v2 over the full checkout, `.github/workflows/ci.yml`); `.gitignore` has a secrets block (`.env`, `*.pem`, `*.key`, `credentials*.json`, `*service-account*.json`, `auth*.json`, `session*.json`). Local gitleaks pre-check 2026-12-03: 33 commits, no leaks (docs/ci.md). |
| 6 | Do NOT download Chromium / use system Chrome on Mac (brief.md:41, docs/ci.md Browser section) | Prose-only | Environment rule. On the Mac, `render.mjs` uses the hardcoded system Chrome path (`CHROME_PATH`, render.mjs:29) with a fallback to Playwright's bundled Chromium only when the path does not exist (render.mjs:188). The CI `verify` job installing bundled Chromium (`npx playwright install chromium --with-deps`) is the documented exception for the runner, which has no system Chrome — not a violation of the Mac-side rule. |
| 7 | rclone config belongs outside the repo; never put credentials in the project (brief.md:94, upload.mjs:1–5) | Enforced | `secret-scan` + `.gitignore` (rule 5). `upload.mjs:4–5` requires the `gdrive` remote to be configured once via `rclone config` (one-time browser OAuth); the config lives in the user's `~/.config/rclone/`, not the repo. |
| 8 | Layout: do not redesign (brief.md:28) | Prose-only | Covered by golden tests at the HTML level, not by pixels: `test/slide-html.test.mjs:27,31` assert `cardHtml`/`coverHtml` are byte-identical to the recorded outputs (`test/fixtures/slide-html-expected.json`). The smoke test (`test/render.smoke.test.mjs:116–129`) asserts only 1080x1350 dimensions and >10 KB size per JPEG — it does not compare rendered pixels. A layout change to the HTML strings fails the golden tests; a change that only affects rendered pixels would not be caught. |
| 9 | Do not fake or bypass upload guards (brief.md:90–92) | Prose-only in intent | Behaviour covered by `test/upload-guards.test.mjs`: missing source dir exits 1 and never calls rclone (:77), no `.jpg` files refuses to sync (:89), 2 jpgs + caption syncs once to the right destination (:101), jpg without caption warns but still syncs (:120), rclone version failing exits 1 (:134). |
| 10 | Work ONLY inside techdailyvn-render dir (brief.md:15) | Prose-only | Out of scope — process rule for agents, not enforceable by any checker or test in this repo. |

## 5. Follow-up notes (not in scope for this task)

Recorded here rather than fixed: this is a docs task (PYR-3.2), and
checker or code changes belong to a separate task with its own review.

- **F1 — Rule 3 wording vs the Unsplash fallback.** The brief/README say
  thumbnails ALWAYS use the article's own image, but the code tries the
  article image, then the same URL via the weserv proxy, then the
  Unsplash fallback (render.mjs:27–28, 78), and README itself records
  the 18/11 case where two NVIDIA stories used the fallback because the
  Sheet had no real thumbnail. Either the rule wording should be
  softened to "article image first, Unsplash fallback only when
  unreachable", or the fallback should be removed — a decision for Ben,
  not this doc. No test asserts thumbnail source either way.
- **F2 — README canvas size is stale.** README.md:4, 171–172 still say
  1080x1920, while the code renders 1080x1350 (render.mjs:6, 279) and
  the smoke test asserts 1080x1350 (`test/render.smoke.test.mjs:116`).
  The 4:5 change landed in code and tests but README's intro and
  verification notes were never updated. Fix README, not the code.
- **F3 — Rule 2 has only indirect test coverage.** The smoke test would
  likely still pass if images/fonts failed to load (grey boxes / fallback
  fonts still produce 1080x1350 JPEGs over 10 KB). A cheap strengthening
  would be asserting the rendered JPEGs differ from a blank render, or
  asserting `data:` URIs appear in the generated HTML — follow-up task,
  not this doc.

No unenforced boundary was found: R1–R4 and the acyclicity invariant
are all enforced by `scripts/check-boundaries.mjs` (run 2026-12-10: OK,
18 files, 65 imports, 0 violations), and no contradiction was found
between `docs/boundaries.md` and `scripts/check-boundaries.config.json`.

## 6. How to change the architecture

1. To change a boundary or import ban: follow docs/boundaries.md
   ("How to add/change a boundary") — edit
   `scripts/check-boundaries.config.json` first (the config is the
   enforcement), then mirror the change in docs/boundaries.md.
2. Update this file only if the change alters the system overview (§1),
   the boundary→checker mapping (§3), or the audit (§4) — e.g. a new
   boundary, a new entry point, or a rule moving from prose-only to
   enforced.
3. Run `npm run check-boundaries` and `npm run verify` locally; both
   must pass. Push the branch and wait for the `dependency-graph` CI job
   to go green.

The checker does NOT parse this doc. Config↔docs correspondence is
checked by the Reviewer by eye — a deliberate choice to keep the checker
simple (Node builtins only, no markdown parser). If this doc and the
config disagree, the config wins at runtime and the doc is wrong: fix
the doc.
