// ── Travel globe ───────────────────────────────────────────────────────────
// An orthographic globe on a 2D canvas (d3-geo). Drag to spin with inertia, pinch or +/−
// to zoom, click a country. Visited countries open trivia, about twenty questions each; the first right
// answer is a passport stamp and leaves a flight line from Istanbul on the globe for good.
// It only draws when something changed: the idle spin stops at the first touch and while
// the globe is off screen. Reduced motion: no spin, no inertia, jumps instead of flights.
import { geoContains, geoDistance, geoGraticule10, geoInterpolate, geoOrthographic, geoPath } from 'd3-geo';
import { COUNTRIES, type Country } from '../data/countries';
import type { GlobeCountry } from '../lib/travel-map';

type LonLat = [number, number];
const ISTANBUL: LonLat = [28.98, 41.01];
const STORE = 'ec-passport';
const km = (a: LonLat, b: LonLat) => Math.round((geoDistance(a, b) * 6371) / 10) * 10;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

export async function initGlobe() {
  const res = await fetch('/globe.json');
  if (!res.ok) throw new Error(`globe.json ${res.status}`);
  const world: GlobeCountry[] = await res.json();
  const byIso = new Map(world.filter((w) => w.iso).map((w) => [w.iso!, w]));
  const info = new Map(COUNTRIES.map((c) => [c.iso, c]));

  const $ = (id: string) => document.getElementById(id)!;
  const cv = $('globe-canvas') as HTMLCanvasElement;
  const ctx = cv.getContext('2d');
  if (!ctx) throw new Error('no 2D canvas');
  const body = $('quiz-body');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ── Stamps ───────────────────────────────────────────────────────────────
  let stamps = new Set<string>();
  try { stamps = new Set((JSON.parse(localStorage.getItem(STORE) || '[]') as string[]).filter((i) => info.has(i))); } catch { /* storage blocked or unreadable: start empty */ }
  const showStamps = () => {
    $('quiz-score').textContent = String(stamps.size).padStart(2, '0');
    $('quiz-fill').style.transform = `scaleX(${stamps.size / COUNTRIES.length})`;
    document.querySelectorAll<HTMLElement>('.ledger-btn').forEach((b) => {
      b.querySelector<HTMLElement>('.ledger-stamp')!.hidden = !stamps.has(b.dataset.iso!);
    });
  };
  const saveStamps = () => {
    try { localStorage.setItem(STORE, JSON.stringify([...stamps])); } catch { /* storage blocked: stamps last for this visit */ }
    showStamps();
  };

  // ── Questions ────────────────────────────────────────────────────────────
  // Row: [question, right, wrong, wrong, fact]. None repeats until the country is finished.
  type Row = string[];
  const asked: Record<string, number[]> = {};
  try { Object.assign(asked, JSON.parse(localStorage.getItem('ec-trivia') || '{}')); } catch { /* start fresh */ }
  const sets = new Map<string, Promise<Row[]>>();
  const questions = (c: Country) => {
    if (!sets.has(c.iso)) {
      sets.set(c.iso, fetch(`/trivia/${c.iso}.json`).then((r) => { if (!r.ok) throw new Error(`trivia ${r.status}`); return r.json(); })
        .catch((e) => { console.error(e); sets.delete(c.iso); return [[c.q, ...c.options, c.fact]]; })); // offline: the one question that ships with the page
    }
    return sets.get(c.iso)!;
  };

  // ── View ─────────────────────────────────────────────────────────────────
  const proj = geoOrthographic().precision(0.6);
  const path = geoPath(proj, ctx);
  const grid = geoGraticule10();
  let W = 0, H = 0, base = 1, zoom = 1.06;
  let lon = 20, lat = 44;          // point facing the viewer
  let vx = 0, vy = 0;              // inertia, degrees per frame
  let spinning = !reduced, visible = false, raf = 0;
  let hover: GlobeCountry | null = null, picked: GlobeCountry | null = null;
  let flight: { t0: number; ms: number; at: (t: number) => LonLat; z0: number; z1: number } | null = null;
  let arc: { iso: string; t0: number } | null = null;

  const fit = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    base = Math.min(W, H) * 0.44;
  };
  const aim = () => proj.translate([W / 2, H / 2]).scale(base * zoom).rotate([-lon, -lat]);
  const facing = (p: LonLat) => geoDistance(p, [lon, lat]) < Math.PI / 2;
  // On screen this country is too small to see or hit by its outline.
  const tiny = (w: GlobeCountry) => { const [[x0, y0], [x1, y1]] = path.bounds(w.g as never); return Math.max(x1 - x0, y1 - y0) < 14; };

  function drawArc(to: LonLat, upto: number, color: string, width: number) {
    const at = geoInterpolate(ISTANBUL, to);
    const lift = Math.min(0.28, geoDistance(ISTANBUL, to) * 0.32), r = base * zoom, n = 48;
    ctx!.beginPath();
    let pen = false;
    for (let i = 0; i <= n * upto; i++) {
      const t = i / n, p = at(t), q = proj(p)!, k = 1 + lift * Math.sin(Math.PI * t);
      const x = W / 2 + (q[0] - W / 2) * k, y = H / 2 + (q[1] - H / 2) * k;
      if (!facing(p) && Math.hypot(x - W / 2, y - H / 2) < r) { pen = false; continue; }
      if (pen) ctx!.lineTo(x, y); else ctx!.moveTo(x, y);
      pen = true;
    }
    ctx!.strokeStyle = color; ctx!.lineWidth = width; ctx!.stroke();
  }
  function label(w: GlobeCountry, solid: boolean) {
    if (!facing(w.c)) return;
    const [x, y] = proj(w.c)!;
    ctx!.font = "700 13px 'JetBrains Mono', monospace";
    const tw = ctx!.measureText(w.n).width + 16;
    const lx = clamp(x + 12, 4, W - tw - 4), ly = clamp(y - 34, 4, H - 28);
    ctx!.fillStyle = solid ? '#fff' : '#1B1B20'; ctx!.fillRect(lx, ly, tw, 24);
    ctx!.fillStyle = solid ? '#0a0a0a' : '#fff'; ctx!.textBaseline = 'middle'; ctx!.fillText(w.n, lx + 8, ly + 13);
  }

  function draw(now: number) {
    aim();
    const cx = W / 2, cy = H / 2, r = base * zoom;
    ctx!.clearRect(0, 0, W, H);
    const glow = ctx!.createRadialGradient(cx, cy, r * 0.92, cx, cy, r * 1.22);
    glow.addColorStop(0, 'rgba(196,30,58,0.42)'); glow.addColorStop(1, 'rgba(196,30,58,0)');
    ctx!.fillStyle = glow; ctx!.fillRect(0, 0, W, H);
    ctx!.beginPath(); ctx!.arc(cx, cy, r, 0, Math.PI * 2); ctx!.fillStyle = '#0b0b0e'; ctx!.fill();
    ctx!.beginPath(); path(grid); ctx!.strokeStyle = 'rgba(255,255,255,0.055)'; ctx!.lineWidth = 1; ctx!.stroke();

    // One path per colour keeps this to a handful of fills per frame.
    const fill = (list: GlobeCountry[], color: string) => {
      ctx!.beginPath(); for (const w of list) path(w.g as never);
      ctx!.fillStyle = color; ctx!.fill(); ctx!.strokeStyle = '#0b0b0e'; ctx!.lineWidth = 0.8; ctx!.stroke();
    };
    fill(world.filter((w) => !w.iso), '#2b2b33');
    const seen = world.filter((w) => w.iso && !info.get(w.iso)!.home);
    fill(seen.filter((w) => !stamps.has(w.iso!)), '#C41E3A');
    fill(seen.filter((w) => stamps.has(w.iso!)), '#ffb3c0');
    fill([byIso.get('TR')!], '#fff');
    if (hover) fill([hover], hover.iso ? '#F0405E' : '#4a4a55');

    // Shade towards the limb so it reads as a ball.
    const shade = ctx!.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.2, cx, cy, r);
    shade.addColorStop(0, 'rgba(255,255,255,0.05)'); shade.addColorStop(0.6, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,0,0.62)');
    ctx!.beginPath(); ctx!.arc(cx, cy, r, 0, Math.PI * 2); ctx!.fillStyle = shade; ctx!.fill();

    for (const w of seen) if (facing(w.c) && tiny(w)) {
      const [x, y] = proj(w.c)!;
      ctx!.beginPath(); ctx!.arc(x, y, 4.5, 0, Math.PI * 2); ctx!.strokeStyle = stamps.has(w.iso!) ? '#ffb3c0' : '#F0405E'; ctx!.lineWidth = 1.5; ctx!.stroke();
    }
    for (const iso of stamps) if (iso !== arc?.iso) drawArc(byIso.get(iso)!.c, 1, 'rgba(255,179,192,0.5)', 1.2);
    if (arc) drawArc(byIso.get(arc.iso)!.c, reduced ? 1 : Math.min(1, (now - arc.t0) / 1100), '#fff', 2);
    if (facing(ISTANBUL)) { const [x, y] = proj(ISTANBUL)!; ctx!.beginPath(); ctx!.arc(x, y, 3.5, 0, Math.PI * 2); ctx!.fillStyle = '#C41E3A'; ctx!.fill(); }
    if (picked) { ctx!.beginPath(); path(picked.g as never); ctx!.strokeStyle = '#fff'; ctx!.lineWidth = 2; ctx!.stroke(); label(picked, true); }
    if (hover && hover !== picked) label(hover, false);
  }

  function frame(now: number) {
    raf = 0;
    let more = false;
    if (flight) {
      const t = clamp((now - flight.t0) / flight.ms, 0, 1), e = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
      [lon, lat] = flight.at(e);
      // Pull back mid-flight on long hops, so you see where you are going.
      zoom = flight.z0 + (flight.z1 - flight.z0) * e - Math.sin(Math.PI * e) * Math.min(0.5, flight.ms / 4000);
      if (t >= 1) flight = null; else more = true;
    } else if (!drag.size) {
      if (Math.abs(vx) + Math.abs(vy) > 0.02) { lon += vx; lat = clamp(lat + vy, -80, 80); vx *= 0.94; vy *= 0.94; more = true; }
      else if (spinning) { lon += 0.09; more = true; }
    }
    if (arc && !reduced && now - arc.t0 < 1200) more = true;
    draw(now);
    if (more && visible) kick();
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };

  function flyTo(w: GlobeCountry) {
    spinning = false; vx = vy = 0;
    const z1 = Math.max(zoom, tiny(w) ? 3 : 1.7);
    if (reduced) { [lon, lat] = w.c; zoom = z1; }
    else {
      const at = geoInterpolate([lon, lat], w.c);
      flight = { t0: performance.now(), ms: 700 + geoDistance([lon, lat], w.c) * 700, at, z0: zoom, z1 };
    }
    kick();
  }

  // ── Trivia panel ─────────────────────────────────────────────────────────
  function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ''): HTMLElementTagNameMap[K] {
    const e = document.createElement(tag); e.className = cls; e.textContent = text; return e;
  }
  const nextBtn = (text: string, more = false) => { const b = el('button', `quiz-next font-mono${more ? ' is-more' : ''}`, text); b.type = 'button'; b.dataset.next = more ? 'same' : ''; return b; };
  const stampMark = (c: Country) => { const s = el('span', 'stamp font-mono', c.iso); s.setAttribute('aria-hidden', 'true'); return s; };

  function head(kicker: string, title: string) {
    const h = el('h3', 'quiz-title', title); h.tabIndex = -1;
    body.replaceChildren(el('p', 'quiz-kicker font-mono', kicker), h);
  }
  function showUnvisited(w: GlobeCountry) {
    const near = [...byIso.values()].reduce((a, b) => (geoDistance(b.c, w.c) < geoDistance(a.c, w.c) ? b : a));
    head(`About ${km(ISTANBUL, w.c).toLocaleString('en')} km from Istanbul`, w.n);
    body.append(el('p', 'quiz-text', `Not yet. The closest country on my list is ${near.n}.`), nextBtn('Take me somewhere you’ve been'));
  }
  async function showQuiz(c: Country, w: GlobeCountry, focus = false) {
    const rows = await questions(c);
    if (picked !== w) return; // another country was picked while this one loaded
    let done = (asked[c.iso] ?? []).filter((i) => i < rows.length);
    if (done.length >= rows.length) done = [];
    const left = rows.map((_, i) => i).filter((i) => !done.includes(i)), at = left[Math.floor(Math.random() * left.length)];
    head(`Question ${done.length + 1} of ${rows.length}`, c.name);
    if (stamps.has(c.iso)) body.append(stampMark(c));
    const [q, ...rest] = rows[at], options = rest.slice(0, 3);
    body.append(el('p', 'quiz-q', q));
    const opts = el('div', 'quiz-opts');
    for (const { text } of options.map((text) => ({ text, k: Math.random() })).sort((a, b) => a.k - b.k)) {
      const b = el('button', 'quiz-opt', text); b.type = 'button';
      b.addEventListener('click', () => {
        if (b.hasAttribute('aria-disabled')) return;
        asked[c.iso] = [...done, at];
        try { localStorage.setItem('ec-trivia', JSON.stringify(asked)); } catch { /* lasts for this visit */ }
        answer(c, b, opts, options[0], rest[3], left.length - 1);
      });
      opts.append(b);
    }
    body.append(opts);
    if (focus) body.querySelector<HTMLElement>('.quiz-title')!.focus({ preventScroll: true });
  }
  function answer(c: Country, chosen: HTMLElement, opts: HTMLElement, correct: string, fact: string, left: number) {
    const right = chosen.textContent === correct;
    for (const b of opts.children) {
      b.setAttribute('aria-disabled', 'true'); // still focusable, so keyboard users keep their place
      if (b.textContent === correct) b.classList.add('is-right');
    }
    let full = false;
    if (!right) chosen.classList.add('is-wrong');
    else if (!stamps.has(c.iso)) { stamps.add(c.iso); saveStamps(); body.append(stampMark(c)); full = stamps.size === COUNTRIES.length; }
    const btns = el('div', 'quiz-btns');
    btns.append(nextBtn(left ? `More ${c.name}` : 'Start over', true), nextBtn('Next country'));
    body.append(
      el('p', 'quiz-text', `${right ? 'Right.' : `Not quite: ${correct}.`} ${fact}${left ? '' : ` That was every question about ${c.name}.`}${full ? ' That was the last stamp. The passport is full.' : ''}`),
      btns,
    );
    kick();
  }

  function pick(w: GlobeCountry, focus = false) {
    picked = w;
    arc = w.iso && w.iso !== 'TR' ? { iso: w.iso, t0: performance.now() } : null;
    $('globe-hint').classList.add('is-done');
    document.querySelectorAll<HTMLElement>('.ledger-btn').forEach((b) => {
      if (b.dataset.iso === w.iso) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    });
    aim(); flyTo(w);
    const c = w.iso ? info.get(w.iso) : undefined;
    if (c) { showQuiz(c, w, focus); return; }
    showUnvisited(w);
    if (focus) body.querySelector<HTMLElement>('.quiz-title')!.focus({ preventScroll: true });
  }

  body.addEventListener('click', (e) => {
    const btn = (e.target as Element).closest<HTMLElement>('[data-next]');
    if (!btn) return;
    if (btn.dataset.next === 'same' && picked) { showQuiz(info.get(picked.iso!)!, picked, true); return; }
    const open = COUNTRIES.filter((c) => c.iso !== picked?.iso && !stamps.has(c.iso));
    const from = open.length ? open : COUNTRIES;
    pick(byIso.get(from[Math.floor(Math.random() * from.length)].iso)!, true);
  });
  document.querySelectorAll<HTMLElement>('.ledger-btn').forEach((b) => b.addEventListener('click', () => {
    $('travel-map').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    pick(byIso.get(b.dataset.iso!)!, true);
  }));

  // ── Pointer ──────────────────────────────────────────────────────────────
  const drag = new Map<number, { x: number; y: number }>();
  let moved = 0, pinch = 0;
  const local = (e: PointerEvent): LonLat => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function hit([x, y]: LonLat, slack: number): GlobeCountry | null {
    aim();
    // Small countries first, by distance to their marker.
    let best: GlobeCountry | null = null, bd = slack;
    for (const w of byIso.values()) {
      if (!facing(w.c) || !tiny(w)) continue;
      const q = proj(w.c)!, d = Math.hypot(q[0] - x, q[1] - y);
      if (d < bd) { bd = d; best = w; }
    }
    if (best) return best;
    if (Math.hypot(x - W / 2, y - H / 2) > base * zoom) return null;
    const p = proj.invert!([x, y]);
    return (p && world.find((w) => geoContains(w.g as never, p))) || null;
  }
  cv.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    drag.set(e.pointerId, { x: e.clientX, y: e.clientY });
    cv.setPointerCapture(e.pointerId);
    if (drag.size === 1) moved = 0;
    pinch = 0; vx = vy = 0; flight = null; spinning = false;
    cv.classList.add('is-drag');
  });
  cv.addEventListener('pointermove', (e) => {
    const p = drag.get(e.pointerId);
    if (!p) {
      if (e.pointerType !== 'mouse') return;
      const h = hit(local(e), 9);
      if (h !== hover) { hover = h; cv.classList.toggle('is-over', !!h); kick(); }
      return;
    }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    if (drag.size === 2) {
      const [a, b] = [...drag.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) zoom = clamp(zoom * (d / pinch), 0.9, 6);
      pinch = d;
    } else {
      const k = 180 / (Math.PI * base * zoom);
      vx = reduced ? 0 : -dx * k; vy = reduced ? 0 : dy * k;
      lon -= dx * k; lat = clamp(lat + dy * k, -80, 80);
    }
    kick();
  });
  const release = (e: PointerEvent) => {
    if (!drag.delete(e.pointerId)) return;
    cv.classList.toggle('is-drag', drag.size > 0);
    if (e.type === 'pointerup' && moved < 7 && !drag.size) {
      vx = vy = 0;
      const w = hit(local(e), e.pointerType === 'mouse' ? 10 : 22);
      if (w) pick(w);
    }
    kick();
  };
  cv.addEventListener('pointerup', release);
  cv.addEventListener('pointercancel', release);
  cv.addEventListener('pointerleave', () => { if (hover) { hover = null; kick(); } });
  document.querySelectorAll<HTMLElement>('[data-zoom]').forEach((b) => b.addEventListener('click', () => {
    spinning = false; flight = null;
    zoom = clamp(zoom * Number(b.dataset.zoom), 0.9, 6); kick();
  }));

  new ResizeObserver(() => { fit(); kick(); }).observe(cv);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) kick(); }).observe(cv);
  fit(); showStamps(); kick();
}
