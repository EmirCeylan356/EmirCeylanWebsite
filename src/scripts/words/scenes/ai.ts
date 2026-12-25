// AI: a model looks at the page and is very sure of itself. Then somebody asks it to improve the word.
import { MONO, PX, clamp, dice, ease, lerp, seg, type Program, type Scene, type Stage } from '../stage';
import type { Letter } from '../../hero-letters';

const SCAN = 0.25, BOXES = 0.75, ASK = 3.0, NOISE = 4.0, DONE = 6.0, COMPLAIN = 6.75, SORRY = 7.65, END = 8.9;

const LENS = `uniform float on, scan;
void main(){ ${PX}
  float y=scan*R.y*1.15, d=p.y-y; vec2 q=p+vec2(exp(-d*d/500.)*9.,0.); vec3 c=page(q); float seen=smoothstep(4.,-4.,d);
  float l=luma(c); vec3 cold=vec3(l)*vec3(.62,.86,1.)*.62+vec3(.008,.020,.032); vec2 g=abs(fract(p/28.)-.5); cold+=vec3(.06,.55,.68)*smoothstep(.480,.499,max(g.x,g.y))*.13;
  c=mix(c,cold,seen*on); c+=vec3(.10,.80,.95)*(exp(-abs(d)/3.)*.9+exp(-max(0.,-d)/90.)*step(d,0.)*.16)*on*step(scan,.999); o=vec4(c,1.);
}`;

interface Guess { x: number; y: number; w: number; h: number; name: string; sure: string; t: number; c: string; l?: Letter }

