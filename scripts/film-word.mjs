// Contact sheet of a hero word scene, stepped with a fake clock so every frame is exact.
//   node scripts/film-word.mjs AIM out.png 0.5,1.5,3.2,3.3 [width] [height] [columns]
import { chromium } from 'playwright';
import sharp from 'sharp';
const [word, out, times, w = '1440', h = '810', cols = '3'] = process.argv.slice(2);
const at = times.split(',').map(Number), W = +w, H = +h, C = +cols;
setTimeout(() => { console.log('timeout'); process.exit(1); }, 75000);
const b = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chromium' }), args: ['--headless=new', '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--mute-audio'] });
const page = await (await b.newContext({ viewport: { width: W, height: H }, hasTouch: W < 700 })).newPage();
const log = [];
page.on('pageerror', (e) => log.push(e.message));
page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|preload/.test(m.text())) log.push(m.text().slice(0, 700)); });
// PICTURES=5000 makes the rendered pictures come that many ms late, PICTURES=none not at all.
if (process.env.PICTURES) await page.route('**/words/*.webp', async (r) => (process.env.PICTURES === 'none' ? r.abort() : (await new Promise((f) => setTimeout(f, +process.env.PICTURES)), r.continue())));
await page.goto(process.env.BASE || 'http://localhost:4321/', { waitUntil: 'load' });
await page.waitForTimeout(5200);
// A well-stirred background, so a scene that loses it is easy to spot.
await page.evaluate(() => { const c = document.getElementById('ascii-fluid'); for (let i = 0; i < 14; i++) c.dispatchEvent(new CustomEvent('field', { detail: { splat: [Math.random() * innerWidth, Math.random() * innerHeight, Math.random() * 60 - 30, Math.random() * 60 - 30, 1, 90] } })); });
await page.waitForTimeout(200);
const before = process.env.BEFORE ? await page.screenshot() : null;
await page.clock.install(); await page.clock.pauseAt(new Date(Date.now() + 1000));
await page.keyboard.type(word);
await page.clock.runFor(900); await page.waitForTimeout(1500); // the word is armed: let the scene load
for (let i = 0; i < 160 && !(await page.locator('.word-stage').count()); i++) { await page.clock.runFor(16); await page.waitForTimeout(40); }
let t = 0; const shots = before ? [before] : [];
for (const s of at) {
  await page.clock.runFor(Math.max(1, Math.round((s - t) * 1000))); t = s;
  shots.push(await page.screenshot());
}
const tw = Math.round((C === 1 ? W : 1800 / C)), th = Math.round((tw * H) / W);
const tiles = await Promise.all(shots.map((s) => sharp(s).resize(tw, th).toBuffer()));
await sharp({ create: { width: tw * C, height: th * Math.ceil(shots.length / C), channels: 3, background: '#444' } })
  .composite(tiles.map((input, i) => ({ input, left: (i % C) * tw, top: Math.floor(i / C) * th }))).png().toFile(out);
console.log(log.length ? log.join('\n') : 'no errors');
await Promise.race([b.close(), new Promise((r) => setTimeout(r, 3000))]); process.exit(0);
