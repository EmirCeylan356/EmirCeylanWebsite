// CINEMA: the page becomes a screening. Leader, a director, a cast, and then the film sticks in the
// gate and burns through to the page behind it.
import { GROTESK, MONO, PX, ease, lerp, seg, type Program, type Scene, type Stage } from '../stage';

const COUNT = 0.9, STEP = 0.75, TITLE = COUNT + STEP * 3 + 0.3, CAST = 5.35, JAM = 7.35, BURN = 7.6;

const FILM = `uniform sampler2D F; uniform vec4 gate; uniform float on, burn, slip, frame, light; uniform vec2 hot;
float rbox(vec2 q, vec2 b, float r){ q=abs(q)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
void main(){ ${PX}
  float bar=max(gate.y-p.y,p.y-gate.w); float room=on;
  // The picture weaves in the gate and is never quite the same twice.
  vec2 weave=vec2(noise(vec2(frame*.31,1.))-.5,noise(vec2(frame*.27,5.))-.5)*vec2(3.2,2.6);
  float h=gate.w-gate.y; vec2 q=p+weave; q.y=gate.y+mod(q.y-gate.y+slip*h,h);
  // Near the hot spot the film buckles before it goes.
  float wob=(fbm(p/70.+frame*.02)-.5), d=length((p-hot)*vec2(1.,1.25)), n=fbm(p/62.+3.)*.65+fbm(p/19.)*.35;
  float edge=burn*1.18-d-(n-.5)*(120.+burn*.42); q+=normalize(p-hot+.01)*exp(-abs(edge)/50.)*14.*step(1.,burn)*wob*2.;
  vec2 uv=q/R; vec3 c=texture(F,uv).rgb;
  vec3 bloom=(texture(F,uv+vec2(.004,0.)).rgb+texture(F,uv-vec2(.004,0.)).rgb+texture(F,uv+vec2(0.,.006)).rgb+texture(F,uv-vec2(0.,.006)).rgb)*.25; c+=bloom*bloom*vec3(.22,.09,.06);
  float grain=h2(floor(p*D/1.5)+frame*17.)-.5; c+=grain*(.07+.10*(1.-abs(luma(c)*2.-1.)));
  c*=.955+.045*h1(frame*3.1);
  for(int i=0;i<3;i++){ float f=float(i), r=h1(floor(frame/(5.+f*4.))+f*31.), x=R.x*h1(r*77.+f)+sin(frame*.7+f)*1.5; float s=smoothstep(1.1,.2,abs(p.x-x))*step(.45,r); c+=(i==1?-.35:.22)*s*(.4+.6*noise(vec2(p.y*.012,frame))); }
  vec2 cell=floor(p/110.); float dr=h2(cell+frame*3.7); vec2 dp=fract(p/110.)-h22(cell+frame); float dust=step(.985,dr)*smoothstep(.055,.02,length(dp+(noise(p/5.)-.5)*.06)); c=mix(c,vec3(.02),dust*.85);
  float mark=step(.5,light)*smoothstep(1.5,0.,length(p-vec2(gate.z-46.,gate.y+38.))-9.); c=mix(c,vec3(.95,.9,.78),mark);
  vec2 v=(p-vec2((gate.x+gate.z)*.5,(gate.y+gate.w)*.5))/vec2(gate.z-gate.x,h); c*=1.-dot(v,v)*.95;
  float box=rbox(p-vec2((gate.x+gate.z)*.5,(gate.y+gate.w)*.5),vec2(gate.z-gate.x,h)*.5,14.); float inside=smoothstep(1.2,-1.2,box);
  vec3 black=vec3(.012,.011,.013); c=mix(black,c,inside);
  float a=max(step(0.,bar),room);
  if(burn>1.){
    float hole=smoothstep(-1.5,1.5,edge);
    float char_=exp(-max(0.,-edge)/34.), hotline=exp(-abs(edge)/4.5), glow=exp(-max(0.,-edge)/15.);
    c=mix(c,vec3(.045,.020,.012),char_*.96); c+=vec3(1.,.36,.08)*glow*(.55+.45*noise(p/9.+T*6.))+vec3(1.,.86,.55)*hotline;
    float blister=smoothstep(.62,.72,noise(p/13.+7.))*exp(-abs(edge+46.)/22.); c+=vec3(.55,.24,.08)*blister*.6;
    vec3 fire=vec3(1.,.52,.16)*exp(-max(0.,edge)/9.)*(1.-smoothstep(0.,26.,edge))*hole; a=mix(a,0.,hole); o=vec4(min(c,vec3(1.))*a+fire*.8,max(a,0.)); return;
  }
  o=vec4(clamp(c,0.,1.)*a,a);
}`;

