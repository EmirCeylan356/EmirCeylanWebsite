"""REALM's dragon. Thirty-six stills are one beat of the wings; the next thirty-six are the same beat with the jaws
open and fire behind the teeth. The sun is low and behind it, so the wings are lit through.

  blender ... -P scripts/word-art/dragon.py -- <folder> [samples] [first,last]     writes mouth.json as well
"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from kit import *
import json
from bpy_extras.object_utils import world_to_camera_view
N = 36; s = scene(1280, 1024, True, bounces=8); s.cycles.samples = SAMPLES; world(s, (.10, .085, .20), .55)
# Skin: scales are cells pressed into the surface, larger along the back.
def skin(name, c0, c1, scale, bump=.5):
    m = mat(name, c0, .42, 0, Coat_Weight=.25, Coat_Roughness=.3); b = m.node_tree.nodes['Principled BSDF']; tc = node(m, 'ShaderNodeTexCoord'); v = node(m, 'ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = scale; mp = node(m, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = (.72, 1.2, 1); link(m, tc.outputs['Object'], mp.inputs[0]); link(m, mp.outputs[0], v.inputs['Vector']); r = node(m, 'ShaderNodeValToRGB'); r.color_ramp.elements[0].color = (*c1, 1); r.color_ramp.elements[1].color = (*c0, 1); r.color_ramp.elements[1].position = .55; link(m, v.outputs['Distance'], r.inputs[0]); link(m, r.outputs[0], b.inputs['Base Color']); bp = node(m, 'ShaderNodeBump'); bp.invert = True; bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = .035; link(m, v.outputs['Distance'], bp.inputs['Height']); link(m, bp.outputs[0], b.inputs['Normal']); return m
hide = skin('hide', (.030, .012, .022), (.16, .035, .045), 15); horn = mat('horn', (.36, .24, .14), .35, 0, Coat_Weight=.4); belly = skin('belly', (.10, .045, .035), (.26, .12, .075), 9, .3); tooth = mat('tooth', (.75, .66, .5), .3)
web = mat('web', (.16, .022, .030), .55); t = web.node_tree; tr = node(web, 'ShaderNodeBsdfTranslucent'); tr.inputs[0].default_value = (.95, .17, .045, 1); mx = node(web, 'ShaderNodeMixShader'); mx.inputs[0].default_value = .62; link(web, t.nodes['Principled BSDF'].outputs[0], mx.inputs[1]); link(web, tr.outputs[0], mx.inputs[2]); link(web, mx.outputs[0], t.nodes['Material Output'].inputs['Surface'])
nz = node(web, 'ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 3.2; nz.inputs['Detail'].default_value = 9; nz.inputs['Distortion'].default_value = 1.2; rp = node(web, 'ShaderNodeValToRGB'); rp.color_ramp.elements[0].position = .32; rp.color_ramp.elements[0].color = (.075, .006, .010, 1); rp.color_ramp.elements[1].position = .74; rp.color_ramp.elements[1].color = (.62, .085, .026, 1); link(web, nz.outputs[0], rp.inputs[0]); link(web, rp.outputs[0], tr.inputs[0])
eye = glow('eye', (1, .50, .06), 14); throat = glow('throat', (1, .30, .04), 0)

def spline(P, q):
    P = [np.array(p, float) for p in P]; q = min(max(q, 0), len(P) - 1.0001); i = int(q); f = q - i; a, b, c, d = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]
    return .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3)
def sweep(P, rings, m, seg=28, squash=1.0):
    """A tapering body along points (x, y, z, radius)."""
    v, f, up = [], [], Vector((0, 0, 1)); n = len(P) - 1
    for k in range(rings + 1):
        q = n * k / rings; a = spline(P, q); d = Vector(spline(P, q + .02)[:3] - spline(P, q - .02)[:3]).normalized(); u = d.cross(up).normalized(); w = u.cross(d); r = max(a[3], .004)
        for i in range(seg): an = i / seg * math.tau; v.append(tuple(Vector(a[:3]) + u * math.cos(an) * r * squash + w * math.sin(an) * r))
    for k in range(rings):
        for i in range(seg): f.append((k * seg + i, k * seg + (i + 1) % seg, (k + 1) * seg + (i + 1) % seg, (k + 1) * seg + i))
    f += [tuple(range(seg)), tuple(range(rings * seg + seg - 1, rings * seg - 1, -1))]; o = mesh('sweep', v, f, m); return o

# The head is sculpted once: skull, brow, muzzle, and a jaw that opens.
C = Clay((-.55, -.42, -.42), (1.05, .42, .5), .0125)
sk = melt(C.ball((0, 0, .04), (.27, .20, .20)), C.capsule((.05, 0, .06), (.72, 0, -.015), .175, .092, ((0, 0, 1), 1.25)), .10)
for y in (-1, 1):
    sk = melt(sk, C.capsule((-.02, y * .135, .15), (.32, y * .115, .125), .050, .030), .05); sk = melt(sk, C.ball((-.08, y * .15, -.05), (.17, .09, .13)), .07); sk = melt(sk, C.ball((.70, y * .055, .055), (.075, .045, .045)), .04)
    sk = carve(sk, C.ball((.20, y * .175, .085), (.070, .055, .040)), .02); sk = carve(sk, C.ball((.755, y * .062, .078), (.030, .022, .016)), .012); sk = melt(sk, C.capsule((.28, y * .10, -.04), (.74, y * .062, -.055), .030, .022), .03)
sk = melt(sk, C.capsule((.10, 0, .21), (.62, 0, .105), .022, .014), .05); sk = carve(sk, C.box((.42, 0, -.155), (.46, .30, .085), .03), .02)
skull = C.mesh(sk, 'skull', hide, 1)
jw = melt(C.capsule((-.10, 0, -.10), (.30, 0, -.165), .115, .085, ((0, 0, 1), 1.7)), C.capsule((.25, 0, -.165), (.66, 0, -.135), .085, .050, ((0, 0, 1), 1.6)), .06)
for y in (-1, 1): jw = melt(jw, C.capsule((-.08, y * .10, -.09), (.62, y * .045, -.125), .035, .022), .03)
jw = carve(jw, C.box((.40, 0, -.075), (.36, .060, .045), .03), .02); jaw = C.mesh(jw, 'jaw', hide, 1)
head = bpy.data.objects.new('head', None); hinge = bpy.data.objects.new('hinge', None); [bpy.context.collection.objects.link(o) for o in (head, hinge)]; hinge.parent = head; hinge.location = (-.05, 0, -.08); skull.parent = head; jaw.parent = hinge; jaw.location = (.05, 0, .08)
def cone(a, b, r, m, parent, off=(0, 0, 0), bend=0):
    a, b = np.array(a, float), np.array(b, float); mid = (a + b) / 2 + np.array((0, 0, bend)); o = sweep([(*a, r), (*mid, r * .62), (*b, .003)], 14, m, 12); o.parent = parent; o.location = off; return o
for y in (-1, 1):
    cone((-.10, y * .12, .15), (-.92, y * .30, .40), .070, horn, head, bend=.10); cone((-.16, y * .16, .03), (-.62, y * .33, .06), .044, horn, head, bend=.03); cone((-.14, y * .17, -.09), (-.48, y * .30, -.16), .034, horn, head)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.036, location=(.205, y * .150, .088)); bpy.context.object.data.materials.append(eye); bpy.context.object.parent = head
    for k in range(8): x = .26 + k * .062; w = .098 - .045 * k / 7; cone((x, y * w, -.060), (x + .006, y * w, -.060 - (.055 if k % 3 else .095) * (1.15 if k == 6 else 1)), .016, tooth, head); cone((x + .03, y * (w - .022), -.115), (x + .034, y * (w - .022), -.115 + (.045 if k % 3 else .07)), .014, tooth, hinge, (.05, 0, .08))
for k in range(5): cone((.02 - k * .10, 0, .20 - k * .008), (-.12 - k * .12, 0, .33 - k * .01), .030, horn, head)
bpy.ops.mesh.primitive_uv_sphere_add(radius=.075, location=(.10, 0, -.11)); fire = bpy.context.object; fire.scale = (1.6, .9, .55); fire.data.materials.append(throat); fire.parent = head
lamp = bpy.data.lights.new('m', 'POINT'); lamp.color = (1, .36, .08); lamp.shadow_soft_size = .15; lo = bpy.data.objects.new('m', lamp); bpy.context.collection.objects.link(lo); lo.parent = head; lo.location = (1.05, 0, -.12)

loose = []
def keep(o): loose.append(o); return o
def wing(side, a):
    """`a` is the phase. Shoulder, elbow, wrist, then four long fingers with skin between them."""
    up = math.sin(a); lag = math.sin(a - .75); far = math.sin(a - 1.35); fold = .5 - .5 * math.cos(a + .35)   # drawn in on the way up
    def turn(l, el, sw): return np.array((-math.sin(sw) * l * math.cos(el), side * math.cos(sw) * math.cos(el) * l, math.sin(el) * l))
    sh = np.array((.38, side * .26, .20)); el = sh + turn(1.05, .18 + .62 * up, .42 + .25 * fold); wr = el + turn(1.25, .02 + .72 * lag + .10, -.30 + .30 * fold); tips = []
    for k, (l, sw) in enumerate(((2.55, .30), (2.45, .72), (2.15, 1.12), (1.70, 1.52))): tips.append(wr + turn(l * (1 - .10 * fold), -.12 + .85 * far - .05 * k, sw + .28 * fold))
    root = np.array((-1.05, side * .17, .10))
    def finger(p, q, r0, r1, sag): m = (p + q) / 2 + np.array((0, 0, sag)); return [(*p, r0), (*m, (r0 + r1) / 2), (*q, r1)]
    keep(sweep([(*(sh - np.array((.1, side * .12, .06))), .15), (*sh, .14), (*((sh + el) / 2), .10), (*el, .075)], 14, hide, 14)); keep(sweep([(*el, .078), (*((el + wr) / 2), .066), (*wr, .060)], 12, hide, 14)); keep(sweep([(*wr, .05), (*(wr + (wr - el) * .06 + np.array((.16, 0, .05))), .03), (*(wr + (wr - el) * .06 + np.array((.27, 0, -.03))), .004)], 8, horn, 10))
    B = -.16 * math.cos(a) # air under the skin
    F = [finger(wr, q, .042, .008, .13 + B * .4) for q in tips]
    for f in F: keep(sweep(f, 18, hide, 8))
    L = lambda f, u: spline(f, u * (len(f) - 1))[:3]
    def skinof(e0, e1, belly_, scallop, nu=22, nv=12):
        v, f = [], []
        for i in range(nu + 1):
            for j in range(nv + 1): u, w = i / nu, j / nv; u2 = u * (1 - scallop * math.sin(math.pi * w) * u ** 3); p = e0(u2) * (1 - w) + e1(u2) * w; bulge = math.sin(math.pi * w) * math.sin(math.pi * min(1, u * .9)); v.append(tuple(p + np.array((0, 0, belly_ * bulge)) + np.array((.0, 0, .012 * math.sin(w * 40) * u))))
        for i in range(nu):
            for j in range(nv): p = i * (nv + 1) + j; f.append((p, p + 1, p + nv + 2, p + nv + 1))
        keep(mesh('web', v, f, web))
    for k in range(3): skinof(lambda u, k=k: L(F[k], u), lambda u, k=k: L(F[k + 1], u), B * 1.5, .17)
    arm = [(*wr, 0), (*el, 0), (*sh, 0)]; body = lambda u: root * u + sh * (1 - u)  # wrist to body, from the arm back to the last finger
    def back(u, w): a_ = L(arm, w); hem0 = tips[3]; hem = hem0 * (1 - w) + root * w; hem = hem + (a_ - hem) * .30 * math.sin(math.pi * w); return a_ * (1 - u) + hem * u
    v, f = [], []; nu, nv = 18, 26
    for i in range(nu + 1):
        for j in range(nv + 1): u, w = i / nu, j / nv; p = back(u, w); v.append(tuple(p + np.array((0, 0, B * 1.7 * math.sin(math.pi * w) * math.sin(math.pi * min(1, u * .85)))) + np.array((0, 0, .014 * math.sin(w * 46) * u))))
    for i in range(nu):
        for j in range(nv): p = i * (nv + 1) + j; f.append((p, p + 1, p + nv + 2, p + nv + 1))
    keep(mesh('web', v, f, web))

camera(s, (6.2, -10.6, -1.5), (-.42, .15, .16), 48.5); cam = s.camera
sun = bpy.data.lights.new('s', 'SUN'); sun.energy = 13; sun.color = (1, .47, .18); sun.angle = .04; so = bpy.data.objects.new('s', sun); bpy.context.collection.objects.link(so); so.rotation_euler = Vector((.55, -1, -.16)).to_track_quat('-Z', 'Y').to_euler()
area((-7, 3, 5), (0, 0, 0), 5, 1500, (1, .45, .42)); area((6, -7, 3), (0, 0, 0), 6, 230, (.42, .45, 1))
mouths = {}
def pose(i):
    while loose: bpy.data.objects.remove(loose.pop())
    a = (i % N) / N * math.tau; hot = i >= N; lift = -.10 * math.sin(a - .5); sw = lambda k: .13 * math.sin(a - k * .9) * k * .45
    P = [(-4.9, .55 * math.sin(a * 1 - 2.6) * .5 + .25, -.10 + sw(4.2), .012), (-4.2, .16, .02 + sw(3.6), .045), (-3.3, -.05, .06 + sw(2.8), .085), (-2.4, -.05, .0 + sw(1.9), .14), (-1.55, 0, -.02 + sw(.9), .225), (-.75, 0, .0, .35), (.05, 0, .04, .43), (.62, 0, .10, .36), (1.12, 0, .30, .235), (1.55, 0, .62, .175), (1.95, 0, .90, .155), (2.35, 0, .98, .150)]
    P = [(x, y, z + lift, r) for x, y, z, r in P]; keep(sweep(P, 150, hide, 36, .86))
    for k in range(34): # the crest
        q = 1.2 + k / 33 * 9.4; p = spline(P, q); d = spline(P, q + .05) - spline(P, q - .05); d = d[:3] / np.linalg.norm(d[:3]); n = np.array((-d[2], 0, d[0])); h = .10 + .17 * math.sin(math.pi * min(1, max(0, (q - .8) / 9.6))) ** .8; b = p[:3] + n * p[3] * .93; keep(sweep([(*(b - d * .02), .045), (*(b + n * h * .55 - d * h * .35), .024), (*(b + n * h - d * h * .95), .003)], 6, horn, 8))
    tip = spline(P, 0)[:3]; keep(mesh('fin', [tuple(tip + np.array(p)) for p in ((.42, 0, .01), (.10, 0, .05), (-.16, 0, .24), (-.12, 0, .07), (-.62, 0, .03), (-.12, 0, -.03), (-.18, 0, -.19), (.10, 0, -.03))], [(0, 1, 3, 5, 7), (1, 2, 3), (3, 4, 5), (5, 6, 7)], hide, False))
    for y in (-1, 1):  # legs drawn up under the body
        for x, z, k in ((-.72, -.16, 1.0), (.62, -.12, .78)):
            z += lift; hip = np.array((x, y * .27, z)); kn = hip + np.array((.30 * k, y * .13, -.38 * k)); an = kn + np.array((-.56 * k, .02 * y, -.17 * k)); ft = an + np.array((-.26 * k, 0, -.05 * k)); keep(sweep([(*(hip + np.array((-.05, -y * .1, .1))), .16 * k), (*hip, .185 * k), (*((hip + kn) / 2), .14 * k), (*kn, .078 * k), (*((kn + an) / 2), .062 * k), (*an, .045 * k), (*ft, .036 * k)], 26, hide, 14))
            for c in (-1, 0, 1): keep(sweep([(*ft, .030 * k), (*(ft + np.array((-.13 * k, c * .06 * k, -.02 * k))), .022 * k), (*(ft + np.array((-.24 * k, c * .09 * k, -.10 * k))), .003)], 7, horn, 8))
    for y in (1, -1): wing(y, a)
    e = spline(P, 11)[:3]; head.location = tuple(e + np.array((.10, 0, .0))); head.scale = (.92,) * 3; head.rotation_euler = (0, .10 + .05 * math.sin(a - 1) - (.10 if hot else 0), 0); hinge.rotation_euler = (0, .62 if hot else .05, 0)
    throat.node_tree.nodes['Emission'].inputs[1].default_value = 16 if hot else 0; fire.hide_render = not hot; lamp.energy = 95 if hot else 0
    bpy.context.view_layer.update(); m = world_to_camera_view(s, cam, head.matrix_world @ Vector((.72, 0, -.13))); mouths[i] = (round(m.x, 4), round(1 - m.y, 4))
frames(s, 2 * N, pose)
if ONLY is None: json.dump([mouths[i] for i in range(2 * N)], open(os.path.join(OUT, 'mouth.json'), 'w'))
