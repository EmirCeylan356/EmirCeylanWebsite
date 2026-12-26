// AI: a very small neural network learns to write the word. It starts as noise and gets there, except
// that it was brought up on English. So its weights are frozen, a LoRA adapter goes in beside them, and
// that learns the rest: the dot on the İ. Nothing here is acted. The network was trained once
// (scripts/word-art/net.py); every line is one of its weights and every picture is what it drew.
import { sheet } from '../art';
import net from '../net.json';
import { MONO, PX, clamp, dice, ease, lerp, seg, type Program, type Scene } from '../stage';

const LEARN = 0.95, KNOWS = 3.95, FREEZE = 4.05, PLUG = 4.75, TUNE = 5.35, TUNED = 6.95, HAND = 7.35, FOLD = 7.55, END = 8.35;
const N = 16, SIDE = 4;

const VERT = `#version 300 es
in vec2 a, c; in vec4 s; in vec2 e; uniform vec2 R; out vec2 uv, tag; out vec4 ink;
void main(){ uv=c; ink=s; tag=e; gl_Position=vec4(a.x/R.x*2.-1., 1.-a.y/R.y*2., 0., 1.); }`;
// tag.x: where its signal is on the way (below 0 it is a neuron), tag.y: how strong the signal is.
const GLOW = `in vec2 uv, tag; in vec4 ink;
void main(){
  if(tag.x<0.){ float r=length(uv); float k=exp(-r*r*26.)*1.5+exp(-r*r*5.)*.38*(1.-smoothstep(.7,1.,r)); o=vec4((ink.rgb+exp(-r*r*40.))*k*ink.a,0.); return; }
  float line=exp(-uv.y*uv.y*7.), d=uv.x-tag.x, pulse=exp(-d*d*900.)+exp(-max(0.,-d)*14.)*step(d,0.)*.35;
  o=vec4(ink.rgb*ink.a*line*(.55+tag.y*pulse*3.2)+vec3(1.)*pulse*pulse*tag.y*line*ink.a*.8,0.);
}`;
const PAGE = `uniform float on; uniform vec2 at; void main(){ ${PX} vec2 d=(p-at)/R.y; vec3 c=page(p)*mix(1.,.055,on); c+=on*(vec3(.010,.030,.050)*exp(-dot(d,d)*3.)+vec3(.004,.006,.012)); o=vec4(c,1.); }`;
// What the network draws, on a plate of small lamps that melt into letters as it gets surer.
const PLATE = `uniform sampler2D pics; uniform vec4 box, look; uniform vec3 left, right; uniform float sure, cut, show; uniform vec2 grid, cell;
float at(float i, vec2 u){ vec2 k=vec2(mod(i,grid.x),floor(i/grid.x)); u=clamp(u,.5/cell,1.-.5/cell); return texture(pics,(k+u)/grid).r; }
float drawn(vec2 u){ return mix(at(look.x,u),at(look.y,u),look.z); }
void main(){ ${PX} vec2 u=(p-box.xy)/box.zw; if(u.x<0.||u.y<0.||u.x>1.||u.y>1.) discard;
  float n=box.z>420.?64.:48.; vec2 g=vec2(n,n*box.w/box.z), id=floor(u*g), f=fract(u*g)-.5; float v=drawn((id+.5)/g), lamp=smoothstep(.10,-.10,length(f)-.50*sqrt(v))*v;
  float s=drawn(u), w=max(.03,fwidth(s)), type_=smoothstep(.5-w,.5+w,s); vec3 tint=mix(left,right,step(cut,u.x)), cool=mix(vec3(.10,.45,.75),vec3(.75,.97,1.),v);
  vec2 e=smoothstep(vec2(0.),vec2(.10),u)*smoothstep(vec2(0.),vec2(.10),1.-u); float soft_=mix(e.x*e.y,1.,sure);
  vec3 c=mix(cool*lamp*1.15,tint*type_,sure)+cool*s*.10*(1.-sure); o=vec4(c*soft_*show,mix(lamp,type_,sure)*soft_*show);
}`;

