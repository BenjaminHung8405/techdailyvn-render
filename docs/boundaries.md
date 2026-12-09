# Dependency boundaries (PYR-3.1)

Enforced by `scripts/check-boundaries.mjs` (config:
`scripts/check-boundaries.config.json`), run locally by `npm run
check-boundaries`, in CI by the `dependency-graph` job, and on every push
by `scripts/pre-push.sh`. Exit 0 = pass, exit 1 = fail. No auto-fix, no
file modification.

Scope (fixed — do NOT scan recursively): `render.mjs`, `upload.mjs`,
`lib/*.mjs` (6 files), `test/*.test.mjs` (10 files). 18 files, 65 static
imports. The checker script and its config are OUTSIDE the scan scope
(tooling, like `pre-push.sh`). Never scanned: `reference/`, `scripts/`,
`.github/`, `docs/`, `articles*.json`, `output/`.

## Rules

| ID | Name | Applies to | Rule |
| --- | --- | --- | --- |
| R1 | lib-purity | `lib/*.mjs` | lib/ modules must not import anything (pure functions only) |
| R2 | render-upload-separation | `render.mjs`, `upload.mjs` | Entry points may import only lib/ plus their own declared deps; render.mjs never imports child_process, upload.mjs never imports playwright/sharp, neither imports the other |
| R3 | test-isolation | `test/*.test.mjs` | Tests may import lib/ plus Node builtins plus declared devDeps only; never render.mjs, upload.mjs or reference/ |
| R4 | frozen-reference-and-data | scope | Nothing in scope imports reference/, scripts/, output/, assets/ or any .json; no dynamic import() and no require() anywhere in scope |

In addition, the checker asserts the relative-import graph has no cycles
(invariant, not a named boundary).

## Layer diagram

```
pure:    lib/*.mjs            (imports nothing — R1)
            ^   ^
            |   |
entry:   render.mjs   upload.mjs   (import lib/ + own declared deps only — R2)
test:    test/*.test.mjs     (import lib/ + Node builtins + declared devDeps — R3)
frozen:  reference/          (imported by nothing — R4)
ops (out of scope): scripts/pre-push.sh, scripts/check-boundaries.mjs
```

Arrows point from importer to imported. Nothing points at `reference/`,
`scripts/`, `output/`, `assets/`, or any `.json`.

## Allowlist

Every entry lives in `scripts/check-boundaries.config.json` with its
reason. The allowlist is permission, not requirement: an unused entry
does NOT fail the check.

### render.mjs

| Specifier | Reason |
| --- | --- |
| playwright | launches browser, chromium.launch |
| sharp | downscales thumbnails, reads output image metadata |
| fs | reads article JSON and assets, writes output JPGs and caption.txt |
| path | joins input/output/asset paths |
| ./lib/sanitize-tiktok.mjs | pure sanitizeForTikTok |
| ./lib/validate-input.mjs | pure validateInput |
| ./lib/slide-html.mjs | pure cardHtml/coverHtml |
| ./lib/parse-render-args.mjs | pure parseRenderArgs |
| ./lib/cover-date.mjs | pure coverDateStr |

### upload.mjs

| Specifier | Reason |
| --- | --- |
| child_process | only file allowed to shell out — runs rclone via execSync |
| fs | checks dated source dir, lists .jpg files, checks caption.txt |
| path | joins output/<date> paths |
| ./lib/parse-upload-args.mjs | pure parseUploadArgs |

### lib/*.mjs

Empty allowlist — any import is an R1 violation.

### test/*.test.mjs (class allowlist, with per-file restrictions for fast-check and sharp)

