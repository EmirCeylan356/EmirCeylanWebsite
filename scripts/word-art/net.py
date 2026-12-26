"""AI: trains the network the scene shows, and writes down what it did.

  python scripts/word-art/net.py <scratch folder>

A network of 2 inputs, three layers of 16 sine neurons and one output learns to draw "AI": given a place,
is there ink? Then its weights are frozen and a LoRA adapter (rank 2, on the two layers in the middle)
learns the difference between "AI" and "Aİ". The scene plays back the pictures, the weights and the loss.
"""
import sys, json, base64
from pathlib import Path
import numpy as np, torch
from PIL import Image, ImageDraw, ImageFont, ImageFilter
ROOT = Path(__file__).parents[2]; F = ROOT / 'node_modules/@fontsource/space-grotesk/files'
W, H, EM = 96, 80, 64  # the picture is 1.5 em wide and 1.25 em high, the word in the middle
torch.manual_seed(4); dev = 'cuda' if torch.cuda.is_available() else 'cpu'
def word(dot, k=8):
    a = ImageFont.truetype(str(F / 'space-grotesk-latin-700-normal.woff'), EM * k); i = ImageFont.truetype(str(F / 'space-grotesk-latin-ext-700-normal.woff'), EM * k) if dot else a
    wa, wi = a.getlength('A'), i.getlength('İ' if dot else 'I'); im = Image.new('L', (W * k, H * k)); d = ImageDraw.Draw(im); x = (W * k - wa - wi) / 2; y = H * k * .5 + EM * k * .42
    d.text((x, y), 'A', 255, a, anchor='ls'); d.text((x + wa, y), 'İ' if dot else 'I', 255, i, anchor='ls'); print('word is', (wa + wi) / EM / k, 'em wide, baseline', y / H / k); return torch.tensor(np.asarray(im.resize((W, H), Image.LANCZOS), np.float32) / 255, device=dev)
plain, dotted = word(False), word(True)
y, x = torch.meshgrid(torch.linspace(-H / W, H / W, H, device=dev), torch.linspace(-1, 1, W, device=dev), indexing='ij'); X = torch.stack([x, y], -1).reshape(-1, 2)
N = 16; sizes = [2, N, N, N, 1]; w0 = [16, 3, 3, 1]
Ws = [torch.empty(sizes[i + 1], sizes[i], device=dev).uniform_(-1, 1) * (1 / sizes[i] if i == 0 else np.sqrt(6 / sizes[i]) / 2) for i in range(4)]; Bs = [torch.empty(sizes[i + 1], device=dev).uniform_(-1, 1) for i in range(4)]
P = [p.requires_grad_() for p in Ws + Bs]
def net(lora=None):
    h = X
    for i in range(4):
        w = Ws[i] + (lora[i][0] @ lora[i][1] if lora and i in lora else 0); h = h @ w.T * w0[i] + Bs[i]
        if i < 3: h = torch.sin(h)
    return h[:, 0].reshape(H, W)
bce = torch.nn.functional.binary_cross_entropy_with_logits
pics, shots, losses = [], [], []
def snap(lora=None):
    with torch.no_grad(): z = net(lora); pics.append((torch.sigmoid(z) * 255).byte().cpu().numpy()); losses.append(round(float(bce(z, dotted if lora else plain)), 4)); shots.append([w.detach().cpu().numpy().copy() for w in Ws] + ([lora[i][k].detach().cpu().numpy().copy() for i in lora for k in (1, 0)] if lora else []))
def train(params, target, steps, lr, keep, lora=None):
    """Looks often, then keeps the pictures that are equally far apart, so the film neither jumps nor stalls."""
    opt = torch.optim.Adam(params, lr); sch = torch.optim.lr_scheduler.OneCycleLR(opt, lr, steps, pct_start=.15); first = len(pics)
    for s in range(1, steps + 1):
        loss = bce(net(lora), target); opt.zero_grad(); loss.backward(); opt.step(); sch.step()
        if s % 10 == 0 or s < 40: snap(lora)
    n = len(pics) - first; far = np.cumsum([0] + [np.abs(pics[first + i + 1].astype(float) - pics[first + i]).mean() for i in range(n - 1)]); far = far / far[-1] + np.linspace(0, .15, n); want = np.searchsorted(far, np.linspace(0, far[-1], keep)); want = [first + min(n - 1, int(i)) for i in want]
    for l in (pics, shots, losses): l[first:] = [l[i] for i in want]
    print('steps', steps, 'loss', float(loss.detach()))
snap(); train(P, plain, 5000, .012, 44); base = len(pics)
for p in P: p.requires_grad_(False)
R = 2; lora = {i: (torch.zeros(N, R, device=dev).requires_grad_(), (torch.randn(R, N, device=dev) * .15).requires_grad_()) for i in (1, 2)}
snap(lora); train([p for ab in lora.values() for p in ab], dotted, 4000, .02, 26, lora)
n = len(pics); cols = 10; rows = -(-n // cols); sheet = Image.new('L', (W * cols, H * rows)); [sheet.paste(Image.fromarray(p), (i % cols * W, i // cols * H)) for i, p in enumerate(pics)]
out = ROOT / 'public/words/ai.webp'; sheet.convert('RGB').save(out, quality=88, method=6); sheet.save(Path(sys.argv[1]) / 'ai_sheet.png')
# Weights as signed bytes, one line per snapshot: 32 + 256 + 256 + 16, and 4 x 32 for the adapters once there are any.
top = [max(np.abs(s[i]).max() for s in shots) for i in range(4)]; ltop = max(np.abs(np.concatenate([a.ravel() for a in s[4:]])).max() for s in shots[base:]); step = 3; pick = [i for i in range(n) if i % step == 0 or i in (base - 1, base, n - 1)]
raw = b''.join(np.concatenate([np.round(s[i] / top[i] * 127).astype(np.int8).ravel() for i in range(4)] + ([np.round(np.concatenate([a.ravel() for a in s[4:]]) / ltop * 127).astype(np.int8)] if len(s) > 4 else [np.zeros(128, np.int8)])).tobytes() for s in (shots[i] for i in pick))
(ROOT / 'src/scripts/words/net.json').write_text(json.dumps({'base': base, 'count': n, 'cols': cols, 'w': W, 'h': H, 'loss': losses, 'at': pick, 'size': 688, 'weights': base64.b64encode(raw).decode()}, separators=(',', ':')))
print(n, 'pictures, base', base, out.stat().st_size // 1024, 'KB; weights', sum(w.numel() for w in Ws) + sum(b.numel() for b in Bs), 'json', (ROOT / 'src/scripts/words/net.json').stat().st_size // 1024, 'KB', losses[:3], losses[base - 1], losses[base], losses[-1])
