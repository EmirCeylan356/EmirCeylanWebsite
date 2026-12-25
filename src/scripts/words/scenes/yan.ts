// YAN ("side"): the page is a picture that hangs badly. It slips, tips over on its side, and
// everything on it slides down to what is now the bottom. The edge gives way, they drop out of the
// screen, the page swings back, and all of it falls in again from above.
import type { Letter } from '../../hero-letters';
import { PX, clamp, dice, ease, lerp, seg, type Program, type Scene } from '../stage';

const SLIP = 0.55, TIP = 1.25, OPEN = 3.65, BACK = 4.75, UP = 5.65, LAND = 5.85, G = 2700;

const WALL = `uniform vec2 turn, off; uniform float size, lift;
void main(){ ${PX}
  vec2 d=(p-off-R*.5)/size; vec2 q=vec2(d.x*turn.x+d.y*turn.y, -d.x*turn.y+d.y*turn.x)+R*.5; // back onto the page
  vec2 e=abs(q-R*.5)-R*.5; float out_=length(max(e,0.))+min(max(e.x,e.y),0.);
  // The wall it hangs on: dark plaster under one lamp.
  float grain=fbm(p*.02)*.5+noise(p*.45)*.12; vec2 lampAt=vec2(R.x*.5,-R.y*.12);
  vec3 wall=mix(vec3(.060,.048,.052),vec3(.36,.275,.235),exp(-length((p-lampAt)/R.yy)*1.35))*(.72+.5*grain);
  vec2 sd=(p-off-vec2(-10.,34.)*lift-R*.5)/size; vec2 sq=vec2(sd.x*turn.x+sd.y*turn.y,-sd.x*turn.y+sd.y*turn.x); vec2 se=abs(sq)-R*.5;
  wall*=1.-.82*lift*exp(-max(0.,length(max(se,0.))+min(max(se.x,se.y),0.))/34.);
  vec3 c=page(clamp(q,vec2(0.),R));
  float light=mix(1.,1.06-.22*length((p-R*.5)/R.yy),lift); c*=light;
  c+=vec3(.55,.5,.5)*smoothstep(-2.4/size,-.6/size,out_)*lift*.55;          // its edge catches the lamp
  o=vec4(mix(c,wall,smoothstep(-.6/size,.6/size,out_)),1.);
}`;

interface Body { x: number; y: number; r: number; vx: number; vy: number; vr: number; w: number; h: number; hang: boolean; hx: number; hy: number; l?: Letter }

