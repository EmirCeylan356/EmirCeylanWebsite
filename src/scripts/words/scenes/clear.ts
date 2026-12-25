// CLEAR: breath fogs the glass, a squeegee takes it off in a few strokes, and every letter it
// passes goes home. The only word that tidies up.
import type { Letter } from '../../hero-letters';
import { PX, clamp, dice, ease, lerp, rgb, seg, type Program, type Scene, type Stage } from '../stage';

const FIRST = 0.75, STROKE = 0.72, TURN = 0.1;

const FOG = `uniform float fog, rows, lean; uniform vec4 blade; // x of the blade, its row, its direction, 0
float beads(vec2 q, float size, out vec2 bend){
  vec2 i=floor(q/size), f=fract(q/size)-.5, j=(h22(i)-.5)*.55; float r=.10+.24*h2(i+3.), d=length((f-j)*vec2(1.,.88));
  bend=(f-j)/r*smoothstep(r,r*.3,d); return smoothstep(r,r-.08,d);
}
void main(){ ${PX}
  float rh=R.y/rows, row=floor(p.y/rh), dir=mod(row,2.)<.5?1.:-1.;
  float x=blade.x-dir*(p.y-(row+.5)*rh)*lean;              // the blade leans into the stroke
  float ahead=row<blade.y?-1e4:row>blade.y?1e4:(p.x-x)*dir;  // px still to go
  float wet=smoothstep(-2.,1.,ahead);
  // Breath arrives in a cloud from the middle, thinner where the noise is.
  float n=fbm(p/210.+vec2(0.,T*.05)), far=length((p-R*.5)/R)*1.25;
  float mist=clamp(fog*1.9-far*.9-(n-.5)*.9,0.,1.)*wet;
  vec2 b1,b2; float d1=beads(p,30.,b1), d2=beads(p+vec2(9.,17.),13.,b2);
  // Some beads have grown heavy and run.
  float col=floor(p.x/46.), run=h1(col*7.1), hx=(col+.5+.3*sin(p.y*.02+run*9.))*46.;
  float head=mod(T*(60.+130.*run)+run*900.,R.y*1.3), up=head-p.y, trail=step(.62,run)*smoothstep(7.,2.,abs(p.x-hx))*step(0.,up)*smoothstep(260.,0.,up);
  float drop=max(d1*step(.35,h2(floor(p/30.))),d2*.7)*mist*smoothstep(.35,.8,fog);
  vec2 q=p-b1*d1*26.-b2*d2*10.;
  vec3 clean=page(p), blur=soft(p,4.6)*.62+soft(p,6.2)*.4;
  vec3 veil=blur+vec3(.215,.225,.245)*(.72+.5*n);
  vec3 c=mix(clean,veil,mist*.94);
  vec3 lens=page(q)*1.05+vec3(.05)+vec3(.55)*pow(max(0.,dot(normalize(b1+b2+.001),normalize(vec2(-.6,-.8)))),7.)*length(b1+b2)*.35;
  c=mix(c,lens,drop*.85); c=mix(c,page(p+vec2(4.,0.))*1.05+.03,trail*mist);
  // Water pushed along in front of the rubber, and the thin film it leaves for a moment.
  float roll=exp(-max(0.,ahead)/9.)*step(0.,ahead)*step(ahead,60.)*fog;
  c+=vec3(.75,.82,.88)*roll*(.25+.4*noise(vec2(p.y/5.,T*24.)));
  float film=row<=blade.y?exp(-max(0.,-ahead)/170.)*step(ahead,0.):0.;
  float streak=noise(vec2(p.y*.55,2.))*noise(vec2(p.y*.09,p.x*.004));
  c+=vec3(.30,.33,.36)*film*streak*.55;
  // One line of water stays between two strokes until the next one takes it.
  float seam=smoothstep(2.6,.6,abs(p.y-(row+1.)*rh+1.+1.6*noise(vec2(p.x/22.,row))))*step(ahead,0.)*step(row,blade.y)*step(blade.y-row,.5)*step(row,rows-1.5);
  c+=vec3(.5,.56,.62)*seam*.7;
  o=vec4(c,1.);
}`;

