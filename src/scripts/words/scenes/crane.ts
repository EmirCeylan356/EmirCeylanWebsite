// CRANE: the crew arrives, knocks the word over by accident, and then has to put the whole name back
// up before the light goes. When they are done the other kind of crane comes to look at the work.
import { MONO, PX, clamp, dice, ease, lerp, seg, type Program, type Scene, type Stage } from '../stage';
import type { Letter } from '../../hero-letters';

const HIT = 1.25, START = 2.15, DAY = 5.3;

const SITE = `uniform float on, sun; uniform vec2 ground;
void main(){ ${PX}
  vec3 c=page(p)*.34; float y=p.y/ground.y;
  vec3 sky=mix(vec3(.030,.045,.105),vec3(.30,.085,.13),smoothstep(.35,1.02,y)); sky+=vec3(.95,.38,.14)*exp(-pow((y-1.02)*3.4,2.))*.42*(1.-sun*.45);
  vec2 g=abs(fract(p/44.)-.5); float grid=smoothstep(.489,.499,max(g.x,g.y)); sky+=vec3(.35,.55,.95)*grid*.05;
  // A town with some of its lights on.
  for(int i=0;i<2;i++){ float f=float(i), w=mix(46.,74.,f), id=floor((p.x+f*31.)/w), h=mix(.20,.12,f)*R.y*(.35+.9*h1(id*3.7+f*17.)), top=ground.y-h; float in_=step(top,p.y);
    vec2 q=vec2(fract((p.x+f*31.)/w)*w,p.y-top); vec2 cell=floor(q/vec2(9.,12.)), k=fract(q/vec2(9.,12.)); float lit=step(.70-.22*sun,h2(cell+id*13.1+f*7.))*step(.25,k.x)*step(k.x,.75)*step(.25,k.y)*step(k.y,.7)*step(6.,q.y);
    sky=mix(sky,mix(vec3(.075,.045,.095),vec3(.030,.022,.052),f)+vec3(1.,.66,.28)*lit*.55,in_); }
  c=max(c,sky); o=vec4(mix(page(p),c,on),1.);
}`;

