// ALIEN: a saucer comes for the word, lifts it letter by letter, finds that letters do not agree
// with it, and leaves without them.
import { PX, clamp, ease, lerp, seg, type Program, type Scene, type Stage } from '../stage';

const BEAM = 1.75, LIFT = 2.15, STEP = 0.42, UP = 1.05;

// Darkness over the page with a cone of light cut out of it.
const LIGHT = `uniform vec2 ship; uniform float open, dark, wide, base, top;
void main(){ ${PX}
  float k=(p.y-ship.y)/(base-ship.y), half_=mix(top,wide,clamp(k,0.,1.)), x=(p.x-ship.x)/half_;
  float inside=smoothstep(1.,.80,abs(x))*step(0.,k)*smoothstep(1.06,.98,k+x*x*.05), core=exp(-x*x*3.2);
  float reach=smoothstep(open*1.25,open*1.25-.12,k);
  float rings=pow(.5+.5*sin(k*44.+T*11.-x*x*2.2),5.);
  float n=noise(vec2(p.x/26.+sin(p.y/60.),p.y/90.+T*2.6));
  vec2 g=vec2(p.x+sin(p.y*.02+T)*8., p.y+T*150.)/22.; vec2 id=floor(g); float mote=smoothstep(.13,.02,length(fract(g)-.2-.6*h22(id)))*step(.86,h2(id));
  float b=inside*reach*open;
  vec3 teal=vec3(.059,.70,.82), pale=vec3(.72,1.,.98);
  vec3 c=teal*b*(.16+.20*core+.20*rings*(.4+.6*core)+.12*n)+pale*b*(mote*.8+.10*core*core);
  vec2 e=(p-vec2(ship.x,base))/vec2(wide*1.12,wide*.15); c+=teal*exp(-dot(e,e)*2.2)*open*.55*smoothstep(.8,1.,open); // the pool of light
  float edge=smoothstep(.10,0.,abs(abs(x)-.90))*step(0.,k)*step(k,1.)*reach; c+=pale*edge*.12*open;
  o=vec4(c, dark*(1.-.88*b));
}`;

