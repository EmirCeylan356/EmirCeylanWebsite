// REALM: the letters turn out to be windows. The camera goes through them into the country behind the
// page, a dragon notices, and burns the way back open. Valley and dragon are rendered in Blender
// (scripts/word-art/valley.py, dragon.py); depth, mist and fire are made here.
import { cell, sheet } from '../art';
import cells from '../dragon.json';
import { PX, clamp, ease, lerp, seg, type Program, type Scene, type Stage } from '../stage';

const OPEN = 0.3, PUSH = 1.7, IN = 3.0, TURN = 5.5, FIRE = 6.15, BURN = 6.45, OUT = 8.0;

// Four pictures behind each other: sky, far range, castle, firs. `cam` slides and grows them apart.
const LAND = `uniform sampler2D art; uniform vec2 cam, orb; uniform float glow, have;
vec4 layer(float i, vec2 u, float pan, float grow){ float k=1.+.10+cam.y*grow; u=(u-vec2(.5,.60))/k+vec2(.5,.60)+vec2(cam.x*pan,0.); if(u.y>1.||u.y<0.) { if(i>0.&&u.y<0.) return vec4(0.); u.y=clamp(u.y,0.,1.); } return texture(art,vec2(clamp(u.x,.001,.999),(i+clamp(u.y,.0015,.9985))*.25)); }
float mist(vec2 u, float y, float h, float v, float s){ float b=exp(-pow((u.y-y)/h,2.)); vec2 q=vec2(u.x*3.2*s+T*v,u.y*8.*s); return b*smoothstep(.30,.80,fbm(q+fbm(q*.8-T*v*.5)*1.1)); }
void main(){ ${PX}
  float k=max(R.x/1792.,R.y/1008.); vec2 u=(p-.5*R)/(k*vec2(1792.,1008.))+vec2(R.x<R.y?.605:.5,.5);
  if(have<.5){ o=vec4(mix(vec3(.06,.03,.13),vec3(.75,.30,.18),u.y),1.); return; }
  vec3 c=layer(0.,u,.004,.012).rgb; vec4 a;
  a=layer(1.,u,.012,.035); c=c*(1.-a.a)+a.rgb; c=mix(c,vec3(.80,.36,.30),mist(u,.60,.075,.020,1.)*.42);
  a=layer(2.,u,.024,.085); c=c*(1.-a.a)+a.rgb; c=mix(c,vec3(.56,.23,.27),mist(u,.70,.070,-.034,1.3)*.50);
  a=layer(3.,u,.070,.300); c=c*(1.-a.a)+a.rgb; c=mix(c,vec3(.34,.14,.22),mist(u,.90,.09,.06,1.6)*.30);
  // Embers of evening light in the air, and firelight on everything when it comes.
  vec2 g=vec2(p.x+sin(p.y*.012+T*.6)*26.,p.y+T*13.)/74.; vec2 id=floor(g); c+=vec3(1.,.66,.34)*smoothstep(.035,.0,length(fract(g)-.2-.6*h22(id)))*step(.66,h2(id))*(.5+.5*sin(T*2.+h2(id)*50.))*.55*smoothstep(.35,.8,u.y);
  vec2 ob=(orb-p)/R.y; float near_=exp(-dot(ob,ob)*5.); c+=glow*(c*vec3(2.0,.9,.4)*(near_*1.0+.10)+vec3(.45,.14,.03)*near_*.35)+(h2(p+T)-.5)*.018;
  o=vec4(c,1.); }`;
