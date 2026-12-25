// The background must be there and moving, also on a busy computer and with 3D graphics blocked:
// BASE=http://localhost:4340 node scripts/background-alive.mjs
import { chromium } from 'playwright';
setTimeout(() => { console.log('timeout'); process.exit(1); }, 70000);
const base = process.env.BASE || 'http://localhost:4340', gpu = ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'];
const look = () => {
  const c = document.getElementById('ascii-fluid'); if (!c) return null;
  const k = document.createElement('canvas'); k.width = 200; k.height = 110; const g = k.getContext('2d');
  c.dispatchEvent(new CustomEvent('field', { detail: { step: 0 } })); g.drawImage(c, 0, 0, 200, 110);
  const d = g.getImageData(0, 0, 200, 110).data; let lit = 0, sum = 0; for (let i = 3; i < d.length; i += 4) { if (d[i] > 3) lit++; sum += d[i] * (i % 9973); } return { lit, sum };
};
let bad = 0;
async function check(name, args, slow, spoil) {
  const b = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args: ['--headless=new', '--mute-audio', ...args] });
  const p = await b.newPage({ viewport: { width: 1440, height: 810 } });
  if (slow) await (await p.context().newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: slow });
  await p.goto(base, { waitUntil: 'load' }); await p.waitForTimeout(slow ? 14000 : 7000);
  if (spoil) { await p.evaluate(() => document.getElementById('ascii-fluid').getContext('webgl').getExtension('WEBGL_lose_context').loseContext()); await p.waitForTimeout(7000); }
  const a = await p.evaluate(look); await p.waitForTimeout(1500); const z = await p.evaluate(look), ok = a && z && z.lit > 60 && a.sum !== z.sum;
  if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name, JSON.stringify([a, z])); if (process.argv[2]) await p.screenshot({ path: `${process.argv[2]}/bg-${name.replace(/ /g, '-')}.png` }); await b.close();
}
await check('normal', gpu); // alone: the others are slowed down on purpose
await Promise.all([check('busy computer', gpu, 6), check('no 3D graphics', ['--disable-gpu', '--disable-3d-apis']), check('graphics lost', gpu, 0, true)]);
process.exit(bad ? 1 : 0);
