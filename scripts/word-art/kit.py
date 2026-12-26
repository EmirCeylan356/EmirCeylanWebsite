"""Shared by the word scenes' Blender scripts. Everything is modelled and lit in code; nothing is downloaded.

  blender -b --factory-startup -P scripts/word-art/fist.py -- <folder for the frames> [samples] [first,last]
"""
import bpy, math, sys, os
from mathutils import Vector, Euler, noise
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['.']
OUT = os.path.abspath(ARGS[0]); SAMPLES = int(ARGS[1]) if len(ARGS) > 1 else 48
ONLY = [int(v) for v in ARGS[2].split(',')] if len(ARGS) > 2 else None
os.makedirs(OUT, exist_ok=True)

def scene(w, h, clear=True, view='AgX', look='None', bounces=8):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene; s.render.engine = 'CYCLES'
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
    for d in p.devices: d.use = d.type == 'OPTIX'
    c = s.cycles; c.device = 'GPU'; c.samples = SAMPLES; c.use_adaptive_sampling = True; c.adaptive_threshold = .02; c.use_denoising = True; c.denoiser = 'OPTIX'; c.max_bounces = bounces; c.transparent_max_bounces = 12; c.caustics_refractive = c.caustics_reflective = False
    r = s.render; r.resolution_x = w; r.resolution_y = h; r.resolution_percentage = 100; r.film_transparent = clear; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA' if clear else 'RGB'; r.use_persistent_data = True
    s.view_settings.view_transform = view
    s.world = bpy.data.worlds.new('w'); s.world.use_nodes = True
    return s

def world(s, colour=(0, 0, 0), k=0.0):
    b = s.world.node_tree.nodes['Background']; b.inputs[0].default_value = (*colour, 1); b.inputs[1].default_value = k

def mat(name, colour=(.8, .8, .8), rough=.5, metal=0.0, **more):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*colour, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    for k, v in more.items(): b.inputs[k.replace('_', ' ')].default_value = (*v, 1) if isinstance(v, tuple) and len(v) == 3 and 'Color' in k.replace('_', ' ') or isinstance(v, tuple) and 'Tint' in k else v
    return m

def glow(name, colour, k):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); e = t.nodes.new('ShaderNodeEmission'); o = t.nodes.new('ShaderNodeOutputMaterial'); e.inputs[0].default_value = (*colour, 1); e.inputs[1].default_value = k; t.links.new(e.outputs[0], o.inputs[0]); return m

def mesh(name, verts, faces, m=None, smooth=True, loc=(0, 0, 0)):
    d = bpy.data.meshes.new(name); d.from_pydata(verts, [], faces); d.update(); o = bpy.data.objects.new(name, d); bpy.context.collection.objects.link(o); o.location = loc
    if smooth: d.polygons.foreach_set('use_smooth', [True] * len(d.polygons))
    if m: d.materials.append(m)
    return o

def mod(o, kind, **k):
    m = o.modifiers.new(kind, kind)
    for a, v in k.items(): setattr(m, a, v)
    return m

def area(loc, to, size, power, colour=(1, 1, 1), size_y=None):
    l = bpy.data.lights.new('a', 'AREA'); l.energy = power; l.color = colour; l.size = size
    if size_y: l.shape = 'RECTANGLE'; l.size_y = size_y
    o = bpy.data.objects.new('a', l); bpy.context.collection.objects.link(o); o.location = loc; aim(o, to); return o

def aim(o, to): o.rotation_euler = (Vector(to) - Vector(o.location)).to_track_quat('-Z', 'Y').to_euler()

def camera(s, loc, to, lens=50, ortho=None):
    c = bpy.data.cameras.new('c'); c.lens = lens
    if ortho: c.type = 'ORTHO'; c.ortho_scale = ortho
    o = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(o); o.location = loc; aim(o, to); s.camera = o; return o

def link(m, a, b): m.node_tree.links.new(a, b)
def node(m, kind, **k):
    n = m.node_tree.nodes.new(kind)
    for a, v in k.items(): setattr(n, a, v)
    return n

def frames(s, n, pose):
    """Render n stills; `pose(i)` arranges the scene for still i."""
    for i in range(n):
        if ONLY and i not in ONLY: continue
        pose(i); bpy.context.view_layer.update(); s.render.filepath = os.path.join(OUT, f'{i:03d}.png'); bpy.ops.render.render(write_still=True)
        print('FRAME', i, flush=True)

# ── Sculpting: distance fields in numpy, melted together, then turned into a mesh ──
import numpy as np
class Clay:
    """A block of points; every shape is a signed distance to it. `lo`, `hi` are its corners, `d` the grain."""
    def __init__(self, lo, hi, d):
        self.lo, self.d = np.array(lo, float), d; ax = [np.arange(lo[i], hi[i], d, dtype=np.float32) for i in range(3)]
        self.p = np.stack(np.meshgrid(*ax, indexing='ij'), -1)
    def capsule(self, a, b, r0, r1=None, flat=None):
        """A tapering limb. `flat` = (axis, k) squeezes it along an axis around its own middle line."""
        a, b = np.array(a, np.float32), np.array(b, np.float32); r1 = r0 if r1 is None else r1; ba = b - a; pa = self.p - a
        h = np.clip((pa @ ba) / max(1e-9, ba @ ba), 0, 1); v = pa - h[..., None] * ba
        if flat: n = np.array(flat[0], np.float32); n /= np.linalg.norm(n); v = v + (v @ n)[..., None] * n * (flat[1] - 1)
        return np.linalg.norm(v, axis=-1) - (r0 + (r1 - r0) * h)
    def ball(self, c, r): r = np.array(r if hasattr(r, '__len__') else (r,) * 3, np.float32); q = (self.p - np.array(c, np.float32)) / r; k = np.linalg.norm(q, axis=-1); return (k - 1) * r.min()
    def box(self, c, half, round_=.05, rot=None):
        q = self.p - np.array(c, np.float32)
        if rot is not None: q = q @ np.array(Euler(rot).to_matrix(), np.float32)
        q = np.abs(q) - (np.array(half, np.float32) - round_); return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - round_
    def mesh(self, f, name, m=None, smooth=2):
        import openvdb as vdb
        g = vdb.FloatGrid(1.0); g.copyFromArray(f.astype(np.float32)); pts, quads = g.convertToQuads(0.0); o = mesh(name, (pts * self.d + self.lo).tolist(), quads[:, ::-1].tolist(), m)
        if smooth: mod(o, 'SMOOTH', factor=.5, iterations=smooth)
        return o
def melt(a, b, k):  # smooth union
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def carve(a, b, k): h = np.clip(.5 - .5 * (a + b) / k, 0, 1); return a + (-b - a) * h + k * h * (1 - h)

def lathe(name, prof, m=None, seg=128, smooth=True):
    """Turn a closed outline [(radius, height), ...] around z."""
    import bmesh
    v = [(math.cos(i / seg * math.tau) * r, math.sin(i / seg * math.tau) * r, z) for i in range(seg) for r, z in prof]; n = len(prof)
    f = [(i * n + j, ((i + 1) % seg) * n + j, ((i + 1) % seg) * n + (j + 1) % n, i * n + (j + 1) % n) for i in range(seg) for j in range(n)]
    o = mesh(name, v, f, m, smooth); b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-5); bmesh.ops.dissolve_degenerate(b, edges=b.edges, dist=1e-6); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(o.data); b.free(); return o
def glass(name, ior, rough=0.0, tint=(1, 1, 1)): return mat(name, tint, rough, 0, Transmission_Weight=1.0, IOR=ior)
