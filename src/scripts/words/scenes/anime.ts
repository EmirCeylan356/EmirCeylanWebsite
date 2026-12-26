// ANIME: something is standing behind the word. The page turns to coloured ink, the air starts to
// rumble, and purple fists that belong to nobody land on the screen from the inside of the air: each
// one is suddenly there, goes in, swells a little and is gone, a hundred times over. The fists are
// rendered (scripts/word-art/fist.py); the katakana is drawn here, the site's fonts have none.
import { cell, sheet } from '../art';
import { GROTESK, PX, clamp, dice, ease, lerp, seg, type Program, type Scene } from '../stage';

const RUSH = 1.95, HUSH = 4.85, LAST = 5.55, STOP = 6.0, GO = 7.75;

const INK = `uniform vec2 at, jolt; uniform float on, tilt, lines, beat, neg, still, press; uniform vec4 hits[8];
void main(){ ${PX}
  vec2 d=p-at-jolt; float s=sin(tilt),c=cos(tilt); vec2 q=at+mat2(c,-s,s,c)*d/(1.+press);
  // Every fist leaves a dent: the page is sucked in under it and a ring runs outward.
  float dent=0., ring=0.; for(int i=0;i<8;i++){ vec4 b=hits[i]; if(b.w<=0.) continue; vec2 e=p-b.xy; float r=length(e)+.001, age=b.z, in_=exp(-r*r/(b.w*b.w*.55))*exp(-age*9.), w=r-b.w*(.55+age*5.2), rr=exp(-w*w/(b.w*b.w*.018))*exp(-age*10.); q+=e/r*(in_*b.w*.42-rr*b.w*.10); dent+=in_; ring+=rr; }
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
  ink*=1.-.55*min(1.,dent); ink+=vec3(.62,.30,1.)*min(1.,ring)*.38;
  float vig=smoothstep(.45,1.15,length((p/R-.5)*vec2(1.25,1.4))); ink=mix(ink,vec3(.03,.0,.08),vig*.7);
  // Time stands still: brown paper.
  float g=luma(ink); vec3 old=mix(vec3(.16,.085,.03),vec3(.96,.80,.50),smoothstep(.02,.85,g))*(.90+.10*noise(p/3.)); ink=mix(ink,old,still);
  ink=mix(ink,1.-vec3(g)*vec3(.9,.95,1.),neg);
  o=vec4(mix(page(p),ink,on),1.);
}`;

/** A fist lands, and this is how long it stays. */
const STAY = 0.34;
interface Fist { t: number; x: number; y: number; size: number; turn: number; kind: number; left: boolean }

type Glyph = number[][];
const GO_: Glyph = [[0.04, 0.12, 0.9, 0.08, 0.84, 0.95], [0.0, 0.9, 0.88, 0.88]], VOICE: Glyph = [[1.1, -0.42, 1.22, -0.08], [1.4, -0.5, 1.52, -0.16]];
const TA: Glyph = [[0.42, -0.05, 0.02, 0.5], [0.36, 0.14, 0.92, 0.12, 0.72, 0.62, 0.2, 1.0], [0.34, 0.4, 0.7, 0.66]];
function brush(g: CanvasRenderingContext2D, glyph: Glyph, x: number, y: number, size: number, turn: number, a: string, b: string, edge = 0.17, w0 = 0.24) {
  g.save(); g.translate(x, y); g.rotate(turn); g.transform(1, 0, -0.16, 1, 0, 0); g.scale(size, size); g.translate(-0.5, -0.5); g.lineJoin = 'miter'; g.lineCap = 'butt'; g.miterLimit = 6;
  for (const [w, c] of [[w0 + edge, b], [w0, a]] as const) { g.strokeStyle = c; g.lineWidth = w; for (const s of glyph) { g.beginPath(); g.moveTo(s[0], s[1]); for (let i = 2; i < s.length; i += 2) g.lineTo(s[i], s[i + 1]); g.stroke(); } }
  g.restore();
}