| Specifier | Reason | Restricted to |
| --- | --- | --- |
| node:test | test runner | all test files |
| node:assert/strict | assertions | all test files |
| node:fs | reads fixtures and output files | all test files |
| node:path | joins fixture/output paths | all test files |
| node:os | temp dirs | all test files |
| node:url | resolves test file paths (fileURLToPath) | all test files |
| node:child_process | spawn only — exercises entry points as subprocesses | all test files |
| fast-check | property tests only | the two .property.test.mjs files |
| sharp | asserts output image dimensions | render.smoke.test.mjs only |
| ../lib/*.mjs | the module under test, one lib per test file | all test files |

### Banned everywhere (no allowlist opens these)

`./reference/*` and `../reference/*`, `./scripts/*`, `./output/*`,
`./assets/*`, any `.json` import, dynamic `import()`, `require()`.

## How the checker works

1. Strips `//` and `/* */` comments before matching (lib files contain
   the word `from` in comments — without stripping, false positives).
2. Static import regex over the whole file:
   `/import\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g` (matches
   multi-line imports). Separate regexes for dynamic `import(` and
   `require(` — any occurrence is a violation.
3. Every import is recorded with file + line number (count `\n` to the
   match position); output includes `file:line`.
4. Relative specifiers resolve to repo-relative paths; a relative import
   to a non-existent file is a violation ("unresolved relative import").
5. Specifiers are normalized by stripping the `node:` prefix (`node:fs`
   ≡ `fs` — source mixes both spellings), then checked against the
   allowlist of the file's class; a specifier not in the allowlist is a
   violation with the matching rule ID.
6. No cycles on relative-import edges.
7. Missing config = exit 1 with message `config missing`. No warnings —
   output only PASS/FAIL. Deterministic: files sorted, violations sorted
   by `file:line`, no timestamps.

Output format:

- Fail, one line per violation:
  `BOUNDARY VIOLATION [R1] lib/validate-input.mjs:1: "node:fs" is not allowed here — lib/ modules must not import anything (pure functions only; see docs/boundaries.md R1)`
  then a summary line:
  `check-boundaries: FAIL — 1 violation(s) in 18 file(s), 65 import(s) checked`
  Exit 1 on any violation (including missing config, missing scope file,
  unresolved relative import, cycle detected).
- Pass: `check-boundaries: OK — 18 file(s), 65 import(s) checked, 0 violations`
  Exit 0. Nothing else on stdout/stderr.

## Known limitations

- A string literal containing import-like text could false-positive.
  None exists in scope today. The regex approach is a deliberate
  tradeoff — do NOT build a full parser to fix this; if a false positive
  appears, adjust the literal or record the exception here and in the
  config.
- The checker sees only import edges, not string literals, data flow, or
  runtime behaviour. Rules that are not import edges are recorded as
  prose-only in the audit table below, with the mechanism that does
  cover them.

## Criterion 1.3 audit — every rule in the brief, enforced or prose-only

| # | Rule (source) | Status | Covered by |
| --- | --- | --- | --- |
| 1 | lib is pure: no fs, no process, no console (header validate-input.mjs, parse-*.mjs) | Enforced | R1 |
| 2 | Do NOT switch back to file:// URLs — all images/fonts inline base64 data URI (README.md:161, render.mjs:11–13) | Prose-only | Import checker sees only import edges, not string literals; covered by smoke test |
| 3 | Thumbnails ALWAYS use the article's own image (README.md:183) | Prose-only | Data-flow/behaviour rule; covered by test + Sheet data review |
| 4 | reference/ is reference ONLY, do NOT copy (brief.md:22–23) | Half enforced | R4 bans import; copy-paste detection out of scope; Reviewer gate |
| 5 | Do not store secrets/tokens in project files (brief.md:16) | Enforced by another job | secret-scan (gitleaks) |
| 6 | Do NOT download Chromium / use system Chrome on Mac (brief.md:41, docs/ci.md Browser section) | Prose-only | Environment rule enforced by CI steps + in-code fallback |
| 7 | rclone config belongs outside the repo; never put credentials in the project (brief.md:94, upload.mjs header) | Enforced | secret-scan + .gitignore |
| 8 | Layout: do not redesign (brief.md:28) | Prose-only | Covered by golden-master smoke test |
| 9 | Do not fake or bypass upload guards (brief.md:90–92) | Prose-only in intent | Behaviour covered by upload-guards.test.mjs |
| 10 | Work ONLY inside techdailyvn-render dir (brief.md:15) | Prose-only | Out of scope, process rule for agents |

Conclusion: zero prose-only rules without a recorded reason.

## How to add/change a boundary

1. Edit `scripts/check-boundaries.config.json` (rules, allowlist, or
   `bannedEverywhere`) — the config is the enforcement; the checker
   reads it on every run.
2. Update this file (`docs/boundaries.md`) to mirror the change: the
   Rules table, the Allowlist tables, and the audit table if a brief rule
   is affected.
3. Run `npm run check-boundaries` and `npm run verify` locally; both
   must pass. Push the branch and wait for the `dependency-graph` CI job
   to go green.

The checker does NOT parse this doc. Config↔docs correspondence is
checked by the Reviewer by eye — a deliberate choice to keep the checker
simple (Node builtins only, no markdown parser). If this doc and the
config disagree, the config wins at runtime and the doc is wrong: fix
the doc.
