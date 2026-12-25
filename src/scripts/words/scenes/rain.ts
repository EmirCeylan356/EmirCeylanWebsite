// RAIN: the sky closes over the page, one flash, and after the thunder the letters lose their grip.
// The water comes up, carries everything for a moment, and runs out.
import type { Letter } from '../../hero-letters';
import { PX, clamp, dice, ease, seg, type Program, type Scene } from '../stage';

const FLASH = 3.1, THUNDER = 3.95, RISE = 3.2, FULL = 6.3, DRAIN = 8.1, OUT = 9.6;

const WAVE = `float surf(float x){ return level+(sin(x*.009+T*1.5)*5.+sin(x*.021-T*2.2)*2.6+sin(x*.047+T*3.1)*1.2)*swell; }`;
const STORM = `uniform float dark, wet, flash, level, swell; uniform vec2 bolt;
${WAVE}
// Drops on the glass: many small ones that stay, a few that run and leave a trail.
vec3 drops(vec2 q){
  vec2 bend=vec2(0.); float cover=0.;
  for(int k=0;k<2;k++){ float s=k==0?26.:13.; vec2 u=q/s+float(k)*7.3, i=floor(u), f=fract(u)-.5; vec2 r=h22(i); float life=fract(r.x*9.+T*(.10+.12*r.y)), size=(.10+.24*r.y)*smoothstep(0.,.06,life)*smoothstep(1.,.75,life)*step(1.-.34*wet,h2(i+4.)); vec2 d=f-(r-.5)*.5; float a=smoothstep(size,size*.55,length(d)); bend+=d/max(size,.01)*a*(k==0?1.:.7); cover=max(cover,a); }
  float w=74., col=floor(q.x/w), r=h1(col*3.7+1.), sp=.10+.16*r, y=q.y/R.y;
  float tt=T*sp+r*7.; float cyc=floor(tt), head=fract(tt); head=head+.045*sin(head*38.+r*9.); head=head*1.25-.12;
  float cx=(col+.5+(h1(col+cyc*1.7)-.5)*.5)*w+sin(q.y*.018+r*20.)*7.+sin(q.y*.05)*2.;
  float on=step(1.-.8*wet,h1(col*5.1+cyc)); vec2 d=vec2(q.x-cx,(y-head)*R.y); float size=7.+6.*r; d.y*=d.y<0.?.55:1.;
  float a=smoothstep(size,size*.6,length(d))*on; bend+=d/size*a*1.2; cover=max(cover,a);
  float trail=on*step(y,head)*smoothstep(size*.55,size*.2,abs(q.x-cx))*smoothstep(.42,0.,head-y); bend.x+=(q.x-cx)/size*trail*.7;
  vec2 b=vec2(fract(q.x/w)*0.+q.x-cx, (fract(q.y/19.)-.5)*19.); float bead=smoothstep(3.4,1.8,length(b))*trail*step(.4,h2(vec2(col,floor(q.y/19.)))); bend+=b/3.4*bead; cover=max(cover,bead*.8);
  return vec3(bend,cover);
}
float streaks(vec2 q){ float s=0.; for(int k=0;k<4;k++){ float f=float(k), z=1.+f*.75; vec2 u=vec2(q.x+q.y*(.10+.02*f),q.y)/z; float c=floor(u.x/9.), r=h1(c+f*37.); float y=fract(u.y/(420.+160.*r)-T*(2.5+r*.8)/(.75+.25*f)+r*13.);
  s+=smoothstep(1.1,.2,abs(fract(u.x/9.)-.5)*9./(.8+f*.35))*smoothstep(.0,.10+.05*r,y)*smoothstep(.12+.06*r,.10+.05*r,y)*step(.52,h1(c*1.7+f))*(.62-.11*f); } return s; }
void main(){ ${PX}
  vec3 dr=drops(p)*wet; vec2 q=p-dr.xy*8.;
  float line=surf(q.x), deep=q.y-line, in_=smoothstep(-.8,.8,deep);
  // Under water the page sways, and light is netted across it.
  vec2 sway=vec2(sin(q.y*.045+T*2.4)*5.+sin(q.y*.11-T*3.)*2.,cos(q.x*.03+T*1.7)*3.)*smoothstep(0.,40.,deep);
  vec3 c=page(q+sway*in_), sky=c;
  vec3 night=c*mix(vec3(1.),vec3(.40,.46,.56),dark)+vec3(.012,.018,.028)*dark;
  // Low cloud, moving, lit from inside by the flash.
  float cl=fbm(vec2(q.x/330.-T*.10,q.y/150.+T*.03)), cl2=fbm(vec2(q.x/140.+T*.07,q.y/80.)+cl*2.); float top=smoothstep(R.y*.42,0.,q.y+cl*90.-40.);
  float inside=exp(-pow((q.x-bolt.x)/(R.x*.30),2.));
  vec3 cloud=mix(vec3(.035,.042,.056),vec3(.13,.15,.185),smoothstep(.25,.85,cl2))+vec3(.62,.70,.90)*flash*(.12+.55*inside)*smoothstep(.2,.8,cl2);
  night=mix(night,cloud,top*dark*.86);
  night*=1.+flash*(.9+1.*inside); night+=vec3(.10,.12,.17)*flash;
  night+=vec3(.55,.64,.76)*streaks(q)*wet*(.34+.5*flash)*(1.-in_);
  if(in_>0.){
    float net=pow(1.-abs(noise(vec2(q.x/46.+T*.5,deep/20.-T*.35)+noise(q/60.+T*.3)*1.6)*2.-1.),6.);
    float k=clamp(deep/240.,0.,1.); vec3 w=mix(c*vec3(.50,.74,.82)+vec3(.010,.060,.080),vec3(.010,.050,.070)+c*vec3(.22,.40,.46),k);
    w+=vec3(.20,.55,.62)*net*(.30-.24*k); w*=1.+flash*.8;
    float rim=exp(-deep*deep/5.); w+=vec3(.55,.80,.88)*rim*.75+vec3(.10,.34,.40)*exp(-deep/11.)*.55;
    // Rain on the surface.
    float cell=floor(q.x/34.), ph=fract(T*2.3+h1(cell)*9.), rx=(cell+.5)*34.; w+=vec3(.6,.8,.86)*smoothstep(1.6,.4,abs(abs(q.x-rx)-ph*17.))*(1.-ph)*exp(-deep/3.)*wet*.8;
    night=mix(night,w,in_);
  }
  // Each drop is a small lens with a bright lip.
  float lip=dr.z*(1.-dr.z)*4.; night+=vec3(.34,.40,.48)*dr.z*clamp(-dr.y*.55-dr.x*.25,0.,1.)*(.6+flash)+vec3(.03,.04,.05)*dr.z;
  night*=1.-.10*lip;
  float vig=length((p-R*.5)/R); night*=1.-dark*.38*smoothstep(.35,.8,vig);
  o=vec4(night,1.);
}`;

