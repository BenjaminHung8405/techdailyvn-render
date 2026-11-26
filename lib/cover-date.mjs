// cover-date.mjs — cover date string for the carousel cover (01.jpg).
// The cover shows the edition label + date so viewers can tell which of the
// 3 daily editions a post is, e.g. "TIN SÁNG 27/11/2026". The string goes
// straight into coverHtml's dateStr argument (no signature change there).
export const EDITION_LABELS = {
  sang: 'TIN SÁNG',
  trua: 'TIN TRƯA',
  chieu: 'TIN CHIỀU',
};

export function coverDateStr(date, edition) {
  // Unknown / missing edition falls back to the morning edition.
  const label = EDITION_LABELS[edition] ?? EDITION_LABELS.sang;
  const dateStr = new Date(`${date}T00:00:00+07:00`).toLocaleDateString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
  });
  return `${label} ${dateStr}`;
}
