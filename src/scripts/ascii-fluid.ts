// ── Red ASCII fluid background ────────────────────────────────────────────
// Replaces the cursor grid (2026-12-12). A small stable-fluids solver whose dye
// is printed as characters, ported from the Visuals kit part
// frontend-templates/lib/parts/ascii-field.js (inspiration: ascii-fluid.html).
//
//   colour   the canvas's CSS `color` (var(--accent)), tinted by alpha only; glyphs in
//            JetBrains Mono.
//   reading  behind any line of text the fluid drops to its faintest, lightest glyphs
//            (alpha 0.08), so text keeps WCAG AA contrast wherever the dye flows: the
//            fluid parts around the words. Checked by scripts/fluid-contrast.mjs.
//   motion   the pointer stirs it; when the pointer is idle one slow stream wanders.
//            Scrolling drags the fluid with the page; a tap stirs it where it lands.
//            Phones and coarse pointers get the wander at 30 fps. It pauses while the
//            tab is hidden. Reduced motion draws one settled still frame and stops.
//   budget   if the median work per frame over the first 90 frames is above
//            BUDGET_MS, it stops and keeps its last frame.
//   fallback no 2D canvas: the plain page background stays.
//
// The canvas is decorative and aria-hidden. It sits under the vignette and content.

const RAMP = ['·', ':', '+', 'x', '*', '%', '#', '@'];
const TINTS = 8;
const ALPHA_MIN = 0.08;  // faintest glyph (also the only tint drawn behind text)
const ALPHA_MAX = 0.62;  // densest glyph: well under the text it sits behind
const BUDGET_MS = 9;     // median work per frame before it gives up

