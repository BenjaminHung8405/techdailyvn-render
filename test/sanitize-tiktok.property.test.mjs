import test from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { sanitizeForTikTok } from '../lib/sanitize-tiktok.mjs';

// --- Fixed probe lists (literals in this file, not imported from the lib) ---
// Every word here is a phrase the lib actually obfuscates. 'kill' is NOT
// in the lib (only Vietnamese 'giết'), so it is deliberately absent.
const PROBE_WORDS = ['bomb', 'gun', 'chết', 'vũ khí', 'súng', 'tên lửa', 'death', 'weapon'];
// Base code points of the weapon emojis the lib strips (⚔ is listed
// without its optional FE0F presentation selector).
const WEAPON_EMOJI_BASES = ['💣', '🔫', '🗡', '💥', '🩸', '🔪', '🧨', '⚔'];
const WEAPON_EMOJIS = [...WEAPON_EMOJI_BASES.slice(0, 7), '⚔️'];

// Safe tokens: ordinary tech-news words. None of them is a banned word,
// and no two of them in a row form a banned phrase (checked against the
// lib's word list — no 'vũ'/'khí', 'quân', 'bom', 'chết', 'thuốc', 'tử',
// 'đánh', 'tự', 'bạo', 'nổ', 'súng', 'giết', 'đâm', 'bắn', 'ma', 'cờ',
// 'dâm', 'hại', 'khỏa', 'sex', 'weapon', 'bomb', 'gun', 'death', ...).
const SAFE_TOKENS = [
  'Tin', 'công', 'nghệ', 'mới', 'Apple', 'ra', 'mắt', 'chip', 'mạnh', 'hơn',
  'Việt', 'Nam', 'thị', 'trường', 'năm', '2030', 'người', 'dùng', 'trong',
  'nước', 'triển', 'khai', 'thông', 'minh', 'kỹ', 'sư', 'học', 'máy', 'tính',
  'đầu', 'tiên', 'thế', 'giới', 'hàng', 'triệu',
  ',', '.', '!', '?', ':', '%',
];

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Whole-word test with the same Unicode letter-boundary semantics as
// replacePhrase in the lib (a definition of "whole word", not the lib's list).
function containsWholeWord(text, word) {
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(word)}(?![\\p{L}\\p{N}])`, 'giu');
  return re.test(text);
}

// Count whole-word occurrences of a probe word (same letter-boundary
// semantics as replacePhrase in the lib). Each obfuscated word gains
// exactly one character (the inserted dot), so the output can only
// grow by the number of obfuscated words.
function countWholeWordOccurrences(text, word) {
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(word)}(?![\\p{L}\\p{N}])`, 'giu');
  let n = 0;
  for (const _ of text.matchAll(re)) n += 1;
  return n;
}

const safeTokenArb = fc.constantFrom(...SAFE_TOKENS);
const mixedTokenArb = fc.constantFrom(...SAFE_TOKENS, ...PROBE_WORDS, ...WEAPON_EMOJIS);

// Strings of space-separated tokens (single spaces only).
const mixedStringArb = fc
  .array(mixedTokenArb, { minLength: 0, maxLength: 8 })
  .map((ts) => ts.join(' '));

// Safe-only strings with 1-3 spaces between tokens and 0-2 leading/trailing spaces.
const safeStringArb = fc
  .tuple(
    fc.array(safeTokenArb, { minLength: 0, maxLength: 8 }),
    fc.constantFrom(' ', '  ', '   '),
    fc.integer({ min: 0, max: 2 }),
    fc.integer({ min: 0, max: 2 }),
  )
  .map(([ts, sep, lead, trail]) => ' '.repeat(lead) + ts.join(sep) + ' '.repeat(trail));

// A string that contains at least one probe word as its own token.
const probeStringArb = fc
  .tuple(
    fc.array(safeTokenArb, { minLength: 0, maxLength: 4 }),
    fc.constantFrom(...PROBE_WORDS),
    fc.array(safeTokenArb, { minLength: 0, maxLength: 4 }),
  )
  .map(([before, word, after]) => [...before, word, ...after].join(' '));

// A string that contains at least one weapon emoji as its own token.
const emojiStringArb = fc
  .tuple(
    fc.array(safeTokenArb, { minLength: 0, maxLength: 4 }),
    fc.constantFrom(...WEAPON_EMOJIS),
    fc.array(safeTokenArb, { minLength: 0, maxLength: 4 }),
  )
  .map(([before, emoji, after]) => [...before, emoji, ...after].join(' '));

test('sanitizeForTikTok property: idempotent', () => {
  fc.assert(
    fc.property(
      mixedStringArb,
      (s) => sanitizeForTikTok(sanitizeForTikTok(s)) === sanitizeForTikTok(s),
    ),
  );
});

test('sanitizeForTikTok property: no banned word survives as a whole word', () => {
  fc.assert(
    fc.property(probeStringArb, (s) => {
      const out = sanitizeForTikTok(s);
      for (const w of PROBE_WORDS) {
        if (containsWholeWord(s, w)) {
          assert.ok(
            !containsWholeWord(out, w),
            `banned word survived: ${w} in ${JSON.stringify(s)} -> ${JSON.stringify(out)}`,
          );
        }
      }
    }),
  );
});

test('sanitizeForTikTok property: no weapon emoji survives', () => {
  fc.assert(
    fc.property(emojiStringArb, (s) => {
      const out = sanitizeForTikTok(s);
      for (const e of WEAPON_EMOJI_BASES) {
        assert.ok(!out.includes(e), `weapon emoji survived: ${e} in ${JSON.stringify(s)}`);
      }
    }),
  );
});

test('sanitizeForTikTok property: clean input is only whitespace-normalised', () => {
  fc.assert(
    fc.property(
      safeStringArb,
      (s) => sanitizeForTikTok(s) === s.trim().replace(/\s+/g, ' '),
    ),
  );
});

test('sanitizeForTikTok property: output grows by at most one char per obfuscated word', () => {
  fc.assert(
    fc.property(mixedStringArb, (s) => {
      const obfuscated = PROBE_WORDS.reduce(
        (n, w) => n + countWholeWordOccurrences(s, w),
        0,
      );
      return sanitizeForTikTok(s).length <= s.length + obfuscated;
    }),
  );
});

test('sanitizeForTikTok property: deterministic', () => {
  fc.assert(
    fc.property(mixedStringArb, (s) => sanitizeForTikTok(s) === sanitizeForTikTok(s)),
  );
});
