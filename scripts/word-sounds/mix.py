"""Mixes the hero word scenes' soundtracks: one mp3 per word in public/sounds/.

  python scripts/word-sounds/mix.py <stems folder> [WORD ...]

The stems are single sounds made with the earshot tool (stems.json lists every one, so they can be made
again); beeps and hums are computed here. Times are the scene's own seconds: `at` puts the loudest
moment of a sound there, `start` its first sample. Change a time in a scene and change it here.
"""
import json, subprocess, sys, wave
from pathlib import Path
import numpy as np
SR = 48000
STEMS, OUT = Path(sys.argv[1]), Path(__file__).parents[2] / 'public' / 'sounds'
rng = np.random.default_rng(7)

def load(name):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(STEMS / f'{name}.wav'), '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)

def shift(x, semis):
    if not semis: return x
    r = 2 ** (semis / 12); n = int(len(x) / r); at = np.arange(n) * r
    return np.stack([np.interp(at, np.arange(len(x)), x[:, c]) for c in (0, 1)], 1)

def band(x, lp=None, hp=None):
    f = np.fft.rfftfreq(len(x), 1 / SR); g = np.ones_like(f)
    if lp: g /= np.sqrt(1 + (f / lp) ** 6)
    if hp: g *= (f / hp) ** 3 / np.sqrt(1 + (f / hp) ** 6)
    return np.fft.irfft(np.fft.rfft(x, axis=0) * g[:, None], len(x), axis=0)

class Mix:
    def __init__(self, dur): self.x = np.zeros((int(dur * SR), 2)); self.wet = np.zeros_like(self.x); self.dur = dur
    def add(self, s, at=None, start=None, db=0, semis=0, pan=0, lp=None, hp=None, rev=False, wet=0, cut=None, fin=0, fout=0.02, peak=None):
        x = load(s) if isinstance(s, str) else (np.stack([s, s], 1) if s.ndim == 1 else s)
        if cut: x = x[int(cut[0] * SR):int(cut[1] * SR)]
        x = shift(x, semis)
        if rev: x = x[::-1]
        if lp or hp: x = band(x, lp, hp)
        x = x.copy()
        if fin: n = min(len(x), int(fin * SR)); x[:n] *= (np.linspace(0, 1, n) ** 1.5)[:, None]
        n = min(len(x), int(fout * SR)); x[-n:] *= np.linspace(1, 0, n)[:, None]
        pk = np.abs(x).max(1).argmax() if at is not None else 0
        i = int(((at if at is not None else start) * SR)) - pk
        x *= 10 ** (db / 20) * np.array([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)]) * np.sqrt(2)
        if i < 0: x = x[-i:]; i = 0
        x = x[:max(0, len(self.x) - i)]
        self.x[i:i + len(x)] += x; self.wet[i:i + len(x)] += x * wet
        return self
    def curve(self, pts):  # automation over the whole mix so far: [[s, dB], ...]
        t = np.arange(len(self.x)) / SR; g = 10 ** (np.interp(t, *zip(*pts)) / 20)[:, None]; self.x *= g; self.wet *= g; return self
    def save(self, name, room=1.6, lufs=-17, kbps=96):
        n = int(room * SR); ir = rng.standard_normal((n, 2)) * np.exp(-np.arange(n) / SR * 6.9 / room)[:, None]; ir = band(ir, 5200, 180); ir /= np.sqrt((ir ** 2).sum(0))
        L = len(self.x) + n; w = np.fft.irfft(np.fft.rfft(self.wet, L, axis=0) * np.fft.rfft(ir, L, axis=0), L, axis=0)[:len(self.x)]
        x = self.x + w
        x[-int(.12 * SR):] *= np.linspace(1, 0, int(.12 * SR))[:, None]
        # Loudest 0.4 s decides the level, so a quiet build-up stays quiet. Then a soft ceiling.
        p = band(x, None, 60); e = np.convolve((p ** 2).mean(1), np.ones(int(.4 * SR)) / int(.4 * SR), 'same')[::480].max()
        x *= 10 ** ((lufs + 6 - 10 * np.log10(e + 1e-12)) / 20)
        c = .82; a = np.abs(x); x = np.where(a > c * .6, np.sign(x) * (c * .6 + c * .4 * np.tanh((a - c * .6) / (c * .4))), x)
        OUT.mkdir(parents=True, exist_ok=True)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-ar', '44100', str(OUT / f'{name}.mp3')], input=x.astype(np.float32).tobytes(), check=True)
        print(name, f'{len(x) / SR:.2f} s', f'{(OUT / f"{name}.mp3").stat().st_size // 1024} KB')

