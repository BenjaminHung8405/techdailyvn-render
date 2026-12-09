// scripts/check-boundaries.mjs — dependency-graph checker for techdailyvn-render.
//
// Enforces the four boundaries R1–R4 defined in scripts/check-boundaries.config.json
// and documented in docs/boundaries.md. Node only, builtins only (node:fs,
// node:path, node:url). No auto-fix, no file modification.
//
// How it works:
//   1. Load the config (missing config = exit 1, message `config missing`).
//   2. Expand the fixed scope: render.mjs, upload.mjs, lib/*.mjs, test/*.test.mjs.
//   3. For each file, strip // and /* */ comments (line numbers preserved),
//      then match static imports, dynamic import() and require() with regexes.
//   4. Normalize specifiers by stripping the `node:` prefix (node:fs === fs),
//      resolve relative specifiers to repo-relative paths, and check each
//      against the allowlist of the file's class.
//   5. Assert the relative-import graph has no cycles.
//
// Output is only PASS/FAIL: one `BOUNDARY VIOLATION [...] file:line: ...` line
// per violation plus a summary line. Deterministic: files sorted, violations
// sorted by file:line, no timestamps.
//
// Deliberate tradeoff: the regex approach can false-positive on a string
// literal containing import-like text. No such literal exists in scope today;
// see docs/boundaries.md ("Known limitations").
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG_PATH = path.join(REPO_ROOT, 'scripts', 'check-boundaries.config.json');

