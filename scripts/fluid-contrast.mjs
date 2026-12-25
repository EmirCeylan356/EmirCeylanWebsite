// Worst-case text contrast over the ASCII fluid background.
// axe and redesign-check cannot see canvas pixels, so this reads them directly:
// it sweeps the pointer across each block of text (the pointer lays the densest
// dye), samples the fluid canvas under every text line, blends it over the page
// background, and reports the lowest contrast per text colour.
//
//   node scripts/fluid-contrast.mjs [/path ...] [--base http://localhost:4340] [--w 1280]
//                                   [--reduce] [--throttle 8]
// --reduce    prefers-reduced-motion: the fluid is one still frame (redrawn on scroll).
// --throttle  slow the CPU N times until the fluid stops for being over budget, then
//             measure the stopped fluid at normal speed.
// Elements that sit on an opaque panel (any ancestor with an opaque background
// colour other than the page) are skipped: the canvas cannot show through them.
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : d; };
const base = opt('--base', process.env.BASE || 'http://localhost:4340');
const width = Number(opt('--w', '1280'));
const throttle = Number(opt('--throttle', '0'));
const flag = (k) => { const i = args.indexOf(k); if (i >= 0) { args.splice(i, 1); return true; } return false; };
const reduce = flag('--reduce');
const paths = args.length ? args : ['/', '/hobbies/', '/uses/', '/404'];

const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const ctx = await b.newContext({ viewport: { width, height: 800 }, reducedMotion: reduce ? 'reduce' : 'no-preference' });
const page = await ctx.newPage();
// The fluid is WebGL: keep its last frame readable, so the check can copy it out.
await page.addInitScript(() => {
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, o) { return get.call(this, type, type === 'webgl' ? { ...o, preserveDrawingBuffer: true } : o); };
});
const cdp = throttle ? await ctx.newCDPSession(page) : null;
let worstAll = Infinity;
for (const p of paths) {
  if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
  await page.goto(base + p, { waitUntil: 'load' });
  if (reduce) await page.waitForTimeout(2000);
  else await page.waitForFunction(() => { const c = document.getElementById('ascii-fluid'); return c && c.dataset.frameMs; }, null, { timeout: 60000 }).catch(() => {});
  if (cdp) {
    const slow = await page.evaluate(() => 'slow' in (document.getElementById('ascii-fluid')?.dataset || {}));
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`${p}: fluid ${slow ? 'stopped (over budget)' : 'still running'} at ${throttle}x CPU`);
  }
  await page.waitForTimeout(2500); // let the hero's letter scramble and first reveals settle
  const blocks = await page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('main p, main li, main h1, main h2, main h3, main dt, main dd, main span, main a, footer p, footer a, footer span')) {
      if (!el.childNodes.length || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) continue;
      out.push({ y: r.top + scrollY, x: r.left, w: r.width, h: r.height });
    }
    return out.slice(0, 400);
  });
  const results = new Map();
  for (let i = 0; i < blocks.length; i += 6) {
    const bl = blocks[i];
    // Instant scroll (the site scrolls smoothly), then two frames so the canvas is
    // drawn for this scroll position; a mid-scroll canvas trails the text by a frame.
    await page.evaluate((y) => window.scrollTo({ top: Math.max(0, y - 300), behavior: 'instant' }), bl.y);
    await page.waitForTimeout(60);
    const top = await page.evaluate(() => scrollY);
    const yy = bl.y - top + bl.h / 2;
    for (let s = 0; s <= 14; s++) await page.mouse.move(bl.x + (bl.w * s) / 14, yy + Math.sin(s) * 6);
    // Wait out the reveal slide-in (640 ms): text that is still fading in moves under
    // the mask for a moment. The dye keeps about 70% of its density over this wait.
    await page.waitForTimeout(800);
    const res = await page.evaluate(async () => {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const cv = document.getElementById('ascii-fluid');
      if (!cv) return [];
      const copy = document.createElement('canvas');
      copy.width = cv.width; copy.height = cv.height;
      const ctx = copy.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(cv, 0, 0);
      const sx = cv.width / cv.clientWidth;
      const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
      const L = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
      const parse = (s) => (s.match(/[\d.]+/g) || []).map(Number);
      const opaqueAncestor = (el) => { for (let e = el; e && e !== document.body; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c.length >= 3 && (c[3] === undefined || c[3] >= 0.99)) return true; } return false; };
      const pageBg = parse(getComputedStyle(document.body).backgroundColor);
      const out = [];
      for (const el of document.querySelectorAll('main p, main li, main h1, main h2, main h3, main dt, main dd, main span, main a, footer p, footer a, footer span')) {
        if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
        const br = el.getBoundingClientRect();
        if (br.bottom < 0 || br.top > innerHeight || br.width < 4) continue;
        const cs = getComputedStyle(el);
        if (cs.visibility === 'hidden' || +cs.opacity < 0.5) continue;
        if (opaqueAncestor(el)) continue;
        const fg = parse(cs.color);
        // Measure under the element's own text lines (its direct text nodes), not its padding box.
        let maxA = 0, px = [0, 0, 0];
        const range = document.createRange();
        for (const n of el.childNodes) {
          if (n.nodeType !== 3 || !n.textContent.trim()) continue;
          range.selectNodeContents(n);
          for (const r of range.getClientRects()) {
            // Clip the line box to the canvas on all four sides.
            const x0 = Math.max(0, Math.floor(r.left * sx)), y0 = Math.max(0, Math.floor(r.top * sx));
            const x1 = Math.min(cv.width, Math.ceil(r.right * sx)), y1 = Math.min(cv.height, Math.ceil(r.bottom * sx));
            const w = x1 - x0, h = y1 - y0;
            if (w <= 0 || h <= 0) continue;
            const d = ctx.getImageData(x0, y0, w, h).data;
            for (let k = 3; k < d.length; k += 4) if (d[k] > maxA) { maxA = d[k]; px = [d[k - 3], d[k - 2], d[k - 1]]; }
          }
        }
        const a = maxA / 255;
        const bg = [0, 1, 2].map((c) => px[c] * a + pageBg[c] * (1 - a)); // getImageData is not premultiplied
        const Lf = L(fg[0], fg[1], fg[2]), Lb = L(bg[0], bg[1], bg[2]);
        const cr = (Math.max(Lf, Lb) + 0.05) / (Math.min(Lf, Lb) + 0.05);
        const plain = (() => { const lf = Lf, lb = L(pageBg[0], pageBg[1], pageBg[2]); return (Math.max(lf, lb) + 0.05) / (Math.min(lf, lb) + 0.05); })();
        out.push({ color: cs.color, cr, plain, size: parseFloat(cs.fontSize), text: el.textContent.trim().slice(0, 30) });
      }
      return out;
    });
    for (const r of res) { const prev = results.get(r.color); if (!prev || r.cr < prev.cr) results.set(r.color, r); }
  }
  console.log(`\n${p} @${width}`);
  for (const [color, r] of [...results].sort((a, b) => a[1].cr - b[1].cr)) {
    const need = r.size >= 24 ? 3 : 4.5;
    // A colour that is already under the target on the bare page background is not the fluid's doing.
    const tag = r.cr >= need ? 'ok  ' : r.plain < need ? 'BASE' : 'LOW ';
    if (tag === 'LOW ') worstAll = Math.min(worstAll, r.cr / need);
    console.log(`  ${tag} ${r.cr.toFixed(2)} (need ${need}, bare ${r.plain.toFixed(2)})  ${color}  ${r.size}px  "${r.text}"`);
  }
}
await b.close();
process.exitCode = worstAll < 1 ? 1 : 0;
