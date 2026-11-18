// upload.mjs — upload a rendered day to Google Drive via the rclone binary.
// Destination: the "latest" folder inside the "techdailyvn" folder in My Drive
// (folder ID 13dPevtjxL1z74n3lEBP_3p_KtOjebKcM, kept here as a reference).
// rclone must be installed (brew install rclone) and the remote "gdrive"
// configured once via `rclone config` (one-time browser OAuth by the user).
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const OUTPUT_DIR = path.join(ROOT, 'output');
const RCLONE_REMOTE = 'gdrive';
const DEST = `${RCLONE_REMOTE}:techdailyvn/latest`;

function parseArgs() {
  const args = process.argv.slice(2);
  let date = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--date' && args[i + 1]) date = args[++i];
    else if (/^\d{4}-\d{2}-\d{2}$/.test(args[i])) date = args[i];
  }
  if (!date) {
    date = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
  }
  return date;
}

function run(cmd) {
  return execSync(cmd, { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] });
}

async function main() {
  const date = parseArgs();
  const sourceDir = path.join(OUTPUT_DIR, date);
  if (!fs.existsSync(sourceDir)) {
    console.error(`Source directory does not exist: ${sourceDir}`);
    console.error(`Run: node render.mjs --date ${date} first.`);
    process.exit(1);
  }
  const files = fs.readdirSync(sourceDir).filter((f) => f.endsWith('.jpg'));
  if (files.length === 0) {
    console.error(`No .jpg files in ${sourceDir} — refusing to sync (would wipe Drive).`);
    process.exit(1);
  }
  if (!fs.existsSync(path.join(sourceDir, 'caption.txt'))) {
    console.warn('Warning: no caption.txt in the source folder.');
  }

  try {
    run('rclone version');
  } catch {
    console.error('rclone not found. Install it first:');
    console.error('  /opt/homebrew/bin/brew install rclone');
    process.exit(1);
  }

  try {
    run(`rclone lsd ${RCLONE_REMOTE}:`);
  } catch {
    console.error('rclone remote "gdrive" is not configured or not authorized.');
    console.error('One-time setup (run in the Mac Terminal):');
    console.error('  rclone config');
    console.error('  - choose "n" (new remote), name it "gdrive"');
    console.error('  - choose "Google Drive" as the storage type');
    console.error('  - leave client_id / client_secret blank, scope = 1 (full access)');
    console.error('  - leave root_folder_id blank, "Use auto config?" = n');
    console.error('  - open the printed URL in the browser, approve, paste the code back');
    process.exit(2);
  }

  console.log(`Uploading ${files.length} images + caption.txt (${date}) to ${DEST}...`);
  try {
    // sync makes Drive match the local folder (old NN.jpg files are removed).
    execSync(`rclone sync "${sourceDir}" "${DEST}" --progress`, { stdio: 'inherit' });
  } catch (e) {
    console.error(`Sync failed: ${e.message}`);
    process.exit(1);
  }
  console.log('Upload complete.');
}

main();
