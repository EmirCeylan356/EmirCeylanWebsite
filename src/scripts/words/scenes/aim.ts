// AIM: a rifle scope finds the middle of the page, holds its breath, and shoots it out.
import { MONO, PX, clamp, ease, lerp, rgb, seg, type Program, type Scene, type Stage } from '../stage';
import { Shards, star } from '../shards';

const SHOT = 3.2, FALL = 4.05;

const SCOPE = `uniform vec2 at; uniform float rad, zoom, dark;
void main(){ ${PX}
  vec2 d=p-at; float r=length(d)/rad;
  vec3 out_=soft(p,3.2*dark)*mix(1.,.13,dark);
  // Glass: magnified, bent at the rim, colours split a little there.
  float bend=1.+.16*r*r*r*r; vec2 m=d/zoom*bend; float ca=.012*r*r*rad/zoom;
  vec2 n=normalize(d+.001);
  vec3 in_=vec3(page(at+m-n*ca).r, page(at+m).g, page(at+m+n*ca).b);
  in_=in_*1.12+vec3(.012,.012,.016); in_*=1.-.85*smoothstep(.72,1.,r);
  in_+=vec3(.10,.11,.13)*smoothstep(.55,0.,length((d/rad)-vec2(-.42,-.55)))*.35;
  float px=1.2/rad, i=1.-smoothstep(1.-px,1.+px,r);
  vec3 c=mix(out_,in_,i);
  float ring=smoothstep(1.,1.+px,r)*(1.-smoothstep(1.055,1.055+px,r)); // the tube
  c=mix(c,vec3(.018)+.10*pow(max(0.,dot(n,normalize(vec2(-.5,-1.)))),6.),ring*dark);
  o=vec4(c,1.);
}`;
const GLASS = `uniform vec2 hit; uniform float front, flash;
void main(){
  float d=distance(q,hit), seen=smoothstep(front,front-60.,d);
  float loose=min(1.,life*6.);
  vec2 shift=(sd.xy-.5)*9.*seen+nrm.xy*26.;             // each piece shows the page slightly off
  vec3 c=page(q+shift);
  float lit=dot(normalize(nrm+vec3((sd.zw-.5)*.35,0.)), normalize(vec3(-.35,-.55,.8)));
  float sheen=pow(clamp(lit,0.,1.),18.);
  c*=mix(1., .82+.3*sd.y, seen); c+=vec3(.75,.82,.9)*sheen*(.05*seen+.55*loose);
  float line=smoothstep(1.7,.2,edge)*seen, rim=smoothstep(5.,0.,edge)*seen;
  c=mix(c, vec3(.86,.92,.96), line*(.55+.35*sd.x)); c+=vec3(.5,.6,.68)*rim*.16;
  float near=exp(-d/38.)*seen; c=mix(c, vec3(.93,.96,1.), near*.85); // crushed white around the hole
  c=mix(c, vec3(0.), smoothstep(9.,6.,d)*seen);
  c+=vec3(1.,.86,.72)*flash*exp(-d/520.);
  if(!gl_FrontFacing) c*=.8;
  o=vec4(c,1.);
}`;

