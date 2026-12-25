// ELMA ("apple"): a keynote. The speaker is an apple in a black turtleneck, cut from paper, whose
// head comes apart at the mouth when he talks. He came for the word. He eats it.
import { GROTESK, PX, clamp, dice, ease, lerp, seg, type Program, type Scene, type Stage } from '../stage';

const IN = 1.15, BITE = 0.46, HOP = 0.34;

const ROOM = `uniform vec2 spot; uniform float dark, wide, screen;
void main(){ ${PX}
  float beam=length((p-spot)/vec2(wide,wide*.62)), pool=exp(-beam*beam*1.5);
  vec2 g=(p-vec2(R.x*.5,R.y*.30))/vec2(R.x*.75,R.y*.62); float wash=exp(-dot(g,g)*1.6)*screen;
  vec3 c=vec3(.035,.045,.075)*wash*2.4+vec3(.95,.93,.88)*pool*.085*dark; c+=(h2(p)-.5)*.012*dark;
  o=vec4(c*dark, dark*(.93-.30*pool));
}`;

// The outline of an apple, in units of its half width. y grows downwards.
function outline(g: CanvasRenderingContext2D) {
  g.beginPath(); g.moveTo(0, -0.74);
  g.bezierCurveTo(0.2, -0.98, 0.74, -1.02, 0.93, -0.55); g.bezierCurveTo(1.1, -0.1, 0.92, 0.52, 0.56, 0.86);
  g.bezierCurveTo(0.38, 1.03, 0.18, 0.99, 0, 0.92); g.bezierCurveTo(-0.18, 0.99, -0.38, 1.03, -0.56, 0.86);
  g.bezierCurveTo(-0.92, 0.52, -1.1, -0.1, -0.93, -0.55); g.bezierCurveTo(-0.74, -1.02, -0.2, -0.98, 0, -0.74); g.closePath();
}
const CUT = 0.24, HALF = 0.985; // where the mouth is, and how wide the apple is there

