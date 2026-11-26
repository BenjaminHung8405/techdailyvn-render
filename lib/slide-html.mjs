// ---------- text ----------
// decodeEntities: exact copy of the verified version in v2/07-satori-render-github.mjs.
export const decodeEntities = (s) =>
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
export const escHtml = (s) =>
  decodeEntities(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// ---------- HTML ----------
// Canvas is 1080x1350 (4:5, single ratio for TikTok + Instagram + Facebook,
// user decision 26/11). Horizontal geometry is unchanged from the 9:16 HCTI
// template (1080 wide, 108px side margins, 864px photo, 750.2px text width);
// only the vertical axis is compressed: 72px top/bottom padding, 24px gaps,
// 16:9 photo (864x486) instead of 3:2.
export function cardHtml(article, thumbDataUri, fontCss, logoDataUri) {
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
      height: 1350px;
      background-color: #ffffff;
      color: #111111;
      font-family: 'Montserrat', sans-serif;
      padding: 72px 108px 72px 108px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    /* Eyebrow: Noto Sans 32 Bold */
    .header {
      font-family: 'Noto Sans', sans-serif;
      font-size: 32px;
      font-weight: 700;
      letter-spacing: -0.5px;
      width: 434.3px;
      text-align: center;
      margin-bottom: 24px;
    }
    /* Photo: 864x486, 16:9, cover */
    .thumbnail-wrapper {
      width: 100%;
      height: 486px;
      overflow: hidden;
      background: #f3f4f6;
      margin-bottom: 24px;
    }
    .thumbnail-wrapper img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: center;
    }
    /* Title: Montserrat 32 Bold, centered, 750.2px */
    .title {
      font-family: 'Montserrat', sans-serif;
      font-size: 32px;
      font-weight: 700;
      line-height: 1.35;
      text-align: center;
      width: 750.2px;
      margin: 24px auto 0;
    }
    /* Description: Montserrat 26 Bold, justified, 750.2px */
    .description {
      font-family: 'Montserrat', sans-serif;
      font-size: 26px;
      font-weight: 700;
      line-height: 1.5;
      text-align: justify;
      color: #1a1a1a;
      width: 750.2px;
      margin: 24px auto 0;
    }
    /* Logo: 361.8x67, bottom-right */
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

// Cover (01.jpg, the thumbnail): 4:5 background begin_page_45.png
// (AI-generated, text-free, neon server room in the style of the old 9:16
// begin_page.png) with ALL text overlaid in HTML — the old baked-in title /
// tagline / handle are gone, so the HTML owns them now.
// - dateStr: edition + date, e.g. "TIN SÁNG 27/11/2026" (top, centered).
// - title + tagline pill + handle: bottom, over the dark floor + gradient.
export function coverHtml(dateStr, fontCss, coverDataUri) {
  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <style>
    ${fontCss}
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { width: 1080px; height: 1350px; position: relative; overflow: hidden; }
    .cover-bg { width: 100%; height: 100%; object-fit: cover; display: block; }
    /* Bottom shade: keeps the overlaid title/tagline legible over the floor. */
    .cover-shade {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      height: 560px;
      background: linear-gradient(to bottom, rgba(0,0,0,0), rgba(0,0,0,0.55));
    }
    /* Date: Montserrat 35 Bold, #E4E4D5, centered, just under the ceiling tubes */
    .cover-date {
      position: absolute;
      left: 243.2px;
      top: 120px;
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
    /* Bottom text block: title + tagline pill + handle, anchored to the bottom. */
    .cover-bottom {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding-bottom: 108px;
    }
    .cover-title {
      font-family: 'Montserrat', sans-serif;
      font-size: 64px;
      font-weight: 700;
      letter-spacing: 1px;
      line-height: 1.15;
      color: #ffffff;
      text-align: center;
      text-shadow: 0 2px 16px rgba(0,0,0,0.7);
    }
    .cover-tagline {
      margin-top: 26px;
      font-family: 'Montserrat', sans-serif;
      font-size: 30px;
      font-weight: 700;
      color: #E4E4D5;
      text-align: center;
      border: 2px solid rgba(228,228,213,0.9);
      border-radius: 999px;
      padding: 12px 34px;
      text-shadow: 0 2px 10px rgba(0,0,0,0.6);
    }
    .cover-handle {
      margin-top: 26px;
      font-family: 'Montserrat', sans-serif;
      font-size: 30px;
      font-weight: 700;
      color: #E4E4D5;
      text-align: center;
      text-shadow: 0 2px 10px rgba(0,0,0,0.6);
    }
  </style>
</head>
<body>
  <img class="cover-bg" src="${coverDataUri}" alt="cover" />
  <div class="cover-shade"></div>
  <div class="cover-date">${escHtml(dateStr)}</div>
  <div class="cover-bottom">
    <div class="cover-title">ĐIỂM TIN CÔNG NGHỆ</div>
    <div class="cover-tagline">Cùng TechDaily khám phá thế giới Tech.</div>
    <div class="cover-handle">@techdailyvn</div>
  </div>
</body>
</html>`;
}
