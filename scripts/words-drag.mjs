// Spells words by hand in a real browser, with a mouse or real touch events, under the site's CSP.
//   BASE=http://localhost:4340 node scripts/words-drag.mjs [words] [sizes]
//   e.g. AIM,ICE 390x844t,1099x800,1100x800,2000x1100   (t = touch)
// Checks that each word plays its scene, loads its sound, ends cleanly and leaves the letters movable.
import { chromium, webkit, firefox } from 'playwright';
import { readFileSync } from 'node:fs';
const words = (process.argv[2] || 'AIM,ICE,EMAIL,CLEAR,ALIEN,MINE,RAIN,CINEMA,ANIME,CRANE,REALM,ACE,AI,ELMA,MILYAR,CIN,ML,YAN,YEL').split(','), sizes = (process.argv[3] || '390x844t,1440x810').split(',');
const base = process.env.BASE || 'http://localhost:4340', csp = JSON.parse(readFileSync('vercel.json', 'utf8')).headers[0].headers.find((h) => h.key === 'Content-Security-Policy').value.replace('; upgrade-insecure-requests', '');
setTimeout(() => { console.log('timeout'); process.exit(1); }, 110000);
const engine = { chromium, webkit, firefox }[process.env.ENGINE || 'chromium'];
const b = await engine.launch(engine === chromium ? { ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args: ['--headless=new', '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--mute-audio', '--autoplay-policy=user-gesture-required'] } : process.env.ENGINE_PATH ? { executablePath: process.env.ENGINE_PATH } : {});
let bad = 0;
await Promise.all(sizes.map(async (size) => {
  const touch = size.endsWith('t'), [w, h] = size.replace('t', '').split('x').map(Number);
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, ...(engine === firefox ? {} : { isMobile: touch }) });
  if (!process.env.NOCSP) await ctx.route((u) => u.pathname === '/', async (r) => { const res = await r.fetch(); await r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': csp } }); });
  for (const word of words) {
    const page = await ctx.newPage(), log = [], got = new Set();
    page.on('pageerror', (e) => log.push(e.message)); page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|preload|Layout was forced|WEBGL_debug|context was lost|lazy initialization/.test(m.text())) log.push(m.text().slice(0, 200)); });
    page.on('response', (r) => { const m = /sounds\/(\w+)/.exec(r.url()); if (m && r.ok()) got.add(m[1]); });
    await page.goto(base, { waitUntil: 'load' }); await page.waitForTimeout(4600);
    const cdp = touch && engine === chromium ? await ctx.newCDPSession(page) : null;
    const move = async (type, x, y) => cdp ? cdp.send('Input.dispatchTouchEvent', { type: { down: 'touchStart', move: 'touchMove', up: 'touchEnd' }[type], touchPoints: type === 'up' ? [] : [{ x, y }] }) : type === 'move' ? page.mouse.move(x, y) : (type === 'down' && await page.mouse.move(x, y), page.mouse[type]());
    const drag = async (a, c) => { await move('down', ...a); for (let i = 1; i <= 12; i++) { await move('move', a[0] + ((c[0] - a[0]) * i) / 12, a[1] + ((c[1] - a[1]) * i) / 12); await page.waitForTimeout(8); } await page.waitForTimeout(110); await move('up', ...c); };
    const box = () => page.evaluate(() => [...document.querySelectorAll('.hero-name .ch')].map((e) => { const r = e.getBoundingClientRect(); return { ch: e.dataset.ch === 'İ' ? 'I' : e.dataset.ch, x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, loose: e.classList.contains('is-loose') }; }));
    const home = await box(), rowY = home[9].y;
    // Everything down first: a tap knocks a letter loose. The last row then has room.
    for (let n = 0; n < 20; n++) { const i = n % 10, l = (await box())[i]; if (!l.loose) { await move('down', l.x, l.y); await move('up', l.x, l.y); await page.waitForTimeout(40); } }
    await page.waitForTimeout(1900);
    const used = []; let last = null;
    for (const c of word) {
      const all = await box(), i = all.findIndex((l, k) => l.ch === c && !used.includes(k)); used.push(i);
      const l = all[i], wide = home[i].w, x = last === null ? Math.max(wide / 2 + 14, w / 2 - (word.length / 2) * home[1].w * 0.75) : last + wide / 2 + 6;
      // Grab it by the middle; in a pile the nearest middle wins.
      const grip = await page.evaluate(([x, y]) => (document.elementFromPoint(x, y)?.closest('.ch') ? [x, y] : null), [l.x, l.y]);
      if (!grip) { log.push(`${c} is buried`); break; }
      await drag(grip, [x + grip[0] - l.x, rowY + grip[1] - l.y]); await page.waitForTimeout(260);
      const now = (await box())[i]; last = now.x + home[i].w / 2;
    }
    const played = await page.locator('.word-stage').first().waitFor({ state: 'attached', timeout: 6000 }).then(() => true, () => false);
    await page.locator('.word-stage').first().waitFor({ state: 'detached', timeout: 20000 }).catch(() => log.push('scene never ended'));
    await page.waitForTimeout(300);
    const after = await page.evaluate((v) => ({ got: document.querySelector(`[data-w="${v}"]`).classList.contains('got'), y: Math.round(scrollY), stuck: document.querySelector('.hero-section').classList.contains('is-playing'), side: (scrollTo({ left: 99, top: scrollY, behavior: 'instant' }), scrollX), focus: document.activeElement?.className }), word);
    const ok = played && after.got && !after.stuck && after.side <= 0 && got.has(word === 'CLEAR' && w < 700 ? 'clear3' : word.toLowerCase()) && !log.length;
    if (!ok) bad++;
    console.log(ok ? 'ok  ' : 'FAIL', size, word, ok ? (after.y ? `scrolled to ${after.y}` : '') : JSON.stringify({ played, ...after, sounds: [...got], log, letters: (await box()).map((l) => l.ch + Math.round(l.x) + ',' + Math.round(l.y)).join(' ') }));
    await page.close();
  }
}));
console.log(bad ? `${bad} failed` : 'words: ok'); process.exit(bad ? 1 : 0);