// Static import, over the whole file (multi-line imports included: [^'"]
// matches newlines). Matches `import ... from 'x'`, `import 'x'`, and
// `import x from 'x'`; the specifier is capture group 1.
const STATIC_IMPORT_RE = /import\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g;
const DYNAMIC_IMPORT_RE = /\bimport\s*\(/g;
const REQUIRE_RE = /\brequire\s*\(/g;

function fail(message) {
  process.stdout.write(`check-boundaries: FAIL — ${message}\n`);
  process.exit(1);
}

function loadConfig() {
  let raw;
  try {
    raw = fs.readFileSync(CONFIG_PATH, 'utf8');
  } catch {
    fail('config missing');
  }
  return JSON.parse(raw);
}

// Strip // and /* */ comments, replacing comment characters with spaces so
// line numbers (counted by \n) stay exact. String literals (' " `, with
// backslash escapes) are respected, so a // inside a string is not treated
// as a comment start.
function stripComments(source) {
  const out = source.split('');
  let i = 0;
  const n = source.length;
  while (i < n) {
    const c = source[i];
    if (c === "'" || c === '"' || c === '`') {
      const quote = c;
      i += 1;
      while (i < n) {
        if (source[i] === '\\') {
          i += 2;
          continue;
        }
        if (source[i] === quote) {
          i += 1;
          break;
        }
        // Template literals may span lines; any other string ends at \n
        // (an unterminated string is a syntax error, not our problem).
        if (source[i] === '\n' && quote !== '`') break;
        i += 1;
      }
      continue;
    }
    if (c === '/' && source[i + 1] === '/') {
      while (i < n && source[i] !== '\n') {
        out[i] = ' ';
        i += 1;
      }
      continue;
    }
    if (c === '/' && source[i + 1] === '*') {
      out[i] = ' ';
      out[i + 1] = ' ';
      i += 2;
      while (i < n && !(source[i] === '*' && source[i + 1] === '/')) {
        if (source[i] !== '\n') out[i] = ' ';
        i += 1;
      }
      if (i < n) {
        out[i] = ' ';
        out[i + 1] = ' ';
        i += 2;
      }
      continue;
    }
    i += 1;
  }
  return out.join('');
}

function lineOf(source, index) {
  let line = 1;
  for (let i = 0; i < index; i += 1) {
    if (source[i] === '\n') line += 1;
  }
  return line;
}

function expandScope(scopePatterns) {
  const files = [];
  for (const pattern of scopePatterns) {
    if (!pattern.includes('*')) {
      const abs = path.join(REPO_ROOT, pattern);
      if (!fs.existsSync(abs)) fail(`missing scope file: ${pattern}`);
      files.push(pattern);
      continue;
    }
    const dir = path.dirname(pattern);
    const base = path.basename(pattern);
    // Only the two glob shapes in the config are supported: dir/*.mjs and
    // dir/*.test.mjs (prefix + suffix around a single *).
    const star = base.indexOf('*');
    const prefix = base.slice(0, star);
    const suffix = base.slice(star + 1);
    const absDir = path.join(REPO_ROOT, dir);
    if (!fs.existsSync(absDir)) fail(`missing scope file: ${pattern}`);
    for (const entry of fs.readdirSync(absDir).sort()) {
      if (entry.startsWith(prefix) && entry.endsWith(suffix)) {
        files.push(path.posix.join(dir, entry));
      }
    }
  }
  return [...new Set(files)].sort();
}

// Which class a scope file belongs to, for allowlist + rule selection.
function fileClass(relPath) {
  if (relPath === 'render.mjs') return 'render.mjs';
  if (relPath === 'upload.mjs') return 'upload.mjs';
  if (relPath.startsWith('lib/')) return 'lib/*.mjs';
  if (relPath.startsWith('test/')) return 'test/*.test.mjs';
  return null;
}

function ruleForClass(cls) {
  if (cls === 'lib/*.mjs') return 'R1';
  if (cls === 'render.mjs' || cls === 'upload.mjs') return 'R2';
  if (cls === 'test/*.test.mjs') return 'R3';
  return 'R4';
}

function normalizeSpecifier(spec) {
  return spec.startsWith('node:') ? spec.slice('node:'.length) : spec;
}

function isRelative(spec) {
  return spec.startsWith('./') || spec.startsWith('../');
}

// Resolve a relative specifier to a repo-relative posix path.
function resolveRelative(fromRel, spec) {
  const fromDir = path.posix.dirname(fromRel);
  const joined = path.posix.normalize(path.posix.join(fromDir, spec));
  return joined;
}

function main() {
  const config = loadConfig();
  const rules = new Map((config.rules ?? []).map((r) => [r.id, r]));
  const allowlist = config.allowlist ?? {};
  const bannedEverywhere = config.bannedEverywhere ?? [];
  const scopeFiles = expandScope(config.scope ?? []);

  const violations = []; // { file, line, text }
  let importCount = 0;
  // Relative-import edges between scope files, for cycle detection:
  // Map<fromRel, Array<{ to, file, line }>>.
  const edges = new Map();

  const addViolation = (ruleId, file, line, message) => {
    const rule = rules.get(ruleId);
    const desc = rule ? rule.description : '';
    // Pinned format (docs/boundaries.md, Output format): a single
    // parenthetical. If the description already ends with one, the
    // reference goes inside it ("... (pure functions only; see ...)"),
    // otherwise it is appended ("... (see ...)").
    const suffix = desc
      ? desc.endsWith(')')
        ? ` — ${desc.slice(0, -1)}; see docs/boundaries.md ${ruleId})`
        : ` — ${desc} (see docs/boundaries.md ${ruleId})`
      : '';
    violations.push({
      file,
      line,
      text: `BOUNDARY VIOLATION [${ruleId}] ${file}:${line}: ${message}${suffix}`,
    });
  };

  const isBanned = (spec) => {
    const normalized = normalizeSpecifier(spec);
    for (const banned of bannedEverywhere) {
      if (banned === 'import()' || banned === 'require()') continue;
      if (banned === '*.json') {
        if (normalized.endsWith('.json')) return banned;
        continue;
      }
      // Prefix bans such as "reference/": match the specifier itself or any
      // path segment of a relative specifier (./reference/x, ../reference/x).
      if (
        normalized.includes(banned) ||
        normalized.startsWith(`./${banned}`) ||
        normalized.startsWith(`../${banned}`)
      ) {
        return banned;
      }
    }
    return null;
  };

  const allowlistAllows = (cls, relPath, spec) => {
    const entries = allowlist[cls] ?? [];
    const normalized = normalizeSpecifier(spec);
    for (const entry of entries) {
      const entrySpec = typeof entry === 'string' ? entry : entry.specifier;
      // Pattern "../lib/*.mjs": prefix ../lib/ + suffix .mjs.
      let matches = false;
      if (entrySpec.includes('*')) {
        const star = entrySpec.indexOf('*');
        const prefix = normalizeSpecifier(entrySpec.slice(0, star));
        const suffix = entrySpec.slice(star + 1);
        matches = normalized.startsWith(prefix) && normalized.endsWith(suffix);
      } else {
        matches = normalizeSpecifier(entrySpec) === normalized;
      }
      if (!matches) continue;
      // Optional per-file restriction (e.g. fast-check only in property
      // tests, sharp only in render.smoke.test.mjs).
      if (entry.files && !entry.files.includes(relPath)) continue;
      return true;
    }
    return false;
  };

  for (const relPath of scopeFiles) {
    const absPath = path.join(REPO_ROOT, relPath);
    const source = fs.readFileSync(absPath, 'utf8');
    const clean = stripComments(source);
    const cls = fileClass(relPath);
    const ruleId = ruleForClass(cls);

    for (const match of clean.matchAll(DYNAMIC_IMPORT_RE)) {
      addViolation('R4', relPath, lineOf(clean, match.index), '"import()" is not allowed here');
    }
    for (const match of clean.matchAll(REQUIRE_RE)) {
      addViolation('R4', relPath, lineOf(clean, match.index), '"require()" is not allowed here');
    }
    for (const match of clean.matchAll(STATIC_IMPORT_RE)) {
      const spec = match[1];
      const line = lineOf(clean, match.index);
      importCount += 1;

      const banned = isBanned(spec);
      if (banned) {
        addViolation('R4', relPath, line, `"${spec}" is not allowed here`);
        continue;
      }

      if (isRelative(spec)) {
        const resolved = resolveRelative(relPath, spec);
        const targetAbs = path.join(REPO_ROOT, resolved);
        if (!fs.existsSync(targetAbs)) {
          violations.push({
            file: relPath,
            line,
            text: `BOUNDARY VIOLATION [${ruleId}] ${relPath}:${line}: "${spec}" is an unresolved relative import (see docs/boundaries.md ${ruleId})`,
          });
          continue;
        }
        if (!edges.has(relPath)) edges.set(relPath, []);
        edges.get(relPath).push({ to: resolved, file: relPath, line });
      }

      if (!allowlistAllows(cls, relPath, spec)) {
        addViolation(ruleId, relPath, line, `"${spec}" is not allowed here`);
      }
    }
  }

  // Assert no cycles on relative-import edges (invariant, not a named
  // boundary). Report each distinct cycle once, at its first edge.
  const visited = new Set();
  const onStack = new Set();
  const stack = [];
  const seenCycles = new Set();
  const dfs = (node) => {
    visited.add(node);
    onStack.add(node);
    stack.push(node);
    for (const edge of edges.get(node) ?? []) {
      if (!scopeFiles.includes(edge.to)) continue; // edge leaves the scope
      if (!visited.has(edge.to)) {
        dfs(edge.to);
      } else if (onStack.has(edge.to)) {
        const start = stack.indexOf(edge.to);
        const cycle = [...stack.slice(start), edge.to];
        const key = [...cycle].sort().join('|');
        if (!seenCycles.has(key)) {
          seenCycles.add(key);
          violations.push({
            file: edge.file,
            line: edge.line,
            text: `BOUNDARY VIOLATION [CYCLE] ${edge.file}:${edge.line}: import cycle detected: ${cycle.join(' -> ')} (see docs/boundaries.md)`,
          });
        }
      }
    }
    stack.pop();
    onStack.delete(node);
  };
  for (const file of scopeFiles) {
    if (!visited.has(file)) dfs(file);
  }

  violations.sort((a, b) => {
    if (a.file !== b.file) return a.file < b.file ? -1 : 1;
    return a.line - b.line;
  });

  if (violations.length > 0) {
    for (const v of violations) process.stdout.write(`${v.text}\n`);
    process.stdout.write(
      `check-boundaries: FAIL — ${violations.length} violation(s) in ${scopeFiles.length} file(s), ${importCount} import(s) checked\n`,
    );
    process.exit(1);
  }
  process.stdout.write(
    `check-boundaries: OK — ${scopeFiles.length} file(s), ${importCount} import(s) checked, 0 violations\n`,
  );
}

main();
