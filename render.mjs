// render.mjs — local techdailyvn carousel renderer.
// Playwright + the installed Google Chrome (no Chromium download).
// Input: articles-<date>.json (or --input / articles.json fallback).
// Output: output/<date>/01.jpg (cover) + 02..NN.jpg (cards) + caption.txt.
// Layout is the HCTI template (v2/03-generate_carousel_images.mjs) verbatim:
// canvas 1080x1350 (4:5, single ratio for TikTok + Instagram + Facebook),
// margins 72px vertical / 108px horizontal, gaps 24px, photo 864x486 (16:9),
// title Montserrat 32 Bold centered (750.2px), description Montserrat 26 Bold
// justified, logo bottom-right.
//
// NOTE: page.setContent() runs on about:blank, and Chrome blocks file://
// subresources from a non-file page — so every image and font is inlined as a
// base64 data URI. Do NOT switch back to file:// URLs for <img>/@font-face.
import { chromium } from 'playwright';
import sharp from 'sharp';
import fs from 'fs';
import path from 'path';
import { sanitizeForTikTok } from './lib/sanitize-tiktok.mjs';
import { validateInput } from './lib/validate-input.mjs';
import { cardHtml, coverHtml } from './lib/slide-html.mjs';
import { parseRenderArgs } from './lib/parse-render-args.mjs';
import { coverDateStr } from './lib/cover-date.mjs';

const ROOT = process.cwd();
const OUTPUT_DIR = path.join(ROOT, 'output');
const ASSETS_DIR = path.join(ROOT, 'assets');
const UNSPLASH_FALLBACK =
  'https://images.unsplash.com/photo-1518770660439-4636190af475?w=1080&q=80';
const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const FONT_MONTSERRAT = path.join(ASSETS_DIR, 'Montserrat-Bold.ttf');
const FONT_NOTO = path.join(ASSETS_DIR, 'NotoSans-Bold.ttf');
const COVER_FILE = path.join(ASSETS_DIR, 'begin_page_45.png'); // 4:5, text-free (begin_page.png is the retired 9:16 cover)
const LOGO_FILE = path.join(ASSETS_DIR, 'logo-362.png'); // 362x67, 1:1 at 361.8px wide

// ---------- CLI ----------
function resolveInput(date, inputArg) {
  if (inputArg) return inputArg;
  const dated = path.join(ROOT, `articles-${date}.json`);
  if (fs.existsSync(dated)) return dated;
  return path.join(ROOT, 'articles.json');
}

// ---------- data URIs (see NOTE at the top) ----------
const b64 = (file) => fs.readFileSync(file).toString('base64');
const dataUri = (file, mime) => `data:${mime};base64,${b64(file)}`;

