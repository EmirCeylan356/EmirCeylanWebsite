"""CİN: a gin and tonic is poured, then the light changes and the tonic glows, as tonic does under UV.
Stills 0-39 are the pour; 39 and 47 again, large, are the drink under both lights (GIN=large). The
background is black, because the scene adds the picture to a dark page."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from kit import *
BIG = os.environ.get('GIN') == 'large'; s = scene(*((800, 1200) if BIG else (480, 720)), False, bounces=18); s.cycles.transmission_bounces = 18; world(s, (.02, .03, .05), .35); wt = s.world.node_tree; lp = wt.nodes.new('ShaderNodeLightPath'); mx = wt.nodes.new('ShaderNodeMath'); mx.operation = 'MULTIPLY_ADD'; mx.inputs[1].default_value = -.35; mx.inputs[2].default_value = .35; wt.links.new(lp.outputs['Is Camera Ray'], mx.inputs[0]); wt.links.new(mx.outputs[0], wt.nodes['Background'].inputs[1]); rnd = np.random.default_rng(3)
IN, BASE = .90, .26
g = lathe('glass', [(0, 0), (.86, 0), (.93, .03), (.97, .12), (1.0, 3.12), (.985, 3.16), (.955, 3.16), (.94, 3.12), (IN, BASE + .10), (.80, BASE), (0, BASE - .02)], glass('g', 1.46), 160)
mod(g, 'SUBSURF', levels=1, render_levels=1)
# The drink: a solid that ends just inside the wall, with a top that is made anew for every still.
drink = glass('gin', 1.335); t = drink.node_tree; e = node(drink, 'ShaderNodeEmission'); e.inputs[0].default_value = (.004, .10, 1, 1); geo = node(drink, 'ShaderNodeNewGeometry'); xyz = node(drink, 'ShaderNodeSeparateXYZ'); link(drink, geo.outputs['Position'], xyz.inputs[0]); ramp = node(drink, 'ShaderNodeMapRange'); ramp.inputs['From Min'].default_value = .2; ramp.inputs['From Max'].default_value = 2.8; ramp.inputs['To Min'].default_value = .22; lamp = node(drink, 'ShaderNodeMath', operation='MULTIPLY'); lamp.inputs[1].default_value = 0; link(drink, xyz.outputs[2], ramp.inputs[0]); link(drink, ramp.outputs[0], lamp.inputs[0]); link(drink, lamp.outputs[0], e.inputs[1]); link(drink, e.outputs[0], t.nodes['Material Output'].inputs['Volume'])
SEG, RINGS = 96, 26
def fill(level, rough, i):
    v, f = [], []
    for a in range(SEG):
        c, q = math.cos(a / SEG * math.tau), math.sin(a / SEG * math.tau)
        for z in np.linspace(BASE + .002, level, 14): r = min(.80 + (z - BASE) * 1.1, IN + .012 + (z - .36) * .0145) if z < .36 else IN + .012 + (z - .36) * .0145; v.append((c * r, q * r, z))
        R = r
        for k in range(1, RINGS): r = R * (1 - k / RINGS); w = noise.noise(Vector((c * r * 2.6, q * r * 2.6, i * .42))) + .5 * noise.noise(Vector((c * r * 6, q * r * 6, i * .8))); v.append((c * r, q * r, level + rough * w * (1 - (r / R) ** 6) - rough * 1.1 * math.exp(-((c * r - .12) ** 2 + (q * r) ** 2) * 26)))
    n = 14 + RINGS - 1; top = len(v); v += [(0, 0, level), (0, 0, BASE)]
    for a in range(SEG):
        b = (a + 1) % SEG
        for k in range(n - 1): f.append((a * n + k, b * n + k, b * n + k + 1, a * n + k + 1))
        f.append((a * n + n - 1, b * n + n - 1, top)); f.append((b * n, a * n, top + 1))
    return v, f
liquid = mesh('gin', [(0, 0, 0)], [], drink)
# Ice: cubes with soft corners, a cloudy heart and a few cracks.
ice = glass('ice', 1.31, .03); b = ice.node_tree.nodes['Principled BSDF']; n = node(ice, 'ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 2.2; bp = node(ice, 'ShaderNodeBump'); bp.inputs['Strength'].default_value = .5; bp.inputs['Distance'].default_value = .10; link(ice, n.outputs[0], bp.inputs['Height']); link(ice, bp.outputs[0], b.inputs['Normal'])
murk = node(ice, 'ShaderNodeVolumeAbsorption'); murk.inputs[0].default_value = (.25, .4, .8, 1); murk.inputs['Density'].default_value = 0; link(ice, murk.outputs[0], ice.node_tree.nodes['Material Output'].inputs['Volume'])
frost = mat('frost', (.9, .96, 1), .9, 0, Alpha=.16); cubes = []
for k, (x, y, z, r, size) in enumerate(((-.28, .05, .74, (.2, .3, .5), .44), (.30, -.14, 1.42, (.5, -.3, 1.1), .42), (-.22, .16, 2.06, (-.35, .25, .2), .43), (.36, .30, 2.42, (.6, .5, .9), .33))):
    bpy.ops.mesh.primitive_cube_add(size=size * 2); o = bpy.context.object; o.data.materials.append(ice); mod(o, 'BEVEL', width=.09, segments=4); mod(o, 'SUBSURF', levels=1, render_levels=2); bpy.ops.object.shade_smooth()
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=size * .42); h = bpy.context.object; h.data.materials.append(frost); d = h.data
    for q in d.vertices: q.co *= 1 + .7 * noise.noise(q.co * 5 + Vector((k, 0, 0)))
    h.parent = o; cubes.append((o, Vector((x, y, z)), Euler(r), size))
# A wheel of lime on the rim.
rind = mat('rind', (.05, .22, .012), .35, 0, Coat_Weight=.4); pith = mat('pith', (.62, .74, .38), .6, 0, Subsurface_Weight=.5, Subsurface_Scale=.1); pulp = mat('pulp', (.30, .56, .05), .18, 0, Transmission_Weight=.45, Subsurface_Weight=.4, Subsurface_Scale=.1, Coat_Weight=.6)
bpy.ops.object.empty_add(); lime = bpy.context.object
for o in (lathe('r', [(.50, -.055), (.545, -.05), (.565, 0), (.545, .05), (.50, .055)], rind), lathe('p', [(0, -.045), (.505, -.045), (.505, .045), (0, .045)], pith)): o.parent = lime
for k in range(9):
    a0, a1 = (k + .06) / 9 * math.tau, (k + .94) / 9 * math.tau; P = [(math.cos((a0 + a1) / 2) * .07, math.sin((a0 + a1) / 2) * .07)] + [(math.cos(a) * .455, math.sin(a) * .455) for a in np.linspace(a0, a1, 9)]; m = len(P); o = mesh('s', [(x, y, z) for z in (-.058, .058) for x, y in P], [tuple(range(m, 2 * m)), tuple(reversed(range(m)))] + [(i, (i + 1) % m, m + (i + 1) % m, m + i) for i in range(m)], pulp, False); mod(o, 'BEVEL', width=.018, segments=2); o.parent = lime
lime.location = (.98, -.10, 3.22); lime.rotation_euler = (math.radians(78), 0, math.radians(20))
# Bubbles and the stream.
air = glass('air', .76); beads = []
for k in range(230):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=float(.010 + rnd.random() ** 3 * .030)); o = bpy.context.object; o.data.materials.append(air); bpy.ops.object.shade_smooth(); a, r = rnd.random() * math.tau, math.sqrt(rnd.random()) * .86; beads.append((o, math.cos(a) * r, math.sin(a) * r, rnd.random(), .045 + rnd.random() * .07))
stream = mesh('stream', [(0, 0, 0)], [], glass('st', 1.335))
def pour(z0, z1, i, w):
    v, f, M, K = [], [], 20, 60
    for k in range(K + 1):
        z = z1 + (z0 - z1) * k / K; r = w * (.060 + .004 * math.sin(z * 3.1 + i * 1.3)) * (1 + .10 * (z0 - z)) ** -.5 * (1 + .5 * math.exp(-(z - z1) * 9)); x = .12 + .010 * math.sin(z * 1.4 + i * .5)
        for a in range(M): an = a / M * math.tau; v.append((x + math.cos(an) * r * (1 + .22 * math.sin(z * 1.7 + i * .6)), math.sin(an) * r, z))
    for k in range(K):
        for a in range(M): b = (a + 1) % M; f.append((k * M + a, k * M + b, (k + 1) * M + b, (k + 1) * M + a)[::-1])
    return v, f
# A dark table, wet enough to carry a reflection that fades.
table = mat('table', (.012, .014, .018), .16); bpy.ops.mesh.primitive_plane_add(size=9); bpy.context.object.data.materials.append(table)
lights = [area((-3.2, .8, 2.2), (0, 0, 1.6), .7, 210, (.86, .94, 1), 4.2), area((3.0, 1.4, 2.4), (0, 0, 1.6), .5, 170, (1, .90, .78), 4.2), area((0, 4.2, 3.4), (0, 0, 1.4), 2.4, 60, (.7, .85, 1), 1.2), area((1.6, -3.4, 5.4), (.6, 0, 2.9), 1, 70, (1, .95, .85))]; power = [l.data.energy for l in lights]
uv = area((0, 3.6, 5.2), (0, 0, 1.4), 2.4, 0, (.24, .05, 1))
camera(s, (0, -11.5, 2.75), (0, 0, 2.02), 72)
def ready(o, v, f): o.data.clear_geometry(); o.data.from_pydata(v, [], f); o.data.polygons.foreach_set('use_smooth', [True] * len(f)); o.data.update()
def pose(i):
    level = BASE + .05 + 2.42 * min(1, max(0, (i - 2) / 28)) ** .92; on = i < 32; k = max(0, (i - 39) / 8); calm = 1 if on else max(0, 1 - (i - 31) / 7); ready(liquid, *fill(level, .10 * calm + .010, i)); liquid.hide_render = i < 2
    stream.hide_render = i > 33; top = 5.2 if on else 5.2 - (i - 31) * 1.1; low = level - .05 if i > 2 else 5.2 - (i + 1) * 1.65
    if i <= 33: ready(stream, *pour(top, max(low, BASE + .03), i, 1 if i < 29 else .6))
    for c, at, r, size in cubes: z = max(at.z, min(level - size * .62 + (at.z - 2.0) * .22, at.z + .25)); c.location = (at.x + .02 * math.sin(i * .7 + at.z * 9), at.y, z + .03 * calm * math.sin(i * 1.1 + at.x * 9)); c.rotation_euler = (r.x + .05 * math.sin(i * .5 + at.x * 5) * calm, r.y + .04 * calm * math.sin(i * .6), r.z + i * .006)
    for o, x, y, z, v in beads: h = (z + i * v) % 1; R = IN - .05; o.location = (x * R / .9 + .015 * math.sin(i + z * 50), y * R / .9, BASE + .05 + h * max(.01, level - BASE - .08)); o.hide_render = i < 4 or level < .6
    lamp.inputs[1].default_value = .62 * k ** 1.5; murk.inputs['Density'].default_value = 1.5 * k; uv.data.energy = 90 * k
    for l, p in zip(lights, power): l.data.energy = p * (1 - .90 * k)
frames(s, 48, pose)
