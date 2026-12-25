// Real frame times of the scenes: BASE=http://localhost:4340 node scripts/words-speed.mjs [words] [WxH] [cpu slowdown]
import { chromium } from 'playwright';
const words = (process.argv[2] || 'AIM,ICE,EMAIL,CLEAR,ALIEN,MINE,RAIN,CINEMA,ANIME,CRANE,REALM,ACE,AI,ELMA,MILYAR,CIN,YAN,ML,YEL').split(','), [w, h] = (process.argv[3] || '1440x810').split('x').map(Number), slow = +(process.argv[4] || 1);
setTimeout(() => { console.log('timeout'); process.exit(1); }, 110000);
const b = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args: ['--headless=new', '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--mute-audio', ...(process.env.LOWGPU ? ['--force_low_power_gpu'] : [])] });
const page = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: w < 600 ? 2 : 1 });
await page.goto(process.env.BASE || 'http://localhost:4340', { waitUntil: 'load' }); await page.waitForTimeout(1500);
console.log(await page.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'), e = g?.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'no gpu'; }));
if (slow > 1) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: slow });
for (const word of words) {
  await page.evaluate(() => { scrollTo({ top: 0, behavior: 'instant' }); window.__t = []; const run = (n) => { if (document.querySelector('.word-stage')) window.__t.push(n); window.__r = requestAnimationFrame(run); }; cancelAnimationFrame(window.__r); run(performance.now()); });
  await page.keyboard.type(word, { delay: 60 });
  await page.waitForSelector('.word-stage', { state: 'attached', timeout: 8000 }); await page.waitForSelector('.word-stage', { state: 'detached', timeout: 25000 });
  const d = await page.evaluate(() => window.__t.slice(1).map((x, i) => x - window.__t[i]).sort((a, b) => a - b));
  console.log(word.padEnd(7), `${(1000 / (d.reduce((a, x) => a + x, 0) / d.length)).toFixed(0)} fps`, `p95 ${d[Math.floor(d.length * 0.95)].toFixed(0)} ms`, `worst ${d.at(-1).toFixed(0)} ms`);
  await page.waitForTimeout(500);
}
process.exit(0);
