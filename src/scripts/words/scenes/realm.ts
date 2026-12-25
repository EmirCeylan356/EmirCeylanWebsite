// REALM: the letters turn out to be windows. The camera goes through them into the country behind the
// page, a dragon notices, and he burns the way back open.
import { PX, clamp, ease, lerp, seg, type Program, type Scene, type Stage } from '../stage';

const OPEN = 0.3, PUSH = 1.7, IN = 3.0, TURN = 5.5, FIRE = 6.15, BURN = 6.45, OUT = 8.0;

// Drawn at half size: a painted valley at dusk. `cam` moves it, `far` is how deep we have gone.
const LAND = `uniform vec2 cam, orb; uniform float glow;
float n1(float x){ float i=floor(x),f=x-i; return mix(h1(i),h1(i+1.),f*f*(3.-2.*f)); }
float ridge(float x,float s){ float a=0.,w=.5; for(int i=0;i<5;i++){ a+=w*(1.-abs(n1(x+s)*2.-1.)); x*=2.03; w*=.5; } return a; }
float sdB(vec2 p,vec2 b){ vec2 d=abs(p)-b; return max(d.x,d.y); }
float tower(vec2 p,float w,float h){ float b=sdB(p-vec2(0.,h*.5),vec2(w,h*.5)); float roof=max(abs(p.x)-(w*1.5)*(1.-(p.y-h)/(w*5.)),max(h-p.y,p.y-h-w*5.)); float cren=sdB(p-vec2(0.,h-w*.25),vec2(w*1.25,w*.35)); return min(min(b,roof),cren); }
void main(){ ${PX} vec2 u=(p-.5*R)/R.y; u.y=-u.y; float z=cam.y; u/=1.+z*.10; float asp=R.x/R.y;
  // Sky: violet to amber, two moons, stars, long clouds.
  float h=u.y+.10; vec3 c=mix(vec3(1.,.50,.20),vec3(.62,.16,.34),smoothstep(-.05,.20,h)); c=mix(c,vec3(.16,.08,.30),smoothstep(.12,.42,h)); c=mix(c,vec3(.035,.028,.10),smoothstep(.35,.70,h));
  vec2 su=u-vec2(-.18-cam.x*.02,-.02); c+=vec3(1.,.55,.20)*(exp(-dot(su,su)*26.)*.75+exp(-dot(su,su)*5.)*.28);
  vec2 sg=u*46.; vec2 id=floor(sg); float st=smoothstep(.09,.0,length(fract(sg)-.2-.6*h22(id)))*step(.80,h2(id)); c+=st*smoothstep(.12,.40,h)*(.5+.5*sin(T*2.5+h2(id)*40.));
  float mx=min(.36,asp*.30); vec2 m=u-vec2(mx-cam.x*.02,.27); float md=length(m); float mr=.105; float ms=smoothstep(mr,mr-.004,md); float mt=fbm(m*22.); vec3 mc=mix(vec3(1.,.86,.72),vec3(.72,.50,.55),mt)*(.45+.75*smoothstep(-.10,.09,dot(m,vec2(-.8,-.5)))); c=mix(c,mc,ms)+vec3(.8,.45,.40)*exp(-max(0.,md-mr)*15.)*.25*(1.-ms);
  vec2 m2=u-vec2(mx-.15-cam.x*.024,.385); float d2=length(m2); c=mix(c,vec3(.62,.72,1.)*(.35+.8*smoothstep(-.03,.03,-m2.x-m2.y*.4)),smoothstep(.031,.028,d2));
  float cl=fbm(vec2(u.x*2.1+T*.012+cam.x*.05,u.y*9.)); c=mix(c,mix(vec3(1.,.46,.30),vec3(.36,.14,.36),smoothstep(.0,.3,h)),smoothstep(.52,.82,cl)*.62*smoothstep(-.02,.10,h));
  // Five ranges, each darker, nearer and quicker than the last, with mist lying between them.
  for(int i=0;i<5;i++){ float f=float(i), par=.10+f*f*.085, grow=1.+z*(.10+f*.16); vec2 q=vec2(u.x/grow+cam.x*par,(u.y+.10)/grow-.10); float fr=1.5+f*.75, base=.05-f*.085-z*.012*f;
    float top=base+(ridge(q.x*fr,f*19.7+3.)-.5)*(.30-f*.034); vec3 rock=mix(vec3(.58,.22,.36),vec3(.022,.016,.050),pow(f/4.,.62)); 
    float dn=top-q.y; vec2 sq=vec2(q.x*fr*2.6+dn*2.,dn*fr*2.2+f*9.); float lit=fbm(sq+vec2(.10,.0))-fbm(sq-vec2(.10,.0)); float gully=fbm(vec2(q.x*fr*7.-dn*5.,dn*6.+f)); rock*=1.+clamp(lit*3.4,-.45,.8)+(gully-.5)*.45; rock*=1.-.35*smoothstep(.0,.30,dn); rock+=vec3(.9,.36,.16)*smoothstep(.018,.0,top-q.y)*(.34-f*.055);
    if(i==2){ // The castle, on its own crag.
      vec2 k=vec2(q.x-.30-cam.x*par,q.y); k.x=u.x/grow-clamp(asp*.13,.05,.24)+cam.x*.03; float cr=-.035-abs(k.x)*1.25+(ridge(k.x*13.,7.)-.5)*.05; float above=smoothstep(-.03,.05,cr-top)*smoothstep(.22,.02,cr-q.y); top=max(top,cr); vec2 a=k-vec2(0.,-.075); float ca=min(tower(a,.017,.150),min(tower(a-vec2(-.045,-.01),.011,.100),min(tower(a-vec2(.043,-.01),.012,.118),min(tower(a-vec2(-.078,-.045),.009,.092),tower(a-vec2(.077,-.045),.009,.080))))); ca=min(ca,sdB(a-vec2(0.,.02),vec2(.080,.042)));
      float in_=smoothstep(.0015,-.0015,ca); rock=mix(rock,vec3(.10,.045,.12)*(1.+2.*(gully-.4)),above*.8); vec3 wall=mix(vec3(.17,.075,.17),vec3(.34,.13,.20),smoothstep(.01,-.02,a.x+.0)); vec2 wq=fract(a*vec2(62.,48.))-.5; vec2 wi=floor(a*vec2(62.,48.)); float win=step(abs(wq.x),.16)*step(abs(wq.y),.27)*step(.62,h2(wi+3.))*step(ca,-.004); wall+=vec3(1.,.66,.22)*win*1.25; c=mix(c,wall,in_); }
    float a=smoothstep(.0,.0035,top-q.y); 
    if(i>=3){ float tf=i==4?26.:52., tk=i==4?1.35:.55; for(int j=0;j<2;j++){ float fj=float(j), tx=q.x*tf+fj*.5, tr=abs(fract(tx)-.5), hh=h1(floor(tx)+5.+fj*31.), ty=q.y-top; float th=(.024+.040*hh)*tk, k=clamp(ty/th,0.,1.); a=max(a,smoothstep(.0,.05,(1.-k)*(.34+.10*fract(k*4.))-tr)*step(ty,th)); } }
    c=mix(c,rock,a); float mist=smoothstep(.20,-.02,abs(q.y-base+.055))*fbm(vec2(q.x*3.+T*.03*(f+1.),q.y*11.+f*5.)); c=mix(c,mix(vec3(1.,.55,.40),vec3(.34,.16,.34),f/4.),mist*(.42-f*.06)*a); }
  // Firelight on everything when he lets go.
  vec2 ob=(orb-p)/R.y; c+=vec3(1.,.42,.10)*glow*(exp(-dot(ob,ob)*7.)*.55+.10); o=vec4(c*(1.-.30*dot(u,u)),1.); }`;

