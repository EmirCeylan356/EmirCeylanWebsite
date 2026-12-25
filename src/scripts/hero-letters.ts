// ── Throwable name ─────────────────────────────────────────────────────────
// The hero letters lean away from the mouse. Grab one and throw it: it falls, bounces and
// stays on the floor of the hero until "Put it back". On touch a tap knocks a letter loose
// and a vertical swipe still scrolls the page. Transforms only, so nothing else moves, and
// the heading's real text is untouched. Off under reduced motion.
interface Letter {
  el: HTMLElement; hx: number; hy: number; w: number; h: number; // home box, relative to the hero
  x: number; y: number; r: number; vx: number; vy: number; vr: number;
  mode: 'home' | 'held' | 'free';
}

export function initHeroLetters() {
  const hero = document.querySelector<HTMLElement>('.hero-section');
  const reset = document.getElementById('hero-reset');
  if (!hero || !reset || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const letters: Letter[] = [...hero.querySelectorAll<HTMLElement>('.hero-name .ch')].map((el) => ({ el, hx: 0, hy: 0, w: 0, h: 0, x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0, mode: 'home' }));
  let W = 0, H = 0, raf = 0, last = 0, mx = -1e4, my = -1e4;

  function measure() {
    const o = hero!.getBoundingClientRect();
    W = o.width; H = o.height;
    for (const l of letters) {
      const t = l.el.style.transform; l.el.style.transform = 'none';
      const b = l.el.getBoundingClientRect(); l.el.style.transform = t;
      l.hx = b.left - o.left + b.width / 2; l.hy = b.top - o.top + b.height / 2; l.w = b.width; l.h = b.height * 0.8;
    }
  }
  const kick = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const loosen = () => { reset!.hidden = false; };

  function frame(now: number) {
    raf = 0;
    const dt = Math.min(0.032, (now - last) / 1000); last = now;
    let moving = false;
    for (const l of letters) {
      if (l.mode === 'free') {
        l.vy += 2600 * dt; l.x += l.vx * dt; l.y += l.vy * dt; l.r += l.vr * dt;
        const floor = H - l.h / 2 - l.hy, left = l.w / 2 - l.hx, right = W - l.w / 2 - l.hx;
        if (l.y > floor) {
          l.y = floor; l.vy *= -0.42; l.vx *= 0.8;
          // Roll towards the nearest flat side, so letters come to rest lying or standing.
          const flat = Math.round(l.r / 90) * 90; l.vr = l.vr * 0.4 + (flat - l.r) * 5;
          if (Math.abs(l.vy) < 60) { l.vy = 0; l.r += (flat - l.r) * 0.2; }
        }
        if (l.x < left) { l.x = left; l.vx *= -0.55; } else if (l.x > right) { l.x = right; l.vx *= -0.55; }
      } else if (l.mode === 'home') {
        // Spring to home, or a little away from the pointer.
        const dx = l.hx - mx, dy = l.hy - my, d = Math.hypot(dx, dy) || 1, reach = 190, push = d < reach ? (1 - d / reach) ** 2 * 34 : 0;
        const tx = (dx / d) * push, ty = (dy / d) * push, tr = (dx / d) * push * 0.35;
        l.vx += ((tx - l.x) * 190 - l.vx * 15) * dt; l.vy += ((ty - l.y) * 190 - l.vy * 15) * dt; l.vr += ((tr - l.r) * 190 - l.vr * 15) * dt;
        l.x += l.vx * dt; l.y += l.vy * dt; l.r += l.vr * dt;
        if (Math.abs(l.x - tx) + Math.abs(l.y - ty) + Math.abs(l.r - tr) < 0.1 && Math.abs(l.vx) + Math.abs(l.vy) < 1) { l.x = tx; l.y = ty; l.r = tr; l.vx = l.vy = l.vr = 0; continue; }
      } else { moving = true; continue; }
      if (Math.abs(l.vx) + Math.abs(l.vy) + Math.abs(l.vr) > 4) moving = true;
    }
    // Loose letters push each other apart (as circles; the glyphs are close to square).
    for (let i = 0; i < letters.length; i++) for (let j = i + 1; j < letters.length; j++) {
      const a = letters[i], b = letters[j];
      if (a.mode === 'home' || b.mode === 'home') continue;
      const dx = b.hx + b.x - a.hx - a.x, dy = b.hy + b.y - a.hy - a.y, d = Math.hypot(dx, dy) || 1, min = (a.w + b.w) * 0.46;
      if (d >= min) continue;
      const s = ((min - d) / d) * 0.5, k = dx * s, m = dy * s;
      if (a.mode === 'free') { a.x -= k; a.y -= m; a.vx -= k * 8; }
      if (b.mode === 'free') { b.x += k; b.y += m; b.vx += k * 8; }
      moving = true;
    }
    for (const l of letters) l.el.classList.toggle('is-loose', l.mode !== 'home'); // the background stops dimming under it
    for (const l of letters) l.el.style.transform = l.x || l.y || l.r ? `translate(${l.x.toFixed(1)}px, ${l.y.toFixed(1)}px) rotate(${l.r.toFixed(1)}deg)` : '';
    if (moving) kick();
  }

  let held: Letter | null = null, lx = 0, ly = 0, lt = 0, gone = 0;
  hero.addEventListener('pointerdown', (e) => {
    const l = letters.find((k) => k.el === (e.target as Element).closest('.ch'));
    if (!l || e.button !== 0) return;
    e.preventDefault(); measure();
    held = l; gone = 0; l.mode = 'held'; l.vx = l.vy = 0; lx = e.clientX; ly = e.clientY; lt = e.timeStamp;
    l.el.setPointerCapture(e.pointerId); l.el.classList.add('is-held'); kick();
  });
  hero.addEventListener('pointermove', (e) => {
    if (held) {
      const dt = Math.max(0.004, (e.timeStamp - lt) / 1000), dx = e.clientX - lx, dy = e.clientY - ly;
      held.x += dx; held.y += dy; gone += Math.abs(dx) + Math.abs(dy);
      held.vx = held.vx * 0.5 + (dx / dt) * 0.5; held.vy = held.vy * 0.5 + (dy / dt) * 0.5; held.r += dx * 0.12;
      lx = e.clientX; ly = e.clientY; lt = e.timeStamp;
    } else if (e.pointerType === 'mouse') {
      const o = hero.getBoundingClientRect();
      mx = e.clientX - o.left; my = e.clientY - o.top;
    } else return;
    kick();
  });
  hero.addEventListener('pointerleave', () => { mx = my = -1e4; kick(); });
  const drop = (e: PointerEvent) => {
    if (!held) return;
    const l = held; held = null; l.el.classList.remove('is-held');
    if (e.type === 'pointercancel') { l.mode = 'home'; kick(); return; } // the browser took over to scroll
    l.mode = 'free'; loosen();
    if (gone < 6) { l.vx = (Math.random() - 0.5) * 700; l.vy = -760; }   // a click or tap knocks it loose
    l.vx = Math.max(-2600, Math.min(2600, l.vx)); l.vy = Math.max(-2600, Math.min(2600, l.vy)); l.vr = l.vx * 0.35;
    kick();
  };
  hero.addEventListener('pointerup', drop);
  hero.addEventListener('pointercancel', drop);
  reset.addEventListener('click', () => { for (const l of letters) l.mode = 'home'; reset.hidden = true; kick(); });
  // From the command palette: everything falls at once.
  document.addEventListener('site:drop', () => {
    measure(); loosen();
    for (const l of letters) { l.mode = 'free'; l.vx = (Math.random() - 0.5) * 900; l.vy = -Math.random() * 700; l.vr = (Math.random() - 0.5) * 300; }
    kick();
  });
  let t = 0;
  addEventListener('resize', () => { clearTimeout(t); t = window.setTimeout(() => { for (const l of letters) l.mode = 'home'; reset.hidden = true; measure(); kick(); }, 150); });
  // Measure once the opening scramble has locked every glyph box.
  measure(); setTimeout(measure, 1600);
  // One hop from the last letter, so people notice the name is loose.
  setTimeout(() => { const l = letters[letters.length - 1]; if (l.mode === 'home' && scrollY < 200) { l.vy = -900; l.vr = 260; kick(); } }, 4200);
}
