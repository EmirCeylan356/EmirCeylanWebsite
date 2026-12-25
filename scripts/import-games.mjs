// Turns Emir's own games into puzzles for /hobbies. Run by hand, then commit the JSON:
//
//   npm i --no-save stockfish
//   node scripts/import-games.mjs --lichess NAME --chesscom NAME[,NAME] [--max 200] [--out file.json]
//   npm ci   (npm i --no-save can shift other packages; this puts them back)
//
// Both sites publish finished games, so usernames are enough. A puzzle is a moment where the
// opponent slipped and one move was clearly best, whether or not Emir found it. The output
// (src/data/my-games.json) holds positions and moves only: no opponents, dates or links.
import fs from 'node:fs';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Chess } from 'chess.js';

const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };
const MAX = Number(arg('max', 200)), OUT = arg('out', fileURLToPath(new URL('../src/data/my-games.json', import.meta.url)));
const ENGINE = fileURLToPath(new URL('../node_modules/stockfish/bin/stockfish-19-lite-single.js', import.meta.url));
const SCAN = 10, CHECK = 16, MAX_MOVES = 4; // search depths; solver moves per puzzle

const get = async (url, accept) => {
  const res = await fetch(url, { headers: { Accept: accept } });
  if (!res.ok) throw new Error(`${url.split('?')[0]} answered ${res.status}`);
  return res;
};
async function lichess(user) {
  const url = `https://lichess.org/api/games/user/${encodeURIComponent(user)}?max=${MAX}&perfType=blitz,rapid,classical&clocks=false&evals=false&opening=false`;
  const text = await (await get(url, 'application/x-ndjson')).text();
  return text.split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((g) => g.variant === 'standard' && g.moves)
    .map((g) => ({ me: g.players.white.user?.id === user.toLowerCase() ? 'w' : 'b', moves: g.moves.split(' ') }));
}
async function chesscom(user) {
  const { archives } = await (await get(`https://api.chess.com/pub/player/${encodeURIComponent(user.toLowerCase())}/games/archives`, 'application/json')).json();
  const out = [];
  for (const month of archives.reverse()) { // newest first, one request at a time as their API asks
    if (out.length >= MAX) break;
    const { games } = await (await get(month, 'application/json')).json();
    for (const g of games.reverse()) {
      if (g.rules !== 'chess' || !['blitz', 'rapid', 'daily'].includes(g.time_class) || !g.pgn || out.length >= MAX) continue;
      const c = new Chess(); c.loadPgn(g.pgn);
      out.push({ me: g.white.username.toLowerCase() === user.toLowerCase() ? 'w' : 'b', moves: c.history() });
    }
  }
  return out;
}

class Engine {
  constructor() {
    this.p = spawn(process.execPath, [ENGINE], { stdio: ['pipe', 'pipe', 'ignore'] });
    this.buf = ''; this.lines = [];
    this.p.stdout.on('data', (d) => {
      this.buf += d;
      const parts = this.buf.split('\n'); this.buf = parts.pop();
      for (const l of parts) { this.lines.push(l); if (l.startsWith('bestmove')) { const r = this.resolve; this.resolve = null; r?.(this.lines); } }
    });
    this.p.on('exit', () => this.reject?.(new Error('the engine stopped')));
    this.send('uci'); this.send('setoption name Hash value 32');
  }
  send(s) { this.p.stdin.write(`${s}\n`); }
  /** Best lines for the side to move: [{ cp, move }], a mate counting as about ±10000. */
  async look(fen, depth, multi) {
    this.lines = [];
    const done = new Promise((ok, no) => { this.resolve = ok; this.reject = no; });
    this.send(`setoption name MultiPV value ${multi}`); this.send(`position fen ${fen}`); this.send(`go depth ${depth}`);
    const best = [];
    for (const l of await done) {
      const m = /multipv (\d+).* score (cp|mate) (-?\d+).* pv (\S+)/.exec(l);
      if (m) best[m[1] - 1] = { cp: m[2] === 'cp' ? Number(m[3]) : Math.sign(m[3] || 1) * (10000 - Math.abs(m[3])), move: m[4] };
    }
    return best;
  }
  stop() { this.reject = null; this.p.kill(); }
}
const play = (c, uci) => c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
const uciOf = (m) => m.from + m.to + (m.promotion ?? '');

/** The one clearly best move, or null: it must win, and the second best must not come close. */
async function only(eng, fen) {
  const [a, b] = await eng.look(fen, CHECK, 2);
  if (!a || a.cp < 200 || /[rbn]$/.test(a.move.slice(4))) return null;
  return !b || a.cp - b.cp >= 250 && b.cp < 300 || a.cp > 9000 && b.cp < 9000 ? a : null;
}
async function fromGame(eng, { me, moves }) {
  const found = [], c = new Chess();
  let before = 0, last = '';
  for (const san of moves) {
    if (c.turn() === me && c.history().length > 8) {
      const fen = c.fen(), [top] = await eng.look(fen, SCAN, 1);
      const now = top?.cp ?? 0;
      if (now >= 200 && now - before >= 150) {
        const line = [], p = new Chess(fen);
        for (let i = 0; i < MAX_MOVES; i++) {
          const best = await only(eng, p.fen());
          if (!best) break;
          line.push(best.move); play(p, best.move);
          if (p.isGameOver()) break;
          const [reply] = await eng.look(p.fen(), CHECK, 1);
          line.push(reply.move); play(p, reply.move);
          if (p.isGameOver()) break;
        }
        if (line.length % 2 === 0) { line.pop(); if (line.length) p.undo(); } // end on the solver's move
        if (line.length >= 3 || p.isCheckmate()) {
          const did = uciOf(new Chess(fen).move(san)) === line[0];
          found.push([fen, line.join(' '), 0, last, `From one of my games. ${did ? 'I found the first move.' : 'I missed it at the time.'}`]);
        }
      }
      before = now;
    }
    last = uciOf(c.move(san)).slice(0, 4);
  }
  return found;
}

const names = (site) => arg(site, '').split(',').filter(Boolean);
const jobs = [...names('lichess').map(lichess), ...names('chesscom').map(chesscom)];
if (!jobs.length) { console.error('Give --lichess NAME and/or --chesscom NAME.'); process.exit(1); }
if (!fs.existsSync(ENGINE)) { console.error('Run this first: npm i --no-save stockfish'); process.exit(1); }
const games = (await Promise.all(jobs)).flat(), rows = [];
console.log(`${games.length} games`);
let next = 0;
await Promise.all(Array.from({ length: Math.min(8, Math.max(1, os.cpus().length >> 1)) }, async () => {
  const eng = new Engine();
  while (next < games.length) { rows.push(...await fromGame(eng, games[next++])); process.stdout.write(`\r${next} read, ${rows.length} puzzles `); }
  eng.stop();
}));
const unique = [...new Map(rows.map((r) => [r[0].split(' ')[0], r])).values()];
// Shuffled, so two positions from one game are not shown back to back.
for (let i = unique.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [unique[i], unique[j]] = [unique[j], unique[i]]; }
if (!unique.length) { console.log('\nNo puzzles found; nothing written.'); process.exit(1); }
fs.writeFileSync(OUT, `[\n${unique.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`);
console.log(`\n${unique.length} puzzles written to ${OUT}`);
