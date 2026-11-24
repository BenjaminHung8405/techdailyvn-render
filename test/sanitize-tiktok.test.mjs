import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { sanitizeForTikTok } from '../lib/sanitize-tiktok.mjs';

// Fixed characterization table. Expected outputs in
// test/fixtures/sanitize-expected.json were recorded from the original
// render.mjs implementation before the extraction.
const nfc = 'Vũ khí hạt nhân và tên lửa';
const CASES = {
  empty: '',
  null: null,
  undefined,
  'emoji-only': '💣🔫⚔️',
  'vietnamese-nfc': nfc,
  'vietnamese-nfd': nfc.normalize('NFD'),
  'word-alone': 'bomb',
  'inside-word': 'bombshell',
  'weapon-emojis': 'Bom 💣 and gun 🔫 and swords ⚔️',
  'known-overfire': 'vùng chết',
  'news-title': 'Apple ra mắt chip M5 mạnh nhất, giá từ 999 USD',
  'double-spaces': 'Tin  công   nghệ',
};

const expected = JSON.parse(
  fs.readFileSync(new URL('./fixtures/sanitize-expected.json', import.meta.url), 'utf-8'),
);

test('fixture covers every case', () => {
  assert.deepEqual(Object.keys(expected), Object.keys(CASES));
});

for (const [name, input] of Object.entries(CASES)) {
  test(`sanitizeForTikTok: ${name}`, () => {
    assert.equal(sanitizeForTikTok(input), expected[name]);
  });
}