const SHIP = `uniform vec2 at; uniform float rad, roll, pitch, glow, blink, chew, sick, look, streak; uniform vec2 dir;
mat2 rot(float a){ float s=sin(a),c=cos(a); return mat2(c,-s,s,c); }
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float ell(vec2 q,vec2 r){ float k0=length(q/r),k1=length(q/(r*r)); return k0*(k0-1.)/k1; }
float hull(vec3 q){
  vec2 r=vec2(length(q.xz),q.y);
  float d=ell(r,vec2(1.,.135)); d=smin(d,ell(r-vec2(0.,.07),vec2(.62,.17)),.10); d=smin(d,ell(r+vec2(0.,.08),vec2(.55,.15+chew*.10)),.09+chew*.06);
  d=min(d,length(r-vec2(.985,0.))-.026);                       // rim
  d=max(d,-(length(r-vec2(.43,.215))-.022));                   // collar groove
  d=max(d,-(length((r+vec2(0.,.245+chew*.09))/vec2(1.,.45))-.27)); // hatch
  float a=atan(q.z,q.x)*8./3.1416, seam=abs(fract(a)-.5); d+=.0035*smoothstep(.04,.0,seam)*smoothstep(.40,.50,r.x)*step(r.x,.95);
  return d*.8;
}
float alien(vec3 q){
  q.y-=.02*sin(T*2.3); q.xy*=rot(.10*sin(T*1.7)+sick*.16*sin(T*31.)); q.y-=.385; q.yz*=rot(-look*.42);
  float head=length(q/vec3(.135,.165+.02*chew,.13)); head=(head-1.)*.13;
  head=smin(head,length(q-vec3(0.,-.115,0.))-.062,.06);
  float body=length((q-vec3(0.,-.27,.0))/vec3(1.15,1.,1.))-.105;
  return min(head,body);
}
vec3 env(vec3 d){
  float y=d.y; vec3 c=mix(vec3(.018,.018,.024),vec3(.10,.10,.13),smoothstep(-.2,1.,y));
  c+=vec3(.90,.95,1.)*smoothstep(.62,.80,y)*smoothstep(.98,.84,y)*.75;                 // a long softbox above
  c+=vec3(.88,.12,.22)*exp(-pow((y+.06)*7.,2.))*.62; c+=vec3(.20,.22,.27)*smoothstep(.1,-.7,y);                                     // the page's crimson at the horizon
  c+=vec3(.05,.62,.72)*smoothstep(-.15,-.9,y)*(.16+.9*glow); return c;
}
void main(){ ${PX}
  vec2 v=(p-at)/rad; v-=dir*dot(v,dir)*streak; v.y=-v.y; vec2 v0=v;
  if(dot(v,v)>3.2){ o=vec4(0.); return; }
  float ang=roll; v*=rot(ang);
  vec3 ro=vec3(v*1.02,-3.), rd=normalize(vec3(v*.055,1.)); ro.yz*=rot(-.15-pitch); rd.yz*=rot(-.15-pitch);
  float t=1.8, d=1., near=9.; vec3 q;
  for(int i=0;i<56;i++){ q=ro+rd*t; d=hull(q); near=min(near,d); if(d<.0012||t>4.6) break; t+=d; }
  vec4 col=vec4(0.); bool hit=d<.004;
  // The glass dome, solved exactly.
  vec3 dc=vec3(0.,.215,0.); float br=.405; vec3 oc=ro-dc; float b=dot(oc,rd), disc=b*b-dot(oc,oc)+br*br, tg=disc>0.?-b-sqrt(disc):9.;
  if(hit){
    vec2 e=vec2(.0012,0.); vec3 n=normalize(vec3(hull(q+e.xyy)-hull(q-e.xyy),hull(q+e.yxy)-hull(q-e.yxy),hull(q+e.yyx)-hull(q-e.yyx)));
    vec3 r=reflect(rd,n); float r2=length(q.xz), fres=pow(1.-max(0.,-dot(n,rd)),4.);
    float brushed=.88+.24*noise(vec2(atan(q.z,q.x)*60.,r2*7.));
    vec3 m=env(r)*(.62+.5*fres)*brushed+vec3(.030,.031,.038)+vec3(.5,.55,.6)*pow(max(0.,dot(n,normalize(vec3(-.5,.8,-.6)))),3.)*.13;
    // Running lights round the rim, white with one crimson.
    float a=(atan(q.z,q.x)+T*.55)*12./6.2832, id=mod(floor(a),12.), f=abs(fract(a)-.5);
    float lamp=smoothstep(.19,.10,length(vec2(f,(r2-.80)*2.6)));
    float on=.30+.70*pow(.5+.5*sin(T*7.-id*1.571),3.); m=mix(m,(mod(id,3.)<.5?vec3(1.,.16,.28):vec3(.80,1.,1.))*(1.15*on),lamp);
    // Hatch and belly glow.
    float belly=smoothstep(.31,.0,r2)*step(q.y,-.06); m+=mix(vec3(.06,.75,.86),vec3(.55,.95,.35),sick)*belly*(.10+2.0*glow+chew*.6+sick*.5);
    col=vec4(m,1.);
  }
  if(tg<t){
    vec3 g=ro+rd*tg, n=(g-dc)/br; if(g.y>.205){
      vec4 in_=col; float ta=tg, da=1.; vec3 qa;
      for(int i=0;i<30;i++){ qa=ro+rd*ta; da=alien(qa); if(da<.002||ta>tg+.85) break; ta+=da*.85; }
      if(da<.004&&ta<t){
        vec2 e=vec2(.002,0.); vec3 na=normalize(vec3(alien(qa+e.xyy)-da,alien(qa+e.yxy)-da,alien(qa+e.yyx)-da));
        vec3 skin=mix(vec3(.36,.74,.70),vec3(.62,.82,.22),sick); float lit=.28+.72*max(0.,dot(na,normalize(vec3(-.5,.8,-.6)))); vec3 c=skin*lit*.82+vec3(.05,.5,.6)*glow*max(0.,-na.y)*.8+vec3(.6,.9,.9)*pow(1.-max(0.,dot(na,-rd)),3.)*.30;
        // Eyes: big, black, tilted; they look down at the letters and shut to blink.
        vec3 h=qa; h.y-=.02*sin(T*2.3); h.xy*=rot(.10*sin(T*1.7)+sick*.16*sin(T*31.)); h.y-=.385; h.yz*=rot(-look*.42);
        for(int k=0;k<2;k++){ float s=k==0?-1.:1.; vec2 w=vec2(h.x*s-.058,h.y+.004); w*=rot(.42); float open_=1.-blink; float ey=length(w/vec2(.050,.034*max(.08,open_)))-1.; if(h.z<.03) c=mix(c,vec3(.012,.014,.02),smoothstep(.10,-.04,ey)); vec2 gl=w-vec2(-.014,.012); if(h.z<.03) c+=vec3(.95)*smoothstep(.011,.006,length(gl))*step(.5,open_); }
        float mouth=length(vec2(h.x/(.020+.018*max(chew,sick)),(h.y+.082)/(.004+.016*max(chew,sick))))-1.; if(h.z<.03) c=mix(c,vec3(.05,.10,.11),smoothstep(.25,-.1,mouth));
        in_=vec4(c,1.);
      }
      vec3 r=reflect(rd,n); float fr=pow(1.-max(0.,-dot(n,rd)),2.6); vec3 sh=env(r)*(.16+1.1*fr)+vec3(1.)*smoothstep(.965,.985,dot(n,normalize(vec3(-.52,.66,-.62))))*.75;
      float ga=.10+.42*fr; col=vec4(in_.rgb*(1.-ga*.4)+sh, max(in_.a,.30+.55*fr));
      col.rgb+=vec3(.05,.30,.34)*.18;
    }
  }
  float aa=1.6/rad; if(!hit&&col.a<.01) col=vec4(vec3(.03),1.)*smoothstep(aa,0.,near);
  // Light spilled around the hull.
  float halo=exp(-max(0.,length(v/vec2(1.12,.42))-1.)*4.2)*smoothstep(1.32,.95,max(abs(v0.x),abs(v0.y)));
  col.rgb+=(1.-col.a)*(vec3(.05,.45,.55)*halo*(.10+.25*glow));
  o=col;
}`;

