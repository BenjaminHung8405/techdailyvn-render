// Input contract for the article JSON handed to render.mjs.
// Pure: no fs, no process, no console — the caller decides what to do with
// the error list. Empty array = valid.
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNonEmptyString = (v) => typeof v === 'string' && v.length > 0;

export function validateInput(data) {
  if (!isObject(data)) {
    return ['input: must be a JSON object with {date, caption, articles[]}'];
  }

  const errors = [];

  if (data.date === undefined) errors.push('date: required');
  else if (typeof data.date !== 'string' || !ISO_DATE_RE.test(data.date)) {
    errors.push('date: must be a string in YYYY-MM-DD format');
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
      else if (typeof a.stt !== 'number' && typeof a.stt !== 'string') {
        errors.push(`${at}.stt: must be a number or string`);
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
