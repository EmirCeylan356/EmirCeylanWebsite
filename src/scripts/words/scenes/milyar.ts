// MİLYAR ("billion"): the counter runs to a billion lira and it rains coins. Then it is 2005, six
// zeros are struck off the currency, and what is left is a thousand.
import { GROTESK, MONO, PX, clamp, dice, ease, lerp, seg, type Program, type Scene, type Stage } from '../stage';

const TOP = 3.1, CUT = 4.35, GONE = 5.75;
const FULL = '1.000.000.000';

const GOLD = `uniform float on, heat, drain; uniform vec2 at;
void main(){ ${PX}
  float fall=smoothstep(R.y*1.05,R.y*.1,p.y); vec2 d=(p-at)/vec2(R.x*.62,R.y*.5); float glow=exp(-dot(d,d)*1.5);
  float a=atan(p.x-at.x,p.y-at.y+R.y*.9); float rays=pow(noise(vec2(a*16.,T*.35)),2.)*fall;
  vec3 c=vec3(1.,.70,.20)*(glow*.20+rays*.11)*heat; c+=(h2(p)-.5)*.012; c=mix(c,vec3(luma(c))*vec3(.7,.8,1.),drain);
  o=vec4(max(c,0.)*on,on*.90);
}`;

interface Coin { x: number; y: number; vx: number; vy: number; a: number; va: number; tilt: number; r: number; t: number; rest: boolean; side: number }

