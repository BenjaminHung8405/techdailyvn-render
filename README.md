# techdailyvn-render

Local Node.js renderer for techdailyvn carousel images. It turns one day's news
(a JSON file, written from the Google Sheet) into 1080x1920 JPEG carousel images
in the techdailyvn style (cover + news cards), ready to upload to Google Drive.

Replaces the Pipedream Satori step (which kept timing out at ~5 min and burning
44 credits per failed run) and the HCTI cloud step (free quota exhausted).
Rendering is done by the installed Google Chrome via Playwright — real CSS, so
there is no Satori-style centering bug and emoji render correctly.

## Prerequisites

- Node.js (Homebrew: `/opt/homebrew/bin/node`, v24+)
- Google Chrome at `/Applications/Google Chrome.app`
- rclone (Homebrew: `/opt/homebrew/bin/brew install rclone`)

## Install

```bash
cd /Users/benjaminhung8405/Code/techdailyvn-render
/opt/homebrew/bin/npm install
```

Assets are already in `assets/` (Montserrat-Bold.ttf, NotoSans-Bold.ttf,
begin_page.png, logo-362.png). If any go missing, re-download them:

```bash
curl -o assets/Montserrat-Bold.ttf https://benjaminhung8405.github.io/techdailyvn-images/satori-assets/Montserrat-Bold.ttf
curl -o assets/NotoSans-Bold.ttf https://benjaminhung8405.github.io/techdailyvn-images/satori-assets/NotoSans-Bold.ttf
curl -o assets/logo-362.png https://benjaminhung8405.github.io/techdailyvn-images/satori-assets/logo-362.png
cp reference/begin_page.png assets/begin_page.png
```

## Usage

Render one day (default = today, Asia/Ho_Chi_Minh):

```bash
node render.mjs [--date YYYY-MM-DD] [--input path/to/articles.json]
```

- With `--date 2026-11-18` it reads `articles-2026-11-18.json` if it exists,
  otherwise `articles.json`.
- Output: `output/YYYY-MM-DD/01.jpg` (cover) + `02.jpg` … `NN.jpg` (cards)
  + `caption.txt`.

Upload the day to Google Drive (after the one-time rclone setup below):

```bash
node upload.mjs [--date YYYY-MM-DD]
```

Destination: the `latest` folder inside `techdailyvn` in My Drive
(`gdrive:techdailyvn/latest`). The sync replaces the old files.

## Input format (`articles-<date>.json`)

```json
{
  "date": "2026-11-18",
  "caption": "2-3 sentences, 1-2 hottest events as an open question, max 1 emoji, exactly 5 hashtags starting #techdailyvn.",
  "articles": [
    {
      "stt": 1,
      "title": "…",
      "description": "…",
      "image": "https://… (thumbnail URL)",
      "link": "https://…",
      "time": "07:00:58 18/11/2026"
    }
  ]
}
```

## One-time rclone setup (Google Drive)

Run in the Mac Terminal:

```bash
rclone config
```

- Choose `n` (new remote), name it `gdrive`.
- Choose `Google Drive` as the storage type.
- Leave `client_id` / `client_secret` blank; scope = `1` (full access).
- Leave `root_folder_id` blank; `Use auto config?` = `y` (it opens the browser
  for approval) or `n` (it prints a URL — open it, approve, paste the code back).
- The token is stored in `~/.config/rclone/` (normal location, not in this repo).

## Daily flow

1. Pipedream writes the day's news into the Sheet (07:00, fetch → Gemini → Sheet).
2. The assistant reads the Sheet and writes `articles-YYYY-MM-DD.json`.
3. `node render.mjs --date YYYY-MM-DD` (~15 s for 8 images).
4. `node upload.mjs --date YYYY-MM-DD` → Drive `latest` folder.
5. The user downloads the images from Drive and posts them manually.

## How thumbnails are fetched

For each article image, in order: direct download (browser User-Agent) →
`images.weserv.nl` proxy (recovers images from CDNs that block plain fetches,
e.g. Gizmodo/Engadget) → Unsplash fallback photo. Images are downscaled to max
1080px wide with sharp before rendering. If all three fail, the card gets a
grey placeholder box.

## TikTok compliance (sanitizer)

Before rendering, every title, description and the caption passes through
`sanitizeForTikTok()` in `render.mjs`:

- Sensitive words get a dot inside the word so the text stays readable but no
  longer matches TikTok's exact flagged term: `vũ khí` → `vũ k.hí`,
  `đạn dược` → `đạn d.ược`, `quân sự` → `quân s.ự`, `hủy diệt` → `hủy d.iệt`,
  `chết` → `ch.ết`, `cờ bạc` → `c.ờ b.ạc`, `ấu dâm` → `ấ.u d.âm`,
  `tự sát` → `t.ự s.át`… plus the English equivalents (`weapons` → `w.eapons`,
  `bomb` → `b.omb`, `murder` → `m.urder`, `assault` → `a.ssault`…).
  Groups covered: weapons/violence, death, drugs, gambling, sexual content,
  suicide/self-harm. (Full list: `TIKTOK_WORDS` in `render.mjs`.)