type V = [number, number, number];
export default (): Scene => {
  let page: Program, glow: Program, plate: Program, art: ImageBitmap | null = null, pics: WebGLTexture, freed = false, buf: WebGLBuffer, vao: WebGLVertexArrayObject, box = [0, 0, 0, 0], cut = 0.5, tint: V[] = [[1, 1, 1], [1, 1, 1]];
  const raw = Int8Array.from(atob(net.weights), (c) => c.charCodeAt(0)), rnd = dice(5), seeds = Float32Array.from({ length: 800 }, () => rnd()), data = new Float32Array(800 * 6 * 10); let count = 0;
  /** Weight `i` at snapshot `f`, between the ones that were kept. */
  const weight = (i: number, f: number) => { let k = 0; while (k < net.at.length - 2 && net.at[k + 1] <= f) k++; const a = net.at[k], b = net.at[k + 1], u = clamp((f - a) / (b - a)); return lerp(raw[k * net.size + i], raw[(k + 1) * net.size + i], u) / 127; };

  const push = (x: number, y: number, u: number, v: number, c: V, a: number, p: number, q: number) => { data.set([x, y, u, v, c[0], c[1], c[2], a, p, q], count); count += 10; };
  const quad = (p: number[][], c: V, a: number, s: number, q: number) => { for (const i of [0, 1, 2, 2, 1, 3]) push(p[i][0], p[i][1], p[i][2], p[i][3], c, a, s, q); };
  function line(a: P3, b: P3, w: number, c: V, k: number, signal: number, strong: number) {
    if (k < 0.012 || count > data.length - 60) return; const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, wa = w * a[2], wb = w * b[2];
    quad([[a[0] + nx * wa, a[1] + ny * wa, 0, 1], [a[0] - nx * wa, a[1] - ny * wa, 0, -1], [b[0] + nx * wb, b[1] + ny * wb, 1, 1], [b[0] - nx * wb, b[1] - ny * wb, 1, -1]], c, k, signal, strong);
  }
  const dot = (p: P3, r: number, c: V, k: number) => { if (count > data.length - 60 || k < 0.01) return; const q = r * p[2]; quad([[p[0] - q, p[1] - q, -1, -1], [p[0] + q, p[1] - q, 1, -1], [p[0] - q, p[1] + q, -1, 1], [p[0] + q, p[1] + q, 1, 1]], c, k, -1, 0); };
  type P3 = [number, number, number];

  return {
    length: 9.2,
    build(s) {
      page = s.program(PAGE); glow = s.program(GLOW, VERT); plate = s.program(PLATE); pics = s.texture(); const gl = s.gl;
      vao = gl.createVertexArray()!; gl.bindVertexArray(vao); buf = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
      [[2, 0], [2, 8], [4, 16], [2, 32]].forEach(([n, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, o); }); gl.bindVertexArray(null);
    },
    async load() { art = await sheet('ai'); },
    start(s) {
      if (art) s.upload(pics, art); const b = s.box(), em = b.em; box = [b.x - 0.75 * em, b.base - 1.045 * em, 1.5 * em, 1.25 * em]; // as the picture was set: baseline 1.045 em down
      cut = clamp((s.at(s.name.word[0]).x + s.name.word[0].w / 2 - box[0]) / box[2]); tint = s.name.word.map((l) => { const m = getComputedStyle(l.el).color.match(/[\d.]+/g) ?? []; return [0, 1, 2].map((i) => +(m[i] ?? 255) / 255) as V; });
    },
    frame(s, t, dt) {
      const g = s.g, W = s.W, H = s.H, gl = s.gl, word = s.name.word; s.wipe();
      const on = ease.io(seg(t, 0, 0.6)) * (1 - ease.io(seg(t, FOLD, END))), f = t < FREEZE ? seg(t, LEARN, KNOWS) * (net.base - 1) : t < TUNE ? net.base - 1 : lerp(net.base, net.count - 1, seg(t, TUNE, TUNED));
      if (!freed) { const back = t > HAND ? seg(t, HAND, HAND + 0.2) : 1 - ease.io(seg(t, 0.25, 0.75)); for (const l of word) l.o = art ? back : 1; }
      s.compose(dt, { letters: true }); s.fill(page, t, { on, at: [W / 2, box[1] + box[3]] });

      // The stack: four floors of neurons under the word, seen from a little above, turning slowly.
      const y0 = box[1] + box[3] * 0.93, room = H - y0 - (W < 600 ? 96 : 74), U = Math.min(W * 0.36, room * 0.62, 270), broad = clamp(W / U / 3.1, 1, 2.1), gap = room / 3.55, yaw = 0.55 + t * 0.11, C = Math.cos(yaw), Z = Math.sin(yaw), cx = box[0] + box[2] / 2, up = (i: number) => ease.expo(seg(t, 0.15 + i * 0.13, 0.85 + i * 0.13)) * (1 - ease.in(seg(t, FOLD + (3 - i) * 0.05, FOLD + 0.4 + (3 - i) * 0.05)));
      const place = (floor: number, x: number, z: number): P3 => { const k = up(floor), X = (x * C - z * Z) * k * broad, D = x * Z + z * C, q = 1 / (1 - D * 0.16) * (1.12 - floor * 0.08); return [cx + X * U * q, y0 + gap * (3.35 - floor) * lerp(1.3, 1, k) - gap * 0.55 + D * U * 0.27 * q, q]; };
      const node = (floor: number, i: number) => place(floor, ((i % SIDE) / (SIDE - 1) - 0.5) * 1.5, (Math.floor(i / SIDE) / (SIDE - 1) - 0.5) * 1.5), input = (i: number) => place(0, i ? 0.42 : -0.42, 0), lamp = (i: number): P3 => [box[0] + box[2] * (0.2 + 0.6 * ((i % SIDE) / 3)), box[1] + box[3] * (0.34 + 0.42 * (Math.floor(i / SIDE) / 3)), 0.8];
      const cold = ease.io(seg(t, FREEZE, FREEZE + 0.5)), busy = seg(t, LEARN - 0.3, LEARN) * (1 - seg(t, KNOWS - 0.1, FREEZE + 0.2)), tune = seg(t, TUNE - 0.2, TUNE) * (1 - seg(t, TUNED, TUNED + 0.3)), flash = Math.exp(-Math.abs(t - FREEZE - 0.12) * 7);
      const hue = (w: number): V => { const a: V = w > 0 ? [0.16, 0.74, 1] : [0.62, 0.28, 1]; return [lerp(a[0], 0.42, cold), lerp(a[1], 0.55, cold), lerp(a[2], 0.68, cold)]; }, HOT: V = [1, 0.2, 0.32], thin = Math.max(1.7, U * 0.0098); count = 0;
      const edge = (a: P3, b: P3, i: number, floor: number, scale = 1) => { const w = weight(i, Math.min(f, net.base - 1)), k = Math.min(up(floor), up(Math.min(3, floor + 1))); line(a, b, thin * (0.7 + Math.abs(w) * 1.5), hue(w), Math.abs(w) ** 1.25 * k * scale * (lerp(0.85, 0.42, cold) + flash * 0.3), (t * (0.75 + seeds[i] * 0.5) + seeds[i] * 7) % 1.6 - 0.1, busy * 0.9 + tune * 0.25 + (t > TUNED ? 0.3 : 0)); };
      for (let o = 0; o < N; o++) for (let i = 0; i < 2; i++) edge(input(i), node(1, o), o * 2 + i, 0, 1.2);
      for (let o = 0; o < N; o++) for (let i = 0; i < N; i++) { edge(node(1, i), node(2, o), 32 + o * N + i, 1); edge(node(2, i), node(3, o), 288 + o * N + i, 2); }
      const lit = 0.3 + 0.7 * seg(t, LEARN, KNOWS); for (let i = 0; i < N; i++) edge(node(3, i), lamp(i), 544 + i, 3, 1.5 * lit * (1 - seg(t, HAND, FOLD)));
      // The adapters: two neurons each, a narrow way round the frozen layers.
      const plug = ease.back(seg(t, PLUG, PLUG + 0.5)), leave = ease.in(seg(t, FOLD - 0.1, FOLD + 0.35));
      if (t > PLUG) for (let q = 0; q < 2; q++) {
        const side = q ? -1 : 1, away = lerp(3.2, 1, plug) + leave * 2.5, mid = [0, 1].map((r): P3 => { const a = node(q + 1, 5), b = node(q + 2, 10), y = (a[1] + b[1]) / 2; return [cx + side * (U * (0.2 + broad) * away + (r - 0.5) * U * 0.05), y + (r - 0.5) * gap * 0.3, 1]; }), k = seg(t, PLUG + 0.35, PLUG + 0.6) * (1 - leave), o0 = 560 + q * 64;
        for (let r = 0; r < 2; r++) { for (let i = 0; i < N; i++) { const a = weight(o0 + r * N + i, f), b = weight(o0 + 32 + i * 2 + r, f); line(node(q + 1, i), mid[r], thin * 1.1, HOT, (0.10 + Math.abs(a)) * 0.85 * k, (t * 1.3 + seeds[i + r * 40]) % 1.5 - 0.1, tune * 1.2); line(mid[r], node(q + 2, i), thin * 1.1, HOT, (0.05 + Math.abs(b)) * 0.95 * k, (t * 1.3 + seeds[i + r * 40] + 0.6) % 1.5 - 0.1, tune * 1.2); } dot(mid[r], U * 0.13, HOT, 1.25 * seg(t, PLUG, PLUG + 0.15) * (1 - leave)); }
      }
      for (let i = 0; i < 2; i++) dot(input(i), U * 0.12, [0.5, 0.85, 1], up(0)); for (let q = 1; q < 4; q++) for (let i = 0; i < N; i++) { const beat = 0.6 + 0.4 * Math.sin(t * (3 + seeds[i + q * 20] * 5) + seeds[i + q * 50] * 30) * (busy + tune * 0.6); dot(node(q, i), U * 0.115, [lerp(0.3, 0.55, cold), lerp(0.8, 0.68, cold), 1], up(q) * beat * lerp(1, 0.62, cold)); }
      gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count); s.common(glow, t); gl.viewport(0, 0, s.cv.width, s.cv.height); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.drawArrays(gl.TRIANGLES, 0, count / 10); gl.disable(gl.BLEND); gl.bindVertexArray(null);
      if (art && t < HAND + 0.25) s.fill(plate, t, { pics, box, look: [Math.floor(f), Math.min(net.count - 1, Math.ceil(f)), f % 1, 0], left: tint[0], right: tint[1], sure: ease.io(seg(t, KNOWS - 0.7, KNOWS)), cut, show: seg(t, 0.4, 0.8) * (1 - seg(t, HAND + 0.05, HAND + 0.25)), grid: [net.cols, Math.ceil(net.count / net.cols)], cell: [net.w, net.h] }, [box[0], box[1], box[2], box[3]]);

      // What is going on, in two short lines.
      const loss = net.loss[Math.round(f)].toFixed(3), says: [number, number, string, string][] = [[LEARN - 0.35, KNOWS + 0.02, 'learning to write', `609 parameters   loss ${loss}`], [KNOWS + 0.02, PLUG, t < FREEZE + 0.2 ? 'learned it' : 'weights frozen', 'one thing missing'], [PLUG, TUNED, '+ LoRA adapter: Turkish', t < TUNE ? 'rank 2   128 weights' : `rank 2   loss ${loss}`], [TUNED, FOLD + 0.2, 'it dots its İ now', `loss ${loss}`]];
      const big = clamp(W * 0.0145, 15, 21), ty = box[1] - big * 1.9 + box[3] * 0.06; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const [a, b, one, two] of says) { if (t < a || t > b) continue; const k = Math.min(seg(t, a, a + 0.15), 1 - seg(t, b - 0.08, b)); g.globalAlpha = k; g.font = `700 ${big}px ${MONO}`; g.fillStyle = a === PLUG || a === TUNED ? '#ff8296' : '#d9f3ff'; g.fillText(one, cx, ty); g.font = `500 ${big * 0.82}px ${MONO}`; g.fillStyle = '#9fb6c4'; g.fillText(two, cx, ty + big * 1.35); } g.globalAlpha = 1;
      if (t > END && !freed) { freed = true; word.forEach((l, i) => s.name.drop(l, i ? 240 : -240, -380, i ? 170 : -130)); }
    },
  };
};
