// ACE: three letters are dealt as cards and turn out to be aces. A fourth joins them. So does a
// fifth, which is one more than there are. Then the ending everyone who owned an old PC remembers.
import { GROTESK, MONO, PX, clamp, dice, ease, lerp, seg, type Program, type Scene, type Stage } from '../stage';

const DEAL = 0.35, FLIP = 1.25, FAN = 2.15, FIFTH = 3.05, WIN = 4.35, SWEEP = 7.35;
type Suit = 'spade' | 'heart' | 'club' | 'diamond';
const RED = '#C41E3A', BLACK = '#16141a', RATIO = 1.42;

const FELT = `uniform float on; uniform vec2 at;
void main(){ ${PX}
  vec2 d=(p-at)/vec2(R.x*.62,R.y*.60); float lamp=exp(-dot(d,d)*1.25);
  float weave=h2(floor(p*1.1))*.5+h2(floor(p*vec2(.45,1.7)))*.5; vec3 c=mix(vec3(.012,.030,.028),vec3(.030,.200,.150),lamp)*(.86+.24*weave);
  float ring=abs(length(d*vec2(1.,1.1))-1.02); c+=vec3(.55,.40,.16)*smoothstep(.006,.0,ring)*.35; o=vec4(c*on,on*.97);
}`;

function pip(g: CanvasRenderingContext2D, suit: Suit, x: number, y: number, r: number) {
  g.save(); g.translate(x, y); g.scale(r, r); g.fillStyle = suit === 'heart' || suit === 'diamond' ? RED : BLACK; g.beginPath();
  if (suit === 'diamond') { g.moveTo(0, -1.05); g.quadraticCurveTo(0.3, -0.4, 0.78, 0); g.quadraticCurveTo(0.3, 0.4, 0, 1.05); g.quadraticCurveTo(-0.3, 0.4, -0.78, 0); g.quadraticCurveTo(-0.3, -0.4, 0, -1.05); }
  if (suit === 'heart') { g.moveTo(0, 0.98); g.bezierCurveTo(-0.45, 0.45, -1.0, 0.15, -0.98, -0.38); g.bezierCurveTo(-0.96, -1.0, -0.2, -1.1, 0, -0.48); g.bezierCurveTo(0.2, -1.1, 0.96, -1.0, 0.98, -0.38); g.bezierCurveTo(1.0, 0.15, 0.45, 0.45, 0, 0.98); }
  if (suit === 'spade') { g.moveTo(0, -1.05); g.bezierCurveTo(0.4, -0.5, 1.0, -0.2, 0.96, 0.3); g.bezierCurveTo(0.92, 0.78, 0.3, 0.8, 0.1, 0.42); g.quadraticCurveTo(0.12, 0.8, 0.4, 1.0); g.lineTo(-0.4, 1.0); g.quadraticCurveTo(-0.12, 0.8, -0.1, 0.42); g.bezierCurveTo(-0.3, 0.8, -0.92, 0.78, -0.96, 0.3); g.bezierCurveTo(-1.0, -0.2, -0.4, -0.5, 0, -1.05); }
  if (suit === 'club') { for (const [a, b] of [[0, -0.52], [-0.5, 0.2], [0.5, 0.2]]) { g.moveTo(a + 0.46, b); g.arc(a, b, 0.46, 0, 7); } g.moveTo(-0.14, 0); g.lineTo(0.14, 0); g.quadraticCurveTo(0.12, 0.8, 0.4, 1.0); g.lineTo(-0.4, 1.0); g.quadraticCurveTo(-0.12, 0.8, -0.14, 0); }
  g.fill(); g.restore();
}

