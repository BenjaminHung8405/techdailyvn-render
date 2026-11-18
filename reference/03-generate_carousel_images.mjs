import { axios } from "@pipedream/platform";

export default defineComponent({
  name: "Render TikTok Carousel Images",
  description: "Render 1080x1920 TikTok carousel images from articles via HTML-to-Image API",
  type: "action",
  props: {
    articles: {
      type: "any",
      label: "Articles Array",
      description: "Chọn {{steps.send_to_gemini.$return_value.articles}}",
    },
    coverImageUrl: {
      type: "string",
      label: "Cover Image URL",
      description: "Link cong khai toi anh bia begin_page.png (nen trung tam du lieu, 1024x1980, chia se Anyone with link)",
      default: "https://drive.google.com/thumbnail?id=1LwLULa8c08Bp_56m6R1YfxdARfLvkQqp&sz=w1080",
    },
    hctiUserId: {
      type: "string",
      label: "HCTI User ID",
      description: "User ID từ htmlcsstoimage.com",
    },
    hctiApiKey: {
      type: "string",
      label: "HCTI API Key",
      description: "API Key từ htmlcsstoimage.com",
      secret: true,
    },
  },
  async run({ $ }) {
    const articles = this.articles || [];
    if (!articles.length) throw new Error("Không có bài viết để render ảnh.");

    // Tiêu đề/mô tả do Gemini viết có thể chứa &, <, > — phải escape trước
    // khi chèn vào HTML, nếu không sẽ vỡ layout hoặc chèn nhầm thẻ.
    const esc = (s) =>
      String(s ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

    // Logo kênh thật (logo_200.svg trên Drive, đã crop viewBox cho vừa footer).
    // Inline SVG để HCTI render được mà không cần URL ngoài.
    const LOGO_SVG = `<svg id="Layer_1" data-name="Layer 1" xmlns="http://www.w3.org/2000/svg" viewBox="65 160 270 50" width="361.8"><defs><style>.cls-1,.cls-2{fill:#231f20;}.cls-2{font-size:33.08px;font-family:FiraCode-Light, Fira Code;font-weight:300;}.cls-3{font-family:FiraCode-Medium, Fira Code;font-weight:500;}</style></defs><title>logo_200</title><rect class="cls-1" x="99.56" y="174.28" width="3.52" height="22.66"/><rect class="cls-1" x="96.04" y="196.93" width="3.53" height="3.25"/><rect class="cls-1" x="92.52" y="183.99" width="3.52" height="3.23"/><rect class="cls-1" x="88.99" y="180.75" width="3.53" height="3.25"/><rect class="cls-1" x="88.99" y="187.23" width="3.53" height="3.23"/><rect class="cls-1" x="85.48" y="190.46" width="3.52" height="3.23"/><rect class="cls-1" x="78.44" y="177.51" width="3.52" height="16.19"/><rect class="cls-1" x="81.95" y="193.7" width="3.53" height="3.23"/><rect class="cls-1" x="71.39" y="171.04" width="3.52" height="29.14"/><rect class="cls-1" x="74.91" y="167.81" width="21.13" height="3.23"/><rect class="cls-1" x="96.04" y="171.04" width="3.53" height="3.23"/><rect class="cls-1" x="81.95" y="174.28" width="3.53" height="3.23"/><rect class="cls-1" x="85.48" y="177.51" width="3.52" height="3.23"/><rect class="cls-1" x="74.91" y="200.18" width="21.13" height="3.23"/><text class="cls-2" transform="translate(109.14 197.8)">tech<tspan class="cls-3" x="79.4" y="0">dailyvn</tspan></text></svg>`;

    const buildHtml = (article) => `
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans:wght@700&family=Montserrat:wght@700&family=Fira+Code:wght@300;500&display=swap" rel="stylesheet">
  <style>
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
    /* Dòng mục: Canva X=108 Y=108 W=434.3 H=50.5, Noto Sans 32 Bold, căn giữa trong khung */
    .header {
      font-family: 'Noto Sans', sans-serif;
      font-size: 32px;
      font-weight: 700;
      letter-spacing: -0.5px;
      width: 434.3px;
      text-align: center;
      margin-bottom: 34px;
    }
    /* Khung ảnh: Canva X=108 Y=192.2 W=864 H=575.6, tỉ lệ ~3:2, crop đầy khung */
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
    /* Tiêu đề: Canva X=164.9 Y=801.8 W=750.2 H=109.5, Montserrat 32 Bold, căn giữa */
    .title {
      font-family: 'Montserrat', sans-serif;
      font-size: 32px;
      font-weight: 700;
      line-height: 1.35;
      text-align: center;
      width: 750.2px;
      margin: 34px auto 0;
    }
    /* Mô tả: Canva X=164.9 Y=945.3 W=750.2 H=569.1, Montserrat 26 Bold, căn đều 2 bên */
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
    /* Logo: Canva X=610.2 Y=1734.1 W=361.8 H=77.9, lề phải/dưới 108px */
    .footer {
      display: flex;
      justify-content: flex-end;
      align-items: center;
      margin-top: auto;
    }
    .brand-logo {
      width: 361.8px;
      height: auto;
      display: block;
    }
  </style>
</head>
<body>
  <div>
    <div class="header">Điểm Tin Công Nghệ</div>
    <div class="thumbnail-wrapper">
      <img src="${esc(article.image)}" alt="thumbnail" />
    </div>
    <div class="title">${esc(article.title)}</div>
    <div class="description">${esc(article.description)}</div>
  </div>
  <div class="footer">
    ${LOGO_SVG}
  </div>
</body>
</html>`;

    const authHeader =
      "Basic " +
      Buffer.from(`${this.hctiUserId}:${this.hctiApiKey}`).toString("base64");
    const generatedImages = [];

    const hctiRender = async (html) => {
      const res = await axios($, {
        method: "POST",
        url: "https://hcti.io/v1/image",
        headers: {
          Authorization: authHeader,
          "Content-Type": "application/json",
        },
        data: {
          html,
          viewport_width: 1080,
          viewport_height: 1920,
        },
      });
      return res.url;
    };

    // Ảnh bìa/thumbnail ĐẦU BÀI (trang 7 Canva): nền trung tâm dữ liệu
    // (begin_page.png) + ngày hiện tại. Render trước để thành 01.png.
    // Vị trí ngày theo Canva: X=243.2 Y=326.2 W=593.6 H=55.7, Montserrat 35
    // Bold, căn giữa, màu trắng ngà #E4E4D5.
    if (this.coverImageUrl) {
      const today = new Date().toLocaleDateString("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
      });
      const dateStr = `Ngày ${today}`;
      const coverHtml = `
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@700&display=swap" rel="stylesheet">
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { width: 1080px; height: 1920px; position: relative; overflow: hidden; }
    .cover-bg { width: 100%; height: 100%; object-fit: cover; display: block; }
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
  <img class="cover-bg" src="${esc(this.coverImageUrl)}" alt="cover" />
  <div class="cover-date">${esc(dateStr)}</div>
</body>
</html>`;
      generatedImages.push({
        stt: 0,
        title: "Ảnh bìa",
        imageUrl: await hctiRender(coverHtml),
      });
    }

    for (const article of articles) {
      generatedImages.push({
        stt: article.stt,
        title: article.title,
        imageUrl: await hctiRender(buildHtml(article)), // Link ảnh PNG thành phẩm 1080x1920
      });
    }

    $.export("$summary", `🖼️ Đã xuất ${generatedImages.length} ảnh TikTok Carousel.`);
    return { images: generatedImages };
  },
});
