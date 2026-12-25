// ── Throwable name ─────────────────────────────────────────────────────────
// The hero letters lean away from the mouse. Grab one and throw it: it falls, bounces and
// stays on the floor of the hero until "Put it back". On touch a tap knocks a letter loose
// and a vertical swipe still scrolls the page. Transforms only, so nothing else moves, and
// the heading's real text is untouched. Off under reduced motion.
//
// Dropped near the line the name stands on, a letter goes back up like movable type: neighbours
// make room and it closes up (words/shelf.ts). When the letters spell one of WORDS, a line runs
// under it; if nobody touches it before the line is full, that word's scene plays (words/scenes/).
// Typing a word on a keyboard does the same without dragging.
import { TURKISH, WORDS, insert, partial, read, settle, typedWord, type Type, type Word } from './words/shelf';
import { sound } from './words/sound';

export interface Letter extends Type {
  el: HTMLElement; hx: number; hy: number; h: number; // home box, relative to the hero; w is in Type
  dx: number; dy: number; r: number; vx: number; vy: number; vr: number; // offset from home, degrees, speeds
  tx: number; ty: number; // where it stands on the shelf, as an offset from home
  s: number; o: number;   // size and opacity, for scenes
  row: number;            // the row it stands on, -1 when off the shelf
  mode: 'home' | 'shelf' | 'held' | 'free' | 'scene';
}
/** What a scene may do with the name. Scenes set dx, dy, r, s, o on letters in mode 'scene'; the loop below draws them. */
export interface Name {
  hero: HTMLElement; letters: Letter[]; word: Letter[]; em: number;
  drop(l: Letter, vx?: number, vy?: number, vr?: number): void;
  goHome(l: Letter): void;
}

const ARM_MS = 1000, LONG_MS = 2400; // the long one leaves time to go on from AI to RAIN
/** The same angle between -180 and 180, so a letter turns upright the short way. */
const upright = (r: number) => ((((r + 180) % 360) + 360) % 360) - 180;

