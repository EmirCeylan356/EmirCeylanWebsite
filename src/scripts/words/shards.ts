// ── Breaking the page ──────────────────────────────────────────────────────
// The page texture cut into pieces that share every edge, so nothing shows until they move. Two
// cuts: `star` is a bullet through glass (straight spokes, broken rings), `chunks` is ice (Voronoi
// cells). A crack runs outward first; then each piece tips, turns in depth and falls.
import { dice, type Program, type Stage, type Uni } from './stage';

type P = [number, number];
const VERT = `#version 300 es
in vec2 a; in vec2 c; in vec4 s; in float e;
uniform vec2 R, hit; uniform float T, D, go, spread, pull, burst;
out vec2 q, mid; out float edge, life; flat out vec3 nrm; flat out vec4 sd;
void main(){
  float d=distance(c,hit), wait=s.x*.34+d*spread;
  life=max(0., T-go-wait);
  vec2 dir=normalize(c-hit+.001);
  vec3 ax=normalize(vec3(s.y-.5, s.z-.5, (s.w-.5)*.6)); float an=life*(1.6+s.z*4.2)*(s.y>.5?1.:-1.);
  // Before it lets go, each piece already sits a little crooked.
  float set=.012*(s.w-.5);
  vec3 v=vec3(a-c,0.); an+=set;
  v=v*cos(an)+cross(ax,v)*sin(an)+ax*dot(ax,v)*(1.-cos(an));
  vec3 n=vec3(0.,0.,1.); nrm=n*cos(an)+cross(ax,n)*sin(an)+ax*dot(ax,n)*(1.-cos(an));
  float near=exp(-d/(.28*min(R.x,R.y)));
  vec3 w=vec3(c,0.)+v;
  w.xy+=dir*life*burst*(.25+near*1.5)*(.4+s.w);
  w.y+=.5*pull*life*life-life*burst*.25*s.y;
  w.z+=life*burst*(s.z*1.3+near);
  float f=1100., k=max(.08, 1.-w.z/f);
  q=a; mid=c; edge=e; sd=s;
  vec2 ndc=((w.xy-R*.5)/k)/R*2.;
  gl_Position=vec4(ndc.x*k, -ndc.y*k, clamp(-w.z/4000.,-.98,.98)*k, k);
}`;

function clip(poly: P[], nx: number, ny: number, c: number) { // keep n·p <= c
  const out: P[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], da = a[0] * nx + a[1] * ny - c, db = b[0] * nx + b[1] * ny - c;
    if (da <= 0) out.push(a);
    if (da * db < 0) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}
const inScreen = (poly: P[], W: number, H: number) => clip(clip(clip(clip(poly, -1, 0, 0), 1, 0, W), 0, -1, 0), 0, 1, H);

export function star(W: number, H: number, hit: P, seed = 3): P[][] {
  const r = dice(seed), n = W < 600 ? 19 : 27, far = Math.hypot(Math.max(hit[0], W - hit[0]), Math.max(hit[1], H - hit[1])) * 1.08, unit = Math.min(W, H);
  const ang = Array.from({ length: n }, (_, i) => ((i + (r() - 0.5) * 0.75) / n) * Math.PI * 2);
  const at = (i: number, d: number): P => [hit[0] + Math.cos(ang[i % n]) * d, hit[1] + Math.sin(ang[i % n]) * d];
  const polys: P[][] = [];
  for (let i = 0; i < n; i++) {
    // Rings step outward by growing amounts, differently in every wedge; some break slanted.
    let a = 0, b = 0, d = unit * (0.012 + r() * 0.012);
    while (a < far || b < far) {
      const a2 = d * (0.82 + r() * 0.36), b2 = d * (0.82 + r() * 0.36), na = Math.max(a2, a + 1), nb = Math.max(b2, b + 1);
      const quad: P[] = a === 0 ? [at(i, 0), at(i, na), at(i + 1, nb)] : [at(i, a), at(i, na), at(i + 1, nb), at(i + 1, b)];
      // Long pieces far out split once more, corner to corner.
      if (a > unit * 0.2 && r() < 0.45) { const k = r() < 0.5 ? 0 : 1; polys.push([quad[k], quad[k + 1], quad[k + 2]], [quad[k + 2], quad[(k + 3) % 4], quad[k]]); } else polys.push(quad);
      a = na; b = nb; d = Math.max(a, b) * (1.35 + r() * 0.55);
    }
  }
  return polys.map((p) => inScreen(p, W, H)).filter((p) => p.length > 2);
}

export function chunks(W: number, H: number, hit: P, seed = 5): P[][] {
  const r = dice(seed), cell = Math.sqrt((W * H) / (W < 600 ? 70 : 130)), sites: P[] = [];
  for (let y = -cell / 2; y < H + cell; y += cell) for (let x = -cell / 2; x < W + cell; x += cell) sites.push([x + (r() - 0.5) * cell * 1.15 + cell / 2, y + (r() - 0.5) * cell * 1.15 + cell / 2]);
  // Smaller pieces around the blow.
  for (let i = 0; i < 26; i++) { const a = r() * 6.283, d = cell * (0.1 + r() * 1.7); sites.push([hit[0] + Math.cos(a) * d, hit[1] + Math.sin(a) * d]); }
  return sites.map((s, i) => {
    let poly: P[] = [[0, 0], [W, 0], [W, H], [0, H]];
    for (let j = 0; j < sites.length && poly.length; j++) {
      if (j === i) continue;
      const t = sites[j], nx = t[0] - s[0], ny = t[1] - s[1];
      poly = clip(poly, nx, ny, (t[0] ** 2 - s[0] ** 2 + t[1] ** 2 - s[1] ** 2) / 2);
    }
    return poly;
  }).filter((p) => p.length > 2);
}

export class Shards {
  private vao: WebGLVertexArrayObject; private n: number; private p: Program;
  constructor(private s: Stage, polys: P[][], frag: string, seed = 11) {
    const gl = s.gl, r = dice(seed), data: number[] = [];
    this.p = s.program(`in vec2 q, mid; in float edge, life; flat in vec3 nrm; flat in vec4 sd;\n${frag}`, VERT);
    for (const poly of polys) {
      const cx = poly.reduce((a, p) => a + p[0], 0) / poly.length, cy = poly.reduce((a, p) => a + p[1], 0) / poly.length;
      const seedv = [r(), r(), r(), r()];
      poly.forEach((a, i) => {
        const b = poly[(i + 1) % poly.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const d = Math.abs((b[0] - a[0]) * (cy - a[1]) - (b[1] - a[1]) * (cx - a[0])) / len; // centre to this edge, px
        for (const [x, y, e] of [[a[0], a[1], 0], [b[0], b[1], 0], [cx, cy, d]]) data.push(x, y, cx, cy, ...seedv, e);
      });
    }
    this.n = data.length / 9;
    this.vao = gl.createVertexArray()!; gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    [[2, 0], [2, 8], [4, 16], [1, 32]].forEach(([size, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, 36, at); });
    gl.bindVertexArray(null);
  }
  /** `go` is when the first piece lets go, `spread` seconds per px outward, `pull` gravity, `burst` push from the blow. */
  draw(t: number, u: Record<string, Uni>) {
    const gl = this.s.gl;
    this.s.common(this.p, t, { spread: 0.0004, pull: 2400, burst: 260, ...u });
    gl.viewport(0, 0, this.s.cv.width, this.s.cv.height);
    gl.bindVertexArray(this.vao);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES, 0, this.n);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(null);
  }
}
