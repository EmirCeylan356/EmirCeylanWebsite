// ── The stage a word's scene plays on ──────────────────────────────────────
// Two canvases over the page: WebGL for light, glass, weather and fire, and a 2D one on top for
// drawn lines and type. `compose()` rebuilds the page as a texture every frame (character field,
// page content, the ten letters where they are right now), so a scene can bend or break the real
// page. Everything is made when a word is armed and thrown away when the scene ends.
import type { Letter, Name } from '../hero-letters';
import { paintLetter, paintPage } from './paint';

export const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
/** 0 to 1 as t goes from a to b. */
export const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const ease = {
  in: (t: number) => t * t * t,
  out: (t: number) => 1 - (1 - t) ** 3,
  expo: (t: number) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t)),
  io: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  back: (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2,
};
/** The same numbers for the same seed, so a scene looks the way it was tuned. */
export function dice(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const rgb = { base: '#0a0a0a', crimson: '#C41E3A', bright: '#E03050', white: '#ffffff', grey: '#AAAAAA', teal: '#0FB3D1' };
export const MONO = "'JetBrains Mono', ui-monospace, monospace", GROTESK = "'Space Grotesk', system-ui, sans-serif";

export interface Scene {
  /** Seconds. */
  length: number;
  /** Compile shaders and build meshes. The name is not known yet. */
  build(s: Stage): void;
  /** Pictures the scene would like to have before it starts. */
  load?(): Promise<unknown>;
  /** The scene starts; the page has just been painted. */
  start?(s: Stage): void;
  frame(s: Stage, t: number, dt: number): void;
  end?(s: Stage): void;
  /** Sound file, if not the word itself. */
  sound?: string;
  /** The scene scrolls the page itself. */
  scrolls?: boolean;
}

// Shared by every fragment shader. `p` is the pixel in CSS px from the top left, like the page.
const HEAD = `#version 300 es
precision highp float; precision highp sampler2D;
uniform vec2 R; uniform float T, D; uniform sampler2D P;
out vec4 o;
float h1(float n){ return fract(sin(n)*43758.5453); }
float h2(vec2 q){ vec3 a=fract(vec3(q.xyx)*.1031); a+=dot(a,a.yzx+33.33); return fract((a.x+a.y)*a.z); }
vec2 h22(vec2 q){ vec3 a=fract(vec3(q.xyx)*vec3(.1031,.1030,.0973)); a+=dot(a,a.yzx+33.33); return fract((a.xx+a.yz)*a.zy); }
float noise(vec2 q){ vec2 i=floor(q),f=fract(q); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 q){ float a=.5,s=0.; mat2 m=mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<5;i++){ s+=a*noise(q); q=m*q; a*=.5; } return s; }
vec3 page(vec2 q){ return texture(P, vec2(q.x/R.x, 1.-q.y/R.y)).rgb; }
vec3 soft(vec2 q, float lod){ return textureLod(P, vec2(q.x/R.x, 1.-q.y/R.y), lod).rgb; }
float luma(vec3 c){ return dot(c, vec3(.299,.587,.114)); }
`;
const QUAD = `#version 300 es
in vec2 a; void main(){ gl_Position=vec4(a,0.,1.); }`;

export type Uni = number | number[] | WebGLTexture;
export class Program {
  private loc = new Map<string, WebGLUniformLocation | null>();
  constructor(private gl: WebGL2RenderingContext, readonly id: WebGLProgram) {}
  set(u: Record<string, Uni>) {
    const gl = this.gl; let unit = 1;
    gl.useProgram(this.id);
    for (const [k, v] of Object.entries(u)) {
      if (!this.loc.has(k)) this.loc.set(k, gl.getUniformLocation(this.id, k));
      const l = this.loc.get(k)!;
      if (typeof v === 'number') gl.uniform1f(l, v);
      else if (Array.isArray(v)) { if (v.length === 2) gl.uniform2fv(l, v); else if (v.length === 3) gl.uniform3fv(l, v); else gl.uniform4fv(l, v); }
      else { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(l, unit++); }
    }
    return this;
  }
}

export class Stage {
  W = innerWidth; H = innerHeight;
  dpr: number;
  readonly cv = document.createElement('canvas');
  readonly top = document.createElement('canvas');
  readonly gl: WebGL2RenderingContext;
  readonly g: CanvasRenderingContext2D;
  /** The page as a texture, after compose(). */
  readonly page: WebGLTexture;
  name!: Name;
  private field = document.getElementById('ascii-fluid') as HTMLCanvasElement | null;
  private tex: { field: WebGLTexture; content: WebGLTexture };
  private glyphs = new Map<Letter, { t: WebGLTexture; cv: HTMLCanvasElement; w: number; h: number }>();
  private copy: Program; private quadBuf: WebGLBuffer; private fbo: WebGLFramebuffer;
  private ticks = 0; private programs: [Program, WebGLShader, WebGLShader][] = [];
  private held = false;

  constructor() {
    this.dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(3.7e6 / (this.W * this.H)));
    for (const c of [this.cv, this.top]) { c.width = Math.round(this.W * this.dpr); c.height = Math.round(this.H * this.dpr); c.style.width = `${this.W}px`; c.style.height = `${this.H}px`; c.className = 'word-stage'; c.setAttribute('aria-hidden', 'true'); }
    const gl = this.cv.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no WebGL2');
    this.gl = gl; this.g = this.top.getContext('2d')!;
    this.g.scale(this.top.width / this.W, this.top.height / this.H);
    this.quadBuf = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.page = this.texture(gl.LINEAR_MIPMAP_LINEAR);
    gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(this.cv.width, this.cv.height))) + 1, gl.RGBA8, this.cv.width, this.cv.height);
    this.fbo = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.page, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.tex = { field: this.texture(), content: this.texture() };
    // Draws one layer or one letter into the page texture.
    this.copy = this.program(`uniform sampler2D S; uniform float A; in vec2 q; void main(){ o=texture(S,q)*A; }`, `#version 300 es
      in vec2 a; uniform vec2 R, at, size, turn; out vec2 q;
      void main(){ vec2 c=a*.5+.5; vec2 v=(c-.5)*size; v=vec2(v.x*turn.x-v.y*turn.y, v.x*turn.y+v.y*turn.x)+at; q=c; gl_Position=vec4(v.x/R.x*2.-1., 1.-v.y/R.y*2., 0., 1.); }`);
    this.square = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, this.square);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  }
  private square: WebGLBuffer;

  texture(min = this.gl.LINEAR as number) {
    const gl = this.gl, t = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  /** A rendered picture, sent to the card the first time it is there: on a slow line that can be after the scene has started. */
  show(t: WebGLTexture, img: ImageBitmap | null) { if (img && !this.sent.has(t)) { this.sent.add(t); this.upload(t, img); } return !!img; }
  private sent = new Set<WebGLTexture>();
  upload(t: WebGLTexture, src: TexImageSource) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  }
  /** Compiling starts here and finishes in the background; ready() reports mistakes. */
  program(frag: string, vert = QUAD) {
    const gl = this.gl, id = gl.createProgram()!;
    const make = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(id, s); return s; };
    const v = make(gl.VERTEX_SHADER, vert), f = make(gl.FRAGMENT_SHADER, HEAD + frag);
    ['a', 'c', 's', 'e'].forEach((n, i) => gl.bindAttribLocation(id, i, n)); gl.linkProgram(id);
    const p = new Program(gl, id); this.programs.push([p, v, f]);
    return p;
  }
  private checkPrograms() {
    const gl = this.gl;
    for (const [p, v, f] of this.programs) if (!gl.getProgramParameter(p.id, gl.LINK_STATUS)) throw new Error(gl.getShaderInfoLog(v) || gl.getShaderInfoLog(f) || gl.getProgramInfoLog(p.id) || 'shader');
  }

  /** Drivers finish a shader at its first draw. Draw each one once, one pixel, before anyone is watching. */
  warm() {
    const gl = this.gl;
    gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, 1, 1); gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    for (const [p] of this.programs) { gl.useProgram(p.id); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.disable(gl.SCISSOR_TEST); gl.flush();
  }
  open(name: Name) {
    this.name = name;
    this.checkPrograms();
    this.repaint(() => false);
    for (const l of name.letters) { const p = paintLetter(l.el, l.w, this.dpr); const t = this.texture(); this.upload(t, p.cv); this.glyphs.set(l, { t, ...p }); }
    document.body.append(this.cv, this.top);
  }
  /** Paint the page's content again without some of it, for scenes that move those parts themselves. */
  repaint(hide: (el: Element) => boolean) { this.upload(this.tex.content, this.picture(hide)); }
  picture(hide: (el: Element) => boolean) {
    const letters = new Set<Element>(this.name.letters.map((l) => l.el));
    return paintPage(this.W, this.H, this.dpr, (el) => letters.has(el) || el === this.field || el === this.cv || el === this.top || /shelf-/.test(el.className?.toString() ?? '') || hide(el));
  }
  /** Where a letter's centre is on the screen right now. */
  at(l: Letter) { const o = this.name.hero.getBoundingClientRect(); return { x: o.left + l.hx + l.dx, y: o.top + l.hy + l.dy }; }
  /** Draw a letter of the name on the 2D canvas, for scenes that put something in front of it. */
  letter(l: Letter, x: number, y: number, size = 1, turn = 0, g = this.g) {
    const k = this.glyphs.get(l)!;
    g.save(); g.translate(x, y); g.rotate(turn); g.drawImage(k.cv, (-k.w * size) / 2, (-k.h * size) / 2, k.w * size, k.h * size); g.restore();
  }
  /** The word's box on the screen: centre, size, the line it stands on. */
  box() {
    const w = this.name.word, o = this.name.hero.getBoundingClientRect(), a = w[0], z = w[w.length - 1], em = this.name.em;
    const x0 = o.left + a.hx + a.tx - a.w / 2, x1 = o.left + z.hx + z.tx + z.w / 2, y = o.top + a.hy + a.ty;
    return { x: (x0 + x1) / 2, y, w: x1 - x0, h: em * 0.7, x0, x1, base: y + em * 0.35, em };
  }
  /** Stir, step or empty the character field; see ascii-fluid.ts. */
  stir(detail: Record<string, unknown>) { this.field?.dispatchEvent(new CustomEvent('field', { detail })); }

  /** Rebuild the page texture. `field` false keeps the character field frozen; `letters` false leaves the name out. */
  compose(dt: number, opt: { field?: boolean; letters?: boolean; blur?: boolean } = {}) {
    const gl = this.gl;
    if (this.field && !this.field.getContext('webgl')?.isContextLost()) { // lost: keep the last picture of it
      if (!this.held) { this.held = true; this.stir({ lend: true, step: 0 }); this.upload(this.tex.field, this.field); }
      else if (opt.field !== false && this.ticks++ % 2 === 0) { this.stir({ step: Math.min(1 / 30, dt * 2) }); this.upload(this.tex.field, this.field); }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, this.cv.width, this.cv.height);
    gl.clearColor(10 / 255, 10 / 255, 10 / 255, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.square); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const put = (S: WebGLTexture, x: number, y: number, w: number, h: number, r = 0, A = 1) => {
      this.copy.set({ S, A, R: [this.W, this.H], at: [x, y], size: [w, h], turn: [Math.cos(r), Math.sin(r)] });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    if (this.field) put(this.tex.field, this.W / 2, this.field.clientHeight / 2, this.field.clientWidth, this.field.clientHeight);
    put(this.tex.content, this.W / 2, this.H / 2, this.W, this.H);
    if (opt.letters !== false) for (const l of this.name.letters) {
      const s = this.glyphs.get(l)!, c = this.at(l);
      if (l.o > 0 && l.s > 0) put(s.t, c.x, c.y, s.w * l.s, s.h * l.s, (l.r * Math.PI) / 180, l.o);
    }
    gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (opt.blur) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.page); gl.generateMipmap(gl.TEXTURE_2D); }
  }
  /** Shader inputs every scene shares. */
  common(p: Program, t: number, u: Record<string, Uni> = {}) { return p.set({ P: this.page, R: [this.W, this.H], D: this.dpr, T: t, ...u }); }
  clear() { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.cv.width, this.cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); }
  /** Run a shader over the whole screen, or only over a box in CSS px. Colours are premultiplied. */
  fill(p: Program, t: number, u: Record<string, Uni> = {}, box?: [number, number, number, number]) {
    const gl = this.gl;
    this.common(p, t, u);
    gl.viewport(0, 0, this.cv.width, this.cv.height);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (box) { const d = this.dpr; gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.floor(box[0] * d), Math.floor((this.H - box[1] - box[3]) * d), Math.ceil(box[2] * d), Math.ceil(box[3] * d)); }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND);
  }
  /** Run a shader once into a texture of its own, for patterns that never change. Read it at p/R, y down. */
  bake(p: Program, scale = 1, u: Record<string, Uni> = {}) { const f = this.target(scale); f.paint(p, 0, u); return f.t; }
  /** A smaller picture to draw something soft and expensive into, frame by frame. */
  target(scale: number) {
    const gl = this.gl, w = Math.max(1, Math.round(this.cv.width * scale)), h = Math.max(1, Math.round(this.cv.height * scale)), t = this.texture(), f = gl.createFramebuffer()!;
    gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { t, paint: (p: Program, time: number, u: Record<string, Uni> = {}) => {
      this.common(p, time, { D: this.dpr * scale, ...u });
      gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    } };
  }
  wipe() { this.g.clearRect(0, 0, this.W, this.H); }
  close() {
    if (this.held) this.stir({ lend: false });
    this.cv.remove(); this.top.remove();
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
/** First line of every full-screen shader's main(): the pixel in CSS px. */
export const PX = 'vec2 p=vec2(gl_FragCoord.x, R.y*D-gl_FragCoord.y)/D;';
