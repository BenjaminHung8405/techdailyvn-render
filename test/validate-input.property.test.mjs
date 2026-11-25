import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fc from 'fast-check';
import { validateInput } from '../lib/validate-input.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURE = path.join(ROOT, 'test', 'fixtures', 'smoke-articles.json');

// Fresh deep copy per case, so a mutation in one test cannot leak into another.
const validInput = () => JSON.parse(fs.readFileSync(FIXTURE, 'utf-8'));

// --- Generators (same input shape as the smoke fixture) ---

const TITLE_TOKENS = [
  'Tin', 'công', 'nghệ', 'mới', 'Apple', 'ra', 'mắt', 'chip', 'mạnh', 'hơn',
  'Việt', 'Nam', 'thị', 'trường', 'năm', '2030', 'người', 'dùng', 'trong',
  'nước', 'triển', 'khai', 'thông', 'minh', 'kỹ', 'sư', 'học', 'máy', 'tính',
  'đầu', 'tiên', 'thế', 'giới', 'hàng', 'triệu',
];

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const isLeapYear = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const daysInMonth = (y, m) => (m === 2 && isLeapYear(y) ? 29 : DAYS_IN_MONTH[m - 1]);
const pad2 = (n) => String(n).padStart(2, '0');

// A real calendar date (format YYYY-MM-DD, day valid for the month/year).
const validDateArb = fc
  .tuple(fc.integer({ min: 2000, max: 2099 }), fc.integer({ min: 1, max: 12 }))
  .chain(([y, m]) =>
    fc.integer({ min: 1, max: daysInMonth(y, m) }).map((d) => `${y}-${pad2(m)}-${pad2(d)}`),
  );

const articleArb = fc.record({
  stt: fc.oneof(fc.integer({ min: 1, max: 99 }), fc.constantFrom(...TITLE_TOKENS)),
  title: fc
    .array(fc.constantFrom(...TITLE_TOKENS), { minLength: 1, maxLength: 8 })
    .map((ts) => ts.join(' ')),
  description: fc.string({ maxLength: 200 }),
  image: fc.constantFrom('https://example.com/img.jpg', 'data:image/jpeg;base64,/9j/abc'),
  link: fc.constantFrom('https://example.com/a', 'https://example.com/b'),
  time: fc.constantFrom('07:00:00 01/01/2030', '08:30:00 02/02/2031'),
});

const validInputArb = fc.record({
  date: validDateArb,
  caption: fc.string({ maxLength: 200 }),
  articles: fc.array(articleArb, { minLength: 1, maxLength: 3 }),
});

const ARTICLE_FIELDS = ['stt', 'title', 'description', 'image', 'link', 'time'];

// A valid input plus exactly one required field to delete.
const deleteOneArb = validInputArb.chain((input) => {
  const choices = ['date', 'caption', 'articles'];
  input.articles.forEach((_a, i) => {
    for (const f of ARTICLE_FIELDS) choices.push(`articles[${i}].${f}`);
  });
  return fc.constantFrom(...choices).map((path) => ({ input, path }));
});

const WS_STRINGS = [' ', '  ', '   ', '\t', '\n', ' \t ', '\r\n'];

// A valid input plus one field to replace with a whitespace-only string.
const whitespaceArb = validInputArb.chain((input) => {
  const choices = [];
  input.articles.forEach((_a, i) => {
    for (const f of ['stt', 'title', 'image', 'link', 'time']) {
      choices.push(`articles[${i}].${f}`);
    }
  });
  return fc
    .tuple(fc.constantFrom(...choices), fc.constantFrom(...WS_STRINGS))
    .map(([path, ws]) => ({ input, path, ws }));
});

// Any input the lib might see: valid, loosely-shaped, or not an object.
const looseValueArb = fc.oneof(
  fc.string({ maxLength: 30 }),
  fc.integer(),
  fc.boolean(),
  fc.constant(null),
  fc.array(fc.string({ maxLength: 10 }), { maxLength: 2 }),
  fc.dictionary(fc.string({ maxLength: 8 }), fc.string({ maxLength: 8 })),
);
const anyInputArb = fc.oneof(
  validInputArb,
  fc.record({ date: looseValueArb, caption: looseValueArb, articles: looseValueArb }),
  fc.constant(null),
  fc.integer(),
  fc.string({ maxLength: 20 }),
  fc.array(looseValueArb, { maxLength: 2 }),
);

