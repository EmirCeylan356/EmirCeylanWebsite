"""Puts rendered stills on one sheet for the site: python sheet.py <frames folder> <name> <cell width> <columns> [quality] [ink px]"""
import glob, os, sys
from pathlib import Path
from PIL import Image, ImageFilter
src, name, w, cols = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]); q = int(sys.argv[5]) if len(sys.argv) > 5 else 80; ink = int(sys.argv[6]) if len(sys.argv) > 6 else 0
f = [Image.open(p) for p in sorted(glob.glob(f'{src}/*.png'))]; mode = 'RGBA' if f[0].mode == 'RGBA' else 'RGB'; h = round(w * f[0].height / f[0].width); rows = -(-len(f) // cols); out = Image.new(mode, (w * cols, h * rows))
for i, a in enumerate(f):
    a = a.convert(mode).resize((w, h), Image.LANCZOS)
    if ink: edge = a.getchannel('A').filter(ImageFilter.MaxFilter(ink * 2 + 1)).filter(ImageFilter.GaussianBlur(.8)); b = Image.new('RGBA', a.size, (18, 2, 42, 255)); b.putalpha(edge); a = Image.alpha_composite(b, a)
    out.paste(a, (i % cols * w, i // cols * h))
assert max(out.size) <= 4096, out.size
p = Path(__file__).parents[2] / 'public' / 'words' / f'{name}.webp'; p.parent.mkdir(exist_ok=True); out.save(p, quality=q, method=6, alpha_quality=85)
print(name, out.size, len(f), 'stills', p.stat().st_size // 1024, 'KB')
