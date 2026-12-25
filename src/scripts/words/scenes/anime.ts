// ANIME: something is standing behind the word. The page turns to coloured ink, the air starts to
// rumble, and a purple arm that belongs to nobody hits every letter a hundred times. Everything is
// drawn here, the katakana too: the site's fonts have none.
import { GROTESK, PX, clamp, dice, ease, lerp, seg, type Program, type Scene, type Stage } from '../stage';

const RUSH = 1.95, HUSH = 4.85, LAST = 5.55, STOP = 6.0, GO = 7.75;

const INK = `uniform vec2 at, jolt; uniform float on, tilt, lines, beat, neg, still, press;
void main(){ ${PX}
  vec2 d=p-at-jolt; float s=sin(tilt),c=cos(tilt); vec2 q=at+mat2(c,-s,s,c)*d/(1.+press);
  vec3 a=page(q); float l=luma(a);
  // Four flat inks. The dark of the page becomes a violet sky with dots that grow towards the ground.
  float y=clamp(p.y/R.y,0.,1.); vec2 r=mat2(.7071,-.7071,.7071,.7071)*p/7.; float dotr=length(fract(r)-.5);
  float n=fbm(vec2(p.x/R.x*2.2+T*.05,y*3.-T*.10)); float band=floor((y*.8+n*.75)*5.)/5.;
  vec3 sky=mix(vec3(.055,.020,.150),vec3(.330,.070,.430),band); sky=mix(sky,sky*1.55+vec3(.06,.0,.05),smoothstep(.02,-.02,dotr-.46*smoothstep(.25,1.15,y+n*.3)));
  float hot=max(a.r-max(a.g,a.b),0.); vec3 type_=mix(vec3(1.,.93,.42),vec3(.18,.92,.80),smoothstep(.12,.45,hot));
  float lv=floor(l*3.+.62)/3.; vec3 ink=mix(sky,type_,clamp(max(lv,smoothstep(.16,.4,hot)),0.,1.));
  // Speed lines: wedges of ink that point at the word and are redrawn on twos.
  float ang=atan(d.y,d.x), len=length(d/vec2(1.25,1.)), k=ang*42.+h1(beat)*50.; float id=floor(k), w=abs(fract(k)-.5), seed=h1(id+beat*7.); float from=(.30+.55*h1(id*3.1+beat))*max(R.x,R.y)*.62;
  float ray=step(.52,seed)*smoothstep(from,from+R.y*.5,len); float line=smoothstep(.5*ray,.5*ray-.10,w)*ray;
  ink=mix(ink,mix(vec3(.56,.40,.80),vec3(.03,.0,.09),step(.76,seed)),line*lines);
  float vig=smoothstep(.45,1.15,length((p/R-.5)*vec2(1.25,1.4))); ink=mix(ink,vec3(.03,.0,.08),vig*.7);
  // Time stands still: brown paper.
  float g=luma(ink); vec3 old=mix(vec3(.16,.085,.03),vec3(.96,.80,.50),smoothstep(.02,.85,g))*(.90+.10*noise(p/3.)); ink=mix(ink,old,still);
  ink=mix(ink,1.-vec3(g)*vec3(.9,.95,1.),neg);
  o=vec4(mix(page(p),ink,on),1.);
}`;