// Every error the lib produces starts with one of these paths, then ': '.
// (Confirmed from lib/validate-input.mjs — `input` is the non-object case.)
const ERROR_PATH_RE = /^((input|date|caption|articles)(\[\d+\](\.\w+)?)?): /;

const clone = (v) => JSON.parse(JSON.stringify(v));

function deletePath(input, path) {
  if (path.startsWith('articles[')) {
    const [, i, field] = path.match(/^articles\[(\d+)\]\.(.+)$/);
    delete input.articles[Number(i)][field];
  } else {
    delete input[path];
  }
}

function setPath(input, path, value) {
  if (path.startsWith('articles[')) {
    const [, i, field] = path.match(/^articles\[(\d+)\]\.(.+)$/);
    input.articles[Number(i)][field] = value;
  } else {
    input[path] = value;
  }
}

// --- Properties ---

test('validateInput property: the smoke fixture itself is valid', () => {
  assert.deepEqual(validateInput(validInput()), []);
});

test('validateInput property: valid inputs pass', () => {
  fc.assert(
    fc.property(validInputArb, (input) => {
      assert.deepEqual(validateInput(input), []);
    }),
  );
});

test('validateInput property: a missing required field is named', () => {
  fc.assert(
    fc.property(deleteOneArb, ({ input, path }) => {
      const mutated = clone(input);
      deletePath(mutated, path);
      const errors = validateInput(mutated);
      assert.ok(errors.length > 0, `expected errors when deleting ${path}`);
      assert.ok(
        errors.some((e) => e.includes(path)),
        `no error names ${path}: ${errors.join(' | ')}`,
      );
    }),
  );
});

test('validateInput property: whitespace-only values are invalid', () => {
  fc.assert(
    fc.property(whitespaceArb, ({ input, path, ws }) => {
      const mutated = clone(input);
      setPath(mutated, path, ws);
      const errors = validateInput(mutated);
      assert.ok(errors.length > 0, `expected errors for whitespace-only ${path}`);
      assert.ok(
        errors.some((e) => e.includes(path)),
        `no error names ${path}: ${errors.join(' | ')}`,
      );
    }),
  );
});

test('validateInput property: impossible dates are invalid, leap day is valid', () => {
  const IMPOSSIBLE_DATES = [
    '2031-02-30',
    '2031-04-31',
    '2031-13-01',
    '2031-02-29',
    '2031-06-31',
    '2031-02-00',
    '2031-00-10',
    '1900-02-29', // 1900 is not a leap year (divisible by 100, not by 400)
  ];
  const LEAP_DAYS = ['2032-02-29', '2000-02-29', '2024-02-29', '2096-02-29'];
  fc.assert(
    fc.property(
      fc.tuple(validInputArb, fc.constantFrom(...IMPOSSIBLE_DATES)),
      ([input, badDate]) => {
        const mutated = clone(input);
        mutated.date = badDate;
        const errors = validateInput(mutated);
        assert.ok(
          errors.some((e) => e === 'date: must be a valid calendar date (YYYY-MM-DD)'),
          `no calendar error for ${badDate}: ${errors.join(' | ')}`,
        );
      },
    ),
  );
  fc.assert(
    fc.property(
      fc.tuple(validInputArb, fc.constantFrom(...LEAP_DAYS)),
      ([input, leapDay]) => {
        const mutated = clone(input);
        mutated.date = leapDay;
        assert.deepEqual(validateInput(mutated), []);
      },
    ),
  );
});

test('validateInput property: no mutation', () => {
  fc.assert(
    fc.property(anyInputArb, (input) => {
      const before = JSON.stringify(input);
      validateInput(input);
      assert.equal(JSON.stringify(input), before);
    }),
  );
});

test('validateInput property: deterministic', () => {
  fc.assert(
    fc.property(anyInputArb, (input) => {
      assert.deepEqual(validateInput(input), validateInput(input));
    }),
  );
});

test('validateInput property: error paths are well-formed', () => {
  fc.assert(
    fc.property(anyInputArb, (input) => {
      for (const e of validateInput(input)) {
        assert.ok(ERROR_PATH_RE.test(e), `malformed error path: ${JSON.stringify(e)}`);
      }
    }),
  );
});
