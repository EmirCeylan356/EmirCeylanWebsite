// MİLYAR ("billion"): the counter runs to a billion dollars and the money comes down, first a few
// coins, then all of it. The heap grows until the floor gives way. Coins and notes are rendered
// (scripts/word-art/coin.py, note.py); where they fly and how they pile up is worked out here.
import { cell, sheet } from '../art';
import { GROTESK, PX, clamp, dice, ease, lerp, seg, type Program, type Scene } from '../stage';

const TOP = 3.1, GONE = 5.7, FULL = '1,000,000,000', STEP = 7;

const GOLD = `uniform float on, heat; uniform vec2 at;
void main(){ ${PX}
  float fall=smoothstep(R.y*1.05,R.y*.1,p.y); vec2 d=(p-at)/vec2(R.x*.62,R.y*.5); float glow=exp(-dot(d,d)*1.5);
  float a=atan(p.x-at.x,p.y-at.y+R.y*.9); float rays=pow(noise(vec2(a*16.,T*.35)),2.)*fall;
  vec3 c=vec3(1.,.70,.20)*(glow*.20+rays*.13)*heat; c+=(h2(p)-.5)*.012;
  // Dust in the light.
  vec2 g=vec2(p.x+sin(p.y*.01+T)*14.,p.y-T*46.)/34.; vec2 id=floor(g); c+=vec3(1.,.8,.42)*smoothstep(.07,.01,length(fract(g)-.2-.6*h22(id)))*step(.72,h2(id))*(.4+.6*sin(T*5.+h2(id)*50.))*heat*.55*glow;
  o=vec4(max(c,0.)*on,on*.90);
}`;

/** A coin or a note. `z` is how near it is: 0 far away, 1 on the page, 2 right in front of the glass. */
interface Money { note: boolean; z: number; x: number; y: number; vx: number; vy: number; a: number; va: number; ph: number; vp: number; r: number; rest: boolean; side: number }

