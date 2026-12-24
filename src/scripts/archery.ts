// ── Archery range ──────────────────────────────────────────────────────────
// Mouse: the sight follows the pointer; hold to draw, release to loose. Touch: drag
// anywhere and the sight moves with your finger, so the finger never covers the target.
// Keys: arrows aim, hold Space. Holding too long tires the arm and the sight shakes.
// The loop runs only during a round; the resting scene is one still frame.
const ARROWS = 6, FULL_DRAW = 0.8, TIRE = 2.4, FLIGHT = 0.42;
const STORE = 'ec-archery-best';
const RINGS = ['#f4f4f4', '#d9d9de', '#3a3a42', '#26262d', '#7D1426', '#9b1a31', '#C41E3A', '#E03050', '#ffb3c0', '#fff'];

export function initArchery() {
  const root = document.getElementById('range'), cv = document.getElementById('range-canvas') as HTMLCanvasElement | null;
  const ctx = cv?.getContext('2d');
  if (!root || !cv || !ctx) return;
  const $ = (id: string) => document.getElementById(id)!;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let W = 0, H = 0, R = 0, cx = 0, cy = 0;
  let live = false, raf = 0, last = 0, time = 0;
  let ax = 0, ay = 0;                    // aim, in target radii from the centre
  let drawn = -1;                        // seconds held, or -1
  let wind = 0, score = 0;
  let stuck: { x: number; y: number }[] = [];
  let shot: { t: number; x: number; y: number; sx: number; sy: number } | null = null;
  let flash = { text: '', t: 9 };
  const keys = new Set<string>();
  const gusts = Array.from({ length: 26 }, () => ({ x: Math.random(), y: Math.random(), s: 0.5 + Math.random() }));

  const readBest = () => { try { return Number(localStorage.getItem(STORE)) || 0; } catch { return 0; } };
  const showBest = () => { const b = readBest(); $('range-best').textContent = b ? String(b) : '—'; };
  const windText = () => `${wind < 0 ? '←' : '→'} ${Math.abs(wind).toFixed(1)} m/s`;

  function fit() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = cv!.clientWidth; H = cv!.clientHeight;
    cv!.width = Math.round(W * dpr); cv!.height = Math.round(H * dpr);
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    R = Math.min(W, H) * (W < 640 ? 0.3 : 0.31);
    cx = W < 900 ? W / 2 : W * 0.6; cy = W < 640 ? H * 0.33 : H * 0.45;
  }
  // Breathing sway, wider once the arm tires.
  function sway() {
    if (drawn < 0) return [0, 0];
    const tired = Math.max(0, drawn - TIRE), a = 0.045 + tired * 0.05, k = reduced ? 0.4 : 1;
    return [k * (a * Math.sin(time * 2.1) + tired * 0.03 * Math.sin(time * 31)), k * (a * Math.cos(time * 1.7 + 1) + tired * 0.03 * Math.cos(time * 27))];
  }

  function arrowAt(x: number, y: number) {
    // Stuck in the target, seen from behind: shaft foreshortened, three vanes.
    ctx!.strokeStyle = '#0a0a0a'; ctx!.lineWidth = 5; ctx!.beginPath(); ctx!.moveTo(x, y); ctx!.lineTo(x + 5, y + 14); ctx!.stroke();
    ctx!.strokeStyle = '#fff'; ctx!.lineWidth = 2.5; ctx!.stroke();
    ctx!.fillStyle = '#0FB3D1';
    for (const a of [-1.6, 0.5, 2.6]) { ctx!.beginPath(); ctx!.moveTo(x + 5, y + 14); ctx!.lineTo(x + 5 + Math.cos(a) * 10, y + 14 + Math.sin(a) * 10); ctx!.lineTo(x + 5 + Math.cos(a + 0.5) * 7, y + 14 + Math.sin(a + 0.5) * 7); ctx!.fill(); }
  }

  function draw() {
    const g = ctx!;
    g.clearRect(0, 0, W, H);
    // Range floor in perspective.
    const hz = cy + R * 0.75;
    g.strokeStyle = 'rgba(196,30,58,0.34)'; g.lineWidth = 1; g.beginPath();
    for (let i = -14; i <= 14; i++) { g.moveTo(cx + i * R * 0.22, hz); g.lineTo(cx + i * R * 1.6, H + 40); }
    for (let i = 0; i < 9; i++) { const y = hz + (H - hz) * (i / 8) ** 2; g.moveTo(0, y); g.lineTo(W, y); }
    g.stroke();
    // Wind: streaks drifting its way.
    if (wind) {
      g.fillStyle = 'rgba(255,255,255,0.34)'; g.font = "13px 'JetBrains Mono', monospace";
      for (const p of gusts) g.fillText(wind < 0 ? '‹' : '›', p.x * W, p.y * hz);
    }
    // Stand and target.
    g.strokeStyle = '#3a3a42'; g.lineWidth = 8; g.beginPath();
    g.moveTo(cx - R * 0.3, cy); g.lineTo(cx - R * 0.72, cy + R * 1.5); g.moveTo(cx + R * 0.3, cy); g.lineTo(cx + R * 0.72, cy + R * 1.5); g.stroke();
    RINGS.forEach((c, i) => { g.beginPath(); g.arc(cx, cy, R * (1 - i / 10), 0, 7); g.fillStyle = c; g.fill(); g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1; g.stroke(); });
    for (const s of stuck) arrowAt(cx + s.x * R, cy + s.y * R);

    if (shot) {
      const t = Math.min(1, shot.t / FLIGHT), e = 1 - (1 - t) ** 2;
      const x = shot.sx + (cx + shot.x * R - shot.sx) * e, y = shot.sy + (cy + shot.y * R - shot.sy) * e - Math.sin(Math.PI * t) * R * 0.25;
      const k = 1 - e * 0.9;
      g.strokeStyle = '#fff'; g.lineWidth = 2 + 5 * k; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 8 * k, y + 150 * k + 12); g.stroke();
    } else if (live) {
      const [sx, sy] = sway(), x = cx + (ax + sx) * R, y = cy + (ay + sy) * R;
      const pull = drawn < 0 ? 0 : Math.min(1, drawn / FULL_DRAW), r = 34 - pull * 18;
      g.lineWidth = 5; g.strokeStyle = 'rgba(0,0,0,0.6)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke();
      g.lineWidth = 2; g.strokeStyle = '#fff'; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke();
      // Draw gauge around the sight: a full ring means full power.
      g.lineWidth = 5; g.strokeStyle = '#0FB3D1'; g.beginPath(); g.arc(x, y, r + 6, -Math.PI / 2, -Math.PI / 2 + pull * Math.PI * 2); g.stroke();
      g.fillStyle = '#0a0a0a'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); g.fillStyle = '#0FB3D1'; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill();
      // Bow and string, bending as it is drawn.
      const bx = W / 2, by = H + 30, bw = Math.min(W * 0.42, 330);
      g.strokeStyle = '#C41E3A'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(bx - bw + pull * 34, by - 24 + pull * 26); g.quadraticCurveTo(bx, by - 175 - pull * 14, bx + bw - pull * 34, by - 24 + pull * 26); g.stroke();
      g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(bx - bw + pull * 34, by - 24 + pull * 26); g.lineTo(bx, by - 40 + pull * 60); g.lineTo(bx + bw - pull * 34, by - 24 + pull * 26); g.stroke();
      g.lineWidth = 4; g.beginPath(); g.moveTo(bx, by - 40 + pull * 60); g.lineTo(bx + (x - bx) * 0.16, by - 185 + pull * 60); g.stroke(); g.lineCap = 'butt';
    }
    if (flash.t < 1.1) {
      g.globalAlpha = Math.min(1, (1.1 - flash.t) * 3); g.fillStyle = '#fff'; g.strokeStyle = '#0a0a0a'; g.lineWidth = 8; g.lineJoin = 'round';
      g.font = `700 ${Math.round(R * 0.62)}px 'Space Grotesk', sans-serif`; g.textAlign = 'center';
      const y = cy - R * 0.2 - flash.t * 34; g.strokeText(flash.text, cx, y); g.fillText(flash.text, cx, y);
      g.textAlign = 'left'; g.globalAlpha = 1;
    }
  }

  function loose() {
    const pull = Math.min(1, drawn / FULL_DRAW), [sx, sy] = sway();
    const px = cx + (ax + sx) * R;
    drawn = -1;
    // A weak draw drops short; the wind drifts every arrow.
    shot = { t: 0, x: ax + sx + wind * 0.075, y: ay + sy + (1 - pull) * 1.5, sx: W / 2 + (px - W / 2) * 0.2, sy: H };
  }
  function land() {
    const { x, y } = shot!, d = Math.hypot(x, y), pts = d >= 1 ? 0 : 10 - Math.floor(d * 10);
    shot = null;
    if (pts) stuck.push({ x, y });
    score += pts; arrows++;
    flash = { text: pts ? String(pts) : 'Miss', t: 0 };
    $('range-score').textContent = String(score);
    $('range-say').textContent = pts ? `${pts} points` : 'Miss';
    if (arrows < ARROWS) newWind();
    else setTimeout(finish, 1100);
    $('range-arrow').textContent = String(Math.min(ARROWS, arrows + 1));
  }
  let arrows = 0;
  function newWind() { wind = Math.round((Math.random() * 8 - 4) * 10) / 10 || 1.2; $('range-wind').textContent = windText(); }

  function frame(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt; flash.t += dt;
    if (drawn >= 0) drawn += dt;
    const k = dt * 0.9;
    if (keys.has('ArrowLeft')) ax -= k; if (keys.has('ArrowRight')) ax += k;
    if (keys.has('ArrowUp')) ay -= k; if (keys.has('ArrowDown')) ay += k;
    if (!reduced) for (const p of gusts) { p.x += (wind * p.s * dt) / 22; if (p.x > 1.02) p.x = -0.02; if (p.x < -0.02) p.x = 1.02; }
    if (shot) { shot.t += dt; if (shot.t >= FLIGHT) land(); }
    draw();
    if (live) raf = requestAnimationFrame(frame);
  }
  function start() {
    live = true; score = 0; arrows = 0; stuck = []; shot = null; drawn = -1; ax = 0; ay = 0.4; flash.t = 9; keys.clear();
    $('range-score').textContent = '0'; $('range-arrow').textContent = '1';
    newWind(); root!.classList.add('is-live');
    cv!.tabIndex = 0; cv!.focus({ preventScroll: true });
    last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
  }
  function finish() {
    if (!live) return;
    const best = readBest(), record = score > best;
    if (record) { try { localStorage.setItem(STORE, String(score)); } catch { /* storage blocked: no best score kept */ } }
    stop();
    $('range-title').textContent = `${score} / 60`;
    $('range-help').textContent = record && best ? `New best. The old one was ${best}.` : score >= 48 ? 'That is a tidy group.' : score >= 30 ? 'Not bad. Watch the wind on the next one.' : 'The wind won this one.';
    $('range-say').textContent = `Round over. ${score} out of 60.`;
    showBest(); $('range-go').textContent = 'Shoot again →'; $('range-go').focus({ preventScroll: true });
  }
  function stop() { live = false; cancelAnimationFrame(raf); root!.classList.remove('is-live'); cv!.tabIndex = -1; drawn = -1; shot = null; draw(); }

  const ready = () => live && !shot && drawn < 0 && arrows < ARROWS;
  let px = 0, py = 0;
  cv.addEventListener('pointerdown', (e) => {
    if (!ready() || e.button !== 0) return;
    cv.setPointerCapture(e.pointerId); px = e.clientX; py = e.clientY; drawn = 0;
  });
  cv.addEventListener('pointermove', (e) => {
    if (!live) return;
    if (e.pointerType === 'mouse') { const r = cv.getBoundingClientRect(); ax = (e.clientX - r.left - cx) / R; ay = (e.clientY - r.top - cy) / R; }
    else if (drawn >= 0) { ax += ((e.clientX - px) * 0.9) / R; ay += ((e.clientY - py) * 0.9) / R; px = e.clientX; py = e.clientY; }
  });
  cv.addEventListener('pointerup', () => { if (drawn >= 0) loose(); });
  cv.addEventListener('pointercancel', () => { drawn = -1; });
  cv.addEventListener('keydown', (e) => {
    if (!live) return;
    if (e.key === ' ') { e.preventDefault(); if (!e.repeat && ready()) drawn = 0; }
    else if (e.key.startsWith('Arrow')) { e.preventDefault(); keys.add(e.key); }
    else if (e.key === 'Escape') { stop(); $('range-go').focus(); }
  });
  cv.addEventListener('keyup', (e) => { keys.delete(e.key); if (e.key === ' ' && drawn >= 0) loose(); });
  cv.addEventListener('blur', () => { keys.clear(); drawn = -1; });
  $('range-go').addEventListener('click', start);
  // Walking away ends the round, so nothing runs off screen.
  new IntersectionObserver(([e]) => { if (!e.isIntersecting && live) stop(); }).observe(cv);
  new ResizeObserver(() => { fit(); if (!live) draw(); }).observe(cv);
  showBest(); fit(); draw();
}
