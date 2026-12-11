/**
 * Tajweed markup from the Quran Foundation (text_uthmani_tajweed) as plain [text, rule] pieces,
 * so the reader never renders API HTML. Unknown tags are dropped and their text kept.
 */
export type TajweedPiece = [text: string] | [text: string, rule: Rule];

/** The rule groups the reader colours, in the order the key lists them. */
export const RULES = ['silent', 'madd2', 'madd246', 'madd45', 'madd6', 'ghunnah', 'qalqalah', 'ikhfa', 'idgham', 'idghamNoGhunnah', 'iqlab'] as const;
export type Rule = (typeof RULES)[number];

const CLASS_TO_RULE: Record<string, Rule> = {
  ham_wasl: 'silent', slnt: 'silent', laam_shamsiyah: 'silent',
  madda_normal: 'madd2',
  madda_permissible: 'madd246',
  madda_obligatory: 'madd45', madda_obligatory_mottasel: 'madd45', madda_obligatory_monfasel: 'madd45',
  madda_necessary: 'madd6',
  ghunnah: 'ghunnah',
  qalaqah: 'qalqalah',
  ikhafa: 'ikhfa', ikhafa_shafawi: 'ikhfa',
  idgham_ghunnah: 'idgham', idgham_shafawi: 'idgham',
  idgham_wo_ghunnah: 'idghamNoGhunnah', idgham_mutajanisayn: 'idghamNoGhunnah', idgham_mutaqaribayn: 'idghamNoGhunnah',
  iqlab: 'iqlab',
};

export function tajweedPieces(html: string | undefined | null): TajweedPiece[] | undefined {
  if (!html) return undefined;
  // Match the QPC spelling the KFGQPC font is drawn for. QF's Uthmani text writes a tatweel
  // before the small alef (ـٰ) where the QPC text has none, and the font shows it as a gap.
  // It also writes the small alef over a letter as U+0672 and the alef maksura before it as a
  // dotless beh (U+066E); the QPC text has U+0670 and U+0649, which the font draws properly.
  const src = html.replace(/<span class=["']?end["']?>.*?<\/span>/g, '')
    .replace(/\u0640(?=(?:<[^>]*>)*\u0670)/g, '')
    .replace(/\u0672/g, '\u0670')
    .replace(/\u066E/g, '\u0649')
    .trimEnd();
  const out: TajweedPiece[] = [];
  const push = (text: string, rule?: Rule) => {
    if (!text) return;
    const last = out[out.length - 1];
    if (last && last[1] === rule) last[0] += text;
    else out.push(rule ? [text, rule] : [text]);
  };
  const re = /<(?:tajweed|rule) class=["']?([a-z_]+)["']?>([^<]*)<\/(?:tajweed|rule)>|([^<]+)|<[^>]*>/g;
  for (const m of src.matchAll(re)) {
    if (m[1] !== undefined) push(m[2], CLASS_TO_RULE[m[1]]);
    else if (m[3] !== undefined) push(m[3]);
  }
  // A rule that covers only marks (a madd sign over a letter) can't be seen: browsers paint marks
  // in their letter's colour. Colour the letter that carries them as well.
  for (let i = 1; i < out.length; i++) {
    const [text, rule] = out[i];
    if (!rule || !/^\p{M}+$/u.test(text) || out[i - 1][1]) continue;
    const m = /\P{M}\p{M}*$/u.exec(out[i - 1][0]);
    if (!m) continue;
    out[i] = [m[0] + text, rule];
    out[i - 1] = [out[i - 1][0].slice(0, m.index)];
  }
  const kept = out.filter(([t]) => t);
  return kept.length ? kept : undefined;
}
