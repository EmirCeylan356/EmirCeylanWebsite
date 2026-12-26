// ── Breaking the page ──────────────────────────────────────────────────────
// The page texture cut into pieces that share every edge, so nothing shows until they move. Two
// cuts: `star` is a bullet through glass (straight spokes, broken rings), `chunks` is ice (long
// cracks, then shorter ones between them). A crack runs outward first; then each piece tips, turns in depth and falls.
import { dice, type Program, type Stage, type Uni } from './stage';

type P = [number, number];
const VERT = `#version 300 es
in vec2 a; in vec2 c; in vec4 s; in vec2 e;
uniform vec2 R, hit; uniform float T, D, go, spread, pull, burst;
out vec2 q, mid; out float edge, life; flat out float blow; flat out vec3 nrm; flat out vec4 sd;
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
  q=a; mid=c; edge=e.x; blow=e.y; sd=s;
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
/** A piece whose edge i (corner i to i+1) opened with blow at[i]; 9 is the rim of the screen. */
interface Cut { poly: P[]; at: number[] }
function cut(q: Cut, nx: number, ny: number, c: number, level: number): Cut {
  const poly: P[] = [], at: number[] = [];
  q.poly.forEach((a, i) => {
    const b = q.poly[(i + 1) % q.poly.length], da = a[0] * nx + a[1] * ny - c, db = b[0] * nx + b[1] * ny - c;
    const cross = (): P => { const t = da / (da - db); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
    if (da <= 0) { poly.push(a); at.push(q.at[i]); if (db > 0) { poly.push(cross()); at.push(level); } }
    else if (db <= 0) { poly.push(cross()); at.push(q.at[i]); }
  });
  return { poly, at };
}
const inScreen = (poly: P[], W: number, H: number) => clip(clip(clip(clip(poly, -1, 0, 0), 1, 0, W), 0, -1, 0), 0, 1, H);

export function star(W: number, H: number, hit: P, seed = 3): Cut[] {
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
  return polys.map((p) => inScreen(p, W, H)).filter((p) => p.length > 2).map((poly) => ({ poly, at: poly.map(() => 0) }));
}

/** Ice: long cracks first, then shorter ones between them. Each edge remembers which blow opened it (0, 1, 2). */
export function chunks(W: number, H: number, hit: P, seed = 5): Cut[] {
  const r = dice(seed), small = (W * H) / (W < 600 ? 120 : 190), out: Cut[] = [];
  const area = (p: P[]) => Math.abs(p.reduce((a, q, i) => { const n = p[(i + 1) % p.length]; return a + q[0] * n[1] - n[0] * q[1]; }, 0)) / 2;
  const split = (c: Cut, depth: number) => {
    const size = area(c.poly), mid: P = [c.poly.reduce((a, q) => a + q[0], 0) / c.poly.length, c.poly.reduce((a, q) => a + q[1], 0) / c.poly.length];
    const near = Math.exp(-Math.hypot(mid[0] - hit[0], mid[1] - hit[1]) / (0.3 * Math.min(W, H)));
    if (size < small * (1.9 - 1.45 * near) * (0.6 + r() * 0.9) || depth > 11) { out.push(c); return; }
    // The first cracks run through the blow; later ones cross the long side of their piece.
    let long: P = [1, 0], best = 0;
    c.poly.forEach((q, i) => { const n = c.poly[(i + 1) % c.poly.length], l = Math.hypot(n[0] - q[0], n[1] - q[1]); if (l > best) { best = l; long = [(n[0] - q[0]) / l, (n[1] - q[1]) / l]; } });
    const t = depth < 3 ? depth * 1.05 + 0.5 + (r() - 0.5) * 0.5 : Math.atan2(long[1], long[0]) + (r() - 0.5) * 1.15;
    const nx = Math.cos(t), ny = Math.sin(t), through: P = depth < 3 ? hit : [mid[0] + (r() - 0.5) * best * 0.3, mid[1] + (r() - 0.5) * best * 0.3];
    const k = nx * through[0] + ny * through[1], level = depth < 3 ? 0 : depth < 6 ? 1 : 2;
    const parts = [cut(c, nx, ny, k, level), cut(c, -nx, -ny, -k, level)].filter((q) => q.poly.length > 2 && area(q.poly) > 20);
    if (parts.length < 2) { if (depth < 3) split(c, depth + 1); else out.push(c); return; }
    for (const q of parts) split(q, depth + 1);
  };
  split({ poly: [[0, 0], [W, 0], [W, H], [0, H]], at: [9, 9, 9, 9] }, 0);
  return out.map((c) => ragged(c, W, H));
}

/** Nothing breaks along a ruler. Every edge is walked in short steps and pushed about by one fixed noise over
 *  the whole screen, so the two sides of a crack are pushed the same way and still fit. */
function ragged(c: Cut, W: number, H: number): Cut {
  const h = (x: number, y: number, k: number) => { const v = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v) - 0.5; };
  const n = (x: number, y: number, k: number) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, a = h(i, j, k), b = h(i + 1, j, k), d = h(i, j + 1, k), e = h(i + 1, j + 1, k); return a + (b - a) * f + (d - a) * g + (a - b - d + e) * f * g; };
  const push = ([x, y]: P): P => {
    const rim = Math.min(1, Math.min(x, W - x, y, H - y) / 30); // the edge of the screen stays straight
    const off = (k: number) => rim * (n(x / 90, y / 90, k) * 34 + n(x / 27, y / 27, k + 2) * 13 + n(x / 9, y / 9, k + 4) * 5);
    return [x + off(0), y + off(1)];
  };
  const poly: P[] = [], at: number[] = [];
  c.poly.forEach((a, i) => { const b = c.poly[(i + 1) % c.poly.length], m = c.at[i] === 9 ? 1 : Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 7)); for (let q = 0; q < m; q++) { poly.push(push([a[0] + ((b[0] - a[0]) * q) / m, a[1] + ((b[1] - a[1]) * q) / m])); at.push(c.at[i]); } });
  return { poly, at };
}

export class Shards {
  private vao: WebGLVertexArrayObject; private n: number; private p: Program;
  constructor(private s: Stage, polys: Cut[], frag: string, seed = 11) {
    const gl = s.gl, r = dice(seed), data: number[] = [];
    this.p = s.program(`in vec2 q, mid; in float edge, life; flat in float blow; flat in vec3 nrm; flat in vec4 sd;\n${frag}`, VERT);
    for (const { poly, at } of polys) {
      const cx = poly.reduce((a, p) => a + p[0], 0) / poly.length, cy = poly.reduce((a, p) => a + p[1], 0) / poly.length;
      const seedv = [r(), r(), r(), r()];
      poly.forEach((a, i) => {
        const b = poly[(i + 1) % poly.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const d = Math.abs((b[0] - a[0]) * (cy - a[1]) - (b[1] - a[1]) * (cx - a[0])) / len; // centre to this edge, px
        for (const [x, y, e] of [[a[0], a[1], 0], [b[0], b[1], 0], [cx, cy, d]]) data.push(x, y, cx, cy, ...seedv, e, at[i]);
      });
    }
    this.n = data.length / 10;
    this.vao = gl.createVertexArray()!; gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    [[2, 0], [2, 8], [4, 16], [2, 32]].forEach(([size, off], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, 40, off); });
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