/** The whole head once, then cut in two with scissors: each half keeps a white paper edge. */
function heads(px: number) {
  const size = px * 2.6, make = () => { const c = document.createElement('canvas'); c.width = c.height = Math.ceil(size); const g = c.getContext('2d')!; g.translate(size / 2, size / 2); g.scale(px, px); return [c, g] as const; };
  const rnd = dice(5), [skin, g] = make();
  outline(g); g.save(); g.clip();
  const base = g.createRadialGradient(-0.34, -0.36, 0.05, 0, 0.05, 1.35);
  base.addColorStop(0, '#f2574a'); base.addColorStop(0.35, '#d3202c'); base.addColorStop(0.72, '#a30f22'); base.addColorStop(1, '#5e0616'); g.fillStyle = base; g.fillRect(-1.3, -1.3, 2.6, 2.6);
  // Streaks run from the stem to the bottom, the way they do on a real one.
  for (let i = 0; i < 260; i++) {
    const a = (rnd() * 2 - 1) * 1.02, w = 0.004 + rnd() * 0.013, y0 = -0.8 + rnd() * 0.75, y1 = y0 + 0.25 + rnd() * 0.75, at = (y: number) => a * Math.sqrt(Math.max(0, 1 - ((y - 0.02) / 1.06) ** 2)) * 0.99;
    g.strokeStyle = rnd() < 0.62 ? `rgba(255,${150 + rnd() * 70},90,${0.05 + rnd() * 0.12})` : `rgba(70,0,14,${0.06 + rnd() * 0.12})`; g.lineWidth = w; g.beginPath(); g.moveTo(at(y0), y0); g.quadraticCurveTo(at((y0 + y1) / 2) * 1.02, (y0 + y1) / 2, at(y1), y1); g.stroke();
  }
  for (let i = 0; i < 170; i++) { g.fillStyle = `rgba(255,226,170,${0.2 + rnd() * 0.42})`; g.beginPath(); g.arc((rnd() * 2 - 1) * 0.95, -0.85 + rnd() * 1.75, 0.004 + rnd() * 0.007, 0, 7); g.fill(); }
  const dip = g.createRadialGradient(0, -0.84, 0.02, 0, -0.8, 0.46); dip.addColorStop(0, 'rgba(60,34,6,.95)'); dip.addColorStop(0.35, 'rgba(150,120,30,.5)'); dip.addColorStop(1, 'rgba(180,140,40,0)'); g.fillStyle = dip; g.fillRect(-1, -1.2, 2, 1);
  const lit = g.createRadialGradient(-0.5, -0.5, 0, -0.5, -0.5, 0.42); lit.addColorStop(0, 'rgba(255,255,255,.72)'); lit.addColorStop(0.3, 'rgba(255,255,255,.2)'); lit.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = lit; g.fillRect(-1, -1, 1, 1);
  const rim = g.createRadialGradient(0.1, 0, 0.86, 0, 0, 1.12); rim.addColorStop(0, 'rgba(40,0,10,0)'); rim.addColorStop(1, 'rgba(40,0,10,.6)'); g.fillStyle = rim; g.fillRect(-1.2, -1.2, 2.4, 2.4);
  // Three days of grey stubble, on the jaw and over the lip.
  const shade = g.createRadialGradient(0, 0.5, 0.1, 0, 0.42, 0.82); shade.addColorStop(0, 'rgba(58,46,50,.5)'); shade.addColorStop(0.75, 'rgba(58,46,50,.34)'); shade.addColorStop(1, 'rgba(58,46,50,0)'); g.fillStyle = shade; g.fillRect(-1, 0.1, 2, 1);
  for (let i = 0; i < 1500; i++) {
    const x = (rnd() * 2 - 1) * 0.86, y = 0.1 + rnd() * 0.86, lip = Math.abs(x) < 0.34 && y < 0.24, jaw = y > 0.26 && (x * x) / 0.72 + ((y - 0.34) / 0.62) ** 2 < 1 - rnd() * 0.25;
    if (!lip && !jaw) continue;
    g.strokeStyle = `rgba(${rnd() < 0.45 ? '188,182,180' : '46,36,40'},${0.3 + rnd() * 0.4})`; g.lineWidth = 0.006; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 0.02 + x * 0.01, y + 0.019); g.stroke();
  }
  g.restore();
  const cut = (up: boolean) => {
    const [c, k] = make();
    k.save(); k.beginPath();
    if (up) k.rect(-1.3, -1.3, 2.6, 1.3 + CUT); else k.rect(-1.3, CUT, 2.6, 1.3);
    k.clip(); outline(k); k.lineWidth = 0.085; k.lineJoin = 'round'; k.strokeStyle = '#f4f0e8'; k.stroke(); k.setTransform(1, 0, 0, 1, 0, 0); k.drawImage(skin, 0, 0); k.restore();
    k.strokeStyle = '#f4f0e8'; k.lineWidth = 0.035; k.beginPath(); k.moveTo(-HALF - 0.03, CUT); k.lineTo(HALF + 0.03, CUT); k.stroke();
    return c;
  };
  return { up: cut(true), down: cut(false) };
}

