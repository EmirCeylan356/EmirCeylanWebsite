// YEL ("wind"): the page turns out to be a cloth, held only on the left. A breeze, one leaf, then the
// gust: it billows and shows the evening sky behind it, the letters come off one after another and
// ride the wind with the leaves. When it drops, they come down the way leaves do.
import type { Letter } from '../../hero-letters';
import { PX, clamp, dice, ease, lerp, seg, type Program, type Scene, type Stage } from '../stage';

const GUST = 1.35, TEAR = 2.15, CALM = 5.1, DOWN = 5.55;
const TAU = Math.PI * 2;

// The cloth: waves run from the held edge to the loose one and grow on the way.
const CLOTH = `uniform float force, phase, pull;
float wave(vec2 q){ float x=q.x/R.x, a=force*pow(max(x,0.),1.25); float n=noise(vec2(q.x*.0016-phase*.33,q.y*.0022+3.))-.5;
  return a*(sin(q.x*.0062-phase+q.y*.0016+n*3.)*.62+sin(q.x*.0135-phase*1.7-q.y*.0034)*.24+n*.9); }
vec3 sky(vec2 p){ vec2 q=p/R.y; float h=q.y; vec3 c=mix(vec3(.055,.105,.20),vec3(.95,.46,.20),smoothstep(-.05,1.05,h)); c=mix(c,vec3(1.,.78,.42),.65*exp(-length((q-vec2(R.x/R.y*.86,.93))*vec2(.8,1.5))*2.6));
  float cl=fbm(vec2(q.x*1.5-phase*.055,q.y*5.2+noise(vec2(q.x*2.-phase*.05,1.))*.8)); float m=smoothstep(.46,.78,cl); c=mix(c,mix(vec3(.20,.13,.22),vec3(1.,.62,.38),smoothstep(.2,1.,h)*.75+.15),m*.75);
  return c; }
void main(){ ${PX}
  vec2 q=p; q.x=p.x*(1.+pull*(.105+.045*sin(p.y*.006-phase*.9))*p.x/R.x);
  float amp=R.y*.115; for(int i=0;i<2;i++) q.y=p.y-wave(q)*amp-pull*R.y*.02*(p.x/R.x);
  float e=3., s=(wave(q+vec2(e,0.))-wave(q-vec2(e,0.)))*amp/(2.*e);          // how steeply it stands here
  float drop=pull*(.085+.03*sin(phase*.8))*smoothstep(.0,1.,p.x/R.x)*R.y;     // top and bottom edges come loose
  vec2 lo=vec2(0.,drop), hi=vec2(R.x,R.y-drop*.8); vec2 d=max(lo-q,q-hi); float out_=max(d.x,d.y);
  vec3 c=page(clamp(q,vec2(1.),R-1.));
  c=c*(1.-clamp(s*1.5,-.6,.55))+vec3(.30,.20,.17)*clamp(-s*1.6,0.,1.)*force+vec3(.12,.10,.12)*pow(clamp(-s*2.1,0.,1.),4.)*force;
  c+=vec3(.95,.55,.32)*smoothstep(-3.5,-.5,out_)*pull*.55;
  float gap=smoothstep(-.7,.7,out_)*step(.001,pull); vec3 b=sky(p)*(1.-.45*exp(-max(out_,0.)/26.));
  o=vec4(mix(c,b,gap),1.);
}`;

interface Leaf { x: number; y: number; z: number; r: number; k: number; at: number; tone: number; spin: number; amp: number; loop: number }
interface Line { at: number; y: number; dur: number; curl: number; k: number; bend: number }
const TONES = ['#d9822b', '#c4461f', '#e0a93a', '#9c3b22', '#C41E3A', '#b98a3c'];