interface Float { l: Letter; x: number; y: number; vx: number; vy: number; r: number; vr: number; go: number; in: boolean; lean: number }

export default (): Scene => {
  let storm: Program, floats: Float[] = [], path: [number, number][][] = [], bolt = 0, last = false;
  const rnd = dice(23), spray: { x: number; y: number; vx: number; vy: number; a: number; r: number }[] = [];
  const surface = (x: number, t: number, level: number, swell: number) => level + (Math.sin(x * 0.009 + t * 1.5) * 5 + Math.sin(x * 0.021 - t * 2.2) * 2.6 + Math.sin(x * 0.047 + t * 3.1) * 1.2) * swell;

  function fork(x: number, y: number, len: number, a: number, depth: number) {
    const line: [number, number][] = [[x, y]];
    for (let d = 0; d < len; ) { const k = 9 + rnd() * 30, z = a + (rnd() - 0.5) * 1.7; a = clamp(a + (rnd() - 0.5) * 0.22, 1.05, 2.1); x += Math.cos(z) * k; y += Math.sin(z) * k; d += k; line.push([x, y]); if (depth < 2 && rnd() < 0.2) fork(x, y, len * (0.14 + rnd() * 0.24), a + (rnd() < 0.5 ? -0.7 : 0.7), depth + 1); }
    path[depth === 0 ? 'unshift' : 'push'](line);
  }
  const splash = (x: number, y: number, n: number, v: number) => { for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (rnd() - 0.5) * 1.9, k = v * (0.35 + rnd() * 0.75); spray.push({ x: x + (rnd() - 0.5) * 50, y, vx: Math.cos(a) * k, vy: Math.sin(a) * k, a: 1, r: 1.2 + rnd() * 3.2 }); } };

  return {
    length: 10.1,
    build(s) { storm = s.program(STORM); },
    start(s) {
      bolt = s.W * (s.W < 600 ? 0.72 : 0.76); fork(bolt, -10, s.H * 0.72, 1.65, 0);
      const o = s.name.hero.getBoundingClientRect(); let n = 0;
      floats = s.name.letters.map((l) => { const word = s.name.word.includes(l), go = l.mode === 'free' ? 0 : THUNDER + 0.15 + (word ? s.name.word.indexOf(l) * 0.42 : 1 + n++ * 0.25); return { l, x: o.left + l.hx + l.dx, y: o.top + l.hy + l.dy, vx: 0, vy: 0, r: l.r, vr: 0, go, in: l.mode === 'free', lean: rnd() < 0.5 ? -1 : 1 }; });
      for (const f of floats) f.l.mode = 'scene';
    },
    frame(s, t, dt) {
      const g = s.g, o = s.name.hero.getBoundingClientRect(), bed = o.top + s.name.hero.clientHeight, em = s.name.em; s.wipe();
      const depth = Math.min(s.H * 0.3, em * 1.35), level = Math.min(bed, s.H) + 16 - ease.io(seg(t, RISE, FULL)) * depth + ease.io(seg(t, DRAIN, OUT)) * (depth + 30), swell = seg(t, RISE, RISE + 0.8);
      const wet = ease.io(seg(t, 0.5, 2)) * (1 - ease.io(seg(t, DRAIN - 0.3, OUT))), dark = ease.io(seg(t, 0, 1.5)) * (1 - ease.io(seg(t, DRAIN, OUT + 0.3)));
      const fl = t > FLASH ? Math.min(1, (t - FLASH) / 0.05) * Math.exp(-Math.max(0, t - FLASH - 0.05) * 3.4) : 0;
      for (const f of floats) {
        const l = f.l, rest = bed - l.h / 2, up = surface(f.x, t, level, swell) - em * 0.16;
        if (t < f.go) { // still on the shelf: the water loosens one corner first
          const u = seg(t, f.go - 0.5, f.go); f.r = f.lean * 9 * u * u + Math.sin(t * 40) * u * 0.8; l.r = f.r; l.dy = l.ty + u * u * em * 0.05; f.y = o.top + l.hy + l.dy; continue;
        }
        const wetNow = f.y > up;
        if (!f.in && wetNow) { f.in = true; splash(f.x, up, 26, 620); f.vy *= 0.32; f.vr = f.lean * 90; }
        const under = clamp((f.y - up) / (em * 0.4), 0, 1.6);
        f.vy += (1900 - (f.in || wetNow ? under * 5200 : 0)) * dt; if (under > 0) { f.vy *= Math.exp(-dt * 3.4); f.vx += Math.sin(f.y * 0.02 + t * 0.9 + f.lean * 2) * 46 * dt; f.vr += (Math.sin(t * 1.6 + f.x * 0.01) * 16 - f.vr) * dt * 2.2; }
        f.x += f.vx * dt; f.y += f.vy * dt; f.r += f.vr * dt;
        if (f.y > rest) { f.y = rest; f.vy = Math.min(0, f.vy * -0.3); f.vr *= 0.8; f.vx *= 0.9; }
        const half = Math.max(l.w, l.h * Math.abs(Math.sin((f.r * Math.PI) / 180))) / 2; f.x = clamp(f.x, o.left + half, o.right - half);
        l.dx = f.x - o.left - l.hx; l.dy = f.y - o.top - l.hy; l.r = f.r;
      }
      // Afloat they push each other apart, slowly.
      if (t > RISE) for (const a of floats) for (const b of floats) { if (a === b || t < a.go || t < b.go) continue; const d = a.x - b.x, w = (a.l.w + b.l.w) * 0.5; if (Math.abs(d) < w && Math.abs(a.y - b.y) < em * 0.6) a.vx += Math.sign(d || a.lean) * (1 - Math.abs(d) / w) * 700 * dt; }
      s.compose(dt);
      s.fill(storm, t, { dark, wet, flash: fl, level, swell, bolt: [bolt, 0] });
      if (fl > 0.02) {
        g.save(); g.lineJoin = 'round'; g.globalCompositeOperation = 'lighter'; const u = Math.min(1, fl * 1.5);
        path.forEach((line, i) => { const main = i === 0; for (const [w, a, c] of [[main ? 26 : 12, 0.10, '#8fb2ff'], [main ? 9 : 4, 0.3, '#b9d0ff'], [main ? 3 : 1.3, 0.95, '#f4f8ff']] as [number, number, string][]) { g.globalAlpha = a * u * (main ? 1 : 0.6); g.lineWidth = w; g.strokeStyle = c; g.beginPath(); line.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); } });
        g.restore();
      }
      g.fillStyle = '#cfe6ee';
      for (let i = spray.length; i--; ) { const q = spray[i]; q.vy += 1500 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.a -= dt * 1.1; if (q.a <= 0 || (q.vy > 0 && q.y > level + 4)) { spray.splice(i, 1); continue; } g.globalAlpha = q.a * 0.85; g.beginPath(); g.ellipse(q.x, q.y, q.r, q.r * (1 + Math.min(1.4, Math.abs(q.vy) / 500)), 0, 0, 7); g.fill(); }
      g.globalAlpha = 1;
      if (t > OUT && !last) { last = true; for (const f of floats) s.name.drop(f.l, f.vx, 0, f.vr); }
    },
  };
};