export default (): Scene => {
  let ink: Program, art: ImageBitmap | null = null, F = 200, mid = { x: 0, y: 0 }, n = 5, shot = 0, flown = false, freed = false;
  const rnd = dice(31);
  /** Each blow: when, on which letter, and which way it knocks it. They come faster and faster. */
  const blows: { t: number; i: number; up: number; ex: number; ey: number }[] = [], fists: Fist[] = [];
  let bend: { a: number; b: number; r: number; x: number; y: number; sx: number; va: number; vb: number; vr: number; vx: number; vy: number; sa: number; sb: number; sr: number }[] = [];
  const cries: { t: number; x: number; y: number; r: number; s: number; roman: boolean }[] = [];

  /** Out of nothing, into the page, a little bigger, gone. */
  function land(g: CanvasRenderingContext2D, f: Fist, t: number) {
    const a = t - f.t; if (a < 0 || a > STAY) return;
    const come = seg(a, 0, 0.05), stay = seg(a, 0.05, STAY), size = f.size * (a < 0.05 ? lerp(0.42, 1.06, ease.in(come)) : 1.06 - 0.1 * Math.exp(-(a - 0.05) * 40) + 0.24 * ease.out(stay));
    g.save(); g.translate(f.x, f.y); g.rotate(f.turn); if (f.left) g.scale(-1, 1); g.globalAlpha = a < 0.05 ? 0.25 + 0.75 * come : 1 - ease.io(seg(stay, 0.25, 1)); cell(g, art, f.kind, 4, 480, 480, size); g.restore();
  }

  return {
    length: GO + 1.05,
    build(s) { ink = s.program(INK); F = clamp(Math.min(s.W * 0.42, s.H * 0.36), 130, 340); },
    async load() { art = await sheet('fist'); },
    start(s) {
      const b = s.box(); mid = { x: b.x, y: b.y }; n = s.name.word.length;
      let t = RUSH, last = -1; while (t < HUSH - 0.05) { let i = Math.floor(rnd() * n); if (i === last) i = (i + 1) % n; last = i; blows.push({ t, i, up: blows.length % 2 ? -1 : 1, ex: (rnd() - 0.5) * b.em * 0.4, ey: (rnd() - 0.5) * b.em * 0.6 }); t += lerp(0.16, 0.12, seg(t, RUSH, RUSH + 1.7)); }
      // One fist for every blow, and the rest of the storm between them, all over the screen.
      for (const q of blows) { const c = s.at(s.name.word[q.i]); fists.push({ t: q.t, x: c.x + q.ex, y: c.y + q.ey, size: F * (0.9 + rnd() * 0.25), turn: (rnd() - 0.5) * 0.7, kind: Math.floor(rnd() * 4), left: rnd() < 0.5 }); }
      for (let q = 0, at = RUSH + 0.22; at < HUSH - 0.05; q++, at += 0.04) { const an = q * 2.4 + rnd(), r = Math.sqrt(rnd()); fists.push({ t: at, x: clamp(mid.x + Math.cos(an) * r * s.W * 0.46, F * 0.3, s.W - F * 0.3), y: clamp(mid.y + Math.sin(an) * r * s.H * 0.42, F * 0.35, s.H - F * 0.3), size: F * (0.5 + rnd() * 0.55), turn: (rnd() - 0.5) * 1.1, kind: Math.floor(rnd() * 4), left: rnd() < 0.5 }); }
      fists.sort((p, q) => p.t - q.t);
      bend = s.name.word.map(() => ({ a: 0, b: 0, r: 0, x: 0, y: 0, sx: 1, va: 0, vb: 0, vr: 0, vx: 0, vy: 0, sa: 0, sb: 0, sr: 0 }));
      for (const l of s.name.word) l.o = 0;
    },
    frame(s, t, dt) {
      const g = s.g, em = s.name.em, word = s.name.word; s.wipe();
      const stopped = t > STOP && t < GO, st = Math.min(dt, stopped ? 0 : 1);
      while (shot < blows.length && blows[shot].t + 0.035 <= t) {
        const b = blows[shot++], k = bend[b.i], hard = 0.7 + 0.6 * seg(b.t, RUSH, HUSH), up = b.up;
        // Every blow leaves the letter a little more crooked than it was.
        k.sa = clamp(k.sa + (rnd() - 0.42) * 0.34 * hard * -up, -0.62, 0.62); k.sb = clamp(k.sb + (rnd() - 0.5) * 0.24 * hard, -0.34, 0.34); k.sr = clamp(k.sr + (rnd() - 0.5) * 0.3 * hard, -0.42, 0.42);
        k.va += up * (rnd() - 0.2) * 16 * hard; k.vb += (rnd() - 0.5) * 10; k.vx += (rnd() - 0.5) * 900 * hard; k.vy += up * 300 * hard; k.vr += (rnd() - 0.5) * 12;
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
      const now = fists.filter((f) => t >= f.t + 0.04 && t < f.t + 0.36).slice(-7).map((f) => [f.x, f.y, t - f.t - 0.04, f.size * 0.5]); if (t > LAST + 0.02) now.push([mid.x, mid.y, (Math.min(t, STOP) - LAST - 0.02) * 0.7, Math.min(s.W, s.H) * 0.62 * (1 - still)]);
      s.fill(ink, stopped ? STOP : t, { at: [mid.x, mid.y], jolt: [Math.sin(t * 83) * shake, Math.cos(t * 71) * shake * 0.8], on, tilt: 0.05 * ease.out(seg(t, 0.25, 1.6)) * (1 - seg(t, GO, GO + 0.3)) - 0.09 * hit, lines: lerp(0.16, 0.6, rush) * (1 - 0.5 * still) + hit * 0.35, beat: stopped ? 99 : t < RUSH || t > HUSH ? Math.floor(t * 5) : frame, neg: t > LAST + 0.05 && t < LAST + 0.15 ? 1 : 0, still, ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`hits[${i}]`, now[i] ?? [0, 0, 0, 0]])), press: 0.03 * seg(t, 0.3, RUSH) + 0.05 * rush + hit * 0.08 });

      // The rumble: GO GO GO GO, standing in the air around the word.
      const spots = s.W < 600 ? [[-0.4, -0.27], [0.36, -0.3], [-0.38, 0.17], [0.4, 0.13], [0.05, 0.27], [-0.1, -0.36]] : [[-0.39, -0.3], [-0.42, 0.02], [-0.33, 0.3], [0.33, -0.33], [0.42, -0.06], [0.36, 0.27], [-0.2, -0.38], [0.18, 0.36]];
      spots.forEach(([ux, uy], i) => {
        const t0 = 0.4 + i * 0.16, a = ease.back(seg(t, t0, t0 + 0.2)), out = seg(t, HUSH + 0.1 + i * 0.03, LAST); if (t < t0 || t > GO + 0.4) return;
        const size = em * (s.W < 600 ? 0.54 : 0.5) * (0.8 + (i % 3) * 0.2) * a, jit = stopped ? 0 : 1, fade = clamp(1 - rush * 0.5 - out * 0 - seg(t, GO, GO + 0.35));
        const x = s.W / 2 + ux * s.W + (Math.sin(Math.floor(t * 14) * 9.1 + i * 5) * 3 + Math.sin(t * 1.3 + i) * 6) * jit, y = clamp(mid.y, s.H * 0.4, s.H * 0.5) + uy * s.H - (t - t0) * 5 * jit + Math.cos(Math.floor(t * 14) * 7.7 + i * 3) * 3 * jit;
        g.globalAlpha = fade; for (const [part, wide] of [[GO_, 0.25], [VOICE, 0.15]] as const) brush(g, part, x, y, size, -0.1 + (i % 2) * 0.16, still > 0.5 ? '#5b3512' : '#9b4dff', still > 0.5 ? '#f3d391' : '#14032e', 0.15, wide);
      });
      g.globalAlpha = 1;

      // The letters, bent out of shape.
      word.forEach((l, i) => {
        const c = s.at(l), k = bend[i]; if (freed) return;
        const lean = -0.1 * ease.io(seg(t, 0.4, 1.7)), scared = t > HUSH && !flown ? Math.sin(t * 70 + i * 2) * 2.5 : 0;
        g.save(); g.translate(c.x + k.x + scared, c.y + k.y); g.rotate(k.r); g.transform(1 + Math.abs(k.a) * 0.18, k.b, k.a + (flown ? 0 : lean), 1 - Math.abs(k.a) * 0.14, 0, 0);
        const size = 1 + 0.06 * ease.out(seg(t, 0.4, 1.6)); if (still > 0.5) g.filter = 'sepia(1) brightness(1.15)'; s.letter(l, 0, 0, size); g.restore();
      });
      for (const f of fists) land(g, f, t);
      // TA TA TA, in both alphabets.
      for (const c of cries) {
        const u = (t - c.t) / 0.62; if (u > 1) continue; g.globalAlpha = 1 - seg(u, 0.7, 1); const size = c.s * lerp(1.5, 1, ease.out(clamp(u * 5))), jx = Math.sin(frame * 5 + c.x) * 2;
        if (!c.roman) brush(g, TA, c.x + jx, c.y, size * 1.15, c.r, '#ffe14d', '#160433'); else { g.save(); g.translate(c.x + jx, c.y); g.rotate(c.r); g.transform(1, 0, -0.22, 1, 0, 0); g.font = `700 ${size * 1.3}px ${GROTESK}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = '#160433'; g.lineWidth = size * 0.26; g.strokeText('TA!', 0, 0); g.fillStyle = '#ffe14d'; g.fillText('TA!', 0, 0); g.restore(); }
      }
      g.globalAlpha = 1;
      // Quiet. The air gathers in one place, and then the last one, as big as the screen.
      if (t > HUSH + 0.15 && t < STOP + 0.02) {
        const gather = ease.in(seg(t, HUSH + 0.15, LAST - 0.06)), a = t - (LAST - 0.03), big = Math.max(Math.min(s.W * 1.5, s.H * 1.25), 560);
        if (a < 0.08) { const r = em * lerp(2.2, 0.5, gather), q = g.createRadialGradient(mid.x, mid.y, 0, mid.x, mid.y, r); q.addColorStop(0, `rgba(196,120,255,${0.75 * gather})`); q.addColorStop(0.4, `rgba(120,40,230,${0.4 * gather})`); q.addColorStop(1, 'rgba(60,0,140,0)'); g.fillStyle = q; g.fillRect(mid.x - r, mid.y - r, r * 2, r * 2); }
        if (a > 0) { const come = seg(a, 0, 0.08), after = seg(a, 0.08, 0.42); g.save(); g.translate(mid.x + Math.sin(t * 90) * 8 * (1 - after), mid.y); g.globalAlpha = Math.min(1, 0.4 + come) * (1 - ease.io(seg(after, 0.35, 1))); cell(g, art, 0, 4, 480, 480, big * (lerp(0.12, 1, ease.in(come)) + 0.14 * ease.out(after))); g.restore(); }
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
