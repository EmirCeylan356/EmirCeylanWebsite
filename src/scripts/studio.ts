// ── Style B, "Studio": brush, colour worlds, table ─────────────────────────
export {}; // a module, so its names stay out of the global scope
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ── Brush ──────────────────────────────────────────────────────────────────
// A row of bristles, each with its own shade and its own load of paint that runs out along
// the stroke. The mouse paints as it moves (thicker while pressed); a finger paints
// sideways, and an up-down swipe still scrolls.
const hero = document.getElementById('hero')!, cv = document.getElementById('paint') as HTMLCanvasElement, ctx = cv.getContext('2d')!;
let pot = 1;
const N = 44;
const bristles = Array.from({ length: N }, (_, i) => ({ o: i / (N - 1) - 0.5, shade: Math.random(), load: 0.45 + Math.random() * 0.55, w: 0.6 + Math.random() }));

function fit() {
  const dpr = Math.min(devicePixelRatio || 1, 2), old = document.createElement('canvas');
  old.width = cv.width; old.height = cv.height;
  if (cv.width && cv.height) old.getContext('2d')!.drawImage(cv, 0, 0);
  cv.width = Math.round(cv.clientWidth * dpr); cv.height = Math.round(cv.clientHeight * dpr);
  if (old.width && old.height) ctx.drawImage(old, 0, 0, cv.width, cv.height); // keep the painting on resize
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.lineCap = 'round';
}
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

interface Stroke { x: number; y: number; a: number; len: number; width: number; color: number[] }
function begin(x: number, y: number, width: number, n = pot): Stroke {
  return { x, y, a: NaN, len: 0, width, color: rgb(getComputedStyle(root).getPropertyValue(`--p${n}`).trim()) };
}
function extend(s: Stroke, x: number, y: number, max: number) {
  const dx = x - s.x, dy = y - s.y, d = Math.hypot(dx, dy);
  if (d < 3) return;
  const want = Math.atan2(dy, dx);
  const from = Number.isNaN(s.a) ? want : s.a;
  const to = from + Math.atan2(Math.sin(want - from), Math.cos(want - from)) * 0.5; // the head turns, it doesn't snap
  for (const b of bristles) {
    const left = 1 - s.len / (max * b.load);
    if (left <= 0) continue;
    const k = b.o * s.width, m = (b.shade - 0.5) * 62;
    ctx.strokeStyle = `rgba(${s.color.map((c) => Math.max(0, Math.min(255, c + m)) | 0).join()},${Math.min(0.92, left * 1.6)})`;
    ctx.lineWidth = (s.width / N) * 1.9 * b.w;
    ctx.beginPath();
    ctx.moveTo(s.x - Math.sin(from) * k, s.y + Math.cos(from) * k);
    ctx.lineTo(x - Math.sin(to) * k, y + Math.cos(to) * k);
    ctx.stroke();
  }
  s.x = x; s.y = y; s.a = to; s.len += d;
}

// Opening strokes, so the page arrives already painted on.
function opening() {
  const W = cv.clientWidth, H = cv.clientHeight, big = Math.min(W, H) * 0.24;
  const plan = [
    { n: 2, w: big, at: (t: number) => [W * (0.3 + 0.62 * t), H * (0.3 - 0.1 * Math.sin(t * 5))] },
    { n: 3, w: big * 0.8, at: (t: number) => [W * (0.02 + 0.5 * t), H * (0.66 + 0.08 * Math.sin(t * 6))] },
    { n: 1, w: big * 0.7, at: (t: number) => [W * (0.98 - 0.42 * t), H * (0.6 + 0.14 * Math.sin(t * 4 + 1))] },
  ];
  const run = plan.map((p) => ({ p, s: begin(p.at(0)[0], p.at(0)[1], p.w, p.n) }));
  const step = (t: number) => run.forEach(({ p, s }, i) => {
    const k = Math.max(0, Math.min(1, t * 1.5 - i * 0.25));
    if (k > 0) extend(s, p.at(k)[0], p.at(k)[1], W * 0.95);
  });
  if (reduced) { for (let t = 0; t <= 1; t += 0.01) step(t); return; }
  const t0 = performance.now(), mine = ++opened;
  const frame = (now: number) => { if (mine !== opened) return; const t = Math.min(1, (now - t0) / 1500); step(t); if (t < 1) requestAnimationFrame(frame); };
  requestAnimationFrame(frame);
}
let opened = 0;
const clear = () => { opened++; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.restore(); };