// Page and valley together: `mask` holds the letters while they are windows, `fire` eats the view.
const VIEW = `uniform sampler2D land, mask; uniform vec2 mid, orb; uniform float zoom, open, fire, dark, live;
void main(){ ${PX} vec3 pg=page(p), l=texture(land,vec2(p.x/R.x,1.-p.y/R.y)).rgb; vec2 q=(p-mid)/zoom+mid; vec2 uv=q/R; float inside=step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.); float e=2.2/zoom;
  float m=texture(mask,uv).a*inside, m2=texture(mask,uv+vec2(-e,-e)/R).a*inside; vec3 c=pg*(1.-dark); float lip=max(0.,m-m2);
  c=mix(c,l*(1.-.45*lip)+vec3(1.,.80,.55)*lip*.35,m*open); if(live<.5) c=l;
  // Burning: a noisy edge that runs out from where the flame landed.
  if(fire>0.){ float d=length((p-orb)/R.yy); float n=fbm(p/R.y*7.)*.36+fbm(p/R.y*24.+T*.3)*.10; float k=fire*2.5-d-n; float gone=smoothstep(.0,.012,k); float ember=exp(-abs(k)*38.), char_=smoothstep(-.17,-.01,k); c=mix(c,c*vec3(.20,.10,.07),char_); c=mix(c,pg,gone); c+=vec3(1.,.40,.07)*ember*1.15+vec3(1.,.85,.40)*exp(-abs(k)*120.)*.8; c+=vec3(1.,.35,.08)*exp(-max(0.,-k)*8.)*(1.-gone)*.20; }
  o=vec4(c,1.); }`;

