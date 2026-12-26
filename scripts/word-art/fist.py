"""ANIME: a fist seen from where it lands. Four stills, each closed a little differently."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from kit import *
s = scene(560, 560, look='None'); world(s, (.10, .04, .22), .25)
s.view_settings.view_transform = 'Standard'
skin = mat('skin', (.16, .022, .50), .42, Subsurface_Weight=.12, Subsurface_Scale=.08, Coat_Weight=.25, Coat_Roughness=.3)
b = skin.node_tree.nodes['Principled BSDF']; b.inputs['Subsurface Radius'].default_value = (.7, .2, 1)
n = node(skin, 'ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 9; n.inputs['Detail'].default_value = 9; bp = node(skin, 'ShaderNodeBump'); bp.inputs['Strength'].default_value = .22; bp.inputs['Distance'].default_value = .05; link(skin, n.outputs[0], bp.inputs['Height']); link(skin, bp.outputs[0], b.inputs['Normal'])
# Dark in the folds, so the fingers stay apart at the size of a stamp.
ao = node(skin, 'ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = .34; ao.samples = 16; r = node(skin, 'ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .30; r.color_ramp.elements[0].color = (.012, .0, .05, 1); r.color_ramp.elements[1].position = .80; r.color_ramp.elements[1].color = (.20, .030, .60, 1); link(skin, ao.outputs['AO'], r.inputs[0]); link(skin, r.outputs[0], b.inputs['Base Color'])

def build(j):
    q = [(0, 0, 0, 0), (.05, -.04, .03, .02), (-.04, .05, -.03, .05), (.03, .02, .06, -.05)][j]
    c = Clay((-1.35, -.75, -1.15), (1.3, 1.9, 1.0), .021); f = None
    # x across the knuckles, z up, the camera looks along +y. Each finger: bone of the knuckle, flat front, corner of the second joint.
    for i, (x, top, low, w, out) in enumerate(((-.62, .40, -.20, .205, -.20), (-.20, .47, -.25, .215, -.30), (.215, .42, -.22, .205, -.23), (.60, .30, -.17, .178, -.08))):
        out += q[i]; lean = (.05, .015, -.03, -.075)[i]; g = c.box((x + lean * .5, out + .22, (top + low) / 2 - .02), (w * .93, .26, (top - low) / 2 + .06), .13, (.10, 0, lean * 1.6))
        g = melt(g, c.ball((x, out + .13, top - .01), (w * .98, .25, .185)), .10)                       # the knuckle that lands
        g = melt(g, c.box((x + lean, out + .20, low - .02), (w * .97, .22, .13), .10), .07)               # second joint
        g = melt(g, c.capsule((x, out + .25, top + .02), (x * .93, 1.0, top + .12), w * .80, w * .95), .14)  # tendon to the back of the hand
        g = melt(g, c.box((x + lean, .30, low - .10), (w * .90, .30, .16), .10), .05)                     # folded under
        for z, k in ((top - .19, .020), (low + .135, .024), (low + .075, .018)): g = carve(g, c.capsule((x - w * .62, out - .055, z), (x + w * .62, out - .055, z + .015), .022 + k * .3), .03)
        f = g if f is None else np.minimum(f, g + .0)
    hand = c.box((0, 1.25, .10), (.80, .75, .42), .26, (-.05, 0, 0)); hand = melt(hand, c.capsule((0, 1.6, .05), (0, 2.6, 0), .56), .2); f = melt(f, hand, .06)
    # The thumb lies across the first two fingers.
    t = c.capsule((-.98, .85, -.30), (-.80, .10, -.52), .27, .235); t = melt(t, c.capsule((-.80, .08, -.53), (-.32, -.17, -.56 + q[1]), .225, .20), .08); t = melt(t, c.capsule((-.32, -.17, -.56 + q[1]), (.13, -.13, -.50 + q[1]), .195, .165, ((0, 1, 0), 1.25)), .05)
    for x in (-.40, -.34): t = carve(t, c.capsule((x, -.36, -.66), (x + .03, -.36, -.44), .02), .03)
    nail = c.box((.12, -.262, -.49 + q[1]), (.10, .02, .085), .02, (0, 0, .28)); f = np.minimum(f, t); f = melt(f, nail, .015)
    return c.mesh(f, f'fist{j}', skin, 3)

all_ = [build(j) for j in range(4)]
def pose(i):
    for j, o in enumerate(all_): o.hide_render = j != i; o.rotation_euler = Euler([(.20, .06, .05), (.10, .16, .30), (.22, -.16, -.30), (-.04, .02, -.04)][j])
area((-2.2, -2.2, 4.4), (0, 0, .1), .9, 420, (.80, .66, 1)); area((3.2, .9, .9), (0, .2, 0), 1.0, 620, (1, .10, .55)); area((-3.2, 1.0, -1.0), (0, .2, -.2), 1.1, 420, (.08, .50, 1)); area((0, -4.4, 1.0), (0, 0, 0), 1.5, 34, (.6, .45, 1))
camera(s, (0, -5.4, .55), (-.12, 0, .06), 70)
frames(s, 4, pose)
