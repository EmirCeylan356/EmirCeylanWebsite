// ── Daily chess puzzle ─────────────────────────────────────────────────────
// One puzzle a day, the same for everyone. src/data/chess-puzzles.json is a year of positions
// from the open Lichess puzzle set (CC0) plus three classics. src/data/my-games.json holds
// positions from Emir's own games, written by scripts/import-games.mjs; once it has any, they
// take every second day. Row: [fen, moves, rating, last move, note]; the solver moves first.
import { Chess, type Square } from 'chess.js';
import pool from '../data/chess-puzzles.json';
import mine from '../data/my-games.json';

type Row = [fen: string, moves: string, rating: number, last?: string, note?: string];
const POOL = pool as Row[], MINE = mine as Row[];
const STORE = 'ec-chess'; // { day, streak } of the last daily puzzle solved

// Piece shapes drawn for this site, 45×45.
const SHAPES: Record<string, string> = {
  p: '<circle cx="22.5" cy="14" r="6"/><path d="M19 20h7l4 13H15z"/><path d="M11 33h23v5H11z"/>',
  r: '<path d="M11 8h6v4h3V8h5v4h3V8h6v9l-4 3v12H15V20l-4-3z"/><path d="M9 32h27v6H9z"/>',
  n: '<path d="M14 33c0-8 8-9 8-15l-8 4-4-4 7-9 2-5 4 4c9 1 12 10 12 25z"/><circle cx="21" cy="12.5" r="1.2"/><path d="M10 33h27v5H10z"/>',
  b: '<circle cx="22.5" cy="6.5" r="2.8"/><path d="M22.5 9c6 5 9 9 8 14-.6 4-3 6-3 9h-10c0-3-2.400-5-3-9-1-5 2-9 8-14z"/><path d="M22.500 15v8M18.500 19h8"/><path d="M10 32h25v6H10z"/>',
  q: '<path d="M8 13l6.500 8 2.500-13 5.500 12L28 8l2.500 13 6.500-8-4 19H12z"/><circle cx="8" cy="12" r="2.200"/><circle cx="17" cy="7" r="2.200"/><circle cx="28" cy="7" r="2.200"/><circle cx="37" cy="12" r="2.200"/><path d="M10 32h25v6H10z"/>',
  k: '<path d="M21 3h3v4h4v3h-4v5h-3v-5h-4V7h4z"/><path d="M22.500 15c4-4 13-3 13 4 0 6-5 8-6 13h-14c-1-5-6-7-6-13 0-7 9-8 13-4z"/><path d="M10 32h25v6H10z"/>',
};
const NAMES: Record<string, string> = { p: 'pawn', r: 'rook', n: 'knight', b: 'bishop', q: 'queen', k: 'king' };

const uciOf = (m: { from: string; to: string; promotion?: string }) => m.from + m.to + (m.promotion ?? '');
const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 864e5);
const daily = (day: number): Row => {
  if (!MINE.length) return POOL[day % POOL.length];
  const from = day % 2 ? POOL : MINE;
  return from[(day >> 1) % from.length];
};

