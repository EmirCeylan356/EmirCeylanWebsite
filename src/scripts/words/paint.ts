// ── A picture of the page ──────────────────────────────────────────────────
// Browsers don't let a page read its own pixels, so the scenes redraw what is on screen: every
// box with a background or border and every character, at the place the browser put it. The name's
// letters and the character field are left out; the stage adds those itself, live.
const clear = (c: string) => c === 'transparent' || /, 0\)$/.test(c) || /\/ 0\)$/.test(c);

/** The baseline of a line of text whose content box starts at `top`. */
function ascent(g: CanvasRenderingContext2D, h: number) {
  const m = g.measureText('H'), a = m.fontBoundingBoxAscent, d = m.fontBoundingBoxDescent;
  return (h - a - d) / 2 + a;
}
export const fontOf = (cs: CSSStyleDeclaration, size = parseFloat(cs.fontSize)) => `${cs.fontStyle} ${cs.fontWeight} ${size}px ${cs.fontFamily}`;

export function paintPage(W: number, H: number, dpr: number, skip: (el: Element) => boolean) {
  const cv = document.createElement('canvas');
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  const g = cv.getContext('2d')!;
  g.scale(cv.width / W, cv.height / H);
  const range = document.createRange();

  function visit(el: Element, alpha: number) {
    if (skip(el) || el.classList.contains('sr-only') || el.classList.contains('skip-link') || /^(SCRIPT|STYLE|CANVAS|NOSCRIPT|TEMPLATE|ASTRO-DEV-TOOLBAR)$/.test(el.tagName)) return;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return;
    alpha *= Number(cs.opacity);
    if (alpha < 0.01) return;
    const b = el.getBoundingClientRect();
    const inline = cs.display === 'inline' || cs.display === 'contents';
    if (!inline && (b.bottom < -200 || b.top > H + 200) && b.height > 0) return;
    g.globalAlpha = alpha;
    if (b.width && b.height && b.bottom > 0 && b.top < H) {
      if (el.classList.contains('vignette')) {
        g.fillStyle = cs.backgroundColor;
        const m = /radial-gradient/.test(cs.backgroundImage);
        if (m) {
          // The page's vignette: an ellipse to the farthest corner.
          const stops = [...cs.backgroundImage.matchAll(/(rgba?\([^)]*\)|transparent)\s*([\d.]+)?%?/g)];
          g.save(); g.translate(W / 2, H / 2); g.scale(W / Math.SQRT2, H / Math.SQRT2);
          const r = g.createRadialGradient(0, 0, 0, 0, 0, 1);
          stops.forEach((s, i) => r.addColorStop(Math.min(1, s[2] ? Number(s[2]) / 100 : i / Math.max(1, stops.length - 1)), s[1]));
          g.fillStyle = r; g.fillRect(-1, -1, 2, 2); g.restore();
        }
      } else {
        const rad = (parseFloat(cs.borderTopLeftRadius) || 0) * (cs.borderTopLeftRadius.endsWith('%') ? b.width / 100 : 1);
        if (el !== document.body && !clear(cs.backgroundColor)) { // the field lies between the body and its content
          g.fillStyle = cs.backgroundColor; g.beginPath();
          if (rad) g.roundRect(b.left, b.top, b.width, b.height, Math.min(rad, b.width / 2)); else g.rect(b.left, b.top, b.width, b.height);
          g.fill();
        }
        const side = (w: string, c: string, x: number, y: number, bw: number, bh: number) => { if (parseFloat(w) && !clear(c)) { g.fillStyle = c; g.fillRect(x, y, bw, bh); } };
        const t = parseFloat(cs.borderTopWidth), r = parseFloat(cs.borderRightWidth), bo = parseFloat(cs.borderBottomWidth), l = parseFloat(cs.borderLeftWidth);
        side(cs.borderTopWidth, cs.borderTopColor, b.left, b.top, b.width, t);
        side(cs.borderBottomWidth, cs.borderBottomColor, b.left, b.bottom - bo, b.width, bo);
        side(cs.borderLeftWidth, cs.borderLeftColor, b.left, b.top + t, l, b.height - t - bo);
        side(cs.borderRightWidth, cs.borderRightColor, b.right - r, b.top + t, r, b.height - t - bo);
      }
    }
    for (const n of el.childNodes) {
      if (n.nodeType === 1) visit(n as Element, alpha);
      else if (n.nodeType === 3 && n.textContent!.trim()) {
        const text = n.textContent!;
        g.globalAlpha = alpha; g.font = fontOf(cs); g.fillStyle = cs.color; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
        for (let i = 0; i < text.length; i++) {
          if (!text[i].trim()) continue;
          range.setStart(n, i); range.setEnd(n, i + 1);
          const r = range.getBoundingClientRect();
          if (!r.width || r.bottom < 0 || r.top > H || r.right < 0 || r.left > W) continue;
          g.fillText(cs.textTransform === 'uppercase' ? text[i].toUpperCase() : text[i], r.left, r.top + ascent(g, r.height));
        }
      }
    }
  }
  const head = document.querySelector('.site-header'), was = skip;
  skip = (el) => el === head || was(el);
  visit(document.body, 1);
  skip = was;
  if (head) visit(head, 1);
  return cv;
}

/** One letter of the name on its own canvas, its centre in the middle. Returns the canvas and its size in CSS px. */
export function paintLetter(el: HTMLElement, w: number, dpr: number) {
  const cs = getComputedStyle(el), size = parseFloat(cs.fontSize), pad = size * 0.3, bw = w + pad * 2, bh = size * 0.88 + pad * 2;
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(bw * dpr); cv.height = Math.ceil(bh * dpr);
  const g = cv.getContext('2d')!;
  g.scale(dpr, dpr); g.font = fontOf(cs); g.fillStyle = cs.color;
  const y = pad + ascent(g, size * 0.88);
  // text-shadow: "rgba(…) 0px 0px 24px, rgba(…) 0px 0px 60px"
  for (const m of [...cs.textShadow.matchAll(/(rgba?\([^)]*\)) \S+ \S+ ([\d.]+)px/g)].reverse()) { g.shadowColor = m[1]; g.shadowBlur = Number(m[2]) * dpr; g.fillText(el.dataset.ch!, pad, y); }
  g.shadowBlur = 0; g.shadowColor = 'transparent'; g.fillText(el.dataset.ch!, pad, y);
  return { cv, w: bw, h: bh };
}
