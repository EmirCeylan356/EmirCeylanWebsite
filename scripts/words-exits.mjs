// Leaving a scene early, muting, reduced motion and no script: BASE=http://localhost:4340 node scripts/words-exits.mjs [folder for pictures]
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
setTimeout(() => { console.log('timeout'); process.exit(1); }, 110000);
const base = process.env.BASE || 'http://localhost:4340', out = process.argv[2];
const b = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args: ['--headless=new', '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--mute-audio'] });
const open = async (opt = {}) => { const p = await (await b.newContext({ viewport: { width: 1440, height: 810 }, ...opt })).newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message)); await p.goto(base, { waitUntil: 'load' }); await p.waitForTimeout(1200); return p; };
const stage = (p, state, timeout = 9000) => p.waitForSelector('.word-stage', { state, timeout });
const clean = (p) => p.evaluate(() => ({ stages: document.querySelectorAll('.word-stage').length, playing: document.querySelector('.hero-section').classList.contains('is-playing') }));
const back = async (p, word, ms, leave) => {
  const at = () => p.evaluate(() => [...document.querySelectorAll('.hero-name .ch')].map((e) => { const q = e.getBoundingClientRect(); return { x: Math.round(q.x), y: Math.round(q.y + scrollY), o: +getComputedStyle(e).opacity, v: getComputedStyle(e).visibility }; }));
  // Home is where the name stands once its opening animation is over, which takes longer on a busy computer.
  let before = await at(); for (let k = 0, same = 0; k < 40 && same < 3; k++) { await p.waitForTimeout(150); const q = await at(); same = JSON.stringify(q) === JSON.stringify(before) ? same + 1 : 0; before = q; }
  assert.equal(before.length, 10); await p.keyboard.type(word); await stage(p, 'attached'); await p.waitForTimeout(ms); assert(await p.locator('.word-stage').count() > 0, 'the scene is still running'); await leave(p); await stage(p, 'detached', 3000);
  await p.waitForTimeout(1500); assert.deepEqual(await clean(p), { stages: 0, playing: false }); assert((await at()).every((l) => l.o === 1 && l.v === 'visible'), 'a letter stayed hidden');
  const put = p.getByText('Put it back'); if (await put.isVisible()) await put.click(); const off = async () => (await at()).flatMap((l, i) => (Math.abs(l.x - before[i].x) < 3 && Math.abs(l.y - before[i].y) < 3 ? [] : [i]));
  for (let k = 0; k < 80 && (await off()).length; k++) await p.waitForTimeout(250);
  const now = await at(); assert.deepEqual(await off(), [], `letters not home: ${now.map((l, i) => `${i}:${l.x - before[i].x},${l.y - before[i].y}`).join(' ')} scroll ${await p.evaluate(() => scrollY)} loose ${await p.locator('.ch.is-loose').count()}`); assert.equal(await p.locator('.ch.is-loose').count(), 0); return p;
};
const cases = {
  async escape() { const p = await open(); await p.keyboard.type('RAIN'); await stage(p, 'attached'); await p.waitForTimeout(700); const t = Date.now(); await p.keyboard.press('Escape'); await stage(p, 'detached', 3000); assert(Date.now() - t < 1200); assert.deepEqual(await clean(p), { stages: 0, playing: false }); return p; },
  async scrolling() { const p = await open(); await p.keyboard.type('MINE'); await stage(p, 'attached'); await p.waitForTimeout(500); await p.mouse.wheel(0, 500); await stage(p, 'detached', 3000); assert.deepEqual(await clean(p), { stages: 0, playing: false }); return p; },
  // Leave while a letter hangs from the hook, or is inside the apple: all ten must come back, visible, and go home.
  async 'escape CRANE'() { return back(await open(), 'CRANE', 4000, (p) => p.keyboard.press('Escape')); },
  async 'escape YAN'() { return back(await open(), 'YAN', 3000, (p) => p.keyboard.press('Escape')); },
  async 'escape ML'() { return back(await open(), 'ML', 6000, (p) => p.keyboard.press('Escape')); },
  async 'scrolling CRANE'() { return back(await open(), 'CRANE', 5200, async (p) => { await p.mouse.wheel(0, 500); await p.waitForTimeout(900); await p.mouse.wheel(0, -900); }); },
  async 'escape ELMA'() { return back(await open(), 'ELMA', 3300, (p) => p.keyboard.press('Escape')); },
  async 'escape AI'() { return back(await open(), 'AI', 6000, (p) => p.keyboard.press('Escape')); },
  async resize() { const p = await open(); await p.keyboard.type('ICE'); await p.waitForTimeout(300); await p.setViewportSize({ width: 1000, height: 700 }); await p.waitForTimeout(9500); assert.deepEqual(await clean(p), { stages: 0, playing: false }); return p; },
  async navigate() { const p = await open(); await p.keyboard.type('AIM'); await stage(p, 'attached'); await p.goto(`${base}/hobbies/`); await p.waitForTimeout(800); assert.equal(await p.locator('.word-stage').count(), 0); return p; },
  async mute() { const p = await open(); await p.keyboard.type('AIM'); await stage(p, 'attached'); await stage(p, 'detached'); const m = p.locator('.word-bar button').first(); await m.click(); const txt = await m.innerText(); await p.reload(); await p.waitForTimeout(1200); assert.match(txt, /off/i); assert.match(await p.locator('.word-bar button').first().textContent(), /off/i); assert.match(await p.locator('.word-bar').textContent(), /1\/18/); return p; },
  async 'put it back'() { const p = await open(); await p.keyboard.type('AIM'); await stage(p, 'attached'); await stage(p, 'detached'); await p.getByText('Put it back').click(); await p.waitForTimeout(1800); assert.equal(await p.locator('.ch.is-loose').count(), 0); if (out) await p.screenshot({ path: `${out}/home.png` }); return p; },
  async 'reduced motion'() { const p = await open({ reducedMotion: 'reduce' }); await p.keyboard.type('MINE'); await p.waitForTimeout(2500); assert.equal(await p.locator('.word-stage').count(), 0); assert.equal(await p.locator('.word-bar').isVisible(), false); return p; },
  async 'graphics restart'() {
    const p = await open(), warn = []; p.on('console', (m) => { if (/INVALID_OPERATION/.test(m.text())) warn.push(m.text()); });
    const cut = (ms) => p.evaluate(async (ms) => { const c = document.getElementById('ascii-fluid'); const x = (window.__x ??= c.getContext('webgl').getExtension('WEBGL_lose_context')); x.loseContext(); await new Promise((r) => setTimeout(r, ms)); x.restoreContext(); }, ms);
    const alive = () => p.evaluate(async () => { const c = document.getElementById('ascii-fluid'), shot = () => new Promise((r) => requestAnimationFrame(() => { const k = document.createElement('canvas'); k.width = 300; k.height = 160; const g = k.getContext('2d'); c.dispatchEvent(new CustomEvent('field', { detail: { step: 0 } })); g.drawImage(c, 0, 0, 300, 160); r([...g.getImageData(0, 0, 300, 160).data].reduce((a, b, i) => (a * 31 + b * (i % 7 + 1)) % 1e9, 0)); })); const a = await shot(); await new Promise((r) => setTimeout(r, 500)); return a !== await shot(); });
    await p.keyboard.type('AIM'); await stage(p, 'attached'); await p.waitForTimeout(900); await cut(300); await stage(p, 'detached'); await p.waitForTimeout(400); assert(await alive(), 'field moves after a restart during a scene');
    await cut(300); await p.waitForTimeout(500); assert(await alive(), 'field moves after a restart'); assert.deepEqual(warn, []); return p;
  },
  async 'sound on touch'() {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), p = await c.newPage(); p.errs = [];
    // Like iOS: a press is not enough, only a lift may start sound.
    await p.addInitScript(() => { const A = window.AudioContext; let up = false; addEventListener('pointerup', () => { up = true; setTimeout(() => (up = false), 0); }, true); window.AudioContext = class extends A { constructor() { super(); window.__a = this; void super.suspend(); } resume() { return up ? super.resume() : Promise.reject(new Error('needs a lift')); } }; });
    await p.goto(base, { waitUntil: 'load' }); await p.waitForTimeout(1200);
    const r = await p.evaluate(() => { const q = document.querySelectorAll('.hero-name .ch')[1].getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; });
    await p.touchscreen.tap(...r); await p.waitForFunction(() => window.__a?.state === 'running', null, { timeout: 5000 }); return p;
  },
  async 'bar with a letter loose'() {
    const p = await open({ viewport: { width: 390, height: 844 } }); await p.evaluate(() => document.dispatchEvent(new Event('site:drop'))); await p.waitForTimeout(1500);
    assert(await p.locator('.word-bar').isVisible()); await p.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
    assert.deepEqual(await p.evaluate(async () => (await axe.run()).violations.map((v) => v.id)), []);
    assert(await p.evaluate(() => [...document.querySelectorAll('.word-bar *')].every((e) => parseFloat(getComputedStyle(e).fontSize) >= 13))); return p;
  },
  async 'no script'() { const p = await open({ javaScriptEnabled: false }); assert.equal(await p.locator('.word-bar').isVisible(), false); assert.match(await p.locator('h1').innerText(), /EM/); return p; },
};
let bad = 0;
const all = Object.entries(cases).filter(([n]) => n.includes(process.env.ONLY || '')), long = all.filter(([n]) => /[A-Z]{2}/.test(n)), run = (list) => Promise.all(list.map(async ([n, f]) => { try { const p = await f(); assert.deepEqual(p.errs, []); console.log('ok  ', n); await p.context().close(); } catch (e) { bad++; console.log('FAIL', n, e.message.slice(0, 300)); } }));
const queue = [...long, ...all.filter((c) => !long.includes(c))];
await Promise.all([1, 2, 3, 4].map(async () => { while (queue.length) await run([queue.shift()]); })); // more pages at once slow each other down
process.exit(bad ? 1 : 0);
