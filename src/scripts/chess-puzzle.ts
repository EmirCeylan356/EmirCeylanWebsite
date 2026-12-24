// ── Chess puzzles ──────────────────────────────────────────────────────────
// Plays through src/data/chess-puzzles.json. A legal move that does not keep the forced
// mate is refused with a shake; a winning move is played and black answers.
import puzzles from '../data/chess-puzzles.json';

interface Node { board: string; legal: string[]; good: Record<string, { san: string; reply?: { uci: string; san: string }; next?: Node }> }
const PUZZLES = puzzles as unknown as { name: string; note: string; n: number; start: Node }[];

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

export function initChess() {
  const root = document.getElementById('chess'), board = document.getElementById('chess-board');
  if (!root || !board) return;
  const $ = (id: string) => document.getElementById(id)!;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const squares = new Map<string, HTMLButtonElement>();
  for (let r = 8; r >= 1; r--) {
    const row = document.createElement('div'); row.className = 'row'; row.setAttribute('role', 'row');
    for (let f = 0; f < 8; f++) {
      const id = 'abcdefgh'[f] + r, b = document.createElement('button');
      b.type = 'button'; b.className = `sq${(f + r) % 2 ? ' dark' : ''}`; b.dataset.sq = id; b.tabIndex = -1;
      b.setAttribute('role', 'gridcell');
      squares.set(id, b); row.append(b);
    }
    board.append(row);
  }
  squares.get('e1')!.tabIndex = 0;

  let at = 0, node: Node, pieces = new Map<string, string>(), from = '', busy = false, turn = 0;
  const say = (t: string) => { $('chess-say').textContent = t; };

  const parse = (fen: string) => {
    const m = new Map<string, string>();
    fen.split('/').forEach((row, i) => {
      let f = 0;
      for (const ch of row) { if (/\d/.test(ch)) f += Number(ch); else m.set('abcdefgh'[f++] + (8 - i), ch); }
    });
    return m;
  };
  const targets = (sq: string) => node.legal.filter((m) => m.startsWith(sq)).map((m) => m.slice(2, 4));
  function paint() {
    squares.forEach((b, id) => {
      const p = pieces.get(id);
      b.innerHTML = p ? `<svg viewBox="0 0 45 45" class="${p === p.toUpperCase() ? 'w' : 'b'}" aria-hidden="true">${SHAPES[p.toLowerCase()]}</svg>` : '';
      b.setAttribute('aria-label', `${id}${p ? `, ${p === p.toUpperCase() ? 'white' : 'black'} ${NAMES[p.toLowerCase()]}` : ''}`);
      b.classList.remove('from', 'to');
    });
  }
  function choose(sq: string) {
    from = sq;
    squares.forEach((b, id) => {
      b.classList.toggle('from', id === sq);
      b.classList.toggle('to', !!sq && targets(sq).includes(id));
    });
  }
  function slide(uci: string): Promise<void> {
    const a = uci.slice(0, 2), z = uci.slice(2, 4), A = squares.get(a)!, Z = squares.get(z)!;
    const done = () => { pieces.set(z, pieces.get(a)!); pieces.delete(a); paint(); squares.forEach((b, id) => b.classList.toggle('last', id === a || id === z)); };
    const svg = A.querySelector('svg');
    if (reduced || !svg) { done(); return Promise.resolve(); }
    const ra = A.getBoundingClientRect(), rz = Z.getBoundingClientRect();
    svg.classList.add('slide');
    svg.style.transform = `translate(${rz.left - ra.left}px, ${rz.top - ra.top}px)`;
    return new Promise((ok) => setTimeout(() => { done(); ok(); }, 270));
  }
  function load(i: number) {
    at = i; turn++; busy = false; from = '';
    const p = PUZZLES[i];
    node = p.start; pieces = parse(node.board); paint();
    squares.forEach((b) => b.classList.remove('last'));
    root!.classList.remove('is-won', 'is-no');
    $('chess-count').textContent = `Puzzle ${i + 1} / ${PUZZLES.length}`;
    $('chess-goal').textContent = `White mates in ${p.n}`;
    $('chess-note').textContent = `${p.name}. ${p.note}`;
    say('Your move.');
  }
  async function play(uci: string) {
    const win = node.good[uci], mine = turn;
    if (!win) {
      choose('');
      say('Legal, but the king gets away. Try again.');
      root!.classList.remove('is-no'); void root!.offsetWidth; root!.classList.add('is-no');
      return;
    }
    busy = true; choose('');
    await slide(uci);
    if (mine !== turn) return; // reset or next pressed while the piece was moving
    if (!win.reply || !win.next) { root!.classList.add('is-won'); say(`${win.san} Checkmate.`); return; }
    say(`${win.san} Good. Black has to answer.`);
    await new Promise((r) => setTimeout(r, reduced ? 0 : 520));
    if (mine !== turn) return;
    await slide(win.reply.uci);
    if (mine !== turn) return;
    node = win.next; busy = false;
    say(`${win.san} ${win.reply.san}. Finish it.`);
  }

  board.addEventListener('click', (e) => {
    const sq = (e.target as Element).closest<HTMLElement>('.sq')?.dataset.sq;
    if (!sq || busy) return;
    if (from && targets(from).includes(sq)) play(from + sq);
    else choose(sq !== from && targets(sq).length ? sq : '');
  });
  board.addEventListener('focusin', (e) => { squares.forEach((b) => { b.tabIndex = b === e.target ? 0 : -1; }); });
  board.addEventListener('keydown', (e) => {
    const sq = (e.target as HTMLElement).dataset.sq, step: Record<string, [number, number]> = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    const d = step[e.key];
    if (!sq || !d) return;
    e.preventDefault();
    squares.get(String.fromCharCode(sq.charCodeAt(0) + d[0]) + (Number(sq[1]) + d[1]))?.focus();
  });
  $('chess-reset').addEventListener('click', () => load(at));
  $('chess-next').addEventListener('click', () => load((at + 1) % PUZZLES.length));
  load(0);
}
