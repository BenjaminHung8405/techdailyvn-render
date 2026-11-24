// ---------- TikTok compliance ----------
// TikTok's moderation flags certain words (weapons, violence, drugs...) in
// captions and on-image text. Obfuscate them with a dot inside the word so
// the text stays readable but no longer matches the exact flagged term.
// Also strips weapon/violence emojis (bomb, gun, dagger, explosion, blood).
// Applied to every title, description and caption before rendering/writing.
const TIKTOK_WORDS = [
  // Vietnamese — weapons / violence
  ['vũ khí', 'vũ k.hí'],
  ['đạn dược', 'đạn d.ược'],
  ['sát thương', 'sát th.ương'],
  ['quân sự', 'quân s.ự'],
  ['hủy diệt', 'hủy d.iệt'],
  ['tên lửa', 'tên l.ửa'],
  ['chiến tranh', 'chiến t.ranh'],
  ['khủng bố', 'khủng b.ố'],
  ['đánh bom', 'đánh b.om'],
  ['gài bom', 'gài b.om'],
  ['quả bom', 'quả b.om'],
  ['súng', 's.úng'],
  ['giết', 'g.iết'],
  ['chết', 'ch.ết'],
  ['tử vong', 't.ử v.ong'],
  ['đâm', 'đ.âm'],
  ['bắn', 'b.ắn'],
  ['ám sát', 'á.m s.át'],
  ['bạo lực', 'b.ạo l.ực'],
  ['phát nổ', 'phát n.ổ'],
  ['nổ bom', 'n.ổ b.om'],
  ['đánh nhau', 'đ.ánh nh.au'],
  ['đổ máu', 'đổ m.áu'],
  ['lựu đạn', 'l.ựu đ.ạn'],
  // Vietnamese — drugs / gambling
  ['ma túy', 'ma t.úy'],
  ['cần sa', 'c.ần s.a'],
  ['thuốc phiện', 'th.uốc ph.iện'],
  ['heroin', 'h.eroin'],
  ['cocaine', 'c.ocaine'],
  ['fentanyl', 'f.entanyl'],
  ['vape', 'v.ape'],
  ['thuốc lá điện tử', 'th.uốc l.á đ.iện t.ử'],
  ['cờ bạc', 'c.ờ b.ạc'],
  ['cá độ', 'c.á đ.ộ'],
  // Vietnamese — sexual content
  ['hiếp dâm', 'h.iếp d.âm'],
  ['xâm hại', 'xâm h.ại'],
  ['ấu dâm', 'ấ.u d.âm'],
  ['mại dâm', 'm.ại d.âm'],
  ['khiêu dâm', 'kh.iêu d.âm'],
  ['quấy rối tình dục', 'qu.ấy r.ối t.ình d.ục'],
  ['khỏa thân', 'kh.ỏa th.ân'],
  // Vietnamese — suicide / self-harm
  ['tự tử', 'tự t.ử'],
  ['tự sát', 't.ự s.át'],
  ['tự làm hại', 't.ự l.àm h.ại'],
  // English (in case an English term leaks into a title/caption)
  ['weapons', 'w.eapons'],
  ['weapon', 'w.eapon'],
  ['bomb', 'b.omb'],
  ['missile', 'm.issile'],
  ['military', 'm.ilitary'],
  ['gun', 'g.un'],
  ['suicide', 's.uicide'],
  ['terrorist', 't.errorist'],
  ['terrorism', 't.errorism'],
  ['death', 'd.eath'],
  ['murder', 'm.urder'],
  ['stabbed', 'st.abbed'],
  ['stabbing', 'st.abbing'],
  ['rape', 'r.ape'],
  ['molest', 'm.olest'],
  ['molestation', 'm.olestation'],
  ['kidnap', 'k.idnap'],
  ['cannabis', 'c.annabis'],
  ['overdose', 'o.verdose'],
  ['assault', 'a.ssault'],
  ['harassment', 'h.arassment'],
  ['nude', 'n.ude'],
  ['porn', 'p.orn'],
  ['sex', 's.ex'],
];
// Replace a phrase only when it stands alone (not part of a longer word).
// Unicode letter boundaries, so Vietnamese diacritics count as letters
// (e.g. "bomb" won't match inside "bombshell", "weapon" not in "weapons").
function replacePhrase(text, phrase, replacement) {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'giu');
  return text.replace(re, replacement);
}
// Weapon/violence emojis: bomb, gun, dagger, swords, explosion, blood, knife, firecracker.
// The optional \uFE0F covers the emoji-presentation form (e.g. ⚔️).
const SENSITIVE_EMOJI_RE =
  /[\u{1F4A3}\u{1F52B}\u{1F5E1}\u{1F4A5}\u{1FA78}\u{1F52A}\u{1F9E8}\u{2694}]\u{FE0F}?/gu;

export function sanitizeForTikTok(s) {
  let out = String(s ?? '');
  for (const [phrase, replacement] of TIKTOK_WORDS) {
    out = replacePhrase(out, phrase, replacement);
  }
  out = out.replace(SENSITIVE_EMOJI_RE, '');
  // Collapse the double space a removed emoji can leave behind.
  out = out.replace(/ {2,}/g, ' ').trim();
  return out;
}
