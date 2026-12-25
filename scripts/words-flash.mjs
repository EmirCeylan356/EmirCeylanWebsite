// Counts bright flashes the way WCAG 2.3.1 does: BASE=http://localhost:4340 node scripts/words-flash.mjs ANIME 1440x810
// Steps the scene at 30 frames a second. A flash is a pair of opposite changes of 10% or more in relative
// luminance; more than three in one second over more than a quarter of the central field of view is a fail.
import { chromium } from 'playwright';
import sharp from 'sharp';
const word = process.argv[2], [w, h] = (process.argv[3] || '1440x810').split('x').map(Number), GW = 48, GH = Math.round((48 * h) / w), FPS = 30;
setTimeout(() => { console.log(word, 'timeout'); process.exit(1); }, 110000);
const b = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args: ['--headless=new', '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--mute-audio'] });
const page = await b.newPage({ viewport: { width: w, height: h } });
await page.goto(process.env.BASE || 'http://localhost:4340', { waitUntil: 'load' }); await page.waitForTimeout(3000);
await page.clock.install(); await page.clock.pauseAt(new Date(Date.now() + 1000)); await page.keyboard.type(word);
await page.clock.runFor(900); await page.waitForTimeout(1200);
for (let i = 0; i < 200 && !(await page.locator('.word-stage').count()); i++) { await page.clock.runFor(16); await page.waitForTimeout(20); }
const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), frames = [];
while (await page.locator('.word-stage').count()) {
  const px = await sharp(await page.screenshot({ type: 'jpeg', quality: 80 })).resize(GW, GH, { kernel: 'cubic', fit: 'fill' }).removeAlpha().raw().toBuffer();
  frames.push(Float32Array.from({ length: GW * GH }, (_, i) => 0.2126 * lin(px[i * 3]) + 0.7152 * lin(px[i * 3 + 1]) + 0.0722 * lin(px[i * 3 + 2])));
  await page.clock.runFor(1000 / FPS);
}
// For every cell, the moments its luminance has turned round by 10% or more.
const turns = Array.from({ length: GW * GH }, (_, c) => {
  const out = []; let lo = frames[0][c], hi = lo, dir = 0;
  frames.forEach((f, n) => { const v = f[c]; if (dir <= 0 && v - lo >= 0.1 && lo < 0.8) { out.push(n); dir = 1; hi = v; } else if (dir >= 0 && hi - v >= 0.1 && v < 0.8) { out.push(n); dir = -1; lo = v; } if (dir >= 0) hi = Math.max(hi, v); if (dir <= 0) lo = Math.min(lo, v); }); return out;
});
// The field of view is 341x256 CSS px, or a third of a wider screen; look at every place it could be.
// Stricter than the rule: patches count together even when they do not flash at the same moment.
const bw = Math.min(GW, Math.round(GW * Math.max(341 / w, 1 / 3))), bh = Math.min(GH, Math.round(bw * 0.75)); let worst = [0, 0, 0, 0, 0];
for (let n = 0; n < frames.length; n += 3) {
  const flashes = turns.map((t) => Math.floor(t.filter((q) => q >= n && q < n + FPS).length / 2));
  for (let y = 0; y + bh <= GH; y += 2) for (let x = 0; x + bw <= GW; x += 2) { const v = []; for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) v.push(flashes[(y + j) * GW + x + i]); const over = v.filter((q) => q > 3).length / v.length; v.sort((p, q) => q - p); const got = v[Math.floor(v.length / 4)]; if (got > worst[0] || (got === worst[0] && over > worst[4])) worst = [got, n / FPS, x, y, over]; }
}
const c = w / GW;
console.log(worst[0] > 3 ? 'FAIL' : 'ok  ', word, `${w}x${h}`, `${frames.length} frames, at most ${worst[0]} flashes in a second, from ${worst[1].toFixed(1)} s; over the limit in ${(worst[4] * 100).toFixed(0)}% (25% fails) of the box at ${Math.round(worst[2] * c)},${Math.round(worst[3] * c)}`);
process.exit(worst[0] > 3 ? 1 : 0);
