// ML: a model learns where the points are. A straight line is too stiff, a hill is just right, and
// then somebody trains it one more round. It goes through every single point, also the two that lie
// on the letters, and the loss is no longer a number.
import { GROTESK, MONO, PX, clamp, dice, ease, lerp, seg, type Program, type Scene, type Stage } from '../stage';

const LINE = 1.35, FIT = 2.5, GOOD = 3.75, MORE = 4.75, OVER = 5.35, HITS = 6.55, NAN = 7.35, BACK = 8.35;

const PAPER = `uniform float on, heat, cell; uniform vec2 mid;
void main(){ ${PX}
  vec3 c=page(p); vec2 q=(p-mid)/cell, w=vec2(1./cell); vec2 a=abs(fract(q-.5)-.5), b=abs(fract(q/5.-.5)-.5)*5.;
  float thin=1.-smoothstep(.5*w.x,1.3*w.x,min(a.x,a.y)), bold=1.-smoothstep(.6*w.x,1.6*w.x,min(b.x,b.y));
  float reach=smoothstep(0.,.35,on*1.6-length((p-mid)/R)*.95), v=length((p-R*.5)/R);
  vec3 ink=mix(vec3(.016,.030,.052),vec3(.075,.012,.022),heat)*(1.25-.9*v*v);
  ink+=mix(vec3(.10,.24,.34),vec3(.45,.09,.12),heat)*(thin*.22+bold*.30)*(1.-.7*v);
  o=vec4(mix(c*(1.-.8*on),ink,reach),1.);
}`;

interface Dot { x: number; y: number; f: number; test: boolean; at: number; on?: number }

