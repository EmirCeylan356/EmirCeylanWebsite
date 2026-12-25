// Can every letter always be picked up, and does every dropped letter reach the floor?
//   BASE=http://localhost:4340 node scripts/letters-stuck.mjs [grab | fall | mail]   (all three if left out; run them side by side)
import { chromium } from 'playwright';
setTimeout(() => { console.log('timeout'); process.exit(1); }, 100000);
const b = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args: ['--headless=new', '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--mute-audio'] });
const only = process.argv[2], part = (n) => !only || only === n;
let bad = 0; const fail = (m) => { bad++; console.log('FAIL', m); };
const open = async (w, h) => { const p = await (await b.newContext({ viewport: { width: w, height: h } })).newPage(); await p.goto(process.env.BASE || 'http://localhost:4340', { waitUntil: 'load' }); await p.waitForTimeout(4600); return p; };
const boxes = (p) => p.evaluate(() => [...document.querySelectorAll('.hero-name .ch:not(.sp)')].map((e) => { const q = e.getBoundingClientRect(); return { ch: e.dataset.ch, x: q.x + q.width / 2, y: q.y + q.height / 2, w: q.width, h: q.height }; }));
const drag = async (p, a, c) => { await p.mouse.move(...a); await p.mouse.down(); for (let i = 1; i <= 8; i++) await p.mouse.move(a[0] + ((c[0] - a[0]) * i) / 8, a[1] + ((c[1] - a[1]) * i) / 8); await p.waitForTimeout(110); await p.mouse.up(); };
// Picked up: does a press in the middle of the letter take hold of a letter?
const grabs = async (p, x, y) => { await p.mouse.move(x, y); await p.mouse.down(); const got = await p.evaluate(() => document.querySelector('.ch.is-held')?.dataset.ch); return got; };
if (part('grab')) await Promise.all([[1440, 810], [390, 844], [768, 1024]].map(async ([w, h]) => {
  const p = await open(w, h), size = `${w}x${h}`, n = 10;
  // 1. Each letter carried over the other rows and gaps, set down, and picked up again.
  let miss = [], tried = 0;
  for (let i = 0; i < n; i++) for (const to of [0.3, 0.62, 0.88]) {
    await p.evaluate(() => document.getElementById('hero-reset').click()); await p.waitForTimeout(650);
    const all = await boxes(p), row = all[(i + 4) % n]; await p.evaluate(() => 0);
    await drag(p, [all[i].x, all[i].y], [w * to, row.y]); await p.waitForTimeout(350);
    const l = (await boxes(p))[i], got = await grabs(p, l.x, l.y); tried++;
    if (!got) miss.push(`${l.ch}@${to}:${await p.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e.className || e.tagName; }, [l.x, l.y])}`); await p.mouse.move(l.x, l.y - 30); await p.mouse.up();
  }
  miss.length ? fail(`${size} on the shelf: ${miss.length} of ${tried} cannot be picked up: ${miss.slice(0, 8).join(', ')}`) : console.log('ok  ', size, 'every letter can be picked up from the shelf');
  // 2. Everything on the floor: every point where a letter shows must take hold of one.
  miss = []; tried = 0;
  await p.evaluate(() => { document.getElementById('hero-reset').click(); }); await p.waitForTimeout(600); await p.evaluate(() => document.dispatchEvent(new Event('site:drop'))); await p.waitForTimeout(3500);
  for (let i = 0; i < n; i++) { const l = (await boxes(p))[i]; if (l.y > h - 4) continue; tried++; if (!(await grabs(p, l.x, l.y))) miss.push(`${l.ch}:${await p.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e?.className || e?.tagName; }, [l.x, l.y])}`); await p.mouse.up(); await p.waitForTimeout(1500); }
  miss.length ? fail(`${size} on the floor: ${miss.length} of ${tried}: ${[...new Set(miss)].slice(0, 8).join(', ')}`) : console.log('ok  ', size, 'every letter can be picked up from the floor');
}));
// 3. Held still and let go: it must come down, not hang at the top of a bounce.
if (part('fall')) await Promise.all([0, 1, 2].map(async (k) => {
  const p = await open(1440, 810), hang = [];
  for (let i = 0; i < 8; i++) {
    await p.evaluate(() => document.getElementById('hero-reset').click()); await p.waitForTimeout(700);
    const l = (await boxes(p))[(i + k * 3) % 10]; await drag(p, [l.x, l.y], [l.x + 3, l.y + 150 + i * 7]); await p.waitForTimeout(1900);
    const f = await p.evaluate((n) => { const q = document.querySelectorAll('.hero-name .ch:not(.sp)')[n].getBoundingClientRect(), o = document.querySelector('.hero-section').getBoundingClientRect(); return Math.round(o.bottom - q.bottom); }, (i + k * 3) % 10);
    if (f > 45) hang.push(`${l.ch} ${f}px up`);
  }
  hang.length ? fail(`left hanging: ${hang.join(', ')}`) : console.log('ok   8 letters let go, all came down');
}));
// 4. M A İ, then a long pause: AI must not cut in. With the L it is mail.
if (part('mail')) {
  const p = await open(1440, 810), playing = () => p.evaluate(() => document.querySelector('.hero-section').classList.contains('is-playing'));
  for (const i of [0, 3, 4, 5, 6, 9]) { const l = (await boxes(p))[i]; await p.mouse.click(l.x, l.y); await p.waitForTimeout(60); }
  await p.waitForTimeout(1800);
  const beside = async (i, j) => { const q = await boxes(p); await drag(p, [q[i].x, q[i].y], [q[j].x + q[j].w / 2 + 6, q[j].y]); await p.waitForTimeout(400); };
  await beside(8, 1); await p.waitForTimeout(3000); if (await playing()) fail('M A İ plays AI');
  await beside(7, 2); await p.waitForTimeout(3000); (await playing()) && (await p.locator('[data-w=EMAIL]').count()) ? console.log('ok   MAIL waits for its L, then plays') : fail('MAIL does not play');
}
console.log(bad ? `${bad} failed` : 'letters: ok'); process.exit(bad ? 1 : 0);