let stroke: Stroke | null = null, down = false;
const at = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const; };
const width = () => Math.min(cv.clientWidth, cv.clientHeight) * (down ? 0.17 : 0.07);
hero.addEventListener('pointerdown', (e) => { if ((e.target as Element).closest('button, a')) return; down = true; stroke = begin(...at(e), width()); });
hero.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse' && !down) return;
  const [x, y] = at(e);
  // The brush re-loads itself when it runs dry.
  if (!stroke || stroke.len > 1500) stroke = begin(x, y, width());
  extend(stroke, x, y, 1500);
});
addEventListener('pointerup', () => { down = false; stroke = null; });
addEventListener('pointercancel', () => { down = false; stroke = null; });
hero.addEventListener('pointerleave', () => { stroke = null; });
document.getElementById('wipe')!.addEventListener('click', clear);
const pots = [...document.querySelectorAll<HTMLElement>('[data-pot]')];
pots.forEach((b) => b.addEventListener('click', () => { pot = Number(b.dataset.pot); pots.forEach((o) => o.setAttribute('aria-pressed', String(o === b))); }));

// ── Colour worlds ──────────────────────────────────────────────────────────
const picks = [...document.querySelectorAll<HTMLElement>('.worlds [data-world]')];
function setWorld(id: string) {
  root.dataset.world = id;
  picks.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.world === id)));
  clear(); opening();
}
picks.forEach((b) => b.addEventListener('click', async () => {
  const id = b.dataset.world!;
  if (id === root.dataset.world) return;
  // Hidden artworks load lazily: fetch this one first, but don't hold the click for long.
  const art = document.querySelector<HTMLImageElement>(`[data-art="${id}"]`)!;
  art.loading = 'eager';
  await Promise.race([art.decode().catch(() => {}), new Promise((ok) => setTimeout(ok, 900))]);
  const r = b.getBoundingClientRect();
  root.style.setProperty('--cx', `${r.left + r.width / 2}px`); root.style.setProperty('--cy', `${r.top + r.height / 2}px`);
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (reduced || !doc.startViewTransition) setWorld(id); else doc.startViewTransition(() => setWorld(id));
}));

// ── Table ──────────────────────────────────────────────────────────────────
const pile = document.getElementById('pile')!;
let top = 20, held: { li: HTMLElement; x: number; y: number; dx: number; dy: number } | null = null;
pile.addEventListener('pointerdown', (e) => {
  const li = (e.target as Element).closest('li');
  if (!li || e.button !== 0) return;
  held = { li, x: e.clientX, y: e.clientY, dx: parseFloat(li.style.getPropertyValue('--dx')) || 0, dy: parseFloat(li.style.getPropertyValue('--dy')) || 0 };
  li.style.zIndex = String(++top); li.classList.add('up'); li.setPointerCapture(e.pointerId);
});
pile.addEventListener('pointermove', (e) => {
  if (!held) return;
  held.li.style.setProperty('--dx', `${held.dx + e.clientX - held.x}px`); held.li.style.setProperty('--dy', `${held.dy + e.clientY - held.y}px`);
});
const let_go = () => { held?.li.classList.remove('up'); held = null; };
pile.addEventListener('pointerup', let_go);
pile.addEventListener('pointercancel', let_go);

fit(); opening();
let lastW = cv.clientWidth;
addEventListener('resize', () => { if (cv.clientWidth !== lastW) { lastW = cv.clientWidth; fit(); } }); // height-only changes are a phone's URL bar
