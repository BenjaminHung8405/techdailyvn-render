import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validateInput } from '../lib/validate-input.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURE = path.join(ROOT, 'test', 'fixtures', 'smoke-articles.json');

// Fresh deep copy per case, so a mutation in one test cannot leak into another.
const validInput = () => JSON.parse(fs.readFileSync(FIXTURE, 'utf-8'));

function expectInvalid(mutate, field) {
  const errors = validateInput(mutate(validInput()));
  assert.ok(errors.length > 0, `expected errors for ${field}, got none`);
  assert.ok(
    errors.some((e) => e.includes(field)),
    `no error names ${field}: ${errors.join(' | ')}`,
  );
  return errors;
}

test('validateInput: the smoke fixture is valid', () => {
  assert.deepEqual(validateInput(validInput()), []);
});

test('validateInput: data not an object', () => {
  expectInvalid(() => null, 'input');
  expectInvalid(() => 'not an object', 'input');
  expectInvalid(() => [], 'input');
});

test('validateInput: missing date', () => {
  expectInvalid((d) => {
    delete d.date;
    return d;
  }, 'date');
});

test('validateInput: bad date format', () => {
  expectInvalid((d) => {
    d.date = '01/01/2030';
    return d;
  }, 'date');
});

test('validateInput: missing caption', () => {
  expectInvalid((d) => {
    delete d.caption;
    return d;
  }, 'caption');
});

test('validateInput: caption wrong type', () => {
  expectInvalid((d) => {
    d.caption = 42;
    return d;
  }, 'caption');
});

test('validateInput: articles missing', () => {
  expectInvalid((d) => {
    delete d.articles;
    return d;
  }, 'articles');
});

test('validateInput: articles empty', () => {
  expectInvalid((d) => {
    d.articles = [];
    return d;
  }, 'articles');
});

test('validateInput: article missing title', () => {
  expectInvalid((d) => {
    delete d.articles[0].title;
    return d;
  }, 'articles[0].title');
});

test('validateInput: article empty title', () => {
  expectInvalid((d) => {
    d.articles[0].title = '';
    return d;
  }, 'articles[0].title');
});

test('validateInput: article missing image', () => {
  expectInvalid((d) => {
    delete d.articles[1].image;
    return d;
  }, 'articles[1].image');
});

test('validateInput: article image wrong type', () => {
  expectInvalid((d) => {
    d.articles[0].image = 42;
    return d;
  }, 'articles[0].image');
});

test('validateInput: article missing link', () => {
  expectInvalid((d) => {
    delete d.articles[0].link;
    return d;
  }, 'articles[0].link');
});

test('validateInput: article missing time', () => {
  expectInvalid((d) => {
    delete d.articles[0].time;
    return d;
  }, 'articles[0].time');
});

test('validateInput: article missing stt', () => {
  expectInvalid((d) => {
    delete d.articles[0].stt;
    return d;
  }, 'articles[0].stt');
});

test('validateInput: collects every error, not just the first', () => {
  const errors = validateInput({
    caption: 7,
    articles: [{ stt: {}, image: '' }],
  });
  // date missing + caption type + stt type + title/description/link/time
  // missing + image empty = 8
  assert.equal(errors.length, 8, errors.join(' | '));
  assert.ok(errors.some((e) => e.startsWith('date:')));
  assert.ok(errors.some((e) => e.startsWith('caption:')));
  assert.ok(errors.some((e) => e.startsWith('articles[0].stt:')));
  assert.ok(errors.some((e) => e.startsWith('articles[0].image:')));
});

test('render.mjs fails loudly on malformed JSON', async () => {
  // render.mjs runs main() on import, so it must be spawned, never imported.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'techdailyvn-bad-json-'));
  const badFile = path.join(dir, 'bad.json');
  fs.writeFileSync(badFile, '{ "date": "2030-01-01", "articles": [', 'utf-8');
  try {
    const { code, stderr } = await runRender(badFile);
    assert.equal(code, 1, `expected exit 1, stderr: ${stderr}`);
    assert.match(stderr, /Invalid JSON/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('validateInput: whitespace-only title/image/link/time/stt are invalid', () => {
  expectInvalid((d) => {
    d.articles[0].title = '   ';
    return d;
  }, 'articles[0].title');
  expectInvalid((d) => {
    d.articles[0].image = '  ';
    return d;
  }, 'articles[0].image');
  expectInvalid((d) => {
    d.articles[0].link = '\t';
    return d;
  }, 'articles[0].link');
  expectInvalid((d) => {
    d.articles[0].time = ' ';
    return d;
  }, 'articles[0].time');
  expectInvalid((d) => {
    d.articles[0].stt = '   ';
    return d;
  }, 'articles[0].stt');
});

test('validateInput: title with surrounding spaces but real content is valid', () => {
  const d = validInput();
  d.articles[0].title = '  Apple  ';
  assert.deepEqual(validateInput(d), []);
});

test('validateInput: impossible calendar dates are invalid', () => {
  for (const bad of ['2031-13-45', '2031-02-30', '2031-02-29', '2031-04-31']) {
    expectInvalid((d) => {
      d.date = bad;
      return d;
    }, 'date');
  }
});

test('validateInput: leap day 2032-02-29 is valid', () => {
  const d = validInput();
  d.date = '2032-02-29';
  assert.deepEqual(validateInput(d), []);
});
function runRender(inputPath) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['render.mjs', '--input', inputPath], {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}
