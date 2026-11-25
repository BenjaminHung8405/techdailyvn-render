// parse-render-args.mjs — argument parsing for render.mjs, extracted verbatim (Task 9).
// Pure: takes argv (what process.argv.slice(2) gives) and returns { date, input }.
// Current behaviour is preserved, quirks included: --date / --input take the next
// value with NO validation, a bare YYYY-MM-DD arg is a date, later args win, and
// no date falls back to today in Asia/Ho_Chi_Minh.
export function parseRenderArgs(argv) {
  let date = null;
  let input = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--date' && argv[i + 1]) date = argv[++i];
    else if (argv[i] === '--input' && argv[i + 1]) input = argv[++i];
    else if (/^\d{4}-\d{2}-\d{2}$/.test(argv[i])) date = argv[i];
  }
  if (!date) {
    // Today in Asia/Ho_Chi_Minh, as YYYY-MM-DD.
    date = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
  }
  return { date, input };
}
