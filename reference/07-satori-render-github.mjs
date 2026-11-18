import satori from "satori@0.63.2";
import { html } from "satori-html@0.3.2";
import { Resvg } from "@resvg/resvg-js@2.6.2";
import jpeg from "jpeg-js@0.4.4";
import { axios } from "@pipedream/platform";

// Bước 07 — Render carousel bằng Satori (thay HCTI) + đẩy JPEG lên GitHub.
// GỘP render + GitHub push vào CÙNG 1 step (thay cả 03 lẫn 05) để bytes
// không chảy qua biên step (giới hạn export 6 MB của Pipedream) và để
// ra thẳng JPEG cho TikTok API (PULL_FROM_URL chỉ nhận JPEG/WebP).
//
// Đã kiểm chứng local 2026-11-14 (node 24.22.1, đúng các version pin ở trên):
// - Thẻ tin đúng số đo Canva, chữ tiếng Việt chuẩn (Montserrat/Noto Sans Bold).
// - Ảnh bìa: nền JPEG + ngày absolute — render đúng.
// - Logo: flex-end + margin-top:auto trong Satori render LỆCH (logo bị cắt
//   ở mép phải). Đã sửa: logo 362x67 (resize đúng tỉ lệ 5.4) + position
//   absolute tại X=610.2 Y=1734.1 — kiểm chứng bằng khung đỏ, khớp 100%.
// - JPEG: resvg pixels() -> jpeg-js q85, ~220ms/ảnh, cover 3.4 MB PNG
//   thành 423 KB JPEG, chất lượng không đổi.
// - GIỚI HẠN ẢNH (root cause timeout 2026-11-14, đã tái hiện local):
//   thumbnail RSS có thể là ảnh Getty 6K (6048x4024, 3.7 MB; 6711x4638,
//   1.8 MB). Nhét nguyên cỡ vào Satori -> 1 thẻ render không xong
//   (100% CPU, kill ở 120s và 300s cả trên VM lẫn Lambda; test tối thiểu
//   không ảnh chỉ 369ms). Quy tắc: ảnh >600 KB hoặc WebP -> resize qua
//   images.weserv.nl (w=1080, JPEG q82; khung ảnh trên thẻ chỉ 864x575.6
//   nên 1080 là thừa). Weserv lỗi -> fallback Unsplash. Không bao giờ
//   nhét ảnh >600 KB vào SVG. Kiểm chứng local 14/11: 48/48 thumbnail
//   trong giới hạn, tổng 11s; ảnh 6K -> 1080x719, 138 KB, render thẻ 1.6s.
// - Tổng 8 ảnh ~17-20s (render ~1.5s/ảnh) — vừa trong timeout step
//   mặc định 30s; nếu timeout thì tăng timeout của step trong workflow.
// - PUSH 409 (gặp 14/11, test v443): PUT song song với sha cũ -> 409
//   (file đã bị 1 PUT khác trong batch ghi đè). Đã sửa: đẩy TUẦN TỰ,
//   GET sha ngay trước mỗi PUT, 409 thì GET lại sha rồi PUT lại 1 lần.
// - CHỮ (phát hiện trên ảnh 06.jpg v443): satori-html KHÔNG giải mã
//   entity trong text -> esc() cũ in ra "&quot;" nguyên văn, emoji
//   thành ô vuông (font không có glyph). Đã sửa: decodeEntities +
//   stripEmoji + thay < > bằng ‹ › ở tầng JS, không dùng entity escape.
//
// Tài sản runtime (tải lúc chạy từ GitHub Pages, repo techdailyvn-images):
//   satori-assets/Montserrat-Bold.ttf, NotoSans-Bold.ttf,
//   satori-assets/cover.jpg (JPEG 1080x1920 q82), satori-assets/logo-362.png
// Trả về đúng contract như bước 05 để bước TikTok chỉ cần đổi binding:
//   { dateFolder, files: [{name, path, url, size, title}], imageUrls }
export default defineComponent({
  name: "Render Carousel with Satori + Push to GitHub",
  description:
    "Render 1080x1920 carousel JPEGs with Satori (no HCTI quota) and push to dated folder on GitHub Pages for TikTok PULL_FROM_URL",
  type: "action",
  props: {
    articles: {
      type: "any",
      label: "Articles Array",
      description:
        "Chọn {{steps.send_to_gemini.$return_value.articles}}",
    },
    githubPat: {
      type: "string",
      label: "GitHub Personal Access Token",
      description:
        "Classic PAT với scope repo (tạo tại GitHub Settings → Developer settings → Personal access tokens). Dùng để push file qua Contents API.",
      secret: true,
    },
    repoOwner: {
      type: "string",
      label: "Repo Owner",
      default: "BenjaminHung8405",
    },
    repoName: {
      type: "string",
      label: "Repo Name",
      default: "techdailyvn-images",
    },
    branch: {
      type: "string",
      label: "Branch",
      default: "main",
    },
  },
  async run({ $ }) {
    const articles = this.articles || [];
    if (!articles.length) throw new Error("Không có bài viết để render ảnh.");
    if (!this.githubPat) {
      throw new Error(
        "Thiếu GitHub PAT. Tạo classic token với scope repo rồi điền vào prop githubPat."
      );
    }

    const ASSETS =
      "https://benjaminhung8405.github.io/techdailyvn-images/satori-assets";
    const FALLBACK_IMG =
      "https://images.unsplash.com/photo-1518770660439-4636190af475?w=1080&q=80";
    // Chữ trên thẻ: satori-html KHÔNG giải mã HTML entity trong text
    // (đã kiểm chứng bằng render local 14/11: &quot; &amp; &lt; &gt;
    // đều in ra nguyên văn). Vì vậy: giải mã entity ở tầng JS trước
    // (tiêu đề RSS hay chứa &quot; &amp; ...), bỏ emoji (font không có
    // glyph emoji -> ô vuông), rồi thay < > bằng ‹ › (không dùng entity
    // vì parser không giải mã). Không escape " (để nguyên trong text).
    const decodeEntities = (s) =>
      String(s ?? "")
        .replace(/&#038;/g, "&")
        .replace(/&amp;/g, "&")
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&#x27;/g, "'")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
        .replace(/&#x([0-9a-fA-F]+);/g, (_, h) =>
          String.fromCodePoint(parseInt(h, 16))
        );
    const stripEmoji = (s) =>
      String(s ?? "")
        .replace(/\p{Extended_Pictographic}/gu, "")
        .replace(/[\uFE0F\u200D]/g, "")
        .replace(/\s{2,}/g, " ")
        .trim();
    const cleanText = (s) =>
      stripEmoji(decodeEntities(s))
        .replace(/</g, "‹")
        .replace(/>/g, "›");

    // Tải bytes (axios đã kiểm chứng trong workflow này). Timeout 10s.
    const fetchBytes = async (url) => {
      const bin = await axios($, {
        method: "GET",
        url,
        responseType: "arraybuffer",
        timeout: 10000,
      });
      return Buffer.from(bin);
    };
    const fetchWithType = async (url) => {
      const res = await axios($, {
        method: "GET",
        url,
        responseType: "arraybuffer",
        timeout: 10000,
        returnFullResponse: true,
      });
      const type = res?.headers?.["content-type"] || "";
      return { buf: Buffer.from(res.data), type };
    };

    // 1. Tải tài sản render (font + cover + logo) song song.
    const [montserrat, notoSans, coverJpg, logoPng] = await Promise.all([
      fetchBytes(`${ASSETS}/Montserrat-Bold.ttf`),
      fetchBytes(`${ASSETS}/NotoSans-Bold.ttf`),
      fetchBytes(`${ASSETS}/cover.jpg`),
      fetchBytes(`${ASSETS}/logo-362.png`),
    ]);
    const fonts = [
      { name: "Montserrat", data: montserrat, weight: 700, style: "normal" },
      { name: "Noto Sans", data: notoSans, weight: 700, style: "normal" },
    ];
    const coverUri = "data:image/jpeg;base64," + coverJpg.toString("base64");
    const logoUri = "data:image/png;base64," + logoPng.toString("base64");

    // 2. Thumbnail từng bài: ảnh gốc -> Unsplash JPEG -> không ảnh.
    // resvg chỉ đọc PNG/JPEG/GIF, WebP phải bỏ.
    // GIỚI HẠN: không nhét ảnh >600 KB vào SVG (xem ghi chú đầu file).
    // Ảnh quá to hoặc WebP -> resize/chuyển qua images.weserv.nl
    // (w=1080, JPEG q82); lỗi -> fallback Unsplash.
    const MAX_IMG_BYTES = 600_000;
    const weservUrl = (u) => {
      const clean = u
        .replace(/&#038;/g, "&")
        .replace(/&amp;/g, "&")
        .replace(/^https?:\/\//, "");
      return `https://images.weserv.nl/?url=${encodeURIComponent(clean)}&w=1080&output=jpg&q=82`;
    };
    const thumbDataUri = async (url) => {
      const tryOne = async (u) => {
        if (!u) return null;
        const { buf, type } = await fetchWithType(u);
        const isWebp = /webp/i.test(type) || /\.webp(\?|$)/i.test(u);
        if (!/image\/(jpeg|png|gif|webp)/i.test(type)) return null;
        if (isWebp || buf.length > MAX_IMG_BYTES) {
          try {
            const small = await fetchWithType(weservUrl(u));
            if (
              /image\/jpeg/i.test(small.type) &&
              small.buf.length > 0 &&
              small.buf.length <= MAX_IMG_BYTES
            ) {
              return `data:image/jpeg;base64,${small.buf.toString("base64")}`;
            }
          } catch {
            // Rơi xuống null -> fallback Unsplash ở ngoài.
          }
          return null;
        }
        return `data:${type.split(";")[0]};base64,${buf.toString("base64")}`;
      };
      try {
        return (await tryOne(url)) || (await tryOne(FALLBACK_IMG));
      } catch {
        try {
          return await tryOne(FALLBACK_IMG);
        } catch {
          return null;
        }
      }
    };
    const thumbs = await Promise.all(articles.map((a) => thumbDataUri(a.image)));

    // 3. Render: cover trước (stt 0), rồi từng thẻ tin. Satori -> resvg
    // -> pixels RGBA -> jpeg-js q85 (1080x1920).
    const renderJpeg = async (markup) => {
      const svg = await satori(html(markup), {
        width: 1080,
        height: 1920,
        fonts,
      });
      const rendered = new Resvg(svg, {
        fitTo: { mode: "width", value: 1080 },
      }).render();
      return jpeg.encode(
        { data: rendered.pixels, width: rendered.width, height: rendered.height },
        85
      ).data;
    };

    const today = new Date().toLocaleDateString("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
    });
    const dateStr = `Ngày ${today}`;

    const coverMarkup = `
<div style="width: 1080px; height: 1920px; display: flex; position: relative;">
  <img src="${coverUri}" width="1080" height="1920" style="position: absolute; left: 0; top: 0;" />
  <div style="position: absolute; left: 243.2px; top: 326.2px; width: 593.6px; font-family: 'Montserrat'; font-size: 35px; font-weight: 700; color: #E4E4D5; text-align: center;">${cleanText(dateStr)}</div>
</div>`;

    // CĂN GIỮA TIÊU ĐỀ + MÔ TẢ (sửa 15/11, đã kiểm chứng local):
    // KHÔNG dùng margin: auto hay align-self: center — Satori/Yoga
    // tính khoảng trống của flex item theo chiều rộng ĐẦY ĐỦ của
    // container (1080) thay vì chiều rộng nội dung (1080 - 2x108 = 864),
    // nên khối 750.2px bị đẩy sang phải đúng 108px (bằng padding).
    // Đo trên ảnh thật 14/11: mô tả ở x=276-1019 thay vì 164.9-915.1;
    // render lại local: margin auto -> x=273-1021, align-self center ->
    // y hệt (vẫn lệch). Cách đúng: margin-left tường minh
    // (864 - 750.2) / 2 = 56.9px -> đo được x=165-913, tâm 541 ~ 540.
    const cardMarkup = (article, imgUri) => `
<div style="width: 1080px; height: 1920px; background-color: #ffffff; display: flex; flex-direction: column; padding: 108px; position: relative;">
  <div style="font-family: 'Noto Sans'; font-size: 32px; font-weight: 700; width: 434.3px; text-align: center; margin-bottom: 34px;">Điểm Tin Công Nghệ</div>
  <div style="width: 864px; height: 575.6px; overflow: hidden; background-color: #f3f4f6; margin-bottom: 34px;">
    ${imgUri ? `<img src="${imgUri}" width="864" height="575.6" />` : ""}
  </div>
  <div style="font-family: 'Montserrat'; font-size: 32px; font-weight: 700; line-height: 1.35; text-align: center; width: 750.2px; margin: 0 0 0 56.9px;">${cleanText(article.title)}</div>
  <div style="font-family: 'Montserrat'; font-size: 26px; font-weight: 700; line-height: 1.5; text-align: justify; color: #1a1a1a; width: 750.2px; margin: 34px 0 0 56.9px;">${cleanText(article.description)}</div>
  <img src="${logoUri}" style="position: absolute; left: 610.2px; top: 1734.1px; width: 361.8px; height: 67px;" />
</div>`;

    const jobs = [
      { stt: 0, title: "Ảnh bìa", jpeg: await renderJpeg(coverMarkup) },
    ];
    for (let i = 0; i < articles.length; i++) {
      jobs.push({
        stt: articles[i].stt ?? i + 1,
        title: articles[i].title,
        jpeg: await renderJpeg(cardMarkup(articles[i], thumbs[i])),
      });
    }

    // 4. Đẩy JPEG lên GitHub Pages (thư mục theo ngày).
    const pad = (n) => String(n).padStart(2, "0");
    const now = new Date(
      new Date().toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh" })
    );
    const dateFolder = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(
      now.getDate()
    )}`;
    const baseUrl = `https://${this.repoOwner}.github.io/${this.repoName}`;

    const gh = async (config) =>
      axios($, {
        ...config,
        baseURL: "https://api.github.com",
        headers: {
          ...(config.headers || {}),
          Authorization: `Bearer ${this.githubPat}`,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "techdailyvn-newsbot",
        },
      });

    // 4. Đẩy JPEG lên GitHub Pages (thư mục theo ngày), TUẦN TỰ.
    // Đẩy song song từng gây 409 (PUT với sha cũ vì file đã bị ghi
    // đè bởi 1 PUT khác trong cùng batch). Mỗi file: GET sha mới
    // ngay trước PUT; nếu vẫn 409 thì GET lại sha rồi PUT lại 1 lần.
    const pushed = [];
    for (let i = 0; i < jobs.length; i++) {
      const job = jobs[i];
      const name = `${pad(i + 1)}.jpg`;
      const path = `${dateFolder}/${name}`;
      const putOnce = async (s) =>
        gh({
          method: "PUT",
          url: `/repos/${this.repoOwner}/${this.repoName}/contents/${path}`,
          data: {
            message: `Daily carousel ${dateFolder} ${name} (Satori)`,
            content: job.jpeg.toString("base64"),
            branch: this.branch,
            ...(s ? { sha: s } : {}),
          },
        });
      let sha;
      try {
        const existing = await gh({
          method: "GET",
          url: `/repos/${this.repoOwner}/${this.repoName}/contents/${path}`,
          params: { ref: this.branch },
        });
        sha = existing.sha;
      } catch (e) {
        if (e?.statusCode !== 404 && e?.response?.status !== 404) throw e;
      }
      try {
        await putOnce(sha);
      } catch (e) {
        if (e?.statusCode === 409 || e?.response?.status === 409) {
          const fresh = await gh({
            method: "GET",
            url: `/repos/${this.repoOwner}/${this.repoName}/contents/${path}`,
            params: { ref: this.branch },
          });
          await putOnce(fresh.sha);
        } else throw e;
      }
      pushed.push({
        name,
        path,
        url: `${baseUrl}/${path}`,
        size: job.jpeg.length,
        title: job.title,
      });
    }

    $.export(
      "$summary",
      `🎨 Satori đã render ${pushed.length} ảnh JPEG và đẩy lên GitHub Pages (${dateFolder}).`
    );
    return {
      dateFolder,
      files: pushed,
      imageUrls: pushed.map((f) => f.url),
    };
  },
});
