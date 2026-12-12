// ── 404 numeral filled with red static ────────────────────────────────────
// Ported from the Visuals kit part frontend-templates/lib/parts/static-field.js
// (inspiration: red-static.html): slow value noise, ordered-dithered into hard
// pixels, in the canvas's CSS `color` (var(--accent)). Here it is clipped to the
// shape of the "404" digits and outlined, so it never sits under reading text.
//
//   motion   a slow drift, redrawn every third frame; pauses off screen and in
//            hidden tabs; reduced motion draws one still frame.
//   budget   if the median work per redraw over the first 30 redraws is above
//            BUDGET_MS, it stops on its last frame.
//   fallback no 2D canvas: the canvas is removed; the outlined HTML numeral stays.

const BUDGET_MS = 12;
const PX = 5; // size of one dithered "pixel" in CSS px

export function initStaticNumeral(cv: HTMLCanvasElement) {
  const ctx = cv.getContext('2d');
  if (!ctx) { cv.remove(); return; }
  const host = cv.parentElement!;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const col = (getComputedStyle(cv).color.match(/\d+(\.\d+)?/g) || ['196', '30', '58']).slice(0, 3).map(Number);
  const ALPHA = [0, 70, 130, 200].map((a) => Math.round(a * 0.53)); // kit value: at most 0.42
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
  const H = new Uint8Array(512);
  for (let i = 0, s = 5; i < 512; i++) { s = (s * 16807) % 2147483647; H[i] = s & 255; }
  const h = (a: number, b: number) => H[(H[a & 255] + b) & 255];
  function n2(x: number, y: number) {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
    const top = a + (b - a) * u;
    return (top + (c + (d - c) * u - top) * v) / 255;
  }
  const fbm = (x: number, y: number) => 0.5 * n2(x, y) + 0.25 * n2(x * 2.03 + 9, y * 2.03) + 0.125 * n2(x * 4.1, y * 4.1 + 5) + 0.0625 * n2(x * 8.3 + 3, y * 8.3);

  const low = document.createElement('canvas');
  const lg = low.getContext('2d')!;
  let img: ImageData, lw = 1, lh = 1, Wc = 1, Hc = 1, dpr = 1;
  const font = getComputedStyle(host);

  function fit() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    Wc = host.clientWidth; Hc = host.clientHeight;
    cv.width = Math.max(1, Math.round(Wc * dpr)); cv.height = Math.max(1, Math.round(Hc * dpr));
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    lw = low.width = Math.max(1, Math.ceil(Wc / PX)); lh = low.height = Math.max(1, Math.ceil(Hc / PX));
    img = lg.createImageData(lw, lh);
  }

  // The digits, sized to fill the box, in the page's display face.
  function digits(mode: 'fill' | 'stroke') {
    const c = ctx!;
    const weight = font.fontWeight || '700';
    const family = font.fontFamily || 'sans-serif';
    let size = Hc * 1.12;
    c.font = `${weight} ${size}px ${family}`;
    const w = c.measureText('404').width;
    if (w > Wc * 0.98) { size *= (Wc * 0.98) / w; c.font = `${weight} ${size}px ${family}`; }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const m = c.measureText('404');
    const y = Hc / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    if (mode === 'fill') { c.fillStyle = '#000'; c.fillText('404', Wc / 2, y); }
    else { c.lineWidth = 1.25; c.strokeStyle = `rgba(${col.join(',')},0.85)`; c.strokeText('404', Wc / 2, y); }
  }

  function draw(t: number) {
    const d = img.data;
    for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
      const u = x / lh, v = y / lh;
      let n = fbm(u * 2.4 + t * 0.02, v * 2.4 - t * 0.013);
      n = Math.max(0, n - 0.22) * 2.6 + 0.12 * Math.sin((y + t * 6) * 0.9) * 0.5;
      const q = Math.min(1, Math.max(0, n)) * 3, lo = Math.floor(q);
      const lev = Math.min(3, lo + (q - lo > BAYER[(x & 3) + (y & 3) * 4] ? 1 : 0)), k = (x + y * lw) * 4;
      d[k] = col[0]; d[k + 1] = col[1]; d[k + 2] = col[2]; d[k + 3] = ALPHA[lev];
    }
    lg.putImageData(img, 0, 0);
    const c = ctx!;
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, Wc, Hc);
    c.imageSmoothingEnabled = false;
    c.drawImage(low, 0, 0, lw * PX, lh * PX);
    c.globalCompositeOperation = 'destination-in'; // keep the static only inside the digits
    digits('fill');
    c.globalCompositeOperation = 'source-over';
    digits('stroke');
  }

  const start = () => {
    fit();
    let t = 8;
    draw(t);
    host.classList.add('is-live');
    let rt = 0, stopped = reduced;
    window.addEventListener('resize', () => { window.clearTimeout(rt); rt = window.setTimeout(() => { fit(); if (stopped) draw(t); }, 120); });
    if (reduced) return;
    let raf = 0, frame = 0, last = 0, visible = true;
    const samples: number[] = [];
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (!visible || document.hidden) { last = 0; return; }
      const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
      last = now; t += dt;
      if (frame++ % 3) return;
      const t0 = performance.now();
      draw(t);
      if (samples.length < 30) {
        samples.push(performance.now() - t0);
        if (samples.length === 30) {
          const med = samples.slice().sort((a, b) => a - b)[15];
          cv.dataset.frameMs = med.toFixed(1);
          if (med > BUDGET_MS) { stopped = true; cancelAnimationFrame(raf); cv.dataset.slow = ''; }
        }
      }
    };
    raf = requestAnimationFrame(tick);
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(cv);
  };

  // Wait for the display face so the digit shapes are the real ones.
  const fam = font.fontFamily.split(',')[0].trim();
  (document.fonts?.load ? document.fonts.load(`700 64px ${fam}`).catch(() => null) : Promise.resolve()).then(start);
}