export default (): Scene => {
  let felt: Program, w = 150, px = 200, mid = { x: 0, y: 0 }, back: HTMLCanvasElement, aces: HTMLCanvasElement[] = [], deck: HTMLCanvasElement[] = [], letters: HTMLCanvasElement[] = [], from: { x: number; y: number }[] = [], freed = false, wound = 0;
  const trail = document.createElement('canvas'), tg = trail.getContext('2d')!, rnd = dice(17);
  const SUITS: Suit[] = ['spade', 'heart', 'club', 'diamond', 'spade'];

  function blank(paint: (g: CanvasRenderingContext2D) => void) {
    // One unit is the width of a card; the origin is its middle.
    const c = document.createElement('canvas'); c.width = Math.ceil(px * 1.08); c.height = Math.ceil(px * RATIO * 1.06); const g = c.getContext('2d')!; g.translate(c.width / 2, c.height / 2); g.scale(px, px);
    g.beginPath(); g.roundRect(-0.5, -RATIO / 2, 1, RATIO, 0.07); g.fillStyle = '#fbf9f4'; g.fill(); g.strokeStyle = 'rgba(20,14,18,.5)'; g.lineWidth = 0.009; g.stroke(); g.save(); g.clip(); paint(g); g.restore(); return c;
  }
  const corner = (g: CanvasRenderingContext2D, rank: string, suit: Suit) => { for (const k of [0, Math.PI]) { g.save(); g.rotate(k); g.fillStyle = suit === 'heart' || suit === 'diamond' ? RED : BLACK; g.font = `700 0.2px ${GROTESK}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.translate(-0.375, -0.57); g.scale(0.01, 0.01); g.font = `700 19px ${GROTESK}`; g.fillText(rank, 0, 0); g.restore(); pip(g, suit, -0.375, -0.41, 0.062); g.restore(); } };
  const ace = (suit: Suit, grand = false) => blank((g) => {
    corner(g, 'A', suit);
    if (grand) { g.strokeStyle = BLACK; g.lineWidth = 0.008; for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.283; g.beginPath(); g.moveTo(Math.cos(a) * 0.335, Math.sin(a) * 0.4 + 0.0); g.lineTo(Math.cos(a) * (i % 2 ? 0.37 : 0.4), Math.sin(a) * (i % 2 ? 0.44 : 0.475)); g.stroke(); } }
    pip(g, suit, 0, 0, grand ? 0.29 : 0.23);
    if (grand) { g.strokeStyle = '#fbf9f4'; g.lineWidth = 0.012; g.beginPath(); g.moveTo(0, -0.16); g.bezierCurveTo(0.1, -0.03, 0.16, 0.02, 0.15, 0.09); g.moveTo(0, -0.16); g.bezierCurveTo(-0.1, -0.03, -0.16, 0.02, -0.15, 0.09); g.stroke(); }
  });

  function put(g: CanvasRenderingContext2D, face: HTMLCanvasElement, x: number, y: number, turn: number, size = 1, flip = 1, shade = 0.5) {
    const k = w * size; g.save(); g.translate(x, y); g.rotate(turn); g.shadowColor = `rgba(0,0,0,${shade})`; g.shadowBlur = k * 0.12; g.shadowOffsetY = k * 0.05; g.scale(Math.max(0.02, Math.abs(flip)), 1); g.drawImage(face, -k * 0.54, -k * RATIO * 0.53, k * 1.08, k * RATIO * 1.06); g.restore();
  }
  // The winning cascade: each card is thrown and bounces off the bottom until it leaves the screen.
  const runs = Array.from({ length: 15 }, (_, i) => ({ t: WIN + i * 0.17, card: i, dir: i % 2 ? 1 : -1, v: 0.16 + rnd() * 0.3, up: rnd() * 0.5, x: 0, y: 0, vy: 0, on: false, done: false }));

  return {
    length: 8.1,
    build(s) {
      felt = s.program(FELT); w = clamp(Math.min(s.W * 0.25, s.H * 0.235), 84, 210); px = w * Math.min(1.5, s.dpr);
      back = blank((g) => { g.fillStyle = RED; g.beginPath(); g.roundRect(-0.45, -RATIO / 2 + 0.05, 0.9, RATIO - 0.1, 0.045); g.fill(); g.save(); g.clip(); g.strokeStyle = 'rgba(255,255,255,.32)'; g.lineWidth = 0.009; for (let i = -24; i < 24; i++) for (const k of [-1, 1]) { g.beginPath(); g.moveTo(i * 0.075 - 0.9 * k, -0.9); g.lineTo(i * 0.075 + 0.9 * k, 0.9); g.stroke(); } g.restore(); g.strokeStyle = '#fbf9f4'; g.lineWidth = 0.012; g.beginPath(); g.roundRect(-0.41, -RATIO / 2 + 0.09, 0.82, RATIO - 0.18, 0.03); g.stroke(); g.fillStyle = '#fbf9f4'; g.beginPath(); g.arc(0, 0, 0.17, 0, 7); g.fill(); pip(g, 'spade', 0, 0, 0.1); });
      aces = [ace('spade', true), ace('heart'), ace('club'), ace('diamond'), ace('spade', true)];
      const rank = ['K', 'Q', 'J', '10', '9', '8', '7', '6', '5', '4'];
      deck = [...aces, ...rank.map((r, i) => blank((g) => { const su = SUITS[(i * 3 + 1) % 4]; corner(g, r, su); pip(g, su, 0, 0, 0.12); g.save(); g.translate(0, -0.33); pip(g, su, 0, 0, 0.12); g.restore(); g.save(); g.rotate(Math.PI); g.translate(0, -0.33); pip(g, su, 0, 0, 0.12); g.restore(); }))];
      const k = Math.min(1.25, s.dpr); trail.width = Math.round(s.W * k); trail.height = Math.round(s.H * k); tg.setTransform(k, 0, 0, k, 0, 0);
    },
    start(s) {
      const b = s.box(); mid = { x: s.W / 2, y: clamp(b.y, s.H * 0.36, s.H * 0.5) }; from = s.name.word.map((l) => s.at(l));
      letters = s.name.word.map((l) => blank((g) => { g.save(); g.scale(0.01, 0.01); g.fillStyle = l.el.closest('.ln-2') ? RED : BLACK; g.font = `700 88px ${GROTESK}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(l.ch, 0, 6); g.restore(); }));
      s.name.word.forEach((l) => { l.o = 0; });
    },
    frame(s, t) {
      const g = s.g, em = s.name.em, n = s.name.word.length; s.wipe(); s.clear();
      const on = ease.io(seg(t, 0, 0.45)) * (1 - ease.io(seg(t, SWEEP + 0.05, SWEEP + 0.5))); s.fill(felt, t, { on, at: [mid.x, mid.y + s.H * 0.06] });
      const fan = ease.io(seg(t, FAN, FAN + 0.55)), gone = (i: number) => runs.some((r) => r.card === i && t >= r.t), five = ease.out(seg(t, FIFTH, FIFTH + 0.75)), tidy = ease.io(seg(t, FIFTH + 0.1, FIFTH + 0.6));
      const place = (i: number) => { const many = lerp(4, 5, tidy), k = i - (many - 1) / 2, a = k * lerp(0.2, 0.18, tidy); return { x: mid.x + Math.sin(a) * w * 3.1, y: mid.y + (1 - Math.cos(a)) * w * 3.1, r: a }; };

      if (t < SWEEP) {
        // Cards slide in under the letters; the letters print themselves on; then the cards turn.
        for (let i = 0; i < 4; i++) {
          if (gone(i)) continue; const f = place(i), t0 = DEAL + i * 0.13, u = ease.out(seg(t, t0, t0 + 0.42)), row = Math.min(w * 1.16, s.W * 0.3);
          if (i === 3) { const q = ease.out(seg(t, FAN - 0.05, FAN + 0.5)); if (q > 0) put(g, aces[3], lerp(s.W + w, f.x, q), lerp(mid.y - w, f.y, q), lerp(2.2, f.r, q)); continue; }
          const sx = mid.x + (i - (n - 1) / 2) * row, x = lerp(lerp(s.W * 0.5 + (i - 1) * 60, sx, u), f.x, fan), y = lerp(lerp(s.H + w * 1.4, mid.y, u), f.y, fan), r = lerp(lerp(1.4 - i * 0.7, [-0.05, 0.03, -0.02][i] ?? 0, u), f.r, fan);
          const v = seg(t, FLIP + i * 0.2, FLIP + i * 0.2 + 0.36), c = Math.cos(v * Math.PI), lift = Math.sin(v * Math.PI);
          if (t > t0) put(g, v < 0.5 ? letters[i] ?? back : aces[i], x, y - lift * w * 0.22, r, 1 + lift * 0.08, c, 0.5 - lift * 0.2);
        }
        s.name.word.forEach((l, i) => { const t0 = DEAL + i * 0.13 + 0.12, u = ease.io(seg(t, t0, t0 + 0.34)); if (u >= 1) return; const row = Math.min(w * 1.16, s.W * 0.3); g.globalAlpha = 1 - ease.in(u); s.letter(l, lerp(from[i].x, mid.x + (i - (n - 1) / 2) * row, u), lerp(from[i].y, mid.y, u), lerp(1, (w * 0.88) / em, u)); g.globalAlpha = 1; });
        // One that should not exist, pushed in from the side, slowly, hoping nobody looks.
        if (t > FIFTH && !gone(4)) { const f = place(4), creep = five + Math.sin(t * 20) * 0.004 * (1 - five); put(g, aces[4], lerp(s.W + w * 0.8, f.x, creep), lerp(f.y + w * 0.5, f.y, five), lerp(0.7, f.r, five)); }
        const say = 'Five aces. Lucky deck.', fs = clamp(s.W * 0.02, 16, 28), a = seg(t, FIFTH + 0.75, FIFTH + 0.95) * (1 - seg(t, WIN + 0.3, WIN + 0.5)); if (a > 0) { g.globalAlpha = a; g.fillStyle = '#fff'; g.font = `500 ${fs}px ${MONO}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(say, mid.x, mid.y + w * RATIO * 0.5 + w * 0.72); g.globalAlpha = 1; }
      }
      // Fixed small steps, so the trails look the same on every screen.
      while (wound < Math.min(t, SWEEP)) {
        wound = Math.max(wound, WIN - 0.01) + 1 / 75;
        for (const r of runs) {
          if (wound < r.t || r.done) continue; if (!r.on) { const f = r.card < 5 ? place(r.card) : { x: mid.x, y: mid.y }; r.on = true; r.x = f.x; r.y = f.y; r.vy = -r.up * s.H * 0.9; }
          r.vy += s.H * 3.1 / 75; r.x += r.dir * r.v * Math.max(s.W, 700) / 75 * 1.5; r.y += r.vy / 75; const floor = s.H - w * 0.8 * RATIO / 2; if (r.y > floor) { r.y = floor; r.vy *= -0.8; }
          if (r.x < -w || r.x > s.W + w) { r.done = true; continue; }
          const k = w * 0.8; tg.drawImage(deck[r.card], r.x - k * 0.54, r.y - k * RATIO * 0.53, k * 1.08, k * RATIO * 1.06);
        }
      }
      if (t > WIN) {
        // At the end the whole table is swept off to the bottom.
        const q = ease.in(seg(t, SWEEP, SWEEP + 0.5)); if (q < 1) { g.save(); g.translate(0, q * s.H * 1.1); g.globalAlpha = 1 - q * 0.4; g.drawImage(trail, 0, 0, s.W, s.H); g.restore(); }
      }
      if (t > SWEEP + 0.12 && !freed) { freed = true; const o = s.name.hero.getBoundingClientRect(); s.name.word.forEach((l, i) => { l.dx = mid.x + (i - (n - 1) / 2) * em * 0.8 - o.left - l.hx; l.dy = mid.y - o.top - l.hy; s.name.drop(l, (i - 1) * 220, -420 - i * 60, (i - 1) * 160 + 60); }); }

    },
  };
};