export function initHeroLetters() {
  const hero = document.querySelector<HTMLElement>('.hero-section');
  const reset = document.getElementById('hero-reset');
  const bar = document.getElementById('word-bar'), mute = document.getElementById('word-mute'), say = document.getElementById('word-say');
  if (!hero || !reset || !bar || !mute || !say || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const letters: Letter[] = [...hero.querySelectorAll<HTMLElement>('.hero-name .ch')].map((el) => ({
    el, ch: el.dataset.ch!, home: true, at: 0, x: 0, w: 0, hx: 0, hy: 0, h: 0, dx: 0, dy: 0, r: 0, vx: 0, vy: 0, vr: 0, tx: 0, ty: 0, s: 1, o: 1, row: 0, mode: 'home',
  }));
  let W = 0, H = 0, em = 100, raf = 0, last = 0, mx = -1e4, my = -1e4;
  let rows: { y: number; type: Letter[] }[] = [];
  let playing = false;

  const part = (cls: string) => { const i = document.createElement('i'); i.className = cls; i.setAttribute('aria-hidden', 'true'); hero.append(i); return i; };
  const lines = [part('shelf-line'), part('shelf-line')], ghost = part('shelf-ghost'), run = part('shelf-run');

  function measure() {
    const o = hero!.getBoundingClientRect();
    W = o.width; H = o.height; em = parseFloat(getComputedStyle(letters[0].el).fontSize);
    for (const l of letters) {
      const t = l.el.style.transform; l.el.style.transform = 'none';
      const b = l.el.getBoundingClientRect(); l.el.style.transform = t;
      l.hx = b.left - o.left + b.width / 2; l.hy = b.top - o.top + b.height / 2; l.w = b.width; l.h = b.height * 0.8;
    }
    // One row where the name fits on one line, two on phones.
    rows = [];
    for (const l of letters) {
      let i = rows.findIndex((r) => Math.abs(r.y - l.hy) < em * 0.3);
      if (i < 0) i = rows.push({ y: l.hy, type: [] }) - 1;
      if (l.home) l.row = i;
    }
    for (const l of letters) rows[l.row]?.type.push(l);
    rows.forEach((r, i) => { r.type.sort((a, b) => a.hx + a.tx - b.hx - b.tx); solve(i); });
    lines.forEach((el, i) => {
      const r = rows[i]; el.hidden = !r;
      if (r) el.style.transform = `translate(${em * 0.1}px, ${(r.y + em * 0.42).toFixed(1)}px)`;
      el.style.width = `${W - em * 0.2}px`;
    });
  }
  const kick = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const loosen = () => { reset!.hidden = false; bar!.hidden = false; };

  // ── Shelf ──
  function solve(i: number) {
    const row = rows[i]; if (!row) return;
    for (const l of row.type) if (l.home) l.at = l.hx;
    settle(row.type, 6, W - 6);
    for (const l of row.type) { l.tx = l.x - l.hx; l.ty = row.y - l.hy; }
  }
  function off(l: Letter) {
    const i = l.row; l.row = -1; l.home = false; l.tx = l.ty = 0;
    if (rows[i]) { rows[i].type = rows[i].type.filter((o) => o !== l); solve(i); }
  }
  /** The row a held letter would land on, or -1. */
  const near = (l: Letter) => rows.findIndex((r) => Math.abs(l.hy + l.dy - r.y) < em * 0.46);
  function hover(l: Letter) {
    if (l.row >= 0) off(l);
    const i = near(l);
    ghost.classList.toggle('on', i >= 0);
    if (i < 0) return;
    insert(rows[i].type, l, l.hx + l.dx, em); l.row = i; solve(i);
    ghost.dataset.ch = l.ch; ghost.style.width = `${l.w}px`;
    ghost.style.transform = `translate(${(l.x - l.w / 2).toFixed(1)}px, ${(rows[i].y - em * 0.44).toFixed(1)}px)`;
  }
  function home(l: Letter) { if (l.row >= 0 && !l.home) off(l); l.mode = 'home'; l.home = true; l.s = l.o = 1; l.r = upright(l.r); kick(); }
  function allHome() {
    for (const r of rows) r.type = [];
    for (const l of letters) { home(l); l.tx = l.ty = 0; l.row = rows.findIndex((r) => Math.abs(r.y - l.hy) < em * 0.3); rows[l.row]?.type.push(l); }
    reset!.hidden = true; disarm(); kick();
  }
  function fall(l: Letter, vx = 0, vy = 0, vr = vx * 0.35) {
    if (l.row >= 0) off(l);
    l.mode = 'free'; l.home = false; l.s = l.o = 1; l.vx = vx; l.vy = vy; l.vr = vr; loosen(); kick();
  }

  // ── Words ──
  let timer = 0, load = 0;
  function disarm() { clearTimeout(timer); clearTimeout(load); run.classList.remove('on'); }
  function check(sure = false) {
    if (playing || held) return;
    let hit: { word: Word; text: string; type: Letter[] } | null = null;
    rows.forEach((r) => { const w = read(r.type, em); if (w) hit = { word: w.word, text: w.text, type: r.type.slice(w.from, w.from + w.text.length) }; });
    disarm();
    if (!hit) return;
    const h = hit as { word: Word; text: string; type: Letter[] }, a = h.type[0], z = h.type[h.type.length - 1];
    run.style.width = `${(z.x + z.w / 2 - a.x + a.w / 2).toFixed(1)}px`;
    run.style.setProperty('--at', `translate(${(a.x - a.w / 2).toFixed(1)}px, ${(rows[a.row].y + em * 0.42).toFixed(1)}px)`);
    const wait = !sure && partial(h.text) ? LONG_MS : ARM_MS;
    run.style.animationDuration = `${wait}ms`;
    void run.offsetWidth; run.classList.add('on');
    load = window.setTimeout(() => void import('./words/play').then((m) => m.ready(h.word)), wait - ARM_MS);
    timer = window.setTimeout(() => play(h.word, h.type), wait);
  }
  async function play(word: Word, type: Letter[]) {
    disarm(); playing = true; hero!.classList.add('is-playing');
    say!.textContent = `${TURKISH[word] ?? word}.`;
    for (const l of type) l.mode = 'scene';
    const name: Name = { hero: hero!, letters, word: type, em, drop: fall, goHome: home };
    try { await (await import('./words/play')).play(word, name); } catch (e) { console.warn('scene', e); }
    for (const l of letters) if (l.mode === 'scene') fall(l, (Math.random() - 0.5) * 300, -200);
    playing = false; hero!.classList.remove('is-playing');
    if (letters.every((l) => l.mode === 'home')) allHome();
    found(word); kick();
  }

  // Which words this visitor has made; the others show only how long they are.
  const store = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode: not kept */ } } };
  const have = new Set((store.get('hero-words') || '').split(','));
  function found(word?: Word) {
    if (word) { have.add(word); store.set('hero-words', [...have].filter(Boolean).join()); }
    for (const w of WORDS) {
      const el = bar!.querySelector<HTMLElement>(`[data-w="${w}"]`);
      if (el && have.has(w) && !el.classList.contains('got')) { el.classList.add('got'); el.textContent = TURKISH[w] ?? w; }
    }
    const n = WORDS.filter((w) => have.has(w)).length;
    document.getElementById('word-count')!.textContent = `${n}/${WORDS.length}`;
  }
  found();
  const showMute = () => { mute.setAttribute('aria-pressed', String(sound.muted)); mute.textContent = sound.muted ? 'Sound off' : 'Sound on'; };
  mute.addEventListener('click', () => { sound.muted = !sound.muted; store.set('hero-mute', sound.muted ? '1' : ''); showMute(); });
  sound.muted = store.get('hero-mute') === '1'; showMute();

  // ── The loop: the only place that writes a letter's transform ──
  function frame(now: number) {
    raf = 0;
    const dt = Math.min(0.032, (now - last) / 1000); last = now;
    let moving = playing;
    for (const l of letters) {
      if (l.mode === 'free') {
        l.vy += 2600 * dt; l.dx += l.vx * dt; l.dy += l.vy * dt; l.r += l.vr * dt;
        const a = (l.r * Math.PI) / 180, half = (l.w * Math.abs(Math.cos(a)) + l.h * 0.7 * Math.abs(Math.sin(a))) / 2;
        const floor = H - l.h / 2 - l.hy, left = half - l.hx, right = W - half - l.hx;
        if (l.dy > floor) {
          l.dy = floor; l.vy *= -0.42; l.vx *= 0.8;
          // Roll towards the nearest flat side, so letters come to rest lying or standing.
          const flat = Math.round(l.r / 90) * 90; l.vr = l.vr * 0.4 + (flat - l.r) * 5;
          if (Math.abs(l.vy) < 60) { l.vy = 0; l.r += (flat - l.r) * 0.2; }
        }
        if (l.dy < floor) moving = true; // at the top of a bounce it is slow, but not done
        if (l.dx < left) { l.dx = left; l.vx *= -0.55; } else if (l.dx > right) { l.dx = right; l.vx *= -0.55; }
      } else if (l.mode === 'home' || l.mode === 'shelf') {
        // Spring to its place, or a little away from the pointer. Letters on the shelf sit firmer.
        const set = l.mode === 'shelf', k = set ? 420 : 190, c = set ? 30 : 15;
        const px = l.hx + l.tx - mx, py = l.hy + l.ty - my, d = Math.hypot(px, py) || 1, reach = 190, push = !set && d < reach ? (1 - d / reach) ** 2 * 34 : 0;
        const tx = l.tx + (px / d) * push, ty = l.ty + (py / d) * push, tr = (px / d) * push * 0.35;
        l.vx += ((tx - l.dx) * k - l.vx * c) * dt; l.vy += ((ty - l.dy) * k - l.vy * c) * dt; l.vr += ((tr - l.r) * k - l.vr * c) * dt;
        l.dx += l.vx * dt; l.dy += l.vy * dt; l.r += l.vr * dt;
        if (Math.abs(l.dx - tx) + Math.abs(l.dy - ty) + Math.abs(l.r - tr) < 0.1 && Math.abs(l.vx) + Math.abs(l.vy) < 1) { l.dx = tx; l.dy = ty; l.r = tr; l.vx = l.vy = l.vr = 0; continue; }
        moving = true; // slow is not enough: at the turn of a swing a letter is slow and still off its place
      } else { moving = true; continue; }
      if (Math.abs(l.vx) + Math.abs(l.vy) + Math.abs(l.vr) > 4) moving = true;
    }
    // Loose letters push each other apart (as circles; the glyphs are close to square).
    for (let i = 0; i < letters.length; i++) for (let j = i + 1; j < letters.length; j++) {
      const a = letters[i], b = letters[j];
      if ((a.mode !== 'free' && a.mode !== 'held') || (b.mode !== 'free' && b.mode !== 'held')) continue;
      const dx = b.hx + b.dx - a.hx - a.dx, dy = b.hy + b.dy - a.hy - a.dy, d = Math.hypot(dx, dy) || 1, min = (a.w + b.w) * 0.46;
      if (d >= min) continue;
      const s = ((min - d) / d) * 0.5, k = dx * s, m = dy * s;
      if (a.mode === 'free') { a.dx -= k; a.dy -= m; a.vx -= k * 8; }
      if (b.mode === 'free') { b.dx += k; b.dy += m; b.vx += k * 8; }
      moving = true;
    }
    for (const l of letters) {
      l.el.classList.toggle('is-loose', !l.home); // the background stops dimming under it
      l.el.style.transform = l.dx || l.dy || l.r || l.s !== 1 ? `translate(${l.dx.toFixed(1)}px, ${l.dy.toFixed(1)}px) rotate(${l.r.toFixed(1)}deg)${l.s === 1 ? '' : ` scale(${l.s.toFixed(3)})`}` : '';
      l.el.style.opacity = l.o === 1 ? '' : l.o.toFixed(2);
    }
    if (moving) kick();
  }

  // ── Hands ──
  let held: Letter | null = null, lx = 0, ly = 0, lt = 0, gone = 0, wasHome = false;
  hero.addEventListener('pointerdown', (e) => {
    // In a pile the letter whose middle is nearest wins, so a narrow one under a wide one can be reached.
    let l: Letter | null = null, best = 1e9;
    // Not by what is on top: a letter can lie under the tagline. Buttons and links keep their clicks.
    if (!(e.target as Element).closest('a, button')) for (const k of letters) {
      const b = k.el.getBoundingClientRect(), d = Math.hypot(e.clientX - b.left - b.width / 2, e.clientY - b.top - b.height / 2) / Math.hypot(b.width, b.height);
      if (e.clientX >= b.left && e.clientX <= b.right && e.clientY >= b.top && e.clientY <= b.bottom && d < best) { best = d; l = k; }
    }
    if (!l || e.button !== 0 || playing || held) return;
    e.preventDefault(); disarm(); measure(); sound.wake();
    wasHome = l.mode === 'home' && letters.every((k) => k.mode === 'home');
    if (l.row >= 0) off(l);
    held = l; gone = 0; l.mode = 'held'; l.vx = l.vy = 0; l.r = upright(l.r);
    lx = e.clientX; ly = e.clientY; lt = e.timeStamp;
    l.el.setPointerCapture(e.pointerId); l.el.classList.add('is-held'); hero.classList.add('is-setting'); kick();
  });
  hero.addEventListener('pointermove', (e) => {
    if (held) {
      const dt = Math.max(0.004, (e.timeStamp - lt) / 1000), dx = e.clientX - lx, dy = e.clientY - ly;
      held.dx += dx; held.dy += dy; gone += Math.abs(dx) + Math.abs(dy);
      held.vx = held.vx * 0.5 + (dx / dt) * 0.5; held.vy = held.vy * 0.5 + (dy / dt) * 0.5;
      lx = e.clientX; ly = e.clientY; lt = e.timeStamp;
      const was = held.row;
      if (gone >= 6) hover(held);
      if (held.row >= 0 && was < 0) sound.play('tick', 0.35);
      held.r = held.row >= 0 ? held.r * 0.7 : held.r + dx * 0.12; // straightens up over the shelf
    } else if (e.pointerType === 'mouse') {
      const o = hero.getBoundingClientRect();
      mx = e.clientX - o.left; my = e.clientY - o.top;
    } else return;
    kick();
  });
  hero.addEventListener('pointerleave', () => { mx = my = -1e4; kick(); });
  const drop = (e: PointerEvent) => {
    if (!held) return;
    const l = held; held = null; l.el.classList.remove('is-held'); hero.classList.remove('is-setting'); ghost.classList.remove('on');
    if (e.type === 'pointercancel') { // the browser took over to scroll
      if (wasHome) { allHome(); return; }
      fall(l); check(); return;
    }
    if (e.timeStamp - lt > 80) l.vx = l.vy = 0; // held still, then let go
    if (gone < 6) { fall(l, (Math.random() - 0.5) * 700, -760); check(); return; } // a click or tap knocks it loose
    if (l.row >= 0 && Math.hypot(l.vx, l.vy) < 1500) {
      // Back where it came from: it is simply home again.
      if (l.row === rows.findIndex((r) => r.y === l.hy) && Math.abs(l.x - l.hx) < em * 0.12) { l.home = true; l.mode = 'home'; l.vx = l.vy = 0; solve(l.row); }
      else { l.mode = 'shelf'; l.vx = l.vy = l.vr = 0; }
      sound.play('set', 0.8, 0.94 + Math.random() * 0.12);
      if (letters.every((k) => k.mode === 'home')) reset.hidden = true; else loosen();
      check(); kick(); return;
    }
    const cap = (v: number) => Math.max(-2600, Math.min(2600, v));
    fall(l, cap(l.vx), cap(l.vy)); check();
  };
  hero.addEventListener('pointerup', () => sound.wake()); // iOS only starts sound when the finger lifts
  hero.addEventListener('pointerup', drop);
  hero.addEventListener('pointercancel', drop);
  hero.addEventListener('lostpointercapture', drop); // no pointerup came: do not hold it for ever
  // A loose letter under some text: that text would let the finger scroll the page instead.
  hero.addEventListener('touchstart', (e) => { if (held && !wasHome && !(e.target as Element).closest('.ch')) e.preventDefault(); }, { passive: false });
  reset.addEventListener('click', () => { if (!playing) allHome(); });
  // From the command palette: everything falls at once.
  document.addEventListener('site:drop', () => {
    if (playing || held) return;
    measure(); disarm();
    for (const l of letters) fall(l, (Math.random() - 0.5) * 900, -Math.random() * 700, (Math.random() - 0.5) * 300);
  });

  // Typed instead of dragged: the letters fly up by themselves.
  let typed = '', pause = 0;
  function spell(word: Word) {
    measure();
    const i = rows.length - 1, pick: Letter[] = [];
    for (const c of word) pick.push(letters.find((l) => (l.ch === 'İ' ? 'I' : l.ch) === c && !pick.includes(l))!);
    for (const l of letters) if (!pick.includes(l) && l.row === i) fall(l, (Math.random() - 0.5) * 900, -500);
    for (const l of pick) if (l.row >= 0) off(l);
    const total = pick.reduce((s, l) => s + l.w, 0);
    let x = (W - total) / 2;
    for (const l of pick) { l.at = x + l.w / 2; x += l.w; l.row = i; l.mode = 'shelf'; l.vx = l.vy = l.vr = 0; l.r = upright(l.r); }
    rows[i].type = pick; solve(i); loosen(); sound.play('set', 0.8); check(true); kick();
  }
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1 || playing || held || (e.target as Element).closest?.('input, textarea, select, [contenteditable], dialog')) return;
    typed = (typed + e.key.toLocaleUpperCase('en').replace('İ', 'I').replace('ı', 'I')).slice(-8);
    clearTimeout(pause);
    const hit = typedWord(typed);
    if (!hit || hero.getBoundingClientRect().bottom < innerHeight * 0.5) return;
    const go = () => { typed = ''; if (!playing && !held) spell(hit.word); };
    sound.wake();
    if (hit.more) pause = window.setTimeout(go, 1000); else go();
  });

  let t = 0, wide = innerWidth;
  addEventListener('resize', () => {
    if (innerWidth === wide) return; // a phone's address bar sliding away is not a new layout
    wide = innerWidth;
    clearTimeout(t); t = window.setTimeout(() => { if (playing) return; measure(); allHome(); }, 150);
  });
  // Measure once the opening scramble has locked every glyph box.
  measure(); setTimeout(() => { if (!held && !playing) measure(); }, 1600);
  // One hop from the last letter, so people notice the name is loose.
  setTimeout(() => { const l = letters[letters.length - 1]; if (l.mode === 'home' && scrollY < 200) { l.vy = -900; l.vr = 260; kick(); } }, 4200);
}
