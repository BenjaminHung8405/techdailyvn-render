import test from 'node:test';
import assert from 'node:assert/strict';
import { EDITION_LABELS, coverDateStr } from '../lib/cover-date.mjs';

test('coverDateStr: all three edition labels', () => {
  assert.equal(coverDateStr('2026-11-27', 'sang'), 'TIN SÁNG 27/11/2026');
  assert.equal(coverDateStr('2026-11-27', 'trua'), 'TIN TRƯA 27/11/2026');
  assert.equal(coverDateStr('2026-11-27', 'chieu'), 'TIN CHIỀU 27/11/2026');
});

test('coverDateStr: EDITION_LABELS maps the three editions', () => {
  assert.deepEqual(EDITION_LABELS, {
    sang: 'TIN SÁNG',
    trua: 'TIN TRƯA',
    chieu: 'TIN CHIỀU',
  });
});

test('coverDateStr: date is vi-VN d/m/yyyy (no zero-padding, same as render.mjs)', () => {
  assert.equal(coverDateStr('2030-01-01', 'sang'), 'TIN SÁNG 1/1/2030');
  assert.equal(coverDateStr('2026-12-05', 'trua'), 'TIN TRƯA 5/12/2026');
});

test('coverDateStr: invalid or missing edition falls back to sang', () => {
  assert.equal(coverDateStr('2026-11-27', 'bogus'), 'TIN SÁNG 27/11/2026');
  assert.equal(coverDateStr('2026-11-27', undefined), 'TIN SÁNG 27/11/2026');
  assert.equal(coverDateStr('2026-11-27', null), 'TIN SÁNG 27/11/2026');
  assert.equal(coverDateStr('2026-11-27', ''), 'TIN SÁNG 27/11/2026');
});