export default (): Scene => {
  let wall: Program, bodies: Body[] = [], bits: HTMLCanvasElement, size = 0.5, landed = 0;
  const rnd = dice(19), PARTS = '#hero-status-wrap, #hero-subtitle, #hero-ctas a, #scroll-cue, #hero-reset, #word-bar > :not(.sr-only)';
  /** How far it has turned, in radians: a slip that catches, then all the way over, swinging a little. */
  const angle = (t: number) => {
    const slip = 0.115 * (t < SLIP ? 0 : ease.back(seg(t, SLIP, SLIP + 0.28))) + (t > SLIP ? Math.sin((t - SLIP) * 15) * 0.02 * Math.exp(-(t - SLIP) * 4) : 0);
    const u = Math.max(0, t - TIP), over = t > TIP ? (Math.PI / 2 - 0.115) * (u < 0.62 ? (u / 0.62) ** 2.1 : 1 + Math.sin((u - 0.62) * 8.5) * 0.085 * Math.exp(-(u - 0.62) * 3.4)) : 0;
    const back = seg(t, BACK, UP), home = back < 1 ? ease.io(back) : 1 + Math.sin((t - UP) * 19) * 0.012 * Math.exp(-(t - UP) * 6);
    return (slip + over) * (1 - home);
  };
  const paint = (g: CanvasRenderingContext2D, b: Body, k: number) => { g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.drawImage(bits, (b.hx - b.w / 2) * k, (b.hy - b.h / 2) * k, b.w * k, b.h * k, -b.w / 2, -b.h / 2, b.w, b.h); g.restore(); };

  function step(s: { W: number; H: number }, a: number, dt: number, t: number) {
    const gx = Math.sin(a) * G, gy = Math.cos(a) * G, loose = t > TIP + 0.42;
    for (const b of bodies) {
      if (b.hang && !loose) { if (gx > G * 0.2) b.vx += gx * dt; else b.vx *= 1 - 6 * dt; b.vy = 0; b.r = lerp(b.r, 0, 6 * dt); } // still standing on its line, it can only slide
      else { b.vx += gx * dt; b.vy += gy * dt; }
      b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt;
      const c = Math.abs(Math.cos(b.r)), z = Math.abs(Math.sin(b.r)), ex = (b.w * c + b.h * z) / 2, ey = (b.w * z + b.h * c) / 2;
      if (t < OPEN && b.x > s.W - ex) { const v = b.vx; b.x = s.W - ex; b.vx *= -0.3; b.vy = b.vy * 0.86 + (rnd() - 0.5) * Math.min(200, v * 0.25); const flat = Math.round(b.r / (Math.PI / 2)) * (Math.PI / 2); b.vr = v > 260 ? (rnd() - 0.5) * 5 : (flat - b.r) * 9; }
      if (b.x < ex) { b.x = ex; b.vx *= -0.3; }
      if (t < OPEN) { if (b.y < ey) { b.y = ey; b.vy *= -0.3; } if (b.y > s.H - ey) { b.y = s.H - ey; b.vy *= -0.3; } }
    }
    for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
      const p = bodies[i], q = bodies[j], dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1, min = (Math.min(p.w, p.h * 1.5) + Math.min(q.w, q.h * 1.5)) * 0.45; if (d >= min) continue;
      const k = ((min - d) / d) * 0.5; p.x -= dx * k; p.y -= dy * k; q.x += dx * k; q.y += dy * k; const push = ((q.vx - p.vx) * dx + (q.vy - p.vy) * dy) / d; if (push < 0) { p.vx += (dx / d) * push * 0.55; p.vy += (dy / d) * push * 0.55; q.vx -= (dx / d) * push * 0.55; q.vy -= (dy / d) * push * 0.55; }
    }
  }

  return {
    length: 7.9,
    build(s) { wall = s.program(WALL); size = s.W < 760 ? 0.56 : 0.84; },
    start(s) {
      const parts = [...document.querySelectorAll<HTMLElement>(PARTS)].filter((e) => e.offsetParent && e.getBoundingClientRect().top < s.H);
      bits = s.picture((el) => !parts.some((k) => k.contains(el) || el.contains(k)) || el.classList.contains('vignette')); s.repaint((el) => parts.includes(el as HTMLElement));
      for (const e of parts) { const q = e.getBoundingClientRect(), x = q.left + q.width / 2, y = q.top + q.height / 2; bodies.push({ x, y, r: 0, vx: 0, vy: 0, vr: 0, w: q.width + 6, h: q.height + 6, hang: true, hx: x, hy: y }); }
      for (const l of s.name.letters) { const c = s.at(l); bodies.push({ x: c.x, y: c.y, r: (l.r * Math.PI) / 180, vx: 0, vy: 0, vr: 0, w: l.w, h: s.name.em * 0.7, hang: l.mode !== 'free', hx: c.x, hy: c.y, l }); l.mode = 'scene'; }
    },
    frame(s, t, dt) {
      const g = s.g, a = angle(t); s.wipe();
      if (t < BACK + 0.4) { const n = Math.max(1, Math.ceil(dt / 0.008)); for (let i = 0; i < n; i++) step(s, a, dt / n, t); }
      const up = t >= UP; s.compose(dt, { letters: up });
      const lift = ease.io(seg(t, 0.1, 0.9)) * (1 - ease.io(seg(t, UP - 0.35, UP + 0.1))), k = lerp(lerp(1, 0.93, ease.io(seg(t, 0.1, 0.8))), size, ease.io(seg(t, TIP - 0.1, TIP + 0.72))), z = lerp(k, 1, ease.io(seg(t, BACK, UP)));
      // Turned, it is taller than a wide screen: keep the side they fall to in view.
      const low = Math.min(0, s.H * 0.9 - s.H / 2 - (s.W / 2) * size) * ease.io(seg(t, TIP - 0.1, TIP + 0.72)) * (1 - ease.io(seg(t, BACK, UP)));
      s.fill(wall, t, { turn: [Math.cos(a), Math.sin(a)], off: [0, low], size: z, lift });
      const thud = (at: number, amp: number) => (t > at ? Math.exp(-(t - at) * 13) * amp : 0), jolt = thud(SLIP + 0.16, 7) + thud(TIP + 0.62, 13) + thud(UP, 9); s.cv.style.transform = s.top.style.transform = jolt > 0.2 ? `translate(${(Math.sin(t * 90) * jolt * 0.5).toFixed(1)}px,${(Math.cos(t * 77) * jolt).toFixed(1)}px)` : '';

      const px = bits.width / s.W; g.save(); g.translate(s.W / 2, s.H / 2 + low); g.rotate(a); g.scale(z, z); g.translate(-s.W / 2, -s.H / 2);
      if (!up) for (const b of bodies) { if (b.l) s.letter(b.l, b.x, b.y, 1, b.r); else paint(g, b, px); }
      // The edge they came to rest on, and the two flaps it turns into.
      const rail = seg(t, TIP + 0.5, TIP + 0.8) * (1 - seg(t, BACK, BACK + 0.35)); if (rail > 0) {
        const open = t > OPEN ? 1.75 * (1 - Math.exp(-(t - OPEN) * 11) * Math.cos((t - OPEN) * 13)) : 0; g.globalAlpha = rail; g.strokeStyle = '#E03050'; g.lineWidth = 5 / z; g.lineCap = 'round';
        for (const e of [0, 1]) { const y = e * s.H, d = e ? -1 : 1; g.beginPath(); g.moveTo(s.W + 3 / z, y); g.lineTo(s.W + 3 / z + Math.sin(open) * s.H * 0.5, y + d * Math.cos(open) * s.H * 0.5); g.stroke(); } g.globalAlpha = 1;
      }
      g.restore();

      // The page hangs straight again, and it all comes back down: first the small print, then the letters.
      if (up) bodies.forEach((b, i) => {
        if (b.l) return; const u = t - LAND - i * 0.09, T = 0.42; if (u < 0) return;
        const from = b.hy + b.h + 40, y = u < T ? b.hy - from * (1 - (u / T) ** 2) : b.hy - Math.abs(Math.sin(((u - T) / 0.2) * Math.PI)) * 26 * Math.exp(-(u - T) * 9) * (u < T + 0.6 ? 1 : 0);
        paint(g, { ...b, x: b.hx, y, r: u < T ? (i % 2 ? 0.1 : -0.1) * (1 - u / T) : 0 }, px);
      });
      for (; up && landed < s.name.letters.length && t > LAND + 0.18 + landed * 0.085; landed++) {
        const l = s.name.letters[(landed * 7) % s.name.letters.length], o = s.name.hero.getBoundingClientRect(), n = s.name.letters.length;
        l.dx = clamp(((landed + 0.5) / n) * s.W + (rnd() - 0.5) * 40, l.w / 2, s.W - l.w / 2) - l.hx; l.dy = -o.top - l.hy - s.name.em * 0.6; l.r = (rnd() - 0.5) * 120; s.name.drop(l, (rnd() - 0.5) * 240, 260, (rnd() - 0.5) * 260);
      }
      if (up) for (const l of s.name.letters) if (l.mode === 'scene') l.o = 0;
    },
  };
};