/** An arm and its fist, pointing right, knuckles at x = 1. One unit is half the height of the fist. */
const LONG = 11;
function arm(px: number) {
  const cv = document.createElement('canvas'), pad = 0.7; cv.width = Math.ceil((LONG + 1 + pad * 2) * px); cv.height = Math.ceil((2.6 + pad * 2) * px);
  const g = cv.getContext('2d')!; g.scale(px, px); g.translate(LONG + pad, 1.3 + pad); g.lineJoin = g.lineCap = 'round';
  const INKED = '#160433', shape = (fill: string | CanvasGradient, path: () => void, w = 0.085) => { g.beginPath(); path(); g.fillStyle = fill; g.fill(); if (w) { g.strokeStyle = INKED; g.lineWidth = w; g.stroke(); } };
  const cel = (y0: number, y1: number, a = '#c79bff', b = '#8b46ee', c = '#4a1aa8') => { const k = g.createLinearGradient(0, y0, 0, y1); k.addColorStop(0, a); k.addColorStop(0.2, a); k.addColorStop(0.24, b); k.addColorStop(0.62, b); k.addColorStop(0.66, c); k.addColorStop(1, c); return k; };
  const limb = () => { g.moveTo(-0.9, -0.52); g.bezierCurveTo(-2.1, -0.62, -2.5, -1.05, -3.7, -1.0); g.bezierCurveTo(-4.9, -0.95, -5.3, -0.7, -6.1, -0.74); g.bezierCurveTo(-7.5, -1.2, -9, -1.25, -LONG, -0.95); g.lineTo(-LONG, 1.0); g.bezierCurveTo(-9, 1.25, -7.4, 1.1, -6.1, 0.78); g.bezierCurveTo(-5.0, 0.86, -4.2, 1.05, -3.2, 0.86); g.bezierCurveTo(-2.3, 0.7, -1.7, 0.55, -0.9, 0.52); g.closePath(); };
  // A glow that is not quite there, then the arm fading out behind the elbow.
  g.save(); g.shadowColor = '#b46bff'; g.shadowBlur = 0.55 * px; shape('#8b46ee', limb); g.restore(); shape(cel(-1.1, 1.1), limb);
  g.strokeStyle = INKED; g.lineWidth = 0.05; const line = (...p: number[]) => { g.beginPath(); g.moveTo(p[0], p[1]); g.bezierCurveTo(p[2], p[3], p[4], p[5], p[6], p[7]); g.stroke(); };
  line(-1.5, -0.3, -2.4, -0.25, -3.0, -0.55, -3.9, -0.5); line(-2.0, 0.25, -3.0, 0.2, -3.8, 0.5, -4.9, 0.35); line(-3.4, -0.1, -4.2, 0.05, -4.8, -0.1, -5.5, -0.35); line(-6.0, -0.3, -6.2, 0.0, -6.15, 0.3, -5.9, 0.5); line(-6.8, -0.6, -7.8, -0.4, -8.4, -0.2, -9, 0.2); line(-6.9, 0.5, -7.7, 0.6, -8.5, 0.45, -9.4, 0.55);
  for (let i = 0; i < 9; i++) line(-2.5 - i * 0.16, 0.72 + i * 0.012, -2.55 - i * 0.16, 0.6, -2.6 - i * 0.16, 0.5, -2.68 - i * 0.16, 0.4 + (i % 3) * 0.05);
  // Gold cuff.
  shape(cel(-0.8, 0.8, '#fff2a8', '#f0b429', '#a35c0c'), () => g.roundRect(-1.62, -0.76, 0.72, 1.52, 0.16)); for (const x of [-1.42, -1.1]) { g.strokeStyle = INKED; g.lineWidth = 0.045; g.beginPath(); g.moveTo(x, -0.72); g.lineTo(x, 0.72); g.stroke(); }
  // Back of the hand, four fingers folded over the front, thumb across them.
  shape(cel(-1, 0.95), () => { g.moveTo(-0.95, -0.56); g.bezierCurveTo(-0.6, -0.82, -0.1, -1.0, 0.42, -0.98); g.lineTo(0.62, 0.86); g.bezierCurveTo(0.1, 0.98, -0.5, 0.82, -0.95, 0.56); g.closePath(); });
  for (let i = 0; i < 4; i++) { const y = -1.0 + i * 0.475, back = [0.02, 0, 0.05, 0.14][i]; shape(cel(y, y + 0.5), () => g.roundRect(0.18 - back * 0.4, y, 0.86 - back, 0.5, [0.14, 0.24, 0.24, 0.14])); g.strokeStyle = '#efe0ff'; g.lineWidth = 0.05; g.beginPath(); g.moveTo(0.74 - back, y + 0.1); g.lineTo(0.88 - back, y + 0.13); g.stroke(); g.strokeStyle = INKED; g.lineWidth = 0.04; g.beginPath(); g.moveTo(0.56 - back, y + 0.1); g.quadraticCurveTo(0.62 - back, y + 0.24, 0.56 - back, y + 0.38); g.stroke(); }
  g.save(); g.translate(-0.42, 0.36); g.rotate(0.1); shape(cel(-0.27, 0.27), () => { g.moveTo(-0.32, -0.16); g.bezierCurveTo(0, -0.34, 0.5, -0.3, 0.88, -0.2); g.bezierCurveTo(1.14, -0.12, 1.14, 0.2, 0.88, 0.24); g.bezierCurveTo(0.5, 0.32, 0.1, 0.3, -0.3, 0.26); g.closePath(); }); shape('#f2e4ff', () => g.roundRect(0.78, -0.13, 0.24, 0.24, 0.1), 0.04); g.restore();
  for (let i = 0; i < 5; i++) line(-0.7 + i * 0.09, 0.62 + i * 0.04, -0.72 + i * 0.09, 0.5, -0.74 + i * 0.09, 0.44, -0.76 + i * 0.09, 0.36);
  g.globalCompositeOperation = 'destination-in'; const fade = g.createLinearGradient(-LONG, 0, -5, 0); fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, '#000'); g.fillStyle = fade; g.fillRect(-LONG - 1, -3, LONG + 4, 6);
  return { cv, w: LONG + 1 + pad * 2, h: 2.6 + pad * 2, ox: LONG + pad + 1, oy: 1.3 + pad };
}

