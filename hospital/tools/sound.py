"""소리를 전부 수식으로 만든다. python sound.py <임시폴더> [이름...]  → public/hospital/snd/*.mp3"""
import numpy as np, sys, os, subprocess, zlib
from scipy import signal as sg
from scipy.io import wavfile
SR = 44100; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/hospital/snd'); os.makedirs(OUT, exist_ok=True)
R = np.random.default_rng(7); TAU = 2 * np.pi
N = lambda s: int(s * SR)
T = lambda s: np.arange(N(s)) / SR
def bp(x, a, b, o=2): return sg.sosfilt(sg.butter(o, [a, min(b, SR * .49)], 'band', fs=SR, output='sos'), x, axis=0)
def lp(x, f, o=2): return sg.sosfilt(sg.butter(o, f, 'low', fs=SR, output='sos'), x, axis=0)
def hp(x, f, o=2): return sg.sosfilt(sg.butter(o, f, 'high', fs=SR, output='sos'), x, axis=0)
def noise(s): return R.normal(size=N(s))
def pink(n):
    f = np.fft.rfftfreq(n, 1 / SR); f[0] = f[1]; x = np.fft.irfft(np.fft.rfft(R.normal(size=n)) / np.sqrt(f), n); return x / x.std()
def brown(n): f = np.fft.rfftfreq(n, 1 / SR); f[0] = f[1]; X = np.fft.rfft(R.normal(size=n)) / f; X[f < 14] = 0; x = np.fft.irfft(X, n); return x / x.std()
def slow(n, sec, lo=0., hi=1.):
    k = max(4, int(n / SR / sec) + 4); p = R.random(k); x = np.linspace(0, k - 3, n); i = x.astype(int); f = x - i; f = f * f * (3 - 2 * f); return lo + (hi - lo) * (p[i] * (1 - f) + p[i + 1] * f)