export default (): Scene => {
  let cloth: Program, leaves: Leaf[] = [], lines: Line[] = [], phase = 0, last = -1, gone: { l: Letter; at: number; x: number; y: number; r: number; k: number; off: boolean; word: boolean }[] = [], down: { l: Letter; x: number; y: number; at: number; dur: number; sway: number; r: number }[] = [], landed = new Set<Letter>();
  const rnd = dice(23);
  const force = (t: number) => clamp(0.1 * ease.io(seg(t, 0.15, 1)) + 0.9 * ease.io(seg(t, GUST, GUST + 0.75)) - 0.22 * Math.sin(clamp((t - 3) / 1.1) * Math.PI) + 0.15 * Math.sin(clamp((t - 4) / 0.9) * Math.PI), 0, 1.1) * (1 - ease.io(seg(t, CALM - 0.3, CALM + 1.7)));

  /** One leaf, turned in space: `flip` is its width as we see it. */
  function leaf(g: CanvasRenderingContext2D, x: number, y: number, r: number, flip: number, k: number, tone: number, a: number) {
    g.save(); g.translate(x, y); g.rotate(r); g.scale(1, Math.abs(flip) < 0.12 ? 0.12 : flip); g.globalAlpha = a; g.fillStyle = TONES[tone]; g.beginPath(); g.moveTo(-k, 0); g.bezierCurveTo(-k * 0.45, -k * 0.75, k * 0.4, -k * 0.62, k * 1.05, 0); g.bezierCurveTo(k * 0.4, k * 0.62, -k * 0.45, k * 0.75, -k, 0); g.fill();
    if (flip < 0) { g.fillStyle = 'rgba(20,6,2,.28)'; g.fill(); } g.strokeStyle = 'rgba(40,14,6,.55)'; g.lineWidth = Math.max(0.8, k * 0.07); g.beginPath(); g.moveTo(-k * 1.4, k * 0.1); g.quadraticCurveTo(-k * 0.3, -k * 0.08, k * 0.85, 0); for (const u of [-0.35, 0.05, 0.42]) { g.moveTo(u * k, 0); g.lineTo((u + 0.24) * k, -k * 0.32); g.moveTo(u * k, 0); g.lineTo((u + 0.24) * k, k * 0.32); } g.stroke(); g.restore();
  }
  /** Where a line of wind is after `u` of its way: straight across, with one curl. */
  function along(s: Stage, w: Line, u: number): [number, number] {
    const x = lerp(-s.W * 0.12, s.W * 1.12, u), y = w.y + Math.sin(u * 5 + w.bend) * s.H * 0.035; if (!w.curl) return [x, y];
    const c = 0.35 + w.bend * 0.05, v = clamp((u - c) / 0.2), a = v * TAU, R = w.curl; return [x - v * s.W * 0.12 * (u < c + 0.2 ? 1 : 1) + Math.sin(a) * R, y - (1 - Math.cos(a)) * R];
  }

  return {
    length: 9.1,
    build(s) {
      cloth = s.program(CLOTH); const small = s.W < 760, n = small ? 24 : 46;
      leaves.push({ x: -0.05, y: 0.3, z: 1, r: 0, k: small ? 11 : 16, at: 0.25, tone: 0, spin: 3, amp: 0.05, loop: 0.09 });
      for (let i = 0; i < n; i++) leaves.push({ x: -0.06, y: rnd() * 0.95, z: 0.55 + rnd() * 0.85, r: rnd() * TAU, k: (small ? 6 : 9) + rnd() * (small ? 7 : 11), at: GUST - 0.1 + rnd() ** 0.8 * 3.4, tone: Math.floor(rnd() * TONES.length), spin: (rnd() - 0.5) * 9, amp: 0.02 + rnd() * 0.07, loop: rnd() < 0.35 ? 0.05 + rnd() * 0.06 : 0 });
      for (const [at, y, curl] of [[0.35, 0.34, 0.05], [GUST, 0.2, 0], [GUST + 0.12, 0.62, 0.075], [GUST + 0.5, 0.42, 0], [2.2, 0.8, 0], [2.4, 0.27, 0.06], [2.9, 0.55, 0], [3.2, 0.72, 0.08], [3.5, 0.15, 0], [3.9, 0.4, 0.06], [4.25, 0.86, 0], [4.5, 0.6, 0]]) lines.push({ at, y: y * s.H, dur: 0.95 + rnd() * 0.35, curl: curl * Math.min(s.H, s.W * 1.3), k: small ? 2 : 3, bend: rnd() * 2 });
    },
    frame(s, t, dt) {
      const g = s.g, f = force(t), em = s.name.em; s.wipe(); phase += dt * (1.6 + f * 6.2);
      // Off they come: the free end of the word first, then whatever lies about.
      if (!gone.length && t > TEAR - 0.6) { const all = [...s.name.word].reverse().concat(s.name.letters.filter((l) => !s.name.word.includes(l)).sort((a, b) => s.at(b).x - s.at(a).x)); gone = all.map((l, i) => ({ l, at: TEAR + (i < s.name.word.length ? i * 0.3 : 0.55 + (i - s.name.word.length) * 0.13), x: 0, y: 0, r: 0, k: rnd(), off: false, word: i < s.name.word.length })); }
      for (const c of gone) if (!c.off && t < DOWN) {
        const pre = seg(t, c.at - 0.6, c.at); if (t < c.at) { if (pre > 0 && c.word) c.l.r = -9 * pre * pre + Math.sin(t * 46 + c.k * 9) * 3.5 * pre; continue; } // it rattles first
        const p = s.at(c.l); c.x = p.x; c.y = p.y; c.r = (c.l.r * Math.PI) / 180; c.l.mode = 'scene'; c.l.o = 0; c.off = true;
      }
      if (t > last + 0.12 && f > 0.15) { last = t; s.stir({ splat: [rnd() * s.W * 0.6, rnd() * s.H, 60 + f * 160, (rnd() - 0.5) * 50, 0.35, 70] }); }
      s.compose(dt); const pull = clamp(f * 1.15 - 0.03); s.fill(cloth, t, { force: f, phase, pull });

      g.lineCap = 'butt';
      for (const w of lines) {
        const u = (t - w.at) / w.dur; if (u <= 0 || u > 1.45) continue; const N = 56, tail = 0.4, a = Math.min(1, u * 5) * (1 - seg(u, 1.1, 1.4)); g.strokeStyle = '#fff3e2'; let p = along(s, w, u - tail);
        for (let i = 1; i <= N; i++) { const v = i / N, q = along(s, w, u - tail + v * tail); g.globalAlpha = a * 0.7 * Math.sin(v * Math.PI) ** 0.8; g.lineWidth = w.k * (0.3 + Math.sin(v * Math.PI)); g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); p = q; }
      } g.globalAlpha = 1;
      const blow = (front: boolean) => { for (const l of leaves) {
        if (l.z > 0.95 !== front) continue; const q = (t - l.at) * (0.5 + l.z * 0.28), u = q > 0 ? q ** 1.15 * 0.95 : -1; if (u < 0 || u > 1.25) continue;
        const a = l.loop ? clamp((u - 0.4) / 0.28) * TAU : 0, x = (l.x + u * 1.15) * s.W + Math.sin(a) * l.loop * s.H, y = (l.y + Math.sin(u * 7 + l.r) * l.amp + (front ? 0.05 : 0) * u) * s.H - (1 - Math.cos(a)) * l.loop * s.H; leaf(g, x, y, l.r + l.spin * u * 1.4 - a * 0.6, Math.cos(t * (5 + l.spin * 0.6) + l.r * 3), l.k * l.z, l.tone, front ? 1 : 0.85);
      } };
      blow(false);
      // Up, once round, and away over the right edge.
      if (t < DOWN) for (const c of gone) {
        if (!c.off) continue; const q = t - c.at, u = q / 1.55, a = clamp((u - 0.22) / 0.55) * TAU, R = em * (0.32 + c.k * 0.22), x = c.x + (s.W * 1.05 - c.x + em) * clamp(u, 0, 1.3) ** 2.1 + Math.sin(a) * R, y = c.y - Math.sin(clamp(u) * Math.PI * 0.6) * Math.min(c.y - em * 0.7, s.H * (0.22 + c.k * 0.16)) - (1 - Math.cos(a)) * R * 0.6; if (x < s.W + em) s.letter(c.l, x, y, 1, c.r + a * 0.9 + q * q * 0.8);
      }
      blow(true);

      // The wind has dropped. Down they come, one side to the other, turning little.
      if (t > DOWN && !down.length) { const n = s.name.letters.length; down = [...s.name.letters].sort((a, b) => ((a.hx * 7919) % 101) - ((b.hx * 7919) % 101)).map((l, i) => { l.mode = 'scene'; l.o = 0; return { l, x: clamp(((i + 0.5) / n) * s.W, em * 0.55, s.W - em * 0.55), y: 0, at: DOWN + ((i * 3) % n) * 0.085, dur: 1.75 + rnd() * 0.5, sway: (rnd() < 0.5 ? -1 : 1) * Math.min(em * 0.38, s.W * 0.1) * (0.7 + rnd() * 0.5), r: (rnd() - 0.5) * 0.7 }; }); }
      for (const d of down) {
        if (landed.has(d.l)) continue; const u = (t - d.at) / d.dur; if (u < 0) continue; const w = u * Math.PI * 2.5, floor = Math.min(s.H, s.name.hero.getBoundingClientRect().bottom) - em * 0.5, x = d.x + Math.sin(w) * d.sway, y = lerp(-em * 0.6, floor, u) - Math.abs(Math.sin(w)) * em * 0.16, r = d.r + Math.cos(w) * 0.42 * Math.sign(d.sway);
        if (u >= 0.94) { const o = s.name.hero.getBoundingClientRect(); landed.add(d.l); d.l.dx = x - o.left - d.l.hx; d.l.dy = y - o.top - d.l.hy; d.l.r = (r * 180) / Math.PI; s.name.drop(d.l, Math.cos(w) * d.sway * 1.5, em / d.dur, -Math.sin(w) * 40); } else s.letter(d.l, x, y, 1, r);
      }
      // And one last leaf, late as always.
      if (t > DOWN + 0.5) { const u = clamp((t - DOWN - 0.5) / 2.5), w = u * Math.PI * 4, k = s.W < 760 ? 11 : 16; leaf(g, s.W * 0.62 + Math.sin(w) * 60, lerp(-30, s.H * 0.93, u), Math.cos(w) * 0.6, 0.35 + Math.cos(w * 0.7) * 0.6, k, 0, 1 - seg(t, this.length - 0.35, this.length - 0.05)); }
    },
  };
};
