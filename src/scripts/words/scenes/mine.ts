// MINE: the dot of the İ turns out to be the light on something buried. Three beeps, one moment of
// quiet, and every letter on the page is somewhere else.
import { PX, clamp, dice, ease, lerp, seg, type Program, type Scene, type Stage } from '../stage';

const BEEPS = [0.55, 1.15, 1.6], CLICK = 1.95, BOOM = 2.3;

// A ball of burning gas, marched through its own noise. Drawn small and enlarged: smoke has no edges.
const FIRE = `uniform vec2 at; uniform float size, age;
float h3(vec3 q){ q=fract(q*.1031); q+=dot(q,q.zyx+31.32); return fract((q.x+q.y)*q.z); }
float n3(vec3 q){ vec3 i=floor(q),f=fract(q); f=f*f*(3.-2.*f); vec2 e=vec2(0.,1.);
  return mix(mix(mix(h3(i),h3(i+e.yxx),f.x),mix(h3(i+e.xyx),h3(i+e.yyx),f.x),f.y),mix(mix(h3(i+e.xxy),h3(i+e.yxy),f.x),mix(h3(i+e.xyy),h3(i+e.yyy),f.x),f.y),f.z); }
float f3(vec3 q){ float a=.55,s=0.; for(int i=0;i<4;i++){ s+=a*n3(q); q=q*2.07+vec3(3.1,1.7,5.3); a*=.5; } return s; }
float rad(){ return .34+.66*(1.-exp(-age*5.5))+age*.10; }
float dens(vec3 q){ float r=rad(); q.y-=age*.13; float l=length(q/vec3(1.12,.94,1.)); if(l>r*1.35) return 0.;
  float n=f3(q*(2.5+age*.35)+normalize(q+.001)*-age*.55-vec3(0.,age*.5,0.)); return (r*.82-l)/r+(n-.50-age*.035)*(1.75+age*.55); }
vec3 burn(float h){ vec3 c=mix(vec3(.030,.027,.032),vec3(.42,.035,.05),smoothstep(.05,.32,h)); c=mix(c,vec3(.95,.20,.07),smoothstep(.26,.52,h)); c=mix(c,vec3(1.,.58,.14),smoothstep(.48,.74,h)); return mix(c,vec3(1.,.90,.62),smoothstep(.72,1.,h)); }
void main(){ ${PX}
  vec2 v=(p-at)/size; v.y=-v.y; if(length(v)>2.){ o=vec4(0.); return; }
  float jit=h2(gl_FragCoord.xy+floor(T*60.)), st=.092; vec3 c=vec3(0.); float a=0.;
  float hot=exp(-age*1.55), thin=1.-smoothstep(.9,2.9,age);
  for(int i=0;i<30;i++){
    vec3 q=vec3(v,1.35-(float(i)+jit)*st); float d=dens(q); if(d<=0.) continue;
    float lit=clamp((d-dens(q+vec3(-.16,.22,.14)))*1.5+.42,0.,1.);
    float heat=clamp((d*.95+.22)*hot*1.9+(.30-abs(f3(q*3.4+7.)-.5)*3.2)*hot*.9,0.,1.);
    vec3 e=burn(heat)*(1.+heat*1.1)+vec3(.115,.108,.122)*lit*(1.-heat);
    float k=clamp(d*3.2,0.,1.)*thin*(1.-a)*.52; c+=e*k; a+=k; if(a>.97) break;
  }
  o=vec4(min(c,vec3(1.)),a);
}`;