// The breath: a jet that opens as it goes, boiling along its length, white where it is hottest.
const JET = `uniform vec2 from, to; uniform float front, tail, size;
void main(){ ${PX}
  vec2 ax=to-from; float L=length(ax); ax/=L; vec2 q=p-from; float x=dot(q,ax)/L, y=dot(q,vec2(-ax.y,ax.x))/L;
  float bow=.055*x*x; y+=bow; float w=mix(.012,.21,pow(clamp(x,0.,1.4),.82))*size; vec2 f=vec2(x*5.2-T*8.5,y/w*1.05); float n1=fbm(f+vec2(0.,T*.7)), n2=fbm(f*2.3+n1*2.2-vec2(T*3.,0.)); float n=n1*.62+n2*.38;
  float body=1.-abs(y)/w*(.82+.25*n)-(1.-n)*mix(.25,1.25,smoothstep(0.,.9,x)); body+=.42;
  float on=smoothstep(-.004,.02,x)*smoothstep(front,front-.16,x+(n-.5)*.22)*smoothstep(tail-.05,tail+.16,x+(n-.5)*.2);
  // Where it lands it spreads.
  float hit=length(p-to)/L; float burst=smoothstep(.86,1.02,front)*smoothstep(1.02,.55,tail)*smoothstep(.40*size,.0,hit+(.5-n)*.30);
  float h=max(body*on,burst*(.45+n*.8)); h=clamp(h,0.,1.4);
  vec3 c=mix(vec3(.10,.008,.004),vec3(.95,.16,.020),smoothstep(.04,.34,h)); c=mix(c,vec3(1.,.52,.08),smoothstep(.30,.62,h)); c=mix(c,vec3(1.,.90,.52),smoothstep(.58,.98,h)); c=mix(c,vec3(1.,.99,.90),smoothstep(.95,1.25,h));
  float a=smoothstep(.02,.30,h); vec2 far_=vec2(max(0.,max(-x,x-front)),max(0.,abs(y)-w*.6)); float halo=exp(-length(far_)*7.)*.42*step(.01,front-tail)*smoothstep(0.,.3,front)*smoothstep(1.1,.7,tail);
  o=vec4(c*a+vec3(1.,.30,.05)*halo*(1.-a*.7),a); }`;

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
  let art: ImageBitmap | null = null, calm: ImageBitmap | null = null, angry: ImageBitmap | null = null, plates: WebGLTexture, jet: Program;
  type P = [number, number];

  /** The dragon in a cell `w` wide around x, y. `beat` counts wingbeats, `fury` opens the jaws. Returns where its mouth is. */
  function dragon(g: CanvasRenderingContext2D, x: number, y: number, w: number, face: number, tilt: number, beat: number, fury: number): P {
    const i = Math.floor((((beat % 1) + 1) % 1) * cells.n), h = (w * cells.h) / cells.w, a = g.globalAlpha; g.save(); g.translate(x, y); g.scale(face, 1); g.rotate(tilt); g.imageSmoothingQuality = 'high';
    for (const [s, k] of [[calm, 1], [angry, fury]] as const) if (k > 0.01) { g.globalAlpha = a * k; cell(g, s, i, 6, cells.w, cells.h, w); } g.restore();
    const at = cells.mouth[i + (fury > 0.5 ? cells.n : 0)], mx = (at[0] - 0.5) * w, my = (at[1] - 0.5) * h, c = Math.cos(tilt), n = Math.sin(tilt); return [x + face * (mx * c - my * n), y + mx * n + my * c];
  }

  return {
    length: 8.9,
    build(s) { land = s.program(LAND); view = s.program(VIEW); tex = s.texture(); small = s.target(Math.min(0.8, 1400 / s.cv.width)); // the pictures hold no more than this
      jet = s.program(JET); plates = s.texture(); },
    async load() { [art, calm, angry] = await Promise.all([sheet('valley'), sheet('dragon'), sheet('dragon-fire')]); },
    start(s) { mid = s.at(s.name.word.find((l) => l.ch === 'E') ?? s.name.word[0]); }, // the middle bar of the E: solid all the way in
    frame(s, t, dt) {
      const g = s.g, W = s.W, H = s.H, word = s.name.word, open = ease.io(seg(t, OPEN, OPEN + 0.9)), push = ease.in(seg(t, PUSH, IN)), zoom = Math.exp(push * 4.6), live = t < IN ? 1 : 0;
      const fly = seg(t, OPEN, OUT), cam = { x: fly * 1.5, y: ease.out(seg(t, PUSH, OUT)) * 1.5 };
      // The dragon crosses far away first; then he comes round, close, and stops in front of us.
      const near = seg(t, 4.35, TURN), wide = W >= 760, K = Math.min(H * 0.17, W * (wide ? 0.13 : 0.155)), heat = ease.in(seg(t, TURN - 0.1, FIRE)) * (1 - seg(t, BURN + 0.75, BURN + 1.05)), fire = clamp((t - BURN) / (OUT - BURN)), orb = { x: W * (wide ? 0.72 : 0.62), y: H * 0.62 };
      s.wipe();
      if (live) { for (const l of word) { const c = s.at(l); s.letter(l, c.x, c.y, 1, 0); } s.upload(tex, s.top); s.wipe(); }
      s.compose(dt, { letters: true }); if (!freed) for (const l of word) l.o = live && open < 1 ? 1 : 0;
      small.paint(land, t, { art: plates, have: s.show(plates, art) ? 1 : 0, cam: [cam.x, cam.y], orb: [orb.x, orb.y], glow: heat * 0.8 });
      s.fill(view, t, { land: small.t, mask: tex, mid: [mid.x, mid.y], orb: [orb.x, orb.y], zoom, open, fire: t > BURN ? fire : 0, dark: open * 0.72, live });
      const leave = seg(t, BURN + 0.72, BURN + 1.75);
      if (t > IN - 0.15 && t < 4.7) { const u = seg(t, IN - 0.15, 4.6); g.globalAlpha = seg(u, 0, 0.12) * 0.92; dragon(g, lerp(W + K, -K, u), H * 0.30 - Math.sin(u * 3.1) * H * 0.1, K * 1.5, -1, -0.05, t * 1.15, 0); g.globalAlpha = 1; }
      if (near > 0 && leave < 1) { // one beat every 1.21 s, in time with the sound
        const e = ease.out(near), w = K * 5.9, x = lerp(-K * 3.4, W * (wide ? 0.35 : 0.34), e) + ease.in(leave) * (W + K * 4), y = lerp(H * 0.10, H * 0.40, e) - leave * leave * H * 0.42 + Math.sin(t * 2.6) * K * 0.08, fury = ease.io(seg(t, TURN + 0.1, FIRE - 0.12)) * (1 - ease.io(seg(t, BURN + 0.62, BURN + 0.82)));
        const m = dragon(g, x, y, w, 1, 0.12 * (1 - e) + 0.07 * fury - 0.3 * Math.sin(Math.min(1, leave * 1.6) * 1.57), t * 0.8278 + 0.1, fury);
        const front = 1.15 * ease.out(seg(t, FIRE - 0.02, FIRE + 0.32)), tail = 1.2 * ease.in(seg(t, BURN + 0.42, BURN + 0.9));
        if (front > 0 && tail < 1.19) { s.fill(jet, t, { from: m, to: [orb.x, orb.y], front, tail, size: 1 }); const q = g.createRadialGradient(m[0], m[1], 0, m[0], m[1], K * 0.75), a = seg(front, 0, 0.3) * (1 - seg(tail, 0, 0.2)); q.addColorStop(0, `rgba(255,236,180,${0.95 * a})`); q.addColorStop(0.22, `rgba(255,150,50,${0.55 * a})`); q.addColorStop(1, 'rgba(255,70,10,0)'); g.globalCompositeOperation = 'lighter'; g.fillStyle = q; g.fillRect(m[0] - K, m[1] - K, K * 2, K * 2); g.globalCompositeOperation = 'source-over'; }
      }
      if (t > OUT - 0.75 && !freed) { freed = true; word.forEach((l, i) => s.name.drop(l, (i - (word.length - 1) / 2) * 120, -260 - (i % 2) * 120, (i - 2) * 70)); }
    },
  };
};
