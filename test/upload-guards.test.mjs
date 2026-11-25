import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UPLOAD = path.join(ROOT, 'upload.mjs');
const DATE = '2030-01-01';
const DEST = 'gdrive:techdailyvn/latest';
// Sanitized PATH for the spawned upload.mjs: the stub dir first, then only
// system dirs. The real rclone (brew, /opt/homebrew/bin) is unreachable.
const SAFE_PATH = (binDir) => `${binDir}:/usr/bin:/bin:/usr/sbin:/sbin`;

const GOOD_STUB = (logFile) => `#!/bin/sh
echo "$@" >> "${logFile}"
exit 0
`;

const FAIL_VERSION_STUB = (logFile) => `#!/bin/sh
echo "$@" >> "${logFile}"
if [ "$1" = "version" ]; then exit 1; fi
exit 0
`;

async function setupTemp({ createSource = true, jpgs = 0, caption = true, stub = 'good' } = {}) {
  const tmp = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'upload-guard-'));
  // Resolve the /var -> /private/var symlink: the spawned upload.mjs
  // reports process.cwd() resolved, so every path below must use it too.
  const realTmp = await fs.promises.realpath(tmp);
  const binDir = path.join(realTmp, 'bin');
  const logFile = path.join(realTmp, 'rclone.log');
  await fs.promises.mkdir(binDir);
  const script = stub === 'fail-version' ? FAIL_VERSION_STUB(logFile) : GOOD_STUB(logFile);
  const stubPath = path.join(binDir, 'rclone');
  await fs.promises.writeFile(stubPath, script, { mode: 0o755 });
  await fs.promises.chmod(stubPath, 0o755);
  assert.ok(fs.existsSync(stubPath), 'stub rclone was not created');
  const sourceDir = path.join(realTmp, 'output', DATE);
  if (createSource) {
    await fs.promises.mkdir(sourceDir, { recursive: true });
    for (let i = 1; i <= jpgs; i++) {
      await fs.promises.writeFile(path.join(sourceDir, `0${i}.jpg`), 'fake-jpeg');
    }
    if (caption) {
      await fs.promises.writeFile(path.join(sourceDir, 'caption.txt'), 'caption');
    }
  }
  return { tmp: realTmp, binDir, logFile, sourceDir };
}

function runUpload(tmp, binDir, logFile, date = DATE) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [UPLOAD, '--date', date], {
      cwd: tmp,
      env: { ...process.env, PATH: SAFE_PATH(binDir), RCLONE_LOG: logFile },
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

function readLog(logFile) {
  return fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf-8') : null;
}

async function cleanup(tmp) {
  await fs.promises.rm(tmp, { recursive: true, force: true });
}

test('guard: missing source dir exits 1 and never calls rclone', async () => {
  const { tmp, binDir, logFile, sourceDir } = await setupTemp({ createSource: false });
  try {
    const { code, stderr } = await runUpload(tmp, binDir, logFile);
    assert.equal(code, 1);
    assert.ok(stderr.includes(sourceDir), `stderr should name the dir: ${stderr}`);
    assert.equal(readLog(logFile), null, 'stub rclone must never be called');
  } finally {
    await cleanup(tmp);
  }
});

test('guard: no .jpg files refuses to sync (would wipe Drive) and never calls rclone', async () => {
  const { tmp, binDir, logFile } = await setupTemp({ jpgs: 0, caption: true });
  try {
    const { code, stderr } = await runUpload(tmp, binDir, logFile);
    assert.equal(code, 1);
    assert.ok(stderr.includes('would wipe Drive'), `stderr should refuse: ${stderr}`);
    assert.equal(readLog(logFile), null, 'stub rclone must never be called');
  } finally {
    await cleanup(tmp);
  }
});

test('guard: 2 jpgs + caption syncs once to the right destination', async () => {
  const { tmp, binDir, logFile, sourceDir } = await setupTemp({ jpgs: 2, caption: true });
  try {
    const { code } = await runUpload(tmp, binDir, logFile);
    assert.equal(code, 0);
    const log = readLog(logFile);
    assert.ok(log !== null, 'stub rclone must have run (log missing)');
    const lines = log.trim().split('\n');
    // version, lsd, then exactly one sync.
    assert.deepEqual(lines, [
      'version',
      'lsd gdrive:',
      `sync ${sourceDir} ${DEST} --progress`,
    ]);
  } finally {
    await cleanup(tmp);
  }
});

test('guard: jpg without caption.txt warns but still syncs', async () => {
  const { tmp, binDir, logFile } = await setupTemp({ jpgs: 1, caption: false });
  try {
    const { code, stderr } = await runUpload(tmp, binDir, logFile);
    assert.equal(code, 0);
    assert.ok(stderr.includes('Warning: no caption.txt'), `stderr should warn: ${stderr}`);
    const log = readLog(logFile);
    assert.ok(log !== null, 'stub rclone must have run (log missing)');
    assert.ok(log.includes('sync '), 'sync must still have run');
  } finally {
    await cleanup(tmp);
  }
});

test('guard: rclone version failing exits 1 with "rclone not found" and never syncs', async () => {
  const { tmp, binDir, logFile } = await setupTemp({ jpgs: 2, caption: true, stub: 'fail-version' });
  try {
    const { code, stderr } = await runUpload(tmp, binDir, logFile);
    assert.equal(code, 1);
    assert.ok(stderr.includes('rclone not found'), `stderr should report rclone: ${stderr}`);
    const log = readLog(logFile);
    assert.ok(log !== null, 'stub rclone must have been reached (log missing)');
    assert.ok(log.includes('version'), 'version must have been attempted');
    assert.ok(!log.includes('sync '), 'sync must never have run');
  } finally {
    await cleanup(tmp);
  }
});
