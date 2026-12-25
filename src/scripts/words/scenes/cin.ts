// CİN ("genie"): he lives in the dot of the İ. He comes out in a column of smoke, offers one wish,
// looks at his watch, and that was it.
import { GROTESK, PX, clamp, dice, ease, lerp, seg, type Program, type Scene, type Stage } from '../stage';

const OUT = 0.75, UP = 2.0, ASK = 2.25, WATCH = 4.35, OVER = 5.15, BACK = 6.15, POP = 6.95;

const SMOKE = `uniform vec2 from, to; uniform float on, rise, wide, suck, band;
float col(vec2 q,float k,float w){ float x=(q.x-mix(from.x,to.x,k*k*(3.-2.*k))-sin(k*7.-T*2.6)*w*.55*k*(1.-k*.45))/w; return x; }
void main(){ ${PX}
  float k=clamp((from.y-p.y)/(from.y-to.y),-.2,1.5), kk=clamp(k,0.,1.); float w=mix(5.,wide,pow(kk,.8))*(1.-.75*suck);
  float x=col(p,kk,w); vec2 q=vec2(x*1.1+sin(k*9.-T*2.)*.35,k*4.6-T*1.35);
  float n=fbm(q*1.5+fbm(q*2.1+T*.25)*1.4), fil=pow(1.-abs(n*2.-1.),4.);
  float body=smoothstep(1.55,.1,abs(x)+(n-.5)*1.5)*smoothstep(-.02,.05,k)*smoothstep(rise,rise-.22,k)*smoothstep(1.45,.75,k);
  vec3 c=mix(vec3(.010,.16,.20),vec3(.03,.62,.62),n)*(.5+.9*body)+vec3(.55,1.,.90)*fil*.35; c=mix(c,vec3(.42,.10,.55),smoothstep(.35,1.1,abs(x))*.55);
  float a=body*(.42+.50*n);
  // Gold dust, and the light in the dot.
  vec2 g=vec2(p.x,p.y+T*70.)/26.; vec2 id=floor(g); float mote=smoothstep(.10,.02,length(fract(g)-.2-.6*h22(id)))*step(.80,h2(id))*body*(.5+.5*sin(T*7.+h2(id)*40.));
  float d=length(p-from); vec3 lamp=vec3(1.,.72,.24)*(exp(-d/60.)*.55+exp(-d/230.)*.20)*on;
  float vig=length((p-mix(from,to,.6))/R.yy); float night=on*(.86-.18*exp(-vig*vig*5.));
  // The word has sunk onto the tagline and the buttons: black them out behind it.
  vec2 b=abs(p-from-vec2(0.,band*.42)); night=mix(night,.985*on,step(1.,band)*smoothstep(band*1.25,band,b.x)*smoothstep(band*.95,band*.75,b.y));
  vec3 bg=vec3(.018,.022,.060)*night; o=vec4(mix(bg,c,a)+lamp+vec3(1.,.82,.4)*mote, max(night,a));
}`;

type P = [number, number];
const INK = '#04252b', SKIN = ['#8ff0dc', '#2fb7ab', '#12766f'], GOLD = ['#fff0ad', '#efb02c', '#9c5a10'];