export function initChess() {
  const root = document.getElementById('chess-game'), board = document.getElementById('chess-board');
  if (!root || !board) return;
  const $ = (id: string) => document.getElementById(id)!;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const squares = new Map<string, HTMLButtonElement>();

  let row: Row, isDaily = true, game: Chess, line: string[], step = 0, from = '', busy = false, turn = 0, helped = false;
  const say = (t: string) => { $('chess-say').textContent = t; };
  const wait = (ms: number) => new Promise((r) => setTimeout(r, reduced ? 0 : ms));

  // The side to move sits at the bottom.
  function build(black: boolean) {
    squares.clear(); board!.replaceChildren();
    for (let i = 0; i < 8; i++) {
      const el = document.createElement('div'); el.className = 'row'; el.setAttribute('role', 'row');
      for (let j = 0; j < 8; j++) {
        const f = black ? 7 - j : j, r = black ? i + 1 : 8 - i, id = 'abcdefgh'[f] + r, b = document.createElement('button');
        b.type = 'button'; b.className = `sq${(f + r) % 2 ? ' dark' : ''}`; b.dataset.sq = id; b.tabIndex = i === 7 && j === 4 ? 0 : -1;
        b.setAttribute('role', 'gridcell');
        squares.set(id, b); el.append(b);
      }
      board!.append(el);
    }
  }
  const targets = (sq: string) => game.moves({ square: sq as Square, verbose: true }).map((m) => m.to as string);
  function paint() {
    squares.forEach((b, id) => {
      const p = game.get(id as Square);
      b.innerHTML = p ? `<svg viewBox="0 0 45 45" class="${p.color}" aria-hidden="true">${SHAPES[p.type]}</svg>` : '';
      b.setAttribute('aria-label', `${id}${p ? `, ${p.color === 'w' ? 'white' : 'black'} ${NAMES[p.type]}` : ''}`);
      b.classList.remove('from', 'to');
    });
  }
  const mark = (uci: string) => squares.forEach((b, id) => b.classList.toggle('last', !!uci && (id === uci.slice(0, 2) || id === uci.slice(2, 4))));
  function choose(sq: string) {
    from = sq;
    const to = sq ? targets(sq) : [];
    squares.forEach((b, id) => { b.classList.toggle('from', id === sq); b.classList.toggle('to', to.includes(id)); });
  }
  /** Plays a move on the board and in the game; resolves with its notation. */
  async function slide(uci: string): Promise<string> {
    const mv = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    const A = squares.get(mv.from)!, Z = squares.get(mv.to)!, svg = A.querySelector('svg'), mineTurn = turn;
    if (!reduced && svg) {
      const ra = A.getBoundingClientRect(), rz = Z.getBoundingClientRect();
      svg.classList.add('slide');
      svg.style.transform = `translate(${rz.left - ra.left}px, ${rz.top - ra.top}px)`;
      await wait(270);
    }
    if (mineTurn === turn) { paint(); mark(uci); }
    return mv.san;
  }

  const saved = (): { day: number; streak: number } => { try { return JSON.parse(localStorage.getItem(STORE)!) ?? { day: 0, streak: 0 }; } catch { return { day: 0, streak: 0 }; } };
  function solved(san: string) {
    root!.classList.add('is-won');
    let tail = '';
    if (isDaily && !helped) {
      const s = saved(), day = today();
      const streak = s.day === day ? s.streak : s.day === day - 1 ? s.streak + 1 : 1;
      try { localStorage.setItem(STORE, JSON.stringify({ day, streak })); } catch { /* private mode */ }
      tail = streak > 1 ? ` ${streak} days in a row.` : ' Come back tomorrow for the next one.';
    }
    say(`${san} ${game.isCheckmate() ? 'Checkmate.' : 'Solved.'}${tail}`);
  }

  function load(r: Row, asDaily: boolean) {
    row = r; isDaily = asDaily; turn++; busy = false; from = ''; step = 0; helped = false;
    game = new Chess(r[0]); line = r[1].split(' ');
    const black = game.turn() === 'b';
    build(black); paint(); mark(r[3] ?? '');
    root!.classList.remove('is-won', 'is-no');
    $('chess-count').textContent = asDaily ? 'Today’s puzzle' : 'Extra puzzle';
    $('chess-goal').textContent = `${black ? 'Black' : 'White'} to move`;
    $('chess-note').textContent = r[4] || `From the Lichess puzzle set, rated ${r[2]}.`;
    $('chess-today').hidden = asDaily;
    say(asDaily && saved().day === today() ? 'You solved this one today. Have another go.' : 'Find the best move.');
  }

  async function play(uci: string) {
    const mine = turn, want = line[step];
    if (uci !== want) {
      // Any checkmate counts, even when the set lists another one.
      const mates = new Chess(game.fen()); mates.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      if (!mates.isCheckmate()) {
        choose('');
        say('There’s something better. Try again.');
        root!.classList.remove('is-no'); void root!.offsetWidth; root!.classList.add('is-no');
        return;
      }
    }
    busy = true; choose('');
    const san = await slide(uci);
    if (mine !== turn) return; // another puzzle was loaded while the piece was moving
    step++;
    if (step >= line.length || game.isCheckmate()) { solved(san); return; }
    say(`${san} Good.`);
    await wait(450);
    if (mine !== turn) return;
    const reply = await slide(line[step++]);
    if (mine !== turn) return;
    if (step >= line.length) { solved(san); return; }
    busy = false;
    say(`${san} ${reply}. What now?`);
  }
  // shortcut: a pawn always becomes a queen; the importer and the set leave out underpromotions.
  const full = (a: string, z: string) => uciOf(game.moves({ square: a as Square, verbose: true }).find((m) => m.to === z && (!m.promotion || m.promotion === 'q'))!);

  board.addEventListener('click', (e) => {
    const sq = (e.target as Element).closest<HTMLElement>('.sq')?.dataset.sq;
    if (!sq || busy) return;
    if (from && targets(from).includes(sq)) play(full(from, sq));
    else choose(sq !== from && targets(sq).length ? sq : '');
  });
  board.addEventListener('focusin', (e) => { squares.forEach((b) => { b.tabIndex = b === e.target ? 0 : -1; }); });
  board.addEventListener('keydown', (e) => {
    const all = [...squares.values()], i = all.indexOf(e.target as HTMLButtonElement);
    const to = { ArrowUp: i - 8, ArrowDown: i + 8, ArrowLeft: i % 8 ? i - 1 : -1, ArrowRight: i % 8 < 7 ? i + 1 : -1 }[e.key];
    if (i < 0 || to === undefined) return;
    e.preventDefault();
    all[to]?.focus();
  });
  $('chess-hint').addEventListener('click', () => {
    if (busy) return;
    helped = true;
    choose(line[step].slice(0, 2));
    say(`Move the ${NAMES[game.get(from as Square)!.type]} on ${from}.`);
  });
  $('chess-next').addEventListener('click', () => {
    const others = [...MINE, ...POOL].filter((r) => r !== row);
    load(others[Math.floor(Math.random() * others.length)], false);
  });
  $('chess-today').addEventListener('click', () => load(daily(today()), true));
  load(daily(today()), true);
}
