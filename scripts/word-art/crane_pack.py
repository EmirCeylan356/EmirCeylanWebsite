"""Puts the rendered parts of CRANE where the site reads them: python crane_pack.py <folder>"""
import sys, json
from pathlib import Path
from PIL import Image, ImageFilter
src, root = Path(sys.argv[1]), Path(__file__).parents[2]; W = 1024; out = Image.new('RGBA', (W, 1410)); at = {}
# name: where it goes, and the unit coordinates of its top left corner (y down, the deck of the jib is 0)
for name, x, y, ux, uy in (('top', 0, 0, -6.3, -3.55), ('jib', 690, 0, 4, -1.2), ('mast', 690, 130, -.8, 5), ('trolley', 820, 130, -.9, -.25), ('hook', 820, 210, -.6, -1.75)):
    a = Image.open(src / f'{name}.png'); out.paste(a, (x, y)); at[name] = [x, y, *a.size, ux, round(uy * .97437, 4)]  # seen 13 degrees from below
for i in range(12): out.paste(Image.open(src / f'bird{i:02d}.png').resize((256, 232), Image.LANCZOS), (i % 4 * 256, 470 + i // 4 * 232))
at['bird'] = [0, 470, 256, 232]; out = out.crop((0, 0, W, 470 + 3 * 232)); out.save(root / 'public/words/crane.webp', quality=86, method=6, alpha_quality=90)
# The town is out of focus: the eye is on the letters.
town = Image.new('RGB', (1920, 2160)); [town.paste(Image.open(src / f'{n}.png').filter(ImageFilter.GaussianBlur(1.8)), (0, i * 1080)) for i, n in enumerate(('town', 'night'))]; town.resize((1600, 1800), Image.LANCZOS).save(root / 'public/words/town.webp', quality=80, method=6)
(root / 'src/scripts/words/crane.json').write_text(json.dumps({'unit': 72, **at}, separators=(',', ':')))
for n in ('crane', 'town'): print(n, (root / f'public/words/{n}.webp').stat().st_size // 1024, 'KB')