type Glyph = number[][];
const GO_: Glyph = [[0.04, 0.12, 0.9, 0.08, 0.84, 0.95], [0.0, 0.9, 0.88, 0.88]], VOICE: Glyph = [[1.1, -0.42, 1.22, -0.08], [1.4, -0.5, 1.52, -0.16]];
const TA: Glyph = [[0.42, -0.05, 0.02, 0.5], [0.36, 0.14, 0.92, 0.12, 0.72, 0.62, 0.2, 1.0], [0.34, 0.4, 0.7, 0.66]];
function brush(g: CanvasRenderingContext2D, glyph: Glyph, x: number, y: number, size: number, turn: number, a: string, b: string, edge = 0.17, w0 = 0.24) {
  g.save(); g.translate(x, y); g.rotate(turn); g.transform(1, 0, -0.16, 1, 0, 0); g.scale(size, size); g.translate(-0.5, -0.5); g.lineJoin = 'miter'; g.lineCap = 'butt'; g.miterLimit = 6;
  for (const [w, c] of [[w0 + edge, b], [w0, a]] as const) { g.strokeStyle = c; g.lineWidth = w; for (const s of glyph) { g.beginPath(); g.moveTo(s[0], s[1]); for (let i = 2; i < s.length; i += 2) g.lineTo(s[i], s[i + 1]); g.stroke(); } }
  g.restore();
}