export default (): Scene => {
  let scope: Program, glass: Shards, mid: [number, number], from = { x: 0, y: 0 }, rad = 200, frozen = false, dropped = false;
  // Hand sway: two slow waves that die down as the breath is held.
  const sway = (t: number) => { const k = 1 - 0.94 * ease.io(seg(t, 1.9, 2.7)); return { x: (Math.sin(t * 1.9) * 15 + Math.sin(t * 3.1 + 1) * 6) * k, y: (Math.sin(t * 2.6 + 0.6) * 12 + Math.sin(t * 1.3) * 9) * k }; };

  function reticle(s: Stage, x: number, y: number, r: number, t: number) {
    const g = s.g, a = seg(t, 0.15, 0.5), lock = ease.out(seg(t, 2.35, 2.75));
    g.save(); g.globalAlpha = a; g.translate(x, y);
    g.beginPath(); g.arc(0, 0, r * 0.985, 0, 7); g.clip();
    g.strokeStyle = 'rgba(0,0,0,.92)'; g.fillStyle = 'rgba(0,0,0,.92)';
    const line = (x0: number, y0: number, x1: number, y1: number, w: number, c = 'rgba(0,0,0,.92)') => { g.strokeStyle = 'rgba(255,255,255,.34)'; g.lineWidth = w + 1.6; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
    const gap = r * lerp(0.1, 0.045, lock);
    for (const [ux, uy] of [[1, 0], [-1, 0], [0, 1]]) { line(ux * r * 0.52, uy * r * 0.52, ux * r, uy * r, r * 0.022); line(ux * gap, uy * gap, ux * r * 0.52, uy * r * 0.52, 1.3); }
    line(0, -gap, 0, -r, 1.3);
    for (let i = 1; i < 6; i++) { const m = (r * 0.52 * i) / 5.6, h = i % 2 ? 5 : 9; for (const k of [-1, 1]) line(m * k, -h, m * k, h, 1.2); line(-h, m, h, m, 1.2); }
    g.fillStyle = rgb.bright; g.shadowColor = rgb.bright; g.shadowBlur = 14; g.beginPath(); g.arc(0, 0, lerp(2.4, 3.4, lock), 0, 7); g.fill(); g.shadowBlur = 0;
    // Four corners close on the point when it is locked.
    const c = r * lerp(0.42, 0.15, ease.expo(seg(t, 2.3, 2.75))), len = r * 0.05;
    g.globalAlpha = seg(t, 2.3, 2.45); g.strokeStyle = rgb.bright; g.lineWidth = 2;
    for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { g.beginPath(); g.moveTo(sx * c, sy * (c - len)); g.lineTo(sx * c, sy * c); g.lineTo(sx * (c - len), sy * c); g.stroke(); }
    g.restore();
    // Readouts, in the page's own units.
    const size = Math.max(13, Math.min(20, r * 0.062)), narrow = s.W < 760, range = Math.round(lerp(1280, 640, ease.out(seg(t, 0.5, 2.3))) + (t < 2.3 ? Math.sin(t * 9) * 6 : 0));
    const rows = [['RANGE', `${range} PX`], ['WIND', `${(0.4 + Math.sin(t * 1.7) * 0.1 * (1 - lock)).toFixed(1)} EM/S`], ['BREATH', t < 1.95 ? 'IN / OUT' : 'HOLD']];
    g.save(); g.globalAlpha = a; g.font = `600 ${size}px ${MONO}`; g.textBaseline = 'middle';
    rows.forEach(([k, v], i) => {
      const hot = i === 2 && t > 1.95;
      const tx = narrow ? s.W / 2 : x + r * 1.055 + size * 2, ty = narrow ? y + r + size * (3 + i * 1.7) : y + (i - 1) * size * 2;
      g.textAlign = narrow ? 'right' : 'left'; g.fillStyle = rgb.grey; g.fillText(k, narrow ? tx - 10 : tx, ty);
      g.textAlign = 'left'; g.fillStyle = hot ? '#F0405E' : '#fff'; g.fillText(v, narrow ? tx + 10 : tx + size * 5, ty);
    });
    g.restore();
  }

  return {
    length: 5.9,
    build(s) {
      mid = [s.W / 2, s.H / 2]; rad = Math.min(s.W * 0.42, s.H * 0.34);
      scope = s.program(SCOPE); glass = new Shards(s, star(s.W, s.H, mid), GLASS);
    },
    start(s) { const b = s.box(); from = { x: b.x, y: b.y }; },
    frame(s, t, dt) {
      s.wipe();
      if (t < SHOT) {
        s.compose(dt, { blur: true });
        const w = sway(t), go = ease.io(seg(t, 0.7, 2.1)), come = ease.back(seg(t, 0, 0.6));
        const x = lerp(lerp(s.W * 1.25, from.x, come), mid[0], go) + w.x, y = lerp(lerp(-s.H * 0.3, from.y, come), mid[1], go) + w.y;
        const beat = Math.max(0, 1 - ((t * 1.35) % 1) * 5) * 0.012 * (1 - seg(t, 2.2, 2.6)), r = rad * (1 + beat);
        s.fill(scope, t, { at: [x, y], rad: r, zoom: lerp(1.45, 2.3, ease.io(seg(t, 0.5, 2.6))), dark: ease.out(seg(t, 0, 0.45)) });
        reticle(s, x, y, r, t);
        return;
      }
      if (!frozen) { frozen = true; s.compose(0, { blur: true }); s.stir({ splat: [mid[0], mid[1], 0, 0, 1.4, 260] }); }
      const k = t - SHOT, kick = Math.exp(-k * 9);
      s.clear();
      glass.draw(t, { hit: mid, go: FALL, front: 90 + ease.out(clamp(k / 0.16)) * s.W * 0.2 + ease.out(seg(k, 0.34, 0.6)) * Math.hypot(s.W, s.H), flash: Math.exp(-k * 16) * 0.75 });
      const j = kick * 16 + Math.exp(-Math.max(0, k - 0.34) * 11) * (k > 0.34 ? 7 : 0);
      s.cv.style.transform = j > 0.2 ? `translate(${(Math.sin(k * 91) * j).toFixed(1)}px, ${(-Math.cos(k * 77) * j).toFixed(1)}px) scale(${1 + j * 0.0022})` : '';
      if (t > FALL + 0.22 && !dropped) { dropped = true; s.stir({ lend: false }); s.name.word.forEach((l, i) => s.name.drop(l, (i - 1) * 190 + 60, -240 - i * 60)); }
    },
  };
};