export default (): Scene => {
  let site: Program, jobs: { l: Letter; x: number; y: number; r: number; hx: number; hy: number }[] = [], T = 0.5, DONE = 7.2, hit = false, jib = 90, mast = 90, set = -1, wide = false, last = 0;
  const puffs: { x: number; y: number; t: number; k: number }[] = [], rnd = dice(19);

  /** Steel, drawn as steel: two chords and the zigzag between them. */
  function lattice(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, w: number, w1 = w, n = Math.round(Math.hypot(x1 - x0, y1 - y0) / (w * 0.95))) {
    const a = Math.atan2(y1 - y0, x1 - x0), nx = -Math.sin(a) / 2, ny = Math.cos(a) / 2; g.beginPath();
    for (const s of [-1, 1]) { g.moveTo(x0 + nx * w * s, y0 + ny * w * s); g.lineTo(x1 + nx * w1 * s, y1 + ny * w1 * s); }
    for (let i = 0; i <= n; i++) { const k = i / n, s = i % 2 ? 1 : -1, q = lerp(w, w1, k); g[i ? 'lineTo' : 'moveTo'](lerp(x0, x1, k) + nx * q * s, lerp(y0, y1, k) + ny * q * s); }
    for (let i = 0; i <= n; i += 2) { const k = i / n, q = lerp(w, w1, k); g.moveTo(lerp(x0, x1, k) - nx * q, lerp(y0, y1, k) - ny * q); g.lineTo(lerp(x0, x1, k) + nx * q, lerp(y0, y1, k) + ny * q); } g.stroke();
  }

  /** A folded paper crane, one unit from breast to wing root. `flap` -1 to 1. */
  function bird(g: CanvasRenderingContext2D, x: number, y: number, k: number, flap: number, turn: number) {
    g.save(); g.translate(x, y); g.rotate(turn); g.scale(k, k); g.lineJoin = 'round'; const tri = (c: string, ...p: number[]) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fillStyle = c; g.fill(); g.strokeStyle = 'rgba(60,20,30,.35)'; g.lineWidth = 0.02; g.stroke(); };
    const w = -flap * 1.15;
    tri('#cfc6c0', -0.1, -0.05, 0.42, -0.08, -0.28, w - 0.1, -0.62, w - 0.02);                                             // far wing
    tri('#e9e2dc', -0.42, 0.06, -1.42, -0.72, -0.2, 0.3); tri('#fffaf5', -0.42, 0.06, -1.42, -0.72, -0.5, -0.02);          // tail
    tri('#f4eee8', 0.36, 0.04, 1.02, -0.86, 0.18, 0.3); tri('#fffaf5', 0.36, 0.04, 1.02, -0.86, 0.5, -0.02);               // neck
    tri('#C41E3A', 1.02, -0.86, 1.42, -0.62, 0.92, -0.70);                                                                 // head
    tri('#fffaf5', -0.52, 0.0, 0.46, 0.0, 0.0, 0.42); tri('#ddd4cd', 0.0, 0.0, 0.46, 0.0, 0.0, 0.42);                      // body
    tri('#ffffff', -0.3, 0.06, 0.38, 0.02, 0.1, w + 0.12, -0.34, w + 0.2); tri('#ece4de', 0.38, 0.02, 0.1, w + 0.12, 0.04, 0.05); // near wing
    g.restore();
  }

  function machine(s: Stage, trolley: number, hook: { x: number; y: number }, load: boolean, up: number, t: number) {
    const g = s.g, w = clamp(s.W * 0.026, 15, 34), end = s.W + 40, y = jib - (1 - up) * (jib + 260), floor = s.H + 20; g.lineCap = 'round'; g.lineJoin = 'round';
    const steel = (d: () => void, lw: number) => { g.strokeStyle = '#4a0b18'; g.lineWidth = lw + 3; d(); g.strokeStyle = '#e8334f'; g.lineWidth = lw; d(); };
    const lw = Math.max(1.8, w * 0.1); steel(() => lattice(g, mast, floor + (1 - up) * 300, mast, y, w), lw);
    // Head, stays, counterweight.
    const peak = y - w * 2.6; g.strokeStyle = '#c9cdd3'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(mast, peak); g.lineTo(lerp(mast, end, 0.72), y - w * 0.45); g.moveTo(mast, peak); g.lineTo(lerp(mast, end, 0.36), y - w * 0.45); g.moveTo(mast, peak); g.lineTo(mast - w * 5, y); g.stroke();
    steel(() => lattice(g, mast, y, mast, peak, w, w * 0.3, 4), lw); steel(() => lattice(g, mast - w * 5.4, y, end, y, w * 0.85), lw);
    g.fillStyle = '#7d828b'; g.fillRect(mast - w * 5.6, y, w * 1.9, w * 1.9); g.fillStyle = '#5b6069'; g.fillRect(mast - w * 5.6, y + w * 0.95, w * 1.9, 2);
    // The cabin, with somebody in it.
    g.fillStyle = '#C41E3A'; g.beginPath(); g.roundRect(mast + w * 0.55, y + w * 0.5, w * 1.7, w * 1.75, w * 0.18); g.fill(); g.fillStyle = '#ffd98a'; g.beginPath(); g.roundRect(mast + w * 1.0, y + w * 0.72, w * 1.1, w * 0.88, w * 0.1); g.fill();
    g.fillStyle = '#2a1016'; g.beginPath(); g.arc(mast + w * 1.5, y + w * 1.2, w * 0.2, 0, 7); g.fill(); g.fillRect(mast + w * 1.22, y + w * 1.38, w * 0.56, w * 0.22); g.fillStyle = '#ffb52e'; g.beginPath(); g.arc(mast + w * 1.5, y + w * 1.14, w * 0.23, Math.PI, 0); g.fill();
    g.fillStyle = `rgba(255,60,80,${0.35 + 0.65 * Math.max(0, Math.sin(t * 5))})`; g.beginPath(); g.arc(mast, peak - 4, 4, 0, 7); g.fill();
    // Trolley, cable, hook.
    g.fillStyle = '#d9dce1'; g.beginPath(); g.roundRect(trolley - w * 0.8, y + w * 0.36, w * 1.6, w * 0.46, 3); g.fill(); g.fillStyle = '#30333a'; for (const k of [-0.5, 0.5]) { g.beginPath(); g.arc(trolley + k * w, y + w * 0.42, w * 0.17, 0, 7); g.fill(); }
    const hy = hook.y - (1 - up) * (jib + 260), a = Math.atan2(hook.x - trolley, hy - y); g.strokeStyle = '#e6e8ec'; g.lineWidth = 1.8; for (const k of [-0.16, 0.16]) { g.beginPath(); g.moveTo(trolley + k * w, y + w * 0.8); g.lineTo(hook.x + k * w, hy - w * 1.5); g.stroke(); }
    g.save(); g.translate(hook.x, hy); g.rotate(-a); g.fillStyle = '#ffb52e'; g.strokeStyle = '#3a2405'; g.lineWidth = 2; g.beginPath(); g.roundRect(-w * 0.42, -w * 1.65, w * 0.84, w * 0.85, w * 0.16); g.fill(); g.stroke(); g.fillStyle = '#3a2405'; for (const k of [0, 1]) { g.save(); g.beginPath(); g.rect(-w * 0.42, -w * 1.65, w * 0.84, w * 0.85); g.clip(); g.rotate(0.6); g.fillRect(-w * 1.6 + k * w * 0.62, -w * 2, w * 0.2, w * 2); g.restore(); }
    g.strokeStyle = '#3a2405'; g.lineWidth = w * 0.34; const J = () => { g.beginPath(); g.moveTo(0, -w * 0.8); g.lineTo(0, -w * 0.45); g.arc(0, -w * 0.12, w * 0.33, -Math.PI / 2, Math.PI * 0.8); g.stroke(); }; J(); g.strokeStyle = load ? '#ffd76a' : '#eef0f3'; g.lineWidth = w * 0.2; J(); g.restore();
  }

  return {
    length: 11,
    build(s) { site = s.program(SITE); },
    start(s) { wide = s.W >= 760; jib = clamp(s.H * 0.13, 78, 150); mast = wide ? Math.max(20, s.W * 0.021) : 13; },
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

      s.compose(dt, { letters: false }); s.fill(site, t, { on, sun: seg(t, 0.5, DONE), ground: [0, s.H] });
      const jolt = t > HIT && t < HIT + 0.4 ? Math.exp(-(t - HIT) * 9) * 7 : Math.exp(-(t - last) * 22) * (last ? 2.5 : 0); s.cv.style.transform = s.top.style.transform = jolt > 0.15 ? `translate(${(Math.sin(t * 90) * jolt).toFixed(1)}px,${(Math.cos(t * 77) * jolt).toFixed(1)}px)` : '';
      for (const l of s.name.letters) { const c = s.at(l); s.letter(l, c.x, c.y, l.s, (l.r * Math.PI) / 180); }
      for (const p of puffs) { const u = (t - p.t) / 0.55; if (u > 1) continue; g.globalAlpha = (1 - u) * 0.45; g.fillStyle = '#e6cfc0'; g.beginPath(); g.arc(p.x + (p.x % 7 - 3) * u * 5, p.y - u * 14 * p.k, em * 0.05 * p.k * (0.5 + u * 1.6), 0, 7); g.fill(); } g.globalAlpha = 1;
      const rise = ease.out(seg(t, 0.15, 0.8)) * (1 - ease.in(seg(t, DONE + 2.1, DONE + 2.7))); g.save(); g.globalAlpha = on; machine(s, trolley, h, h.carry, rise, t); g.restore();

      // The other crane.
      const B = DONE + 0.35; if (jobs.length && t > B) {
        const first = Math.min(...s.name.letters.map((l) => l.hy)), last_ = Math.max(...s.name.letters.map((l) => l.hy)), Y = s.name.letters.find((l) => l.ch === (last_ - first > em * 0.4 ? 'M' : 'Y'))!, c = s.at(Y), k = clamp(em * 0.34, 32, 74), fly = ease.io(seg(t, B, B + 0.85)), off = ease.in(seg(t, B + 1.75, B + 2.5)), land = { x: c.x, y: c.y - em * 0.38 - k * 0.36 }, sit = fly >= 1 && off <= 0;
        const x = lerp(lerp(-k * 2, land.x, fly), s.W + k * 3, off), y = lerp(lerp(s.H * 0.2, land.y, fly) - Math.sin(fly * Math.PI) * em * 0.5, s.H * 0.08, off); bird(g, x, y, k, sit ? 0.55 + Math.exp(-(t - B - 0.85) * 6) * Math.sin((t - B) * 26) * 0.5 : Math.sin(t * 17), sit ? 0 : -0.16 + 0.1 * Math.sin(t * 8));
        const fs = clamp(s.W * 0.014, 14, 19), a = seg(t, B + 0.95, B + 1.15) * (1 - seg(t, B + 1.8, B + 2.0)); g.globalAlpha = a; g.fillStyle = '#fff'; g.font = `500 ${fs}px ${MONO}`; g.textBaseline = 'middle'; // Phones have the status line above the bird, so there it goes beside it.
        if (s.W < 760) { g.textAlign = 'left'; g.fillText('(the other kind)', land.x + k * 1.35, land.y - k * 0.75); } else { g.textAlign = 'center'; g.fillText('(the other kind)', land.x, Math.max(land.y - k * 1.75, jib + 26 + fs)); } g.globalAlpha = 1;
      }
    },
    end(s) { s.cv.style.transform = ''; },
  };
};
