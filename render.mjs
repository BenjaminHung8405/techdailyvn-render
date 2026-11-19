// render.mjs — local techdailyvn carousel renderer.
// Playwright + the installed Google Chrome (no Chromium download).
// Input: articles-<date>.json (or --input / articles.json fallback).
// Output: output/<date>/01.jpg (cover) + 02..NN.jpg (cards) + caption.txt.
// Layout is the HCTI template (v2/03-generate_carousel_images.mjs) verbatim:
// canvas 1080x1920, margins 108px, gaps 34px, title Montserrat 32 Bold centered
// (750.2px), description Montserrat 26 Bold justified, logo bottom-right.
//
// NOTE: page.setContent() runs on about:blank, and Chrome blocks file://
// subresources from a non-file page — so every image and font is inlined as a
// base64 data URI. Do NOT switch back to file:// URLs for <img>/@font-face.
import { chromium } from 'playwright';
import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const OUTPUT_DIR = path.join(ROOT, 'output');
const ASSETS_DIR = path.join(ROOT, 'assets');
const UNSPLASH_FALLBACK =
  'https://images.unsplash.com/photo-1518770660439-4636190af475?w=1080&q=80';
const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const FONT_MONTSERRAT = path.join(ASSETS_DIR, 'Montserrat-Bold.ttf');
const FONT_NOTO = path.join(ASSETS_DIR, 'NotoSans-Bold.ttf');
const COVER_FILE = path.join(ASSETS_DIR, 'begin_page.png');
const LOGO_FILE = path.join(ASSETS_DIR, 'logo-362.png'); // 362x67, 1:1 at 361.8px wide

// ---------- CLI ----------
function parseArgs() {
  const args = process.argv.slice(2);
  let date = null;
  let input = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--date' && args[i + 1]) date = args[++i];
    else if (args[i] === '--input' && args[i + 1]) input = args[++i];
    else if (/^\d{4}-\d{2}-\d{2}$/.test(args[i])) date = args[i];
  }
  if (!date) {
    // Today in Asia/Ho_Chi_Minh, as YYYY-MM-DD.
    date = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
  }
  return { date, input };
}

function resolveInput(date, inputArg) {
  if (inputArg) return inputArg;
  const dated = path.join(ROOT, `articles-${date}.json`);
  if (fs.existsSync(dated)) return dated;
  return path.join(ROOT, 'articles.json');
}

