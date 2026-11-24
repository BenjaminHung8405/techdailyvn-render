// Input contract for the article JSON handed to render.mjs.
// Pure: no fs, no process, no console — the caller decides what to do with
// the error list. Empty array = valid.
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
// Whitespace-only is empty; the value itself is never trimmed or mutated.
const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;
const isLeapYear = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
// Explicit table + leap rule instead of Date(), which rolls 2031-02-30 over to Mar 2.
const isCalendarDate = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  if (m < 1 || m > 12) return false;
  const max = m === 2 && isLeapYear(y) ? 29 : DAYS_IN_MONTH[m - 1];
  return d >= 1 && d <= max;
};

export function validateInput(data) {
  if (!isObject(data)) {
    return ['input: must be a JSON object with {date, caption, articles[]}'];
  }

  const errors = [];

  if (data.date === undefined) errors.push('date: required');
  else if (typeof data.date !== 'string' || !ISO_DATE_RE.test(data.date)) {
    errors.push('date: must be a string in YYYY-MM-DD format');
  } else if (!isCalendarDate(data.date)) {
    errors.push('date: must be a valid calendar date (YYYY-MM-DD)');
  }

  if (data.caption === undefined) errors.push('caption: required');
  else if (typeof data.caption !== 'string') errors.push('caption: must be a string');

  if (!Array.isArray(data.articles)) {
    errors.push('articles: must be a non-empty array');
  } else if (data.articles.length === 0) {
    errors.push('articles: must be a non-empty array');
  } else {
    data.articles.forEach((a, i) => {
      const at = `articles[${i}]`;
      if (!isObject(a)) {
        errors.push(`${at}: must be an object`);
        return;
      }
      if (a.stt === undefined) errors.push(`${at}.stt: required`);
      else if (typeof a.stt !== 'number' && !isNonEmptyString(a.stt)) {
        errors.push(`${at}.stt: must be a number or non-empty string`);
      }
      if (a.title === undefined) errors.push(`${at}.title: required`);
      else if (!isNonEmptyString(a.title)) {
        errors.push(`${at}.title: must be a non-empty string`);
      }
      if (a.description === undefined) errors.push(`${at}.description: required`);
      else if (typeof a.description !== 'string') {
        errors.push(`${at}.description: must be a string`);
      }
      if (a.image === undefined) errors.push(`${at}.image: required`);
      else if (!isNonEmptyString(a.image)) {
        errors.push(`${at}.image: must be a non-empty string`);
      }
      if (a.link === undefined) errors.push(`${at}.link: required`);
      else if (!isNonEmptyString(a.link)) {
        errors.push(`${at}.link: must be a non-empty string`);
      }
      if (a.time === undefined) errors.push(`${at}.time: required`);
      else if (!isNonEmptyString(a.time)) {
        errors.push(`${at}.time: must be a non-empty string`);
      }
    });
  }

  return errors;
}
