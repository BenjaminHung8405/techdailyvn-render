import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Golden-master smoke test: render the cover + 2 cards through the real CLI and
// check the output. render.mjs runs main() on import, so it is spawned as a
// child process, never imported.
//
// The fixture is fully self-contained: thumbnails are data: URIs built here
// with sharp, so the run never touches the network (no Sheets, no TikTok,
// no image CDNs). If this test ever starts fetching over HTTP, the fixture is
// wrong — fix the fixture, not the test timeout.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURE = path.join(ROOT, 'test', 'fixtures', 'smoke-articles.json');
// Fixed fake date: can never collide with a real run (today is < 2030) and the
// output directory is deleted in the finally block below.
const SMOKE_DATE = '2030-01-01';
const OUT_DIR = path.join(ROOT, 'output', SMOKE_DATE);
const EXPECTED_FILES = ['01.jpg', '02.jpg', '03.jpg'];

const LONG_TITLE =
  'Trí tuệ nhân tạo Việt Nam bứt phá mạnh mẽ: các kỹ sư trong nước tự phát triển ' +
  'mô hình ngôn ngữ lớn, tối ưu chi phí vận hành và mở rộng ứng dụng cho hàng triệu ' +
  'người dùng trên toàn quốc 🚀✨';

async function writeFixture() {
  // A small, real JPEG (~320x200) so sharp can read valid metadata and the
  // card's <img> renders a real photo without any network request.
  const jpeg = await sharp({
    create: { width: 320, height: 200, channels: 3, background: '#4a6fa5' },
  })
    .jpeg({ quality: 70 })
    .toBuffer();
  const image = `data:image/jpeg;base64,${jpeg.toString('base64')}`;

  const fixture = {
    date: SMOKE_DATE,
    caption: 'Điểm tin công nghệ ngày 01/01/2030 — bản smoke test, không có hashtag mạng xã hội.',
    articles: [
      {
        // Standard slide: plain Vietnamese text.
        description:
          'Apple vừa giới thiệu thế hệ chip mới với hiệu năng cao hơn và mức tiêu thụ điện năng thấp hơn. ' +
          'Sản phẩm dự kiến sẽ có mặt trên thị trường trong vài tháng tới.',
        image,
        link: 'https://example.com/smoke-standard',
        stt: 1,
        time: '07:00:00 01/01/2030',
        title: 'Apple ra mắt chip mới mạnh hơn, tiết kiệm điện hơn',
      },
      {
        // Edge case: diacritics + emoji + a title well over 120 chars.
        description:
          'Một tuần nhiều biến động: hàng loạt ông lớn công nghệ công bố sản phẩm mới, ' +
          'các startup Việt gọi vốn thành công và cộng đồng mã nguồn mở sôi động hơn bao giờ hết. ' +
          'Liệu năm 2030 có phải là năm bản lề của trí tuệ nhân tạo tại Đông Nam Á? 📈🇻🇳',
        image,
        link: 'https://example.com/smoke-edge-case',
        stt: 2,
        time: '07:00:00 01/01/2030',
        title: LONG_TITLE,
      },
    ],
  };

  fs.mkdirSync(path.dirname(FIXTURE), { recursive: true });
  fs.writeFileSync(FIXTURE, JSON.stringify(fixture, null, 2) + '\n', 'utf-8');
  return fixture;
}

function runRender(inputPath) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['render.mjs', '--input', inputPath, '--edition', 'chieu'], {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

test('smoke: renders cover + 2 cards at 1080x1920', { timeout: 60_000 }, async (t) => {
  try {
    const fixture = await writeFixture();
    assert.ok(
      fixture.articles[1].title.length > 120,
      'edge-case title must be longer than 120 characters',
    );

    await t.test('render.mjs --input fixture exits 0', async () => {
      const { code, stdout, stderr } = await runRender(FIXTURE);
      assert.equal(code, 0, `render.mjs exited ${code}\n--- stdout ---\n${stdout}\n--- stderr ---\n${stderr}`);
      assert.ok(
        stdout.includes('Rendering cover (TIN CHIỀU 1/1/2030)'),
        `cover log line missing the edition label\n--- stdout ---\n${stdout}`
      );
    });

    await t.test('writes 01-03.jpg + non-empty caption.txt', async () => {
      for (const name of EXPECTED_FILES) {
        const file = path.join(OUT_DIR, name);
        assert.ok(fs.existsSync(file), `missing ${file}`);
      }
      const caption = fs.readFileSync(path.join(OUT_DIR, 'caption.txt'), 'utf-8');
      assert.ok(caption.trim().length > 0, 'caption.txt is empty');
    });

    await t.test('every JPEG is 1080x1920 jpeg and larger than 10 KB', async () => {
      for (const name of EXPECTED_FILES) {
        const file = path.join(OUT_DIR, name);
        const meta = await sharp(file).metadata();
        const size = fs.statSync(file).size;
        assert.equal(meta.width, 1080, `${name} width`);
        assert.equal(meta.height, 1920, `${name} height`);
        assert.equal(meta.format, 'jpeg', `${name} format`);
        assert.ok(size > 10 * 1024, `${name} is only ${size} bytes`);
      }
    });
  } finally {
    // No artefacts left behind.
    fs.rmSync(OUT_DIR, { recursive: true, force: true });
  }
});