export default (): Scene => {
  let paper: Program, dots: Dot[] = [], train: Dot[] = [], k: number[] = [], thrown = [false, false], fs = 16, floor = 0, high = 0, mid = 0, wide = 0, slope = 0, left = 0, right = 0, loss: [number, number][] = [], dropped = false;
  const rnd = dice(41);
  const hill = (x: number) => floor - (floor - high) * Math.exp(-(((x - mid) / wide) ** 2) * 0.5);
  const line = (x: number) => (floor + high) / 2 + (floor - high) * 0.2 + slope * (x - mid);
  // The curve that goes through every point: a smooth one plus what is left over, swinging far out between points.
  function wild(x: number, w: number) {
    let i = 0; while (i < train.length - 2 && train[i + 1].x < x) i++;
    const a = train[i], b = train[i + 1], u = clamp((x - a.x) / (b.x - a.x), -2, 3), h = b.x - a.x, u2 = u * u, u3 = u2 * u, ra = a.y - a.f, rb = b.y - b.f;
    return hill(x) + w * ((2 * u3 - 3 * u2 + 1) * ra + (u3 - 2 * u2 + u) * h * k[i] + (-2 * u3 + 3 * u2) * rb + (u3 - u2) * h * k[i + 1]);
  }
  const curve = (x: number, t: number) => {
    const bend = ease.io(seg(t, FIT, GOOD)), w = ease.io(seg(t, OVER, HITS + 0.25)), settle = t < FIT ? Math.sin(t * 17) * 40 * Math.exp(-(t - LINE) * 3.2) * ((x - mid) / (right - left)) * 2 : 0;
    const shake = t > HITS + 0.2 ? Math.sin(t * 71 + x * 0.045) * 9 * seg(t, HITS + 0.2, NAN) ** 2 : 0;
    return lerp(line(x) + settle, w > 0 ? wild(x, w) : hill(x), bend) + shake;
  };
  const err = (set: Dot[], t: number) => Math.sqrt(set.reduce((s, d) => s + (curve(d.x, t) - d.y) ** 2, 0) / set.length) / (floor - high);

  function panel(s: Stage, t: number, a: number, hot: number) {
    const g = s.g, small = s.W < 760, w = small ? s.W - 40 : clamp(s.W * 0.25, 300, 430), h = small ? 112 : 158, x = small ? 20 : s.W - w - s.W * 0.045, y = small ? s.H - h - 70 : s.H - h - s.H * 0.09, epoch = t < LINE ? 0 : t < MORE + 0.2 ? Math.round(lerp(1, 40, seg(t, LINE, GOOD + 0.4))) : Math.round(lerp(40, 100000, seg(t, OVER - 0.1, NAN) ** 2.4)), dead = t > NAN;
    g.save(); g.globalAlpha = a; g.fillStyle = 'rgba(5,9,15,.88)'; g.strokeStyle = hot > 0.5 ? 'rgba(240,80,100,.55)' : 'rgba(120,200,230,.35)'; g.lineWidth = 1; g.beginPath(); g.rect(x + 0.5, y + 0.5, w, h); g.fill(); g.stroke();
    g.textBaseline = 'middle'; g.font = `600 ${fs}px ${MONO}`; const row = (label: string, v: string, i: number, c: string) => { const ry = y + 20 + i * fs * 1.5; g.textAlign = 'left'; g.fillStyle = '#9db0bd'; g.fillText(label, x + 14, ry); g.textAlign = 'right'; g.fillStyle = c; g.fillText(v, x + w * (small ? 0.56 : 0.6), ry); };
    const T = err(train, t), V = err(dots.filter((d) => d.test), t), show = (v: number) => (dead ? 'NaN' : v < 0.0005 ? '0.0000' : v.toFixed(4));
    row('epoch', epoch.toLocaleString('en'), 0, '#fff'); row('train loss', show(T), 1, '#7fe3f2'); row('real loss', show(V), 2, V > 0.3 && t > OVER ? '#ff6b7f' : '#ffc857');
    // Two losses against time: one goes to zero, the other has other plans.
    const px = x + w * 0.66, pw = w * 0.3, py = y + 14, ph = h - 28; if (!dead) loss.push([T, V]); if (loss.length > 900) loss.shift();
    g.strokeStyle = 'rgba(157,176,189,.4)'; g.beginPath(); g.moveTo(px, py); g.lineTo(px, py + ph); g.lineTo(px + pw, py + ph); g.stroke(); g.save(); g.beginPath(); g.rect(px, py, pw, ph); g.clip();
    for (const [j, c] of [[0, '#7fe3f2'], [1, '#ff9d57']] as const) { g.strokeStyle = c; g.lineWidth = 2; g.beginPath(); loss.forEach((l, i) => { const X = px + (i / Math.max(60, loss.length - 1)) * pw, Y = py + ph - 2 - Math.min(1.2, l[j] / 0.75) * ph; if (i) g.lineTo(X, Y); else g.moveTo(X, Y); }); g.stroke(); }
    g.restore(); g.restore();
  }

  return {
    length: 9.2,
    build(s) { paper = s.program(PAPER); fs = s.W < 760 ? 13 : 16; },
    start(s) {
      const b = s.box(), em = b.em, small = s.W < 760, n = small ? 13 : 19; mid = b.x; left = -20; right = s.W + 20; wide = Math.max(b.w * 0.72, s.W * 0.14);
      high = Math.max(small ? 200 : 96, b.y - em * 0.78); floor = Math.min(s.H * (small ? 0.72 : 0.86), b.y + em * (small ? 2.6 : 1.75)); slope = -(floor - high) * 0.00022;
      const add = (x: number, y: number, test: boolean, on?: number) => dots.push({ x, y, f: hill(x), test, on, at: 0.45 + (Math.abs(x - mid) / s.W) * 0.9 + rnd() * 0.15 });
      for (let i = 0; i < n; i++) { const x = lerp(s.W * 0.03, s.W * 0.97, (i + 0.5 + (rnd() - 0.5) * 0.35) / n); if (Math.abs(x - mid) < b.w * 0.56) continue; add(x, hill(x) + (rnd() - 0.5) * (floor - high) * 0.3, false); }
      for (const dx of [-0.52, 0, 0.52]) add(mid + dx * b.w * 1.02, hill(mid + dx * b.w) + (rnd() - 0.5) * em * 0.16, false);
      s.name.word.forEach((l, i) => { const c = s.at(l); add(c.x + (i ? 0.06 : -0.02) * em, c.y + em * 0.02, false, i); });
      for (let i = 0; i < (small ? 6 : 9); i++) { const x = lerp(s.W * 0.06, s.W * 0.94, (i + 0.5) / (small ? 6 : 9)); add(x, hill(x) + (rnd() - 0.5) * (floor - high) * 0.16, true); }
      train = dots.filter((d) => !d.test).sort((p, q) => p.x - q.x);
      k = train.map((d, i) => { const p = train[i - 1] ?? d, q = train[i + 1] ?? d; return ((q.y - q.f - p.y + p.f) / Math.max(1, q.x - p.x)) * 0.4 + ((i % 2 ? 1 : -1) * (floor - high) * (1 + rnd() * 0.9)) / Math.max(24, (q.x - p.x) / 2); });
    },
    frame(s, t, dt) {
      const g = s.g, on = ease.io(seg(t, 0, 0.8)) * (1 - ease.io(seg(t, BACK, BACK + 0.7))), heat = ease.io(seg(t, OVER, HITS)), em = s.name.em; s.wipe();
      const hot = seg(t, OVER, HITS); s.compose(dt, { letters: t > NAN }); s.fill(paper, t, { on, heat, cell: s.W < 760 ? 22 : 30, mid: [mid, s.box().y] });
      const kick = t > NAN ? Math.exp(-(t - NAN) * 9) * 12 : thrown[0] ? Math.exp(-(t - HITS) * 9) * 6 : 0; s.cv.style.transform = s.top.style.transform = kick > 0.2 ? `translate(${(Math.sin(t * 90) * kick).toFixed(1)}px,${(Math.cos(t * 77) * kick).toFixed(1)}px)` : '';
      if (t < NAN) for (const l of s.name.letters) { if (l.mode === 'free') { g.globalAlpha = 1 - on * 0.75; } const c = s.at(l), i = s.name.word.indexOf(l), hit = i < 0 ? 0 : seg(t, HITS - 0.12 + i * 0.14, HITS + 0.1 + i * 0.14), pull = Math.sin(t * 60 + i) * 5 * hit; g.globalAlpha = i < 0 ? 1 - on * 0.8 : 1; s.letter(l, c.x + pull, c.y + hit * em * 0.05, 1, hit * (i ? 0.16 : -0.13)); if (hit > 0 && !thrown[i]) thrown[i] = true; } g.globalAlpha = 1;

      const show = on * (1 - seg(t, NAN + 0.75, NAN + 1.1));
      // The points: filled ones it learns from, hollow ones it has never seen.
      for (const d of dots) {
        const pop = ease.back(seg(t, d.at, d.at + 0.28)); if (pop <= 0) continue; const fly = t > NAN ? (t - NAN) * (140 + (d.x % 97) * 5) : 0, y = d.y + fly * (t - NAN) * 2.4, near = !d.test && t > OVER && Math.abs(curve(d.x, t) - d.y) < 7, R = (s.W < 760 ? 5 : 7.5) * pop * (near ? 1.25 : 1);
        g.globalAlpha = show; g.beginPath(); g.arc(d.x, y, R, 0, 7); if (d.test) { g.strokeStyle = '#ffc857'; g.lineWidth = 2.2; g.stroke(); } else { g.fillStyle = near ? '#ff6b7f' : '#7fe3f2'; g.fill(); g.strokeStyle = '#04121a'; g.lineWidth = d.on === undefined ? 1.5 : 3; g.stroke(); }
        // How far off it still is.
        if (t > LINE + 0.2 && t < NAN && !d.test) { const c = curve(d.x, t); if (Math.abs(c - d.y) > R + 2) { g.globalAlpha = show * 0.45 * seg(t, LINE + 0.2, LINE + 0.6); g.strokeStyle = '#7fe3f2'; g.lineWidth = 1.2; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(d.x, d.y); g.lineTo(d.x, c); g.stroke(); g.setLineDash([]); } }
      }
      // The model.
      if (t > LINE) {
        const reach = lerp(left, right, ease.io(seg(t, LINE, LINE + 0.6))), burst = Math.max(0, t - NAN), hue = `rgb(255,${Math.round(lerp(255, 92, hot))},${Math.round(lerp(255, 112, hot))})`; g.globalAlpha = show; g.lineJoin = g.lineCap = 'round';
        const trace = () => { g.beginPath(); let pen = false; for (let x = left; x <= reach; x += 3) { const part = Math.floor((x - left) / 74), gap = burst > 0 && (x - left) % 74 < Math.min(40, burst * 260), v = Math.sin(part * 12.9) * 260; if (gap) { pen = false; continue; } const X = x + v * burst, Y = curve(x, Math.min(t, NAN)) + burst * (Math.cos(part * 7.7) * 320 - 160) + burst * burst * 1500; if (pen) g.lineTo(X, Y); else g.moveTo(X, Y); pen = true; } };
        trace(); g.strokeStyle = hot > 0.5 ? 'rgba(255,60,90,.28)' : 'rgba(160,230,255,.20)'; g.lineWidth = s.W < 760 ? 11 : 17; g.stroke(); g.strokeStyle = hue; g.lineWidth = s.W < 760 ? 3.2 : 4.6; g.stroke();
      }
      g.globalAlpha = 1; panel(s, t, seg(t, 0.7, 1.1) * show, hot);
      // What a teacher would write next to it.
      const say = (text: string, a: number, z: number, c: string) => { const q = seg(t, a, a + 0.2) * (1 - seg(t, z - 0.18, z)); if (q <= 0) return; const size = clamp(s.W * 0.034, 26, 50); g.save(); g.globalAlpha = q; g.font = `700 ${size}px ${GROTESK}`; g.fillStyle = c; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(text, s.W < 760 ? 20 : s.W * 0.045, (s.W < 760 ? s.H - 212 : s.H * 0.15) + (1 - ease.out(seg(t, a, a + 0.25))) * 14); g.restore(); };
      say('Too simple.', LINE + 0.35, FIT + 0.15, '#fff'); say('Just right.', GOOD - 0.15, MORE, '#9ff0c8'); say('One more epoch…', MORE + 0.05, OVER + 0.45, '#ffc857'); say('100% accurate!', HITS - 0.2, NAN, '#ff8b9b');
      if (t > NAN) {
        const q = 1 - seg(t, BACK - 0.15, BACK + 0.15), size = clamp(s.W * 0.085, 46, 128), z = lerp(1.5, 1, ease.expo(seg(t, NAN, NAN + 0.3))); if (q > 0) { g.save(); g.globalAlpha = q; g.translate(s.W / 2, s.H * 0.42); g.rotate(-0.05); g.scale(z, z); g.font = `800 ${size}px ${MONO}`; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = g.measureText('loss: NaN').width; g.fillStyle = '#ff4863'; g.fillRect(-w / 2 - size * 0.3, -size * 0.68, w + size * 0.6, size * 1.3); g.fillStyle = '#12040a'; g.fillText('loss: NaN', 0, size * 0.03); g.restore(); }
        if (!dropped) { dropped = true; s.name.word.forEach((l, i) => s.name.drop(l, i ? 420 : -420, -620, i ? 260 : -260)); }
      }
    },
  };
};
