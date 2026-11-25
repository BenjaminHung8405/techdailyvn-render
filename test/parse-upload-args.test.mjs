import test from 'node:test';
import assert from 'node:assert/strict';
import { parseUploadArgs } from '../lib/parse-upload-args.mjs';

// Today in Asia/Ho_Chi_Minh, computed the same way the lib does.
const todayHCM = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

test('parseUploadArgs: --date takes the value', () => {
  assert.equal(parseUploadArgs(['--date', '2030-01-01']), '2030-01-01');
});

test('parseUploadArgs: bare date is a date', () => {
  assert.equal(parseUploadArgs(['2030-01-01']), '2030-01-01');
});

test('parseUploadArgs: --date value is NOT validated (passes through)', () => {
  assert.equal(parseUploadArgs(['--date', 'hello']), 'hello');
});

test('parseUploadArgs: bare non-date arg is ignored, falls back to today', () => {
  const got = parseUploadArgs(['hello']);
  assert.ok(DATE_RE.test(got), `not a date: ${got}`);
  assert.equal(got, todayHCM());
});

test('parseUploadArgs: later date wins', () => {
  assert.equal(parseUploadArgs(['2030-01-01', '2030-02-02']), '2030-02-02');
  assert.equal(parseUploadArgs(['--date', '2030-01-01', '2030-02-02']), '2030-02-02');
  assert.equal(parseUploadArgs(['2030-01-01', '--date', '2030-02-02']), '2030-02-02');
  assert.equal(parseUploadArgs(['--date', '2030-01-01', '--date', '2030-02-02']), '2030-02-02');
});

test('parseUploadArgs: no args falls back to today in Asia/Ho_Chi_Minh', () => {
  const got = parseUploadArgs([]);
  assert.ok(DATE_RE.test(got), `not a date: ${got}`);
  assert.equal(got, todayHCM());
});

test('parseUploadArgs: --date with no following value is ignored', () => {
  const got = parseUploadArgs(['--date']);
  assert.ok(DATE_RE.test(got), `not a date: ${got}`);
  assert.equal(got, todayHCM());
});

test('parseUploadArgs: --date takes the next arg even if it looks like a flag (recorded quirk)', () => {
  assert.equal(parseUploadArgs(['--date', '--foo']), '--foo');
});

test('parseUploadArgs: non-date args around a date are ignored', () => {
  assert.equal(parseUploadArgs(['foo', '2030-01-01', 'bar']), '2030-01-01');
});