export default (): Scene => {
  let light: Program, ship: Program, rad = 300, home = { x: 0, y: 0 }, box = { x: 0, y: 0, w: 0, h: 0, x0: 0, x1: 0, base: 0, em: 0 };
  let start: { dx: number; dy: number; r: number }[] = [], n = 5, spat = 0, last = { x: 0, y: 0 }, tilt = 0, vx = 0;
  const FULL = LIFT + STEP * 4 + UP, SICK = FULL + 0.62, SPIT = SICK + 1.02, LEAVE = SPIT + 1.02;

  /** Where the saucer is. It arrives in one long swing, and leaves faster than anything should. */
  function fly(s: Stage, t: number) {
    const a = ease.expo(seg(t, 0.35, 1.75)), hover = seg(t, 1.2, 1.9);
    let x = lerp(s.W * 1.3, home.x, a) + Math.sin(seg(t, 0.35, 1.7) * Math.PI) * -s.W * 0.16, y = lerp(-s.H * 0.35, home.y, ease.back(seg(t, 0.35, 1.7)));
    x += Math.sin(t * 1.5) * rad * 0.035 * hover; y += Math.sin(t * 2.3) * rad * 0.03 * hover;
    if (t > SICK - 0.45) x += Math.sin(ease.io(seg(t, SICK - 0.45, SICK + 0.3)) * Math.PI * 0.5) * rad * 0.18; // it turns to go…
    const ill = seg(t, SICK, SICK + 0.2) * (1 - seg(t, SPIT + 0.7, SPIT + 0.9));                               // …and stops
    x += Math.sin(t * 47) * 6 * ill; y += Math.cos(t * 39) * 4 * ill;
    for (let i = 0; i < n; i++) { const q = t - SPIT - i * 0.13; if (q > 0) y -= Math.exp(-q * 16) * Math.sin(Math.min(1, q * 20) * 1.57) * rad * 0.10; }
    const g = seg(t, LEAVE, LEAVE + 0.42), back = Math.sin(seg(t, LEAVE - 0.3, LEAVE) * Math.PI) * rad * 0.09;
    return { x: x - back + ease.in(g) * s.W * 1.5, y: y + back * 0.6 - ease.in(g) * s.H * 0.75, g };
  }

  return {
    length: 9.2,
    build(s) { light = s.program(LIGHT); ship = s.program(SHIP); },
    start(s) {
      box = s.box(); rad = Math.min(s.W * 0.37, s.H * 0.33, 400);
      home = { x: box.x, y: Math.max(rad * 0.68 + 12, box.y - box.em * 0.62 - rad * 0.42) }; last = { x: s.W * 1.3, y: 0 };
      start = s.name.word.map((l) => ({ dx: l.dx, dy: l.dy, r: l.r })); n = s.name.word.length;
    },
    frame(s, t, dt) {
      s.wipe(); s.clear();
      const f = fly(s, t), open = ease.out(seg(t, BEAM, BEAM + 0.4)) * (1 - ease.io(seg(t, FULL, FULL + 0.3)));
      const speed = (f.x - last.x) / Math.max(dt, 0.004); last = { x: f.x, y: f.y };
      vx += (speed - vx) * Math.min(1, dt * 9); tilt = clamp(vx / 2600, -0.5, 0.5);
      let chew = 0;
      const o = s.name.hero.getBoundingClientRect(), hatch = f.y + rad * 0.16;
      s.name.word.forEach((l, i) => {
        const a = LIFT + i * STEP, u = seg(t, a, a + UP), hx = f.x - o.left - l.hx, hy = hatch - o.top - l.hy;
        chew += Math.max(0, Math.sin(seg(t, a + UP - 0.06, a + UP + 0.26) * Math.PI));
        if (t < SPIT + i * 0.13) {
          const e = u * u * (3 - 2 * u), rise = u ** 1.7, shiver = seg(t, BEAM + 0.2, a) * (u > 0 ? 0 : 1);
          l.dx = lerp(start[i].dx, hx, e) + Math.sin(t * 34 + i * 2) * 2.2 * shiver + Math.sin(u * 7 + i) * box.em * 0.16 * Math.sin(u * Math.PI);
          l.dy = lerp(start[i].dy, hy, rise) - Math.abs(Math.sin(t * 21 + i)) * 2.5 * shiver; l.r = start[i].r + (i % 2 ? 1 : -1) * 250 * u * u;
          l.s = Math.max(0.001, lerp(1, 0.10, ease.in(u))); l.o = u >= 1 ? 0 : 1;
        } else if (spat <= i) {
          // Out it comes, small and fast, back to full size on the way.
          const q = seg(t, SPIT + i * 0.13, SPIT + i * 0.13 + 0.16), side = ((i * 2) % n) - (n - 1) / 2;
          l.o = 1; l.s = lerp(0.12, 1, ease.out(q)); l.dx = hx + side * rad * 0.22 * q; l.dy = hy + q * rad * 0.42; l.r = side * 60 * q;
          if (q >= 1) { spat = i + 1; s.name.drop(l, side * 260, 520, side * 240); }
        }
      });
      const dark = 0.66 * ease.io(seg(t, 0.1, 1.1)) * (1 - 0.35 * seg(t, SPIT - 0.2, SPIT + 0.2)) * (1 - ease.io(seg(t, LEAVE + 0.1, LEAVE + 0.9)));
      s.fill(light, t, { ship: [f.x, hatch], open, dark, wide: Math.max(box.w * 0.62, rad * 0.62), base: box.base + box.em * 0.08, top: rad * 0.24 });
      const bl = (t * 0.61) % 1, blink = Math.max(bl > 0.95 ? Math.sin(((bl - 0.95) / 0.05) * Math.PI) : 0, seg(t, SICK + 0.35, SICK + 0.5) * (1 - seg(t, SPIT, SPIT + 0.1)) * 0.75);
      const sick = ease.io(seg(t, SICK, SICK + 0.7)) * (1 - ease.io(seg(t, SPIT + 0.5, SPIT + 0.95))), gulp = clamp(chew);
      const m = rad * 1.35, len = Math.hypot(s.W * 1.5, s.H * 0.75);
      const st = f.g > 0 && f.g < 1 ? 0.55 * f.g : 0, far = 1 + st * 2;
      s.fill(ship, t, { at: [f.x, f.y], rad: rad * lerp(1, 0.5, f.g), roll: -tilt * 0.8 + sick * Math.sin(t * 29) * 0.03, pitch: Math.sin(t * 1.1) * 0.03, glow: open, blink, chew: gulp, sick, look: open * 0.9 + 0.25, streak: st, dir: [(s.W * 1.5) / len, (-s.H * 0.75) / len] },
        [f.x - m * far, f.y - m * far, m * 2 * far, m * 2 * far]);
    },
  };
};