/** The genie from the waist up; one unit is half his chest. Origin at the waist, y down. */
function genie(g: CanvasRenderingContext2D, t: number, pose: { fold: number; watch: number; brow: number; talk: number; look: P; shut: number }) {
  g.lineJoin = g.lineCap = 'round';
  const path = (d: () => void, fill: string | CanvasGradient, w = 0.055) => { g.beginPath(); d(); g.fillStyle = fill; g.fill(); if (w) { g.strokeStyle = INK; g.lineWidth = w; g.stroke(); } };
  const cel = (x0: number, y0: number, x1: number, y1: number, c = SKIN) => { const k = g.createLinearGradient(x0, y0, x1, y1); k.addColorStop(0, c[0]); k.addColorStop(0.2, c[0]); k.addColorStop(0.25, c[1]); k.addColorStop(0.66, c[1]); k.addColorStop(0.71, c[2]); k.addColorStop(1, c[2]); return k; };
  const limb = (a: P, b: P, w0: number, w1: number, c = SKIN) => { const an = Math.atan2(b[1] - a[1], b[0] - a[0]), nx = -Math.sin(an), ny = Math.cos(an); path(() => { g.arc(a[0], a[1], w0, an + Math.PI / 2, an - Math.PI / 2); g.arc(b[0], b[1], w1, an - Math.PI / 2, an + Math.PI / 2); g.closePath(); }, ny > 0 ? cel(a[0] - nx * w0, a[1] - ny * w0, a[0] + nx * w0, a[1] + ny * w0, c) : cel(a[0] + nx * w0, a[1] + ny * w0, a[0] - nx * w0, a[1] - ny * w0, c)); };
  const cuff = (a: P, b: P, k: number, w: number) => { const x = lerp(a[0], b[0], k), y = lerp(a[1], b[1], k); g.save(); g.translate(x, y); g.rotate(Math.atan2(b[1] - a[1], b[0] - a[0])); path(() => g.roundRect(-0.11, -w, 0.22, w * 2, 0.05), cel(0, -w, 0, w, GOLD)); g.restore(); };
  const breath = Math.sin(t * 2.2) * 0.02;
  // Chest and belly, then the red vest and the sash.
  path(() => { g.moveTo(-0.36, 0.1); g.bezierCurveTo(-0.5, -0.4, -0.86, -0.7, -0.98 - breath, -1.22); g.bezierCurveTo(-0.95, -1.56, -0.5, -1.62, -0.24, -1.66); g.lineTo(0.24, -1.66); g.bezierCurveTo(0.5, -1.62, 0.95, -1.56, 0.98 + breath, -1.22); g.bezierCurveTo(0.86, -0.7, 0.5, -0.4, 0.36, 0.1); g.closePath(); }, cel(-1, -1.5, 1, 0.1));
  g.strokeStyle = 'rgba(4,37,43,.55)'; g.lineWidth = 0.035; g.beginPath(); g.moveTo(0, -1.4); g.lineTo(0, -0.35); g.moveTo(-0.55, -0.98); g.quadraticCurveTo(-0.28, -0.86, -0.03, -0.98); g.moveTo(0.55, -0.98); g.quadraticCurveTo(0.28, -0.86, 0.03, -0.98); g.moveTo(-0.22, -0.62); g.lineTo(0.22, -0.62); g.moveTo(-0.2, -0.38); g.lineTo(0.2, -0.38); g.stroke();
  for (const s of [-1, 1]) { path(() => { g.moveTo(s * 0.2, -1.66); g.bezierCurveTo(s * 0.5, -1.62, s * 0.95, -1.56, s * 1.0, -1.2); g.bezierCurveTo(s * 0.88, -0.72, s * 0.58, -0.45, s * 0.44, -0.08); g.lineTo(s * 0.22, -0.12); g.bezierCurveTo(s * 0.5, -0.7, s * 0.46, -1.2, s * 0.2, -1.66); }, cel(s, -1.6, 0, 0, s < 0 ? ['#f0566c', '#c41e3a', '#7d0f26'] : ['#d63450', '#a8162f', '#660b1e'])); g.strokeStyle = '#efb02c'; g.lineWidth = 0.05; g.beginPath(); g.moveTo(s * 0.2, -1.64); g.bezierCurveTo(s * 0.46, -1.2, s * 0.5, -0.7, s * 0.22, -0.13); g.stroke(); }
  path(() => { g.moveTo(-0.46, -0.12); g.quadraticCurveTo(0, 0.02, 0.46, -0.12); g.lineTo(0.42, 0.18); g.quadraticCurveTo(0, 0.32, -0.42, 0.18); g.closePath(); }, cel(0, -0.12, 0, 0.3, GOLD));
  // Neck and head.
  path(() => { g.moveTo(-0.24, -1.62); g.lineTo(-0.21, -1.95); g.lineTo(0.21, -1.95); g.lineTo(0.24, -1.62); g.quadraticCurveTo(0, -1.48, -0.24, -1.62); }, SKIN[2]);
  g.save(); g.translate(0, -2.16); g.rotate(Math.sin(t * 1.4) * 0.025 + pose.look[0] * 0.07 + pose.watch * -0.1); g.translate(pose.look[0] * 0.03, pose.watch * 0.05);
  for (const s of [-1, 1]) { path(() => { g.moveTo(s * 0.4, -0.12); g.bezierCurveTo(s * 0.56, -0.3, s * 0.72, -0.34, s * 0.7, -0.3); g.bezierCurveTo(s * 0.66, -0.06, s * 0.56, 0.12, s * 0.4, 0.12); }, SKIN[1], 0.045); g.strokeStyle = '#efb02c'; g.lineWidth = 0.045; g.beginPath(); g.arc(s * 0.52, 0.2, 0.08, 0, 7); g.stroke(); }
  path(() => { g.moveTo(-0.43, -0.3); g.bezierCurveTo(-0.48, 0.1, -0.36, 0.4, -0.16, 0.52); g.quadraticCurveTo(0, 0.6, 0.16, 0.52); g.bezierCurveTo(0.36, 0.4, 0.48, 0.1, 0.43, -0.3); g.closePath(); }, cel(-0.45, -0.3, 0.45, 0.4));
  // Eyes, brows, nose.
  for (const s of [-1, 1]) {
    g.save(); g.beginPath(); g.ellipse(s * 0.19, -0.02, 0.115, 0.095 * (1 - pose.shut * 0.9), 0, 0, 7); g.fillStyle = '#fffbe6'; g.fill(); g.strokeStyle = INK; g.lineWidth = 0.035; g.stroke(); g.clip(); g.fillStyle = INK; g.beginPath(); g.arc(s * 0.19 + pose.look[0] * 0.05, -0.01 + pose.look[1] * 0.05, 0.05, 0, 7); g.fill(); g.restore();
    const lift = s > 0 ? pose.brow * 0.12 : 0; g.strokeStyle = INK; g.lineWidth = 0.075; g.beginPath(); g.moveTo(s * 0.07, -0.15 - lift * 0.5); g.quadraticCurveTo(s * 0.2, -0.26 - lift, s * 0.36, -0.17 - lift); g.stroke();
  }
  g.strokeStyle = INK; g.lineWidth = 0.035; g.beginPath(); g.moveTo(-0.02, 0.0); g.quadraticCurveTo(0.12, 0.13, 0.08, 0.17); g.quadraticCurveTo(0, 0.2, -0.07, 0.16); g.stroke();
  // Mouth under a moustache worth having.
  if (pose.talk > 0.05) path(() => g.ellipse(0, 0.34, 0.1, 0.03 + pose.talk * 0.075, 0, 0, 7), '#5c0f1f', 0.03);
  path(() => { g.moveTo(0, 0.2); g.bezierCurveTo(0.14, 0.15, 0.28, 0.24, 0.38, 0.22); g.bezierCurveTo(0.52, 0.2, 0.56, 0.06, 0.48, 0.02); g.bezierCurveTo(0.68, 0.02, 0.66, 0.32, 0.42, 0.35); g.bezierCurveTo(0.24, 0.38, 0.1, 0.34, 0, 0.27); g.bezierCurveTo(-0.1, 0.34, -0.24, 0.38, -0.42, 0.35); g.bezierCurveTo(-0.66, 0.32, -0.68, 0.02, -0.48, 0.02); g.bezierCurveTo(-0.56, 0.06, -0.52, 0.2, -0.38, 0.22); g.bezierCurveTo(-0.28, 0.24, -0.14, 0.15, 0, 0.2); }, '#0a1f2a', 0.02);
  path(() => { g.moveTo(-0.1, 0.47); g.quadraticCurveTo(0, 0.42, 0.1, 0.47); g.quadraticCurveTo(0.06, 0.72, 0.03, 0.8); g.quadraticCurveTo(-0.05, 0.7, -0.1, 0.47); }, '#0a1f2a', 0.02);
  // The turban: wraps of cloth, a jewel, a feather.
  path(() => { g.moveTo(0.05, -0.62); g.bezierCurveTo(0.02, -1.0, 0.2, -1.28, 0.44, -1.36); g.bezierCurveTo(0.36, -1.05, 0.34, -0.85, 0.12, -0.58); }, cel(0, -1.3, 0.4, -0.6, ['#ff8092', '#e03050', '#8c1230']), 0.04); g.strokeStyle = INK; g.lineWidth = 0.025; g.beginPath(); g.moveTo(0.08, -0.6); g.quadraticCurveTo(0.14, -1.0, 0.4, -1.3); g.stroke();
  path(() => { g.moveTo(-0.52, -0.22); g.bezierCurveTo(-0.76, -0.55, -0.5, -0.92, 0, -0.93); g.bezierCurveTo(0.5, -0.92, 0.76, -0.55, 0.52, -0.22); g.quadraticCurveTo(0, -0.38, -0.52, -0.22); }, cel(-0.5, -0.9, 0.4, -0.2, ['#ffffff', '#f3ead8', '#b9a98c']));
  g.strokeStyle = 'rgba(80,60,40,.65)'; g.lineWidth = 0.03; for (const [a, b, c, d] of [[-0.6, -0.42, 0.1, -0.86], [-0.58, -0.3, 0.38, -0.8], [-0.3, -0.29, 0.58, -0.6], [0.6, -0.44, 0.2, -0.32]]) { g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo((a + c) / 2 + 0.05, (b + d) / 2 + 0.13, c, d); g.stroke(); }
  path(() => g.ellipse(0.03, -0.5, 0.1, 0.13, 0, 0, 7), cel(0, -0.62, 0, -0.38, GOLD), 0.035); path(() => g.ellipse(0.03, -0.5, 0.055, 0.08, 0, 0, 7), '#e03050', 0.02);
  g.restore();
  // Arms: folded over the chest, or one of them up with a watch on it.
  const mix = (a: P, b: P, k: number): P => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)], f = pose.fold, w = pose.watch, sway = Math.sin(t * 2.2) * 0.03;
  const sR: P = [0.92, -1.3], eR = mix([1.5, -1.0 + sway], [0.98, -0.66], f), hR = mix([1.86, -1.72 - sway], [-0.4, -0.82], f);
  limb(sR, eR, 0.27, 0.2); limb(eR, hR, 0.2, 0.13); cuff(eR, hR, 0.66, 0.2); path(() => g.arc(hR[0], hR[1], 0.17, 0, 7), SKIN[1]);
  const sL: P = [-0.92, -1.3], eL = mix(mix([-1.5, -1.0 - sway], [-0.98, -0.7], f), [-1.02, -0.62], w), hL = mix(mix([-1.86, -1.72 + sway], [0.42, -0.98], f), [0.02, -1.28], w);
  limb(sL, eL, 0.27, 0.2); limb(eL, hL, 0.2, 0.13); cuff(eL, hL, 0.5, 0.2);
  if (w > 0.02) { const c = mix(eL, hL, 0.8); g.save(); g.translate(c[0], c[1]); g.rotate(Math.atan2(hL[1] - eL[1], hL[0] - eL[0])); g.scale(w, w); path(() => g.rect(-0.07, -0.2, 0.14, 0.4), '#1a1a20', 0.03); path(() => g.arc(0, 0, 0.165, 0, 7), cel(0, -0.16, 0, 0.16, GOLD), 0.035); path(() => g.arc(0, 0, 0.115, 0, 7), '#fffdf2', 0.02); g.strokeStyle = INK; g.lineWidth = 0.025; g.beginPath(); g.moveTo(0, 0); g.lineTo(0.0, -0.08); g.moveTo(0, 0); g.lineTo(Math.cos(t * 9) * 0.09, Math.sin(t * 9) * 0.09); g.stroke(); g.restore(); }
  path(() => g.arc(hL[0], hL[1], 0.17, 0, 7), SKIN[1]);
  g.strokeStyle = INK; g.lineWidth = 0.025; for (const h of [hR, hL]) { const d = h === hR ? -1 : 1; for (const y of [-0.06, 0.0, 0.06]) { g.beginPath(); g.moveTo(h[0] + d * 0.03, h[1] + y); g.lineTo(h[0] + d * 0.14, h[1] + y * 1.2); g.stroke(); } }
}