const BLAST = `uniform vec2 at; uniform float led, armed, pinch, wave, power, age, size; uniform vec2 jolt; uniform sampler2D fire;
void main(){ ${PX}
  vec2 q=p+jolt, d=q-at; float l=length(d); vec2 n=d/max(l,1.);
  q+=n*pinch*70.*exp(-l/260.);                                         // the breath in
  float w=(l-wave)/(26.+wave*.06), ring=exp(-w*w)*power; q-=n*ring*46.;  // the shock front bends the page
  vec2 haze=vec2(noise(p/38.+vec2(0.,T*3.)),noise(p/38.+vec2(9.,T*3.)))-.5; float near=exp(-l*l/(size*size*2.2)); q+=haze*near*18.*smoothstep(0.,.3,age)*exp(-max(0.,age)*.7);
  vec3 c=vec3(page(q-n*ring*9.).r,page(q).g,page(q+n*ring*9.).b);
  c*=1.-.45*armed*smoothstep(80.,R.x*.6,l);
  c+=vec3(.95,.10,.18)*led*(exp(-l/70.)*.55+exp(-l/420.)*(.10+.5*luma(c)));
  if(age>=0.){
    vec4 f=texture(fire,vec2(p.x/R.x,1.-p.y/R.y));
    float glow=exp(-age*3.4); c+=vec3(1.,.42,.12)*glow*exp(-l/(size*1.9))*(.42+.9*luma(c))+vec3(1.,.8,.6)*ring*.16;
    float soot=smoothstep(size*1.25,size*.1,l+(fbm(p/50.)-.5)*size*.7)*smoothstep(.1,.6,age)*(1.-smoothstep(2.4,3.5,age));
    c*=1.-.8*soot; float ember=smoothstep(.66,.80,noise(p/7.))*smoothstep(.5,.75,noise(p/40.+T*.6)); c+=vec3(1.,.30,.08)*ember*soot*exp(-age*.9)*1.5;
    c=c*(1.-f.a)+f.rgb;
  }
  o=vec4(c,1.);
}`;

