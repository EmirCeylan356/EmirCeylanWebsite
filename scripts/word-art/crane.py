"""CRANE: the tower crane in pieces that can be repeated to any length, the paper crane, and the town.

  blender ... -P scripts/word-art/crane.py -- <folder> [samples]     (PARTS=top,hook makes only those)  then  python scripts/word-art/crane_pack.py <folder>
"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from kit import *
import random, json
WANT = os.environ.get('PARTS', 'top,jib,mast,trolley,hook,bird,town,night').split(',')
PX, PITCH = 72, math.radians(13)   # pixels a unit; the crane is seen from a little below. One unit is the width of the mast.
rnd = random.Random(4)

def tubes(name, segs, m, n=10):
    v, f = [], []
    for a, b, r in segs:
        a, b = Vector(a), Vector(b); d = (b - a).normalized(); u = d.orthogonal().normalized(); w = d.cross(u); k = len(v)
        for p in (a, b): v += [tuple(p + (u * math.cos(i / n * math.tau) + w * math.sin(i / n * math.tau)) * r) for i in range(n)]
        f += [(k + i, k + (i + 1) % n, k + n + (i + 1) % n, k + n + i) for i in range(n)] + [tuple(range(k + n - 1, k - 1, -1)), tuple(range(k + n, k + 2 * n))]
    return mesh(name, v, f, m, False)
def box(x0, x1, y0, y1, z0, z1, m, bevel=.03):
    o = mesh('box', [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], m, False)
    if bevel: mod(o, 'BEVEL', width=bevel, segments=2)
    return o

def steel_set():
    paint = mat('paint', (.55, .012, .035), .38, 0, Coat_Weight=.35); n = node(paint, 'ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 5; n.inputs['Detail'].default_value = 8; r = node(paint, 'ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .60; r.color_ramp.elements[0].color = (.60, .014, .038, 1); r.color_ramp.elements[1].position = .72; r.color_ramp.elements[1].color = (.10, .030, .018, 1); link(paint, n.outputs[0], r.inputs[0]); link(paint, r.outputs[0], paint.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    return paint, mat('grey', (.32, .34, .38), .45, .8), mat('dark', (.03, .032, .04), .5, .5), mat('conc', (.30, .29, .28), .9), mat('yellow', (.95, .42, .02), .4, 0, Coat_Weight=.4)

def lights(s):
    world(s, (.16, .20, .42), .9)
    def sun(d, k, c, a=.05): l = bpy.data.lights.new('s', 'SUN'); l.energy = k; l.color = c; l.angle = a; o = bpy.data.objects.new('s', l); bpy.context.collection.objects.link(o); o.rotation_euler = Vector(d).to_track_quat('-Z', 'Y').to_euler()
    sun((.5, -1, -.18), 7, (1, .42, .16)); sun((-.9, .55, -.15), 3.2, (1, .50, .26), .3); sun((.6, 1, -.6), 1.5, (.55, .66, 1), .6)

def shot(s, name, x0, x1, z0, z1, extra=None):
    """The part of the picture between these units, exactly PX pixels to a unit."""
    if name not in WANT: return
    h = (z1 - z0) * math.cos(PITCH); s.render.resolution_x = round((x1 - x0) * PX); s.render.resolution_y = round(h * PX)
    c = s.camera; c.data.ortho_scale = max(x1 - x0, h); aim_ = Vector(((x0 + x1) / 2, 0, (z0 + z1) / 2)); c.location = aim_ + Vector((0, -math.cos(PITCH), -math.sin(PITCH))) * 40; c.rotation_euler = (math.pi / 2 + PITCH, 0, 0)
    s.render.filepath = os.path.join(OUT, name + '.png'); bpy.ops.render.render(write_still=True); print('FRAME', name, s.render.resolution_x, s.render.resolution_y, flush=True)

def crane_parts():
    s = scene(100, 100, True); s.cycles.samples = SAMPLES; paint, grey, dark, conc, yellow = steel_set(); lights(s); camera(s, (0, -40, 0), (0, 0, 0), ortho=5); s.camera.data.clip_end = 200
    # Mast: square, turned a little against the jib, which has slewed.
    T = math.radians(27); c, q = math.cos(T) * .5, math.sin(T) * .5; P = [(c - q, q + c), (-c - q, -q + c), (-c + q, -q - c), (c + q, q - c)]; P = [(x * .92, y * .92) for x, y in P]
    segs = [((*p, -14), (*p, -.55), .062) for p in P]
    for i in range(14):
        for k in range(4): a, b = P[k], P[(k + 1) % 4]; z = -14 + i + .45; segs += [((*a, z), (*b, z), .030), ((*a, z), (*b, z + 1), .030) if (i + k) % 2 else ((*b, z), (*a, z + 1), .030)]
    segs = [g for g in segs if max(g[0][2], g[1][2]) < -.5]; tubes('mast', segs, paint)
    # Jib: three chords, one of them on top.
    def beam(x0, x1, half, top, r):
        S = [((x0, -half, 0), (x1, -half, 0), r), ((x0, half, 0), (x1, half, 0), r), ((x0, 0, top), (x1, 0, top), r)]
        for i in range(math.ceil(x0), math.floor(x1)):
            for y in (-half, half): S += [((i, y, 0), (i + .5, 0, top), .026), ((i + .5, 0, top), (i + 1, y, 0), .026)]
            S += [((i, -half, 0), (i, half, 0), .026), ((i, -half, 0), (i + 1, half, 0), .02)]
        return S
    tubes('jib', beam(1, 24, .42, .82, .052), paint); tubes('back', beam(-6, -1, .42, .5, .05), paint)
    # What turns: the ring, the A-frame, the winch, the weights.
    bpy.ops.mesh.primitive_cylinder_add(radius=.66, depth=.26, vertices=64, location=(0, 0, -.40)); bpy.context.object.data.materials.append(dark); bpy.ops.mesh.primitive_cylinder_add(radius=.60, depth=.16, vertices=64, location=(0, 0, -.18)); bpy.context.object.data.materials.append(grey)
    F = [((x, y, -.08), (.12 * (1 if x > 0 else -1), y * .25, 3.0), .055) for x in (-.55, .55) for y in (-.42, .42)]
    for k in (.25, .5, .75): z = 3.0 * k; w = .55 + (.12 - .55) * k; v = .42 * (1 - .75 * k); F += [((-w, y, z), (w, y, z), .028) for y in (-v, v)] + [((x, -v, z), (x, v, z), .028) for x in (-w, w)]
    F += [((-1, y, 0), (1, y, 0), .055) for y in (-.42, .42)] + [((0, 0, 3), (0, 0, 3.32), .03)]; tubes('frame', F, paint)
    box(-.2, .2, -.16, .16, 2.94, 3.06, grey); bpy.ops.mesh.primitive_uv_sphere_add(radius=.075, location=(0, 0, 3.36)); bpy.context.object.data.materials.append(glow('lamp', (1, .08, .10), 9))
    for i in range(3): box(-5.9 + i * .52, -5.44 + i * .52, -.52, .52, -1.55, .02, conc, .04)
    box(-3.6, -2.5, -.3, .3, .02, .55, grey, .05); bpy.ops.mesh.primitive_cylinder_add(radius=.27, depth=.78, location=(-3.05, 0, .55), rotation=(math.pi / 2, 0, 0)); bpy.context.object.data.materials.append(dark)
    tubes('rail', [((x, -.46, .0), (x, -.46, .55), .016) for x in np.arange(-5.8, -1, .8)] + [((-5.8, -.46, z), (-1, -.46, z), .016) for z in (.28, .55)], grey)
    # The cabin, lit, with somebody in it.
    X0, X1, Y0, Y1, Z0, Z1 = .82, 2.1, -1.30, -.45, -1.62, -.18; frame = []
    for a in (X0, X1):
        for b in (Y0, Y1): frame.append(((a, b, Z0), (a, b, Z1), .045))
    for z in (Z0, Z0 + .52, Z1): frame += [((X0, Y0, z), (X1, Y0, z), .04), ((X1, Y0, z), (X1, Y1, z), .04), ((X0, Y0, z), (X0, Y1, z), .04)]
    tubes('cabin', frame, paint); box(X0 - .05, X1 + .05, Y0 - .05, Y1 + .05, Z1, Z1 + .08, paint); box(X0, X1, Y0, Y1, Z0 - .06, Z0, dark); box(X0, X1, Y0 - .01, Y0 + .02, Z0, Z0 + .5, paint, 0); box(X0, X1, Y1 - .02, Y1, Z0, Z1, mat('wall', (.75, .42, .18), .8), 0)
    pane = mat('pane', (.9, .95, 1), .02, 0, Alpha=.12); box(X0, X1, Y0, Y0 + .01, Z0 + .52, Z1, pane, 0); l = area(((X0 + X1) / 2, -.85, Z1 - .05), ((X0 + X1) / 2, -.8, Z0), .5, 34, (1, .62, .28))
    man = mat('man', (.05, .07, .14), .8); skin = mat('skin', (.50, .27, .17), .6); clay = [((1.42, -.86, -1.12), .20, man), ((1.42, -.88, -.86), .17, man), ((1.44, -.92, -.62), .125, skin)]
    for p, r, m in clay: bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=p); bpy.ops.object.shade_smooth(); bpy.context.object.data.materials.append(m)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.155, location=(1.44, -.92, -.57)); o = bpy.context.object; o.scale = (1.05, 1.05, .8); bpy.ops.object.shade_smooth(); o.data.materials.append(yellow); tubes('arm', [((1.30, -1.0, -.92), (1.68, -1.05, -1.02), .055), ((1.90, -1.0, -1.35), (1.72, -1.05, -1.0), .03)], man)
    shot(s, 'top', -6.3, 3, -3, 3.55); shot(s, 'jib', 4, 8, -.5, 1.2); shot(s, 'mast', -.8, .8, -9, -5)
    for o in [o for o in bpy.data.objects if o.type == 'MESH']: bpy.data.objects.remove(o)
    # Trolley.
    for y in (-.5, .5): box(-.75, .75, y - .05, y + .05, -.30, -.06, grey)
    box(-.6, .6, -.45, .45, -.40, -.30, dark); 
    for x in (-.52, .52):
        for y in (-.42, .42): bpy.ops.mesh.primitive_cylinder_add(radius=.13, depth=.10, location=(x, y, -.02), rotation=(math.pi / 2, 0, 0)); bpy.context.object.data.materials.append(dark)
    for x in (-.16, .16): bpy.ops.mesh.primitive_cylinder_add(radius=.16, depth=.12, location=(x, 0, -.46), rotation=(math.pi / 2, 0, 0)); bpy.context.object.data.materials.append(grey)
    shot(s, 'trolley', -.9, .9, -.75, .25)
    for o in [o for o in bpy.data.objects if o.type == 'MESH']: bpy.data.objects.remove(o)
    # Hook block. The hook is one bent bar, thick at the bottom, with a point.
    stripes = mat('stripes', (.95, .42, .02), .42, 0, Coat_Weight=.4); w = node(stripes, 'ShaderNodeTexWave'); w.inputs['Scale'].default_value = 1.15; w.bands_direction = 'DIAGONAL'; tc = node(stripes, 'ShaderNodeTexCoord'); link(stripes, tc.outputs['Object'], w.inputs['Vector']); r = node(stripes, 'ShaderNodeValToRGB'); r.color_ramp.interpolation = 'CONSTANT'; r.color_ramp.elements[0].color = (.02, .018, .016, 1); r.color_ramp.elements[1].position = .5; r.color_ramp.elements[1].color = (.95, .40, .015, 1); link(stripes, w.outputs[0], r.inputs[0]); link(stripes, r.outputs[0], stripes.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    for y in (-.20, .20): box(-.40, .40, y - .04, y + .04, .88, 1.62, stripes, .07)
    bpy.ops.mesh.primitive_cylinder_add(radius=.33, depth=.26, vertices=48, location=(0, 0, 1.28), rotation=(math.pi / 2, 0, 0)); bpy.context.object.data.materials.append(grey); bpy.ops.mesh.primitive_cylinder_add(radius=.09, depth=.56, location=(0, 0, 1.28), rotation=(math.pi / 2, 0, 0)); bpy.context.object.data.materials.append(dark)
    bpy.ops.mesh.primitive_cylinder_add(radius=.17, depth=.16, location=(0, 0, .82)); bpy.context.object.data.materials.append(dark)
    pts = [((0, -.86), .085), ((0, -.55), .085)] + [((math.sin(a) * .31, -.12 - math.cos(a) * .31), .085 + .055 * math.sin(max(0, min(1, k / 13)) * math.pi)) for k, a in enumerate(np.linspace(.35, math.radians(262), 15))] + [((-.36, .05), .02)]
    cu = bpy.data.curves.new('hook', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 1; cu.bevel_resolution = 6; cu.use_fill_caps = True; sp = cu.splines.new('NURBS'); sp.points.add(len(pts) - 1); sp.use_endpoint_u = True; sp.order_u = 3
    for a, ((x, z), r) in zip(sp.points, pts): a.co = (x, 0, -z, 1); a.radius = r
    o = bpy.data.objects.new('hook', cu); bpy.context.collection.objects.link(o); cu.materials.append(mat('hooksteel', (.62, .62, .64), .28, 1.0)); shot(s, 'hook', -.6, .6, -.45, 1.75)

def paper_bird():
    """The folded crane. Each wing is two sheets that bend at a crease; twelve stills make one beat."""
    s = scene(420, 380, True); s.cycles.samples = SAMPLES; world(s, (.35, .40, .62), .7)
    def paper(name, c):
        m = mat(name, c, .75, 0, Subsurface_Weight=0.0, Transmission_Weight=0.0); t = m.node_tree; tr = node(m, 'ShaderNodeBsdfTranslucent'); tr.inputs[0].default_value = (*c, 1); mx = node(m, 'ShaderNodeMixShader'); mx.inputs[0].default_value = .38; link(m, t.nodes['Principled BSDF'].outputs[0], mx.inputs[1]); link(m, tr.outputs[0], mx.inputs[2]); link(m, mx.outputs[0], t.nodes['Material Output'].inputs['Surface'])
        n = node(m, 'ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 60; n.inputs['Detail'].default_value = 6; b = node(m, 'ShaderNodeBump'); b.inputs['Strength'].default_value = .10; link(m, n.outputs[0], b.inputs['Height']); link(m, b.outputs[0], t.nodes['Principled BSDF'].inputs['Normal']); return m
    white, red = paper('white', (.90, .86, .80)), paper('red', (.62, .015, .045))
    area((2.5, 5, 2.4), (0, 0, 0), 1.5, 900, (1, .46, .20)); area((-3, -4, 5), (0, 0, 0), 3, 620, (.75, .84, 1)); area((3, -5, 1), (0, 0, 0), 2, 260, (1, .75, .6)); camera(s, (3.0, -8.2, 2.1), (.02, 0, .13), 74)
    parts = []
    def sheet(pts, faces, m): parts.append(mesh('p', pts, faces, m, False)); mod(parts[-1], 'SOLIDIFY', thickness=.012, offset=0)
    def pose(i):
        while parts: bpy.data.objects.remove(parts.pop())
        a = i / 12 * math.tau; up = math.sin(a) * .62 + .30; bend = math.cos(a) * .42; bob = -math.sin(a) * .05
        z = lambda *q: [(x, y, h + bob) for x, y, h in q]
        for y in (-1, 1):
            e = y * .16
            sheet(z((-.52, 0, 0), (.52, 0, 0), (0, e, -.36), (0, e * 1.35, .02)), [(0, 2, 3), (2, 1, 3)], white)                                  # body
            sheet(z((-.20, y * .02, .12), (-1.34, y * .012, .86), (-.34, e * .5, -.17)), [(0, 1, 2)], white)                                     # tail
            sheet(z((.18, y * .02, .12), (1.02, y * .012, .92), (.36, e * .5, -.15)), [(0, 1, 2)], white); sheet(z((1.02, y * .012, .92), (.88, y * .020, .70), (1.46, y * .006, .64)), [(0, 1, 2)], red)  # neck, head
            h1, h2 = up, up - bend; w1, w2 = .62, .74; c1, s1, c2, s2 = math.cos(h1), math.sin(h1), math.cos(h2), math.sin(h2); r0 = e * .6
            mid = lambda x: (x, r0 + y * c1 * w1, .02 + s1 * w1); tip = lambda x: (x, r0 + y * (c1 * w1 + c2 * w2), .02 + s1 * w1 + s2 * w2)
            sheet(z((-.50, r0, .0), (.50, r0, .0), mid(.27), mid(-.34), tip(-.10)), [(0, 1, 2, 3), (3, 2, 4)], white)                                          # wing
    out = OUT
    for i in range(12): pose(i); s.render.filepath = os.path.join(out, f'bird{i:02d}.png'); bpy.ops.render.render(write_still=True); print('FRAME bird', i, flush=True)

def town(night):
    s = scene(1920, 1080, False, bounces=4); s.cycles.samples = max(48, SAMPLES); s.view_settings.exposure = 0
    r = random.Random(11); w = s.world.node_tree; bg = w.nodes['Background']; tc = w.nodes.new('ShaderNodeTexCoord'); sep = w.nodes.new('ShaderNodeSeparateXYZ'); ramp = w.nodes.new('ShaderNodeValToRGB'); w.links.new(tc.outputs['Generated'], sep.inputs[0]); w.links.new(sep.outputs[2], ramp.inputs[0]); w.links.new(ramp.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = 1
    stops = [(0, (.52, .15, .05)), (.045, (.40, .10, .075)), (.13, (.13, .045, .10)), (.27, (.030, .024, .075)), (.55, (.008, .010, .035))] if not night else [(0, (.15, .045, .050)), (.05, (.075, .028, .055)), (.15, (.024, .016, .045)), (.30, (.008, .009, .026)), (.6, (.003, .004, .013))]
    e = ramp.color_ramp.elements; e[0].position, e[0].color = stops[0][0], (*stops[0][1], 1); e[1].position, e[1].color = stops[-1][0], (*stops[-1][1], 1)
    for p, c in stops[1:-1]: q = e.new(p); q.color = (*c, 1)
    # Long thin clouds, lit from under the horizon.
    mp = w.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (2.2, 2.2, 21); nz = w.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 1.6; nz.inputs['Detail'].default_value = 9; nz.inputs['Distortion'].default_value = .5; w.links.new(tc.outputs['Generated'], mp.inputs[0]); w.links.new(mp.outputs[0], nz.inputs[0]); cr = w.nodes.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].position = .46; cr.color_ramp.elements[1].position = 1.0; w.links.new(nz.outputs[0], cr.inputs[0]); mx = w.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'ADD'; w.links.new(cr.outputs[0], mx.inputs[0]); w.links.new(ramp.outputs[0], mx.inputs[6]); mx.inputs[7].default_value = (.22, .055, .040, 1) if not night else (.030, .012, .018, 1); w.links.new(mx.outputs[2], bg.inputs[0])
    def wall(k):
        """A front with windows; the farther away, the more air there is in front of it."""
        m = mat('wall', (.035, .032, .045), .55); t = m.node_tree; b = t.nodes['Principled BSDF']; g = node(m, 'ShaderNodeNewGeometry'); br = node(m, 'ShaderNodeVectorMath', operation='DIVIDE'); br.inputs[1].default_value = (.24, .24, .36); link(m, g.outputs['Position'], br.inputs[0]); fl = node(m, 'ShaderNodeVectorMath', operation='FLOOR'); link(m, br.outputs[0], fl.inputs[0]); fr = node(m, 'ShaderNodeVectorMath', operation='FRACTION'); link(m, br.outputs[0], fr.inputs[0]); oi = node(m, 'ShaderNodeObjectInfo'); ad = node(m, 'ShaderNodeVectorMath', operation='ADD'); link(m, fl.outputs[0], ad.inputs[0]); link(m, oi.outputs['Random'], ad.inputs[1])
        wn = node(m, 'ShaderNodeTexWhiteNoise', noise_dimensions='3D'); link(m, ad.outputs[0], wn.inputs[0]); s3 = node(m, 'ShaderNodeSeparateXYZ'); link(m, fr.outputs[0], s3.inputs[0]); s4 = node(m, 'ShaderNodeSeparateXYZ'); link(m, g.outputs['Normal'], s4.inputs[0])
        def M(op, a, b=None): n = node(m, 'ShaderNodeMath', operation=op); [link(m, v, n.inputs[i]) if hasattr(v, 'links') else setattr(n.inputs[i], 'default_value', v) for i, v in enumerate((a, b)) if v is not None]; return n.outputs[0]
        along = M('ADD', M('MULTIPLY', M('ABSOLUTE', s4.outputs[1]), s3.outputs[0]), M('MULTIPLY', M('ABSOLUTE', s4.outputs[0]), s3.outputs[1])); hole = M('MULTIPLY', M('MULTIPLY', M('GREATER_THAN', along, .30), M('LESS_THAN', along, .74)), M('MULTIPLY', M('GREATER_THAN', s3.outputs[2], .32), M('LESS_THAN', s3.outputs[2], .72))); side = M('LESS_THAN', M('ABSOLUTE', s4.outputs[2]), .5)
        lit = M('MULTIPLY', M('MULTIPLY', hole, side), M('GREATER_THAN', wn.outputs[0], .72 if night else .90)); hue = node(m, 'ShaderNodeValToRGB'); hue.color_ramp.elements[0].color = (1, .28, .05, 1); hue.color_ramp.elements[1].color = (1, .62, .28, 1); link(m, wn.outputs[1], hue.inputs[0]); em = node(m, 'ShaderNodeEmission'); link(m, hue.outputs[0], em.inputs[0]); link(m, M('MULTIPLY', lit, M('ADD', M('MULTIPLY', wn.outputs[0], 1.6), -.8 if not night else -.5)), em.inputs[1])
        add = node(m, 'ShaderNodeAddShader'); link(m, b.outputs[0], add.inputs[0]); link(m, em.outputs[0], add.inputs[1]); air = node(m, 'ShaderNodeEmission'); air.inputs[0].default_value = (.30, .085, .075, 1) if not night else (.060, .022, .034, 1); mix = node(m, 'ShaderNodeMixShader'); cam = node(m, 'ShaderNodeCameraData'); mr = node(m, 'ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 25; mr.inputs['From Max'].default_value = 190; mr.inputs['To Max'].default_value = .93; link(m, cam.outputs['View Distance'], mr.inputs[0]); pw = M('POWER', mr.outputs[0], .75); link(m, pw, mix.inputs[0]); link(m, add.outputs[0], mix.inputs[1]); link(m, air.outputs[0], mix.inputs[2]); link(m, mix.outputs[0], t.nodes['Material Output'].inputs['Surface']); return m
    m = wall(0); mesh('ground', [(-300, -20, 0), (300, -20, 0), (300, 400, 0), (-300, 400, 0)], [(0, 1, 2, 3)], m)
    for row in range(26):
        y = 22 + row * 6.2; x = -y * .95 - 8
        while x < y * .95 + 8:
            a, d = r.uniform(2.2, 5.4), r.uniform(2.4, 4.6); h = 2.2 + 5.2 * r.random() ** 2 + (r.random() < .10) * r.uniform(4, 13) * min(1, y / 70) + y * .018
            box(x, x + a, y, y + d, 0, h, m, 0)
            if r.random() < .5: k = r.uniform(.3, .6); box(x + a * (1 - k) * .5, x + a * (1 + k) * .5, y + d * .2, y + d * .8, h, h + r.uniform(.4, 1.4), m, 0)
            if h > 11: tubes('mast', [((x + a / 2, y + d / 2, h), (x + a / 2, y + d / 2, h + r.uniform(1.5, 4)), .05)], m)
            x += a + (r.uniform(.2, .7) if r.random() < .8 else r.uniform(1.4, 2.6))
    l = bpy.data.lights.new('s', 'SUN'); l.energy = .9 if not night else .10; l.color = (1, .40, .16); l.angle = .1; o = bpy.data.objects.new('s', l); bpy.context.collection.objects.link(o); o.rotation_euler = Vector((-.75, -1, -.10)).to_track_quat('-Z', 'Y').to_euler()
    camera(s, (0, 0, 9.4), (0, 60, 20.5), 30); s.camera.data.clip_end = 900
    s.render.filepath = os.path.join(OUT, 'night.png' if night else 'town.png'); bpy.ops.render.render(write_still=True); print('FRAME town', night, flush=True)

if set(WANT) & {'top', 'jib', 'mast', 'trolley', 'hook'}: crane_parts()
if 'bird' in WANT: paper_bird()
if 'town' in WANT: town(False)
if 'night' in WANT: town(True)
