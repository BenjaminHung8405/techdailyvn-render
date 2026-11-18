# Brief — Build the local techdailyvn carousel renderer (Mac)

## Goal
Build a local Node.js renderer at `/Users/benjaminhung8405/Code/techdailyvn-render/`
that turns one day's news (a JSON file) into 1080x1920 JPEG carousel images in the
techdailyvn style (cover + news cards), saved locally and uploaded to Google Drive.

Background: the daily pipeline now stops at the Google Sheet (Pipedream:
fetch RSS -> Gemini -> Sheet). Image rendering moved OFF Pipedream onto this Mac
because Satori kept timing out there (~5 min, 44 credits per failed run) and
HCTI's free quota is exhausted. A real browser renderer is wanted: faithful
HTML/CSS, no Satori layout quirks.

## Location and scope
- Work ONLY inside `/Users/benjaminhung8405/Code/techdailyvn-render/`.
- Do not touch any other project. Do not store secrets/tokens in project files.
- You may `git init` this project (local repo, no remote) so changes are trackable.
- Reference files already on disk in `reference/` — READ THEM FIRST:
  - `reference/03-generate_carousel_images.mjs` — the HCTI HTML/CSS template.
    This is the AUTHORITATIVE layout (Canva measurements). Reuse its HTML/CSS
    structure and numbers exactly.
  - `reference/07-satori-render-github.mjs` — reference ONLY for data cleaning
    (decodeEntities, image-size rules) and the caption format. Do NOT copy the
    Satori rendering or the GitHub push.
  - `reference/logo_200.svg`, `reference/logo_200_cropped.svg`,
    `reference/begin_page.png` (cover background, 1024x1980).

## Layout (from the HCTI template — do not redesign)
- Canvas 1080x1920, white background, margins 108px, gaps 34px.
- Eyebrow "Điểm Tin Công Nghệ": Noto Sans 32 Bold, top-left.
- Photo: 864 x 575.6 (~3:2, object-fit cover).
- Title: Montserrat 32 Bold, CENTERED, width 750.2.
- Description: Montserrat 26 Bold, JUSTIFIED, width 750.2.
- Logo bottom-right: 361.8 x 77.9 (X=610.2, Y=1734.1).
- Cover (01.jpg): data-center background image + date text, Montserrat 35 Bold,
  centered, color #E4E4D5 (date box X=243.2, Y=326.2, W=593.6).

## Rendering engine
- Use Playwright (or puppeteer-core) with the ALREADY-INSTALLED Google Chrome
  on this Mac (`/Applications/Google Chrome.app`, via `channel: 'chrome'` or
  `executablePath`). Do NOT download Chromium (`npx playwright install chromium`
  is forbidden — no 150 MB download).
- Node is at `/opt/homebrew/bin/node` (v24), npm at `/opt/homebrew/bin/npm`.
  Use them (prefix PATH or absolute paths) — plain `node`/`npm` are not on the
  non-interactive PATH.
- Screenshot each card at exactly 1080x1920 as JPEG quality 85.

## Input
- `articles.json`: `{ "date": "YYYY-MM-DD", "caption": "...", "articles": [
  { "stt": 1, "title": "...", "description": "...", "image": "https://...",
    "link": "https://...", "time": "..." } ] }`.
- The `date` is shown on the cover. The `caption` is written to `caption.txt`.
- Create a SAMPLE `articles.json` with 3 real Vietnamese articles for testing
  (use these real 14/11 stories: FAA ground stop stranding flights; Jensen
  Huang leaving Nvidia; Google Gemini wanting to "look at" your wallet).
  Thumbnails in the sample: use the Unsplash fallback
  `https://images.unsplash.com/photo-1518770660439-4636190af475?w=1080&q=80`.

## Image handling
- Download each article thumbnail; downscale to max 1080px wide (install `sharp`
  — it has arm64 prebuilds) so renders stay fast.
- If a thumbnail fails or takes >10s, fall back to the Unsplash URL above.
- Chrome renders WebP natively — no special-casing needed for WebP.
- Fonts: download `Montserrat-Bold.ttf` and `NotoSans-Bold.ttf` from
  `https://benjaminhung8405.github.io/techdailyvn-images/satori-assets/`
  (OFL-licensed) into `assets/` and use them via `@font-face` (local file URL).
- Cover background: use `reference/begin_page.png` (copy to `assets/`).
  It is 1024x1980, so render it with `object-fit: cover` to fill 1080x1920.

## Text cleaning
- Decode HTML entities in title/description BEFORE rendering
  (`&#038;` `&amp;` `&quot;` `&#39;` `&lt;` `&gt;` plus numeric/hex entities).
- Replace literal `<` with `‹` and `>` with `›` after decoding (avoid HTML
  injection). Do NOT strip emoji — Chrome renders them.

## Output
- `output/YYYY-MM-DD/01.jpg` (cover), `02.jpg` ... `NN.jpg` (cards),
  plus `caption.txt` in the same folder.
- Filenames are exactly `01.jpg`, `02.jpg`, ... (two digits, 1-based, cover first).

## Drive upload
- Install rclone: `/opt/homebrew/bin/brew install rclone` (brew is at
  `/opt/homebrew/bin/brew`).
- Provide an upload script (`upload.sh` or a node script) that copies
  `output/YYYY-MM-DD/` into the Google Drive folder "latest"
  (folder ID `13dPevtjxL1z74n3lEBP_3p_KtOjebKcM`) via an rclone remote
  named `gdrive`, replacing old files (same behaviour as the old Pipedream
  Drive step: delete old `NN.jpg` + `caption.txt` first, then upload).
- The rclone Google Drive OAuth needs a ONE-TIME browser authorization by the
  user. Do NOT fake or bypass it. Install rclone and prepare everything; then
  try the config ONLY if it can complete non-interactively. Otherwise STOP at
  that step and report the EXACT command the user must run once and what it
  will ask (open the auth URL in the browser, approve, paste the code back).
- Do not put any credential in the project. The rclone config belongs in the
  user's `~/.config/rclone/` (normal location).

## README
Write `README.md` in the project: install steps, how to run
(`node render.mjs --date YYYY-MM-DD`, default = today), the `articles.json`
format, the one-time rclone setup, and the daily flow.

## Verification — do all of these and report the evidence
1. `node --check` on every `.mjs` file.
2. Run the renderer on the sample `articles.json`; report the output file list
   with sizes and confirm each image is EXACTLY 1080x1920.
3. Verify text centering NUMERICALLY: with Playwright, measure a rendered
   card's title element bounding box and confirm its center x is 540 +/- 5px
   and the description block's left edge is ~165px. (A Satori layout bug
   shifted text right by 108px — prove the real browser does not have it.)
4. Report: project file list, render output list (paths, sizes, dimensions),
   the centering measurements, and the rclone status — either "upload works"
   or "blocked on one-time OAuth" with the exact next step for the user.
5. If anything fails, report the exact error and what you tried — do not claim
   success without the evidence above.