def tone(hz, dur, shape=lambda t: 1, harm=((1, 1),)):
    t = np.arange(int(dur * SR)) / SR; f = hz(t) if callable(hz) else np.full_like(t, hz); ph = 2 * np.pi * np.cumsum(f) / SR
    return sum(a * np.sin(k * ph) for k, a in harm) * shape(t) * np.minimum(1, np.minimum(t, dur - t) / .004)

def aim():
    m = Mix(6.4)
    m.add('windw', start=0, cut=(0, 3.3), db=-4, lp=900, fin=.5, fout=.12)
    m.add('ktick_1', at=.42, db=-13, semis=-5, wet=.2)
    for t, d in ((.72, -9), (1.46, -8), (2.2, -7), (3.0, -10)): m.add('heart', start=t - .1, cut=(0, .62), db=d, lp=260)
    m.add('breath', at=1.85, db=-23, lp=2600)
    m.add('latch', start=2.32, cut=(0, .35), db=-15, hp=300, wet=.2)
    m.add('rifle', at=3.2, db=2, wet=.12).add('heavy', at=3.2, db=1, lp=1800)
    m.add('glass1', at=3.22, db=-2, hp=700).add('icecrack_1', at=3.56, db=-7, hp=900)
    for i, t in enumerate((3.4, 3.72, 3.88)): m.add('cubes_%d' % (i + 1), at=t, db=-19, pan=(-.4, .5, -.1)[i], wet=.2)
    m.add('glass2', at=4.12, db=0, wet=.15).add('glass3', at=4.24, db=-3, pan=-.4, wet=.2).add('glass1', at=4.42, db=-5, semis=-3, pan=.45, wet=.2)
    for i in range(9): m.add('cubes_%d' % (i % 3 + 1), at=4.65 + i * .11 + rng.random() * .07, db=-15 - i * 1.3, semis=rng.uniform(-3, 5), pan=rng.uniform(-.8, .8), wet=.35)
    m.save('aim')

def ice():
    m = Mix(7.0)
    m.add('windw', start=0, cut=(2, 7), db=1, hp=250, fin=1.2, fout=.4)
    # Freezing: slow groans under many tiny ticks that crowd in as the frost meets.
    m.add('creak', start=.5, db=-14, semis=-9, lp=1500, wet=.3).add('creak', start=1.7, db=-11, semis=-14, lp=1100, wet=.35)
    t = .15
    while t < 2.95:
        m.add('cubes_%d' % rng.integers(1, 4), at=t, db=-29 + 5 * t / 3 + rng.uniform(-4, 3), semis=rng.uniform(2, 11), pan=rng.uniform(-.9, .9), wet=.3, hp=1500)
        t += rng.uniform(.03, .2) * (1.25 - t / 3.4)
    m.add('icecrack_1', at=3.1, db=1, wet=.3).add('bdeep', at=3.12, db=-4, wet=.2)
    m.add('icecrack_3', at=3.7, db=2, semis=-2, pan=-.3, wet=.3).add('rock', at=3.72, db=-6)
    m.add('icecrack_2', at=4.2, db=3, semis=-3, pan=.3, wet=.35).add('icecrack_1', at=4.32, db=-3, semis=4, pan=-.5, wet=.3)
    m.add('icecrack_3', at=4.75, db=4, semis=-5, wet=.3).add('glass1', at=4.77, db=0, semis=-6, wet=.25).add('bdeep', at=4.78, db=1).add('glass3', at=4.95, db=-3, semis=-4, pan=-.4, wet=.3)
    for i in range(16): m.add('cubes_%d' % (i % 3 + 1), at=5.05 + i * .085 + rng.random() * .06, db=-10 - i * .9, semis=rng.uniform(-6, 1), pan=rng.uniform(-.8, .8), wet=.35)
    m.save('ice', room=2.4)

def small():
    Mix(.4).add('key_2', at=.03, db=0, cut=(0, .4), lp=6500).add('bdeep', at=.035, db=-12).save('set', room=.2, lufs=-20, kbps=64)
    Mix(.12).add('ktick_2', at=.02, db=0).save('tick', room=.1, lufs=-26, kbps=64)

if __name__ == '__main__':
    todo = [w.lower() for w in sys.argv[2:]] or ['small', 'aim', 'ice', 'email', 'clear', 'alien', 'mine', 'rain', 'cinema']
    for w in todo:
        if w in globals(): globals()[w]()