- Weapon/violence emojis are stripped (💣 🔫 🗡️ 💥 🩸 🔪 🧨). Safe emojis
  (🤖 🛡️ 😱 …) are kept.
- Replacements only fire on whole words/phrases (Unicode letter boundaries),
  so `bom tấn` (blockbuster), `bombshell`, `bùng nổ` (viral boom),
  `tấn công mạng` (cyberattack), `drug discovery`, `take a stab at it`,
  `điều tra` and `trẻ em` are NOT touched.
- The render logs every change (`TikTok sanitize (STT n): …`) so it is visible
  what was obfuscated. To add a word, extend `TIKTOK_WORDS` in `render.mjs`.
- **Portrait thumbnails:** if the article image is portrait (taller than wide,
  e.g. a TechCrunch og:image), `prepareThumbnail` pre-crops it to 3:2
  landscape anchored at the top (`sharp` `resize(1080, 720, {fit:'cover',
  position:'top'})`) before embedding — otherwise the card's
  `object-fit: cover` center-crop cuts the subject's face off (seen 19/11 on
  the Nadella card). Landscape images are only downscaled, never cropped.

### Curation rules (not code — apply when writing the daily JSON)

- **Misinformation:** prefer confirmed stories from reputable sources; hedge
  rumors and leaks (`theo báo cáo…`, `được cho là…`) instead of stating them
  as fact. Gemini summaries can hallucinate — check the key facts against the
  source link.
- **Hashtags:** check a hashtag on TikTok before using it. A suppressed
  hashtag (tied to a sensitive topic, controversy or spam) makes the video
  invisible in search and feeds even if the content is fine. Current set
  (#techdailyvn #nvidia #ai #grok #congnghe) is low-risk.
- **Unoriginal content:** the carousel is a curated digest (Vietnamese
  summary + translation + original caption), which is transformative, but
  TikTok still demotes reposted content in the For You feed. Keep the
  summaries genuinely rewritten, not copied verbatim from the source.
- **Logo/watermark:** TikTok's Content Sharing Guidelines (for API uploads)
  ban brand names/logos/watermarks on shared content. We post manually, not
  via the API, so the small techdailyvn logo is normal creator branding — but
  if reach drops, the logo is one of the first things to test removing.
- **AIGC:** our text is AI-assisted (Gemini summaries) but the images are
  real photos, not AI-generated depictions of people/scenes, so no AIGC label
  is required. If an AI-generated image is ever used, label it.

## Notes / lessons

- `page.setContent()` runs on `about:blank`, and Chrome blocks `file://`
  subresources from a non-file page. That is why every image and font is
  inlined as a base64 data URI. Do NOT switch back to `file://` URLs.
- Text is decoded from HTML entities first (the verified decoder from
  `reference/07-satori-render-github.mjs`), then HTML-escaped. Emoji are kept —
  Chrome renders them; Satori did not.
- The render script measures title centering on the first card and prints it:
  title center x must be 540 (±5), description 164.9–915.1. Real Chrome
  centers `margin: auto` correctly; Satori did not (108px right shift).

## Verification

- Sample (3 articles, 2026-11-14): 4 images, all 1080x1920, centering exact.
- Real run 18/11 (7 articles): 8 images, all 1080x1920, centering
  title x=540 / desc 164.9–915.1, emoji render correctly, ~15 s total.
  Engadget + Gizmodo thumbnails recovered via weserv; the two NVIDIA stories
  use the Unsplash fallback (the Sheet has no real thumbnail for them).
- TikTok sanitize 18/11: card 07 (Wired weapons story) re-rendered with
  `vũ k.hí`, `đạn d.ược s.át th.ương`, `quân s.ự`, `hủy d.iệt` and no 💣;
  re-uploaded to Drive (07.jpg 192,888 B). Caption was already clean.
- TikTok sanitize v2 18/11: word list expanded to death/drugs/gambling/
  sexual/suicide groups (23 test cases pass, incl. guards for `bùng nổ`,
  `tấn công mạng`, `drug discovery`, `take a stab at it`).
- Thumbnail rule REVERTED 18/11 (user decision): thumbnails always use the
  article's own image from the Sheet; only the text is sanitized. Card 07
  re-rendered with the Wired missile photo + sanitized text and re-uploaded
  (07.jpg 192,888 B). The neutral-thumbnail substitution is NOT used.