export default (): Scene => {
  let gold: Program, coins: ImageBitmap | null = null, notes: ImageBitmap | null = null, dim: HTMLCanvasElement[] = [], R = 26, heap: Float32Array, size = 90, y0 = 0, made = 0, freed = false, glyph: number[] = [], unit = 0, W = 0;
  const all: Money[] = [], rnd = dice(8);

  /** The same sheet out of focus: made small, so it is soft when drawn large. */
  function blur(s: ImageBitmap, k: number) { const c = document.createElement('canvas'); c.width = Math.round(s.width * k); c.height = Math.round(s.height * k); const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, c.width, c.height); return c; }
  function draw(g: CanvasRenderingContext2D, m: Money) {
    const i = ((Math.floor(m.ph) % 24) + 24) % 24, w = m.r * (m.note ? 5.2 : 2.12); g.save(); g.translate(m.x, m.y); g.rotate(m.a);
    if (m.z > 1.5) { const c = dim[m.note ? 1 : 0], q = c && c.width / 6, h = c && c.height / 4; if (c) g.drawImage(c, (i % 6) * q, Math.floor(i / 6) * h, q, h, -w / 2, (-w * h) / q / 2, w, (w * h) / q); }
    else if (m.note) cell(g, notes, i, 6, 256, 222, w); else cell(g, coins, i, 6, 160, 160, w);
    g.restore();
  }
  function make(z: number, burst: boolean) {
    const note = rnd() < (z > 1.5 ? 0.35 : 0.42), r = R * (0.82 + rnd() * 0.36) * (z < 0.5 ? 0.5 : z > 1.5 ? (W < 600 ? 2.2 : 3.2) : 1), fast = z > 1.5 ? 1.9 : z < 0.5 ? 0.6 : 1;
    all.push({ note, z, x: W * (z > 1.5 ? (rnd() < 0.5 ? 0 : 0.82) + rnd() * 0.18 : 0.02 + rnd() * 0.96), y: -r * 3 - rnd() * (burst ? 620 : 260), vx: (rnd() - 0.5) * 150, vy: (note ? 190 : 430 + rnd() * 420) * fast, a: (rnd() - 0.5) * 1.2, va: (rnd() - 0.5) * 3, ph: rnd() * 24, vp: (note ? 15 + rnd() * 14 : 24 + rnd() * 34) * (rnd() < 0.5 ? -1 : 1), r, rest: false, side: rnd() });
  }

  return {
    length: 7.2,
    build(s) { gold = s.program(GOLD); W = s.W; R = clamp(Math.min(s.W, s.H) * 0.042, 17, 34); heap = new Float32Array(Math.ceil(s.W / STEP) + 2); },
    async load() { [coins, notes] = await Promise.all([sheet('coin'), sheet('note')]); if (coins && notes) dim = [blur(coins, 0.2), blur(notes, 0.2)]; },
    start(s) {
      const g = s.g; g.font = `700 100px ${GROTESK}`; const n = g.measureText('0').width, w = n * 10 + g.measureText('.').width * 3 + g.measureText('$').width + 12; size = Math.min((s.W * (s.W < 600 ? 0.86 : 0.88) * 100) / w, s.H * 0.2, 170);
      unit = (n / 100) * size; glyph = [...FULL].map((c) => (c === ',' ? unit * 0.42 : unit)); const b = s.box(); y0 = b.y - b.em * 0.62 - size * 0.42; if (y0 < 74 + size * 0.5) y0 = b.y + b.em * 0.6 + size * 0.6;
    },
    frame(s, t, dt) {
      const g = s.g, em = s.name.em, b = s.box(); s.wipe(); s.clear();
      const on = ease.io(seg(t, 0, 0.5)) * (1 - ease.io(seg(t, 6.2, 6.8))), u = seg(t, 0.35, TOP), value = Math.min(1e9, Math.floor(10 ** (u * 9))), top = t >= TOP, end = 1 - seg(t, 6.95, 7.2), lamp = 1 - 0.85 * ease.io(seg(t, GONE, GONE + 0.6)); // the light goes with the floor: bright notes racing past a dark page would flicker
      s.fill(gold, t, { on, at: [b.x, y0], heat: ease.in(u) + (top ? 0.9 * Math.exp(-(t - TOP) * 1.6) + 0.35 : 0) });

      // A few at first; with the last zero the sky opens.
      const many = clamp((s.W * s.H) / 1.3e6, 0.45, 1), want = Math.floor(300 * many * (ease.in(u) * 0.24 + ease.io(seg(t, TOP, TOP + 2)) * 0.76));
      while (made < want && t < GONE - 0.4) { const q = made++ % 13; make(q === 4 && made % 2 ? 2 : q % 4 === 1 ? 0 : 1, top); }
      const gone = t > GONE ? t - GONE : 0;
      if (gone) for (const m of all) if (!m.rest && m.side >= 0 && m.z <= 1) { m.side = -1; m.vy = Math.max(m.vy, 200); m.vp *= 0.3; }
      for (const m of all) {
        if (gone && m.rest && gone > m.side * 0.4) { m.rest = false; m.side = -1; m.vx = (rnd() - 0.5) * 120; m.vy = -60 - rnd() * 160; m.vp *= 0.3; } // the floor is gone
        if (m.rest) continue;
        if (m.note && m.side >= 0) { m.vy += (lerp(230, 330, m.side) * (m.z > 1.5 ? 2.6 : m.z < 0.5 ? 0.6 : 1) - m.vy) * 2.2 * dt; m.x += (m.vx * 0.4 + Math.sin(t * 2.6 + m.side * 40) * 120) * dt; m.a += Math.cos(t * 2.6 + m.side * 40) * 0.9 * dt; } // paper sails
        else { m.vy += 2300 * (m.z < 0.5 ? 0.45 : 1) * dt; m.x += m.vx * dt; m.a += m.va * dt; }
        m.y += m.vy * dt; m.ph += m.vp * dt;
        if (m.z !== 1 || m.side < 0) continue;
        if (m.x < m.r) { m.x = m.r; m.vx = Math.abs(m.vx) * 0.6; } if (m.x > s.W - m.r) { m.x = s.W - m.r; m.vx = -Math.abs(m.vx) * 0.6; }
        const k = Math.floor(m.x / STEP), wide = Math.ceil((m.r * (m.note ? 1.9 : 1)) / STEP), ground = s.H - (heap[k] ?? 0) - m.r * 0.35;
        if (m.y > ground && m.vy > 0) {
          m.y = ground; if (!m.note && m.vy > 760) { m.vy *= -0.24; m.vx += (rnd() - 0.5) * 240; continue; }
          // Lying down, and rolled a little towards the low side, so heaps have slopes and not towers.
          const low = (heap[Math.max(0, k - 6)] ?? 0) - (heap[Math.min(heap.length - 1, k + 6)] ?? 0); if (Math.abs(low) > m.r && rnd() < 0.7) { m.vx = low > 0 ? 170 : -170; m.vy = -90; continue; }
          m.rest = true; m.ph = m.note ? [4, 5, 7, 8, 17, 19][Math.floor(rnd() * 6)] : 8 + Math.floor(rnd() * 3); m.a = (rnd() - 0.5) * 0.5; for (let q = -wide; q <= wide; q++) { const j = k + q; if (j >= 0 && j < heap.length) heap[j] += m.r * (m.note ? 0.3 : 0.52) * (1 - (q / (wide + 1)) ** 2); }
        }
      }
      const layer = (pick: (m: Money) => boolean, a: number) => { g.globalAlpha = a * end * lamp; for (const m of all) if (pick(m) && m.y > -m.r * 3 && m.y < s.H + m.r * 3) draw(g, m); g.globalAlpha = 1; };
      layer((m) => m.z < 0.5, 0.42); layer((m) => m.z === 1 && !m.rest && m.side >= 0 && m.side < 0.5, 1);

      // The number. The wheels spin like a till's; only the first digit can be read.
      const chars = [...value.toLocaleString('en-US')], slots = glyph.slice(glyph.length - chars.length), wAll = slots.reduce((a, q) => a + q, 0), full = glyph.reduce((a, q) => a + q, 0), pop = top ? 1 + 0.12 * Math.exp(-(t - TOP) * 6) * Math.cos((t - TOP) * 13) : 1, sink = ease.in(seg(t, GONE + 0.05, GONE + 0.75));
      let x = b.x + full / 2 - wAll + unit * 0.5; const left = x; // grows to the left, so no digit ever moves
      g.save(); g.translate(b.x, y0 + sink * s.H); g.rotate(sink * 0.12); g.scale(pop, pop); g.translate(-b.x, -y0); g.font = `700 ${size}px ${GROTESK}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.globalAlpha = seg(t, 0.25, 0.45) * end;
      const ink = g.createLinearGradient(0, y0 - size * 0.42, 0, y0 + size * 0.42); ink.addColorStop(0, '#fff6d2'); ink.addColorStop(0.5, '#ffd76a'); ink.addColorStop(1, '#f0a92a');
      g.shadowColor = 'rgba(255,170,40,.55)'; g.shadowBlur = size * 0.28; g.fillStyle = ink; g.fillText('$', left - unit * 0.52, y0 + size * 0.03);
      chars.forEach((c, i) => {
        const cx = x + slots[i] / 2; x += slots[i]; g.shadowBlur = size * 0.28;
        if (!top && c !== ',' && i > 0) { g.save(); g.beginPath(); g.rect(cx - unit * 0.6, y0 - size * 0.46, unit * 1.2, size * 0.92); g.clip(); g.shadowBlur = 0; // A quick wheel is a smear, as it is to the eye; sharp digits at this speed would strobe.
          const a = g.globalAlpha; g.globalAlpha = a * 0.2; for (let q = 0; q < 9; q++) g.fillText(String((i * 3 + q) % 10), cx, y0 + size * (0.03 + (q - 4) * 0.13 + 0.03 * Math.sin(t * 9 + i))); g.globalAlpha = a; g.restore(); }
        else g.fillText(c, cx, y0 + size * 0.03);
      });
      g.restore();

      // The word dances while it is rich.
      if (!freed) s.name.word.forEach((l, i) => { const c = s.at(l), k = top ? seg(t, TOP, TOP + 0.2) * (1 - seg(t, GONE - 0.5, GONE)) : 0; l.o = 0; s.letter(l, c.x, c.y - Math.abs(Math.sin((t - TOP) * 5 - i * 0.55)) * em * 0.14 * k, 1, Math.sin((t - TOP) * 5 - i * 0.55) * 0.05 * k); });
      layer((m) => m.z === 1 && (m.rest || m.side < 0 || m.side >= 0.5), 1); layer((m) => m.z > 1.5, 0.5);
      if (t > GONE + 0.35 && !freed) { freed = true; s.name.word.forEach((l, i) => s.name.drop(l, (i - 2.5) * 90, -120 - (i % 3) * 60, (i % 2 ? 1 : -1) * 90)); }
    },
  };
};
