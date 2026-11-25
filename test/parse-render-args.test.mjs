import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRenderArgs } from '../lib/parse-render-args.mjs';

// Today in Asia/Ho_Chi_Minh, computed the same way the lib does.
const todayHCM = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

test('parseRenderArgs: no args falls back to today, input null', () => {
  const got = parseRenderArgs([]);
  assert.ok(DATE_RE.test(got.date), `not a date: ${got.date}`);
  assert.equal(got.date, todayHCM());
  assert.equal(got.input, null);
});

test('parseRenderArgs: --date takes the value', () => {
  assert.deepEqual(parseRenderArgs(['--date', '2030-01-01']), { date: '2030-01-01', input: null });
});

test('parseRenderArgs: --input takes the value, date falls back to today', () => {
  const got = parseRenderArgs(['--input', 'x.json']);
  assert.equal(got.input, 'x.json');
  assert.equal(got.date, todayHCM());
});

test('parseRenderArgs: bare date is a date', () => {
  assert.deepEqual(parseRenderArgs(['2030-01-01']), { date: '2030-01-01', input: null });
});

test('parseRenderArgs: --date and --input together', () => {
  assert.deepEqual(parseRenderArgs(['--date', '2030-01-01', '--input', 'x.json']), {
    date: '2030-01-01',
    input: 'x.json',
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
});

test('parseRenderArgs: bare non-date arg is ignored', () => {
  const got = parseRenderArgs(['hello']);
  assert.equal(got.date, todayHCM());
  assert.equal(got.input, null);
});

test('parseRenderArgs: last date wins', () => {
  assert.equal(parseRenderArgs(['2030-01-01', '--date', '2031-02-02']).date, '2031-02-02');
  assert.equal(parseRenderArgs(['--date', '2030-01-01', '2031-02-02']).date, '2031-02-02');
});

test('parseRenderArgs: --input with no following value is ignored', () => {
  const got = parseRenderArgs(['--input']);
  assert.equal(got.date, todayHCM());
  assert.equal(got.input, null);
});

test('parseRenderArgs: unknown flags are ignored', () => {
  const got = parseRenderArgs(['--foo', 'bar']);
  assert.equal(got.date, todayHCM());
  assert.equal(got.input, null);
});