export default (): Scene => {
  let fog: Program, rows = 2, passed = new Set<Letter>();
  const done = () => FIRST + rows * (STROKE + TURN);
  /** Where the blade is: its stroke, 0 to 1 along it, and its x. */
  function blade(s: Stage, t: number) {
    const k = clamp(Math.floor((t - FIRST) / (STROKE + TURN)), 0, rows - 1), u = ease.io(seg(t, FIRST + k * (STROKE + TURN), FIRST + k * (STROKE + TURN) + STROKE)), dir = k % 2 ? -1 : 1, pad = 90;
    return { k, u, dir, x: dir > 0 ? lerp(-pad, s.W + pad, u) : lerp(s.W + pad, -pad, u) };
  }
  function squeegee(s: Stage, t: number) {
    const b = blade(s, t), rh = s.H / rows, g = s.g, lean = 0.1 * b.dir;
    // Between strokes it swings round the edge to the next row.
    const next = seg(t, FIRST + b.k * (STROKE + TURN) + STROKE, FIRST + (b.k + 1) * (STROKE + TURN)), y = (b.k + 0.5 + (b.k < rows - 1 ? next : 0)) * rh;
    g.save(); g.translate(b.x, y); g.rotate(-lean);
    const len = rh * 1.012, d = b.dir;
    g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 26; g.shadowOffsetX = -d * 14; g.shadowOffsetY = 12;
    g.fillStyle = '#0d0d10'; g.fillRect(d > 0 ? -7 : 0, -len / 2, 7, len); // rubber
    const metal = g.createLinearGradient(d * -7, 0, d * -27, 0); metal.addColorStop(0, '#ffffff'); metal.addColorStop(0.35, '#a9adb4'); metal.addColorStop(0.6, '#e8eaed'); metal.addColorStop(1, '#6e727a');
    g.fillStyle = metal; g.fillRect(d > 0 ? -25 : 7, -len / 2 + 3, 18, len - 6);
    g.shadowBlur = 0; g.shadowColor = 'transparent';
    const arm = Math.min(240, s.W * 0.42), hx = -d * 25;
    g.fillStyle = '#5b5e66'; g.beginPath(); g.moveTo(hx, -34); g.lineTo(hx - d * 38, -15); g.lineTo(hx - d * 38, 15); g.lineTo(hx, 34); g.fill();
    g.fillStyle = rgb.crimson; g.fillRect(Math.min(hx - d * 36, hx - d * (36 + arm)), -15, arm, 30);
    g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(Math.min(hx - d * 36, hx - d * (36 + arm)), -11, arm, 5);
    g.fillStyle = 'rgba(0,0,0,.28)'; for (let i = 0; i < 9; i++) g.fillRect(hx - d * (36 + arm * 0.55 + i * 9), -15, 3, 30);
    g.restore();
  }
  // Four-pointed glints where the glass is suddenly spotless.
  function glint(s: Stage, x: number, y: number, size: number, k: number) {
    if (k <= 0 || k >= 1) return;
    const g = s.g, r = size * Math.sin(k * Math.PI); g.save(); g.translate(x, y); g.rotate(k * 0.7); g.fillStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 18; g.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, q = i % 2 ? r * 0.1 : r; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
    g.fill(); g.restore();
  }
  const rnd = dice(4), spots = Array.from({ length: 5 }, () => [rnd(), rnd(), rnd()]);

  return {
    length: 0, // set in build: phones get a third stroke
    build(s) { rows = s.W < 600 ? 3 : 2; if (rows === 3) this.sound = 'clear3'; this.length = done() + 0.95; fog = s.program(FOG); },
    frame(s, t, dt) {
      s.compose(dt, { blur: true });
      const b = blade(s, t), wiping = t > FIRST - 0.02;
      if (wiping) s.stir({ calm: Math.exp(-dt * 2.2) });
      for (const l of s.name.letters) {
        if (passed.has(l) || !wiping) continue;
        const p = s.at(l), row = clamp(Math.floor(p.y / (s.H / rows)), 0, rows - 1);
        if (row < b.k || (row === b.k && (b.x - p.x) * b.dir > 0) || t > done()) { passed.add(l); s.name.goHome(l); }
      }
      s.fill(fog, t, { fog: ease.out(seg(t, 0, 0.62)), rows, lean: 0.1, blade: [wiping ? b.x : -200, wiping ? b.k : 0, b.dir, 0] });
      s.wipe();
      if (t > FIRST - 0.05 && t < done()) squeegee(s, t);
      spots.forEach(([x, y, z], i) => glint(s, s.W * (0.1 + 0.8 * x), s.H * (0.14 + 0.6 * y), 26 + 44 * z, seg(t, done() - 0.1 + i * 0.1, done() + 0.45 + i * 0.1)));
    },
  };
};
