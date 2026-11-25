// parse-upload-args.mjs — argument parsing for upload.mjs, extracted verbatim (Task 7).
// Pure: takes argv (what process.argv.slice(2) gives) and returns the date string.
// Current behaviour is preserved, quirks included: --date takes the next value
// with NO validation, a bare YYYY-MM-DD arg is a date, later args win, and no
// date falls back to today in Asia/Ho_Chi_Minh.
export function parseUploadArgs(argv) {
  let date = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--date' && argv[i + 1]) date = argv[++i];
    else if (/^\d{4}-\d{2}-\d{2}$/.test(argv[i])) date = argv[i];
  }
  if (!date) {
    date = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
  }
  return date;
}
