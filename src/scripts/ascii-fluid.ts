// ── Red ASCII fluid background ────────────────────────────────────────────
// Replaces the cursor grid (2026-12-12). A small stable-fluids solver whose dye
// is printed as characters, ported from the Visuals kit part
// frontend-templates/lib/parts/ascii-field.js (inspiration: ascii-fluid.html).
//
//   colour   the canvas's CSS `color` (var(--accent)), tinted by alpha only; glyphs in
//            JetBrains Mono.
//   reading  the fluid runs on under the words. Each line of text only limits how bright
//            the glyphs behind it may get, worked out from that text's own colour and
//            size to keep WCAG AA contrast (big white titles need no limit), and the
//            limit fades out over a few cells. Checked by scripts/fluid-contrast.mjs.
//   drawing  one WebGL pass per frame. Stamping up to 22,000 glyphs a frame with
//            drawImage held a wide screen on integrated graphics to about 23 fps.
//   motion   the pointer stirs it; when the pointer is idle one slow stream wanders.
//            Scrolling drags the fluid with the page; a tap stirs it where it lands.
//            Phones and coarse pointers get the wander at 30 fps. It pauses while the
//            tab is hidden. Reduced motion draws one settled still frame and stops.
//   budget   it never takes more than BUSY of the time: on a slow or busy computer it
//            draws fewer frames a second, and speeds up again when there is room.
//   fallback no WebGL, or WebGL lost for good: the same glyphs through a 2D canvas.
//            Checked by scripts/background-alive.mjs.
//
// The canvas is decorative and aria-hidden. It sits under the vignette and content.

const RAMP = ['·', ':', '+', 'x', '*', '%', '#', '@'];
const ALPHA_MIN = 0.08;  // faintest glyph, and the lowest limit any text can set
const ALPHA_MAX = 0.62;  // densest glyph: well under the text it sits behind
const SMALL_MAX = 0.3;   // limit behind small text of any colour, so the glyphs stay quiet
const FADE = 4;          // cells over which a text's limit fades out
const BUSY = 0.25;       // largest share of the time it may work

const VERT = 'attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }';
// Per pixel: which cell am I in, how dense is the dye there, which glyph is that, how bright may it be.
const FRAG = `precision highp float;
uniform sampler2D dye, glyphs, limit;
uniform vec2 view, grid, cells; uniform float cell, stride; uniform vec3 tint;
void main() {
  vec2 at = vec2(gl_FragCoord.x, view.y - gl_FragCoord.y) / cell, c = floor(at);
  float q = texture2D(dye, ((c + 0.5) * stride + 0.5) / grid).r;
  if (q < 0.04) { gl_FragColor = vec4(0.0); return; }
  float g = min(${RAMP.length - 1}.0, floor(q * ${RAMP.length}.0));
  float ink = texture2D(glyphs, vec2((g + at.x - c.x) / ${RAMP.length}.0, at.y - c.y)).a;
  float a = ink * min(mix(${ALPHA_MIN}, ${ALPHA_MAX}, q), texture2D(limit, (c + 0.5) / cells).r);
  gl_FragColor = vec4(tint * a, a);
}`;

