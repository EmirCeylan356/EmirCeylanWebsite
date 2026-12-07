// Redesign check: screenshots + measured checks at the three check sizes.
//   node scripts/redesign-check.mjs <outDir> [path ...]   (default paths: / and /hobbies/)
// For every path × size it writes <outDir>/<name>-<w>.png (full page, reduced
// motion so scroll reveals are not blank) and prints one JSON line with:
//   overflowEls  elements whose right edge passes the viewport (html has
//                overflow-x: clip, so scrollWidth alone would hide them)
//   smallText    visible text nodes rendered under 13 CSS px
//   errors       console errors + uncaught page errors
//   fonts        whether document.fonts reports Space Grotesk + JetBrains Mono loaded
// BASE overrides the origin (default http://localhost:4321). CHROME_PATH
// overrides the browser binary when Playwright's bundled one is missing.
import { chromium } from 'playwright';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const [outDir = 'audit/redesign', ...argPaths] = process.argv.slice(2);
const paths = argPaths.length ? argPaths : ['/', '/hobbies/'];
const sizes = [[1280, 720], [1920, 1080], [390, 844]];
const BASE = process.env.BASE || 'http://localhost:4321';
mkdirSync(outDir, { recursive: true });

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const root = join(process.env.LOCALAPPDATA || '', 'ms-playwright');
  if (!existsSync(root)) return undefined;
  const dirs = readdirSync(root).filter((d) => d.startsWith('chromium-')).sort().reverse();
  for (const d of dirs) {
    const exe = join(root, d, 'chrome-win64', 'chrome.exe');
    if (existsSync(exe)) return exe;
  }
  return undefined;
}

let browser;
try { browser = await chromium.launch(); }
catch { browser = await chromium.launch({ executablePath: findChrome() }); }

for (const p of paths) {
  for (const [w, h] of sizes) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(BASE + p, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);
    await page.evaluate(async () => {
      const H = document.body.scrollHeight;
      for (let y = 0; y < H; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); }
      window.scrollTo(0, 0);
      await new Promise((r) => setTimeout(r, 300));
    });
    const name = p === '/' ? 'home' : p.replace(/\//g, '') || 'page';
    await page.screenshot({ path: join(outDir, `${name}-${w}.png`), fullPage: true });
    const report = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      const visible = (el) => {
        const s = getComputedStyle(el);
        if (s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) === 0) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      };
      // Skip things that are meant to scroll sideways or sit off-canvas.
      const inScroller = (el) => !!el.closest('.art-viewport, .marquee-bar, .sr-only, dialog, canvas, #grid-canvas, .rail-scroll');
      const overflowEls = [];
      for (const el of document.querySelectorAll('body *')) {
        if (inScroller(el) || !visible(el)) continue;
        const r = el.getBoundingClientRect();
        if (r.right > vw + 1 || r.left < -1) {
          overflowEls.push(`${el.tagName.toLowerCase()}.${[...el.classList].join('.')} [${Math.round(r.left)}..${Math.round(r.right)}]`);
        }
      }
      const smallText = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walker.nextNode())) {
        const t = n.textContent.trim();
        const el = n.parentElement;
        if (!t || !el || el.closest('.sr-only, script, style, dialog:not([open])')) continue;
        if (!visible(el)) continue;
        const fs = parseFloat(getComputedStyle(el).fontSize);
        if (fs < 13) smallText.push(`${fs}px "${t.slice(0, 40)}" (${el.tagName.toLowerCase()}.${[...el.classList].join('.')}) in #${el.closest('section[id], header, footer')?.id || el.closest('section, header, footer')?.className.split(' ')[0] || 'body'}`);
      }
      const fonts = ['Space Grotesk', 'JetBrains Mono'].map((f) => `${f}: ${document.fonts.check(`16px "${f}"`)}`);
      return { overflowEls: overflowEls.slice(0, 15), overflowCount: overflowEls.length, smallText, smallCount: smallText.length, fonts };
    });
    console.log(JSON.stringify({ path: p, size: `${w}x${h}`, ...report, errors }));
    await ctx.close();
  }
}
await browser.close();
