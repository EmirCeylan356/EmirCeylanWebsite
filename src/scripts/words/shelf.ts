// ── The shelf: pure functions, no DOM ──────────────────────────────────────
// Letters on a row behave like movable type: each keeps its own width, neighbours make room
// with the least movement, and letters that touch read as a word. Test: scripts/shelf-test.mjs
// Plain A to Z: they are also the names of the scene and sound files.
export const WORDS = ['AIM', 'ICE', 'EMAIL', 'CLEAR', 'ALIEN', 'MINE', 'RAIN', 'CINEMA', 'ANIME', 'CRANE', 'REALM', 'ACE', 'AI', 'ELMA', 'MILYAR', 'CIN', 'ML', 'YAN', 'YEL'] as const;
export type Word = (typeof WORDS)[number];
/** The Turkish words, as they are written. */
export const TURKISH: Partial<Record<Word, string>> = { ELMA: 'ELMA', MILYAR: 'MİLYAR', CIN: 'CİN', YAN: 'YAN', YEL: 'YEL' };
/** Every spelling that plays something; MAIL sends the EMAIL scene. */
const SPELLINGS: [string, Word][] = [...WORDS.map((w): [string, Word] => [w, w]), ['MAIL', 'EMAIL']];
/** Part of a longer word (AI in RAIN, CIN in CINEMA): someone who has it may not be finished. */
export const partial = (text: string) => SPELLINGS.some(([s]) => s !== text && s.includes(text));
/** The word just typed, and whether the next key could make it a longer one. */
export function typedWord(typed: string): { word: Word; more: boolean } | null {
  const hit = SPELLINGS.filter(([s]) => typed.endsWith(s)).sort((a, b) => b[0].length - a[0].length)[0];
  if (!hit) return null;
  const [text, word] = hit, more = SPELLINGS.some(([s]) => { for (let n = text.length; n < s.length; n++) if (typed.endsWith(s.slice(0, n))) return true; return false; });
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
export function read(row: Type[], em: number): { word: Word; text: string; from: number } | null {
  // The Turkish İ in the name counts as I.
  const chars = row.map((t, i) => (i && t.x - t.w / 2 - (row[i - 1].x + row[i - 1].w / 2) > em * 0.34 ? ' ' : '') + (t.ch === 'İ' ? 'I' : t.ch));
  let best: { word: Word; text: string; from: number } | null = null;
  for (const [text, word] of SPELLINGS) for (let i = 0; i + text.length <= row.length; i++) {
    const end = i + text.length;
    if (chars.slice(i, end).join('').trimStart() !== text || (best && best.text.length >= text.length)) continue;
    // "RAI", "MAI" and "AIL" are longer words with a letter to go, not AI. Letters after it only count if put there by hand.
    let l = i, r = end; while (l > 0 && !chars[l].startsWith(' ')) l--;
    while (r < row.length && !row[r].home && !chars[r].startsWith(' ')) r++;
    const run = chars.slice(l, r).join('').trimStart(), at = i - l;
    if (SPELLINGS.some(([s]) => { for (let a = 0; a <= at; a++) for (let z = at + text.length; z <= run.length; z++) if (z - a > text.length && z - a < s.length && s.includes(run.slice(a, z))) return true; return false; })) continue;
    if (row.slice(i, end).some((t) => !t.home)) best = { word, text, from: i };
  }
  return best;
}
