// ── The shelf: pure functions, no DOM ──────────────────────────────────────
// Letters on a row behave like movable type: each keeps its own width, neighbours make room
// with the least movement, and letters that touch read as a word. Test: scripts/shelf-test.mjs
// Plain A to Z: they are also the names of the scene and sound files.
export const WORDS = ['AIM', 'ICE', 'EMAIL', 'CLEAR', 'ALIEN', 'MINE', 'RAIN', 'CINEMA', 'ANIME', 'CRANE', 'REALM', 'ACE', 'AI', 'ELMA', 'MILYAR', 'CIN'] as const;
export type Word = (typeof WORDS)[number];
/** The Turkish words, as they are written. */
export const TURKISH: Partial<Record<Word, string>> = { ELMA: 'ELMA', MILYAR: 'MİLYAR', CIN: 'CİN' };
/** Part of a longer word (AI in RAIN, CIN in CINEMA): someone who has it may not be finished. */
export const partial = (word: Word) => WORDS.some((w) => w !== word && w.includes(word));
/** The word just typed, and whether the next key could make it a longer one. */
export function typedWord(typed: string): { word: Word; more: boolean } | null {
  const word = WORDS.filter((w) => typed.endsWith(w)).sort((a, b) => b.length - a.length)[0];
  if (!word) return null;
  const more = WORDS.some((w) => { for (let n = word.length; n < w.length; n++) if (typed.endsWith(w.slice(0, n))) return true; return false; });
  return { word, more };
}

/** A letter standing on a row. `at` is where its centre wants to be, `x` where it ends up. */
export interface Type { ch: string; w: number; at: number; x: number; home: boolean }

/** Give every letter its place: order kept, no overlaps, as close to `at` as possible (isotonic regression). */
export function settle(row: Type[], left: number, right: number) {
  const total = row.reduce((s, t) => s + t.w, 0);
  const squeeze = Math.min(1, (right - left) / total); // six wide letters on a small phone stand closer
  const off: number[] = [];
  let run = 0;
  for (const t of row) { off.push(run + (t.w * squeeze) / 2); run += t.w * squeeze; }
  const pools: { sum: number; n: number }[] = [];
  row.forEach((t, i) => {
    pools.push({ sum: t.at - off[i], n: 1 });
    while (pools.length > 1 && pools[pools.length - 2].sum / pools[pools.length - 2].n > pools[pools.length - 1].sum / pools[pools.length - 1].n) {
      const b = pools.pop()!, a = pools[pools.length - 1];
      a.sum += b.sum; a.n += b.n;
    }
  });
  let i = 0;
  for (const p of pools) for (let k = 0; k < p.n; k++, i++) row[i].x = Math.max(left, Math.min(right - run, p.sum / p.n)) + off[i];
}

/** Put `t` on the row where it was dropped. Close to a neighbour, it moves up against it. */
export function insert(row: Type[], t: Type, x: number, em: number) {
  let i = row.findIndex((o) => o.x > x);
  if (i < 0) i = row.length;
  t.at = x;
  const l = row[i - 1], r = row[i], near = em * 0.5;
  const gapL = l ? x - t.w / 2 - (l.x + l.w / 2) : Infinity, gapR = r ? r.x - r.w / 2 - (x + t.w / 2) : Infinity;
  if (Math.min(gapL, gapR) < near) t.at = gapL <= gapR ? l.x + (l.w + t.w) / 2 : r.x - (r.w + t.w) / 2;
  row.splice(i, 0, t);
}

/** The longest known word standing on the row, as indexes. At least one letter must have been put there by hand. */
export function read(row: Type[], em: number): { word: Word; from: number } | null {
  // The Turkish İ in the name counts as I.
  const text = row.map((t, i) => (i && t.x - t.w / 2 - (row[i - 1].x + row[i - 1].w / 2) > em * 0.34 ? ' ' : '') + (t.ch === 'İ' ? 'I' : t.ch));
  let best: { word: Word; from: number } | null = null;
  for (const word of WORDS) for (let i = 0; i + word.length <= row.length; i++) {
    if (text.slice(i, i + word.length).join('').trimStart() !== word || (best && best.word.length >= word.length)) continue;
    // "RAI" is RAIN with a letter to go, not AI.
    const upTo = text.slice(0, i + word.length).join('').split(' ').pop()!;
    if (WORDS.some((w) => { for (let n = word.length + 1; n < w.length; n++) if (upTo.endsWith(w.slice(0, n)) && w.slice(0, n).endsWith(word)) return true; return false; })) continue;
    if (row.slice(i, i + word.length).some((t) => !t.home)) best = { word, from: i };
  }
  return best;
}