export default (): Scene => {
  let lens: Program, guesses: Guess[] = [], area = { x: 0, y: 0, w: 0, h: 0 }, freed = false, lastStep = -1;
  const rnd = dice(77), small = document.createElement('canvas'), sg = small.getContext('2d', { willReadFrequently: true })!, goal = document.createElement('canvas'), gg = goal.getContext('2d', { willReadFrequently: true })!;
  const C = { cyan: '#4fe3ff', pink: '#ff5c7c', gold: '#ffd166', green: '#7dffb0' };

  /** A box with a name on it, the way detectors draw them. */
  function box(g: CanvasRenderingContext2D, b: Guess, a: number, fs: number, W: number) {
    if (a <= 0) return; const k = ease.back(Math.min(1, a)), pad = (1 - k) * 26, x = b.x - pad, y = b.y - pad, w = b.w + pad * 2, h = b.h + pad * 2; g.globalAlpha = Math.min(1, a * 1.5); g.strokeStyle = b.c; g.lineWidth = 2; g.strokeRect(x, y, w, h); g.lineWidth = 4.5; const q = Math.min(14, w / 3, h / 3);
    g.beginPath(); for (const [sx, sy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const cx = x + sx * w, cy = y + sy * h, ix = sx ? -1 : 1, iy = sy ? -1 : 1; g.moveTo(cx + ix * q, cy); g.lineTo(cx, cy); g.lineTo(cx, cy + iy * q); } g.stroke();
    const text = `${b.name} ${b.sure}`; g.font = `700 ${fs}px ${MONO}`; g.textAlign = 'left'; g.textBaseline = 'middle'; const tw = g.measureText(text).width + fs, th = fs * 1.6, tx = clamp(x - 1, 2, W - tw - 2), ty = y - th < 4 ? y + h : y - th; g.fillStyle = b.c; g.fillRect(tx, ty, tw, th); g.fillStyle = '#04121a'; g.fillText(text, tx + fs / 2, ty + th * 0.54); g.globalAlpha = 1;
  }

  return {
    length: 9.7,
    build(s) { lens = s.program(LENS); },
    start(s) {
      // Real things on the real page, named with great confidence.
      const add = (r: { left: number; top: number; width: number; height: number } | undefined, name: string, sure: string, t: number, c: string, pad = 6) => { if (!r || !r.width || r.top > s.H - 20 || r.top + r.height < 20 || r.left > s.W) return; guesses.push({ x: Math.max(3, r.left - pad), y: Math.max(3, r.top - pad), w: Math.min(s.W - 6, r.width + pad * 2), h: Math.min(s.H - r.top + pad - 4, r.height + pad * 2), name, sure, t, c }); };
      const q = (sel: string) => document.querySelector(sel)?.getBoundingClientRect(), hero = '.hero-section ';
      add(q('#hero-reset'), 'refrigerator', '0.97', BOXES + 0.1, C.pink, 5); add(q(hero + '.btn-primary'), 'toaster', '0.98', BOXES + 0.8, C.gold); if (s.W >= 760) add(q('.site-header a'), 'cat', '0.99', BOXES + 0.3, C.green, 4);
      const loose = s.name.letters.filter((l) => !s.name.word.includes(l)), names: Record<string, [string, string]> = { E: ['comb', '0.93'], M: ['two mountains', '0.88'], R: ['man, walking', '0.91'], C: ['croissant', '0.99'], Y: ['slingshot', '0.95'], L: ['boomerang', '0.90'], N: ['zebra', '0.94'] };
      const colours = [C.cyan, C.gold, C.green, C.pink]; let shown = 0; const used = new Set<string>(); let free = -1e4;
      for (const l of [...loose].sort((a, b) => s.at(a).x - s.at(b).x)) { const n = names[l.ch]; if (!n || used.has(l.ch) || shown > (s.W < 600 ? 2 : 4)) continue; const c = s.at(l), turned = Math.abs(Math.sin((l.r * Math.PI) / 180)) > 0.7, w = turned ? l.h : l.w, h = turned ? l.w : l.h; if (c.x - w / 2 < free) continue; free = c.x + Math.max(w / 2, (n[0].length + 5) * (s.W < 600 ? 8 : 9.6) - w / 2) + 12; used.add(l.ch); add({ left: c.x - w / 2, top: c.y - h / 2, width: w, height: h }, n[0], n[1], BOXES + 0.45 + shown * 0.22, colours[shown++ % 4], 2); const made = guesses[guesses.length - 1]; if (made?.name === n[0]) made.l = l; }
      const b = s.box(), pad = b.em * 0.14; area = { x: b.x0 - pad * 2.2, y: b.y - b.em * 0.6, w: b.w + pad * 4.4, h: b.em * 1.1 };
      guesses.push({ ...area, name: 'human', sure: '1.00', t: BOXES + 1.55, c: C.cyan });
      goal.width = 96; goal.height = Math.max(8, Math.round((96 * area.h) / area.w)); small.width = goal.width; small.height = goal.height;
    },
    frame(s, t, dt) {
      const g = s.g, em = s.name.em, word = s.name.word, wide = s.W >= 760, fs = wide ? 15 : 13; s.wipe();
      const on = ease.io(seg(t, 0, 0.3)) * (1 - ease.io(seg(t, END + 0.15, END + 0.7))); s.compose(dt, { letters: true }); s.fill(lens, t, { on, scan: seg(t, SCAN, SCAN + 1.35) });
      if (!freed) for (const l of word) l.o = t > NOISE - 0.05 ? 0 : 1;
      const out = 1 - seg(t, ASK + 0.75, ASK + 1.05);
      for (const [i, b] of guesses.entries()) { if (b.l) { const c = s.at(b.l), a = (b.l.r * Math.PI) / 180, C1 = Math.abs(Math.cos(a)), S1 = Math.abs(Math.sin(a)); b.w = b.l.w * C1 + em * 0.74 * S1 + 6; b.h = b.l.w * S1 + em * 0.74 * C1 + 6; b.x = c.x - b.w / 2; b.y = c.y - b.h / 2; } const me = i === guesses.length - 1, a = seg(t, b.t, b.t + 0.22); box(g, b, me && t > ASK ? out : a * out, fs, s.W); }

      // The conversation, in a small window under the word.
      const w = Math.min(s.W - 32, 560), x = (s.W - w) / 2, line = wide ? 25 : 22, h = line * 5.1, y = Math.min(s.H - h - 22, area.y + area.h + (wide ? 34 : 44)), up = ease.expo(seg(t, ASK - 0.35, ASK)) * (1 - ease.in(seg(t, END, END + 0.3)));
      if (up > 0) {
        g.save(); g.globalAlpha = up; g.translate(0, (1 - up) * 60); g.fillStyle = 'rgba(8,16,22,.97)'; g.strokeStyle = '#2b5a68'; g.lineWidth = 1.5; g.beginPath(); g.roundRect(x, y, w, h, 12); g.fill(); g.stroke(); g.beginPath(); g.rect(x, y, w, h); g.clip();
        const says: [number, string, string, boolean][] = [[ASK, 'you', 'make the word better', true], [NOISE - 0.25, 'ai', t < DONE ? `improving… step ${Math.min(30, Math.floor(seg(t, NOISE, DONE) * 30))}/30` : 'Done! I improved it.', false], [COMPLAIN, 'you', 'that says IA', true], [SORRY, 'ai', 'You\'re absolutely right!', false]];
        g.textAlign = 'left'; g.textBaseline = 'middle'; const size = wide ? 17 : 15; says.forEach(([t0, who, text, typed], i) => { if (t < t0) return; const yy = y + line * (0.95 + i * 1.07), n = typed ? Math.floor(seg(t, t0 + 0.05, t0 + 0.1 + text.length * 0.026) * text.length + 0.01) : text.length; g.font = `700 ${size}px ${MONO}`; g.fillStyle = who === 'ai' ? C.cyan : '#fff'; g.fillText(who, x + 18, yy); g.font = `500 ${size}px ${MONO}`; g.fillStyle = who === 'ai' ? '#d8f7ff' : '#fff'; g.fillText(text.slice(0, n), x + 18 + size * 2.7, yy); if (n < text.length) g.fillRect(x + 20 + size * 2.7 + g.measureText(text.slice(0, n)).width, yy - size * 0.55, size * 0.5, size * 1.05); }); g.restore();
      }

      // Thirty steps from noise to something. It begins as large grains and sharpens as it goes.
      if (t > NOISE - 0.05 && !freed) {
        const u = seg(t, NOISE, DONE), swap = ease.io(seg(t, SORRY + 0.35, SORRY + 0.75)), draw = (g2: CanvasRenderingContext2D, k: number, ox: number, oy: number) => { const [A, I] = word, gap = em * 0.05, all = A.w + I.w + gap, m = area.w / 2, cy = area.h / 2 + em * 0.05; const ax = lerp(m - all / 2 + I.w + gap + A.w / 2, m - all / 2 + A.w / 2, swap), ix = lerp(m - all / 2 + I.w / 2, m - all / 2 + A.w + gap + I.w / 2, swap), hop = Math.sin(swap * Math.PI) * em * 0.3; s.letter(A, ox + ax * k, oy + (cy - hop) * k, k, 0, g2); s.letter(I, ox + ix * k, oy + (cy + hop * 0.4) * k, k, 0, g2); };
        const step = Math.floor(u * 30);
        if (u < 1) {
          if (step !== lastStep) {
            lastStep = step; const k = goal.width / area.w; gg.setTransform(1, 0, 0, 1, 0, 0); gg.fillStyle = '#070d12'; gg.fillRect(0, 0, goal.width, goal.height); draw(gg, k, 0, 0);
            const a = gg.getImageData(0, 0, goal.width, goal.height), out_ = sg.createImageData(a), p = step / 30, keep = p * p * (3 - 2 * p), grain = p < 0.25 ? 4 : p < 0.5 ? 2 : 1, W2 = goal.width; const cell = new Map<number, number[]>();
            for (let j = 0; j < goal.height; j++) for (let i = 0; i < W2; i++) { const id = Math.floor(j / grain) * 512 + Math.floor(i / grain); let n = cell.get(id); if (!n) { n = [rnd() * 255, rnd() * 255, rnd() * 255]; cell.set(id, n); } const q = (j * W2 + i) * 4; for (let c = 0; c < 3; c++) out_.data[q + c] = lerp(n[c] * 0.75, a.data[q + c], keep); out_.data[q + 3] = 255; }
            sg.putImageData(out_, 0, 0);
          }
          const sharp = seg(u, 0.72, 1); g.globalAlpha = seg(t, NOISE - 0.05, NOISE + 0.15); g.imageSmoothingEnabled = false; g.drawImage(small, area.x, area.y, area.w, area.h); g.imageSmoothingEnabled = true;
          if (sharp > 0) { g.globalAlpha = sharp; g.fillStyle = '#070d12'; g.fillRect(area.x, area.y, area.w, area.h); draw(g, 1, area.x, area.y); } g.globalAlpha = 1; g.strokeStyle = C.cyan; g.lineWidth = 2; g.strokeRect(area.x, area.y, area.w, area.h); g.fillStyle = C.cyan; g.fillRect(area.x, area.y + area.h + 6, area.w * u, 4);
        } else { const f = 1 - seg(t, SORRY + 0.8, END); g.globalAlpha = f; g.fillStyle = '#070d12'; g.fillRect(area.x, area.y, area.w, area.h); g.globalAlpha = 1; draw(g, 1, area.x, area.y); box(g, { ...area, name: 'AI', sure: '1.00', t: 0, c: t < SORRY + 0.4 ? C.green : C.cyan }, seg(t, DONE, DONE + 0.2) * f, fs, s.W); }
      }
      if (t > END && !freed) { freed = true; word.forEach((l, i) => s.name.drop(l, i ? 260 : -260, -420, i ? 190 : -140)); }
    },
  };
};