export default (): Scene => {
  let film: Program, tex: WebGLTexture, shown = -1, x0 = 0, y0 = 0, w = 0, h = 0, k = 1, dropped = false;
  const cv = document.createElement('canvas'), g = cv.getContext('2d')!;

  function spaced(text: string, x: number, y: number, size: number, gap: number, font = GROTESK, weight = 700) {
    g.font = `${weight} ${size}px ${font}`; g.textBaseline = 'middle'; g.textAlign = 'left';
    const ws = [...text].map((c) => g.measureText(c).width), all = ws.reduce((a, b) => a + b, 0) + gap * size * (ws.length - 1);
    let at = x - all / 2; [...text].forEach((c, i) => { g.fillText(c, at, y); at += ws[i] + gap * size; });
    return all;
  }
  const fit = (text: string, gap: number, max: number, size: number, font = GROTESK) => { g.font = `700 100px ${font}`; const per = [...text].reduce((a, c) => a + g.measureText(c).width, 0) / 100 + gap * (text.length - 1); return Math.min(size, max / per); };

  function leader(n: number, u: number, cx: number, cy: number) {
    const r = h * 0.40, l = g.createRadialGradient(cx, cy, 0, cx, cy, w * 0.6); l.addColorStop(0, '#cbc4b5'); l.addColorStop(1, '#a29b8c');
    g.fillStyle = l; g.fillRect(x0, y0, w, h);
    g.fillStyle = 'rgba(38,34,31,.42)'; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, w + h, -Math.PI / 2, -Math.PI / 2 + u * Math.PI * 2); g.fill();
    g.strokeStyle = '#1d1a18'; g.lineWidth = Math.max(1.5, h * 0.005); g.beginPath(); g.moveTo(x0, cy); g.lineTo(x0 + w, cy); g.moveTo(cx, y0); g.lineTo(cx, y0 + h); g.stroke();
    g.lineWidth = Math.max(2, h * 0.009); for (const q of [r, r * 0.88]) { g.beginPath(); g.arc(cx, cy, q, 0, 7); g.stroke(); }
    const a = -Math.PI / 2 + u * Math.PI * 2; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * (w + h), cy + Math.sin(a) * (w + h)); g.stroke();
    g.fillStyle = '#171412'; g.font = `700 ${r * 1.42}px ${GROTESK}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(String(n), cx, cy + r * 0.5);
    const m = Math.max(10, h * 0.03); g.font = `700 ${m}px ${MONO}`; g.textAlign = 'left'; g.fillText('REEL 1', x0 + m * 2, y0 + m * 2.4); g.textAlign = 'right'; g.fillText('24 FPS', x0 + w - m * 2, y0 + h - m * 1.8);
  }

  function paint(s: Stage, t: number) {
    const cx = x0 + w / 2, cy = y0 + h / 2;
    g.setTransform(k, 0, 0, k, 0, 0); g.globalAlpha = 1; g.fillStyle = '#0c0a0b'; g.fillRect(0, 0, s.W, s.H);
    if (t < COUNT) return;
    if (t < COUNT + STEP * 3) { const i = Math.floor((t - COUNT) / STEP); leader(3 - i, ((t - COUNT) / STEP) % 1, cx, cy); return; }
    if (t < TITLE) return;
    // A stage light somewhere behind the titles.
    const warm = g.createRadialGradient(cx, y0 + h * 1.05, 0, cx, y0 + h * 1.05, w * 0.62); warm.addColorStop(0, 'rgba(196,30,58,.55)'); warm.addColorStop(0.5, 'rgba(120,16,36,.24)'); warm.addColorStop(1, 'rgba(40,6,14,0)');
    g.globalAlpha = seg(t, TITLE, TITLE + 0.5); g.fillStyle = warm; g.fillRect(x0, y0, w, h);
    const narrow = w < 600;
    if (t < CAST) {
      const a = ease.io(seg(t, TITLE + 0.05, TITLE + 0.45)) * (1 - seg(t, CAST - 0.25, CAST)), push = 1 + (t - TITLE) * 0.018;
      g.save(); g.translate(cx, cy); g.scale(push, push); g.globalAlpha = a; g.fillStyle = '#e9e0d2';
      spaced('Directed by', 0, -h * (narrow ? 0.12 : 0.17), Math.max(17, h * 0.052), 0.03, GROTESK, 500);
      g.globalAlpha = a * ease.io(seg(t, TITLE + 0.3, TITLE + 0.75)); g.fillStyle = '#fff'; const name = 'EMİR CEYLAN', track = lerp(0.16, 0.1, ease.out(seg(t, TITLE + 0.3, CAST)));
      spaced(name, 0, h * 0.04, fit(name, 0.16, w * 0.84, h * 0.2), track);
      g.restore(); return;
    }
    // The cast takes a bow.
    const a = seg(t, CAST + 0.05, CAST + 0.35), word = s.name.word, size = Math.min((w * 0.62) / word.reduce((q, l) => q + l.w * 1.12, 0), (h * 0.34) / s.name.em), all = word.reduce((q, l) => q + l.w * 1.12 * size, 0);
    g.globalAlpha = a; g.fillStyle = '#e9e0d2'; spaced('Starring', cx, cy - h * (narrow ? 0.2 : 0.29), Math.max(17, h * 0.052), 0.03, GROTESK, 500);
    let x = cx - all / 2;
    word.forEach((l, i) => { const b = seg(t, 5.75 + i * 0.13, 6.2 + i * 0.13), lw = l.w * 1.12 * size, up = Math.sin(b * Math.PI); s.letter(l, x + lw / 2, cy - up * s.name.em * size * 0.2, size, up * 0.24 * (i % 2 ? 1 : -1), g); x += lw; });
    g.globalAlpha = seg(t, 6.35, 6.6); g.fillStyle = '#e9e0d2'; spaced('as themselves', cx, cy + h * (narrow ? 0.2 : 0.29), Math.max(17, h * 0.052), 0.03, GROTESK, 500);
  }

  return {
    length: 9.9,
    build(s) { film = s.program(FILM); tex = s.texture(); },
    start(s) {
      w = s.W; h = Math.min(s.H * 0.76, Math.max(s.W / 2.39, s.H * 0.42)); x0 = 0; y0 = (s.H - h) / 2;
      k = Math.min(s.dpr, 1.5); cv.width = Math.round(s.W * k); cv.height = Math.round(s.H * k);
    },
    frame(s, t, dt) {
      void dt; s.clear();
      // Film runs at its own 24 pictures a second; when it sticks, one picture stays.
      const n = Math.floor(Math.min(t, JAM) * 24); if (n !== shown) { shown = n; paint(s, n / 24); s.upload(tex, cv); }
      const shut = ease.io(seg(t, 0, 0.6)), on = ease.io(seg(t, 0.4, 0.85)), j = t - JAM;
      const slip = j > 0 ? Math.exp(-j * 7) * Math.abs(Math.sin(j * 26)) * 0.3 : t > COUNT && t < COUNT + 0.2 ? (1 - seg(t, COUNT, COUNT + 0.2)) * 0.16 : 0;
      const b = seg(t, BURN, 9.35), burn = b > 0 ? 6 + ease.in(b) * 0.5 * Math.hypot(s.W, s.H) * 1.7 + b * Math.min(s.W, s.H) * 0.32 : 0, box = s.box();
      s.fill(film, t, { F: tex, gate: [0, lerp(0, y0, shut), s.W, lerp(s.H, y0 + h, shut)], on, burn, slip, frame: Math.floor((j > 0 ? JAM + j * 0.5 : t) * 24), light: t > 6.9 && t < 7.1 ? 1 : 0, hot: [box.x + s.W * 0.04, s.H * 0.47] });
      if (t > 8.75 && !dropped) { dropped = true; s.name.word.forEach((l, i) => s.name.drop(l, (i - 2.5) * 150, -260 - (i % 3) * 90, (i % 2 ? 1 : -1) * 130)); }
    },
  };
};