export function initAsciiFluid() {
  const cv = document.getElementById('ascii-fluid') as HTMLCanvasElement | null;
  if (!cv) return;
  const ctx = cv.getContext('2d');
  if (!ctx) { cv.remove(); return; }

  const mq = (q: string) => window.matchMedia(q).matches;
  const reduced = mq('(prefers-reduced-motion: reduce)');
  const coarse = mq('(pointer: coarse), (hover: none)');
  const small = mq('(max-width: 800px)');
  const fps = coarse || small ? 30 : 60;

  const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
  const rgb = (getComputedStyle(cv).color.match(/\d+(\.\d+)?/g) || ['196', '30', '58']).slice(0, 3).join(',');
  const MONO = "'JetBrains Mono', ui-monospace, monospace";

  // Character cell in CSS px: a little larger on phones so the field stays airy.
  const cell = small ? 13 : 12;
  let dpr = 1, Wc = 0, Hc = 0, W = 0, H = 0, cw = 1;
  let u: Float32Array, v: Float32Array, u0: Float32Array, v0: Float32Array;
  let d: Float32Array, d0: Float32Array, p: Float32Array, div: Float32Array, curl: Float32Array;
  let atlas: HTMLCanvasElement | null = null, acell = 0;

  function fit() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    Wc = cv!.clientWidth; Hc = cv!.clientHeight;
    cv!.width = Math.max(1, Math.round(Wc * dpr));
    cv!.height = Math.max(1, Math.round(Hc * dpr));
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Solver grid: about one cell per 10 px, 40–150 columns.
    W = clamp(Math.round(Wc / 10), 40, 150);
    H = Math.max(20, Math.round((W * Hc) / Math.max(1, Wc)));
    cw = Wc / W;
    const n = W * H;
    u = new Float32Array(n); v = new Float32Array(n); u0 = new Float32Array(n); v0 = new Float32Array(n);
    d = new Float32Array(n); d0 = new Float32Array(n); p = new Float32Array(n); div = new Float32Array(n); curl = new Float32Array(n);
    atlas = null;
  }

  function splat(x: number, y: number, fx: number, fy: number, amt: number, r: number) {
    const R = Math.ceil(r * 2.4);
    const x0 = Math.max(1, Math.floor(x - R)), x1 = Math.min(W - 2, Math.ceil(x + R));
    const y0 = Math.max(1, Math.floor(y - R)), y1 = Math.min(H - 2, Math.ceil(y + R));
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const dx = i - x, dy = j - y, g = Math.exp(-(dx * dx + dy * dy) / (r * r)), k = i + j * W;
      u[k] += fx * g; v[k] += fy * g; d[k] = Math.min(1.5, d[k] + amt * g);
    }
  }
  function sample(f: Float32Array, x: number, y: number) {
    x = clamp(x, 0, W - 1.001); y = clamp(y, 0, H - 1.001);
    const i = x | 0, j = y | 0, fx = x - i, fy = y - j, k = i + j * W;
    return (f[k] * (1 - fx) + f[k + 1] * fx) * (1 - fy) + (f[k + W] * (1 - fx) + f[k + W + 1] * fx) * fy;
  }
  function advect(dst: Float32Array, src: Float32Array, dt: number, keep: number) {
    for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
      const k = i + j * W;
      dst[k] = sample(src, i - dt * u0[k], j - dt * v0[k]) * keep;
    }
  }
  function simulate(dt: number) {
    let i: number, j: number, k: number;
    // Scroll drag: the page moving past pushes the fluid the same way, then fades.
    if (scrollKick) {
      const f = clamp(scrollKick, -400, 400) * -0.05;
      for (k = 0; k < v.length; k++) v[k] += f;
      scrollKick = 0;
    }
    for (j = 1; j < H - 1; j++) for (i = 1; i < W - 1; i++) { k = i + j * W; curl[k] = 0.5 * (v[k + 1] - v[k - 1] - u[k + W] + u[k - W]); }
    for (j = 2; j < H - 2; j++) for (i = 2; i < W - 2; i++) {
      k = i + j * W;
      const gx = 0.5 * (Math.abs(curl[k + 1]) - Math.abs(curl[k - 1]));
      const gy = 0.5 * (Math.abs(curl[k + W]) - Math.abs(curl[k - W]));
      const n = Math.hypot(gx, gy) + 1e-5;
      u[k] += (16 * dt * gy / n) * curl[k]; v[k] -= (16 * dt * gx / n) * curl[k];
    }
    const keepV = Math.exp(-dt * 0.9), keepD = Math.exp(-dt * 0.42);
    u0.set(u); v0.set(v); advect(u, u0, dt, keepV); advect(v, v0, dt, keepV);
    for (j = 1; j < H - 1; j++) for (i = 1; i < W - 1; i++) { k = i + j * W; div[k] = -0.5 * (u[k + 1] - u[k - 1] + v[k + W] - v[k - W]); }
    p.fill(0);
    for (let it = 0; it < 12; it++) for (j = 1; j < H - 1; j++) for (i = 1; i < W - 1; i++) {
      k = i + j * W; p[k] = (div[k] + p[k - 1] + p[k + 1] + p[k - W] + p[k + W]) * 0.25;
    }
    for (j = 1; j < H - 1; j++) for (i = 1; i < W - 1; i++) { k = i + j * W; u[k] -= 0.5 * (p[k + 1] - p[k - 1]); v[k] -= 0.5 * (p[k + W] - p[k - W]); }
    u0.set(u); v0.set(v); d0.set(d); advect(d, d0, dt, keepD);
  }

  // Pointer (window-wide: the canvas itself takes no pointer events)
  let time = 0, scrollKick = 0;
  const ptr = { x: 0, y: 0, at: -1e9, seen: false };
  let lx: number | null = null, ly = 0, wx: number | null = null, wy = 0;
  function stroke(ax: number, ay: number, bx: number, by: number, dt: number, gain: number) {
    const len = Math.hypot(bx - ax, by - ay);
    if (len < 0.02) return;
    const n = Math.min(24, Math.ceil(len / 0.8)), vx = (bx - ax) / dt, vy = (by - ay) / dt;
    const amt = (gain * clamp(Math.hypot(vx, vy) / 28, 0, 1) * 0.62) / Math.sqrt(n);
    for (let i = 1; i <= n; i++) { const t = i / n; splat(ax + (bx - ax) * t, ay + (by - ay) * t, (vx * 0.2) / n, (vy * 0.2) / n, amt, 2.3); }
  }
  function emit(t: number, dt: number) {
    if (ptr.seen && t - ptr.at < 1.4) {
      const x = ptr.x / cw, y = ptr.y / cw;
      if (lx !== null) stroke(lx, ly, x, y, dt, 1);
      lx = x; ly = y; wx = null; return;
    }
    lx = null;
    // One slow wandering stream, kept off the left text column on wide screens.
    const ex = W * (0.6 + 0.3 * Math.sin(t * 0.37) + 0.07 * Math.sin(t * 1.3 + 1));
    const ey = H * (0.5 + 0.32 * Math.sin(t * 0.53 + 0.7) + 0.06 * Math.cos(t * 1.7));
    if (wx !== null) stroke(wx, wy, ex, ey, dt, 0.6);
    wx = ex; wy = ey;
  }

  function buildAtlas() {
    const px = Math.ceil(cell * dpr), a = document.createElement('canvas');
    a.width = px * RAMP.length; a.height = px * TINTS;
    const g = a.getContext('2d')!;
    g.font = `${Math.round(px * 1.02)}px ${MONO}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let t = 0; t < TINTS; t++) {
      g.fillStyle = `rgba(${rgb},${(ALPHA_MIN + (ALPHA_MAX - ALPHA_MIN) * t / (TINTS - 1)).toFixed(3)})`;
      RAMP.forEach((ch, i) => g.fillText(ch, px * (i + 0.5), px * (t + 0.55)));
    }
    atlas = a; acell = px;
  }
  // Text boxes, in document coordinates, refreshed every 1.5 s and on resize.
  // Text inside fixed layers (the header) is skipped: it sits on its own panel.
  // Text inside sticky elements (the /uses index rail) moves with the element, not
  // the document, so it is stored relative to that element and placed each draw.
  let textBoxes: Float32Array = new Float32Array(0);
  let stickyText: { el: Element; boxes: Float32Array }[] = [];
  let mask = new Uint8Array(0);
  let lastCollect = 0;
  function collectText() {
    lastCollect = performance.now();
    const boxes: number[] = [];
    const fixedCache = new Map<Element, boolean>();
    const inFixed = (el: Element | null): boolean => {
      if (!el || el === document.body) return false;
      const hit = fixedCache.get(el);
      if (hit !== undefined) return hit;
      const v = getComputedStyle(el).position === 'fixed' || inFixed(el.parentElement);
      fixedCache.set(el, v);
      return v;
    };
    const stickyCache = new Map<Element, Element | null>();
    const stickyOf = (el: Element | null): Element | null => {
      if (!el || el === document.body) return null;
      const hit = stickyCache.get(el);
      if (hit !== undefined) return hit;
      const v = getComputedStyle(el).position === 'sticky' ? el : stickyOf(el.parentElement);
      stickyCache.set(el, v);
      return v;
    };
    const sticky = new Map<Element, { ox: number; oy: number; b: number[] }>();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.textContent && n.textContent.trim() && n.parentElement && !/^(SCRIPT|STYLE|NOSCRIPT)$/.test(n.parentElement.tagName))
        ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT,
    });
    const range = document.createRange();
    const sy = window.scrollY, sx = window.scrollX;
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (inFixed(n.parentElement)) continue;
      const st = stickyOf(n.parentElement);
      let rel: { ox: number; oy: number; b: number[] } | undefined;
      if (st) {
        rel = sticky.get(st);
        if (!rel) { const o = st.getBoundingClientRect(); rel = { ox: o.left, oy: o.top, b: [] }; sticky.set(st, rel); }
      }
      range.selectNodeContents(n);
      const rects = range.getClientRects();
      for (let i = 0; i < rects.length; i++) {
        const r = rects[i];
        if (r.width < 1 || r.height < 1) continue;
        if (rel) rel.b.push(r.left - rel.ox - 3, r.top - rel.oy - 3, r.right - rel.ox + 3, r.bottom - rel.oy + 3);
        else boxes.push(r.left + sx - 3, r.top + sy - 3, r.right + sx + 3, r.bottom + sy + 3);
      }
    }
    textBoxes = new Float32Array(boxes);
    stickyText = [...sticky].map(([el, v]) => ({ el, boxes: new Float32Array(v.b) }));
  }
  function buildMask(cols: number, rows: number) {
    if (mask.length !== cols * rows) mask = new Uint8Array(cols * rows); else mask.fill(0);
    // Mark the cells under one box given in viewport coordinates.
    const mark = (left: number, top: number, right: number, bottom: number) => {
      if (bottom < 0 || top > Hc || right < 0 || left > Wc) return;
      const c0 = Math.max(0, Math.floor(left / cell)), c1 = Math.min(cols - 1, Math.floor(right / cell));
      const r0 = Math.max(0, Math.floor(top / cell)), r1 = Math.min(rows - 1, Math.floor(bottom / cell));
      for (let r = r0; r <= r1; r++) mask.fill(1, r * cols + c0, r * cols + c1 + 1);
    };
    const sy = window.scrollY, sx = window.scrollX;
    const b = textBoxes;
    for (let i = 0; i < b.length; i += 4) mark(b[i] - sx, b[i + 1] - sy, b[i + 2] - sx, b[i + 3] - sy);
    for (const s of stickyText) {
      const o = s.el.getBoundingClientRect();
      const sb = s.boxes;
      for (let i = 0; i < sb.length; i += 4) mark(o.left + sb[i], o.top + sb[i + 1], o.left + sb[i + 2], o.top + sb[i + 3]);
    }
  }

  function draw() {
    if (!atlas) buildAtlas();
    const cols = Math.ceil(Wc / cell), rows = Math.ceil(Hc / cell), k = cell / cw;
    buildMask(cols, rows);
    ctx!.clearRect(0, 0, Wc, Hc);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const val = sample(d, (c + 0.5) * k, (r + 0.5) * k);
      if (val < 0.04) continue;
      const q = val > 1 ? 1 : val;
      let gi = Math.min(RAMP.length - 1, (q * RAMP.length) | 0), ti = Math.min(TINTS - 1, (q * TINTS) | 0);
      if (mask[r * cols + c]) { gi = gi < 2 ? gi : 2; ti = 0; } // behind text: faintest tint, light glyphs
      ctx!.drawImage(atlas!, gi * acell, ti * acell, acell, acell, c * cell, r * cell, cell, cell);
    }
  }

  // A settled frame: run the wander for a few seconds of simulated time, then draw.
  function settle(seconds: number) {
    const dt = 1 / 30;
    for (let s = 0; s < seconds * 30; s++) { time += dt; emit(time, dt); simulate(dt); }
    draw();
  }

  let lastW = 0;
  function refit() {
    // Ignore height-only changes from a phone's URL bar showing or hiding; the
    // canvas is 100lvh tall so it already covers the larger viewport.
    if (cv!.clientWidth === lastW && atlas) return;
    lastW = cv!.clientWidth;
    fit(); collectText();
    if (reduced) settle(4); else draw();
  }

  // Still (reduced motion, or stopped for being slow): the dye no longer moves, but
  // the page does. Redraw the same dye on scroll, at most once a frame, so text
  // scrolling into view still gets the faint tint under it.
  let stillWired = false;
  function holdStill() {
    if (stillWired) return;
    stillWired = true;
    let queued = 0;
    window.addEventListener('scroll', () => {
      if (queued) return;
      queued = requestAnimationFrame(() => {
        queued = 0;
        if (performance.now() - lastCollect > 1500) collectText();
        draw();
      });
    }, { passive: true });
  }

  const start = () => {
    fit(); lastW = Wc; collectText();
    if (reduced) { settle(4); holdStill(); return; }

    window.addEventListener('pointermove', (e) => {
      ptr.x = e.clientX; ptr.y = e.clientY; ptr.at = time; ptr.seen = true;
    }, { passive: true });
    window.addEventListener('pointerdown', (e) => {
      const x = e.clientX / cw, y = e.clientY / cw;
      for (let a = 0; a < 6; a++) {
        const ang = (a / 6) * Math.PI * 2;
        splat(x, y, Math.cos(ang) * 9, Math.sin(ang) * 9, 0.5, 2.6);
      }
    }, { passive: true });
    let lastY = window.scrollY;
    window.addEventListener('scroll', () => {
      const y = window.scrollY; scrollKick += (y - lastY) / cw; lastY = y;
    }, { passive: true });
    // Reveals and the hero's appearing words move text; re-measure as soon as they settle.
    // Throttled (at most every 250 ms, plus once after the last change), so text
    // that changes every frame, like a count-up, never leaves the mask stale for long.
    let pending = 0;
    const recollect = () => { pending = 0; collectText(); };
    const soon = () => {
      if (pending) return;
      const wait = Math.max(0, 250 - (performance.now() - lastCollect));
      pending = window.setTimeout(recollect, wait);
    };
    document.addEventListener('transitionend', soon, { passive: true });
    document.addEventListener('animationend', soon, { passive: true });
    // Scrambled and counted text (hero name, counters) changes width as it settles.
    new MutationObserver(soon).observe(document.body, { subtree: true, childList: true, characterData: true });

    const samples: number[] = [];
    let last = 0, raf = 0, stopped = false;
    const minGap = 1000 / fps - 2;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (last && now - last < minGap) return;
      const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / fps;
      last = now;
      const t0 = performance.now();
      if (t0 - lastCollect > 1500) collectText();
      time += dt; emit(time, dt); simulate(dt); draw();
      if (samples.length < 90) {
        samples.push(performance.now() - t0);
        if (samples.length === 90) {
          const med = samples.slice().sort((a, b) => a - b)[45];
          cv.dataset.frameMs = med.toFixed(1);
          if (med > BUDGET_MS) { stopped = true; cancelAnimationFrame(raf); cv.dataset.slow = ''; holdStill(); }
        }
      }
    };
    raf = requestAnimationFrame(frame);
    document.addEventListener('visibilitychange', () => {
      if (stopped) return;
      if (document.hidden) { cancelAnimationFrame(raf); }
      else { last = 0; raf = requestAnimationFrame(frame); }
    });
  };

  let resizeTimer = 0;
  window.addEventListener('resize', () => { window.clearTimeout(resizeTimer); resizeTimer = window.setTimeout(refit, 120); });

  // Start after the page has painted and the mono face is ready, so the glyph
  // atlas uses the real font and the first paint is not held up.
  const go = () => {
    const fontReady = document.fonts && document.fonts.load ? document.fonts.load(`12px ${MONO}`).catch(() => null) : Promise.resolve();
    fontReady.then(start);
  };
  const idle = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
  if (document.readyState === 'complete') (idle ? idle(go, { timeout: 800 }) : setTimeout(go, 200));
  else window.addEventListener('load', () => (idle ? idle(go, { timeout: 800 }) : setTimeout(go, 200)), { once: true });
}