export default (): Scene => {
  let fire: Program, blast: Program, target: ReturnType<Stage['target']>, at = { x: 0, y: 0 }, size = 300, gone = false;
  const rnd = dice(11);
  const bits = Array.from({ length: 120 }, (_, i) => { const a = rnd() * 6.2832, v = 300 + 1500 * rnd() ** 1.6; return { x: 0, y: 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 260, life: 0.5 + rnd() * 1.5, w: 1 + rnd() * 2.6, rock: i % 5 === 0, r: rnd() * 6, k: 5 + rnd() * 13 }; });

  return {
    length: 6.1,
    build(s) { fire = s.program(FIRE); blast = s.program(BLAST); },
    start(s) {
      const i = s.name.word.find((l) => /[Iİ]/i.test(l.ch)) ?? s.name.word[0], c = s.at(i), em = s.name.em;
      at = { x: c.x, y: c.y - em * 0.47 }; size = Math.min(s.W * 0.52, s.H * 0.5); target = s.target(0.42);
    },
    frame(s, t, dt) {
      const g = s.g, em = s.name.em; s.wipe();
      const age = t - BOOM, led = age > 0 ? 0 : Math.max(...BEEPS.map((b) => (t > b ? Math.exp(-(t - b) * 6.5) : 0)), t > CLICK && t < CLICK + 0.09 ? 0.7 : 0);
      if (age > 0 && !gone) {
        gone = true;
        // Everything leaves from the dot, near letters hardest.
        for (const l of s.name.letters) {
          const c = s.at(l), dx = c.x - at.x, dy = c.y - (at.y + em * 0.55), d = Math.max(40, Math.hypot(dx, dy)), v = 700 + 1500 * Math.exp(-d / (s.W * 0.35)), turn = rnd() - 0.5;
          s.name.drop(l, (dx / d) * v + turn * 500, Math.min(-500, (dy / d) * v * 0.6 - 900), (turn > 0 ? 1 : -1) * (300 + rnd() * 700));
        }
        s.stir({ splat: [at.x, at.y, 0, 0, 2.4, 420] });
      }
      // The letters start to shake once they have understood.
      if (age < 0) for (const [i, l] of s.name.word.entries()) { const k = seg(t, 1.6, BOOM) * 3.2; l.r = Math.sin(t * 61 + i * 2) * k * 0.6; l.dx = l.tx + Math.sin(t * 83 + i) * k * 0.6; }
      s.compose(dt);
      if (age > 0) target.paint(fire, t, { at: [at.x, at.y + em * 0.3], size, age });
      const j = age > 0 ? 30 * Math.exp(-age * 3.1) : 0;
      s.fill(blast, t, {
        at: [at.x, at.y], led, armed: ease.io(seg(t, 0, 0.5)) * (1 - seg(age, 0, 0.15)), pinch: age < 0 ? ease.in(seg(t, CLICK, BOOM)) : -Math.exp(-age * 9),
        wave: age > 0 ? age * 1750 : 0, power: age > 0 ? Math.exp(-age * 1.9) : 0, age: age > 0 ? age : -1, size, fire: target.t,
        jolt: [Math.sin(t * 71) * j + Math.sin(t * 43) * j * 0.5, Math.cos(t * 63) * j],
      });
      if (age < 0) {
        // The dot itself, and a ring for each beep.
        const r = em * 0.079;
        g.fillStyle = `rgb(${Math.round(lerp(92, 255, led))},${Math.round(lerp(10, 60, led))},${Math.round(lerp(22, 80, led))})`; g.shadowColor = '#E03050'; g.shadowBlur = 50 * led;
        g.globalAlpha = seg(t, 0.15, 0.35); g.beginPath(); g.arc(at.x + s.name.word.reduce((a, l) => a + (/[Iİ]/i.test(l.ch) ? l.dx - l.tx : 0), 0), at.y, r, 0, 7); g.fill(); g.shadowBlur = 0;
        g.globalAlpha = 0.5 * led + 0.15; g.fillStyle = '#fff'; g.beginPath(); g.arc(at.x - r * 0.32, at.y - r * 0.34, r * 0.22, 0, 7); g.fill();
        for (const b of BEEPS) { const u = seg(t, b, b + 0.8); if (u > 0 && u < 1) { g.globalAlpha = (1 - u) ** 1.5 * 0.9; g.strokeStyle = '#E03050'; g.lineWidth = 3.5 * (1 - u) + 0.5; g.beginPath(); g.arc(at.x, at.y, r + ease.out(u) * em * 1.5, 0, 7); g.stroke(); } }
        g.globalAlpha = 1; return;
      }
      // Sparks and rubble.
      for (const b of bits) {
        const q = age / b.life; if (q > 1) continue;
        const drag = Math.exp(-dt * (b.rock ? 0.6 : 1.7)); b.vx *= drag; b.vy = b.vy * drag + (b.rock ? 1900 : 900) * dt; b.x += b.vx * dt; b.y += b.vy * dt;
        const x = at.x + b.x, y = at.y + b.y;
        if (b.rock) { g.globalAlpha = Math.min(1, age * 7) * (1 - q ** 4); g.save(); g.translate(x, y); g.rotate(b.r + age * 9); g.fillStyle = q < 0.25 ? '#b8431f' : '#2a272b'; g.beginPath(); g.moveTo(-b.k, -b.k * 0.3); g.lineTo(b.k * 0.2, -b.k * 0.8); g.lineTo(b.k * 0.9, b.k * 0.2); g.lineTo(-b.k * 0.2, b.k * 0.7); g.fill(); g.restore(); continue; }
        g.globalAlpha = clamp((1 - q) * 1.6); g.strokeStyle = q < 0.2 ? '#fff0c8' : q < 0.55 ? '#ffa53d' : '#e0402a'; g.lineWidth = b.w * (1 - q * 0.6); g.lineCap = 'round';
        g.beginPath(); g.moveTo(x, y); g.lineTo(x - b.vx * 0.028, y - b.vy * 0.028); g.stroke();
      }
      g.globalAlpha = 1;
    },
  };
};
