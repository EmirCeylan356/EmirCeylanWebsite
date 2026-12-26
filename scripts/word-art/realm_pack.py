"""Puts REALM's pictures where the site reads them: python realm_pack.py <valley folder> <dragon folder>"""
import sys, json
from pathlib import Path
from PIL import Image
v, d, root = Path(sys.argv[1]), Path(sys.argv[2]), Path(__file__).parents[2]; out = Image.new('RGBA', (1792, 4032))
for i, n in enumerate(('sky', 'far', 'castle', 'near')): out.paste(Image.open(v / f'{n}.png').convert('RGBA'), (0, i * 1008))
out.save(root / 'public/words/valley.webp', quality=90, method=6, alpha_quality=90)
# The dragon's cells are cut to what it ever covers, so none of the picture is spent on air.
f = [Image.open(p) for p in sorted(d.glob('*.png'))]; n = len(f) // 2; boxes = [a.getchannel('A').point(lambda v: 255 * (v > 8)).getbbox() for a in f]; x0, y0, x1, y1 = (min(b[0] for b in boxes) - 4, min(b[1] for b in boxes) - 4, max(b[2] for b in boxes) + 4, max(b[3] for b in boxes) + 4); w = 640; h = round(w * (y1 - y0) / (x1 - x0)); print('cell', w, h, 'cut', x0, y0, x1, y1)
for k, name in enumerate(('dragon', 'dragon-fire')):
    s = Image.new('RGBA', (w * 6, h * 6)); [s.paste(f[k * n + i].crop((x0, y0, x1, y1)).resize((w, h), Image.LANCZOS), (i % 6 * w, i // 6 * h)) for i in range(n)]; s.save(root / f'public/words/{name}.webp', quality=72, method=6, alpha_quality=70)
W, H = f[0].size; m = [[round((a * W - x0) / (x1 - x0), 4), round((b * H - y0) / (y1 - y0), 4)] for a, b in json.loads((d / 'mouth.json').read_text())]
(root / 'src/scripts/words/dragon.json').write_text(json.dumps({'w': w, 'h': h, 'n': n, 'mouth': m}, separators=(',', ':')))
for n in ('valley', 'dragon', 'dragon-fire'): print(n, (root / f'public/words/{n}.webp').stat().st_size // 1024, 'KB')
