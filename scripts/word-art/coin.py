"""MİLYAR: half a turn of a gold coin in 24 stills. Both sides are the same, so the half turn loops."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from kit import *
s = scene(200, 200); world(s, (.9, .75, .55), .12); s.view_settings.view_transform = 'Filmic' if 'Filmic' in str(bpy.types.ColorManagedViewSettings) else 'Standard'
gold = mat('gold', (1.0, .50, .055), .20, 1.0); b = gold.node_tree.nodes['Principled BSDF']
n = node(gold, 'ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 7; n.inputs['Detail'].default_value = 7; r = node(gold, 'ShaderNodeMapRange'); r.inputs['To Min'].default_value = .12; r.inputs['To Max'].default_value = .36; link(gold, n.outputs[0], r.inputs[0]); link(gold, r.outputs[0], b.inputs['Roughness'])
bpy.ops.object.empty_add(); root = bpy.context.object
def ring(r0, r1, z0, z1, seg=128, teeth=0):  # a turned profile, closed
    prof = [(r0, z0), (r1 - .02, z0), (r1, z0 - .02), (r1, z1 + .02), (r1 - .02, z1), (r0, z1)]; v = []; f = []
    for i in range(seg):
        a = i / seg * math.tau; k = 1 - (.012 if teeth and i % 2 else 0); v += [(math.cos(a) * x * (k if x > r1 - .015 else 1), math.sin(a) * x * (k if x > r1 - .015 else 1), z) for x, z in prof]
    m = len(prof)
    for i in range(seg):
        for j in range(m): f.append((i * m + j, ((i + 1) % seg) * m + j, ((i + 1) % seg) * m + (j + 1) % m, i * m + (j + 1) % m))
    return v, f
for o in [mesh('rim', *ring(.86, 1, .10, -.10, 240, 1), gold, False), mesh('disc', *ring(.001, .9, .055, -.055), gold, False)]: o.parent = root
for i in range(40):
    a = i / 40 * math.tau
    for z in (.055, -.055): bpy.ops.mesh.primitive_uv_sphere_add(radius=.026, segments=10, ring_count=6, location=(math.cos(a) * .79, math.sin(a) * .79, z)); o = bpy.context.object; o.data.materials.append(gold); o.parent = root
for side in (0, 1):
    c = bpy.data.curves.new('t', 'FONT'); c.body = '$'; c.size = 1.45; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.extrude = .022; c.bevel_depth = .018; c.bevel_resolution = 3; c.offset = .012; o = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(o); c.materials.append(gold)
    o.location = (0, 0, .062 if not side else -.062); o.rotation_euler = (math.pi if side else 0, 0, 0); o.parent = root
area((-1.5, 2.6, 4), (0, 0, 0), 2.2, 150, (1, .95, .80)); area((3.2, -.5, 2.5), (0, 0, 0), 1.0, 110, (1, .8, .5)); area((0, -4, 1.5), (0, 0, 0), 3, 80, (1, .55, .25)); area((-3.4, -1, .6), (0, 0, 0), .8, 50, (.8, .9, 1))
camera(s, (0, 0, 8), (0, 0, 0), 50, 2.12)
def pose(i): root.rotation_euler = Euler((i / 24 * math.pi, 0, 0))
frames(s, 24, pose)
