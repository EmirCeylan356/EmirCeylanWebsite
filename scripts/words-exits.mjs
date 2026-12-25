// Leaving a scene early, muting, reduced motion and no script: BASE=http://localhost:4340 node scripts/words-exits.mjs [folder for pictures]
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
setTimeout(() => { console.log('timeout'); process.exit(1); }, 90000);
const base = process.env.BASE || 'http://localhost:4340', out = process.argv[2];
const b = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args: ['--headless=new', '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--mute-audio'] });
const open = async (opt = {}) => { const p = await (await b.newContext({ viewport: { width: 1440, height: 810 }, ...opt })).newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message)); await p.goto(base, { waitUntil: 'load' }); await p.waitForTimeout(1200); return p; };
const stage = (p, state, timeout = 9000) => p.waitForSelector('.word-stage', { state, timeout });
const clean = (p) => p.evaluate(() => ({ stages: document.querySelectorAll('.word-stage').length, playing: document.querySelector('.hero-section').classList.contains('is-playing') }));
const cases = {
  async escape() { const p = await open(); await p.keyboard.type('RAIN'); await stage(p, 'attached'); await p.waitForTimeout(700); const t = Date.now(); await p.keyboard.press('Escape'); await stage(p, 'detached', 3000); assert(Date.now() - t < 1200); assert.deepEqual(await clean(p), { stages: 0, playing: false }); return p; },
  async scrolling() { const p = await open(); await p.keyboard.type('MINE'); await stage(p, 'attached'); await p.waitForTimeout(500); await p.mouse.wheel(0, 500); await stage(p, 'detached', 3000); assert.deepEqual(await clean(p), { stages: 0, playing: false }); return p; },
  async resize() { const p = await open(); await p.keyboard.type('ICE'); await p.waitForTimeout(300); await p.setViewportSize({ width: 1000, height: 700 }); await p.waitForTimeout(9500); assert.deepEqual(await clean(p), { stages: 0, playing: false }); return p; },
  async navigate() { const p = await open(); await p.keyboard.type('AIM'); await stage(p, 'attached'); await p.goto(`${base}/hobbies/`); await p.waitForTimeout(800); assert.equal(await p.locator('.word-stage').count(), 0); return p; },
  async mute() { const p = await open(); await p.keyboard.type('AIM'); await stage(p, 'attached'); await stage(p, 'detached'); const m = p.locator('.word-bar button').first(); await m.click(); const txt = await m.innerText(); await p.reload(); await p.waitForTimeout(1200); assert.match(txt, /off/i); assert.match(await p.locator('.word-bar button').first().textContent(), /off/i); assert.match(await p.locator('.word-bar').textContent(), /1\/8/); return p; },
  async 'put it back'() { const p = await open(); await p.keyboard.type('AIM'); await stage(p, 'attached'); await stage(p, 'detached'); await p.getByText('Put it back').click(); await p.waitForTimeout(1800); assert.equal(await p.locator('.ch.is-loose').count(), 0); if (out) await p.screenshot({ path: `${out}/home.png` }); return p; },
  async 'reduced motion'() { const p = await open({ reducedMotion: 'reduce' }); await p.keyboard.type('MINE'); await p.waitForTimeout(2500); assert.equal(await p.locator('.word-stage').count(), 0); assert.equal(await p.locator('.word-bar').isVisible(), false); return p; },
  async 'no script'() { const p = await open({ javaScriptEnabled: false }); assert.equal(await p.locator('.word-bar').isVisible(), false); assert.match(await p.locator('h1').innerText(), /EM/); return p; },
};
let bad = 0;
await Promise.all(Object.entries(cases).map(async ([n, f]) => { try { const p = await f(); assert.deepEqual(p.errs, []); console.log('ok  ', n); } catch (e) { bad++; console.log('FAIL', n, e.message.slice(0, 300)); } }));
process.exit(bad ? 1 : 0);
