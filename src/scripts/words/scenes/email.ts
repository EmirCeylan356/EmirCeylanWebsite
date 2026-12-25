// EMAIL: the letters jump into an envelope, it is sealed, and it flies down the page to Contact.
import { GROTESK, clamp, ease, lerp, rgb, seg, type Scene, type Stage } from '../stage';

const CLOSE = 1.62, SEAL = 2.02, FLY = 2.55, LAND = 4.35;

/** The envelope around its own centre. `flap` -1 is wide open, 1 is shut. */
function envelope(g: CanvasRenderingContext2D, w: number, h: number, flap: number, seal: number, inside: () => void) {
  const x = -w / 2, y = -h / 2, tip = h * 0.6;
  const shade = (a: string, b: string, y0: number, y1: number) => { const f = g.createLinearGradient(0, y0, 0, y1); f.addColorStop(0, a); f.addColorStop(1, b); return f; };
  const tri = (dy: number) => { g.beginPath(); g.moveTo(x, y); g.lineTo(0, y + dy); g.lineTo(-x, y); g.closePath(); };
  g.save(); g.shadowColor = 'rgba(0,0,0,.65)'; g.shadowBlur = w * 0.09; g.shadowOffsetY = w * 0.04; g.fillStyle = '#b9b5b2'; g.fillRect(x, y, w, h); g.restore();
  g.fillStyle = shade('#8f8a88', '#c9c5c2', y, y + h); g.fillRect(x, y, w, h);
  // The lining: the site's own crimson, with a fine diagonal.
  const lining = (dy: number) => { g.save(); tri(dy); g.clip(); g.fillStyle = '#8c1529'; g.fillRect(x, y - tip, w, tip * 2); g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 1; for (let i = -w; i < w; i += w / 34) { g.beginPath(); g.moveTo(i, y - tip); g.lineTo(i + tip * 2, y + tip); g.stroke(); } g.restore(); };
  if (flap < 0) { g.fillStyle = '#e9e6e3'; tri(flap * tip); g.fill(); g.save(); g.translate(0, y); g.scale(0.93, 0.93); g.translate(0, -y); lining(flap * tip); g.restore(); }
  inside();
  // The front: two sides, then the bottom over them.
  g.fillStyle = shade('#e2dedb', '#d3cfcb', y, y + h);
  for (const k of [-1, 1]) { g.beginPath(); g.moveTo(k * -x, y); g.lineTo(k * w * 0.02, y + h * 0.56); g.lineTo(k * -x, y + h); g.closePath(); g.fill(); }
  g.save(); g.shadowColor = 'rgba(0,0,0,.28)'; g.shadowBlur = w * 0.02; g.fillStyle = shade('#f6f4f2', '#e6e2df', y + h * 0.4, y + h);
  g.beginPath(); g.moveTo(x, y + h); g.lineTo(-w * 0.06, y + h * 0.49); g.quadraticCurveTo(0, y + h * 0.43, w * 0.06, y + h * 0.49); g.lineTo(-x, y + h); g.closePath(); g.fill(); g.restore();
  // Airmail edge.
  g.save(); g.beginPath(); g.rect(x, y + h - w * 0.032, w, w * 0.032); g.clip();
  for (let i = 0, step = w / 22; i < 24; i++) { g.fillStyle = i % 2 ? rgb.crimson : '#15151a'; g.beginPath(); g.moveTo(x + i * step - step * 0.5, y + h); g.lineTo(x + i * step, y + h - w * 0.032); g.lineTo(x + i * step + step * 0.55, y + h - w * 0.032); g.lineTo(x + i * step + step * 0.05, y + h); g.fill(); }
  g.restore();
  if (flap >= 0) { g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = w * 0.03; g.shadowOffsetY = w * 0.008; g.fillStyle = shade('#ffffff', '#ebe7e4', y, y + tip * Math.max(0.05, flap)); tri(flap * tip); g.fill(); g.restore(); }
  if (seal > 0) {
    const r = w * 0.072 * (seal < 1 ? lerp(2.6, 1, ease.in(seal)) : 1);
    g.save(); g.translate(0, y + tip * 0.93); g.globalAlpha = clamp(seal * 2); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = seal < 1 ? 26 : 7; g.shadowOffsetY = seal < 1 ? 16 : 3;
    g.fillStyle = rgb.crimson; g.beginPath();
    for (let i = 0; i <= 40; i++) { const a = (i / 40) * 6.2832, k = r * (1 + 0.06 * Math.sin(a * 5 + 1) + 0.035 * Math.sin(a * 9)); g.lineTo(Math.cos(a) * k, Math.sin(a) * k); }
    g.fill(); g.shadowColor = 'transparent';
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = r * 0.05; g.beginPath(); g.arc(0, 0, r * 0.74, 3.4, 5.6); g.stroke(); g.strokeStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(0, 0, r * 0.74, 0.3, 2.5); g.stroke();
    g.font = `700 ${r * 0.8}px ${GROTESK}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(0,0,0,.4)'; g.fillText('EC', 0, r * 0.1); g.fillStyle = '#ffd9df'; g.fillText('EC', 0, r * 0.05);
    g.restore();
  }
}

export default (): Scene => {
  let w = 0, h = 0, cx = 0, cy = 0, y0 = 0, y1 = 0, lit = false, from: { x: number; y: number; r: number }[] = [];
  const cta = document.querySelector<HTMLElement>('#contact .footer-cta');
  const trail: { x: number; y: number }[] = [];

  // Up, over in a loop, and down into the button.
  function path(s: Stage, k: number) {
    const b = cta!.getBoundingClientRect(), tx = b.left + b.width / 2, ty = b.top + b.height / 2, R = Math.min(s.W * 0.26, s.H * 0.24), side = tx > cx ? -1 : 1;
    if (k < 0.62) { // the loop, entered from below
      const u = k / 0.62, a = Math.PI / 2 + side * ease.io(u) * Math.PI * 2 * 0.98, lx = cx, ly = cy - R * 0.55;
      return { x: lx + Math.cos(a) * R * 1.25 * Math.min(1, u * 6), y: lerp(cy, ly + Math.sin(a) * R, Math.min(1, u * 5)), s: lerp(1, 0.42, ease.io(u)) };
    }
    const u = ease.in((k - 0.62) / 0.38) * 0.55 + ((k - 0.62) / 0.38) * 0.45, sx = cx, sy = cy + R * 0.45, mx = lerp(sx, tx, 0.2), my = Math.min(sy, ty) - R * 0.7;
    return { x: (1 - u) ** 2 * sx + 2 * (1 - u) * u * mx + u * u * tx, y: (1 - u) ** 2 * sy + 2 * (1 - u) * u * my + u * u * ty, s: lerp(0.42, 0.13, u) };
  }

  return {
    length: 5.3, scrolls: true,
    build() { if (!cta) throw new Error('no contact button'); },
    start(s) {
      const b = s.box();
      w = Math.min(s.W * 0.78, s.H * 0.62, 620); h = w * 0.62; cx = s.W / 2; cy = Math.min(s.H - h * 0.62, b.base + h * 0.98);
      from = s.name.word.map((l) => ({ ...s.at(l), r: 0 }));
      y0 = scrollY; const r = cta!.getBoundingClientRect();
      y1 = clamp(y0 + r.top + r.height / 2 - s.H * 0.52, 0, document.documentElement.scrollHeight - s.H);
      for (const l of s.name.word) l.o = 0; // drawn here from now on, so the envelope can close over them
    },
    frame(s, t, dt) {
      const g = s.g; s.wipe();
      const dim = 0.62 * ease.out(seg(t, 0, 0.35)) * (1 - seg(t, FLY + 0.2, FLY + 0.9));
      if (dim > 0) { g.fillStyle = `rgba(10,10,10,${dim})`; g.fillRect(0, 0, s.W, s.H); }
      if (t > FLY + 0.25 && t < LAND + 0.1) scrollTo({ top: lerp(y0, y1, ease.io(seg(t, FLY + 0.25, LAND - 0.35))), behavior: 'instant' });

      const k = seg(t, FLY, LAND), p = k > 0 ? path(s, k) : { x: cx, y: cy, s: 1 };
      if (k > 0 && k < 1) { trail.push({ x: p.x, y: p.y + scrollY }); if (trail.length > 70) trail.shift(); } else if (t > LAND) trail.splice(0, Math.ceil(dt * 160));
      // The route, dashed like on an airline map.
      let run = 0; g.save(); g.setLineDash([16, 13]);
      for (let i = 1; i < trail.length; i++) {
        const a = trail[i - 1], b = trail[i], f = i / trail.length;
        g.strokeStyle = `rgba(224,48,80,${f * 0.95})`; g.lineWidth = lerp(1, 4, f); g.lineDashOffset = run; run += Math.hypot(b.x - a.x, b.y - a.y);
        g.beginPath(); g.moveTo(a.x, a.y - scrollY); g.lineTo(b.x, b.y - scrollY); g.stroke();
      }
      g.restore();

      if (t < LAND) {
        const rise = ease.back(seg(t, 0.05, 0.6)), n = k > 0 ? path(s, Math.min(1, k + 0.012)) : p, dir = k > 0 ? Math.atan2(n.y - p.y, n.x - p.x) : 0;
        const crouch = Math.sin(seg(t, FLY - 0.32, FLY) * Math.PI) * 0.12;
        const hits = from.reduce((a, _, i) => { const q = t - (0.45 + i * 0.17 + 0.44); return a + (q > 0 ? Math.exp(-q * 14) * Math.sin(q * 40) : 0); }, 0) * 0.02 + (t > SEAL ? Math.exp(-(t - SEAL) * 15) * 0.05 : 0);
        g.save(); g.translate(p.x, p.y + (1 - rise) * s.H * 0.6 + crouch * h * 0.4);
        // It banks into the turn and shows its thin side at the top of the loop.
        if (k > 0) { g.rotate(Math.sin(dir) * 0.5 * Math.min(1, k * 8)); g.scale(p.s * lerp(1, 0.55 + 0.45 * Math.abs(Math.cos(dir)), Math.min(1, k * 6)), p.s); }
        g.scale(1 + crouch * 0.5 + hits, 1 - crouch - hits);
        const flap = t < CLOSE ? -1 : lerp(-1, 1, ease.io(seg(t, CLOSE, CLOSE + 0.3)));
        envelope(g, w, h, flap, seg(t, SEAL - 0.16, SEAL), () => {
          g.save(); g.beginPath(); g.rect(-s.W * 2, -s.H * 3, s.W * 4, s.H * 3 + h / 2 - 4); g.clip();
          from.forEach((f, i) => {
            const u = seg(t, 0.45 + i * 0.17, 0.45 + i * 0.17 + 0.44), x = (i - (from.length - 1) / 2) * w * 0.155, land = -h * 0.02 + (i % 2) * h * 0.05;
            if (t > CLOSE + 0.3) return;
            const e = ease.io(u), size = lerp(1, (w * 0.27) / s.name.em, e), hop = Math.sin(Math.min(1, u) * Math.PI) * s.name.em * 0.6;
            // Before the jump it stands where the shelf held it, whatever the envelope does.
            const ox = f.x - p.x, oy = f.y - p.y - (1 - rise) * s.H * 0.6;
            s.letter(s.name.word[i], lerp(ox, x, e), lerp(oy, land, u * u) - hop, size, Math.sin(u * Math.PI) * 0.5 * (i % 2 ? 1 : -1) + e * (i - 2) * 0.05);
          });
          g.restore();
        });
        g.restore();
      } else {
        // It is in: the button takes the light.
        const b = cta!.getBoundingClientRect(), u = seg(t, LAND, LAND + 0.7);
        if (!lit) { lit = true; cta!.classList.add('is-lit'); cta!.focus({ preventScroll: true }); }
        g.strokeStyle = `rgba(224,48,80,${(1 - u) * 0.9})`; g.lineWidth = 3 * (1 - u) + 0.5; const o = ease.out(u) * 46; g.strokeRect(b.left - o, b.top - o, b.width + o * 2, b.height + o * 2);
        const o2 = ease.out(seg(t, LAND + 0.1, LAND + 0.9)) * 80; g.globalAlpha = 0.5; g.strokeRect(b.left - o2, b.top - o2, b.width + o2 * 2, b.height + o2 * 2); g.globalAlpha = 1;
      }
    },
    end() { setTimeout(() => cta?.classList.remove('is-lit'), 4000); },
  };
};