export default (): Scene => {
  let smoke: Program, dot = { x: 0, y: 0 }, at = { x: 0, y: 0 }, U = 90, iAt = 0, sink = 0, freed = false;
  const rnd = dice(41), dust = Array.from({ length: 46 }, () => ({ a: rnd() * 6.283, v: 120 + rnd() * 620, k: 1 + rnd() * 2.8, l: 0.5 + rnd() * 0.8 }));

  function bubble(g: CanvasRenderingContext2D, s: Stage, text: string, t0: number, t1: number, t: number, tip: { x: number; y: number }) {
    const a = ease.back(seg(t, t0, t0 + 0.22)), out = seg(t, t1 - 0.12, t1); if (t < t0 || out >= 1) return;
    const wide = s.W >= 760, fs = clamp(s.W * 0.022, 19, 34), lines = wide || text.length < 16 ? [text] : [text.slice(0, text.lastIndexOf(' ', 14)), text.slice(text.lastIndexOf(' ', 14) + 1)]; g.font = `700 ${fs}px ${GROTESK}`;
    const w = Math.max(...lines.map((l) => g.measureText(l).width)) + fs * 1.7, h = lines.length * fs * 1.25 + fs * 1.1, x = wide ? Math.min(tip.x + U * 1.0, s.W - w - 24) : clamp(tip.x - w / 2, 14, s.W - w - 14), y = wide ? tip.y - h * 1.15 : s.name.hero.getBoundingClientRect().top + dot.y + s.name.em * 1.35;
    const tx = wide ? x : clamp(tip.x, x + 40, x + w - 40), ty = wide ? tip.y - h * 0.5 : y; g.save(); g.globalAlpha = 1 - out; g.translate(tx, ty); g.scale(a, a); g.translate(-tx, -ty);
    g.beginPath(); g.roundRect(x, y, w, h, fs * 0.55); g.fillStyle = '#fffbea'; g.strokeStyle = INK; g.lineWidth = 4; g.lineJoin = 'round'; g.stroke(); g.fill();
    g.beginPath(); if (wide) { g.moveTo(x + 3, y + h * 0.36); g.lineTo(x - fs * 0.85, y + h * 0.62); g.lineTo(x + 3, y + h * 0.68); } else { g.moveTo(tx - 13, y + 3); g.lineTo(tx + 3, y - fs * 0.85); g.lineTo(tx + 13, y + 3); } g.fill(); g.stroke(); g.fillRect(wide ? x + 2 : tx - 14, wide ? y + h * 0.34 : y + 2, wide ? 6 : 28, wide ? h * 0.36 : 6);
    const n = Math.floor(seg(t, t0 + 0.1, t0 + 0.1 + text.length * 0.032) * text.length + 0.01); let left = n; g.fillStyle = '#0b2630'; g.textAlign = 'left'; g.textBaseline = 'middle'; lines.forEach((l, i) => { g.fillText(l.slice(0, Math.max(0, left)), x + (w - g.measureText(l).width) / 2, y + h / 2 + (i - (lines.length - 1) / 2) * fs * 1.25 + fs * 0.04); left -= l.length + 1; }); g.restore();
  }

  return {
    length: 7.9,
    build(s) { smoke = s.program(SMOKE); },
    start(s) {
      iAt = Math.max(0, s.name.word.findIndex((l) => /[Iİ]/.test(l.ch))); const c = s.at(s.name.word[iAt]), em = s.name.em, o = s.name.hero.getBoundingClientRect(); dot = { x: c.x, y: c.y - em * 0.47 - o.top };
      // Where the word stands high, it sinks first: he needs the room.
      sink = Math.max(0, s.H * 0.79 - c.y) * (s.W < 760 ? 0 : 1); const room = dot.y + o.top + sink; U = clamp(Math.min(room * 0.225, s.W * 0.2), 44, 160); at = { x: s.W < 760 ? s.W / 2 : clamp(c.x, s.W * 0.3, s.W * 0.6), y: Math.max(U * 3.62, room - U * 0.95) };
    },
    frame(s, t) {
      const g = s.g, em = s.name.em, o = s.name.hero.getBoundingClientRect(), low = sink * ease.io(seg(t, 0, 0.7)), from = { x: dot.x, y: dot.y + o.top + low }; s.wipe(); s.clear();
      const on = ease.io(seg(t, 0, 0.55)) * (1 - ease.io(seg(t, POP - 0.1, POP + 0.35))), rise = 1.75 * ease.out(seg(t, OUT, UP)) * (1 - ease.in(seg(t, BACK, POP - 0.1))), suck = ease.in(seg(t, BACK, POP - 0.1));
      const born = ease.back(seg(t, UP - 0.62, UP + 0.1)), back = seg(t, BACK, POP - 0.12), size = born * (1 - ease.in(back)), hover = Math.sin(t * 1.9) * U * 0.05, x = lerp(at.x, from.x, ease.in(back)) + Math.sin(t * 1.2) * U * 0.06, y = lerp(at.y + hover, from.y, ease.in(back) * 0.98);
      s.fill(smoke, t, { from: [from.x, from.y], to: [at.x, at.y - U * 1.1], on, rise, wide: U * 1.25, suck, band: sink > 0 ? em : 0 });
      // The word below. The İ shivers when somebody is moving about inside it.
      const busy = seg(t, 0.25, OUT) * (1 - seg(t, OUT + 0.3, OUT + 0.7)) + seg(t, BACK, BACK + 0.1) * (1 - seg(t, POP, POP + 0.1));
      if (!freed) s.name.word.forEach((l, i) => { l.o = 0; const c = s.at(l), me = i === iAt ? 1 : 0.18; s.letter(l, c.x + Math.sin(t * 73 + i) * 3 * busy * me, c.y + low + Math.cos(t * 61) * 2 * busy * me, 1, Math.sin(t * 57) * 0.03 * busy * me); });
      // His tail runs down into the dot.
      if (size > 0.02) {
        const r = em * 0.079; g.lineJoin = 'round'; const N = 26, L: P[] = [], Q: P[] = [], len = clamp((from.y - y) / (U * 0.9), 0, 1.6); for (let i = 0; i <= N; i++) { const k = i / N, w = lerp(U * 0.44 * size, r * 0.35, k ** 0.7) + Math.sin(k * 9 - t * 5) * U * 0.03 * (1 - k), cx = lerp(x, from.x, ease.io(k)) + Math.sin(k * 6.3 + t * 2.4) * U * 0.34 * Math.sin(k * Math.PI) * Math.min(1, len), cy = lerp(y + U * 0.1 * size, from.y, k); L.push([cx - w, cy]); Q.unshift([cx + w, cy]); }
        const skin = g.createLinearGradient(x - U * 0.5, 0, x + U * 0.5, 0); skin.addColorStop(0, SKIN[0]); skin.addColorStop(0.28, SKIN[0]); skin.addColorStop(0.34, SKIN[1]); skin.addColorStop(0.7, SKIN[1]); skin.addColorStop(0.75, SKIN[2]); skin.addColorStop(1, SKIN[2]);
        g.beginPath(); for (const [a, b] of [...L, ...Q]) g.lineTo(a, b); g.closePath(); g.fillStyle = skin; g.strokeStyle = INK; g.lineWidth = U * 0.055; g.stroke(); g.fill();
        const watch = ease.io(seg(t, WATCH, WATCH + 0.3)) * (1 - ease.io(seg(t, BACK - 0.35, BACK - 0.05))), hail = 1 - ease.io(seg(t, ASK + 1.1, ASK + 1.5)) + ease.io(seg(t, BACK - 0.2, BACK + 0.05)), speaking = (t > ASK && t < ASK + 1.0) || (t > OVER && t < OVER + 0.5);
        const wait = seg(t, ASK + 1.6, ASK + 1.75) * (1 - seg(t, WATCH, WATCH + 0.1));
        g.save(); g.translate(x, y); g.rotate(back * back * 5); g.scale(U * size * (1 - back * 0.4), U * size * (1 + back * 0.5)); genie(g, t, { fold: 1 - clamp(hail), watch, brow: wait + (t > OVER ? 1 : 0), talk: speaking ? Math.abs(Math.sin(t * 15)) : 0, look: watch > 0.4 && t < OVER - 0.05 ? [-0.4, -0.9 + 1.6] : wait ? [Math.sin((t - ASK) * 5) > 0 ? 0.9 : -0.9, 0] : [0, 0.5], shut: (t * 0.55) % 1 > 0.95 ? 1 : 0 }); g.restore();
      }
      // The dot glows while he is out, and pops when he is home.
      const r = em * 0.079, glow = on * (0.6 + 0.4 * Math.sin(t * 5)), pop = t > POP - 0.1 ? Math.exp(-(t - POP + 0.1) * 6) : 0; if (!freed || pop > 0.05) { g.save(); g.globalAlpha = on; g.fillStyle = '#ffd76a'; g.shadowColor = '#ffb52e'; g.shadowBlur = 30 * glow + 40 * pop; g.beginPath(); g.arc(from.x, from.y, r * (1 + 0.5 * pop), 0, 7); g.fill(); g.restore(); }
      for (const [t0, k] of [[OUT, 1], [POP - 0.1, 1.2]]) if (t > t0) for (const d of dust) { const u = (t - t0) / d.l; if (u > 1) continue; const e = ease.out(u) * d.v * 0.5 * k; g.globalAlpha = 1 - u; g.fillStyle = d.k > 2.4 ? '#8ff0dc' : '#ffd76a'; g.beginPath(); g.arc(from.x + Math.cos(d.a) * e, from.y + Math.sin(d.a) * e * 0.8 + u * u * 90, d.k * (1 - u * 0.5), 0, 7); g.fill(); }
      g.globalAlpha = 1;
      const mouth = { x: x + (s.W >= 760 ? U * 0.35 : 0), y: y - U * 1.85 }; bubble(g, s, 'Dile benden ne dilersen.', ASK, WATCH + 0.35, t, mouth); bubble(g, s, 'Süre doldu.', OVER, BACK + 0.05, t, mouth);
      if (t > POP && !freed) { freed = true; s.name.word.forEach((l, i) => { l.dy += sink; s.name.drop(l, (i - iAt) * 420 + (i === iAt ? 60 : 0), i === iAt ? -760 : -380, (i - iAt) * 220 + 90); }); }
    },
  };
};
