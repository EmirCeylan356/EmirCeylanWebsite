// CRANE: the crew arrives, knocks the word over by accident, and then has to put the whole name back
// up before the light goes. When they are done the other kind of crane comes to look at the work.
// The steel, the paper and the town are rendered (scripts/word-art/crane.py); the work is done here.
import { sheet } from '../art';
import art from '../crane.json';
import { MONO, PX, clamp, dice, ease, lerp, seg, type Program, type Scene, type Stage } from '../stage';
import type { Letter } from '../../hero-letters';

const HIT = 1.25, START = 2.15, DAY = 5.3;

const SITE = `uniform sampler2D town; uniform float on, sun, have; 
void main(){ ${PX}
  // The picture covers the screen and stands on its lower edge.
  float k=max(R.x/1600.,R.y/900.); vec2 u=vec2((p.x-R.x*.5)/(1600.*k)+.5,1.-(R.y-p.y)/(900.*k));
  vec3 day=texture(town,vec2(u.x,u.y*.5)).rgb, night=texture(town,vec2(u.x,.5+u.y*.5)).rgb; vec3 c=mix(day*vec3(.74,.66,.70),night*1.12,sun);
  if(have<.5) c=mix(vec3(.03,.03,.08),vec3(.30,.09,.08),u.y)*(1.-.6*sun);
  c*=1.-.38*exp(-pow((u.y-.50)*2.6,2.)); c+=(h2(p+T)-.5)*.014; o=vec4(mix(page(p),c,on),1.);
}`;