// ---------- text ----------
// decodeEntities: exact copy of the verified version in v2/07-satori-render-github.mjs.
const decodeEntities = (s) =>
  String(s ?? '')
    .replace(/&#038;/g, '&')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)));

// Escape for insertion into HTML element content (after decoding).
const escHtml = (s) =>
  decodeEntities(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// ---------- TikTok compliance ----------
// TikTok's moderation flags certain words (weapons, violence, drugs...) in
// captions and on-image text. Obfuscate them with a dot inside the word so
// the text stays readable but no longer matches the exact flagged term.
// Also strips weapon/violence emojis (bomb, gun, dagger, explosion, blood).
// Applied to every title, description and caption before rendering/writing.
const TIKTOK_WORDS = [
  // Vietnamese — weapons / violence
  ['vũ khí', 'vũ k.hí'],
  ['đạn dược', 'đạn d.ược'],
  ['sát thương', 'sát th.ương'],
  ['quân sự', 'quân s.ự'],
  ['hủy diệt', 'hủy d.iệt'],
  ['tên lửa', 'tên l.ửa'],
  ['chiến tranh', 'chiến t.ranh'],
  ['khủng bố', 'khủng b.ố'],
  ['đánh bom', 'đánh b.om'],
  ['gài bom', 'gài b.om'],
  ['quả bom', 'quả b.om'],
  ['súng', 's.úng'],
  ['giết', 'g.iết'],
  ['chết', 'ch.ết'],
  ['tử vong', 't.ử v.ong'],
  ['đâm', 'đ.âm'],
  ['bắn', 'b.ắn'],
  ['ám sát', 'á.m s.át'],
  ['bạo lực', 'b.ạo l.ực'],
  ['phát nổ', 'phát n.ổ'],
  ['nổ bom', 'n.ổ b.om'],
  ['đánh nhau', 'đ.ánh nh.au'],
  ['đổ máu', 'đổ m.áu'],
  ['lựu đạn', 'l.ựu đ.ạn'],
  // Vietnamese — drugs / gambling
  ['ma túy', 'ma t.úy'],
  ['cần sa', 'c.ần s.a'],
  ['thuốc phiện', 'th.uốc ph.iện'],
  ['heroin', 'h.eroin'],
  ['cocaine', 'c.ocaine'],
  ['fentanyl', 'f.entanyl'],
  ['vape', 'v.ape'],
  ['thuốc lá điện tử', 'th.uốc l.á đ.iện t.ử'],
  ['cờ bạc', 'c.ờ b.ạc'],
  ['cá độ', 'c.á đ.ộ'],
  // Vietnamese — sexual content
  ['hiếp dâm', 'h.iếp d.âm'],
  ['xâm hại', 'xâm h.ại'],
  ['ấu dâm', 'ấ.u d.âm'],
  ['mại dâm', 'm.ại d.âm'],
  ['khiêu dâm', 'kh.iêu d.âm'],
  ['quấy rối tình dục', 'qu.ấy r.ối t.ình d.ục'],
  ['khỏa thân', 'kh.ỏa th.ân'],
  // Vietnamese — suicide / self-harm
  ['tự tử', 'tự t.ử'],
  ['tự sát', 't.ự s.át'],
  ['tự làm hại', 't.ự l.àm h.ại'],
  // English (in case an English term leaks into a title/caption)
  ['weapons', 'w.eapons'],
  ['weapon', 'w.eapon'],
  ['bomb', 'b.omb'],
  ['missile', 'm.issile'],
  ['military', 'm.ilitary'],
  ['gun', 'g.un'],
  ['suicide', 's.uicide'],
  ['terrorist', 't.errorist'],
  ['terrorism', 't.errorism'],
  ['death', 'd.eath'],
  ['murder', 'm.urder'],
  ['stabbed', 'st.abbed'],
  ['stabbing', 'st.abbing'],
  ['rape', 'r.ape'],
  ['molest', 'm.olest'],
  ['molestation', 'm.olestation'],
  ['kidnap', 'k.idnap'],
  ['cannabis', 'c.annabis'],
  ['overdose', 'o.verdose'],
  ['assault', 'a.ssault'],
  ['harassment', 'h.arassment'],
  ['nude', 'n.ude'],
  ['porn', 'p.orn'],
  ['sex', 's.ex'],
];
// Replace a phrase only when it stands alone (not part of a longer word).
// Unicode letter boundaries, so Vietnamese diacritics count as letters
// (e.g. "bomb" won't match inside "bombshell", "weapon" not in "weapons").
function replacePhrase(text, phrase, replacement) {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'giu');
  return text.replace(re, replacement);
}
// Weapon/violence emojis: bomb, gun, dagger, swords, explosion, blood, knife, firecracker.
// The optional \uFE0F covers the emoji-presentation form (e.g. ⚔️).
const SENSITIVE_EMOJI_RE =
  /[\u{1F4A3}\u{1F52B}\u{1F5E1}\u{1F4A5}\u{1FA78}\u{1F52A}\u{1F9E8}\u{2694}]\u{FE0F}?/gu;

function sanitizeForTikTok(s) {
  let out = String(s ?? '');
  for (const [phrase, replacement] of TIKTOK_WORDS) {
    out = replacePhrase(out, phrase, replacement);
  }
  out = out.replace(SENSITIVE_EMOJI_RE, '');
  // Collapse the double space a removed emoji can leave behind.
  out = out.replace(/ {2,}/g, ' ').trim();
  return out;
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
        // box is landscape 3:2 and object-fit:cover center-crops it, which
        // cuts the subject's face off the top (seen 19/11 on the Nadella
        // card). Pre-crop to 3:2 anchored at the top so the face survives —
        // faces sit in the upper part of a portrait.
        pipeline = pipeline.resize(1080, 720, { fit: 'cover', position: 'top' });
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

// ---------- HTML (HCTI template, verbatim layout) ----------
function cardHtml(article, thumbDataUri, fontCss, logoDataUri) {
  const img = thumbDataUri
    ? `<img src="${thumbDataUri}" alt="thumbnail" />`
    : `<div style="width:100%;height:100%;background:#f3f4f6;"></div>`;
  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <style>
    ${fontCss}
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      width: 1080px;
      height: 1920px;
      background-color: #ffffff;
      color: #111111;
      font-family: 'Montserrat', sans-serif;
      padding: 108px 108px 108px 108px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    /* Eyebrow: Canva X=108 Y=108 W=434.3 H=50.5, Noto Sans 32 Bold */
    .header {
      font-family: 'Noto Sans', sans-serif;
      font-size: 32px;
      font-weight: 700;
      letter-spacing: -0.5px;
      width: 434.3px;
      text-align: center;
      margin-bottom: 34px;
    }
    /* Photo: Canva X=108 Y=192.2 W=864 H=575.6, ~3:2, cover */
    .thumbnail-wrapper {
      width: 100%;
      height: 575.6px;
      overflow: hidden;
      background: #f3f4f6;
      margin-bottom: 34px;
    }
    .thumbnail-wrapper img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: center;
    }
    /* Title: Canva X=164.9 Y=801.8 W=750.2, Montserrat 32 Bold, centered */
    .title {
      font-family: 'Montserrat', sans-serif;
      font-size: 32px;
      font-weight: 700;
      line-height: 1.35;
      text-align: center;
      width: 750.2px;
      margin: 34px auto 0;
    }
    /* Description: Canva X=164.9 Y=945.3 W=750.2, Montserrat 26 Bold, justified */
    .description {
      font-family: 'Montserrat', sans-serif;
      font-size: 26px;
      font-weight: 700;
      line-height: 1.5;
      text-align: justify;
      color: #1a1a1a;
      width: 750.2px;
      margin: 34px auto 0;
    }
    /* Logo: Canva X=610.2 Y=1734.1 W=361.8 H=77.9 */
    .footer {
      display: flex;
      justify-content: flex-end;
      align-items: center;
      margin-top: auto;
    }
    .brand-logo {
      width: 361.8px;
      height: 67px;
      display: block;
    }
  </style>
</head>
<body>
  <div>
    <div class="header">Điểm Tin Công Nghệ</div>
    <div class="thumbnail-wrapper">${img}</div>
    <div class="title">${escHtml(article.title)}</div>
    <div class="description">${escHtml(article.description)}</div>
  </div>
  <div class="footer">
    <img class="brand-logo" src="${logoDataUri}" alt="techdailyvn" />
  </div>
</body>
</html>`;
}

function coverHtml(dateStr, fontCss, coverDataUri) {
  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <style>
    ${fontCss}
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { width: 1080px; height: 1920px; position: relative; overflow: hidden; }
    .cover-bg { width: 100%; height: 100%; object-fit: cover; display: block; }
    /* Date: Canva X=243.2 Y=326.2 W=593.6 H=55.7, Montserrat 35 Bold, #E4E4D5 */
    .cover-date {
      position: absolute;
      left: 243.2px;
      top: 326.2px;
      width: 593.6px;
      height: 55.7px;
      font-family: 'Montserrat', sans-serif;
      font-size: 35px;
      font-weight: 700;
      color: #E4E4D5;
      text-align: center;
      line-height: 55.7px;
      text-shadow: 0 2px 12px rgba(0,0,0,0.6);
    }
  </style>
</head>
<body>
  <img class="cover-bg" src="${coverDataUri}" alt="cover" />
  <div class="cover-date">${escHtml(dateStr)}</div>
</body>
</html>`;
}

// ---------- main ----------
async function main() {
  const { date, input } = parseArgs();
  const inputPath = resolveInput(date, input);
  if (!fs.existsSync(inputPath)) {
    console.error(`Input not found: ${inputPath}`);
    console.error(`Expected articles-${date}.json or articles.json in ${ROOT}`);
    process.exit(1);
  }
  const data = JSON.parse(fs.readFileSync(inputPath, 'utf-8'));
  const { date: jsonDate, caption, articles } = data;
  if (!jsonDate || !Array.isArray(articles) || articles.length === 0) {
    console.error(`Invalid input ${inputPath}: need {date, caption, articles[]}`);
    process.exit(1);
  }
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
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });
  const context = await browser.newContext({ viewport: { width: 1080, height: 1920 } });
  const page = await context.newPage();

  const rendered = [];
  try {
    // Cover (01.jpg): date from the JSON date, vi-VN format.
    const dateStr = `Ngày ${new Date(`${outDate}T00:00:00+07:00`).toLocaleDateString('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
    })}`;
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
    const good = meta.width === 1080 && meta.height === 1920;
    if (!good) ok = false;
    console.log(`  ${path.basename(f)}: ${meta.width}x${meta.height}, ${size} bytes${good ? '' : '  <-- WRONG SIZE'}`);
  }
  const cap = fs.readFileSync(path.join(outDir, 'caption.txt'), 'utf-8');
  console.log(`  caption.txt: ${cap.length} chars`);
  console.log(ok ? 'Done — all images are 1080x1920.' : 'DONE WITH SIZE ERRORS — see above.');
  if (!ok) process.exit(1);
}

main().catch((err) => {
  console.error('Fatal render error:', err);
  process.exit(1);
});
