import test from 'node:test';
import assert from 'node:assert/strict';
import { editionFromHour, parseRenderArgs } from '../lib/parse-render-args.mjs';

// Today in Asia/Ho_Chi_Minh, computed the same way the lib does.
const todayHCM = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
// Current hour in Asia/Ho_Chi_Minh, computed the same way the lib does.
const hourHCM = () =>
  Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: 'numeric',
      hourCycle: 'h23',
    }).format(new Date())
  );
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

test('parseRenderArgs: no args falls back to today, input null, edition derived from hour', () => {
  const got = parseRenderArgs([]);
  assert.ok(DATE_RE.test(got.date), `not a date: ${got.date}`);
  assert.equal(got.date, todayHCM());
  assert.equal(got.input, null);
  assert.equal(got.edition, editionFromHour(hourHCM()));
});

test('parseRenderArgs: --date takes the value', () => {
  assert.deepEqual(parseRenderArgs(['--date', '2030-01-01', '--edition', 'sang']), {
    date: '2030-01-01',
    input: null,
    edition: 'sang',
  });
});

test('parseRenderArgs: --input takes the value, date falls back to today', () => {
  const got = parseRenderArgs(['--input', 'x.json']);
  assert.equal(got.input, 'x.json');
  assert.equal(got.date, todayHCM());
  assert.equal(got.edition, editionFromHour(hourHCM()));
});

test('parseRenderArgs: bare date is a date', () => {
  assert.deepEqual(parseRenderArgs(['2030-01-01', '--edition', 'trua']), {
    date: '2030-01-01',
    input: null,
    edition: 'trua',
  });
});

test('parseRenderArgs: --date and --input together', () => {
  assert.deepEqual(parseRenderArgs(['--date', '2030-01-01', '--input', 'x.json', '--edition', 'chieu']), {
    date: '2030-01-01',
    input: 'x.json',
    edition: 'chieu',
  });
});

test('parseRenderArgs: --date value is NOT validated (passes through)', () => {
  assert.equal(parseRenderArgs(['--date', 'hello']).date, 'hello');
});

test('parseRenderArgs: --date takes the next arg even if it looks like a flag', () => {
  assert.equal(parseRenderArgs(['--date', '--foo']).date, '--foo');
});

test('parseRenderArgs: --date with no following value is ignored', () => {
  const got = parseRenderArgs(['--date']);
  assert.equal(got.date, todayHCM());
  assert.equal(got.input, null);
  assert.equal(got.edition, editionFromHour(hourHCM()));
});

test('parseRenderArgs: bare non-date arg is ignored', () => {
  const got = parseRenderArgs(['hello']);
  assert.equal(got.date, todayHCM());
  assert.equal(got.input, null);
  assert.equal(got.edition, editionFromHour(hourHCM()));
});

test('parseRenderArgs: last date wins', () => {
  assert.equal(parseRenderArgs(['2030-01-01', '--date', '2031-02-02']).date, '2031-02-02');
  assert.equal(parseRenderArgs(['--date', '2030-01-01', '2031-02-02']).date, '2031-02-02');
});

test('parseRenderArgs: --input with no following value is ignored', () => {
  const got = parseRenderArgs(['--input']);
  assert.equal(got.date, todayHCM());
  assert.equal(got.input, null);
  assert.equal(got.edition, editionFromHour(hourHCM()));
});

test('parseRenderArgs: unknown flags are ignored', () => {
  const got = parseRenderArgs(['--foo', 'bar']);
  assert.equal(got.date, todayHCM());
  assert.equal(got.input, null);
  assert.equal(got.edition, editionFromHour(hourHCM()));
});

test('parseRenderArgs: --edition accepts sang/trua/chieu', () => {
  assert.equal(parseRenderArgs(['--edition', 'sang']).edition, 'sang');
  assert.equal(parseRenderArgs(['--edition', 'trua']).edition, 'trua');
  assert.equal(parseRenderArgs(['--edition', 'chieu']).edition, 'chieu');
});

test('parseRenderArgs: --edition with an invalid value is ignored', () => {
  const got = parseRenderArgs(['--edition', 'bogus']);
  assert.equal(got.edition, editionFromHour(hourHCM()));
});

test('parseRenderArgs: --edition with no following value is ignored', () => {
  const got = parseRenderArgs(['--edition']);
  assert.equal(got.edition, editionFromHour(hourHCM()));
});

test('parseRenderArgs: last --edition wins; invalid value does not clear a valid one', () => {
  assert.equal(parseRenderArgs(['--edition', 'sang', '--edition', 'chieu']).edition, 'chieu');
  assert.equal(parseRenderArgs(['--edition', 'trua', '--edition', 'bogus']).edition, 'trua');
  assert.equal(parseRenderArgs(['--edition', 'bogus', '--edition', 'trua']).edition, 'trua');
});

test('parseRenderArgs: no --edition derives from the current hour in Asia/Ho_Chi_Minh', () => {
  assert.equal(parseRenderArgs([]).edition, editionFromHour(hourHCM()));
});

test('editionFromHour: boundaries at 11 and 17', () => {
  assert.equal(editionFromHour(0), 'sang');
  assert.equal(editionFromHour(10), 'sang');
  assert.equal(editionFromHour(11), 'trua');
  assert.equal(editionFromHour(16), 'trua');
  assert.equal(editionFromHour(17), 'chieu');
  assert.equal(editionFromHour(23), 'chieu');
});
