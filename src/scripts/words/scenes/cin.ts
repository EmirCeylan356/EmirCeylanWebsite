// CİN is gin, and CİN is also a genie. A gin and tonic is poured and the dot of the İ jumps in. Then the
// bar's light goes over to ultraviolet: tonic water really does glow blue in it. And from the glow the
// other meaning rises, and brings the dot back. The drink is rendered (scripts/word-art/cin.py).
import { sheet } from '../art';
import { MONO, PX, clamp, dice, ease, lerp, seg, type Program, type Scene } from '../stage';

const LAMP = 0.55, POUR = 0.95, FULL = 3.15, LEAP = 2.55, PLOP = 3.2, UV = 4.45, RISE = 4.75, HOME = 6.75, OUT = 7.35;
// Where things are in the picture of the glass, as shares of its width and height.
const RIM = 0.30, TOP = 0.375, FOOT = 0.875, WALL = 0.255, MID = 0.5;

const ROOM = `uniform vec4 glass, bend; uniform vec3 dot_; uniform vec2 tip; uniform float on, uv, rise, lamp;
vec2 path(float k){ vec2 a=vec2(glass.x+glass.z*${MID.toFixed(2)},glass.y+glass.w*${TOP.toFixed(3)}); vec2 b=a+bend.xy, c=tip+bend.zw; float q=1.-k; return a*q*q*q+3.*b*q*q*k+3.*c*q*k*k+tip*k*k*k; }
void main(){ ${PX}
  vec3 c=page(p)*mix(1.,.045,on);
  vec2 m=vec2(glass.x+glass.z*.5,glass.y+glass.w*.62), d=(p-m)/glass.w;
  c+=on*lamp*(1.-uv)*vec3(.075,.062,.046)*exp(-dot(d,d)*3.2);
  c+=on*uv*(vec3(.010,.055,.30)*exp(-dot(d,d)*5.)+vec3(.030,.012,.10)*exp(-dot(d,d)*1.1));
  // The spirit: a ribbon of vapour along a curve from the drink to the İ, folding over itself as it climbs.
  if(rise>0.){
    float best=1e9, at=0., side=0.; vec2 last=path(0.);
    for(int i=1;i<=22;i++){ float k=float(i)/22.; vec2 n=path(k), e=n-last; float h=clamp(dot(p-last,e)/dot(e,e),0.,1.); vec2 v=p-last-e*h; float l=dot(v,v); if(l<best){ best=l; at=k-(1.-h)/22.; side=sign(e.x*v.y-e.y*v.x); } last=n; }
    float w=min(glass.z,R.x*.8)*mix(.125,.036,smoothstep(0.,1.,at))*(1.+.45*sin(at*9.-T*2.2)), x=side*sqrt(best)/w;
    float head=smoothstep(rise,rise-.16,at)*smoothstep(rise-1.15,rise-.62,at+.02)*smoothstep(.0,.10,at)*smoothstep(1.,.95,at);
    vec2 q=vec2(x*.9+sin(at*11.-T*1.9)*.5,at*5.2-T*1.15); float f1=fbm(q*1.3+T*.12), n=fbm(q*1.6+f1*1.9);
    float veil=smoothstep(1.7,0.,abs(x)+(n-.5)*1.7), thread=pow(1.-abs(2.*n-1.),7.)*smoothstep(1.9,.2,abs(x)), sheet_=pow(1.-abs(2.*f1-1.),5.)*smoothstep(1.4,.1,abs(x));
    vec3 hue=mix(vec3(.04,.22,1.),vec3(.30,.72,1.),at); c+=hue*(veil*n*.62+sheet_*.34)*head+vec3(.62,.88,1.)*thread*head*.75;
  }
  float r=length(p-dot_.xy); c+=dot_.z*(vec3(.10,.42,1.)*exp(-r/(glass.z*.045))*.9+vec3(.03,.12,.6)*exp(-r/(glass.z*.16))*.5);
  c+=(h2(p+T)-.5)*.012*on; o=vec4(max(c,0.),1.);
}`;
// One picture into the next, added to the room. Its edges fade, so the table has no end.
const PIC = `uniform sampler2D a, b; uniform vec4 box, look; uniform float k, light, blend; uniform vec2 grid;
vec3 get(sampler2D s, float i, vec2 u, vec2 n){ vec2 q=vec2(mod(i,n.x),floor(i/n.x)); return texture(s,(q+clamp(u,.003,.997))/n).rgb; }
void main(){ ${PX} vec2 u=(p-box.xy)/box.zw; if(u.x<0.||u.y<0.||u.x>1.||u.y>1.) discard;
  vec3 pour=mix(get(a,look.x,u,grid),get(a,look.y,u,grid),look.z);
  float t=T, ripple=blend*smoothstep(.36,.42,u.y)*smoothstep(.86,.7,u.y); vec2 v=u+vec2(sin(u.y*46.+t*3.1),cos(u.x*38.-t*2.3))*.0011*ripple;
  vec3 day=get(b,0.,v,vec2(2.,1.)), night=get(b,1.,v,vec2(2.,1.)); night=night*1.12+night*night*vec3(.18,.40,.55);
  vec3 c=mix(pour,mix(day,night,k),blend);
  c*=light*mix(smoothstep(0.,.10,u.x)*smoothstep(1.,.90,u.x),smoothstep(.02,.25,u.x)*smoothstep(.98,.75,u.x),smoothstep(.42,.6,u.y))*smoothstep(0.,.20,u.y)*smoothstep(1.,.88,u.y);
  o=vec4(max(c-.004,0.),0.);
}`;