// ---------- thumbnails ----------
// Download one image (10s timeout), downscale to max 1080px wide, return it as
// a JPEG data URI. Tries the article image first, then the Unsplash fallback.
// Returns null if both fail (card renders a grey box).
async function fetchBuffer(url, timeoutMs = 10000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    // Browser User-Agent: several news CDNs (Gizmodo, Engadget) return 403 or
    // an empty body to requests without one.
    const res = await fetch(url, {
      signal: ctrl.signal,
      redirect: 'follow',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  } finally {
    clearTimeout(t);
  }
}

async function prepareThumbnail(url) {
  // images.weserv.nl fetches server-side (its IP is rarely blocked) — used
  // when the direct download fails (Gizmodo/Engadget block plain fetches).
  const weservUrl = (u) =>
    `https://images.weserv.nl/?url=${encodeURIComponent(u.replace(/^https?:\/\//, ''))}&w=1080&output=jpg&q=82`;
  for (const u of [url, weservUrl(url), UNSPLASH_FALLBACK]) {
    try {
      const buf = await fetchBuffer(u);
      const meta = await sharp(buf).metadata();
      let pipeline = sharp(buf);
      if (meta.height > meta.width) {
        // Portrait source (e.g. a TechCrunch og:image): the card's photo
        // box is landscape 16:9 and object-fit:cover center-crops it, which
        // cuts the subject's face off the top (seen 19/11 on the Nadella
        // card). Pre-crop to 16:9 anchored at the top so the face survives —
        // faces sit in the upper part of a portrait.
        pipeline = pipeline.resize(1080, 608, { fit: 'cover', position: 'top' });
      } else {
        pipeline = pipeline.resize(1080, null, { withoutEnlargement: true });
      }
      const small = await pipeline.jpeg({ quality: 82 }).toBuffer();
      return `data:image/jpeg;base64,${small.toString('base64')}`;
    } catch (e) {
      console.warn(`  thumbnail failed (${u}): ${e.message}`);
    }
  }
  return null;
}

// ---------- main ----------
async function main() {
  const { date, input, edition } = parseRenderArgs(process.argv.slice(2));
  const inputPath = resolveInput(date, input);
  if (!fs.existsSync(inputPath)) {
    console.error(`Input not found: ${inputPath}`);
    console.error(`Expected articles-${date}.json or articles.json in ${ROOT}`);
    process.exit(1);
  }
  let data;
  try {
    data = JSON.parse(fs.readFileSync(inputPath, 'utf-8'));
  } catch (err) {
    console.error(`Invalid JSON in ${inputPath}: ${err.message}`);
    process.exit(1);
  }
  const errors = validateInput(data);
  if (errors.length) {
    console.error(`Invalid input ${inputPath}:`);
    errors.forEach((e) => console.error(`  - ${e}`));
    process.exit(1);
  }
  const { date: jsonDate, caption, articles } = data;
  const outDate = jsonDate;

  // Sanitize titles/descriptions/caption for TikTok (weapons/violence words
  // get a dot; weapon emojis are stripped). Log what changed.
  const cleanArticles = articles.map((a) => {
    const title = sanitizeForTikTok(a.title);
    const description = sanitizeForTikTok(a.description);
    const wasSanitized = title !== a.title || description !== a.description;
    if (wasSanitized) {
      console.log(`  TikTok sanitize (STT ${a.stt}):`);
      if (title !== a.title) console.log(`    title: "${a.title}" -> "${title}"`);
      if (description !== a.description) {
        console.log(`    desc: "${a.description.slice(0, 90)}..." -> "${description.slice(0, 90)}..."`);
      }
    }
    return { ...a, title, description, wasSanitized };
  });
  const cleanCaption = sanitizeForTikTok(caption ?? '');
  if (cleanCaption !== (caption ?? '')) {
    console.log(`  TikTok sanitize (caption): "${caption}" -> "${cleanCaption}"`);
  }

  const missing = [FONT_MONTSERRAT, FONT_NOTO, COVER_FILE, LOGO_FILE].filter(
    (f) => !fs.existsSync(f)
  );
  if (missing.length) {
    console.error('Missing assets:');
    missing.forEach((f) => console.error(`  ${f}`));
    process.exit(1);
  }

  // Inline fonts + cover + logo as data URIs (see NOTE at the top).
  const fontCss = `
    @font-face {
      font-family: 'Montserrat';
      src: url(data:font/ttf;base64,${b64(FONT_MONTSERRAT)}) format('truetype');
      font-weight: 700;
    }
    @font-face {
      font-family: 'Noto Sans';
      src: url(data:font/ttf;base64,${b64(FONT_NOTO)}) format('truetype');
      font-weight: 700;
    }`;
  const coverDataUri = dataUri(COVER_FILE, 'image/png');
  const logoDataUri = dataUri(LOGO_FILE, 'image/png');

  const outDir = path.join(OUTPUT_DIR, outDate);
  fs.mkdirSync(outDir, { recursive: true });
  console.log(`Input: ${inputPath} (${articles.length} articles, date ${outDate})`);

  // Download + downscale thumbnails first (sequential; fast on the Mac).
  // Thumbnails ALWAYS use the article's own image from the Sheet (user
  // decision 18/11) — never substituted with a neutral photo, even for
  // sanitized articles. Only the TEXT is sanitized; the photo stays.
  const thumbs = [];
  for (let i = 0; i < cleanArticles.length; i++) {
    console.log(`Thumbnail ${i + 1}/${cleanArticles.length}: ${cleanArticles[i].image}`);
    thumbs.push(await prepareThumbnail(cleanArticles[i].image));
  }

  console.log('Launching Google Chrome via Playwright...');
  // Use the macOS system Chrome when present; otherwise fall back to Playwright's bundled Chromium (CI runners have no system Chrome).
  const browser = await chromium.launch({
    ...(fs.existsSync(CHROME_PATH) ? { executablePath: CHROME_PATH } : {}),
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });
  const context = await browser.newContext({ viewport: { width: 1080, height: 1350 } });
  const page = await context.newPage();

  const rendered = [];
  let overflowFailed = false;
  try {
    // Cover (01.jpg): edition label + date from the JSON date, e.g. "TIN SÁNG 27/11/2026".
    const dateStr = coverDateStr(outDate, edition);
    console.log(`Rendering cover (${dateStr})...`);
    await page.setContent(coverHtml(dateStr, fontCss, coverDataUri), {
      waitUntil: 'networkidle',
      timeout: 15000,
    });
    const coverPath = path.join(outDir, '01.jpg');
    await page.screenshot({ path: coverPath, type: 'jpeg', quality: 85 });
    rendered.push(coverPath);

    // Cards (02.jpg ...).
    for (let i = 0; i < cleanArticles.length; i++) {
      const article = cleanArticles[i];
      console.log(`Rendering card ${i + 2} (STT ${article.stt})...`);
      await page.setContent(cardHtml(article, thumbs[i], fontCss, logoDataUri), {
        waitUntil: 'networkidle',
        timeout: 15000,
      });
      // Measure centering on the first card (the Satori bug was a 108px right shift).
      if (i === 0) {
        const m = await page.evaluate(() => {
          const t = document.querySelector('.title').getBoundingClientRect();
          const d = document.querySelector('.description').getBoundingClientRect();
          return {
            titleCenterX: +(t.left + t.width / 2).toFixed(1),
            titleLeft: +t.left.toFixed(1),
            titleRight: +t.right.toFixed(1),
            descLeft: +d.left.toFixed(1),
            descRight: +d.right.toFixed(1),
          };
        });
        console.log(
          `  centering: title center x=${m.titleCenterX} (expect 540), ` +
            `title ${m.titleLeft}-${m.titleRight}, desc ${m.descLeft}-${m.descRight} (expect 164.9-915.1)`
        );
        if (Math.abs(m.titleCenterX - 540) > 5 || Math.abs(m.descLeft - 164.9) > 5) {
          console.error('  CENTERING CHECK FAILED — see numbers above');
        }
      }
      // Overflow guard (every card): nothing may run past the 1350px canvas.
      // The 4:5 card is 570px shorter than the old 9:16 one, so a long title +
      // long description can overflow where it used to fit. Fail loudly.
      const overflow = await page.evaluate(() => {
        const els = [...document.querySelectorAll('.header,.thumbnail-wrapper,.title,.description,.footer')].map((el) => {
          const r = el.getBoundingClientRect();
          return { cls: el.className, bottom: +r.bottom.toFixed(1) };
        });
        return { scrollHeight: document.body.scrollHeight, els };
      });
      const over = overflow.els.filter((e) => e.bottom > 1350.5);
      if (overflow.scrollHeight > 1350 || over.length) {
        console.error(
          `  OVERFLOW CHECK FAILED (STT ${article.stt}): scrollHeight=${overflow.scrollHeight}, ` +
            over.map((e) => `${e.cls} bottom=${e.bottom}`).join(', ')
        );
        overflowFailed = true;
      }
      const cardPath = path.join(outDir, `${String(i + 2).padStart(2, '0')}.jpg`);
      await page.screenshot({ path: cardPath, type: 'jpeg', quality: 85 });
      rendered.push(cardPath);
    }
  } finally {
    await browser.close();
  }

  // caption.txt (the sanitized caption, not the date).
  fs.writeFileSync(path.join(outDir, 'caption.txt'), cleanCaption);

  // Verify dimensions (awaited).
  console.log(`\nVerifying ${rendered.length} images in ${outDir}...`);
  let ok = true;
  for (const f of rendered) {
    const meta = await sharp(f).metadata();
    const size = fs.statSync(f).size;
    const good = meta.width === 1080 && meta.height === 1350;
    if (!good) ok = false;
    console.log(`  ${path.basename(f)}: ${meta.width}x${meta.height}, ${size} bytes${good ? '' : '  <-- WRONG SIZE'}`);
  }
  const cap = fs.readFileSync(path.join(outDir, 'caption.txt'), 'utf-8');
  console.log(`  caption.txt: ${cap.length} chars`);
  console.log(ok ? 'Done — all images are 1080x1350.' : 'DONE WITH SIZE ERRORS — see above.');
  if (!ok) process.exit(1);
  if (overflowFailed) {
    console.error('DONE WITH OVERFLOW ERRORS — a card ran past the 1350px canvas; shorten the title/description and re-render.');
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal render error:', err);
  process.exit(1);
});