export default (): Scene => {
  let ink: Program, fist: ReturnType<typeof arm>, F = 60, mid = { x: 0, y: 0 }, n = 5, shot = 0, flown = false, freed = false;
  const rnd = dice(31);
  /** Each blow: when, on which letter, from which shoulder. They come faster and faster. */
  const blows: { t: number; i: number; ox: number; oy: number; ex: number; ey: number; say: number }[] = [];
  let bend: { a: number; b: number; r: number; x: number; y: number; sx: number; va: number; vb: number; vr: number; vx: number; vy: number; sa: number; sb: number; sr: number }[] = [];
  const cries: { t: number; x: number; y: number; r: number; s: number; roman: boolean }[] = [];

  /** Draw the arm with its knuckles at x, y, coming along `turn`. */
  const punch = (g: CanvasRenderingContext2D, x: number, y: number, turn: number, size: number, alpha: number) => {
    g.save(); g.globalAlpha = alpha; g.translate(x, y); g.rotate(turn); if (Math.cos(turn) < 0) g.scale(1, -1); g.scale(size, size); g.drawImage(fist.cv, -fist.ox, -fist.oy, fist.w, fist.h); g.restore();
  };

  return {
    length: GO + 1.05,
    build(s) { ink = s.program(INK); F = clamp(Math.min(s.W * (s.W < 600 ? 0.115 : 0.082), s.H * 0.105), 40, 96); fist = arm(F * Math.min(1.5, s.dpr)); },
    start(s) {
      const b = s.box(); mid = { x: b.x, y: b.y }; n = s.name.word.length;
      let t = RUSH, last = -1; while (t < HUSH - 0.05) { let i = Math.floor(rnd() * n); if (i === last) i = (i + 1) % n; last = i; const low = blows.length % 2; blows.push({ t, i, ox: s.W * (1.05 + rnd() * 0.2), oy: b.y + (low ? 1 : -0.72) * s.H * (0.16 + rnd() * 0.34), ex: (rnd() - 0.5) * b.em * 0.3, ey: (rnd() - 0.5) * b.em * 0.5, say: rnd() }); t += lerp(0.16, 0.12, seg(t, RUSH, RUSH + 1.7)); }
      bend = s.name.word.map(() => ({ a: 0, b: 0, r: 0, x: 0, y: 0, sx: 1, va: 0, vb: 0, vr: 0, vx: 0, vy: 0, sa: 0, sb: 0, sr: 0 }));
      for (const l of s.name.word) l.o = 0;
    },
    frame(s, t, dt) {
      const g = s.g, em = s.name.em, word = s.name.word; s.wipe();
      const stopped = t > STOP && t < GO, st = Math.min(dt, stopped ? 0 : 1);
      while (shot < blows.length && blows[shot].t + 0.035 <= t) {
        const b = blows[shot++], k = bend[b.i], hard = 0.7 + 0.6 * seg(b.t, RUSH, HUSH), up = b.oy > mid.y ? -1 : 1;
        // Every blow leaves the letter a little more crooked than it was.
        k.sa = clamp(k.sa + (rnd() - 0.42) * 0.34 * hard * -up, -0.62, 0.62); k.sb = clamp(k.sb + (rnd() - 0.5) * 0.24 * hard, -0.34, 0.34); k.sr = clamp(k.sr + (rnd() - 0.5) * 0.3 * hard, -0.42, 0.42);
        k.va += up * (rnd() - 0.2) * 16 * hard; k.vb += (rnd() - 0.5) * 10; k.vx -= 520 * hard; k.vy += up * 300 * hard; k.vr += (rnd() - 0.5) * 12;
        if (shot % 4 === 1) { const an = rnd() * 6.283; cries.push({ t: b.t, x: mid.x + Math.cos(an) * Math.min(s.W * 0.4, s.H * 0.62) * (0.6 + rnd() * 0.45), y: mid.y + Math.sin(an) * s.H * (0.2 + rnd() * 0.13), r: (rnd() - 0.5) * 0.5, s: em * (0.3 + rnd() * 0.26) * (1 + seg(b.t, RUSH, HUSH) * 0.35), roman: shot % 8 === 1 }); }
      }
      if (t > LAST + 0.05 && !flown) { flown = true; // They are caught in mid air when time stops: aim for a scatter that fills the frame.
        bend.forEach((k, i) => { const c = s.at(word[i]), T = STOP - LAST - 0.05, tx = s.W * [0.13, 0.35, 0.5, 0.68, 0.88][i % 5], ty = s.H * [0.47, 0.27, 0.56, 0.3, 0.5][i % 5]; k.vx = (tx - c.x - k.x) / T; k.vy = (ty - c.y - k.y) / T - 450 * T; k.vr = (i % 2 ? 1 : -1) * (1.6 + rnd() * 2.4); }); }
      for (const k of bend) {
        if (flown) { k.vy += 900 * st; k.x += k.vx * st; k.y += k.vy * st; k.r += k.vr * st; continue; }
        for (const [p, v, to, stiff, damp] of [['a', 'va', k.sa, 900, 22], ['b', 'vb', k.sb, 900, 22], ['r', 'vr', k.sr, 700, 20], ['x', 'vx', 0, 900, 24], ['y', 'vy', 0, 900, 24]] as const) { k[v] += ((to - k[p]) * stiff - k[v] * damp) * dt; k[p] += k[v] * dt; }
      }
      const on = ease.io(seg(t, 0, 0.35)) * (1 - ease.io(seg(t, GO + 0.3, GO + 0.95))), rush = seg(t, RUSH - 0.15, RUSH + 0.2) * (1 - seg(t, HUSH, HUSH + 0.15)), hit = t > LAST + 0.05 ? Math.exp(-(t - LAST - 0.05) * 7) : 0, still = ease.out(seg(t, STOP, STOP + 0.16)) * (1 - ease.io(seg(t, GO, GO + 0.3)));
      const shake = rush * 5 + hit * 26, frame = Math.floor(t * 8);
      s.compose(stopped ? 0 : dt, { letters: true, field: !stopped });
      s.fill(ink, stopped ? STOP : t, { at: [mid.x, mid.y], jolt: [Math.sin(t * 83) * shake, Math.cos(t * 71) * shake * 0.8], on, tilt: 0.05 * ease.out(seg(t, 0.25, 1.6)) * (1 - seg(t, GO, GO + 0.3)) - 0.09 * hit, lines: lerp(0.16, 0.6, rush) * (1 - 0.5 * still) + hit * 0.35, beat: stopped ? 99 : t < RUSH || t > HUSH ? Math.floor(t * 5) : frame, neg: t > LAST + 0.05 && t < LAST + 0.15 ? 1 : 0, still, press: 0.03 * seg(t, 0.3, RUSH) + 0.05 * rush + hit * 0.08 });

      // The rumble: GO GO GO GO, standing in the air around the word.
      const spots = s.W < 600 ? [[-0.4, -0.27], [0.36, -0.3], [-0.38, 0.17], [0.4, 0.13], [0.05, 0.27], [-0.1, -0.36]] : [[-0.39, -0.3], [-0.42, 0.02], [-0.33, 0.3], [0.33, -0.33], [0.42, -0.06], [0.36, 0.27], [-0.2, -0.38], [0.18, 0.36]];
      spots.forEach(([ux, uy], i) => {
        const t0 = 0.4 + i * 0.16, a = ease.back(seg(t, t0, t0 + 0.2)), out = seg(t, HUSH + 0.1 + i * 0.03, LAST); if (t < t0 || t > GO + 0.4) return;
        const size = em * (s.W < 600 ? 0.54 : 0.5) * (0.8 + (i % 3) * 0.2) * a, jit = stopped ? 0 : 1, fade = clamp(1 - rush * 0.5 - out * 0 - seg(t, GO, GO + 0.35));
        const x = s.W / 2 + ux * s.W + (Math.sin(Math.floor(t * 14) * 9.1 + i * 5) * 3 + Math.sin(t * 1.3 + i) * 6) * jit, y = clamp(mid.y, s.H * 0.4, s.H * 0.5) + uy * s.H - (t - t0) * 5 * jit + Math.cos(Math.floor(t * 14) * 7.7 + i * 3) * 3 * jit;
        g.globalAlpha = fade; for (const [part, wide] of [[GO_, 0.25], [VOICE, 0.15]] as const) brush(g, part, x, y, size, -0.1 + (i % 2) * 0.16, still > 0.5 ? '#5b3512' : '#9b4dff', still > 0.5 ? '#f3d391' : '#14032e', 0.15, wide);
      });
      g.globalAlpha = 1;

      // The flurry: many more arms than there are blows, but behind the letters and dim, so it looks fast without flickering.
      const wild = seg(t, RUSH, RUSH + 0.7) * (1 - seg(t, HUSH - 0.1, HUSH + 0.05));
      if (wild > 0) for (let q = 0; q < 7; q++) { const c0 = (t - RUSH) / 0.21 + q / 7, k = Math.floor(c0), u = c0 - k, h = (z: number) => { const v = Math.sin((k * 7 + q) * 12.9898 + z * 78.233) * 43758.5453; return v - Math.floor(v); }; const tx = lerp(mid.x - s.box().w * 0.5, mid.x + s.box().w * 0.55, h(1)), ty = mid.y + (h(2) - 0.5) * em * 1.7, ox = s.W * 1.12, oy = mid.y + (h(3) - 0.5) * s.H * 0.95, turn = Math.atan2(ty - oy, tx - ox), r = Math.sin(Math.min(1, u * 1.25) * 1.57), L = Math.hypot(tx - ox, ty - oy);
        punch(g, ox + Math.cos(turn) * L * r, oy + Math.sin(turn) * L * r, turn, F * 0.86, 0.5 * wild * (1 - seg(u, 0.6, 1))); }

      // The letters, bent out of shape.
      word.forEach((l, i) => {
        const c = s.at(l), k = bend[i]; if (freed) return;
        const lean = -0.1 * ease.io(seg(t, 0.4, 1.7)), scared = t > HUSH && !flown ? Math.sin(t * 70 + i * 2) * 2.5 : 0;
        g.save(); g.translate(c.x + k.x + scared, c.y + k.y); g.rotate(k.r); g.transform(1 + Math.abs(k.a) * 0.18, k.b, k.a + (flown ? 0 : lean), 1 - Math.abs(k.a) * 0.14, 0, 0);
        const size = 1 + 0.06 * ease.out(seg(t, 0.4, 1.6)); if (still > 0.5) g.filter = 'sepia(1) brightness(1.15)'; s.letter(l, 0, 0, size); g.restore();
      });
      // The arms: each blow is there for five hundredths of a second and leaves three ghosts.
      for (const b of blows) {
        const u = (t - b.t) / 0.19; if (u < 0 || u > 1) continue; const c = s.at(word[b.i]), tx = c.x + b.ex, ty = c.y + b.ey, turn = Math.atan2(ty - b.oy, tx - b.ox), reach = u < 0.22 ? ease.out(u / 0.22) : 1 - ease.in((u - 0.22) / 0.78) * 0.5, L = Math.hypot(tx - b.ox, ty - b.oy);
        for (let q = 2; q >= 0; q--) { const r = reach - q * 0.09 * (u < 0.5 ? 1 : 0.3); punch(g, b.ox + Math.cos(turn) * L * r + Math.cos(turn) * F * 0.4, b.oy + Math.sin(turn) * L * r + Math.sin(turn) * F * 0.4, turn, F, (q ? 0.2 : 0.96) * (1 - seg(u, 0.55, 1))); }
        // Where it lands: a ragged star.
        if (u > 0.15 && u < 0.7) { g.save(); g.translate(tx, ty); g.rotate(b.say * 6); g.globalAlpha = 1 - seg(u, 0.4, 0.7); g.fillStyle = '#ffc93d'; g.strokeStyle = '#160433'; g.lineWidth = 3; g.beginPath(); for (let q = 0; q < 18; q++) { const r = em * 0.8 * (q % 2 ? 0.13 : 0.26 + 0.2 * Math.abs(Math.sin(q * 7 + b.say * 40))) * (0.6 + u); g.lineTo(Math.cos((q / 18) * 6.283) * r, Math.sin((q / 18) * 6.283) * r); } g.closePath(); g.stroke(); g.fill(); g.restore(); }
      }
      // TA TA TA, in both alphabets.
      for (const c of cries) {
        const u = (t - c.t) / 0.62; if (u > 1) continue; g.globalAlpha = 1 - seg(u, 0.7, 1); const size = c.s * lerp(1.5, 1, ease.out(clamp(u * 5))), jx = Math.sin(frame * 5 + c.x) * 2;
        if (!c.roman) brush(g, TA, c.x + jx, c.y, size * 1.15, c.r, '#ffe14d', '#160433'); else { g.save(); g.translate(c.x + jx, c.y); g.rotate(c.r); g.transform(1, 0, -0.22, 1, 0, 0); g.font = `700 ${size * 1.3}px ${GROTESK}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = '#160433'; g.lineWidth = size * 0.26; g.strokeText('TA!', 0, 0); g.fillStyle = '#ffe14d'; g.fillText('TA!', 0, 0); g.restore(); }
      }
      g.globalAlpha = 1;
      // Quiet. The arm draws back, and then the last one.
      if (t > HUSH + 0.12 && t < STOP + 0.05) {
        const big = F * (s.W < 600 ? 2.1 : 2.5), pull = ease.out(seg(t, HUSH + 0.12, LAST - 0.12)), go = ease.in(seg(t, LAST - 0.1, LAST + 0.05)), after = ease.out(seg(t, LAST + 0.05, STOP)), x = lerp(s.W * 0.96, s.W * 0.86, 1 - pull) + pull * s.W * 0.05, y = mid.y + s.H * 0.05, tx = lerp(x, mid.x - em * 0.3, go) - after * s.W * 0.16;
        for (let q = 3; q >= 0; q--) punch(g, tx + q * big * 0.7 * go * (1 - after), y + Math.sin(t * 60) * 3 * (1 - go), Math.PI + 0.06, big, (q ? 0.18 : 1) * seg(t, HUSH + 0.12, HUSH + 0.3) * (1 - seg(t, STOP - 0.12, STOP + 0.05)));
      }
      // Time has stopped. There will be more.
      if (t > STOP) {
        const a = ease.expo(seg(t, STOP + 0.12, STOP + 0.6)), out = ease.in(seg(t, GO, GO + 0.35)), w = Math.min(s.W * 0.78, 520), h = w * 0.17, x = lerp(s.W + 20, s.W < 600 ? s.W * 0.11 : s.W - w - 70, a) + out * s.W, y = s.H * (s.W < 600 ? 0.74 : 0.8);
        g.save(); g.translate(x, y); g.lineJoin = 'miter'; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(h * 0.95, -h * 0.32); g.lineTo(h * 0.95, 0); g.lineTo(w, 0); g.lineTo(w - h * 0.35, h / 2); g.lineTo(w, h); g.lineTo(h * 0.95, h); g.lineTo(h * 0.95, h * 1.32); g.closePath();
        g.fillStyle = '#f6dfab'; g.shadowColor = 'rgba(30,12,0,.6)'; g.shadowOffsetX = 7; g.shadowOffsetY = 7; g.fill(); g.shadowColor = 'transparent'; g.strokeStyle = '#2b1505'; g.lineWidth = 4; g.stroke();
        g.fillStyle = '#2b1505'; g.font = `700 ${h * 0.56}px ${GROTESK}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.transform(1, 0, -0.14, 1, h * 0.07, 0); g.fillText('To be continued', h * 1.12, h * 0.53, w - h * 1.75); g.restore();
      }
      if (t > GO && !freed) { freed = true; const o = s.name.hero.getBoundingClientRect(); word.forEach((l, i) => { const k = bend[i]; l.dx = clamp(l.dx + k.x, 40 - l.hx, o.width - 40 - l.hx); l.dy += k.y; l.r = (k.r * 180) / Math.PI; s.name.drop(l, k.vx * 0.7, k.vy, k.vr * 40); }); }
    },
  };
};