export default (): Scene => {
  let bend = [0, 0, 0, 0], room: Program, pic: Program, a: WebGLTexture, b: WebGLTexture, pour: ImageBitmap | null = null, still: ImageBitmap | null = null, glass = [0, 0, 1, 1], move = { x: 0, y: 0 }, iAt = 1, ink = '#fff', freed = false, cover = 0;
  const rnd = dice(17), fizz = Array.from({ length: 70 }, () => ({ x: rnd(), t: rnd(), v: 0.16 + rnd() * 0.3, r: 0.6 + rnd() ** 2 * 1.9, w: rnd() * 6.3 })), wet = Array.from({ length: 22 }, () => ({ a: -Math.PI / 2 + (rnd() - 0.5) * 1.7, v: 0.35 + rnd() * 0.75, r: 1 + rnd() * 2.6 }));
  return {
    length: 8.2,
    build(s) { room = s.program(ROOM); pic = s.program(PIC); a = s.texture(); b = s.texture(); },
    async load() { [pour, still] = await Promise.all([sheet('gin-pour'), sheet('gin')]); },
    start(s) {
      if (pour) s.upload(a, pour); if (still) s.upload(b, still);
      const box = s.box(), wide = s.W > s.H * 1.05; iAt = Math.max(0, s.name.word.findIndex((l) => /[Iİ]/.test(l.ch))); ink = getComputedStyle(s.name.word[iAt].el).color;
      // Side by side on a wide screen, the word above the glass on a tall one.
      if (wide) { const h = Math.min(s.H * 1.02, s.W * 0.86), w = (h * 2) / 3, gap = s.W * 0.03, all = box.w + gap + w * 0.62, x0 = (s.W - all) / 2; move = { x: x0 - box.x0, y: s.H * 0.5 - box.y }; glass = [x0 + box.w + gap - w * 0.19, s.H * 0.555 - h * 0.61, w, h]; bend = [-w * 0.02, -h * 0.25, w * 0.12, -h * 0.17]; }
      else { const y = Math.max(s.H * 0.24, 78 + box.em), h = Math.min((s.H - y - box.em * 0.9) / 0.72, s.W * 2.1), w = (h * 2) / 3; move = { x: s.W / 2 - box.x, y: y - box.y }; glass = [s.W / 2 - w * 0.53, s.H - h * 0.97, w, h]; bend = [-w * 0.34, -h * 0.16, -w * 0.26, h * 0.03]; }
    },
    frame(s, t, dt) {
      const g = s.g, em = s.name.em, word = s.name.word; s.wipe(); if (!freed) for (const l of word) l.o = 0; s.compose(dt); s.clear();
      const on = ease.io(seg(t, 0, 0.6)) * (1 - ease.io(seg(t, OUT, OUT + 0.6))), slide = ease.io(seg(t, 0.05, 0.85)) * (1 - ease.io(seg(t, HOME + 0.1, OUT + 0.1))), [gx, gy, gw, gh] = glass;
      // The black light stutters once before it catches; it only ever gets brighter slowly.
      const uv = ease.io(seg(t, UV, UV + 0.55)) * (1 - ease.io(seg(t, OUT - 0.1, OUT + 0.45))), lit = ease.io(seg(t, LAMP, LAMP + 0.6)), rise = 1.18 * ease.io(seg(t, RISE, HOME - 0.05)) + 0.62 * ease.in(seg(t, HOME - 0.3, OUT + 0.4));
      const mx = move.x * slide, my = move.y * slide, me = s.at(word[iAt]), r = em * 0.079, home = { x: me.x + mx, y: me.y + my - em * 0.47 }, pool = { x: gx + gw * 0.47, y: gy + gh * TOP }, bed = { x: gx + gw * 0.42, y: gy + gh * 0.66 };

      // The dot: off the İ, into the drink, down between the ice, and home again on the vapour.
      let dx = home.x, dy = home.y, size = 1, turn = 0, blue = 0;
      if (t > LEAP - 0.25 && t < LEAP) { const k = seg(t, LEAP - 0.25, LEAP); dy += Math.sin(k * Math.PI) * r * 0.9; turn = Math.sin(k * Math.PI); }
      else if (t >= LEAP && t < PLOP) { const k = seg(t, LEAP, PLOP), up = Math.max(em * 0.5, (home.y - pool.y) * 0.3 + em * 0.7); dx = lerp(home.x, pool.x, k); dy = lerp(home.y, pool.y, k * k) - up * 4 * k * (1 - k) * (s.W > s.H ? 1 : 0.5); size = 1 + 0.1 * Math.sin(k * Math.PI); }
      else if (t >= PLOP && t < RISE + 0.1) { const k = ease.out(seg(t, PLOP, PLOP + 0.75)); dx = lerp(pool.x, bed.x, k) + Math.sin(t * 5) * 1.5 * (1 - k); dy = lerp(pool.y, bed.y, k) + Math.sin(t * 1.7) * 3 * k; size = 0.94; blue = uv; }
      else if (t >= RISE + 0.1) {
        const k = seg(t, RISE + 0.1, HOME), q = ease.io(k), u = 1 - q, p0 = { x: gx + gw * MID, y: pool.y }, p1 = { x: p0.x + bend[0], y: p0.y + bend[1] }, p2 = { x: home.x + bend[2], y: home.y + bend[3] }, first = seg(t, RISE + 0.1, RISE + 0.75);
        const px = p0.x * u ** 3 + 3 * p1.x * u * u * q + 3 * p2.x * u * q * q + home.x * q ** 3, py = p0.y * u ** 3 + 3 * p1.y * u * u * q + 3 * p2.y * u * q * q + home.y * q ** 3; dx = lerp(bed.x, px, ease.io(first)); dy = lerp(bed.y, py, ease.io(first)); size = 1 + 0.35 * Math.exp(-Math.max(0, t - HOME) * 7) * seg(t, HOME - 0.02, HOME); blue = 1 - seg(t, HOME, HOME + 0.5);
      }
      const wetDot = t > PLOP && t < RISE + 0.45;
      s.fill(room, t, { glass, bend, dot_: [dx, dy, blue * on], tip: [home.x, home.y], on, uv, rise: t > RISE ? rise : 0, lamp: lit });
      if (pour && still) {
        const f = seg(t, POUR, FULL) * 39, blend = ease.io(seg(t, FULL - 0.12, FULL + 0.12)); cover = lit * (1 - ease.io(seg(t, OUT, OUT + 0.5)));
        const u = { a, b, box: glass, look: [Math.floor(f), Math.min(39, Math.ceil(f)), f % 1, 0], k: uv, light: cover, blend, grid: [12, 4] }; s.gl.enable(s.gl.BLEND); s.fill(pic, t, u, [gx, gy, gw, gh]);
      }
      // Live bubbles, and a splash where the dot goes in.
      const full = seg(t, POUR + 0.5, FULL) * cover, y0 = gy + gh * FOOT - gh * 0.09, y1 = pool.y + 4, left = gx + gw * (WALL + 0.03), span = gw * 0.44, lines = lerp(y0, y1, ease.out(seg(t, POUR, FULL)));
      g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = uv > 0.5 ? '#9fd0ff' : '#dfe9ee'; for (const q of fizz) { const k = (q.t + t * q.v) % 1, y = lerp(y0, y1, k); if (y < lines) continue; g.globalAlpha = 0.5 * full * Math.min(1, k * 8, (1 - k) * 8); g.lineWidth = 0.8; g.beginPath(); g.arc(left + q.x * span + Math.sin(t * 4 + q.w) * 2, y, q.r * (0.7 + k * 0.5) * clamp(gw / 420, 0.7, 1.4), 0, 7); g.stroke(); }
      const sp = t - PLOP; if (sp > 0 && sp < 0.7) { g.fillStyle = '#e8f2f6'; for (const q of wet) { g.globalAlpha = 0.85 * (1 - sp / 0.7); g.beginPath(); g.arc(pool.x + Math.cos(q.a) * q.v * gh * 0.42 * sp, pool.y + Math.sin(q.a) * q.v * gh * 0.62 * sp + gh * 0.95 * sp * sp, q.r * (1 - sp), 0, 7); g.fill(); } }
      g.restore();

      // The word, with its İ short of a dot.
      if (!freed) word.forEach((l, i) => {
        const c = s.at(l), x = c.x + mx, y = c.y + my; if (i !== iAt || t < LEAP - 0.25 || t > HOME + 0.45) { s.letter(l, x, y); return; }
        const squash = 1 - 0.07 * Math.sin(seg(t, LEAP - 0.25, LEAP + 0.05) * Math.PI) - 0.06 * Math.exp(-Math.max(0, t - HOME) * 8) * seg(t, HOME - 0.02, HOME + 0.03); g.save(); g.beginPath(); g.rect(x - em, y - em * 0.375, em * 2, em * 1.2); g.clip(); g.translate(x, y + em * 0.35); g.scale(1, squash); s.letter(l, 0, -em * 0.35); g.restore();
        g.save(); g.translate(dx, dy); g.scale(size * (1 + turn * 0.12), size * (1 - turn * 0.14)); g.globalAlpha = wetDot ? 0.72 : 1; g.fillStyle = blue > 0.02 ? `rgb(${Math.round(lerp(255, 190, blue))},${Math.round(lerp(255, 226, blue))},255)` : ink; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.restore();
      });

      // The dictionary has two entries.
      const fs = clamp(s.W * 0.0135, 14, 20), wide = s.W > s.H * 1.05, bx = s.box(), tx = wide ? bx.x0 + mx : s.W / 2, ty = (wide ? bx.base : bx.base) + my + fs * 2; g.textAlign = wide ? 'left' : 'center'; g.textBaseline = 'middle';
      for (const [t0, n, what, colour] of [[FULL + 0.35, '1', 'gin', '#e9eef0'], [UV + 0.55, '2', 'genie', '#8fc4ff']] as const) { const k = seg(t, t0, t0 + 0.3) * (1 - seg(t, HOME + 0.05, HOME + 0.3)); if (k <= 0) continue; const y = ty + (n === '2' ? fs * 1.6 : 0) + (1 - ease.out(k)) * 6; g.globalAlpha = k; g.font = `500 ${fs}px ${MONO}`; g.fillStyle = colour; g.fillText(`${n}. ${what}`, tx, y); }
      g.globalAlpha = 1;
      if (t > OUT + 0.25 && !freed) { freed = true; word.forEach((l, i) => s.name.drop(l, (i - iAt) * 300 + (i === iAt ? 40 : 0), i === iAt ? -520 : -320, (i - iAt) * 160 + 40)); }
    },
  };
};
