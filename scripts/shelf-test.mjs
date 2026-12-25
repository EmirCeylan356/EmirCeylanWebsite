// node scripts/shelf-test.mjs (Node 22.18+ reads the TypeScript directly)
import assert from 'node:assert/strict';
import { WORDS, settle, insert, read, typedWord } from '../src/scripts/words/shelf.ts';
const W = { E: 58, M: 86, İ: 26, R: 62, C: 66, Y: 62, L: 54, A: 66, N: 70 }, em = 100;
const type = (ch, at, home = false) => ({ ch, w: W[ch], at, x: at, home });
const place = (row, t, x, right = 1000) => { insert(row, t, x, em); settle(row, 0, right); };
const clean = (row, k = 1) => row.every((t, i) => !i || t.x - row[i - 1].x >= ((t.w + row[i - 1].w) / 2) * k - 0.01);

// Every word, dropped sloppily in every rotation of its letters, on a wide row and a phone row.
for (const word of WORDS) for (const right of [1000, 370]) for (let turn = 0; turn < word.length; turn++) {
  const row = [], chars = [...word.replace('I', 'İ')];
  const spots = []; let x = 40; for (const c of chars) { spots.push(x + W[c] / 2); x += W[c]; }
  const order = chars.map((_, i) => (i + turn) % chars.length);
  const on = new Map();
  for (const i of order) {
    // The visitor aims beside the letter it belongs next to; on a full row that letter has moved.
    const l = on.get(i - 1), r = on.get(i + 1), aim = l ? l.x + W[l.ch] / 2 + 4 : r ? r.x - W[r.ch] / 2 - 4 : spots[i] + (i % 2 ? 9 : -9);
    const t = type(chars[i], 0); place(row, t, aim, right); on.set(i, t);
  }
  assert.equal(read(row, em)?.word, word, `${word} ${right} ${turn}: ${row.map((t) => t.ch).join('')}`);
  const total = row.reduce((s, t) => s + t.w, 0);
  assert(clean(row, Math.min(1, right / total)) && row[0].x >= 0 && row.at(-1).x <= right, `${word} overlaps`);
}
// Taking letters away never spells anything by itself, on one line or two.
const name = (s, from = 0) => { let x = from; return [...s].map((c) => { const t = type(c, x + W[c] / 2, true); x += W[c]; return t; }); };
const first = name('EMİR'), all = [...first, ...name('CEYLAN', 232 + 24)];
for (let m = 0; m < 1 << all.length; m++) { const row = all.filter((_, i) => m & (1 << i)).map((t) => ({ ...t })); settle(row, 0, 1000); assert.equal(read(row, em), null); }
// Letters still at home count once a dropped one completes the word: EM + A, İ, L.
const mail = name('EM'); place(mail, type('A', 0), 180); place(mail, type('İ', 0), 235); place(mail, type('L', 0), 270);
assert.equal(read(mail, em)?.word, 'EMAIL');
// A gap means no word.
const gap = []; for (const [c, x] of [['A', 50], ['İ', 250], ['M', 450]]) place(gap, type(c, 0), x);
assert.equal(read(gap, em), null);
// Words inside words: a half-made RAIN, EMAIL or CINEMA never plays AI by itself, and typing waits for the longer one.
const half = (s) => { const row = []; let x = 40; for (const c of s) { row.push(type(c, x + W[c] / 2)); x += W[c]; } return read(row, em)?.word; };
for (const s of ['MAİ', 'AİL', 'AİN', 'RAİ']) assert.equal(half(s), undefined, s); assert.equal(half('MAİL'), 'EMAIL'); assert.equal(typedWord('MAIL').word, 'EMAIL');
// AI between letters that never left home still counts.
{ const row = name('AN'); place(row, type('İ', 0), 66); assert.equal(read(row, em)?.word, 'AI'); }
assert.equal(half('EMAİL'), 'EMAIL'); assert.equal(half('EMAİ'), undefined); assert.equal(half('Aİ'), 'AI'); assert.equal(half('CİN'), 'CIN'); assert.equal(half('CİNEMA'), 'CINEMA');
for (const w of WORDS) { let last = null; for (let n = 1; n <= w.length; n++) { const hit = typedWord(w.slice(0, n)); if (hit && !hit.more) { last = hit.word; assert.equal(n, w.length, `${w} cut short`); } else if (hit) last = hit.word; } assert.equal(last, w); }
console.log('shelf: ok');