export default (): Scene => {
  let site: Program, tex: WebGLTexture, town: ImageBitmap | null = null, parts: ImageBitmap | null = null, jobs: { l: Letter; x: number; y: number; r: number; hx: number; hy: number }[] = [], T = 0.5, DONE = 7.2, hit = false, jib = 90, mast = 90, set = -1, wide = false, last = 0;
  const puffs: { x: number; y: number; t: number; k: number }[] = [], rnd = dice(19);

  /** One rendered part, placed by the unit coordinates it was made with. */
  function part(g: CanvasRenderingContext2D, name: 'top' | 'jib' | 'mast' | 'trolley' | 'hook', w: number, x = 0, y = 0, cut = 1) {
    const [sx, sy, sw, sh, ux, uy] = art[name], k = w / art.unit; if (parts) g.drawImage(parts, sx, sy, sw * cut, sh, x + ux * w, y + uy * w, sw * k * cut + (cut === 1 && name === 'jib' ? 0.4 : 0), sh * k + (name === 'mast' ? 0.4 : 0));
  }
  /** The paper crane; `beat` runs from 0 to 1 over one stroke of the wings. */
  function bird(g: CanvasRenderingContext2D, x: number, y: number, k: number, beat: number, turn: number) {
    const [bx, by, bw, bh] = art.bird, f = (((beat % 1) + 1) % 1) * 12, i = Math.floor(f), w = k * 4.1, h = (w * bh) / bw; if (!parts) return;
    g.save(); g.translate(x, y); g.rotate(turn); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = k * 0.25; g.shadowOffsetY = k * 0.12; g.drawImage(parts, bx + (i % 4) * bw, by + Math.floor(i / 4) * bh, bw, bh, -w / 2, -h / 2, w, h); g.restore();
  }

  function machine(s: Stage, trolley: number, hook: { x: number; y: number }, up: number, t: number) {
    const g = s.g, w = clamp(s.W * 0.026, 15, 34), gone = (1 - up) * (jib + 260), y = jib - gone, step = art.mast[3] / art.unit; g.imageSmoothingQuality = 'high';
    for (let i = Math.ceil((s.H - y) / w / step) + 1; i >= 0; i--) part(g, 'mast', w, mast, y - (art.mast[5] - 3 * 0.974) * w + i * step * w);
    for (let x = 3; mast + x * w < s.W + 10; x += 4) part(g, 'jib', w, mast + (x - 4) * w, y);
    // The stays are cables, and a cable is a line.
    const head = y - w * 2.92; for (const [c, lw] of [['rgba(20,10,20,.55)', 2.6], ['#b9b3bd', 1.1]] as const) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); for (const x of [mast + w * 11, mast + w * 24, mast - w * 5.6]) { g.moveTo(mast, head); g.lineTo(x, y - w * (x > mast ? 0.8 : 0.45)); } g.stroke(); }
    part(g, 'top', w, mast, y);
    const blink = 0.35 + 0.65 * Math.max(0, Math.sin(t * 5)), lamp = g.createRadialGradient(mast, y - w * 3.3, 0, mast, y - w * 3.3, w * 1.3); lamp.addColorStop(0, `rgba(255,60,70,${0.75 * blink})`); lamp.addColorStop(1, 'rgba(255,40,60,0)'); g.fillStyle = lamp; g.fillRect(mast - w * 1.4, y - w * 4.7, w * 2.8, w * 2.8);
    // Trolley, cables, hook.
    const hy = hook.y - gone, a = Math.atan2(hook.x - trolley, hy - y); for (const [c, lw] of [['rgba(15,8,16,.6)', 3], ['#cfc8cf', 1.3]] as const) { g.strokeStyle = c; g.lineWidth = lw; for (const k of [-0.2, 0.2]) { g.beginPath(); g.moveTo(trolley + k * w, y + w * 0.8); g.lineTo(hook.x + k * w + Math.sin(a) * -w * 1.4, hy - Math.cos(a) * w * 1.4); g.stroke(); } }
    part(g, 'trolley', w, trolley, y + w * 0.36); g.save(); g.translate(hook.x, hy); g.rotate(-a); part(g, 'hook', w); g.restore();
  }

  return {
    length: 11,
    build(s) { site = s.program(SITE); tex = s.texture(); },
    async load() { [parts, town] = await Promise.all([sheet('crane'), sheet('town')]); },
    start(s) { if (town) s.upload(tex, town); wide = s.W >= 760; jib = clamp(s.H * 0.13, 78, 150); mast = wide ? Math.max(20, s.W * 0.021) : 13; },
    frame(s, t, dt) {
      const g = s.g, em = s.name.em, o = s.name.hero.getBoundingClientRect(), b = s.box(); s.wipe();
      const on = ease.io(seg(t, 0, 0.6)) * (1 - ease.io(seg(t, this.length - 0.75, this.length - 0.05))), w = clamp(s.W * 0.026, 15, 34);
      if (t > HIT && !hit) { hit = true; s.name.word.forEach((l, i) => s.name.drop(l, 520 + i * 150, -330 - rnd() * 260, 160 + i * 60)); for (const l of s.name.letters) if (l.mode === 'home' && !s.name.word.includes(l)) s.name.drop(l, 200 + rnd() * 160, -260); } // all of it comes down, so the job always takes as long as its sound
      if (t > START && !jobs.length) {
        // Everything that is not where it belongs, in the order it is read.
        jobs = s.name.letters.filter((l) => l.mode !== 'home').map((l) => { l.mode = 'scene'; const c = s.at(l); return { l, x: c.x, y: c.y, r: (((l.r % 360) + 540) % 360) - 180, hx: o.left + l.hx, hy: o.top + l.hy }; });
        T = clamp(DAY / jobs.length, 0.5, 0.85); DONE = START + T * jobs.length; this.length = DONE + 3.1;
      }
      // Where the hook is. The trolley runs a little ahead of it, so the cable leans the way it should.
      const top = jib + w * 3.6, park = { x: s.W * (wide ? 0.8 : 0.86), y: top + em * 0.1 };
      const hookAt = (q: number): { x: number; y: number; job: number; carry: boolean } => {
        if (q < START) { const u = seg(q, 0.75, HIT + 0.35); return { x: lerp(Math.max(mast + w * 2, b.x0 - em * 1.9), b.x1 + em * 0.7, ease.io(u)), y: lerp(top, b.y - em * 0.1, Math.sin(clamp(u * 1.15) * Math.PI) ** 0.6), job: -1, carry: false }; }
        const j = Math.floor((q - START) / T); if (j >= jobs.length) { const l = jobs[jobs.length - 1], u = ease.io(seg(q, DONE, DONE + 0.8)); return { x: lerp(l?.hx ?? park.x, park.x, u), y: lerp((l?.hy ?? park.y) - em * 0.36, park.y, u), job: -1, carry: false }; }
        const u = (q - START) / T - j, c = jobs[j], p = j ? { x: jobs[j - 1].hx, y: jobs[j - 1].hy - em * 0.36 } : { x: b.x1 + em * 0.7, y: top }, up = em * 0.36, side = Math.abs(Math.sin((c.r * Math.PI) / 180)), grab = { x: c.x, y: c.y - lerp(em * 0.36, c.l.w * 0.5, side) };
        const high = (y0: number, y1: number, k: number, lift: number) => lerp(y0, y1, k) - Math.sin(k * Math.PI) * Math.min(lift, Math.max(0, Math.min(y0, y1) - top + Math.abs(y0 - y1) * 0.5));
        if (u < 0.4) { const k = ease.io(u / 0.4); return { x: lerp(p.x, grab.x, k), y: high(p.y, grab.y, k, em * 0.7), job: j, carry: false }; }
        if (u < 0.47) return { ...grab, job: j, carry: true };
        const k = ease.io(seg(u, 0.47, 0.9)); return { x: lerp(grab.x, c.hx, k), y: high(grab.y, c.hy - up, k, em * 1.0), job: j, carry: u < 0.9 };
      };
      const h = hookAt(t), ahead = hookAt(t + 0.05), reach = Math.max(12, (h.y - jib) * 0.3), trolley = clamp(h.x + clamp((ahead.x - h.x) * 1.8, -reach, reach), mast + w * 1.2, s.W - w), lean = Math.atan2(h.x - trolley, Math.max(60, h.y - jib));
      jobs.forEach((c, j) => {
        const u = (t - START) / T - j; if (u < 0.44 || j <= set) return;
        if (u >= 0.9) { set = j; c.l.dx = 0; c.l.dy = -em * 0.02; c.l.r = 0; c.l.vx = c.l.vy = c.l.vr = 0; s.name.goHome(c.l); last = t; for (let i = 0; i < 7; i++) puffs.push({ x: c.hx + (rnd() - 0.5) * c.l.w * 1.1, y: c.hy + em * 0.35, t, k: 0.5 + rnd() }); return; }
        const k = ease.io(seg(u, 0.47, 0.72)), r = lerp(c.r, 0, k), side = Math.abs(Math.sin((r * Math.PI) / 180)), drop = lerp(em * 0.36, c.l.w * 0.5, side); c.l.r = r - (lean * 180) / Math.PI * seg(u, 0.47, 0.55) * 1.2; c.l.dx = h.x + Math.sin(-lean) * -drop - o.left - c.l.hx; c.l.dy = h.y + drop - o.top - c.l.hy;
      });

      s.compose(dt, { letters: false }); s.fill(site, t, { on, sun: ease.io(seg(t, 0.8, DONE)), town: tex, have: town ? 1 : 0 });
      const jolt = t > HIT && t < HIT + 0.4 ? Math.exp(-(t - HIT) * 9) * 7 : Math.exp(-(t - last) * 22) * (last ? 2.5 : 0); s.cv.style.transform = s.top.style.transform = jolt > 0.15 ? `translate(${(Math.sin(t * 90) * jolt).toFixed(1)}px,${(Math.cos(t * 77) * jolt).toFixed(1)}px)` : '';
      for (const l of s.name.letters) { const c = s.at(l); s.letter(l, c.x, c.y, l.s, (l.r * Math.PI) / 180); }
      for (const p of puffs) { const u = (t - p.t) / 0.55; if (u > 1) continue; const r = em * 0.12 * p.k * (0.5 + u * 1.8), x = p.x + (p.x % 7 - 3) * u * 9, y = p.y - u * 14 * p.k, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(214,176,160,${(1 - u) ** 2 * 0.4})`); q.addColorStop(1, 'rgba(214,176,160,0)'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
      const rise = ease.out(seg(t, 0.15, 0.8)) * (1 - ease.in(seg(t, DONE + 2.1, DONE + 2.7))); g.save(); g.globalAlpha = on; machine(s, trolley, h, rise, t); g.restore();

      // The other crane.
      const B = DONE + 0.35; if (jobs.length && t > B) {
        const first = Math.min(...s.name.letters.map((l) => l.hy)), last_ = Math.max(...s.name.letters.map((l) => l.hy)), Y = s.name.letters.find((l) => l.ch === (last_ - first > em * 0.4 ? 'M' : 'Y'))!, c = s.at(Y), k = clamp(em * 0.34, 32, 74), fly = ease.io(seg(t, B, B + 0.85)), off = ease.in(seg(t, B + 1.75, B + 2.5)), land = { x: c.x, y: c.y - em * 0.36 - k * 0.42 }, sit = fly >= 1 && off <= 0;
        const x = lerp(lerp(-k * 2, land.x, fly), s.W + k * 3, off), y = lerp(lerp(s.H * 0.2, land.y, fly) - Math.sin(fly * Math.PI) * em * 0.5, s.H * 0.08, off); bird(g, x, y, k, sit ? 0.19 + 0.05 * Math.sin(t * 3) : (t - B) * 2.9, sit ? 0 : -0.16 + 0.1 * Math.sin(t * 8));
        const fs = clamp(s.W * 0.014, 14, 19), a = seg(t, B + 0.95, B + 1.15) * (1 - seg(t, B + 1.8, B + 2.0)); g.globalAlpha = a; g.fillStyle = '#fff'; g.font = `500 ${fs}px ${MONO}`; g.textBaseline = 'middle'; // Phones have the status line above the bird, so there it goes beside it.
        if (s.W < 760) { g.textAlign = 'left'; g.fillText('(the other kind)', land.x + k * 1.35, land.y - k * 0.75); } else { g.textAlign = 'center'; g.fillText('(the other kind)', land.x, Math.max(land.y - k * 1.75, jib + 26 + fs)); } g.globalAlpha = 1;
      }
    },
    end(s) { s.cv.style.transform = ''; },
  };
};
