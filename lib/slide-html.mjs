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

// ---------- HTML (HCTI template, verbatim layout) ----------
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

export function coverHtml(dateStr, fontCss, coverDataUri) {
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