export default (): Scene => {
  let land: Program, view: Program, freed = false, tex: WebGLTexture, mid = { x: 0, y: 0 };
  let small: ReturnType<Stage['target']>;
  type P = [number, number]; const sparks: { x: number; y: number; vx: number; vy: number; t: number; l: number; r: number }[] = []; let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  /** The dragon, facing right, about four units long. `flap` moves the wings, `jaw` opens the mouth. */
  function dragon(g: CanvasRenderingContext2D, x: number, y: number, k: number, face: number, tilt: number, t: number, jaw: number, heat: number): P {
    g.save(); g.translate(x, y); g.scale(face * k, k); g.rotate(tilt); g.lineJoin = g.lineCap = 'round'; const flap = Math.sin(t * 5.2), sway = (q: number) => Math.sin(t * 5.2 - q * 2.2) * 0.07 * q; const dark = '#0d0714', rim = heat > 0.02 ? `rgba(255,${Math.round(120 + 60 * heat)},50,${0.55 + 0.45 * heat})` : 'rgba(255,140,80,.62)';
    const wing = (far: boolean) => {
      const up = flap * (far ? 0.9 : 1), a: P = [0.34, -0.12], el: P = [0.12 - 0.1 * up, -0.86 - 0.52 * up], tip: P = [-0.75, -1.05 - 1.25 * up], f1: P = [-1.25, -0.42 - 1.0 * up], f2: P = [-1.12, 0.06 - 0.62 * up], end: P = [-0.62, 0.08];
      g.beginPath(); g.moveTo(...a); g.quadraticCurveTo(el[0] + 0.12, el[1] + 0.3, ...el); g.quadraticCurveTo(el[0] - 0.36, el[1] - 0.2, ...tip); g.quadraticCurveTo(-0.76, (tip[1] + f1[1]) / 2 + 0.12, ...f1); g.quadraticCurveTo(-0.92, (f1[1] + f2[1]) / 2 + 0.06, ...f2); g.quadraticCurveTo(-0.76, (f2[1] + end[1]) / 2 - 0.04, ...end); g.closePath();
      const q = g.createLinearGradient(0, el[1], 0, 0.2); q.addColorStop(0, far ? '#1d0c22' : '#4a1428'); q.addColorStop(1, far ? '#12081a' : '#1f0b1c'); g.fillStyle = q; g.fill(); g.strokeStyle = far ? 'rgba(255,130,80,.25)' : rim; g.lineWidth = 0.022; g.stroke(); g.strokeStyle = far ? '#0a0510' : dark; g.lineWidth = 0.045; for (const p of [tip, f1, f2]) { g.beginPath(); g.moveTo(...el); g.quadraticCurveTo((el[0] + p[0]) / 2 - 0.05, (el[1] + p[1]) / 2 - 0.06, ...p); g.stroke(); } g.lineWidth = 0.08; g.beginPath(); g.moveTo(...a); g.quadraticCurveTo(el[0] + 0.12, el[1] + 0.3, ...el); g.stroke();
    };
    wing(true);
    // Body: one long taper along a curve, tail to throat.
    const spine: [number, number, number][] = [[-2.75, 0.22 + sway(2.6), 0.01], [-2.2, 0.3 + sway(2.1), 0.05], [-1.6, 0.22 + sway(1.5), 0.09], [-1.0, 0.1 + sway(0.9), 0.15], [-0.4, 0.04, 0.23], [0.15, 0.0, 0.27], [0.6, -0.08, 0.2], [0.98, -0.3, 0.13], [1.25, -0.5, 0.11], [1.5, -0.56, 0.1]];
    const at = (q: number): [number, number, number] => { const i = clamp(Math.floor(q), 0, spine.length - 2), f = q - i, p0 = spine[Math.max(0, i - 1)], p1 = spine[i], p2 = spine[i + 1], p3 = spine[Math.min(spine.length - 1, i + 2)]; return [0, 1, 2].map((c) => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * f + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * f * f + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * f * f * f)) as [number, number, number]; };
    const N = 54, top: P[] = [], low: P[] = []; for (let i = 0; i <= N; i++) { const q = (i / N) * (spine.length - 1), a = at(q), b = at(Math.min(spine.length - 1.001, q + 0.05)), z = at(Math.max(0, q - 0.05)), an = Math.atan2(b[1] - z[1], b[0] - z[0]); top.push([a[0] + Math.sin(an) * a[2], a[1] - Math.cos(an) * a[2]]); low.push([a[0] - Math.sin(an) * a[2], a[1] + Math.cos(an) * a[2]]); }
    g.fillStyle = dark; for (let i = 4; i < N - 2; i += 2) { const a = top[i], b = top[i + 2], h = 0.05 + 0.1 * Math.sin((i / N) * Math.PI); g.beginPath(); g.moveTo(...a); g.lineTo((a[0] + b[0]) / 2 - 0.05, (a[1] + b[1]) / 2 - h); g.lineTo(...b); g.fill(); }
    g.beginPath(); g.moveTo(-2.72, 0.22 + sway(2.6)); g.lineTo(-3.05, 0.02 + sway(2.9)); g.lineTo(-2.98, 0.26 + sway(2.9)); g.lineTo(-3.08, 0.46 + sway(2.9)); g.closePath(); g.fill();
    const body = g.createLinearGradient(0, -0.5, 0, 0.35); body.addColorStop(0, '#34122a'); body.addColorStop(0.55, '#160a1a'); body.addColorStop(1, '#0b0610'); g.fillStyle = body; g.beginPath(); for (const p of [...top, ...low.slice().reverse()]) g.lineTo(...p); g.closePath(); g.fill(); g.strokeStyle = rim; g.lineWidth = 0.022; g.beginPath(); for (const p of low) g.lineTo(...p); g.stroke();
    if (heat > 0.02) { const q = g.createLinearGradient(0.1, 0, 1.6, -0.5); q.addColorStop(0, 'rgba(255,90,20,0)'); q.addColorStop(1, `rgba(255,170,60,${0.9 * heat})`); g.strokeStyle = q; g.lineWidth = 0.1; g.beginPath(); for (let i = Math.round(N * 0.55); i <= N; i++) { const p = low[i], b = top[i]; g.lineTo(lerp(p[0], b[0], 0.25), lerp(p[1], b[1], 0.25)); } g.stroke(); }
    // Legs tucked under.
    g.fillStyle = dark; for (const [a, b] of [[-0.45, 0.2], [0.3, 0.2]]) { g.beginPath(); g.moveTo(a - 0.13, b - 0.06); g.quadraticCurveTo(a - 0.16, b + 0.26, a - 0.42, b + 0.28); g.lineTo(a - 0.56, b + 0.24); g.lineTo(a - 0.46, b + 0.36); g.lineTo(a - 0.3, b + 0.38); g.quadraticCurveTo(a + 0.06, b + 0.3, a + 0.15, b - 0.06); g.fill(); }
    // Head: horns, brow, two jaws.
    g.save(); g.translate(1.5, -0.56); g.rotate(0.14); g.fillStyle = '#e9c9a2'; for (const [a, b, c, d] of [[-0.02, -0.1, -0.52, -0.3], [0.06, -0.12, -0.36, -0.42]]) { g.beginPath(); g.moveTo(a + 0.05, b); g.quadraticCurveTo((a + c) / 2, b - 0.16, c, d); g.quadraticCurveTo((a + c) / 2 - 0.02, b - 0.04, a - 0.06, b + 0.05); g.fill(); }
    g.fillStyle = body; g.save(); g.rotate(jaw * 0.5); g.beginPath(); g.moveTo(-0.08, 0.06); g.quadraticCurveTo(0.16, 0.18, 0.5, 0.08); g.lineTo(0.5, 0.045); g.lineTo(0.0, 0.0); g.closePath(); g.fill(); g.fillStyle = '#f4e4cc'; for (const q of [0.24, 0.34, 0.44]) { g.beginPath(); g.moveTo(q - 0.025, 0.05); g.lineTo(q, -0.02); g.lineTo(q + 0.025, 0.05); g.fill(); } g.restore();
    g.save(); g.rotate(-jaw * 0.22); g.fillStyle = '#26101f'; g.beginPath(); g.moveTo(-0.14, 0.05); g.quadraticCurveTo(-0.14, -0.15, 0.08, -0.16); g.quadraticCurveTo(0.2, -0.15, 0.3, -0.07); g.quadraticCurveTo(0.5, -0.09, 0.6, 0.0); g.quadraticCurveTo(0.6, 0.06, 0.52, 0.055); g.lineTo(0.0, 0.04); g.closePath(); g.fill(); g.strokeStyle = rim; g.lineWidth = 0.02; g.stroke(); g.fillStyle = '#f4e4cc'; for (const q of [0.26, 0.38, 0.5]) { g.beginPath(); g.moveTo(q - 0.025, 0.045); g.lineTo(q, 0.12); g.lineTo(q + 0.025, 0.045); g.fill(); }
    g.fillStyle = '#ffd24a'; g.shadowColor = '#ff9a2e'; g.shadowBlur = 12; g.beginPath(); g.moveTo(0.08, -0.07); g.quadraticCurveTo(0.15, -0.13, 0.22, -0.05); g.quadraticCurveTo(0.14, -0.03, 0.08, -0.07); g.fill(); g.shadowBlur = 0; g.fillStyle = dark; g.fillRect(0.145, -0.1, 0.02, 0.06); g.restore(); g.restore();
    wing(false); g.restore();
    const c = Math.cos(tilt), n = Math.sin(tilt), mx = 1.98, my = -0.46; return [x + face * k * (mx * c - my * n), y + k * (mx * n + my * c)];
  }

  return {
    length: 8.9,
    build(s) { land = s.program(LAND); view = s.program(VIEW); tex = s.texture(); small = s.target(s.W * s.H > 1.4e6 ? 0.5 : 0.7); },
    start(s) { mid = s.at(s.name.word.find((l) => l.ch === 'E') ?? s.name.word[0]); }, // the middle bar of the E: solid all the way in
    frame(s, t, dt) {
      const g = s.g, W = s.W, H = s.H, word = s.name.word, open = ease.io(seg(t, OPEN, OPEN + 0.9)), push = ease.in(seg(t, PUSH, IN)), zoom = Math.exp(push * 4.6), live = t < IN ? 1 : 0;
      const fly = seg(t, OPEN, OUT), cam = { x: fly * 1.5, y: ease.out(seg(t, PUSH, OUT)) * 1.5 };
      // The dragon crosses far away first; then he comes round, close, and stops in front of us.
      const near = seg(t, 4.35, TURN), wide = W >= 760, K = Math.min(H * 0.17, W * (wide ? 0.13 : 0.155)), heat = ease.in(seg(t, TURN - 0.1, FIRE)) * (1 - seg(t, BURN + 0.75, BURN + 1.05)), fire = clamp((t - BURN) / (OUT - BURN)), orb = { x: W * (wide ? 0.72 : 0.62), y: H * 0.62 };
      s.wipe();
      if (live) { for (const l of word) { const c = s.at(l); s.letter(l, c.x, c.y, 1, 0); } s.upload(tex, s.top); s.wipe(); }
      s.compose(dt, { letters: true }); if (!freed) for (const l of word) l.o = live && open < 1 ? 1 : 0;
      small.paint(land, t, { cam: [cam.x, cam.y], orb: [orb.x, orb.y], glow: heat * 0.8 });
      s.fill(view, t, { land: small.t, mask: tex, mid: [mid.x, mid.y], orb: [orb.x, orb.y], zoom, open, fire: t > BURN ? fire : 0, dark: open * 0.72, live });
      const leave = seg(t, BURN + 0.72, BURN + 1.75);
      if (t > IN - 0.15 && t < 4.7) { const u = seg(t, IN - 0.15, 4.6); g.globalAlpha = seg(u, 0, 0.12); dragon(g, lerp(W + K, -K, u), H * 0.34 - Math.sin(u * 3.1) * H * 0.1, K * 0.24, -1, -0.05, t * 1.2, 0, 0); g.globalAlpha = 1; }
      if (near > 0 && leave < 1) {
        const e = ease.out(near), x = lerp(-K * 3.2, W * (wide ? 0.33 : 0.36), e) + ease.in(leave) * (W + K * 3), y = lerp(H * 0.12, H * 0.42, e) - leave * leave * H * 0.42 + Math.sin(t * 2.6) * K * 0.08, jaw = ease.back(seg(t, TURN - 0.05, FIRE)) * (1 - seg(t, BURN + 0.65, BURN + 0.8)); const m = dragon(g, x, y, K, 1, 0.1 * (1 - e) + 0.1 * jaw - 0.3 * Math.sin(Math.min(1, leave * 1.6) * 1.57), t, clamp(jaw, 0, 1.1), heat);
        const blow = seg(t, FIRE, FIRE + 0.2) * (1 - seg(t, BURN + 0.55, BURN + 0.8)); if (blow > 0) for (let i = 0; i < Math.round(420 * dt); i++) { const a = Math.atan2(orb.y - m[1], orb.x - m[0]) + (rnd() - 0.5) * 0.34, v = Math.hypot(orb.x - m[0], orb.y - m[1]) * (1.7 + rnd() * 1.3); sparks.push({ x: m[0], y: m[1], vx: Math.cos(a) * v, vy: Math.sin(a) * v, t, l: 0.4 + rnd() * 0.35, r: K * (0.09 + rnd() * 0.12) }); }
        g.globalAlpha = 1;
      }
      g.globalCompositeOperation = 'lighter'; for (let i = sparks.length; i--;) { const p = sparks[i], u = (t - p.t) / p.l; if (u >= 1) { sparks.splice(i, 1); continue; } p.vy -= 240 * dt; p.x += p.vx * dt * (1 - u * 0.4); p.y += p.vy * dt * (1 - u * 0.4); const r = p.r * (0.5 + u * 2.6), q = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r), hot = 1 - u; q.addColorStop(0, `rgba(255,${Math.round(90 + 140 * hot)},${Math.round(20 + 130 * hot * hot)},${0.42 * hot})`); q.addColorStop(1, 'rgba(255,60,10,0)'); g.fillStyle = q; g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.fill(); } g.globalCompositeOperation = 'source-over';
      if (t > OUT - 0.75 && !freed) { freed = true; word.forEach((l, i) => s.name.drop(l, (i - (word.length - 1) / 2) * 120, -260 - (i % 2) * 120, (i - 2) * 70)); }
    },
  };
};