export default (): Scene => {
  let gold: Program, coins: Coin[] = [], face: HTMLCanvasElement[] = [], R = 26, heap: Float32Array, size = 90, y0 = 0, made = 0, freed = false, glyph: number[] = [], unit = 0;
  const rnd = dice(8), STEP = 7;
  const lost: { i: number; x: number; y: number; vx: number; vy: number; r: number; vr: number; ch: string }[] = [];
  const COUNT = 95;

  /** One coin face, struck in metal: a rim, a ring of dots, and the sign. */
  function strike(px: number, silver = false) {
    const c = document.createElement('canvas'); c.width = c.height = Math.ceil(px * 2.1); const g = c.getContext('2d')!; g.translate(c.width / 2, c.height / 2); g.scale(px, px);
    const m = (a: string, b: string, d: string) => { const k = g.createLinearGradient(-0.7, -0.8, 0.6, 0.9); k.addColorStop(0, a); k.addColorStop(0.42, b); k.addColorStop(0.56, a); k.addColorStop(1, d); return k; };
    const [A, B, D] = silver ? ['#f4f6f8', '#b9c0c8', '#6d757f'] : ['#ffe9a0', '#eeb02c', '#9a5a0c'], [a, b, d] = silver ? ['#ffe39a', '#dfa32a', '#99600f'] : ['#fff0b5', '#e2a022', '#a8660f'];
    g.fillStyle = m(A, B, D); g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.strokeStyle = silver ? '#4d545c' : '#7a4407'; g.lineWidth = 0.04; g.stroke();
    g.fillStyle = m(d, b, a); g.beginPath(); g.arc(0, 0, 0.74, 0, 7); g.fill(); g.fillStyle = m(a, b, d); g.beginPath(); g.arc(0, 0, 0.69, 0, 7); g.fill();
    g.fillStyle = silver ? 'rgba(60,66,74,.55)' : 'rgba(110,60,5,.5)'; for (let i = 0; i < 26; i++) { const q = (i / 26) * 6.283; g.beginPath(); g.arc(Math.cos(q) * 0.865, Math.sin(q) * 0.865, 0.034, 0, 7); g.fill(); }
    // The lira sign, drawn: a stem that turns, and two bars.
    g.lineCap = 'round'; g.lineJoin = 'round'; for (const [o, c2] of [[0.03, 'rgba(255,246,205,.85)'], [0, '#7d4705']] as const) { g.strokeStyle = c2; g.lineWidth = 0.115; g.beginPath(); g.moveTo(-0.1 + o, -0.48 + o); g.lineTo(-0.1 + o, 0.44 + o); g.bezierCurveTo(0.2 + o, 0.44 + o, 0.36 + o, 0.24 + o, 0.36 + o, -0.02 + o); g.moveTo(-0.34 + o, -0.02 + o); g.lineTo(0.2 + o, -0.26 + o); g.moveTo(-0.34 + o, 0.18 + o); g.lineTo(0.2 + o, -0.06 + o); g.stroke(); }
    return c;
  }
  function coin(g: CanvasRenderingContext2D, c: Coin, i: number) {
    const k = Math.abs(Math.cos(c.tilt)), thick = c.r * 0.17 * Math.sin(c.tilt), flat = Math.max(0.09, k); g.save(); g.translate(c.x, c.y); g.rotate(c.a);
    g.fillStyle = i % 5 ? '#8d5510' : '#79818a'; g.beginPath(); g.ellipse(0, Math.abs(thick), c.r, c.r * flat, 0, 0, 7); g.fill(); g.fillRect(-c.r, 0, c.r * 2, Math.abs(thick));
    g.scale(1, flat); g.drawImage(face[i % 5 ? 0 : 1], -c.r * 1.05, -c.r * 1.05, c.r * 2.1, c.r * 2.1); g.restore();
  }

  return {
    length: 7.2,
    build(s) { gold = s.program(GOLD); R = clamp(Math.min(s.W, s.H) * 0.042, 17, 34); const px = R * 1.3 * Math.min(2, s.dpr); face = [strike(px), strike(px, true)]; heap = new Float32Array(Math.ceil(s.W / STEP) + 2); },
    start(s) {
      const g = s.g; g.font = `700 100px ${GROTESK}`; const w = g.measureText('0').width * 10 + g.measureText('.').width * 3 + 60; size = Math.min((s.W * (s.W < 600 ? 0.8 : 0.88) * 100) / w, s.H * 0.2, 170);
      unit = (g.measureText('0').width / 100) * size; glyph = [...FULL].map((c) => (c === '.' ? unit * 0.42 : unit)); const b = s.box(); y0 = b.y - b.em * 0.62 - size * 0.42; if (y0 < 74 + size * 0.5) y0 = b.y + b.em * 0.6 + size * 0.6;
    },
    frame(s, t, dt) {
      const g = s.g, em = s.name.em, b = s.box(); s.wipe(); s.clear();
      const on = ease.io(seg(t, 0, 0.5)) * (1 - ease.io(seg(t, 6.15, 6.75))), u = seg(t, 0.35, TOP), value = Math.min(1e9, Math.floor(10 ** (u * 9))), top = t >= TOP, drain = ease.io(seg(t, CUT, CUT + 0.9));
      s.fill(gold, t, { on, at: [b.x, y0], heat: ease.in(u) + (top ? 0.9 * Math.exp(-(t - TOP) * 1.6) + 0.25 : 0), drain });

      // Coins. They land on a heap that remembers its own height, so the pile really grows.
      const want = Math.floor(COUNT * clamp((s.W * s.H) / 1.3e6, 0.55, 1) * (ease.in(u) * 0.55 + seg(t, TOP, TOP + 0.95) * 0.45));
      while (made < want && t < CUT) { made++; coins.push({ x: s.W * (0.04 + rnd() * 0.92), y: -R * 2 - rnd() * 260, vx: (rnd() - 0.5) * 160, vy: 420 + rnd() * 500, a: (rnd() - 0.5) * 0.8, va: (rnd() - 0.5) * 3, tilt: rnd() * 6, r: R * (0.82 + rnd() * 0.36), t, rest: false, side: rnd() }); }
      const pull = t > CUT + 0.15 ? t - CUT - 0.15 : 0;
      for (const [i, c] of coins.entries()) {
        if (pull && c.rest && pull > c.side * 0.5) { c.rest = false; c.vx = (c.x - b.x) * 0.6; c.vy = -260 - rnd() * 260; c.t = -1; } // off they go again, through the floor
        if (!c.rest) {
          c.vy += 2300 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.a += c.va * dt; c.tilt += (3 + c.side * 4) * dt;
          if (c.x < c.r) { c.x = c.r; c.vx = Math.abs(c.vx) * 0.6; } if (c.x > s.W - c.r) { c.x = s.W - c.r; c.vx = -Math.abs(c.vx) * 0.6; }
          const k = Math.floor(c.x / STEP), wide = Math.ceil(c.r / STEP), ground = s.H - (heap[k] ?? 0) - c.r * 0.35;
          if (c.t >= 0 && c.y > ground && c.vy > 0) {
            if (c.vy > 760) { c.vy *= -0.24; c.vx += (rnd() - 0.5) * 240; c.y = ground; }
            else { c.rest = true; c.y = ground; c.tilt = 1.12 + rnd() * 0.3; c.a = (rnd() - 0.5) * 0.45; for (let q = -wide; q <= wide; q++) { const j = k + q; if (j >= 0 && j < heap.length) heap[j] += c.r * 0.52 * (1 - (q / (wide + 1)) ** 2); } }
          }
        }
        if (c.y < s.H + 80) { g.globalAlpha = 1 - seg(t, 6.9, 7.3); coin(g, c, i); }
      }
      g.globalAlpha = 1;

      // The number. The wheels spin like a till's; only the first digit can be read.
      const text = value.toLocaleString('de-DE'), chars = [...text], slots = glyph.slice(glyph.length - chars.length), keep = 5, squeeze = ease.back(seg(t, CUT + 0.75, CUT + 1.15)), sign = size * 0.62;
      const wAll = slots.reduce((a, q) => a + q, 0), wKeep = slots.slice(0, keep).reduce((a, q) => a + q, 0), pop = top ? 1 + 0.09 * Math.exp(-(t - TOP) * 6) * Math.cos((t - TOP) * 13) : 1, out = 1 - seg(t, 6.15, 6.6);
      const full = glyph.reduce((a, q) => a + q, 0), w = top && t > CUT ? lerp(wAll, wKeep, squeeze) : full; let x = top ? b.x - w / 2 : b.x + full / 2 - wAll; // grows to the left, so no digit ever moves
      g.save(); g.translate(b.x, y0); g.scale(pop, pop); g.translate(-b.x, -y0); g.font = `700 ${size}px ${GROTESK}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.globalAlpha = seg(t, 0.25, 0.45) * out;
      const ink = g.createLinearGradient(0, y0 - size * 0.42, 0, y0 + size * 0.42); if (drain < 0.5) { ink.addColorStop(0, '#fff6d2'); ink.addColorStop(0.5, '#ffd76a'); ink.addColorStop(1, '#f0a92a'); } else { ink.addColorStop(0, '#fff'); ink.addColorStop(1, '#cfd4da'); }
      chars.forEach((c, i) => {
        const cx = x + slots[i] / 2; x += slots[i]; if (t > CUT && i >= keep) { const j = i - keep, t0 = CUT + 0.05 + (chars.length - 1 - i) * 0.065;
          if (t >= t0 && lost.every((l) => l.i !== i)) lost.push({ i, x: cx, y: y0, vx: (j - 3) * 34 + (rnd() - 0.5) * 120, vy: -260 - rnd() * 280, r: 0, vr: (rnd() - 0.5) * 9, ch: c });
          if (t >= t0) return; }
        const roll = !top && c !== '.' && i > 0; g.shadowColor = `rgba(255,170,40,${0.55 * (1 - drain)})`; g.shadowBlur = size * 0.28; g.fillStyle = ink;
        if (roll) { g.save(); g.beginPath(); g.rect(cx - unit * 0.6, y0 - size * 0.46, unit * 1.2, size * 0.92); g.clip(); g.shadowBlur = 0; // A quick wheel is a smear, as it is to the eye; sharp digits at this speed would strobe.
          const a = g.globalAlpha; g.globalAlpha = a * 0.2; for (let q = 0; q < 9; q++) g.fillText(String((i * 3 + q) % 10), cx, y0 + size * (0.03 + (q - 4) * 0.13 + 0.03 * Math.sin(t * 9 + i))); g.globalAlpha = a; g.restore(); }
        else g.fillText(c, cx, y0 + size * 0.03);
      });
      g.shadowBlur = 0; g.font = `600 ${sign * 0.62}px ${MONO}`; g.fillStyle = drain < 0.5 ? '#ffd76a' : '#cfd4da'; g.globalAlpha *= 0.95; g.textAlign = 'left'; g.fillText('TL', b.x + w / 2 + size * 0.14, y0 + size * 0.17);
      g.restore();
      // Six zeros fall off, one after another.
      for (const l of lost) { l.vy += 1900 * dt; l.x += l.vx * dt; l.y += l.vy * dt; l.r += l.vr * dt; if (l.y > s.H + size) continue; g.save(); g.translate(l.x, l.y); g.rotate(l.r); g.font = `700 ${size}px ${GROTESK}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#8b9199'; g.fillText(l.ch, 0, 0); g.restore(); }
      // The line that explains it, for anyone too young to remember.
      const say = '2005: altı sıfır atıldı.', fs = clamp(s.W * 0.018, 16, 24); g.globalAlpha = seg(t, CUT + 0.8, CUT + 1.1) * out; g.font = `500 ${fs}px ${MONO}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(say, b.x, s.W >= 600 ? y0 - size * 0.62 : y0 - size * 0.95); g.globalAlpha = 1;

      // The word is buried, shines while it is rich, and shrugs when it is not.
      s.name.word.forEach((l, i) => {
        if (freed) return; const c = s.at(l), jump = top && t < CUT ? Math.abs(Math.sin((t - TOP) * 5 - i * 0.55)) * em * 0.14 * (1 - seg(t, TOP + 0.6, CUT)) : 0; l.o = 0;
        s.letter(l, c.x, c.y - jump, 1, top && t < CUT ? Math.sin((t - TOP) * 5 - i * 0.55) * 0.05 : 0);
      });
      if (t > GONE + 0.72 && !freed) { freed = true; s.name.word.forEach((l, i) => s.name.drop(l, (i - 2.5) * 90, -120 - (i % 3) * 60, (i % 2 ? 1 : -1) * 90)); }
    },
  };
};