// The brightest glyph tint that still leaves `fg` text readable on top of it.
type RGB = [number, number, number];
const lum = (c: number[]) => {
  const [r, g, b] = c.map((x) => (x / 255 <= 0.03928 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const mix = (a: number[], b: number[], t: number) => a.map((x, i) => x * (1 - t) + b[i] * t);
function tintLimit(css: string, size: number, bg: RGB, ink: RGB) {
  const [r, g, b, alpha = 1] = (css.match(/[\d.]+/g) || ['255', '255', '255']).map(Number);
  const large = size >= 24, need = (large ? 3 : 4.5) * 1.03;
  for (let a = large ? ALPHA_MAX : SMALL_MAX; a > ALPHA_MIN; a -= 0.02) {
    const under = mix(bg, ink, a), l1 = lum(mix(under, [r, g, b], alpha)), l2 = lum(under);
    if ((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05) >= need) return a;
  }
  return ALPHA_MIN;
}

export function initAsciiFluid(flat = false) {
  const cv = document.getElementById('ascii-fluid') as HTMLCanvasElement | null;
  if (!cv) return;
  const gl = flat ? null : cv.getContext('webgl', { antialias: false, depth: false, alpha: true });
  const pen = gl ? null : cv.getContext('2d');
  if (!gl && !pen) { cv.remove(); return; }
  // A canvas keeps its first kind of context, so going on without WebGL takes a new one.
  let dead = false;
  const goFlat = () => { if (dead) return; dead = true; cv.replaceWith(cv.cloneNode()); initAsciiFluid(true); };

  const mq = (q: string) => window.matchMedia(q).matches;
  const reduced = mq('(prefers-reduced-motion: reduce)');
  const coarse = mq('(pointer: coarse), (hover: none)');
  const small = mq('(max-width: 800px)');
  const fps = coarse || small || pen ? 30 : 60;

  const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
  const toRgb = (css: string, or: RGB) => ((css.match(/[\d.]+/g) || or).slice(0, 3).map(Number)) as RGB;
  const ink = toRgb(getComputedStyle(cv).color, [196, 30, 58]);
  const paper = toRgb(getComputedStyle(document.body).backgroundColor, [10, 10, 10]);
  const MONO = "'JetBrains Mono', ui-monospace, monospace";

  // Character cell in CSS px: a little larger on phones so the field stays airy.
  const cell = small ? 13 : 12;
  let dpr = 1, Wc = 0, Hc = 0, W = 0, H = 0, cw = 1;
  let u: Float32Array, v: Float32Array, u0: Float32Array, v0: Float32Array;
  let d: Float32Array, d0: Float32Array, p: Float32Array, div: Float32Array, curl: Float32Array;
  let dye = new Uint8Array(0);
  let fitted = false, uni: Record<string, WebGLUniformLocation | null> = {};

  // Everything that lives on the graphics card; run again if the browser takes it away.
  const setTexture = (unit: number, filter: number) => {
    gl!.activeTexture(gl!.TEXTURE0 + unit);
    gl!.bindTexture(gl!.TEXTURE_2D, gl!.createTexture());
    for (const [k, v] of [[gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE], [gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE], [gl!.TEXTURE_MIN_FILTER, filter], [gl!.TEXTURE_MAG_FILTER, filter]]) gl!.texParameteri(gl!.TEXTURE_2D, k, v);
  };
  function setup() {
    const prog = gl!.createProgram()!;
    for (const [type, src] of [[gl!.VERTEX_SHADER, VERT], [gl!.FRAGMENT_SHADER, FRAG]] as const) {
      const sh = gl!.createShader(type)!;
      gl!.shaderSource(sh, src); gl!.compileShader(sh); gl!.attachShader(prog, sh);
    }
    gl!.linkProgram(prog);
    if (!gl!.getProgramParameter(prog, gl!.LINK_STATUS)) return false;
    gl!.useProgram(prog);
    gl!.bindBuffer(gl!.ARRAY_BUFFER, gl!.createBuffer());
    gl!.bufferData(gl!.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl!.STATIC_DRAW);
    const a = gl!.getAttribLocation(prog, 'a');
    gl!.enableVertexAttribArray(a); gl!.vertexAttribPointer(a, 2, gl!.FLOAT, false, 0, 0);
    gl!.pixelStorei(gl!.UNPACK_ALIGNMENT, 1);
    uni = Object.fromEntries(['dye', 'glyphs', 'limit', 'view', 'grid', 'cells', 'cell', 'stride', 'tint'].map((n) => [n, gl!.getUniformLocation(prog, n)]));
    setTexture(0, gl!.LINEAR); setTexture(1, gl!.LINEAR); setTexture(2, gl!.NEAREST);
    gl!.uniform1i(uni.dye, 0); gl!.uniform1i(uni.glyphs, 1); gl!.uniform1i(uni.limit, 2);
    gl!.uniform3f(uni.tint, ink[0] / 255, ink[1] / 255, ink[2] / 255);
    return true;
  }

  function fit() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    Wc = cv!.clientWidth; Hc = cv!.clientHeight;
    cv!.width = Math.max(1, Math.round(Wc * dpr));
    cv!.height = Math.max(1, Math.round(Hc * dpr));
    // Solver grid: about one cell per 10 px, 40–150 columns.
    W = clamp(Math.round(Wc / 10), 40, 150);
    H = Math.max(20, Math.round((W * Hc) / Math.max(1, Wc)));
    cw = Wc / W;
    const n = W * H;
    u = new Float32Array(n); v = new Float32Array(n); u0 = new Float32Array(n); v0 = new Float32Array(n);
    d = new Float32Array(n); d0 = new Float32Array(n); p = new Float32Array(n); div = new Float32Array(n); curl = new Float32Array(n);
    dye = new Uint8Array(n);
    toCard();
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

  // Sizes and the glyph sheet: set after every resize.
  const sheet = document.createElement('canvas');
  function toCard() {
    const px = Math.ceil(cell * dpr);
    sheet.width = px * RAMP.length; sheet.height = px;
    const g = sheet.getContext('2d')!;
    g.font = `${Math.round(px * 1.02)}px ${MONO}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (pen) g.fillStyle = `rgb(${ink})`;
    RAMP.forEach((ch, i) => g.fillText(ch, px * (i + 0.5), px * 0.55));
    if (pen) { fitted = true; return; }
    gl!.activeTexture(gl!.TEXTURE1);
    gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, gl!.RGBA, gl!.UNSIGNED_BYTE, sheet);
    gl!.viewport(0, 0, cv!.width, cv!.height);
    gl!.uniform2f(uni.view, cv!.width, cv!.height);
    gl!.uniform2f(uni.grid, W, H);
    gl!.uniform2f(uni.cells, Math.ceil(Wc / cell), Math.ceil(Hc / cell));
    gl!.uniform1f(uni.cell, cell * dpr);
    gl!.uniform1f(uni.stride, cell / cw);
    fitted = true;
  }
  // Text boxes and their tint limits (5 numbers each), in document coordinates, refreshed every 1.5 s and on resize.
  // Text inside fixed layers (the header) is skipped: it sits on its own panel.
  // Text inside sticky elements (the /uses index rail) moves with the element, not
  // the document, so it is stored relative to that element and placed each draw.
  let textBoxes: Float32Array = new Float32Array(0);
  let stickyText: { el: Element; boxes: Float32Array }[] = [];
  let limit = new Uint8Array(0);
  const MAX = Math.round(ALPHA_MAX * 255);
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
    const limits = new Map<string, number>();
    const limitOf = (el: Element) => {
      const cs = getComputedStyle(el), key = cs.color + cs.fontSize;
      let l = limits.get(key);
      if (l === undefined) { l = Math.round(tintLimit(cs.color, parseFloat(cs.fontSize), paper, ink) * 255); limits.set(key, l); }
      return l;
    };
    const range = document.createRange();
    const sy = window.scrollY, sx = window.scrollX;
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      // Letters thrown around the hero and screen-reader-only text set no limit.
      if (inFixed(n.parentElement) || n.parentElement!.closest('.is-loose, .sr-only')) continue;
      const st = stickyOf(n.parentElement);
      let rel: { ox: number; oy: number; b: number[] } | undefined;
      if (st) {
        rel = sticky.get(st);
        if (!rel) { const o = st.getBoundingClientRect(); rel = { ox: o.left, oy: o.top, b: [] }; sticky.set(st, rel); }
      }
      range.selectNodeContents(n);
      const rects = range.getClientRects();
      // A title letter turns red under the pointer; the limit follows the title, not the letter.
      const lim = limitOf(n.parentElement!.closest('.rise') || n.parentElement!);
      if (lim >= MAX) continue;
      for (let i = 0; i < rects.length; i++) {
        const r = rects[i];
        if (r.width < 1 || r.height < 1) continue;
        if (rel) rel.b.push(r.left - rel.ox - 3, r.top - rel.oy - 3, r.right - rel.ox + 3, r.bottom - rel.oy + 3, lim);
        else boxes.push(r.left + sx - 3, r.top + sy - 3, r.right + sx + 3, r.bottom + sy + 3, lim);
      }
    }
    textBoxes = new Float32Array(boxes);
    stickyText = [...sticky].map(([el, v]) => ({ el, boxes: new Float32Array(v.b) }));
  }
  function buildLimits(cols: number, rows: number) {
    if (limit.length !== cols * rows) limit = new Uint8Array(cols * rows);
    limit.fill(MAX);
    // Lower the limit under one box given in viewport coordinates, easing back out around it.
    const mark = (left: number, top: number, right: number, bottom: number, l: number) => {
      if (bottom < -FADE * cell || top > Hc + FADE * cell || right < 0 || left > Wc) return;
      const c0 = Math.floor(left / cell), c1 = Math.floor(right / cell), r0 = Math.floor(top / cell), r1 = Math.floor(bottom / cell);
      for (let r = Math.max(0, r0 - FADE); r <= Math.min(rows - 1, r1 + FADE); r++) for (let c = Math.max(0, c0 - FADE); c <= Math.min(cols - 1, c1 + FADE); c++) {
        const away = Math.min(1, Math.hypot(Math.max(c0 - c, 0, c - c1), Math.max(r0 - r, 0, r - r1)) / (FADE + 1));
        const val = l + (MAX - l) * away * away, k = r * cols + c;
        if (val < limit[k]) limit[k] = val;
      }
    };
    const sy = window.scrollY, sx = window.scrollX;
    const b = textBoxes;
    for (let i = 0; i < b.length; i += 5) mark(b[i] - sx, b[i + 1] - sy, b[i + 2] - sx, b[i + 3] - sy, b[i + 4]);
    for (const s of stickyText) {
      const o = s.el.getBoundingClientRect();
      const sb = s.boxes;
      for (let i = 0; i < sb.length; i += 5) mark(o.left + sb[i], o.top + sb[i + 1], o.left + sb[i + 2], o.top + sb[i + 3], sb[i + 4]);
    }
  }

  let lost = false; // between losing the graphics context and setting it up again
  function draw() {
    if (dead || lost || gl?.isContextLost()) return;
    const cols = Math.ceil(Wc / cell), rows = Math.ceil(Hc / cell);
    buildLimits(cols, rows);
    if (pen) {
      const px = sheet.height;
      pen.clearRect(0, 0, cv!.width, cv!.height);
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const q = Math.min(1, d[Math.min(H - 1, Math.round(((r + 0.5) * cell) / cw)) * W + Math.min(W - 1, Math.round(((c + 0.5) * cell) / cw))]);
        if (q < 0.04) continue;
        pen.globalAlpha = Math.min(ALPHA_MIN + (ALPHA_MAX - ALPHA_MIN) * q, limit[r * cols + c] / 255);
        pen.drawImage(sheet, Math.min(RAMP.length - 1, Math.floor(q * RAMP.length)) * px, 0, px, px, Math.round(c * cell * dpr), Math.round(r * cell * dpr), px, px);
      }
      return;
    }
    for (let k = 0; k < d.length; k++) dye[k] = d[k] >= 1 ? 255 : d[k] * 255;
    const send = (unit: number, w: number, h: number, data: Uint8Array) => {
      gl!.activeTexture(gl!.TEXTURE0 + unit);
      gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.LUMINANCE, w, h, 0, gl!.LUMINANCE, gl!.UNSIGNED_BYTE, data);
    };
    send(0, W, H, dye); send(2, cols, rows, limit);
    gl!.drawArrays(gl!.TRIANGLES, 0, 3);
  }

  // A settled frame: run the wander for a few seconds of simulated time, then draw.
  function settle(seconds: number) {
    const dt = 1 / 30;
    for (let s = 0; s < seconds * 30; s++) { time += dt; emit(time, dt); simulate(dt); }
    draw();
  }

  let lastW = 0;
  function refit() {
    if (dead || !lastW) return; // a resize before start(): nothing is on the card yet, and start() sizes it
    // Ignore height-only changes from a phone's URL bar showing or hiding; the
    // canvas is 100lvh tall so it already covers the larger viewport.
    if (cv!.clientWidth === lastW && fitted) return;
    lastW = cv!.clientWidth;
    fit(); collectText();
    if (reduced) settle(4); else draw();
  }

  // Still (reduced motion): the dye does not move, but the page does. Redraw the same dye on scroll, at most once a frame, so text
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
    if (gl && !setup()) { goFlat(); return; }
    let wait = 0;
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; wait = window.setTimeout(goFlat, 4000); });
    cv.addEventListener('webglcontextrestored', () => { window.clearTimeout(wait); if (setup()) { lost = false; toCard(); draw(); } });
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
    let last = 0, raf = 0, slow = false, minGap = 1000 / fps - 2;
    const frame = (now: number) => {
      if (dead) return;
      raf = requestAnimationFrame(frame);
      if (last && now - last < minGap) return;
      const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / fps;
      last = now;
      const t0 = performance.now();
      if (t0 - lastCollect > 1500) collectText();
      time += dt; emit(time, dt); simulate(dt); draw();
      if (samples.push(performance.now() - t0) === 30) {
        const med = samples.sort((a, b) => a - b)[15];
        samples.length = 0; minGap = Math.max(1000 / fps - 2, med / BUSY); slow = minGap > 34;
        cv.dataset.frameMs = med.toFixed(1);
      }
    };
    raf = requestAnimationFrame(frame);
    // The hero's word scenes (words/) take the field over for a few seconds: `step` advances and
    // draws it once, so its pixels can be copied straight after, `splat` pushes it, `calm` empties it.
    let lent = false;
    cv.addEventListener('field', (e) => {
      const f = (e as CustomEvent<{ lend?: boolean; step?: number; calm?: number; splat?: number[] }>).detail;
      if (f.lend !== undefined && f.lend !== lent) {
        lent = f.lend; cancelAnimationFrame(raf);
        if (!lent && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); }
      }
      if (f.calm !== undefined) for (let k = 0; k < d.length; k++) { d[k] *= f.calm; u[k] *= f.calm; v[k] *= f.calm; }
      if (f.splat) { const [x, y, fx, fy, amt, r] = f.splat; splat(x / cw, y / cw, fx, fy, amt, r / cw); }
      if (f.step && !slow) { time += f.step; emit(time, f.step); simulate(f.step); } // on a slow computer the scene needs the time
      if (f.step !== undefined) draw();
    });
    document.addEventListener('visibilitychange', () => {
      if (lent) return;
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