def adsr(n, a, r): e = np.ones(n); a, r = min(N(a), n // 2), min(N(r), n // 2); e[:a] = np.sin(np.linspace(0, np.pi / 2, a)) ** 2; e[n - r:] *= np.cos(np.linspace(0, np.pi / 2, r)) ** 2; return e
def ir(sec, damp=3000, pre=.012, seed=1, st=True):
    r = np.random.default_rng(seed); n = N(sec); t = np.arange(n) / SR; out = []
    for c in range(2 if st else 1):
        x = np.zeros(n)
        for f0, f1, k in ((40, 300, 1.0), (300, 1200, .85), (1200, 4000, .55), (4000, 12000, .28)): x += bp(r.normal(size=n), f0, f1) * np.exp(-6.9 * t / (sec * k)) * (1 if f0 < damp else .4)
        for _ in range(9): i = r.integers(N(.004), N(.07)); x[i] += r.choice([-1, 1]) * 3 * np.exp(-i / N(.05))
        out.append(np.r_[np.zeros(N(pre)), x])
    o = np.array(out).T; return o / np.sqrt((o ** 2).sum(0))
HALL, ROOM, BIG = ir(3.2, seed=1), ir(.9, 2500, .004, 2), ir(6.5, 1800, .03, 3)
def rev(x, h, wet=.35, dry=1.):
    x = x if x.ndim == 2 else np.c_[x, x]; w = np.stack([sg.fftconvolve(x[:, c], h[:, c]) for c in (0, 1)], 1); y = np.zeros_like(w); y[:len(x)] = x * dry; return y + w * wet
def pan(x, p): a = (p + 1) * np.pi / 4; return np.c_[x * np.cos(a), x * np.sin(a)]
class Mix:
    def __init__(s, sec): s.b = np.zeros((N(sec), 2))
    def add(s, t, x, g=1., p=0.):
        x = pan(x, p) if x.ndim == 1 else x; i = N(max(0, t)); n = min(len(x), len(s.b) - i)
        if n > 0: s.b[i:i + n] += x[:n] * g
        return s
def mf(n): return 440 * 2 ** ((n - 69) / 12)
def box(n, dur=2.6, v=1.):
    f = mf(n); t = T(dur); x = np.zeros(len(t)); k = 1.9 * (440 / f) ** .35
    for r, a, d in ((1, 1, 1), (2.0, .16, .8), (3.01, .1, .5), (6.27, .22 * v, .16), (17.5, .05 * v, .03)):
        if f * r < 18000: x += a * np.sin(TAU * f * r * t * (1 + .0003 * np.exp(-t * 9)) + r) * np.exp(-t / (k * d) * 2.2)
    c = bp(noise(.03), 2500, 9000) * np.exp(-T(.03) * 220); x[:len(c)] += c * .05 * v; return x * v
def piano(n, dur=4., v=.6):
    f = mf(n); t = T(dur); x = np.zeros(len(t)); B = 2.2e-4 * (f / 200) ** 1.3 + 1e-4
    for det in (-.35, .1, .42):
        for h in range(1, 16):
            fh = f * h * np.sqrt(1 + B * h * h) * (1 + det * 4e-4)
            if fh > 7000: break
            a = np.exp(-h * (.62 - .25 * v)) * abs(np.sin(np.pi * h * .12)) * 3; d = (4.5 * (130 / f) ** .5) / (1 + h * .35); x += a * np.sin(TAU * fh * t + h * det * 9) * (np.exp(-t / d) * .7 + np.exp(-t / d * 5) * .3)
    x *= 1 - np.exp(-t * 260); th = lp(noise(.16), 260) * np.exp(-T(.16) * 30); x[:len(th)] += th * .9; m = lp(x, 1500 + 2600 * v, 1); m[-N(.2):] *= np.linspace(1, 0, N(.2)); return m * v * .5
def bow(f, dur, att=1.2, relz=1.6, voices=6, vib=.004, bright=1500, scratch=.04, gl=0., det=.0045):
    n = N(dur); t = np.arange(n) / SR; o = np.zeros((n, 2))
    for i in range(voices):
        r = R.random(4); fr = f * (1 + (r[0] - .5) * 2 * det) * (1 + gl * (t / dur) ** 1.4) * (1 + vib * np.sin(TAU * (4.6 + r[1]) * t + r[2] * 9) * np.minimum(1, t / 1.8)) * (1 + .0016 * slow(n, .4, -1, 1)); ph = np.cumsum(fr) / SR + r[3]; s = 2 * (ph % 1) - 1
        s = lp(s, bright * (.7 + r[1] * .6), 2) * slow(n, .7, .65, 1); o += pan(s, (i / max(1, voices - 1) - .5) * 1.3)
    b = bp(noise(dur), max(200, f * 3), max(1600, f * 9)) * slow(n, .12, .2, 1); o += np.c_[b, np.roll(b, 700)] * scratch * voices; body = o + bp(o, 240, 420) * .7 + bp(o, 700, 1100) * .4; return body / voices * adsr(n, att, relz)[:, None] * .5
def choir(f, dur, att=2., relz=2.5, vow=(360, 760, 2500), voices=6, breath=.05):
    n = N(dur); t = np.arange(n) / SR; o = np.zeros((n, 2))
    for i in range(voices): r = R.random(4); ph = np.cumsum(f * (1 + (r[0] - .5) * .012) * (1 + .005 * np.sin(TAU * (4.8 + r[1] * .8) * t + r[2] * 9)) * (1 + .003 * slow(n, .3, -1, 1))) / SR + r[3]; s = np.maximum(0, np.sin(TAU * ph)) ** 6 + noise(dur) * breath; o += pan(s - s.mean(), (i / max(1, voices - 1) - .5) * 1.5)
    y = sum(bp(o, max(60, q * .84), q * 1.18) * g for q, g in zip(vow, (1, .5, .12))); return y * adsr(n, att, relz)[:, None] / voices * 3
def modal(fs, ds, gs, dur, exc=None):
    t = T(dur); x = sum(g * np.exp(-t / d) * np.sin(TAU * f * t + i * 2.1) for i, (f, d, g) in enumerate(zip(fs, ds, gs)))
    return x if exc is None else sg.fftconvolve(exc, x)[:len(exc) + N(.1)]
def scrape(dur, f0=180, seed=0):
    r = np.random.default_rng(seed); fs = f0 * np.array([1, 1.58, 2.24, 2.92, 3.7, 4.63, 5.9]) * (1 + r.normal(size=7) * .03); e = noise(dur) * slow(N(dur), .06, 0, 1) ** 4 * slow(N(dur), 1.2, .1, 1); y = np.zeros(N(dur))
    for i, f in enumerate(fs): b, a = sg.iirpeak(f, 60 + 30 * r.random(), fs=SR); y += sg.lfilter(b, a, e) * (.8 ** i)
    return y / (np.abs(y).max() + 1e-9)
def swell(dur, f=61.7, seed=1): # 거꾸로 부풀어 오르는 소리
    x = bow(f, dur, dur * .92, .06, 8, .006, 900, .1); return x * (np.linspace(0, 1, len(x)) ** 2.2)[:, None]
B1, B2, B3 = mf(35), mf(47), mf(59)
# ---------- 주제곡: 바다 스노글로브 ----------
MEL = [(78, 76), (74, 69), (71, 74), (69, None), (67, 71), (74, 76), (78, None), (76, None), (78, 76), (74, 69), (71, 74), (78, None), (79, 78), (76, 73), (74, None), (71, None)]
CH = [(50, 57, 62), (47, 54, 62), (43, 50, 59), (50, 57, 66), (43, 50, 59), (40, 52, 59), (42, 49, 57), (45, 52, 61), (50, 57, 62), (47, 54, 62), (43, 50, 59), (50, 57, 66), (40, 52, 59), (45, 52, 61), (47, 54, 62), (47, 54, 59)]
def theme(ins, bpm=84, lh=True, oct=0, reps=1, slowend=True, wob=0., miss=()):
    q = 60 / bpm; t = 1.; ev = []
    for rp in range(reps):
        for b, ((m1, m2), ch) in enumerate(zip(MEL, CH)):
            k = 1 + (.09 * max(0, b - 12) if slowend and rp == reps - 1 else 0); qq = q * k
            if (rp, b) not in miss: ev.append((t + R.normal() * .008, m1 + oct, .95, 1))
            if m2 and (rp, b, 1) not in miss: ev.append((t + 2 * qq, m2 + oct, .72, 1))
            if lh:
                for i, c in enumerate(ch): ev.append((t + i * qq + R.normal() * .01, c + (12 if ins is box else 0) + (oct if ins is box else 0), .42 if i else .55, 0))
            t += 3 * qq
    return ev, t
def m_box():
    ev, L = theme(box, 80, reps=2, oct=0); m = Mix(L + 7)
    for t, n, v, h in ev: m.add(t, box(n, 3.2, v), .5 if h else .32, .15 if h else -.2)
    w = brown(len(m.b)) * .0015; return rev(m.b + w[:, None], ROOM, .5) * .8
def m_broken(): # 태엽이 풀린 오르골
    ev, L = theme(box, 58, reps=1, miss={(0, 3), (0, 10), (0, 13, 1), (0, 15)}); m = Mix(L + 8)
    for t, n, v, h in ev: x = box(n, 3.4, v * .9); d = 1 + .012 * np.sin(t * 1.3) - .0009 * t; i = np.arange(int(len(x) / d) - 2) * d; x = np.interp(i, np.arange(len(x)), x); m.add(t * (1 + t * .0035), x, .5 if h else .26, .1 if h else -.2)
    return rev(m.b, BIG, 1.1, .55)
def m_piano():
    ev, L = theme(piano, 66, reps=2); m = Mix(L + 8)
    for t, n, v, h in ev: m.add(t, piano(n, 4.6, v * .75 if h else v * .6), 1., .18 if h else -.18)
    s = Mix(L + 8); q = 60 / 66 * 3
    for b in range(16, 32):
        for c in CH[b % 16][1:]: s.add(1 + b * q - .4, bow(mf(c + 12), q + 1.4, 1.1, 1.1, 5, bright=900, scratch=.02), .16)
    return rev(m.b, HALL, .55) + rev(s.b, BIG, .8)[:len(rev(m.b, HALL, .55))] * .7 if False else mixr(rev(m.b, HALL, .55), rev(s.b, BIG, .8) * .7)
def mixr(*a): n = max(len(x) for x in a); o = np.zeros((n, 2)); [o.__setitem__(slice(0, len(x)), o[:len(x)] + x) for x in a]; return o
def m_end(): # 진짜로 끝나는 곡. 현악 → 피아노 혼자
    ev, L = theme(piano, 60, reps=2, slowend=True); m = Mix(L + 12); q = 3.; s = Mix(L + 12)
    for t, n, v, h in ev:
        if t < 1 + 16 * q or h: m.add(t, piano(n, 5., v * .7 if h else v * .55), 1., .15 if h else -.15)
    for b in range(4, 31):
        g = min(1, (b - 3) / 10) * (1 if b < 26 else (31 - b) / 6)
        for j, c in enumerate(CH[b % 16]): s.add(1 + b * q - .5, bow(mf(c + (12 if j else 0)), q + 1.8, 1.4, 1.4, 6, bright=1000 + 500 * g, scratch=.02), .2 * g, (j - 1) * .3)
        if 15 < b < 27: a = MEL[b % 16]; s.add(1 + b * q - .3, bow(mf(a[0]), (q if a[1] is None else q * .72) + .8, .5, .7, 6, .006, 2200, .02), .24 * g); a[1] and s.add(1 + (b + .667) * q - .2, bow(mf(a[1]), q * .4 + .8, .3, .7, 6, .006, 2200, .02), .2 * g)
    return mixr(rev(m.b, HALL, .5), rev(s.b, BIG, .8) * .9)
def drone(kind, sec=84):
    m = Mix(sec); n = N(sec); t = np.arange(n) / SR; sub = np.sin(TAU * B1 / 2 * t) * slow(n, 7, .3, 1) + np.sin(TAU * B1 * t + .4 * np.sin(TAU * .07 * t)) * slow(n, 5, .2, .7); m.b += (sub * .055)[:, None]; r = np.random.default_rng(kind + 40)
    air = pink(n); a = np.c_[lp(air, 420, 2), lp(np.roll(air, 9001), 420, 2)] * slow(n, 6, .2, 1)[:, None]; m.b += a * .05
    pool = {1: (47, 54, 59, 62), 2: (47, 48, 54, 59), 3: (46, 47, 53, 59, 60), 4: (47, 48, 53, 54, 59, 65)}[kind]; wet = Mix(sec)
    x = 2.
    while x < sec - 14: d = 9 + r.random() * 9; f = mf(r.choice(pool) + (12 if r.random() < .35 else 0)); wet.add(x, bow(f, d, d * .4, d * .45, 6, .003, 500 + 260 * kind, .05 + .03 * kind, gl=(r.random() - .5) * .02 * (kind - 1), det=.003 + .003 * kind), .2 + r.random() * .1, r.random() * 1.4 - .7); x += 3.5 + r.random() * (8 - kind)
    for i in range(3 + kind * 2): u = r.random() * (sec - 16) + 4; wet.add(u, scrape(3 + r.random() * 4, 70 + r.random() * 260, int(r.integers(999))), .05 + .025 * kind, r.random() * 1.8 - .9)
    if kind > 1:
        for i in range(kind): u = r.random() * (sec - 18) + 3; wet.add(u, choir(mf(r.choice((71, 72, 66, 78 if kind > 2 else 71))), 7 + r.random() * 4, 3, 3.5, breath=.12), .05 + .015 * kind, r.random() - .5)
    if kind > 2:
        for u in np.arange(6, sec - 10, 11 + r.random() * 4): wet.add(u, swell(3.4, B1 * (1 if r.random() < .5 else 1.06)), .16)
    if kind == 4: # 심장
        for u in np.arange(2, sec - 3, 1.18):
            for o, g in ((0, 1), (.27, .65)): e = np.exp(-T(.5) * 13) * np.sin(TAU * (46 + 26 * np.exp(-T(.5) * 34)) * T(.5)); m.add(u + o, e, .22 * g)
    return mixr(m.b, rev(wet.b, BIG, .8, .55))[:n]
def m_tension(sec=60):
    m = Mix(sec); n = N(sec)
    for f, s in ((83, 0), (84, 3), (90, 17), (89.5, 30)): m.add(s, bow(mf(f), sec - s - 1, 8, 6, 5, .002, 3600, .16, det=.002), .045, (f - 86) * .15)
    for u in np.arange(1, sec - 4, 2.36): e = np.exp(-T(.7) * 8) * np.sin(TAU * (41 + 20 * np.exp(-T(.7) * 30)) * T(.7)); m.add(u, e, .3); m.add(u + .32, e, .17)
    for u in (9, 22, 34, 47): m.add(u, bow(B1 * 1.0, 7, 2.5, 3, 8, .004, 420, .12), .3)
    for u in (14, 40): m.add(u, scrape(5, 420, int(u)), .1, .6)
    return rev(m.b, HALL, .5)[:n]
def m_chase(sec=44):
    m = Mix(sec + 3); b = .43; k = 0; r = np.random.default_rng(3)
    drum = lambda f=52, d=.55: np.exp(-T(d) * 9) * np.sin(TAU * np.cumsum(f + 60 * np.exp(-T(d) * 40)) / SR) + lp(noise(d), 900) * np.exp(-T(d) * 30) * .35
    for i, u in enumerate(np.arange(.2, sec, b)):
        s = i % 8; m.add(u, drum(), {0: .8, 3: .6, 6: .6}.get(s, .18), 0); root = [35, 35, 36, 34][(i // 16) % 4]; m.add(u, bow(mf(root + 12), b * .9, .02, .16, 5, 0, 1300, .25), .34 if s in (0, 3, 6) else .2, -.3); m.add(u + b / 2, bow(mf(root + 12 + (6 if s == 5 else 0)), b * .45, .02, .12, 5, 0, 1500, .25), .17, .3)
        if s == 0 and i % 16 == 8: m.add(u, bow(mf(83 + (i // 16) % 3), b * 8, .1, 1, 6, .012, 4200, .3, gl=.06), .11)
        if i % 32 == 20: m.add(u, scrape(3, 640, i), .16, r.random() * 2 - 1)
    return rev(m.b, HALL, .28)[:N(sec)]
def m_dawn(sec=96):
    m = Mix(sec); s = Mix(sec)
    for i, (c, u) in enumerate(zip([(50, 57, 66, 69), (43, 59, 62, 66), (47, 62, 66, 69), (45, 57, 64, 69)] * 3, np.arange(0, 96, 8))):
        for j, k in enumerate(c): s.add(u, bow(mf(k), 11, 4, 4.5, 6, .003, 700 + 60 * i, .03), .13 + .008 * i, (j - 1.5) * .35)
    for u, k, v in ((6, 78, .5), (9, 76, .4), (14, 69, .4), (22, 74, .5), (24.5, 71, .4), (31, 69, .45), (38, 78, .5), (41, 76, .4), (46, 74, .4), (54, 79, .5), (57, 78, .45), (62, 74, .4), (70, 71, .45), (76, 69, .4), (84, 71, .4)): m.add(u, piano(k, 6, v), .9, .1); 
    return mixr(rev(m.b, BIG, .8), rev(s.b, BIG, .7))[:N(sec)]
def m_safe(sec=70):
    m = Mix(sec)
    for u, k in zip(np.arange(0, 70, 5), (47, 54, 50, 43, 47, 54, 57, 50, 43, 47, 54, 50, 47, 54)): m.add(u, bow(mf(k + 12), 10, 4, 4.5, 5, .002, 480, .03), .18); 
    for u, k in ((4, 71), (12, 66), (19, 69), (28, 62), (33, 66), (45, 71), (54, 69), (57, 66)): m.add(u, piano(k, 6, .38), .7, .2)
    return rev(m.b, BIG, .7)[:N(sec)]
# ---------- 바탕 ----------
def a_rain(sec=40):
    n = N(sec); o = np.zeros((n, 2))
    for c in (0, 1):
        x = bp(pink(n), 300, 9000) * .12 * slow(n, 3, .7, 1); d = np.zeros(n); k = R.integers(0, n, int(sec * 420)); d[k] = R.random(len(k)) ** 4 * R.choice([-1, 1], len(k)); x += bp(d, 1200, 7000) * 1.3; d2 = np.zeros(n); k = R.integers(0, n, int(sec * 14)); d2[k] = R.random(len(k)) ** 2; x += sg.fftconvolve(d2, modal([740, 1330, 2100], [.02, .014, .01], [1, .6, .4], .1))[:n] * .22; o[:, c] = x + lp(brown(n), 200) * .035
    return o
def a_wind(sec=46):
    n = N(sec); o = np.zeros((n, 2)); g = slow(n, 4, 0, 1) ** 1.6
    for c in (0, 1):
        x = pink(n); y = np.zeros(n); f = 260 + 330 * g; w = 0
        for k, q in ((1., 1), (1.5, .4), (2.3, .16)): # 천천히 흔들리는 공명
            ph = np.cumsum(f * k) / SR * TAU; lo = lp(x * np.exp(1j * -ph).real, 28), lp(x * np.sin(-ph), 28); y += (lo[0] * np.cos(ph) - lo[1] * np.sin(ph)) * q
        o[:, c] = y * (.25 + g) * 1.1 + lp(brown(n), 160) * .025 * (.4 + g)
    return o
def a_gen(sec=16):
    n = N(sec); t = np.arange(n) / SR; f = 24.6 * (1 + .004 * slow(n, .5, -1, 1)); ph = np.cumsum(f) / SR; x = sum(np.sin(TAU * ph * h + h * h) / h ** .8 for h in range(1, 22)); k = (ph % 1); x += lp(noise(sec), 1800) * np.exp(-k * 7) * 1.6 + bp(noise(sec), 1500, 4200) * np.exp(-((k * 2) % 1) * 9) * .35; x = np.tanh(x * .5); return np.c_[x, np.roll(x, 60)] * .5
def a_pump(sec=10): n = N(sec); t = np.arange(n) / SR; x = sum(np.sin(TAU * 58.5 * h * t + h) / h for h in (1, 2, 3, 4, 6, 9)) * .3 + bp(pink(n), 200, 1400) * .14 * (1 + .4 * np.sin(TAU * 9.7 * t)) + lp(brown(n), 300) * .2; return x * .6
def a_hum(sec=12): n = N(sec); t = np.arange(n) / SR; return (sum(np.sin(TAU * 60 * h * t + h) * a for h, a in ((1, .2), (2, 1), (3, .15), (4, .5), (6, .3), (8, .14), (10, .1))) * .25 + bp(noise(sec), 3000, 8000) * .02) * (1 + .04 * np.sin(TAU * .7 * t))
def a_flat(sec=8): t = T(sec); return (np.sin(TAU * 987.77 * t) + .22 * np.sin(TAU * 987.77 * 2 * t) + .3 * np.sin(TAU * 987.77 * 3 * t)) * .3
def a_sea(sec=30):
    n = N(sec); o = np.zeros((n, 2))
    for c in (0, 1): e = sum(np.maximum(0, np.sin(TAU * (T(sec) / p + q + c * .03))) ** 3 for p, q in ((7.5, 0), (10, .4), (15, .7))); o[:, c] = bp(pink(n), 200, 5200) * e * .16 + lp(brown(n), 180) * .1
    return o
# ---------- 효과음 ----------
def vent(): # 인공호흡기 한 번: 들숨 1.1초, 밸브, 날숨
    x = np.zeros(N(3.1)); a = bp(noise(1.15), 260, 2400) * np.sin(np.linspace(0, np.pi, N(1.15))) ** .7; a += np.sin(TAU * 118 * T(1.15)) * .18 * np.sin(np.linspace(0, np.pi, N(1.15))); x[:len(a)] += a * .55
    c = modal([420, 980, 1850], [.03, .02, .01], [1, .6, .5], .2); x[N(1.14):N(1.14) + len(c)] += c * .5; x[N(.0):len(c)] += c * .25; e = bp(noise(1.7), 180, 1100) * np.exp(-T(1.7) * 2.4) * (1 - np.exp(-T(1.7) * 40)); x[N(1.2):N(1.2) + len(e)] += e * .8; return x
def ventoff(): # 전원이 내려가며 마지막 숨이 빠진다
    d = 5.; t = T(d); f = 118 * np.exp(-t * .62); ph = np.cumsum(f) / SR; x = sum(np.sin(TAU * ph * h) / h for h in (1, 2, 3, 5, 8)) * np.exp(-t * .8) * .35 + bp(noise(d), 160, 1500) * np.exp(-t * 1.0) * .3; c = modal([90, 260, 610, 1240], [.12, .06, .03, .02], [1.4, 1, .6, .4], .5); x[:len(c)] += c * 1.1; return x
def lever(): x = np.zeros(N(.7)); a = modal([310, 720, 1610, 2900], [.03, .025, .015, .01], [1, .8, .6, .4], .2); b = modal([95, 240, 560, 1300], [.1, .06, .04, .02], [1.6, 1, .7, .5], .5); x[:len(a)] += a * .4; x[N(.13):N(.13) + len(b)] += b; return x
def clunk(f=70, d=1.2): x = modal([f, f * 2.3, f * 4.1, f * 7.7, f * 13], [.22, .12, .08, .04, .02], [1.6, 1, .7, .5, .3], d); n = lp(noise(.05), 3000) * np.exp(-T(.05) * 90); x[:len(n)] += n * .8; return x
def step(kind, i):
    r = np.random.default_rng(100 * kind + i); d = .34; t = T(d); x = np.zeros(len(t))
    def hit(t0, f, g, br):
        n = N(.16); q = r.normal(size=n); e = np.exp(-np.arange(n) / SR * (48 + 20 * r.random())) * (1 - np.exp(-np.arange(n) / SR * 700)); y = lp(q, br) * e; th = np.exp(-np.arange(n) / SR * 32) * np.sin(TAU * f * (1 + r.random() * .15) * np.arange(n) / SR); k = N(t0); x[k:k + n] += (y * .8 + th * .9) * g
    if kind == 0: hit(0, 82, 1, 2100); hit(.075 + r.random() * .02, 110, .42, 3200); x += bp(r.normal(size=len(t)), 2500, 7000) * np.exp(-t * 26) * .05 * r.random()
    if kind == 1: hit(0, 74, .8, 1300); hit(.07, 100, .35, 1800); s = bp(r.normal(size=len(t)), 700, 5200) * np.exp(-((t - .06) / .05) ** 2) * (r.random(len(t)) > .3); x += s * .5; [x.__setitem__(slice(k, k + N(.03)), x[k:k + N(.03)] + np.sin(TAU * np.linspace(700 + r.random() * 900, 1600 + r.random() * 900, N(.03)) * np.arange(N(.03)) / SR) * np.hanning(N(.03)) * .16 * r.random()) for k in r.integers(N(.05), N(.25), 4)]
    if kind == 2: m = modal([128 + i * 7, 311, 588, 1010, 1730], [.16, .12, .08, .05, .03], [.8, .7, .45, .25, .15], d); x[:len(m)] += m * .5; hit(0, 90, .7, 2600)
    if kind == 3: hit(0, 88, .42, 900); hit(.09, 95, .2, 700); q = N(.05); f = np.linspace(880 + 200 * r.random(), 1250, q); x[N(.1):N(.1) + q] += np.sin(TAU * np.cumsum(f) / SR) * np.hanning(q) * .05 * (r.random() > .55) # 간호화
    return x
def door(kind, op):
    d = {'swing': 1.5, 'slide': 1.3, 'steel': 2.0}[kind]; t = T(d); x = np.zeros(len(t)); s = 5 + op
    if kind == 'swing':
        f = 330 + 160 * slow(len(t), .3, -1, 1); p = np.cumsum(f) / SR; k = (np.sin(TAU * p) > .93).astype(float) * slow(len(t), .1, 0, 1); x += bp(k, 500, 3400) * 1.1 * np.sin(np.linspace(0, np.pi, len(t))); c = modal([240, 510, 1240], [.04, .03, .02], [1, .8, .5], .3); x[:len(c)] += c * (.7 if op else 0)
        if not op: c = clunk(105, .5); x[N(1.0):N(1.0) + len(c)] += c * .9
    if kind == 'slide': e = np.sin(np.linspace(0, np.pi, len(t))) ** .6; x += (lp(pink(len(t)), 500) * .4 + bp(noise(d), 900, 3000) * .08 * slow(len(t), .04, 0, 1)) * e; c = clunk(95, .5); i = N(1.02); x[i:i + len(c)] += c[:len(x) - i] * .6
    if kind == 'steel': e = np.sin(np.linspace(0, np.pi, len(t))) ** .8; x += scrape(d, 210, s)[:len(x)] * .32 * e + lp(pink(len(t)), 240) * .2 * e; c = clunk(58, 1.4); i = N(0 if op else 1.05); x[i:i + len(c)] += c[:len(x) - i] * (.6 if op else 1.3)
    return rev(x, HALL if kind == 'steel' else ROOM, .28).mean(1)
def rattle(): x = np.zeros(N(.8)); [x.__setitem__(slice(N(u), N(u) + N(.2)), x[N(u):N(u) + N(.2)] + modal([190 + 30 * i, 520, 1180, 2300], [.03, .03, .02, .01], [1, .8, .6, .4], .2) * g) for i, (u, g) in enumerate(((0, 1), (.11, .6), (.27, .9), (.36, .5)))]; return x
def ring(): # 옛날 전화벨 한 번
    d = 2.2; t = T(d); g = (np.sin(TAU * 21 * t) > 0).astype(float); k = np.maximum(0, np.diff(g, prepend=0)); k2 = np.maximum(0, -np.diff(g, prepend=0)); on = t < 1.05; b = lambda f: modal([f, f * 2.76, f * 5.4, f * 8.9], [.5, .3, .14, .07], [1, .5, .22, .1], 1.); x = sg.fftconvolve(k * on, b(1180))[:len(t)] + sg.fftconvolve(k2 * on, b(1420))[:len(t)] * .8; return x
def pickup(): x = np.zeros(N(.5)); a = modal([420, 1100, 2300], [.02, .015, .01], [1, .7, .5], .2); x[:len(a)] = a; x[N(.09):N(.09) + len(a)] += a * .6; return x
def statics(sec=6): n = N(sec); x = bp(pink(n), 500, 3000) * .2 * slow(n, .3, .4, 1); k = np.zeros(n); i = R.integers(0, n, 90); k[i] = R.random(90) ** 3; return x + bp(k, 700, 3200) * 2 + np.sin(TAU * 120 * np.arange(n) / SR) * .02
def dial(): t = T(3); return (np.sin(TAU * 350 * t) + np.sin(TAU * 440 * t)) * .25
def busy(): t = T(3); return (np.sin(TAU * 480 * t) + np.sin(TAU * 620 * t)) * .25 * ((t % 1) < .5)
def alarm(): # 환자 감시 장치 경보: 높은 세 음, 두 음
    x = np.zeros(N(2.2)); [x.__setitem__(slice(N(u), N(u) + N(.17)), sum(np.sin(TAU * f * h * T(.17)) * a for h, a in ((1, 1), (2, .4), (3, .35))) * np.minimum(1, np.minimum(T(.17), .17 - T(.17)) * 120) * .3) for u, f in ((0, 987.77), (.21, 987.77), (.42, 987.77), (.8, 987.77), (1.01, 987.77))]; return x
def beep(): t = T(.11); return (np.sin(TAU * 987.77 * t) + .3 * np.sin(TAU * 1975.5 * t)) * np.minimum(1, np.minimum(t, .11 - t) * 200) * .35
def pipe(i): return rev(modal([212 + 5 * i, 431, 655, 1104, 1690, 2510], [.5, .42, .3, .2, .1, .06], [1, .8, .65, .5, .3, .2], 1.6) * (1 + i * .05), HALL, .5).mean(1)
def knock(i): r = np.random.default_rng(i); x = modal([172 + 20 * r.random(), 350, 640, 1120], [.045, .035, .02, .012], [1.4, .9, .5, .3], .4); n = lp(r.normal(size=N(.02)), 2600) * np.exp(-T(.02) * 160); x[:len(n)] += n * .4; return x
def pound(): x = np.zeros(N(1.6)); [x.__setitem__(slice(N(u), N(u) + N(.6)), x[N(u):N(u) + N(.6)] + clunk(66, .6) * g) for u, g in ((0, 1), (.24, .85), (.47, 1.1), (.72, .9))]; return rev(x, ROOM, .35).mean(1)
def squeak(d=1.6): t = T(d); f = 1450 + 380 * np.sin(TAU * .95 * t) + 60 * np.sin(TAU * 13 * t); return (np.sin(TAU * np.cumsum(f) / SR) + .4 * np.sin(TAU * 2 * np.cumsum(f) / SR)) * np.maximum(0, np.sin(TAU * .95 * t)) ** 2 * .22 + lp(pink(len(t)), 300) * .16 * np.sin(np.linspace(0, np.pi, len(t)))
def crank(ok): 
    d = 4.2 if ok else 2.6; t = T(d); f = np.interp(t, [0, .3, 1.7, 2.4, d], [6, 11, 12, 20, 24.6] if ok else [6, 11, 10, 6, 1]); ph = np.cumsum(f) / SR; x = lp(noise(d), 1300) * np.exp(-(ph % 1) * 6) + np.sin(TAU * ph * 2) * .3 + np.sin(TAU * ph * 7) * .25 + bp(noise(d), 700, 2600) * np.exp(-((ph * 2) % 1) * 8) * .5; e = np.interp(t, [0, .1, d - .5, d], [0, 1, 1, 1 if ok else 0]); return np.tanh(x * e) * .8
def genoff(): d = 5; t = T(d); f = 24.6 * np.exp(-t * .55); ph = np.cumsum(f) / SR; return np.tanh(sum(np.sin(TAU * ph * h + h * h) / h ** .8 for h in range(1, 20)) * .5 + lp(noise(d), 1500) * np.exp(-(ph % 1) * 7)) * np.exp(-t * .5)
def valve(): return scrape(1.6, 340, 77) * .8 * np.sin(np.linspace(0, np.pi, N(1.6)))
def water(): n = N(1.4); x = bp(noise(1.4), 300, 3800) * slow(n, .08, 0, 1) ** 2 * np.sin(np.linspace(0, np.pi, n)); return x * .8
def paper(i): n = N(.55); r = np.random.default_rng(i); return bp(r.normal(size=n), 1800, 9500) * slow(n, .02, 0, 1) ** 3 * np.sin(np.linspace(0, np.pi, n)) * .9
def keys(): x = np.zeros(N(.9)); r = np.random.default_rng(4); [x.__setitem__(slice(k, k + N(.12)), x[k:k + N(.12)] + modal(2200 + r.random(4) * 5200, [.05] * 4, [1, .7, .6, .4], .12) * r.random() * .5) for k in r.integers(0, N(.7), 16)]; return x
def cans(): x = np.zeros(N(1.6)); r = np.random.default_rng(9); [x.__setitem__(slice(k, k + N(.3)), x[k:k + N(.3)] + modal(np.array([610, 1020, 1730, 2650, 3900]) * (.8 + r.random() * .5), [.08, .07, .05, .03, .02], [1, .8, .7, .5, .4], .3) * r.random()) for k in (r.random(18) ** 1.7 * N(1.2)).astype(int)]; return rev(x, HALL, .4).mean(1)
def tapein(): x = np.zeros(N(.9)); a = clunk(210, .3); x[:len(a)] += a * .5; x[N(.42):N(.42) + len(a)] += clunk(160, .3) * .7; return x
def hiss(sec=8): n = N(sec); return hp(noise(sec), 2500, 1) * .06 + lp(brown(n), 90) * .05 + np.sin(TAU * 60 * np.arange(n) / SR) * .02
def drawer(): d = 2.; n = N(d); x = lp(pink(n), 700) * .5 * np.sin(np.linspace(0, np.pi, n)) + scrape(d, 150, 5) * .2; c = clunk(80, .4); x[-len(c) - 1:-1] += c * .8; return rev(x, HALL, .3).mean(1)
def heart(): x = np.zeros(N(.85)); [x.__setitem__(slice(N(u), N(u) + N(.35)), x[N(u):N(u) + N(.35)] + np.exp(-T(.35) * 15) * np.sin(TAU * np.cumsum(44 + 34 * np.exp(-T(.35) * 30)) / SR) * g) for u, g in ((0, 1), (.26, .7))]; return x
def breath(sec=9): # 겁먹은 숨
    n = N(sec); x = np.zeros(n); u = .1; r = np.random.default_rng(12)
    while u < sec - 1.6:
        for d, a, b, g in ((.52, 900, 4800, .55), (.72, 450, 2700, .8)): d *= .9 + r.random() * .2; m = N(d); q = r.normal(size=m); e = np.sin(np.linspace(0, np.pi, m)) ** .8 * (1 + .25 * np.sin(np.linspace(0, 60, m))); y = (bp(q, a, a * 1.8) + bp(q, b * .5, b) * .5) * e * g; i = N(u); x[i:i + m] += y; u += d + .08
        u += .12 + r.random() * .15
    return x * .5
def glott(f, n, tilt=1.): ph = np.cumsum(f) / SR; k = ph % 1; g = np.where(k < .6, .5 * (1 - np.cos(np.pi * k / .42)) * (k < .42) + np.where(k >= .42, np.cos(np.pi * (k - .42) / .36), 0) * (k < .6), 0); return np.diff(g, prepend=0) * 14
def form(x, F, Bw): 
    y = x
    for f, b in zip(F, Bw): r = np.exp(-np.pi * b / SR); a = [1, -2 * r * np.cos(TAU * f / SR), r * r]; y = sg.lfilter([sum(a)], a, y)
    return y
def hum_f(): # 여자의 허밍: 주제곡을 코로
    q = .92; o = np.zeros(N(27)); u = .3
    for b, (a, c) in enumerate(MEL[:8]):
        for m, d in ((a, 2 * q if c else 3 * q), (c, q)):
            if m is None: continue
            n = N(d * .97); t = np.arange(n) / SR; f = mf(m - 12) * (1 + .009 * np.sin(TAU * 5.1 * t) * np.minimum(1, t / .6)) * (1 - .04 * np.exp(-t * 16)) * (1 + .004 * slow(n, .2, -1, 1)); s = glott(f, n) + R.normal(size=n) * .02; y = form(s, (270, 1050, 2500), (60, 160, 220)); y /= np.abs(y).max() + 1e-9; i = N(u); o[i:i + n] += y * adsr(n, .09, .14) * (.8 + .2 * R.random()); u += d
        if b % 4 == 3: u += .5
    return rev(o * .8, HALL, .5).mean(1)
def sob(): # 울음을 삼키는 소리
    o = np.zeros(N(9)); r = np.random.default_rng(21); u = .3
    for ph in range(3):
        for i in range(r.integers(3, 6)): d = .13 + r.random() * .12; n = N(d); f = np.linspace(330 + r.random() * 60, 270, n); y = form(glott(f, n) * .6 + r.normal(size=n) * .25, (520, 1350, 2800), (120, 200, 260)); y /= np.abs(y).max(); k = N(u); o[k:k + n] += y * adsr(n, .02, .08) * (.7 - i * .09); u += d + .06 + r.random() * .05
        d = .9 + r.random() * .3; n = N(d); y = bp(r.normal(size=n), 900, 5200) * np.sin(np.linspace(0, np.pi, n)) ** 1.5 * (1 + .5 * (np.sin(np.linspace(0, 80, n)) > 0)); k = N(u + .25); o[k:k + n] += y[:len(o) - k] * .22; u += d + .9 + r.random() * .5
    return o * .7
def thunder(i): d = 9; n = N(d); r = np.random.default_rng(60 + i); t = T(d); x = lp(brown(n), 260) * np.interp(t, [0, .05 + i * .3, .6 + i * .5, 3, d], [0, 1, .7, .35, 0]) * slow(n, .16, .25, 1); x += bp(noise(d), 200, 2400) * np.exp(-((t - .12 - i * .2) / .16) ** 2) * (.5 if i == 0 else .05); return rev(x * .7, BIG, .4)[:n + SR]
def sting(i):
    m = Mix(9)
    if i == 0: m.add(0, clunk(41, 3), .9); m.add(0, bow(mf(47), 5, .04, 4, 9, .004, 900, .2), .5); m.add(0, bow(mf(48), 5, .06, 4, 9, .004, 900, .2), .45); m.add(.05, scrape(4, 900, 3), .1)
    if i == 1: m.add(0, swell(2.6, mf(47)), .7); m.add(2.55, clunk(38, 3), 1.); m.add(2.55, bow(mf(77), 4, .02, 3.6, 8, .01, 5200, .35, gl=-.02), .2)
    if i == 2: [m.add(j * .06, bow(mf(k), 6.5, 1.8, 4, 6, .005, 1500, .12), .17, j * .25 - .6) for j, k in enumerate((59, 60, 65, 66, 71, 77))]
    if i == 3: m.add(0, bow(B1, 7, .8, 5, 9, .002, 380, .1), .8); m.add(0, choir(mf(71), 7, 2.4, 4, breath=.2), .2)
    return rev(m.b, BIG, .6)[:N(9)]
def news(): return rev(np.concatenate([paper(3), paper(8), paper(5)[:N(.3)]]), ROOM, .3).mean(1)
def crowd(sec=12): n = N(sec); x = np.zeros(n); r = np.random.default_rng(2); [x.__setitem__(slice(k, k + m), x[k:k + m] + bp(r.normal(size=m) * .3 + glott(np.full(m, 100 + r.random() * 130), m), 300 + r.random() * 300, 900 + r.random() * 1500) * np.hanning(m) * r.random()) for k, m in ((int(r.integers(0, n - N(.4))), int(r.integers(N(.1), N(.35)))) for _ in range(int(sec * 34)))]; return rev(x, ROOM, .5).mean(1)[:n]
def shutter(): x = np.zeros(N(.25)); a = modal([1900, 3400, 5200], [.008, .006, .004], [1, .8, .6], .08); x[:len(a)] += a; x[N(.06):N(.06) + len(a)] += a * .7; return x
def heli(sec=16): n = N(sec); t = np.arange(n) / SR; k = (t * 11.2) % 1; x = lp(noise(sec), 500) * np.exp(-k * 5) + np.sin(TAU * 34 * t) * np.exp(-k * 4) * .8 + bp(noise(sec), 800, 2500) * .08; return x * np.linspace(.15, 1, n) * .7
def pen(): n = N(1.9); t = np.arange(n) / SR; return bp(noise(1.9), 1500, 6500) * np.abs(np.sin(TAU * 3.1 * t + 2 * np.sin(TAU * 1.3 * t))) ** 1.5 * (np.sin(TAU * .8 * t + 1) > -.6) * .5
def drip(i): f = 900 + 420 * i; t = T(.5); x = np.sin(TAU * np.cumsum(f * (1 + .7 * np.exp(-t * 60) - .2 * t)) / SR) * np.exp(-t * 26); return rev(x, HALL, .7).mean(1)
def match(): n = N(1.2); t = np.arange(n) / SR; return hp(noise(1.2), 2200) * (np.exp(-((t - .12) / .06) ** 2) * .8 + np.exp(-np.maximum(0, t - .18) * 4) * (t > .18) * .35)
def whisper(): n = N(4); return sum(bp(R.normal(size=n), f, f * 1.5) * slow(n, .09, 0, 1) ** 2 * g for f, g in ((700, .5), (1500, .8), (3200, .5), (5200, .25))) * np.sin(np.linspace(0, np.pi, n)) * .5
def creak(i): return rev(scrape(2.4, 120 + 60 * i, 31 + i) * .7 * np.sin(np.linspace(0, np.pi, N(2.4))), HALL, .6).mean(1)
def off(): t = T(1.6); return np.sin(TAU * np.cumsum(120 * np.exp(-t * 2.6)) / SR) * np.exp(-t * 2.2) * .7 + (lambda c: np.r_[c, np.zeros(len(t) - len(c))])(clunk(64, 1.2)) * .7
def tubeon(): x = np.zeros(N(1.1)); r = np.random.default_rng(8); [x.__setitem__(slice(k, k + N(.05)), x[k:k + N(.05)] + modal([2600, 4100, 6000], [.006, .005, .004], [1, .8, .5], .05) * r.random()) for k in r.integers(0, N(.8), 9)]; return x + a_hum(1.1) * np.linspace(0, .5, N(1.1))
S = dict(m_box=(m_box, 1), m_broken=(m_broken, 1), m_piano=(m_piano, 1), m_end=(m_end, 1), m_d1=(lambda: drone(1), 1), m_d2=(lambda: drone(2), 1), m_d3=(lambda: drone(3), 1), m_d4=(lambda: drone(4), 1), m_tension=(m_tension, 1), m_chase=(m_chase, 1), m_dawn=(m_dawn, 1), m_safe=(m_safe, 1), a_rain=(a_rain, 1), a_wind=(a_wind, 1), a_gen=(a_gen, 0), a_pump=(a_pump, 0), a_hum=(a_hum, 0), a_flat=(a_flat, 0), a_sea=(a_sea, 1), a_static=(statics, 0), a_hiss=(hiss, 0), a_heli=(heli, 0), a_crowd=(crowd, 0),
    vent=(vent, 0), ventoff=(ventoff, 0), lever=(lever, 0), clunk=(clunk, 0), rattle=(rattle, 0), ring=(ring, 0), pickup=(pickup, 0), dial=(dial, 0), busy=(busy, 0), alarm=(alarm, 0), beep=(beep, 0), pound=(pound, 0), squeak=(squeak, 0), crank0=(lambda: crank(0), 0), crank1=(lambda: crank(1), 0), genoff=(genoff, 0), valve=(valve, 0), water=(water, 0), keys=(keys, 0), cans=(cans, 0), tape=(tapein, 0), drawer=(drawer, 0), heart=(heart, 0), breath=(breath, 0), hum=(hum_f, 0), sob=(sob, 0), news=(news, 0), shutter=(shutter, 0), pen=(pen, 0), match=(match, 0), whisper=(whisper, 0), off=(off, 0), tubeon=(tubeon, 0), click=(pickup, 0),
    **{f'step{k}{i}': ((lambda k=k, i=i: step(k, i)), 0) for k in range(4) for i in range(4)}, **{f'{k}{o}': ((lambda k=k, o=o: door(k, o)), 0) for k in ('swing', 'slide', 'steel') for o in (0, 1)}, **{f'pipe{i}': ((lambda i=i: pipe(i)), 0) for i in range(3)}, **{f'knock{i}': ((lambda i=i: knock(i)), 0) for i in range(3)}, **{f'paper{i}': ((lambda i=i: paper(i)), 0) for i in range(2)}, **{f'thunder{i}': ((lambda i=i: thunder(i)), 1) for i in range(3)}, **{f'sting{i}': ((lambda i=i: sting(i)), 1) for i in range(4)}, **{f'drip{i}': ((lambda i=i: drip(i)), 0) for i in range(3)}, **{f'creak{i}': ((lambda i=i: creak(i)), 0) for i in range(3)})
def main():
    global R
    tmp = sys.argv[1]; only = sys.argv[2:]
    for k, (f, st) in S.items():
        if only and not any(k.startswith(o) for o in only): continue
        R = np.random.default_rng(zlib.crc32(k.encode())); x = np.asarray(f(), float); x = x if st else (x.mean(1) if x.ndim == 2 else x); x = x if st == 0 or x.ndim == 2 else np.c_[x, x]; assert np.isfinite(x).all(), k; pk = np.abs(x).max(); g = (.8 if k[1] == '_' else .9) / (pk + 1e-9); x = x * g; e = N(.004); ed = np.linspace(0, 1, e); x[:e] = (x[:e].T * ed).T; x[-e:] = (x[-e:].T * ed[::-1]).T
        wavfile.write(f'{tmp}/{k}.wav', SR, (x * 32767).astype('i2')); br = '112k' if st and k[:2] == 'm_' else '96k' if st else '64k'; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{tmp}/{k}.wav', '-ac', '2' if st else '1', '-b:a', br, f'{OUT}/{k}.mp3'], check=True)
        rms = np.sqrt((x ** 2).mean()); sp = np.abs(np.fft.rfft((x if x.ndim == 1 else x.mean(1))[:SR * 20])) ** 2; fr = np.fft.rfftfreq(min(len(x), SR * 20), 1 / SR); print(f'{k:10s} {len(x) / SR:6.1f}s rms {20 * np.log10(rms + 1e-9):6.1f}dB 중심 {(sp * fr).sum() / sp.sum():6.0f}Hz', flush=True)
if __name__ == '__main__': main()
