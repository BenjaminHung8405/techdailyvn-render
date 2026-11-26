import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeEntities, escHtml, cardHtml, coverHtml } from '../lib/slide-html.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXPECTED = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'test/fixtures/slide-html-expected.json'), 'utf-8'),
);

// Fixed fixture — identical to the one the golden outputs were recorded with
// (Step 1 harness, evaluated from the pre-move render.mjs in a vm context).
const ARTICLE = {
  title: 'Nvidia <vượt> qua & "mọi" nghi ngờ',
  description: 'CEO trở lại &#038; dẫn dắt — 100% chắc chắn',
  stt: 1,
  time: '08:00',
};
const THUMB = 'data:image/jpeg;base64,FAKE';
const FONT_CSS = '/* fonts */';
const LOGO = 'data:image/png;base64,LOGO';
const DATE_STR = '25/11/2026';
const COVER = 'data:image/png;base64,COVER';

test('golden: cardHtml is byte-identical to the pre-move output', () => {
  assert.equal(cardHtml(ARTICLE, THUMB, FONT_CSS, LOGO), EXPECTED.card);
});

test('golden: coverHtml is byte-identical to the pre-move output', () => {
  assert.equal(coverHtml(DATE_STR, FONT_CSS, COVER), EXPECTED.cover);
});

test('escHtml table (current behaviour, recorded — not fixed)', () => {
  const cases = [
    ['<script>', '&lt;script&gt;'],
    ['A & B', 'A &amp; B'],
    ['&#038;', '&amp;'], // decode to &, then re-escape
    ['&lt;', '&lt;'], // decode to <, then escape back
    ['&#65;', 'A'],
    ['&#x41;', 'A'],
    ['"', '"'], // quotes are NOT escaped
    ['&quot;', '"'], // &quot; decodes to " and stays
    [null, ''],
    [undefined, ''],
    ['', ''],
  ];
  for (const [input, expected] of cases) {
    assert.equal(escHtml(input), expected, `escHtml(${JSON.stringify(input)})`);
  }
});

test('decodeEntities table (current behaviour, recorded — not fixed)', () => {
  const cases = [
    ['&#038;', '&'],
    ['&amp;', '&'],
    ['&quot;', '"'],
    ['&#39;', "'"],
    ['&#x27;', "'"],
    ['&lt;', '<'],
    ['&gt;', '>'],
    ['&#65;', 'A'],
    ['&#x41;', 'A'],
    ['&#x4e2d;', '中'],
    [null, ''],
    [undefined, ''],
    ['', ''],
  ];
  for (const [input, expected] of cases) {
    assert.equal(decodeEntities(input), expected, `decodeEntities(${JSON.stringify(input)})`);
  }
});

test('cardHtml structure: header, escaped text, 1080x1350 body, images, fonts', () => {
  const html = cardHtml(ARTICLE, THUMB, FONT_CSS, LOGO);
  assert.ok(html.includes('<!DOCTYPE html>'));
  assert.ok(html.includes('Điểm Tin Công Nghệ'));
  assert.ok(html.includes('Nvidia &lt;vượt&gt; qua &amp; "mọi" nghi ngờ'));
  assert.ok(html.includes('CEO trở lại &amp; dẫn dắt — 100% chắc chắn'));
  assert.ok(html.includes('width: 1080px'));
  assert.ok(html.includes('height: 1350px'));
  assert.ok(html.includes('height: 486px')); // 16:9 photo box
  assert.ok(html.includes(`<img src="${THUMB}" alt="thumbnail" />`));
  assert.ok(html.includes(`<img class="brand-logo" src="${LOGO}" alt="techdailyvn" />`));
  assert.ok(html.includes(FONT_CSS));
});

test('cardHtml with null thumbnail renders the grey box, no thumbnail img', () => {
  const html = cardHtml(ARTICLE, null, FONT_CSS, LOGO);
  assert.ok(html.includes('<div style="width:100%;height:100%;background:#f3f4f6;"></div>'));
  assert.ok(!html.includes('alt="thumbnail"'));
});

test('coverHtml structure: escaped date, cover img, cover-date class, 1080x1350', () => {
  const html = coverHtml(DATE_STR, FONT_CSS, COVER);
  assert.ok(html.includes('<div class="cover-date">25/11/2026</div>'));
  assert.ok(html.includes(`<img class="cover-bg" src="${COVER}" alt="cover" />`));
  assert.ok(html.includes('cover-date'));
  assert.ok(html.includes('1080px'));
  assert.ok(html.includes('1350px'));
  // All cover text is HTML now (the 4:5 background is text-free):
  // title + tagline pill + handle over the bottom shade.
  assert.ok(html.includes('<div class="cover-title">ĐIỂM TIN CÔNG NGHỆ</div>'));
  assert.ok(html.includes('<div class="cover-tagline">Cùng TechDaily khám phá thế giới Tech.</div>'));
  assert.ok(html.includes('<div class="cover-handle">@techdailyvn</div>'));
  assert.ok(html.includes('cover-shade'));
});
