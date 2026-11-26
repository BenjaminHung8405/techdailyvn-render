// parse-render-args.mjs — argument parsing for render.mjs, extracted verbatim (Task 9).
// Pure: takes argv (what process.argv.slice(2) gives) and returns { date, input, edition }.
// Current behaviour is preserved, quirks included: --date / --input take the next
// value with NO validation, a bare YYYY-MM-DD arg is a date, later args win, and
// no date falls back to today in Asia/Ho_Chi_Minh.
// --edition takes the next value but ONLY sang|trua|chieu are accepted; any other
// value (or no following value) is ignored and leaves the edition unset. Last
// valid --edition wins. When no --edition is given, the edition is derived from
// the current hour in Asia/Ho_Chi_Minh: hour < 11 -> 'sang', < 17 -> 'trua',
// else 'chieu'.
export const EDITIONS = ['sang', 'trua', 'chieu'];

export function editionFromHour(hour) {
  if (hour < 11) return 'sang';
  if (hour < 17) return 'trua';
  return 'chieu';
}

export function parseRenderArgs(argv) {
  let date = null;
  let input = null;
  let edition = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--date' && argv[i + 1]) date = argv[++i];
    else if (argv[i] === '--input' && argv[i + 1]) input = argv[++i];
    else if (argv[i] === '--edition' && argv[i + 1]) {
      const value = argv[++i];
      if (EDITIONS.includes(value)) edition = value;
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(argv[i])) date = argv[i];
  }
  if (!date) {
    // Today in Asia/Ho_Chi_Minh, as YYYY-MM-DD.
    date = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
  }
  if (!edition) {
    // Derived from the current hour in Asia/Ho_Chi_Minh.
    const hour = Number(
      new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Ho_Chi_Minh',
        hour: 'numeric',
        hourCycle: 'h23',
      }).format(new Date())
    );
    edition = editionFromHour(hour);
  }
  return { date, input, edition };
}