export default (): Scene => {
  let room: Program, head: ReturnType<typeof heads>, R = 120, base = 0, floor = 0, eaten = 0, xs: number[] = [], from: { dx: number; dy: number }[] = [], dropped = 0;
  const rnd = dice(23), crumbs: { x: number; y: number; vx: number; vy: number; r: number; k: number; t: number }[] = [];
  let n = 4, FULL = 0, GULP = 0, BYE = 0, UP = 0, x0 = 0;

  /** One paper man. x, y: the middle of the head. */
  function man(g: CanvasRenderingContext2D, t: number, x: number, y: number, open: number, tilt: number, bulge: number, step: number, look: number, shut: number) {
    const size = 2.6 * R;
    g.save(); g.translate(x, y); g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = R * 0.14; g.shadowOffsetY = R * 0.06; g.shadowOffsetX = R * 0.03;
    // Legs, body, arms: flat shapes with a paper edge.
    const piece = (fill: string, path: () => void) => { g.lineJoin = 'round'; g.beginPath(); path(); g.strokeStyle = '#f4f0e8'; g.lineWidth = R * 0.075; g.stroke(); g.save(); g.shadowColor = 'transparent'; g.fillStyle = fill; g.fill(); g.restore(); };
    for (const s of [-1, 1]) { const lift = Math.max(0, Math.sin(step + (s > 0 ? Math.PI : 0))) * R * 0.14;
      piece('#3c5f8f', () => g.roundRect(s * R * 0.2 - R * 0.16, R * 1.55, R * 0.32, R * 0.62 - lift, R * 0.05));
      piece('#d9d7d2', () => g.roundRect(s * R * 0.2 - R * 0.2 + R * 0.06, R * 2.08 - lift, R * 0.46, R * 0.17, R * 0.08)); }
    piece('#131316', () => { g.moveTo(-R * 0.34, R * 0.8); g.lineTo(R * 0.34, R * 0.8); g.quadraticCurveTo(R * 0.56, R * 0.98, R * 0.52, R * 1.72); g.lineTo(-R * 0.52, R * 1.72); g.quadraticCurveTo(-R * 0.56, R * 0.98, -R * 0.34, R * 0.8); });
    for (const s of [-1, 1]) { g.save(); g.translate(s * R * 0.44, R * 1.04); g.rotate(-s * (0.28 + 0.5 * open + 0.16 * Math.sin(step + s)));
      piece('#f0c9a4', () => g.arc(0, R * 0.6, R * 0.105, 0, 7)); piece('#1b1b1f', () => g.roundRect(-R * 0.12, -R * 0.08, R * 0.24, R * 0.62, R * 0.11)); g.restore(); }
    // The lower half stays; behind the teeth line the apple is white inside.
    g.shadowColor = 'rgba(0,0,0,.55)'; g.save(); g.scale(1 + bulge * 0.16, 1 + bulge * 0.05); g.drawImage(head.down, -size / 2, -size / 2, size, size); g.shadowColor = 'transparent';
    const gap = open * R * 0.86;
    if (open > 0.02) {
      const ry = R * 0.115 * Math.min(1, open * 2.4); g.fillStyle = '#f4f0e8'; g.beginPath(); g.ellipse(0, CUT * R, HALF * R * 1.03, ry * 1.25, 0, 0, 7); g.fill();
      const f = g.createRadialGradient(0, CUT * R, 0, 0, CUT * R, R); f.addColorStop(0, '#e9d59a'); f.addColorStop(0.75, '#fbf0c8'); f.addColorStop(1, '#f3dca0'); g.fillStyle = f; g.beginPath(); g.ellipse(0, CUT * R, HALF * R * 0.96, ry, 0, 0, 7); g.fill();
      g.fillStyle = '#4a2413'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * R * 0.13, CUT * R, R * 0.055, ry * 0.32, s * 0.2, 0, 7); g.fill(); }
    }
    g.restore();
    g.shadowColor = 'rgba(0,0,0,.5)'; piece('#1c1c21', () => g.roundRect(-R * 0.4, R * 0.83, R * 0.8, R * 0.2, R * 0.09)); g.shadowColor = 'transparent';
    g.strokeStyle = 'rgba(255,255,255,.13)'; g.lineWidth = R * 0.013; for (let c = -6; c <= 6; c++) { g.beginPath(); g.moveTo(c * R * 0.056, R * 0.86); g.lineTo(c * R * 0.056, R * 1.0); g.stroke(); }
    // The upper half: it lifts off and tips back.
    g.save(); g.translate(0, -gap); g.translate(-R * 0.5, CUT * R); g.rotate(tilt); g.translate(R * 0.5, -CUT * R); g.scale(1 + bulge * 0.05, 1);
    g.shadowColor = 'rgba(0,0,0,.5)';
    piece('#5b3a1d', () => { g.moveTo(-R * 0.045, -R * 0.72); g.quadraticCurveTo(-R * 0.02, -R * 1.0, R * 0.1, -R * 1.17); g.lineTo(R * 0.17, -R * 1.12); g.quadraticCurveTo(R * 0.06, -R * 0.96, R * 0.045, -R * 0.72); });
    g.save(); g.translate(R * 0.1, -R * 0.98); g.rotate(-0.12 + Math.sin(t * 9) * 0.05 + tilt * 0.8);
    piece('#4f8f36', () => { g.moveTo(0, 0); g.quadraticCurveTo(R * 0.22, -R * 0.34, R * 0.68, -R * 0.2); g.quadraticCurveTo(R * 0.44, R * 0.12, 0, 0); });
    g.shadowColor = 'transparent'; g.strokeStyle = '#8fc46b'; g.lineWidth = R * 0.016; g.beginPath(); g.moveTo(R * 0.05, -R * 0.02); g.quadraticCurveTo(R * 0.3, -R * 0.14, R * 0.58, -R * 0.18); g.stroke(); g.restore();
    g.shadowColor = 'rgba(0,0,0,.5)'; g.drawImage(head.up, -size / 2, -size / 2, size, size); g.shadowColor = 'transparent';
    // Beady eyes behind round wire glasses.
    for (const s of [-1, 1]) {
      const ex = s * R * 0.3, ey = -R * 0.2; g.fillStyle = 'rgba(255,255,255,.93)'; g.beginPath(); g.ellipse(ex, ey, R * 0.17, R * 0.185, 0, 0, 7); g.fill();
      g.fillStyle = '#17120f'; g.beginPath(); g.arc(ex + look * R * 0.07, ey + R * 0.03, R * 0.055, 0, 7); g.fill();
      if (shut > 0.02) { g.save(); g.beginPath(); g.ellipse(ex, ey, R * 0.18, R * 0.195, 0, 0, 7); g.clip(); g.fillStyle = '#b3182a'; g.fillRect(ex - R * 0.2, ey - R * 0.2, R * 0.4, R * 0.4 * shut); g.restore(); }
      g.strokeStyle = '#d8dadd'; g.lineWidth = R * 0.032; g.beginPath(); g.arc(ex, ey, R * 0.235, 0, 7); g.stroke(); g.strokeStyle = 'rgba(20,20,24,.6)'; g.lineWidth = R * 0.01; g.beginPath(); g.arc(ex, ey, R * 0.216, 0, 7); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = R * 0.022; g.beginPath(); g.arc(ex, ey, R * 0.18, 3.5, 4.3); g.stroke();
      g.strokeStyle = '#6d6662'; g.lineWidth = R * 0.05; g.lineCap = 'round'; g.beginPath(); g.moveTo(ex - R * 0.14, ey - R * 0.33 - (s < 0 ? 0 : R * 0.05)); g.quadraticCurveTo(ex, ey - R * 0.4 - open * R * 0.05, ex + R * 0.14, ey - R * 0.33 - (s < 0 ? R * 0.05 : 0)); g.stroke();
    }
    g.strokeStyle = '#d8dadd'; g.lineWidth = R * 0.03; g.beginPath(); g.arc(0, -R * 0.2, R * 0.075, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
    g.restore(); g.restore();
  }

  return {
    length: 9.6,
    build(s) { room = s.program(ROOM); R = clamp(Math.min(s.W * 0.2, s.H * 0.155), 62, 170); head = heads(R * Math.min(2, s.dpr)); },
    start(s) {
      const b = s.box(); n = s.name.word.length; base = b.y - CUT * R + b.em * 0.05; floor = s.H;
      xs = s.name.word.map((l) => s.at(l).x); from = s.name.word.map((l) => ({ dx: l.dx, dy: l.dy }));
      x0 = -R * 1.6;
      FULL = IN + 0.55 + n * BITE; GULP = FULL + 0.95; BYE = GULP + 0.75; UP = BYE + 1.05; this.length = UP + n * 0.13 + 0.85;
    },
    frame(s, t, dt) {
      const g = s.g, em = s.name.em, o = s.name.hero.getBoundingClientRect(); s.wipe(); s.clear();
      // He hops in from the left, one hop per letter once he is eating.
      const k = (t - IN - 0.3) / BITE, i = Math.floor(k), u = clamp(k - i), stop = (j: number) => (j < 0 ? xs[0] - R * 1.5 : xs[Math.min(n - 1, j)] - R * 0.12);
      let x: number, open = 0, y = base, tilt = 0, step = 0;
      if (k < 0) { const q = seg(t, 0.55, IN + 0.12); x = lerp(x0, stop(-1), q); y -= Math.abs(Math.sin(((t - 0.55) / HOP) * Math.PI)) * R * 0.22 * (q < 1 ? 1 : 0); step = q < 1 ? t * 18 : 0; open = 0.5 * Math.abs(Math.sin(((t - 0.55) / HOP) * Math.PI)) * (q < 1 ? 1 : 0) + seg(t, IN + 0.12, IN + 0.3); }
      else if (i < n) { const m = ease.io(clamp(u / 0.5)); x = lerp(stop(i - 1), stop(i), m); y -= Math.sin(clamp(u / 0.5) * Math.PI) * R * 0.16; step = t * 20; open = u < 0.5 ? 1 : (1 - ease.in(seg(u, 0.5, 0.68))) + ease.io(seg(u, 0.84, 1)) * (i < n - 1 ? 1 : 0); }
      else { x = stop(n - 1); }
      // Chewing, a swallow, and one small burp with the lid up.
      const full = clamp((k - 0.6) / n), chew = t > FULL && t < GULP - 0.12 ? Math.abs(Math.sin((t - FULL) * 15)) : 0, gulp = seg(t, GULP - 0.12, GULP + 0.12), burp = Math.sin(seg(t, GULP + 0.3, GULP + 0.62) * Math.PI);
      open = Math.max(open, chew * 0.1, burp * 0.62); tilt = -0.2 * open - 0.12 * burp;
      let bulge = ease.out(full) * (1 - ease.io(gulp)) * (1 + chew * 0.12); y += Math.sin(gulp * Math.PI) * R * 0.1; if (k < 0) bulge = 0;
      // Down through the floor like a stage lift.
      const down = ease.in(seg(t, BYE, BYE + 0.62)); y += down * (floor - base + R * 1.6); y -= Math.sin(seg(t, BYE - 0.16, BYE) * Math.PI) * R * 0.07;
      const lights = ease.io(seg(t, 0, 0.5)) * (1 - ease.io(seg(t, UP - 0.1, UP + 0.5)));
      s.fill(room, t, { spot: [t < 0.5 ? xs[0] : lerp((xs[0] + xs[n - 1]) / 2, x, 0.55), base + R * 0.7], dark: lights, wide: Math.max(R * 4.4, (xs[n - 1] - xs[0]) * 0.75), screen: 1 });

      // The promise, on the big screen behind him.
      const say = 'Bir şey daha…', size = clamp(s.W * 0.05, 24, 62), shown = Math.floor(seg(t, 0.3, 0.95) * say.length + 0.001), a = seg(t, 0.3, 0.4) * (1 - seg(t, BYE, BYE + 0.4));
      g.globalAlpha = a; g.font = `500 ${size}px ${GROTESK}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
      const ty = Math.max(size * 1.4 + 56, base - R * 2.55); g.fillText(say.slice(0, shown), (s.W - g.measureText(say).width) / 2, ty); g.globalAlpha = 1;

      // The letters: waiting, snapped up between the halves, and later thrown back up from under the floor.
      let inside = -1;
      s.name.word.forEach((l, j) => {
        const bite = IN + 0.3 + (j + 0.62) * BITE;
        if (t < bite) { l.o = 0; const fear = seg(t, bite - BITE * 1.6, bite - BITE * 0.5), near = seg(t, bite - BITE * 0.42, bite); if (near > 0) inside = j; const jit = Math.sin(t * 60 + j * 2) * 2.4 * fear; l.dx = from[j].dx + jit; l.dy = from[j].dy; const c = s.at(l); if (j !== inside) s.letter(l, c.x, c.y); }
        else if (t < UP + j * 0.13) { l.o = 0;
          if (eaten === j) { eaten++; for (let q = 0; q < 15; q++) { const v = 160 + rnd() * 520, an = -Math.PI * rnd(); crumbs.push({ x: xs[j] + (rnd() - 0.5) * em * 0.5, y: base + CUT * R, vx: Math.cos(an) * v, vy: Math.sin(an) * v, r: rnd() * 6, k: em * (0.018 + rnd() * 0.05), t }); } } }
        else if (dropped === j) { dropped++; l.dx = s.W / 2 + (j - (n - 1) / 2) * R * 0.5 - o.left - l.hx; l.dy = Math.min(s.H, o.bottom) - o.top - l.hy + em * 0.1; s.name.drop(l, (j - (n - 1) / 2) * 210 + 40, -Math.min(1750, 1120 + s.H * 0.5), (j % 2 ? 1 : -1) * (260 + j * 40)); }
      });
      if (t > 0.5 && t < BYE + 0.7) {
        const blink = Math.max((t * 0.7) % 1 > 0.95 ? 1 : 0, gulp > 0 && gulp < 1 ? 1 : 0, burp > 0.1 ? 0.45 : 0);
        man(g, t, x, y, open, tilt, bulge, step, k < 0 || i < n - 1 ? 0.6 : t > GULP ? 0 : 0.2, blink);
        // The letter between his halves is in front of the apple's flesh and behind nothing.
        if (inside >= 0) { const l = s.name.word[inside], c = s.at(l), bite = IN + 0.3 + (inside + 0.62) * BITE, q = 1 - 0.35 * seg(t, bite - 0.08, bite); s.letter(l, lerp(c.x, x, 0.25), c.y - R * 0.04, q); }
      }
      for (const c of crumbs) { const q = (t - c.t) / 1.5; if (q > 1) continue; c.vy += 1900 * dt; c.x += c.vx * dt; c.y += c.vy * dt; g.save(); g.globalAlpha = 1 - q ** 4; g.translate(c.x, c.y); g.rotate(c.r + q * 9); g.fillStyle = c.r > 3 ? '#fff' : '#E03050'; g.beginPath(); g.moveTo(-c.k, -c.k * 0.5); g.lineTo(c.k, -c.k * 0.7); g.lineTo(c.k * 0.4, c.k); g.fill(); g.restore(); }
      // Something rumbles below before the word comes back; one leaf floats down after.
      if (t > BYE + 0.5) { const q = t - BYE - 0.5, fall = Math.min(1, q / 1.7); g.save(); g.globalAlpha = 1 - seg(q, 1.5, 1.9); g.translate(x + Math.sin(q * 3.4) * R * 0.55, lerp(base - R * 0.6, floor - R * 0.2, fall)); g.rotate(Math.cos(q * 3.4) * 0.7); g.scale(1, 0.55 + 0.4 * Math.sin(q * 5)); g.fillStyle = '#4f8f36'; g.strokeStyle = '#f4f0e8'; g.lineWidth = R * 0.03; g.beginPath(); g.moveTo(-R * 0.32, 0); g.quadraticCurveTo(-R * 0.05, -R * 0.3, R * 0.36, -R * 0.1); g.quadraticCurveTo(R * 0.1, R * 0.22, -R * 0.32, 0); g.stroke(); g.fill(); g.restore(); }
      const rum = seg(t, UP - 0.45, UP) * (1 - seg(t, UP, UP + 0.35)); s.top.style.transform = rum > 0 ? `translateY(${(Math.sin(t * 70) * 4 * rum).toFixed(1)}px)` : '';
    },
  };
};
