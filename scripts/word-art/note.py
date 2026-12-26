"""MİLYAR: a banknote of no country, tumbling. 24 stills, one full turn."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from kit import *
W, H = 1024, 440; y, x = np.mgrid[0:H, 0:W].astype(np.float32); u, v = (x - W / 2) / H, (y - H / 2) / H; img = np.zeros((H, W, 3), np.float32) + (.70, .76, .60)
def ink(a, c=(.05, .22, .12)): global img; img = img * (1 - np.clip(a, 0, 1)[..., None]) + np.array(c) * np.clip(a, 0, 1)[..., None]
line = lambda f, w=.12: np.clip(1 - np.abs(((f) % 1) - .5) / w, 0, 1)
r, a = np.hypot(u, v), np.arctan2(v, u)
ink(line(v * 26 + .9 * np.sin(u * 21) + .5 * np.sin(u * 47), .16) * .30); ink(line(u * 15 + 1.1 * np.sin(v * 17), .12) * .18)
edge = np.minimum(W / 2 / H - np.abs(u), .5 - np.abs(v)); ink(((edge > .035) & (edge < .10)) * (.35 + .5 * line((np.abs(u) + np.abs(v)) * 24, .3))); ink(((edge > .032) & (edge < .038)) | ((edge > .10) & (edge < .106)))
for cx, R in ((0, .33), (-.80, .20), (.80, .20)):
    rr, aa = np.hypot(u - cx, v), np.arctan2(v, u - cx); img[rr < R] = (.78, .82, .68)
    for k, m in ((9, .05), (14, .035), (22, .022)): ink((rr < R) * line(rr * 30 + 1.6 * np.sin(aa * k), .2) * .55)
    ink((np.abs(rr - R) < .008) * 1.0); img[rr < R * .60] = (.83, .86, .74); ink((np.abs(rr - R * .60) < .005) * 1.0)
im = bpy.data.images.new  # made after the scene is reset
s = scene(300, 260); world(s, (.75, .85, 1), .35)
t = bpy.data.images.new('note', W, H); t.pixels.foreach_set(np.dstack([img[::-1], np.ones((H, W))]).astype(np.float32).ravel()); t.pack()
m = mat('paper', (1, 1, 1), .62, Transmission_Weight=0.0); b = m.node_tree.nodes['Principled BSDF']; q = node(m, 'ShaderNodeTexImage'); q.image = t; link(m, q.outputs[0], b.inputs['Base Color'])
N, M = 60, 26; verts = [(0, 0, 0)] * ((N + 1) * (M + 1)); faces = [(j * (N + 1) + i, j * (N + 1) + i + 1, (j + 1) * (N + 1) + i + 1, (j + 1) * (N + 1) + i) for j in range(M) for i in range(N)]
o = mesh('n', verts, faces, m); uv = o.data.uv_layers.new(); L = np.empty(len(o.data.loops), int); o.data.loops.foreach_get('vertex_index', L); uv.data.foreach_set('uv', np.stack([(L % (N + 1)) / N, (L // (N + 1)) / M], 1).astype(np.float32).ravel())
signs = []
for cx, size in ((0, .52), (-.80, .30), (.80, .30)): signs.append((cx, size))
# The signs are inked into the texture through Blender's own font, flattened onto the sheet.
sign = mat('ink', (.02, .15, .08), .7); parts = []
for cx, size in signs:
    for back in (0, 1):
        c = bpy.data.curves.new('t', 'FONT'); c.body = '$'; c.size = size; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.offset = .006; c.resolution_u = 6; k = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(k); bpy.context.view_layer.update(); d = bpy.data.meshes.new_from_object(k.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(k); d.materials.clear(); d.materials.append(sign); p = bpy.data.objects.new('s', d); bpy.context.collection.objects.link(p); P = np.array([w.co[:] for w in d.vertices]); P[:, 0] *= -1 if back else 1; P[:, 0] += cx; parts.append((p, P, -.004 if back else .004))
bpy.ops.object.empty_add(); root = bpy.context.object
for k in [o] + [p for p, _, _ in parts]: k.parent = root
def bend(X, Y, ph, off=0):
    z = .13 * np.sin(X * 2.6 + ph) + .07 * np.sin(X * 1.3 - Y * 2.4 + ph * 2 + 1) + .10 * np.cos(ph) * X * X; return np.stack([X * (1 - .05 * abs(math.cos(ph))), Y, z + off], -1)
gx, gy = np.meshgrid(np.linspace(-W / 2 / H, W / 2 / H, N + 1), np.linspace(-.5, .5, M + 1))
area((-2, 2.5, 4), (0, 0, 0), 2, 260, (1, .96, .88)); area((3, -1.5, 2), (0, 0, 0), 1.4, 150, (1, .74, .40)); area((0, -3.5, -1), (0, 0, 0), 2, 60, (1, .7, .4))
camera(s, (0, 0, 9), (0, 0, 0), 50, 2.75)
def pose(i):
    ph = i / 24 * math.tau; o.data.vertices.foreach_set('co', bend(gx.ravel(), gy.ravel(), ph).astype(np.float32).ravel()); o.data.update()
    for p, P, off in parts: p.data.vertices.foreach_set('co', bend(P[:, 0], P[:, 1], ph, off).astype(np.float32).ravel()); p.data.update()
    root.rotation_euler = Euler((ph, .35 * math.sin(ph), .30 * math.sin(ph + .8)))
frames(s, 24, pose)
