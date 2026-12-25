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

def limit(x, top, size=64):
    # Turn the level down just before a peak and let it come back over about 60 ms.
    n = -(-len(x) // size); pk = np.abs(np.pad(x, ((0, n * size - len(x)), (0, 0)))).reshape(n, -1).max(1)
    want = np.minimum(1, top / np.maximum(pk, 1e-9)); want = np.min([np.roll(want, k) for k in range(-3, 3)], 0); g = np.empty(n); now = 1.0
    for i, w in enumerate(want): now = min(w, now + (1 - now) * .022); g[i] = now
    return np.clip(x * np.interp(np.arange(len(x)), (np.arange(n) + .5) * size, g)[:, None], -top, top)

def shift(x, semis):
    if not semis: return x
    r = 2 ** (semis / 12); n = int(len(x) / r); at = np.arange(n) * r
    return np.stack([np.interp(at, np.arange(len(x)), x[:, c]) for c in (0, 1)], 1)

def band(x, lp=None, hp=None):
    n = 1 << int(np.ceil(np.log2(len(x)))); f = np.fft.rfftfreq(n, 1 / SR); g = np.ones_like(f)
    if lp: g /= np.sqrt(1 + (f / lp) ** 6)
    if hp: g *= (f / hp) ** 3 / np.sqrt(1 + (f / hp) ** 6)
    return np.fft.irfft(np.fft.rfft(x, n, axis=0) * g[:, None], n, axis=0)[:len(x)]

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
        L = 1 << int(np.ceil(np.log2(len(self.x) + n))); w = np.fft.irfft(np.fft.rfft(self.wet, L, axis=0) * np.fft.rfft(ir, L, axis=0), L, axis=0)[:len(self.x)]
        x = self.x + w
        x[-int(.12 * SR):] *= np.linspace(1, 0, int(.12 * SR))[:, None]
        # Loudest 0.4 s decides the level, so a quiet build-up stays quiet. Then a soft ceiling.
        p = band(x, None, 60); c = np.cumsum((p ** 2).mean(1)); k = min(int(.4 * SR), len(c) - 1); e = ((c[k:] - c[:-k]) / k).max()
        x *= 10 ** ((lufs + 6 - 10 * np.log10(e + 1e-12)) / 20)
        x = limit(x, .68)  # leaves room for what mp3 adds back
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
    m.save('aim', lufs=-14)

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
    m.save('ice', room=2.4, lufs=-18.5)

def air(dur, lo, hi, peak, q=1.0):
    # A rush of air: noise through a band that opens towards `peak` and closes again.
    n = int(dur * SR); t = np.arange(n) / SR; x = rng.standard_normal((n, 2)); a = band(x, lo * 1.8, lo * .5); b = band(x, hi, lo)
    e = np.where(t < peak, (t / peak) ** (2 * q), np.exp(-(t - peak) / (dur - peak) * 4.5)); return (a * .6 * (1 - e)[:, None] + b * e[:, None]) * e[:, None] * .25

def email():
    m = Mix(5.6)
    m.add('page_2', at=.24, db=-3, wet=.1).add(air(.6, 200, 1600, .3), start=0, db=-16)
    for i in range(5):
        t = .45 + i * .17
        m.add('flick', at=t + .1, db=-17, semis=i * 1.2, pan=(i - 2) * .2, cut=(.2, .55)).add('card_%d' % (i % 3 + 1), at=t + .44, db=-3, semis=-3 + i * .8, pan=(i - 2) * .15)
    m.add('page_1', at=1.72, db=-1).add('book', at=1.9, db=1)
    m.add('stamp', at=2.02, db=7, lp=3500).add('bdeep', at=2.02, db=-4)
    m.add('pass', at=2.82, db=-5, semis=3, wet=.15).add(air(1.6, 260, 3400, .85), start=2.75, db=-5, pan=-.2)
    m.add('pass', at=3.9, db=-7, semis=5, pan=.2, wet=.15)
    m.add('card_1', at=4.35, db=0).add('bdeep', at=4.36, db=-5)
    # A small bell, a fifth, as the button lights.
    bell = lambda hz: tone(hz, 1.2, lambda t: np.exp(-t * 5), ((1, .6), (2.76, .22), (5.4, .07)))
    m.add(bell(880), start=4.37, db=-17, wet=.35).add(bell(1318.5), start=4.47, db=-17, wet=.35)
    m.save('email', room=1.2)

def squeak(dur, lo, hi):
    # Rubber on wet glass: stick-slip, a rough tone that climbs and shakes.
    n = int(dur * SR); t = np.arange(n) / SR; k = t / dur; w = np.interp(t, np.arange(0, dur + .03, .03), rng.standard_normal(int(dur / .03) + 2))
    f = lo + (hi - lo) * np.sin(k * np.pi * .62) + 38 * w; ph = np.cumsum(f) / SR
    s = 2 * (ph % 1) - 1; grain = .55 + .45 * np.interp(t, np.arange(0, dur + .012, .012), rng.random(int(dur / .012) + 2))
    x = s * grain * np.clip(k * 14, 0, 1) * np.clip((1 - k) * 9, 0, 1) * np.clip(.25 + .9 * np.sin(k * 5.1 + .7), .05, 1)
    return band(np.stack([x, x], 1), 4200, 700) * .3

def clear():
    for name, rows in (('clear', 2), ('clear3', 3)):  # phones get a third stroke
        m = Mix(.75 + rows * .82 + 1.6)
        m.add(air(.8, 300, 1500, .28), start=0, db=-1, wet=.1).add('under', start=0, cut=(3, 3.8), db=-14)
        for r in range(rows):
            t, d = .75 + r * .82, 1 if r % 2 == 0 else -1
            m.add('plunge_%d' % (r + 1), at=t + .1, db=-14, pan=-.6 * d, hp=700)
            m.add(squeak(.62, 640 + r * 60, 980 + r * 90), start=t + .06, db=-11, pan=0, wet=.12)
            m.add(air(.74, 500, 5200, .36), start=t, db=-7).add('ktick_1', at=t + .72, db=-13, pan=.6 * d)
        done = .75 + rows * .82
        for i in range(5): m.add('drop_%d' % (i % 4 + 1), at=done - .3 + i * .17, db=-14 - i, semis=(0, 3, -2, 5, 1)[i], pan=rng.uniform(-.7, .7), wet=.4)
        for i, hz in enumerate((1046.5, 1318.5, 1568, 2093)): m.add(tone(hz, 1.4, lambda t: np.exp(-t * 4.2), ((1, .6), (2.76, .16), (5.4, .05))), start=done - .02 + i * .075, db=-19, pan=(i - 1.5) * .35, wet=.5)
        m.save(name, room=1.8)

def hum(dur, f, wob, rate):
    # A saucer: two detuned tones that never settle.
    n = int(dur * SR); t = np.arange(n) / SR; k = np.interp(t, np.linspace(0, dur, len(f)), f); w = wob * np.sin(2 * np.pi * rate * t)
    a, b = (np.cumsum(k * (1 + w)) / SR, np.cumsum(k * 1.007 * (1 + w * .8)) / SR); two = 2 * np.pi
    x = lambda p: np.sin(two * p) + .35 * np.sin(two * 2 * p) + .18 * np.sin(two * 3 * p)
    e = np.clip(t / .25, 0, 1) * np.clip((dur - t) / .25, 0, 1); return np.stack([x(a), x(b)], 1) * e[:, None] * .3

def alien():
    m = Mix(9.2); lift, step, up, full = 2.15, .42, 1.05, 2.15 + .42 * 4 + 1.05
    sick, spit = full + .62, full + 1.64; leave = spit + 1.02
    m.add(hum(1.9, (520, 300, 210), .05, 7), start=.2, db=-13, pan=.3, wet=.3).add('ship', start=.4, cut=(0, 2), db=-6)
    m.add(hum(leave - 1.7, (105, 110, 105), .03, 5), start=1.6, db=-15, wet=.2)
    m.add('bdeep', at=1.76, db=-4).add(hum(full - 1.5, (330, 350, 470), .09, 9), start=1.75, db=-17, wet=.35)
    for i in range(5):
        t = lift + i * step
        m.add(hum(up, (300 + i * 40, 1100 + i * 120), .04, 13), start=t, db=-21, pan=(i - 2) * .25, wet=.35)
        m.add('plunge_%d' % (i % 4 + 1), at=t + up, db=-5, semis=-4 + i, wet=.15)
    m.add('burp', at=sick + .1, db=2, wet=.25).add('creak', start=sick + .3, db=-13, semis=-5)
    for i in range(5): m.add('drop_%d' % (i % 4 + 1), at=spit + i * .13, db=-3, semis=-7 + i, pan=(i - 2) * .25).add('plunge_%d' % (i % 4 + 1), at=spit + i * .13, db=-5, semis=7)
    for i in range(5): m.add('rock' if i % 2 else 'book', at=spit + .75 + i * .13, db=-13, pan=(i - 2) * .3)
    m.add(hum(.75, (180, 420, 2100), .02, 9), start=leave - .3, db=-11, pan=.5, wet=.45).add('pass', at=leave + .15, db=-3, semis=4, pan=.5, wet=.3)
    m.save('alien', room=2.2)

def mine():
    m = Mix(6.2); boom = 2.3
    beep = lambda d: tone(1960, d, lambda t: np.clip(t * 400, 0, 1) * np.clip((d - t) * 120, 0, 1), ((1, .6), (2, .16), (3, .1)))
    for t in (.55, 1.15, 1.6): m.add(beep(.11), start=t, db=-13, wet=.12)
    m.add('latch', at=1.95, db=-3)
    # Nothing at all for a third of a second, then all of it.
    m.add('boom', at=boom, db=5, wet=.2).add('bdeep', at=boom, db=6).add('bwide', at=boom + .02, db=2, wet=.25).add('slam', at=boom, db=0, semis=-5)
    m.add('bfar', at=boom + .35, db=-3, wet=.4).add('fire', start=boom + .1, cut=(0, 3.6), db=-7, fin=.1, fout=1.6)
    for i in range(16): m.add(('rock', 'glass%d' % (i % 3 + 1), 'cubes_%d' % (i % 3 + 1), 'tin')[i % 4], at=boom + .55 + i * .11 + rng.random() * .1, db=-15 - i * .5, semis=rng.uniform(-6, 2), pan=rng.uniform(-.9, .9), wet=.3)
    ring = tone(3520, 2.6, lambda t: np.clip(t * 3, 0, 1) * np.exp(-t * 1.6), ((1, .5),)); m.add(ring, start=boom + .4, db=-34)
    m.save('mine', room=2.6, lufs=-13)

def rain():
    m = Mix(10.3); flash, thunder = 3.1, 3.95
    m.add('windw', start=0, cut=(0, 6), db=-7, fin=1, fout=2).add('rains', start=.4, cut=(0, 9), db=-5, fin=1.6, fout=1.6).add('rainw', start=.9, cut=(0, 8.6), db=-3, fin=1.6, fout=1.8)
    for i in range(14): m.add('drop_%d' % (i % 4 + 1), at=.35 + i * .17 + rng.random() * .1, db=-17 + i * .3, semis=rng.uniform(-3, 6), pan=rng.uniform(-.9, .9), wet=.2)
    m.add('thcrack', at=thunder, db=4, pan=.35, wet=.35).add('throll', at=thunder + .15, db=3, wet=.35).add('bdeep', at=thunder, db=-2)
    for i in range(4):
        t = thunder + .15 + i * .42 + .5
        m.add('splash_%d' % (i + 1), at=t, db=-1, semis=-4 + i, pan=(i - 1.5) * .3, wet=.2).add('plunge_%d' % (i + 1), at=t, db=-4, semis=-9)
    m.add('under', start=4.6, cut=(0, 4.4), db=-8, fin=1, fout=1.2)
    m.add(air(1.9, 180, 900, .9), start=8.0, db=-5).add('plunge_2', at=9.2, db=-4, semis=-7).add('plunge_4', at=9.45, db=-6, semis=-3)
    m.save('rain', room=2.8)

def cinema():
    m = Mix(9.9); jam, end = 7.35, 9.0
    # The projector: a shutter 24 times a second over a small motor, which winds down when the film sticks.
    t = .35; rate = 24.0
    n = 0
    while t < end:
        k = 1 if t < jam else max(0, 1 - (t - jam) / (end - jam)); m.add('ktick_%d' % (n % 3 + 1), at=t, db=-19 + rng.uniform(-2, 1) - (1 - k) * 9, semis=rng.uniform(-1, 1) - (1 - k) * 8, pan=.15)
        n += 1; t += 1 / (12 * (.28 + .72 * k))
    m.add(hum(jam + 1.4, (82, 100, 100, 100, 100, 58), .01, 12), start=.25, db=-24)
    m.add(air(.7, 120, 500, .5), start=0, db=-8)
    for t0 in (.9, 1.65, 2.4): m.add(tone(1000, .085, lambda t: np.clip(t * 500, 0, 1) * np.clip((.085 - t) * 200, 0, 1), ((1, .5),)), start=t0, db=-17)
    # One low chord under the credits, swelling into the jam.
    for hz, p in ((65.4, 0), (98, -.4), (130.8, .4), (155.6, -.2), (196, .2), (311.1, 0)): m.add(tone(hz, 4.1, lambda t: np.clip(t / .5, 0, 1) * np.exp(-np.clip(t - 1.2, 0, 9) * .55) * np.clip((4.1 - t) * 6, 0, 1), ((1, .5), (2, .18), (3, .07))), start=3.4, db=-15, pan=p, wet=.5)
    m.add('bdeep', at=3.45, db=-2, wet=.4)
    for i in range(6): m.add('drop_%d' % (i % 4 + 1), at=5.75 + i * .13, db=-17, semis=-5 + i * 2, pan=(i - 2.5) * .25)
    m.add('latch', at=jam, db=0).add('creak', start=jam + .05, db=-12, semis=3).add('sizzle', start=jam + .3, cut=(0, 1.5), db=-1, fin=.1, fout=.5).add('fire', start=jam + .4, cut=(0, 1.3), db=-11, fin=.2, fout=.5)
    for i in range(5): m.add('page_%d' % (i % 3 + 1), at=end + .02 + i * .1, db=-9 - i, semis=5, pan=.3)
    m.save('cinema', room=1.8)

def pluck(hz, dur=1.2, bright=1.0): return tone(hz, dur, lambda t: np.exp(-t * 5.5), tuple((k, .5 * bright ** k / k) for k in range(1, 7)))
def fall(m, t, n, db=-6, gap=.09):
    for i in range(n): m.add(('book', 'rock')[i % 2], at=t + i * gap, db=db - i * .6, semis=-2 + i % 3, pan=(i - (n - 1) / 2) * .28)

def elma():
    m = Mix(7.9)
    for i in range(3): m.add('bdeep', at=.55 + i * .34, db=-9 + i, lp=700).add('page_%d' % (i % 3 + 1), at=.55 + i * .34, db=-20)
    for i in range(10): m.add('key_%d' % (i % 4 + 1), at=.32 + i * .062, db=-15)
    m.add('ktick_1', at=.05, db=-12).add(air(.6, 120, 700, .3), start=0, db=-12)
    # One bite a letter: the jaw drops, the head comes down, the apple crunches.
    for j in range(4):
        t = 1.45 + (j + .62) * .46
        m.add('cloth_%d' % (j % 3 + 1), at=t - .16, db=-13, semis=-2 + j).add('bite_%d' % (j + 1), at=t, db=2, semis=-3 + j * .6, pan=(j - 1.5) * .25).add('book', at=t, db=-6, semis=4)
    for i in range(5): m.add('bite_%d' % (i % 4 + 1), at=3.62 + i * .17, db=-9 - i * .6, semis=-7 + i % 2, lp=1900)
    m.add('plunge_1', at=4.52, db=-2, semis=-9, lp=1400).add(hum(.32, (240, 130, 85), .02, 9), start=4.42, db=-11)
    m.add('burp', at=4.9, db=3, wet=.3)
    m.add(hum(.7, (420, 260, 90), .02, 6), start=5.24, db=-17).add('bdeep', at=5.86, db=0)
    m.add('throll', start=5.75, cut=(1.2, 2.2), db=-9, lp=420, fin=.1, fout=.4)
    for i in range(4): m.add('cork', at=6.3 + i * .13, db=-3, semis=-5 + i * 3, pan=(i - 1.5) * .3).add('drop_%d' % (i + 1), at=6.31 + i * .13, db=-9, semis=i * 2)
    fall(m, 7.0, 4, -8, .13)
    m.save('elma', room=.9, lufs=-16)

def anime():
    m = Mix(9.2); rush, end, last, stop, go = 1.95, 4.8, 5.6, 6.0, 7.75
    # Menace: a low cluster that beats against itself, and a thud under every sign.
    for hz in (46.2, 49, 69.3, 73.4): m.add(tone(hz, 2.1, lambda t: np.clip(t / .8, 0, 1) * np.clip((2.1 - t) * 4, 0, 1), ((1, .5), (2, .3), (3, .16), (5, .07))), start=.05, db=-25, wet=.4)
    for i in range(9): m.add('bdeep', at=.42 + i * .16, db=-11 + i * .7, semis=-3, wet=.3)
    m.add('suck', at=rush + .03, db=-3, wet=.2)
    t, i = rush, 0
    while t < end:
        k = (t - rush) / (end - rush); at = t + .035
        m.add('hpunch_%d' % (i % 4 + 1), at=at, db=1 + rng.uniform(-1.5, .5), semis=rng.uniform(-2, 1) + 3 * k, pan=rng.uniform(-.5, .5)).add('pbody_%d' % (i % 3 + 1), at=at, db=-3, semis=rng.uniform(-3, 0), pan=rng.uniform(-.4, .4), cut=(0, .22))
        if i % 3 == 0: m.add('cloth_%d' % (i % 3 + 1), at=at - .03, db=-14, semis=5)
        if i % 5 == 0: m.add('bdeep', at=at, db=-5)
        t += .16 + (.12 - .16) * min(1, (t - rush) / 1.7); i += 1
    for i in range(44): m.add('hpunch_%d' % (i % 4 + 1), at=rush + .3 + i * .058, db=-13 + rng.uniform(-3, 1), semis=rng.uniform(1, 6), pan=rng.uniform(-.9, .9), hp=300)
    m.curve([[0, 0], [4.86, 0], [4.98, -20], [5.2, -60], [5.21, 0]])
    m.add('breath', at=5.45, db=-9).add('crit', at=last, db=6, wet=.35).add('boom', at=last, db=-1, wet=.25).add('bdeep', at=last, db=3).add('slam', at=last, db=2, semis=-4)
    # Time stops: everything drops in pitch, then only a clock.
    m.curve([[0, 0], [5.98, 0], [6.1, -26], [6.3, -70], [6.31, 0]])
    m.add('tstop', at=stop + .02, db=-3, semis=-3, wet=.4).add(hum(.9, (900, 200, 40), .01, 4), start=stop, db=-14, wet=.5)
    for i in range(3): m.add('ktick_%d' % (i + 1), at=6.75 + i * .36, db=-5, semis=-4, wet=.6)
    m.add('suck', at=go, db=1, wet=.2).add('boom', at=go + .02, db=-5)
    fall(m, 8.35, 5, -5, .08)
    m.save('anime', room=1.7, lufs=-13.5)

def milyar():
    m = Mix(7.6); t, i = .35, 0
    # The counter, faster and higher, with the coins getting thick under it.
    while t < 3.08:
        k = (t - .35) / 2.75; m.add('ktick_%d' % (i % 3 + 1), at=t, db=-15 + 5 * k, semis=-3 + 10 * k)
        if i % 3 == 0 and k > .12: m.add('coin_%d' % (i // 3 % 3 + 1), at=t, db=-17 + 7 * k, semis=rng.uniform(-3, 4), pan=rng.uniform(-.8, .8), cut=(0, .5), fout=.2)
        if i % 9 == 4 and k > .3: m.add('coinh_%d' % (i % 3 + 1), at=t, db=-15 + 6 * k, pan=rng.uniform(-.7, .7))
        t += .085 - .045 * k; i += 1
    for i, s in enumerate((0, 4, 7, 12, 16, 19, 24)): m.add(pluck(523.25 * 2 ** (s / 12), .9, .8), start=3.1 + i * .075, db=-13, wet=.3, pan=(i - 3) * .15)
    m.add('cash', at=3.14, db=0, cut=(1.9, 2.89)).add('bdeep', at=3.12, db=-2)
    for i in range(11): m.add(('coinh_%d', 'coinf_%d')[i % 2] % (i % 3 + 1), at=3.15 + i * .1, db=-4 - (i % 3), semis=rng.uniform(-3, 2), pan=rng.uniform(-.8, .8))
    m.curve([[0, 0], [4.28, 0], [4.36, -60], [4.37, 0]])
    # 2005. Six zeros come off, each one lower, and the money goes down the drain.
    m.add('stamp', at=4.36, db=5)
    for i in range(6): m.add('cork', at=4.42 + i * .065, db=-7, semis=5 - i * 2, pan=.5 - i * .15).add('book', at=4.95 + i * .075, db=-8, semis=2 - i)
    for i in range(5): m.add('coinf_%d' % (i % 3 + 1), at=4.7 + i * .17, db=-4 - i * 2, semis=-2 - i, lp=6000 - i * 900)
    m.add(hum(.85, (620, 380, 110), .02, 5), start=4.5, db=-17, wet=.2)
    m.add('coin_1', at=5.5, db=-6, wet=.3)
    fall(m, 6.95, 6, -7, .07)
    m.save('milyar', room=1.2, lufs=-16)

def ace():
    m = Mix(8.7)
    m.add(air(.7, 120, 600, .35), start=0, db=-12)
    for i in range(3): m.add('flick', at=.42 + i * .13, db=-12, cut=(.2, .55), semis=2).add('card_%d' % (i + 1), at=.7 + i * .13, db=1, pan=(i - 1) * .4)
    for i in range(3): m.add('page_%d' % (i + 1), at=1.33 + i * .2, db=-8, semis=5, pan=(i - 1) * .4).add('card_%d' % (i + 1), at=1.55 + i * .2, db=2, semis=1 + i * 2, pan=(i - 1) * .4).add(pluck(440 * 2 ** (i * 4 / 12), .7, .7), start=1.55 + i * .2, db=-20, wet=.3)
    m.add('flick', at=2.2, db=-10, cut=(.2, .55), pan=.6).add('card_2', at=2.52, db=2)
    for i in range(4): m.add('card_%d' % (i % 3 + 1), at=2.45 + i * .05, db=-9, semis=3)
    # The fifth one: on tiptoe.
    for i in range(4): m.add(pluck((196, 185, 174.6, 164.8)[i], .3, .5), start=3.05 + i * .17, db=-12)
    m.add('card_3', at=3.78, db=-3, semis=-3).add('ktick_1', at=3.95, db=-8)
    t0 = 4.35
    for i, s in enumerate((0, 4, 7, 12)): m.add(pluck(587.33 * 2 ** (s / 12), 1.0, .8), start=t0 - .2 + i * .07, db=-13, wet=.3)
    for i in range(8):
        t = t0 + i * .35; m.add('flick', at=t + .02, db=-14, cut=(.2, .5), semis=i % 5, pan=(-.4, .4)[i % 2])
        for b in range(3): m.add('card_%d' % ((i + b) % 3 + 1), at=t + .42 + b * .36 * (1 - .12 * b), db=-6 - b * 3, semis=(i * 5) % 7 - b, pan=(-1, 1)[i % 2] * -.25 * (b + 1))
        m.add(pluck(587.33 * 2 ** ((0, 4, 7, 12, 7, 4)[i % 6] / 12), .4, .6), start=t, db=-21, wet=.3)
    m.add(air(.8, 200, 2400, .3), start=7.3, db=-4, pan=-.3).add('chips', at=7.62, db=-9)
    fall(m, 8.05, 3, -5, .1)
    m.save('ace', room=.9, lufs=-16)

def cin():
    m = Mix(8.3); out, up, ask, watch, over, back, pop = .75, 2.0, 2.25, 4.35, 5.15, 6.15, 6.95
    for i in range(11): m.add('cubes_%d' % (i % 3 + 1), at=.2 + i * .05, db=-19 + i, semis=4 + i * .5, pan=.1 * (-1) ** i)
    m.add('cork', at=out, db=3, wet=.3).add(air(1.6, 180, 2200, .5), start=out - .1, db=-2, wet=.2).add('match', at=out + .02, db=-8)
    m.add('magic', at=up, db=-8, wet=.4).add('bdeep', at=up + .05, db=-3, wet=.3).add('spark', start=1.4, cut=(0, 5.3), db=-2, fin=.8, fout=.5)
    m.add('windw', start=.6, cut=(3, 9), db=-9, lp=700, fin=.6, fout=.4)
    # A phrase on a plucked string: D, E flat, F sharp, G, A.
    for t, s in ((1.62, 0), (1.76, 1), (1.9, 4), (2.04, 5), (3.35, 7), (3.5, 5), (3.65, 4), (3.8, 1), (3.95, 0)): m.add(pluck(146.83 * 2 ** (s / 12), 1.1, .92), start=t, db=-15, wet=.3)
    m.add(tone(73.42, 4.4, lambda t: np.clip(t, 0, 1) * np.clip(4.4 - t, 0, 1), ((1, .5), (2, .25), (3, .2))), start=1.8, db=-33, wet=.3)
    # He speaks in a big voice without words.
    for i in range(9): f = (104, 118, 98, 124, 110)[i % 5]; m.add(tone(f, .085, lambda t: np.sin(np.pi * t / .085), ((1, .3), (2, .4), (3, .5), (5, .3), (7, .15), (8, .1))), start=ask + .1 + i * .092, db=-17, wet=.45)
    for i in range(7): m.add('ktick_%d' % (i % 2 + 1), at=watch - .2 + i * .25, db=-6, semis=(3, 0)[i % 2], wet=.15)
    for i in range(4): m.add(tone((98, 92, 82, 74)[i], .1, lambda t: np.sin(np.pi * t / .1), ((1, .3), (2, .4), (3, .5), (5, .3), (7, .15))), start=over + .1 + i * .11, db=-16, wet=.45)
    m.add(pluck(1174.7, .9, .4), start=over, db=-20, wet=.4)
    m.add('magic', at=back + .3, db=-9, rev=True).add(hum(.8, (160, 500, 1900), .03, 11), start=back, db=-13, wet=.3).add(air(.85, 200, 3000, .7), start=back, db=-3)
    m.add('cork', at=pop - .05, db=5, semis=4, wet=.3).add('gem', at=pop + .05, db=-14, semis=-5, wet=.4)
    fall(m, 7.55, 3, -4, .1)
    m.save('cin', room=2.2, lufs=-16.5)

def crane():
    m = Mix(11); hit, start, T = 1.25, 2.15, .53; done = start + T * 10
    m.add('windw', start=0, cut=(2, 12), db=-10, lp=1200, fin=.8, fout=1)
    motor = lambda d, f: tone(lambda t: f * (1 + .16 * np.sin(np.pi * np.clip(t / d, 0, 1))), d, lambda t: np.sin(np.pi * np.clip(t / d, 0, 1)) ** .5, ((1, .3), (2, .3), (3, .2), (4, .14), (6, .1), (9, .05)))
    m.add(motor(.9, 70), start=.05, db=-14).add('chain_1', start=.3, cut=(0, .8), db=-13, pan=-.4).add('bar_1', at=.8, db=-10, semis=-7, pan=-.7, wet=.3)
    m.add(motor(.8, 88), start=.7, db=-15).add(air(.7, 150, 1300, .5), start=.75, db=-6, pan=-.2)
    m.add('clang', at=hit, db=1, semis=-6, wet=.35).add('bar_2', at=hit + .01, db=0, semis=-5, wet=.3).add('slam', at=hit, db=-3)
    for i in range(9): m.add(('bar_1', 'rock', 'book')[i % 3], at=hit + .42 + i * .07 + rng.random() * .03, db=-9 - i * .4, semis=rng.uniform(-6, -1), pan=rng.uniform(-.7, .9), wet=.15)
    # Ten letters: down, hook, up, across, set. The bolt that lands goes up a scale.
    for j in range(10):
        t = start + j * T; p = -.75 + j * .16
        m.add(motor(.24, 104 + j * 3), start=t, db=-19, pan=.4).add('latch', at=t + .43 * T, db=-10, semis=4, pan=.3).add(motor(.26, 138 + j * 4), start=t + .45 * T, db=-17, pan=p)
        m.add('book', at=t + .9 * T, db=2, semis=-3, pan=p).add('clang', at=t + .9 * T, db=-11, semis=(-12, -10, -8, -7, -5, -3, -1, 0, 2, 4)[j], pan=p, cut=(0, .5), fout=.3, wet=.25)
    m.add('bdeep', at=done - .05, db=-2, wet=.3)
    # Then something that weighs nothing.
    B = done + .35
    for i in range(6): m.add('page_%d' % (i % 3 + 1), at=B + .06 + i * .145, db=-9 + i * .5, semis=4, pan=-.8 + i * .16)
    for i, s in enumerate((0, 7, 12)): m.add(pluck(587.33 * 2 ** (s / 12), 1.6, .5), start=B + .85 + i * .09, db=-16, wet=.6)
    for i in range(6): m.add('page_%d' % (i % 3 + 1), at=B + 1.76 + i * .13, db=-9 - i * 1.4, semis=4 + i * .5, pan=.1 + i * .16)
    m.add(motor(.7, 80), start=done + 2.05, db=-19)
    m.save('crane', room=1.9, lufs=-16)

def ai():
    m = Mix(10.1); ask, noise, done, complain, sorry, end = 3.0, 4.0, 6.0, 6.75, 7.65, 8.9
    m.add(hum(1.4, (300, 700, 1500), .01, 9), start=.25, db=-22, wet=.2).add(air(1.45, 300, 3800, 1.1), start=.2, db=-9)
    for i, t in enumerate((.85, 1.05, 1.2, 1.42, 1.55, 1.64, 1.86, 2.08)): m.add(tone((1175, 1568, 1319, 1760)[i % 4], .07, lambda t: np.exp(-t * 30), ((1, .5), (2, .2))), start=t, db=-15, pan=(-.7, .7, -.3, .2)[i % 4], wet=.15).add('ktick_1', at=t, db=-14)
    m.add(tone(1568, .16, lambda t: np.exp(-t * 14), ((1, .5), (2, .15))), start=2.3, db=-12, wet=.3).add(tone(2093, .3, lambda t: np.exp(-t * 11), ((1, .5), (2, .15))), start=2.4, db=-12, wet=.3)
    def typing(t, n, gap):
        for i in range(n): m.add('key_%d' % (i % 4 + 1), at=t + i * gap + rng.uniform(0, .008), db=-9, lp=7000)
    m.add('pass', at=ask - .15, db=-19, semis=6); typing(ask + .06, 14, .042)
    # Noise that slowly finds a chord: one step of the picture is one step of the sound.
    n = int(2 * SR); t = np.arange(n) / SR; k = np.floor(t * 15) / 30; x = np.repeat(rng.standard_normal((n // 9 + 1, 2)), 9, axis=0)[:n]
    m.add(x * (.16 * (1 - k * .97) ** 1.6 * np.clip(t * 20, 0, 1))[:, None], start=noise, db=-7, lp=7000)
    for i, hz in enumerate((220, 277.2, 329.6, 440, 554.4)): m.add(tone(lambda t, hz=hz, i=i: hz * (1 + (1 - np.clip(t / 1.9, 0, 1)) ** 2 * .3 * np.sin(np.floor(t * 15) * (i + 2.3))), 2.3, lambda t: np.clip(t / 2, 0, 1) ** 2 * np.clip((2.3 - t) * 5, 0, 1), ((1, .5), (2, .2))), start=noise, db=-22, pan=(i - 2) * .3, wet=.3)
    for i, hz in enumerate((880, 1108.7, 1318.5)): m.add(pluck(hz, 1.2, .5), start=done + i * .06, db=-12, wet=.35)
    m.add('ktick_2', at=complain, db=-12); typing(complain + .06, 9, .05)
    for i, hz in enumerate((440, 349.2)): m.add(tone(lambda t, hz=hz: hz * (1 - .05 * t), .28, lambda t: np.exp(-t * 7), ((1, .5), (2, .3), (3, .15))), start=sorry + .04 + i * .17, db=-12, wet=.2)
    m.add('pass', at=sorry + .55, db=-9, semis=4).add('card_1', at=sorry + .76, db=-1).add(pluck(1318.5, .8, .5), start=sorry + .76, db=-15, wet=.3)
    fall(m, 9.45, 2, -3, .11)
    m.save('ai', room=1.1, lufs=-20)

def realm():
    m = Mix(9.3); push, inn, turn, fire, burn = 1.7, 3.0, 5.5, 6.15, 6.45
    m.add('magic', at=.75, db=-11, semis=-5, wet=.5).add('wmtn', start=.3, cut=(0, 7), db=10, fin=1.4, fout=1.2)
    for i, hz in enumerate((73.4, 110, 146.8, 174.6, 220, 261.6)): m.add(tone(hz, 5.9, lambda t: np.clip(t / 2.4, 0, 1) ** 1.5 * np.clip((5.9 - t) * 1.5, 0, 1) * (.85 + .15 * np.sin(t * (3 + i * .4))), ((1, .5), (2, .22), (3, .1))), start=.5, db=-28, pan=(i - 2.5) * .3, wet=.7)
    m.add(air(1.5, 120, 2600, 1.25), start=push, db=1).add('braam', at=inn + .1, db=-8, semis=4, lp=2200, wet=.5).add('bdeep', at=inn, db=-1, wet=.4)
    for i in range(3): m.add('cloth_%d' % (i + 1), at=3.1 + i * .5, db=-18, semis=-5, pan=.6 - i * .5, wet=.6)
    m.add('lion', at=3.75, db=-19, semis=1, lp=1500, wet=.9)
    # Wings: one stroke every 1.21 s, as they beat on screen.
    for i, t in enumerate((4.23, 5.44, 6.64, 7.85)): m.add('cloth_%d' % (i % 3 + 1), at=t, db=(-7, -1, -4, -6)[i], semis=-11, pan=(-.8, -.3, -.3, .7)[i], wet=.3).add(air(.7, 60, 420, .3), start=t - .3, db=2, pan=(-.8, -.3, -.3, .7)[i])
    m.add('lion', at=turn + .1, db=5, semis=-6, wet=.45, cut=(0, 1.1), fout=.4).add('lion', at=turn + .13, db=0, semis=-12, wet=.4, cut=(0, 1.1), fout=.4)
    m.add('breath', at=fire - .05, db=-10, semis=-8).add('fire', at=fire + .25, db=4, wet=.2).add(air(1.5, 90, 1900, .4), start=fire, db=6).add('match', at=fire, db=-5, semis=-7)
    m.add('firel', start=burn - .1, cut=(0, 1.9), db=16, fin=.3, fout=.9).add('bdeep', at=burn, db=0)
    for i in range(12): m.add('sizzle', start=burn + .1 + i * .11, cut=(0, .16), db=-13, semis=rng.uniform(-4, 6), pan=rng.uniform(-.8, .8))
    fall(m, 7.95, 5, -5, .1)
    m.save('realm', room=3.0, lufs=-15.5)

def yan():
    m = Mix(7.9); tip, thud, give, back, up = 1.25, 1.87, 3.65, 4.75, 5.65
    m.add('latch', at=.56, db=-3).add('creak', start=.5, db=-9, semis=2, wet=.2).add('book', at=.72, db=-4, semis=-3)
    m.add('creak', start=1.05, db=-4, semis=-5, wet=.25).add(air(1.0, 120, 900, .6), start=tip, db=-3).add('bdeep', at=thud, db=2, wet=.25).add('slam', at=thud, db=-6, semis=-4, wet=.25)
    # Everything slides down and piles up on the edge.
    m.add('cloth_1', start=1.7, db=-8, semis=-6).add('cloth_2', start=1.9, db=-8, semis=-8)
    for i in range(12): m.add(('book', 'rock', 'key_2')[i % 3], at=2.02 + .95 * (i / 12) ** 1.3, db=-5 - i * .7, semis=rng.uniform(-3, 5), pan=rng.uniform(-.6, .6), wet=.12)
    m.add('creak', start=3.2, db=-15, semis=6)
    m.add('latch', at=give, db=2).add('slam', at=give + .05, db=-9, semis=5).add('creak', start=give + .05, db=-10, semis=-2)
    m.add(tone(lambda t: 1250 * np.exp(-t * 1.35), 1.05, lambda t: np.clip(t * 9, 0, 1) * np.clip((1.05 - t) * 1.6, 0, 1), ((1, .3), (2, .03))), start=give + .12, db=-14, wet=.5)
    m.add(air(1.1, 150, 1100, .75), start=back - .05, db=-3).add('bdeep', at=up, db=1).add('book', at=up, db=-2, semis=-5, wet=.2)
    for i in range(6): m.add('key_%d' % (i % 4 + 1), at=6.27 + i * .09, db=-11, semis=-3 + i, pan=(i - 2.5) * .25)
    m.add(air(.9, 300, 1400, .5), start=5.95, db=-10); fall(m, 6.62, 10, -5, .085); m.save('yan', room=1.4)

def ml():
    m = Mix(9.2); line, fit, good, more, over, hits, nan = 1.35, 2.5, 3.75, 4.75, 5.35, 6.55, 7.35; notes = (0, 3, 5, 7, 10, 12, 15)
    for i in range(18): m.add(pluck(440 * 2 ** (notes[(i * 3) % 7] / 12), .35, .4), at=.5 + i * .05 + rng.random() * .03, db=-19, pan=rng.uniform(-.8, .8), wet=.25)
    # The line lands and wobbles, bends, and finds its place on a chord.
    m.add(air(.5, 400, 2400, .3), start=line - .05, db=-9).add(tone(lambda t: 175 + 26 * np.sin(t * 17) * np.exp(-t * 3.2), 1.1, lambda t: np.exp(-t * 2.6), ((1, .5), (2, .2), (3, .1))), start=line + .1, db=-8, wet=.2)
    m.add(tone(lambda t: 175 * 2 ** (np.clip(t / 1.25, 0, 1) ** 2 * 1.0), 1.35, lambda t: np.clip(t * 5, 0, 1) * np.clip((1.35 - t) * 5, 0, 1), ((1, .4), (2, .16), (3, .05))), start=fit, db=-11, wet=.3)
    for k, n in enumerate((0, 4, 7, 12)): m.add(pluck(349.2 * 2 ** (n / 12), 1.6, .5), at=good - .02 + k * .045, db=-8, pan=(k - 1.5) * .3, wet=.45)
    m.add('key_1', at=more + .08, db=-4).add('key_3', at=more + .36, db=0)
    # One more epoch: faster and faster, higher and higher, never quite in tune.
    t, gap = over - .1, .15
    while t < nan - .03: u = (t - over) / (nan - over); m.add('ktick_%d' % (int(t * 97) % 3 + 1), at=t, db=-15 + u * 7, semis=u * 7, pan=rng.uniform(-.5, .5)); t += gap; gap = max(.032, gap * .955)
    m.add(tone(lambda t: 175 * 2 ** (t / 2 * 2.2) * (1 + .05 * np.sin(t * (22 + t * 26))), 2.0, lambda t: (t / 2) ** 1.3, ((1, .4), (2, .25), (3, .18), (5, .08))), start=over, db=-9, wet=.15)
    for i in (0, 1): m.add('hpunch_%d' % (i + 1), at=hits + i * .14, db=-6, semis=4).add('spark', at=hits + i * .14, db=-12)
    m.curve(((0, 0), (nan - .09, 0), (nan - .05, -34), (nan - .005, -34), (nan, 0)))
    m.add('bdeep', at=nan + .02, db=5, wet=.3).add('clang', at=nan + .02, db=-8, semis=-7, wet=.3).add(tone(98, .62, lambda t: np.clip((.62 - t) * 9, 0, 1), tuple((k, .5 / k) for k in range(1, 12))), start=nan + .02, db=-8, lp=2600)
    for i in range(12): m.add(pluck(1900 * 2 ** (-i / 9), .25, .3), at=nan + .2 + i * .06, db=-20, pan=rng.uniform(-.8, .8), wet=.3)
    fall(m, nan + .72, 2, -5, .13); m.save('ml', room=1.6)

def yel():
    m = Mix(9.1); gust, tear, calm = 1.35, 2.15, 5.1
    m.add('windw', start=0, cut=(0, 6.6), db=-1, fin=1.2, fout=2.2)
    m.add(air(1.7, 180, 700, .8), start=.1, db=-13, pan=-.3).add(air(2.6, 200, 1500, .9), start=gust - .35, db=2, pan=-.2).add(air(2.2, 260, 1900, .8), start=2.75, db=0, pan=.2).add(air(2.4, 220, 1300, .8), start=3.95, db=0)
    # A thin whistle over the top, the way it sounds at a window.
    m.add(tone(lambda t: 620 + 130 * np.sin(t * 1.9) + 45 * np.sin(t * 5.3), 4.1, lambda t: np.sin(np.clip(t / 4.1, 0, 1) * np.pi) ** 1.5 * (.6 + .4 * np.sin(t * 3.1)), ((1, .3), (2, .05))), start=gust, db=-20, wet=.6)
    # The cloth cracks.
    t, i = gust + .15, 0
    while t < calm + .3: m.add('cloth_%d' % (i % 3 + 1), at=t, db=-4 - max(0, t - 4.6) * 9 + rng.uniform(-3, 1), semis=-7 + rng.uniform(-2, 2), pan=.45, wet=.1); t += rng.uniform(.22, .36); i += 1
    for i in range(10): at = tear + (i * .3 if i < 3 else .55 + (i - 3) * .13); m.add('cloth_%d' % (i % 3 + 1), at=at, db=-5, semis=4, pan=0).add(air(.8, 400, 2600, .3), start=at - .1, db=-11, pan=.2 + i * .06)
    for i in range(16): m.add('page_%d' % (i % 3 + 1), at=1.5 + i * .23 + rng.random() * .1, db=-17, semis=rng.uniform(4, 10), pan=rng.uniform(-.9, .9))
    # Still. Then they land, softly.
    for i in range(10): m.add('book', at=7.2 + i * .1, db=-13 - i % 3, semis=-1 + i % 4, pan=(i - 4.5) * .16, lp=1600, wet=.2).add('cloth_%d' % (i % 3 + 1), at=7.2 + i * .1, db=-17)
    m.add('page_2', at=8.55, db=-15, semis=5, pan=.3); m.save('yel', room=2.2, lufs=-18)

def small():
    Mix(.4).add('key_2', at=.03, db=0, cut=(0, .4), lp=6500).add('bdeep', at=.035, db=-12).save('set', room=.2, lufs=-20, kbps=64)
    Mix(.12).add('ktick_2', at=.02, db=0).save('tick', room=.1, lufs=-26, kbps=64)

if __name__ == '__main__':
    todo = [w.lower() for w in sys.argv[2:]] or ['small', 'aim', 'ice', 'email', 'clear', 'alien', 'mine', 'rain', 'cinema', 'elma', 'anime', 'milyar', 'ace', 'cin', 'crane', 'ai', 'realm', 'yan', 'ml', 'yel']
    for w in todo:
        if w in globals(): globals()[w]()
