"""REALM's country: sky, far range, the castle on its crag, the near ridge with firs. Four pictures with
the same camera, so the scene can slide them past each other.

  blender ... -P scripts/word-art/valley.py -- <folder> [samples]     (PARTS=sky,far,castle,near)
"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from kit import *
import random
PARTS = os.environ.get('PARTS', 'sky,far,castle,near').split(','); W, H = 1792, 1008
SUN = Vector((-.34, 1, .055)).normalized()

def grid(n, seed):
    """Smooth random numbers on a lattice, read anywhere."""
    g = np.random.default_rng(seed).random((n, n)); 
    def at(x, y): xi, yi = np.floor(x).astype(int), np.floor(y).astype(int); fx, fy = x - xi, y - yi; fx, fy = fx ** 3 * (fx * (fx * 6 - 15) + 10), fy ** 3 * (fy * (fy * 6 - 15) + 10); a = lambda i, j: g[(yi + j) % n, (xi + i) % n]; return (a(0, 0) * (1 - fx) + a(1, 0) * fx) * (1 - fy) + (a(0, 1) * (1 - fx) + a(1, 1) * fx) * fy
    return at
def ridged(x, y, seed, octaves=9, gain=.52):
    """Mountains: ridges sharpen where the ground is already high, and valleys stay smooth."""
    f = grid(256, seed); warp = grid(256, seed + 50); x = x + (warp(x * .7, y * .7) - .5) * 1.1; y = y + (warp(x * .7 + 40, y * .7 + 9) - .5) * 1.1; h, amp, w, tot = 0, 1., 1., 0
    for i in range(octaves): n = (1 - np.abs(f(x, y) * 2 - 1)) ** 2 * w; w = np.clip(n * 1.9, 0, 1); h = h + n * amp; tot += amp; amp *= gain; x, y = x * 1.62 + y * 1.17 + 7.1, y * 1.62 - x * 1.17 + 3.7
    return h / tot
def land(name, x0, x1, y0, y1, nx, ny, height, m):
    X, Y = np.meshgrid(np.linspace(x0, x1, nx), np.linspace(y0, y1, ny)); Z = height(X, Y); v = np.stack([X, Y, Z], -1).reshape(-1, 3); i = np.arange((ny - 1) * nx).reshape(ny - 1, nx)[:, :-1].ravel(); f = np.stack([i, i + 1, i + nx + 1, i + nx], 1); d = bpy.data.meshes.new(name); d.from_pydata(v.tolist(), [], f.tolist()); d.polygons.foreach_set('use_smooth', [True] * len(f)); d.materials.append(m); o = bpy.data.objects.new(name, d); bpy.context.collection.objects.link(o); return o
def air(m, near, far, top, colour, low):
    """Air in front of things: more with distance, more in the valleys."""
    t = m.node_tree; out = t.nodes['Material Output']; src = out.inputs['Surface'].links[0].from_socket; cam = node(m, 'ShaderNodeCameraData'); a = node(m, 'ShaderNodeMapRange'); a.inputs['From Min'].default_value = near; a.inputs['From Max'].default_value = far; a.inputs['To Max'].default_value = top; link(m, cam.outputs['View Distance'], a.inputs[0])
    geo = node(m, 'ShaderNodeNewGeometry'); s3 = node(m, 'ShaderNodeSeparateXYZ'); link(m, geo.outputs['Position'], s3.inputs[0]); b = node(m, 'ShaderNodeMapRange'); b.inputs['From Min'].default_value = low[0]; b.inputs['From Max'].default_value = low[1]; b.inputs['To Min'].default_value = low[2]; b.inputs['To Max'].default_value = 0; link(m, s3.outputs[2], b.inputs[0]); mx = node(m, 'ShaderNodeMath', operation='MAXIMUM'); link(m, a.outputs[0], mx.inputs[0]); link(m, b.outputs[0], mx.inputs[1])
    e = node(m, 'ShaderNodeEmission'); e.inputs[0].default_value = (*colour, 1); mix = node(m, 'ShaderNodeMixShader'); link(m, mx.outputs[0], mix.inputs[0]); link(m, src, mix.inputs[1]); link(m, e.outputs[0], mix.inputs[2]); link(m, mix.outputs[0], out.inputs['Surface'])
def rock(name, dark, light, snow=None):
    m = mat(name, dark, .9); b = m.node_tree.nodes['Principled BSDF']; geo = node(m, 'ShaderNodeNewGeometry'); s3 = node(m, 'ShaderNodeSeparateXYZ'); link(m, geo.outputs['Normal'], s3.inputs[0]); n = node(m, 'ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 1.4; n.inputs['Detail'].default_value = 12; link(m, geo.outputs['Position'], n.inputs['Vector']); ad = node(m, 'ShaderNodeMath', operation='MULTIPLY_ADD'); ad.inputs[1].default_value = .55; link(m, n.outputs[0], ad.inputs[0]); link(m, s3.outputs[2], ad.inputs[2]); r = node(m, 'ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .62; r.color_ramp.elements[0].color = (*dark, 1); r.color_ramp.elements[1].position = .98; r.color_ramp.elements[1].color = (*light, 1)
    if snow: q = r.color_ramp.elements.new(1.0); r.color_ramp.elements[1].position = .90; q.color = (*snow, 1)
    link(m, ad.outputs[0], r.inputs[0]); link(m, r.outputs[0], b.inputs['Base Color']); bp = node(m, 'ShaderNodeBump'); bp.inputs['Strength'].default_value = .6; bp.inputs['Distance'].default_value = .12; link(m, n.outputs[0], bp.inputs['Height']); link(m, bp.outputs[0], b.inputs['Normal']); return m
def start(clear):
    s = scene(W, H, clear, bounces=4); s.cycles.samples = SAMPLES; world(s, (.16, .10, .26), .75); l = bpy.data.lights.new('s', 'SUN'); l.energy = 9; l.color = (1, .43, .17); l.angle = .05; o = bpy.data.objects.new('s', l); bpy.context.collection.objects.link(o); o.rotation_euler = (-SUN - Vector((0, 0, .16))).to_track_quat('-Z', 'Y').to_euler(); area((-60, -30, 60), (0, 40, 0), 60, 26000, (.42, .40, 1)); camera(s, (0, 0, 7.2), (0, 60, 9.4), 30); s.camera.data.clip_end = 2000; return s
def shoot(s, name): s.render.filepath = os.path.join(OUT, name + '.png'); bpy.ops.render.render(write_still=True); print('FRAME', name, flush=True)

def sky():
    """Painted in numbers, not rendered: air, stars, two moons, and clouds lit from under the horizon."""
    x, y = np.meshgrid((np.arange(W) + .5) / W * 16 / 9, 1 - (np.arange(H) + .5) / H); e = y - .30; c = np.zeros((H, W, 3)); stops = [(-.4, (.95, .42, .16)), (0, (1.0, .47, .18)), (.07, (.86, .30, .20)), (.17, (.50, .15, .27)), (.31, (.19, .075, .25)), (.48, (.060, .040, .150)), (.72, (.018, .018, .070))]
    for k in range(3): c[..., k] = np.interp(e, [q[0] for q in stops], [q[1][k] for q in stops])
    sx = .8889 + SUN.x / SUN.y * .83 ; d = np.hypot(x - sx, (e - .03) * 1.15); c += np.exp(-d ** 2 * 26)[..., None] * np.array((.85, .46, .16)) + np.exp(-d * 3.4)[..., None] * np.array((.30, .10, .03))
    r = np.random.default_rng(2); st = np.zeros((H, W)); n = 900; px, py, br = r.integers(2, W - 2, n), (r.random(n) ** 1.4 * H * .62).astype(int) + 1, r.random(n) ** 5 * 1.3 + .10
    for a, b, k in zip(px, py, br): st[b, a] += k; [st.__setitem__((b + q, a + w), st[b + q, a + w] + k * .28) for q, w in ((0, 1), (1, 0), (0, -1), (-1, 0))]
    c += (st * np.clip((e - .16) * 4, 0, 1))[..., None] * np.array((.9, .88, 1))
    def moon(cx, cy, R, seed, lit, tint, phase):
        nonlocal c; dx, dy = (x - cx) / R, (y - cy) / R; q = dx * dx + dy * dy; z = np.sqrt(np.clip(1 - q, 0, 1)); f = [grid(128, seed + i) for i in range(5)]; u, v = dx / (.6 + z * .7) * 3 + 20, dy / (.6 + z * .7) * 3 + 20; t = sum(f[i](u * 2 ** i, v * 2 ** i) / 2 ** i for i in range(5)) / 1.9; cr = np.zeros_like(t); rr = np.random.default_rng(seed)
        for _ in range(150): a, b, k = rr.uniform(-1, 1), rr.uniform(-1, 1), .010 + .085 * rr.random() ** 4; w = np.hypot(dx - a, dy - b) / k; cr += np.where(w < 1.35, .045 * np.exp(-((w - 1) * 5) ** 2) - .040 * np.clip(1 - w * w, 0, 1), 0) * (k / .05) ** .5
        gx, gy = np.gradient(t * .10 + cr, axis=1) * H * R * .5, -np.gradient(t * .10 + cr, axis=0) * H * R * .5; L = np.array(phase) / np.linalg.norm(phase); sh = np.clip((dx - gx) * L[0] + (dy - gy) * L[1] + z * L[2], 0, 1) ** .8; m = np.clip((1 - np.sqrt(q)) * R * H + .5, 0, 1); face = (.12 + 1.35 * np.clip(t - .12, 0, 1) + cr * 2)[..., None] * np.array(tint) * (sh * lit + .05)[..., None]; c = c * (1 - m[..., None]) + (face + c * .55) * m[..., None]; c += (np.exp(-np.clip(np.sqrt(q) - 1, 0, 9) * 3.2) * (1 - m) * .20)[..., None] * np.array(tint)
    moon(1.20, .765, .125, 31, 1.35, (1, .84, .72), (-.62, -.42, .66)); moon(.985, .885, .030, 77, 1.2, (.72, .80, 1), (-.62, -.42, .5))
    # Clouds: long, layered, thin; bright where the light comes through from below.
    f = [grid(256, 90 + i) for i in range(8)]
    def fb(u, v, n=8): return sum(f[i](u * 2 ** i + i * 9, v * 2 ** i + i * 5) * .55 ** i for i in range(n)) / sum(.55 ** i for i in range(n))
    for sc, lo, hi, a0, k0 in ((2.0, .50, .72, .80, 1.), (3.6, .54, .76, .6, 2.)):
        v = np.log(np.clip(e + .10, .02, 9)) * 3.3; w = fb(x * sc + 3 * k0, v * 1.9 + 11 * k0); w2 = fb(x * sc + 3 * k0 + (w - .5) * 1.4, v * 1.9 + 11 * k0 + (w - .5) * .9); under = fb(x * sc + 3 * k0 + (w - .5) * 1.4, v * 1.9 + 11 * k0 + (w - .5) * .9 + .16); a = np.clip((w2 - lo) / (hi - lo), 0, 1); a = a * a * (3 - 2 * a) * a0 * np.clip((e + .02) * 9, 0, 1) * np.clip(1.25 - e * 1.5, 0, 1); edge = np.clip((w2 - under) * 7 + .35, 0, 1); near = np.exp(-d * 1.7); warm = np.stack([np.interp(e, [0, .2, .5], q) for q in ((1.15, .95, .40), (.52, .32, .14), (.25, .27, .25))], -1); cool = np.stack([np.interp(e, [0, .2, .5], q) for q in ((.55, .26, .07), (.19, .10, .045), (.20, .20, .12))], -1); col = cool * (1 - edge[..., None]) + warm * edge[..., None] * (.75 + .9 * near)[..., None]; c = c * (1 - a[..., None]) + col * a[..., None]
    c = 1 - np.exp(-c * 1.15); c = np.clip(c + (r.random((H, W, 1)) - .5) / 200, 0, 1) ** (1 / 1.55); p = np.concatenate([c[::-1], np.ones((H, W, 1))], -1).astype(np.float32); im = bpy.data.images.new('sky', W, H); im.pixels.foreach_set(p.ravel()); im.filepath_raw = os.path.join(OUT, 'sky.png'); im.file_format = 'PNG'; im.save(); print('FRAME sky', flush=True)

def far():
    s = start(True); m = rock('far', (.085, .055, .10), (.20, .12, .15), (.62, .50, .56)); air(m, 60, 330, .88, (.50, .150, .165), (2, 17, .86))
    def h(x, y): return -6 + ridged(x * .021 + 3, y * .021 + 1, 5) * 54 * np.clip((y - 70) / 90, 0, 1) ** .8 * (.55 + .45 * np.clip(np.abs(x - 6) / 80, 0, 1))
    land('far', -230, 230, 72, 330, 1150, 640, h, m); shoot(s, 'far')

def castle():
    s = start(True); m = rock('mid', (.034, .022, .040), (.11, .055, .070)); air(m, 30, 130, .60, (.34, .095, .125), (-2, 6.5, .80)); CX, CY = 9.5, 62
    def h(x, y): base = -7 + ridged(x * .040 + 9, y * .040 + 4, 21) * 15 * np.clip((y - 42) / 22, .15, 1) * (.45 + .55 * np.clip(np.abs(x - CX) / 34, 0, 1)); d = np.hypot((x - CX) / 1.15, y - CY); crag = 12.2 - np.clip(d - 3.6, 0, 99) * (1.75 - .5 * np.clip(d / 20, 0, 1)) + (ridged(x * .13, y * .13, 8, 8) - .42) * 11 * np.clip((d - 3.2) / 5, 0, 1); return np.maximum(base, crag)
    land('mid', -95, 95, 40, 120, 1100, 560, h, m)
    stone = mat('stone', (.13, .085, .10), .9); t = stone.node_tree; br = node(stone, 'ShaderNodeTexNoise'); br.inputs['Scale'].default_value = 7; br.inputs['Detail'].default_value = 10; rr = node(stone, 'ShaderNodeValToRGB'); rr.color_ramp.elements[0].color = (.055, .035, .05, 1); rr.color_ramp.elements[1].color = (.21, .14, .145, 1); link(stone, br.outputs[0], rr.inputs[0]); link(stone, rr.outputs[0], t.nodes['Principled BSDF'].inputs['Base Color']); air(stone, 30, 130, .42, (.34, .095, .125), (-9, -8, 0)); tile = mat('tile', (.055, .022, .045), .7); air(tile, 30, 130, .42, (.34, .095, .125), (-9, -8, 0)); lit = glow('lit', (1, .48, .13), 7); rnd = random.Random(6)
    def tower(x, y, r, z0, z1, roof=2.6, n=20):
        k = lathe('t', [(0, z0), (r * 1.12, z0), (r, z0 + 1.2), (r * .97, z1 - .5), (r * 1.22, z1 - .1), (r * 1.22, z1 + .22), (0, z1 + .22)], stone, n, False); k.location = (x, y, 0)
        for i in range(10): a = i / 10 * math.tau; bpy.ops.mesh.primitive_cube_add(size=1, location=(x + math.cos(a) * r * 1.14, y + math.sin(a) * r * 1.14, z1 + .36), rotation=(0, 0, a)); o = bpy.context.object; o.scale = (r * .16, r * .34, .30); o.data.materials.append(stone)
        if roof: q = lathe('r', [(0, z1 + .2), (r * 1.10, z1 + .2), (r * .52, z1 + roof * .52), (0, z1 + roof)], tile, n, False); q.location = (x, y, 0); tubes_(x, y, z1 + roof - .1, z1 + roof + .7)
        for i in range(int((z1 - z0) * .9)):
            if rnd.random() < .62: a = -math.pi / 2 + rnd.uniform(-.85, .85); bpy.ops.mesh.primitive_cube_add(size=1, location=(x + math.cos(a) * r * 1.0, y + math.sin(a) * r * 1.0, rnd.uniform(z0 + 1.4, z1 - .7)), rotation=(0, 0, a)); o = bpy.context.object; o.scale = (.08, .10, .24); o.data.materials.append(lit)
    def tubes_(x, y, a, b): bpy.ops.mesh.primitive_cylinder_add(radius=.025, depth=b - a, location=(x, y, (a + b) / 2)); bpy.context.object.data.materials.append(tile)
    def wall(x0, y0, x1, y1, z0, z1, d=.35):
        L = math.hypot(x1 - x0, y1 - y0); a = math.atan2(y1 - y0, x1 - x0); bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), rotation=(0, 0, a)); o = bpy.context.object; o.scale = (L, d, z1 - z0); o.data.materials.append(stone)
        for i in range(int(L / .42)): q = (i + .5) * .42 / L; bpy.ops.mesh.primitive_cube_add(size=1, location=(x0 + (x1 - x0) * q, y0 + (y1 - y0) * q, z1 + .13), rotation=(0, 0, a)); o = bpy.context.object; o.scale = (.22, d, .28); o.data.materials.append(stone)
    x, y = CX, CY; tower(x + .1, y + .6, .98, 10.5, 19.6, 3.9); tower(x - 1.5, y + .2, .68, 10.5, 16.8, 3.1); tower(x + 1.75, y + .1, .74, 10.5, 17.7, 3.2); tower(x - 3.2, y - 1.0, .62, 9.0, 14.3, 2.5); tower(x + 3.4, y - 1.0, .66, 9.0, 14.9, 2.6); tower(x + .75, y - 1.9, .42, 10, 15.4, 2.2); tower(x - .55, y - 2.4, .60, 9.0, 13.6, 0); tower(x + .95, y - 2.6, .60, 9.0, 13.6, 0); wall(x - 3.2, y - 1.0, x - .55, y - 2.4, 8.5, 12.7); wall(x + .95, y - 2.5, x + 3.4, y - 1.0, 8.5, 12.7); wall(x - .55, y - 2.4, x + .95, y - 2.5, 8.5, 13.0); wall(x - 1.6, y - .3, x + 1.8, y - .3, 10, 15.2, 1.5)
    shoot(s, 'castle')

def near():
    s = start(True); m = rock('near', (.012, .009, .020), (.030, .016, .026)); air(m, 14, 70, .30, (.115, .045, .085), (-6, 1.2, .42))
    def h(x, y): return -4.4 + ridged(x * .075 + 2, y * .075 + 6, 44, 7) * 7.0 * (.30 + .70 * np.clip(np.abs(x + 1) / 16, 0, 1)) + np.clip(np.abs(x) - 9, 0, 99) * .16
    land('near', -42, 42, 11, 44, 900, 420, h, m); fir = mat('fir', (.012, .014, .020), .95); air(fir, 14, 70, .34, (.115, .045, .085), (-6, 1.2, .28)); rnd = random.Random(3); kinds = []
    for k in range(5): # a fir is a stem and many drooping, ragged rings
        v, f = [], []; q = 34
        for i in range(q): z = .10 + .90 * i / q; r = .21 * (1 - z) ** .82 * rnd.uniform(.72, 1.15) + .006; n = 13; b = len(v); v += [(0, 0, z + .075)] + [(math.cos(a / n * math.tau + i) * r * (rnd.uniform(.45, 1.15)), math.sin(a / n * math.tau + i) * r * rnd.uniform(.45, 1.15), z - r * rnd.uniform(.10, .42)) for a in range(n)]; f += [(b, b + 1 + a, b + 1 + (a + 1) % n) for a in range(n)]
        o = mesh('fir', v, f, fir, False); kinds.append(o.data); bpy.data.objects.remove(o)
    X = np.array([rnd.uniform(-40, 40) for _ in range(5200)]); Y = np.array([rnd.uniform(12.5, 43) for _ in range(5200)]); Z = h(X, Y); keep = grid(64, 9)(X * .16 + 9, Y * .16 + 3)
    for x, y, z, k in zip(X, Y, Z, keep):
        if k < .36 or abs(x) > y * .72 + 3: continue
        o = bpy.data.objects.new('fir', rnd.choice(kinds)); bpy.context.collection.objects.link(o); g = rnd.uniform(1.0, 2.5) * (.6 + k * .7); o.location = (x, y, z - .15); o.scale = (g, g, g * rnd.uniform(.95, 1.3)); o.rotation_euler = (rnd.uniform(-.05, .05), rnd.uniform(-.05, .05), rnd.random() * 6)
    shoot(s, 'near')
for p in PARTS: {'sky': sky, 'far': far, 'castle': castle, 'near': near}[p]()
