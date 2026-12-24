"""병원 벽·바닥·천장 텍스처를 만든다. 전부 이어 붙는 무늬이고, 헌 것(old)과 새것(new)이 짝이다.
색은 *_c.jpg, 노멀 xy + 거칠기는 *_n.jpg"""
import numpy as np, sys, os
from concurrent.futures import ProcessPoolExecutor
from PIL import Image
from scipy.ndimage import gaussian_filter as G, distance_transform_edt as edt
from scipy.spatial import cKDTree
OUT = sys.argv[1] if len(sys.argv) > 1 else '../../public/hospital/tex'
def blur(a, s): return G(a, s, mode='wrap')
def fbm(h, w, beta, seed, lo=1, sx=1, sy=1):
    """주파수 공간에서 만든 이어지는 노이즈, 0~1로 순위 정규화에 가깝게"""
    r = np.random.default_rng(seed); fy = np.fft.fftfreq(h) * h * sy; fx = np.fft.rfftfreq(w) * w / sx * (h / w)
    k = np.hypot(fy[:, None], fx[None]); a = np.where(k < lo, 0, np.maximum(k, 1e-6) ** (-beta))
    f = a * np.exp(2j * np.pi * r.random(k.shape)); n = np.fft.irfft2(f, (h, w)); n = (n - n.mean()) / n.std()
    return np.clip(.5 + n * .2, 0, 1)
def st(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def cells(h, w, n, seed, k=2):
    r = np.random.default_rng(seed); p = r.random((n, 2)) * [h, w]
    q = np.concatenate([p + [i * h, j * w] for i in (-1, 0, 1) for j in (-1, 0, 1)]); idx = np.tile(np.arange(n), 9)
    y, x = np.mgrid[0:h, 0:w]; d, i = cKDTree(q).query(np.stack([y.ravel(), x.ravel()], 1), k=k, workers=1)
    return d.reshape(h, w, k), idx[i].reshape(h, w, k)
def cracks(h, w, n, seed, width=1.6, warp=26):
    a, b = fbm(h, w, 1.6, seed + 1, 3), fbm(h, w, 1.6, seed + 2, 3); d, _ = cells(h, w, n, seed); e = d[..., 1] - d[..., 0]
    y, x = np.mgrid[0:h, 0:w]; e = e[((y + (a - .5) * warp * 4) % h).astype(int), ((x + (b - .5) * warp * 4) % w).astype(int)]
    return 1 - st(0, width, blur(e, .6))
def mix(a, b, t): t = t[..., None] if t.ndim == 2 else t; return a * (1 - t) + b * t
def col(*c): return np.array(c, float) / 255
def flat(h, w, c): return np.broadcast_to(c, (h, w, 3)).copy()
def save(name, c, H, R, px=1.0):
    """H: 높이(픽셀 단위), R: 거칠기"""
    gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * .5 * px; gy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * .5 * px
    n = np.stack([-gx, gy, np.ones_like(H)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    Image.fromarray((np.clip(c, 0, 1) * 255 + .5).astype('u1')).save(f'{OUT}/{name}_c.jpg', quality=88)
    m = np.stack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, np.clip(R, .02, 1)], -1)
    Image.fromarray((m * 255 + .5).astype('u1')).save(f'{OUT}/{name}_n.jpg', quality=78, subsampling=0)
W2, H2 = 2048, 1024
def up(): return (1 - np.arange(H2) / H2)[:, None] * 2.9  # 바닥에서 높이(m)
CREAM, GREEN, LINE = col(222, 219, 205), col(150, 178, 160), col(74, 104, 92)
def paint(old):
    h, w = H2, W2; y = up() * np.ones((1, w)); f1 = fbm(h, w, 1.1, 1, 4); f2 = fbm(h, w, 1.7, 2, 2); fine = fbm(h, w, .35, 3, 60)
    low = 1 - st(1.195, 1.2, y); line = st(1.18, 1.185, y) * (1 - st(1.235, 1.24, y))
    c = mix(flat(h, w, CREAM), GREEN, low); c = mix(c, LINE, line); roll = fbm(h, w, .6, 4, 40)
    Hh = (roll - .5) * 1.2 + (fine - .5) * .5; R = .72 - low * .3
    c *= (1 + (f2 - .5) * .06)[..., None]
    base = 1 - st(.1, .105, y); c = mix(c, col(66, 72, 70), base); Hh += base * 3; R = R * (1 - base) + base * .4
    if not old: return save('paint_new', c, Hh * .5, R + (f1 - .5) * .12)
    # 물이 흐른 자국, 누렇게 바램
    c = mix(c, c * col(214, 196, 160) * 1.05, st(.35, .75, f2) * .8)
    drip = fbm(h, w, 1.0, 5, 3, sx=1, sy=14); drip2 = fbm(h, w, .8, 6, 10, sy=22); top = st(.9, 2.9, y)
    d = st(.52, .72, drip) * st(.35, .6, drip2) * (.25 + top * .75); c = mix(c, col(112, 88, 58), d * .62)
    # 벗겨진 칠: 물이 닿는 위와 아래에 많다
    edge = .30 * st(2.0, 2.9, y) + .26 * (1 - st(.1, .9, y)); m = fbm(h, w, 1.35, 7, 3) + (f1 - .5) * .45 + edge * .42
    peel = st(.665, .672, blur(m, .8)); dist = edt(np.tile(peel < .5, (1, 1))); lip = np.exp(-dist / 5) * (1 - peel)
    pl = flat(h, w, col(150, 140, 124)); pl = mix(pl, col(96, 84, 70), st(.3, .7, fbm(h, w, 1.2, 8, 5))); pl *= (.86 + fine * .28)[..., None]
    under = st(.80, .81, blur(m, 1.2)); brick = flat(h, w, col(98, 82, 72)) * (.7 + fbm(h, w, .8, 9, 12) * .5)[..., None]; pl = mix(pl, brick, under * .8)
    sh = np.roll(np.roll(1 - peel, 5, 0), 3, 1); pl *= (1 - blur(sh * peel, 3) * .55)[..., None]
    c = mix(c * (1 + lip * .22)[..., None], pl, peel); Hh = Hh * (1 - peel) + (1 - peel) * 5 + lip * 5 - under * 4 + peel * (fbm(h, w, .8, 10, 20) - .5) * 5
    # 금, 곰팡이, 때
    k = cracks(h, w, 26, 11, 2.2) * st(.42, .6, fbm(h, w, 1.5, 12, 2)); c *= (1 - k * .75)[..., None]; Hh -= k * 5
    mold = st(.5, .8, fbm(h, w, 1.0, 13, 5) + .42 * (1 - st(.05, .75, y)) + .3 * st(2.35, 2.9, y) - .12); spots = st(.55, .75, fbm(h, w, .55, 14, 30)); mo = mold * (.35 + .65 * spots)
    c = mix(c, col(34, 36, 28), mo * .78); c *= (.8 + .2 * st(0, .5, y))[..., None] * (.9 + fine * .2)[..., None]
    save('paint_old', c * .93, Hh, np.clip(R + .16 + peel * .25 + mo * .1 - d * .25, 0, 1))
def tiles(h, w, ny, nx, g):
    y, x = np.mgrid[0:h, 0:w]; ty, tx = y * ny / h, x * nx / w; fy, fx = ty % 1, tx % 1
    e = np.minimum(np.minimum(fy, 1 - fy) * h / ny, np.minimum(fx, 1 - fx) * w / nx); return st(g, g + 2.2, e), ty.astype(int), tx.astype(int), e
def walltile(old):
    h, w = H2, W2; nx, ny = 38, 19; t, iy, ix, e = tiles(h, w, ny, nx, 1.2); r = np.random.default_rng(21); y = up() * np.ones((1, w))
    v = r.random((ny, nx))[iy, ix]; fine = fbm(h, w, .4, 22, 60); tilt = (r.random((ny, nx, 2)) - .5)[iy, ix]
    yy, xx = np.mgrid[0:h, 0:w]; Hh = t * 3.2 + (tilt[..., 0] * (yy % (h / ny)) + tilt[..., 1] * (xx % (w / nx))) * .028
    c = flat(h, w, col(214, 224, 220)) * (.95 + v * .07)[..., None]; band = (iy == 10); c = mix(c, col(96, 142, 134), band * 1.0)
    gr = flat(h, w, col(176, 178, 172)); R = .16 + (1 - t) * .6
    if not old: return save('tile_new', mix(gr, c, t), Hh, R + fine * .05)
    gone = (r.random((ny, nx)) + (fbm(ny, nx, 1.2, 23, 1) - .5) * 2.4 > 1.22)[iy, ix]; chip = st(.62, .66, fbm(h, w, .9, 24, 8) + (1 - st(0, 9, e)) * .16)
    m = np.maximum(gone * t, chip * t); pl = flat(h, w, col(120, 112, 100)) * (.7 + fbm(h, w, .8, 25, 10) * .5)[..., None]
    c = mix(c, c * col(205, 190, 150), st(.35, .7, fbm(h, w, 1.5, 26, 2))); gr *= .42; c = mix(gr, c, t); c = mix(c, pl, m)
    k = cracks(h, w, 60, 27, 1.6, 10) * st(.5, .62, fbm(h, w, 1.4, 28, 2)) * (1 - m); c *= (1 - k * .7)[..., None]
    drip = st(.5, .7, fbm(h, w, 1.0, 29, 4, sy=16)) * st(.4, .7, fbm(h, w, 1.3, 30, 2)); c = mix(c, col(104, 62, 32), drip * .6)
    mo = st(.5, .85, fbm(h, w, .9, 31, 6) + (1 - st(0, 1.0, y)) * .3); c = mix(c, col(34, 32, 26), mo * .7)
    save('tile_old', c * .93, Hh * (1 - m) - m * 3 - k * 2, R + m * .7 + mo * .35 + drip * .3 + fine * .15)
def conc():
    h, w = H2, W2; f = fbm(h, w, 1.3, 41, 2); g = fbm(h, w, .7, 42, 20); y = up() * np.ones((1, w)); xx = np.arange(w)[None] / w * 5.8 * np.ones((h, 1))
    c = flat(h, w, col(122, 120, 114)) * (.72 + f * .4 + (g - .5) * .3)[..., None]; e = np.minimum(np.abs((xx % 1.45) - .02), np.abs((y % 1.45) - .02)); seam = 1 - st(.004, .016, e)
    hd = np.hypot((xx % 1.45) - .72, (y % .725) - .36); hole = 1 - st(.018, .024, hd); pit = st(.7, .74, fbm(h, w, .6, 43, 40))
    k = cracks(h, w, 18, 44, 1.8) * st(.45, .6, fbm(h, w, 1.5, 45, 2)); c *= (1 - seam * .35 - hole * .55 - pit * .3 - k * .6)[..., None]
    drip = st(.5, .74, fbm(h, w, 1.0, 46, 3, sy=14)) * (.3 + .7 * st(1, 2.9, y)); c = mix(c, col(58, 50, 40), drip * .62)
    rust = st(.62, .8, fbm(h, w, 1.0, 47, 4, sy=8)); c = mix(c, col(110, 66, 38), rust * .4); wet = 1 - st(.25, .7, y + (f - .5) * .8); c *= (1 - wet * .45)[..., None]
    mo = wet * st(.4, .7, fbm(h, w, .7, 48, 14)); c = mix(c, col(30, 36, 26), mo * .5)
    save('conc_old', c, (f - .5) * 6 + (g - .5) * 2 - seam * 4 - hole * 8 - pit * 3 - k * 4, .86 - wet * .45 - drip * .2)
def terrazzo(old):
    n = 1024; r = np.random.default_rng(51); base = flat(n, n, col(196, 190, 176)); pal = np.array([[92, 92, 88], [226, 220, 206], [150, 138, 118], [70, 82, 76], [186, 172, 148], [128, 150, 138]]) / 255
    c = base; H = np.zeros((n, n))
    for sc, (cnt, rad) in enumerate([(5200, 5.6), (15000, 3.0)]):
        d, i = cells(n, n, cnt, 52 + sc); rr = r.random(cnt)[i[..., 0]] * rad + rad * .35; chip = 1 - st(-.7, .7, d[..., 0] - rr * (d[..., 1] / (d[..., 0] + d[..., 1])) * 1.5)
        pc = pal[r.integers(0, len(pal), cnt)][i[..., 0]]; c = mix(c, pc, chip)
    y, x = np.mgrid[0:n, 0:n] / n * 2.4; e = np.minimum(np.abs((x % 1.2) - .003), np.abs((y % 1.2) - .003)); br = 1 - st(.0025, .0045, e); c = mix(c, col(150, 124, 70), br)
    f = fbm(n, n, 1.4, 55, 1); R = .2 + (f - .5) * .14
    if not old: return save('floor_new', c * .96, br * .4, R)
    g = fbm(n, n, .7, 56, 16); dirt = st(.25, .7, fbm(n, n, 1.2, 57, 2)); c = mix(c * .8, col(74, 66, 54), dirt * .66 + .16)
    k = cracks(n, n, 9, 58, 2.4, 30); c *= (1 - k * .8)[..., None]; stain = fbm(n, n, 1.5, 59, 2); ring = st(.03, 0, np.abs(stain - .6)) * .5; c = mix(c, col(52, 42, 30), ring + st(.6, .64, stain) * .28)
    grit = st(.66, .72, fbm(n, n, .3, 60, 80)); c = mix(c, col(120, 112, 98) * (.6 + g * .6)[..., None], grit * .6)
    wet = st(.62, .7, fbm(n, n, 1.6, 61, 1)); save('floor_old', c * (1 - wet * .4)[..., None], (g - .5) * 1.6 - k * 5 + grit * 2.0, np.clip(.62 + dirt * .25 + grit * .2 - wet * .55, .06, 1))
def smalltile(old):
    n = 1024; t, iy, ix, e = tiles(n, n, 24, 24, 1.0); r = np.random.default_rng(71); v = r.random((24, 24))[iy, ix]; c = flat(n, n, col(168, 190, 190)) * (.9 + v * .16)[..., None]
    dk = (r.random((24, 24)) > .86)[iy, ix]; c = mix(c, col(98, 128, 132), dk * 1.); gr = flat(n, n, col(146, 148, 142)); R = .22 + (1 - t) * .5
    if not old: return save('mosaic_new', mix(gr, c, t), t * 1.8, R)
    gone = (r.random((24, 24)) + (fbm(24, 24, 1.2, 73, 1) - .5) * 2 > 1.22)[iy, ix] * t; c = mix(gr * .4, c * .82, t); c = mix(c, col(90, 84, 74), gone)
    d = st(.3, .75, fbm(n, n, 1.2, 74, 2)); c = mix(c, col(58, 50, 40), d * .62); rust = st(.62, .8, fbm(n, n, 1.4, 75, 2)); c = mix(c, col(96, 52, 26), rust * .5); g = fbm(n, n, .6, 76, 20)
    wet = st(.58, .68, fbm(n, n, 1.6, 77, 1)); save('mosaic_old', c * (.85 + g * .3)[..., None], t * 1.8 * (1 - gone) - gone * 2 + (g - .5), np.clip(R + d * .4 + gone * .3 - wet * .35, .06, 1))
def concfloor():
    n = 1024; f = fbm(n, n, 1.3, 81, 1); g = fbm(n, n, .6, 82, 24); c = flat(n, n, col(104, 100, 92)) * (.66 + f * .45 + (g - .5) * .35)[..., None]
    k = cracks(n, n, 8, 83, 2.6, 30); c *= (1 - k * .75)[..., None]; oil = st(.6, .72, fbm(n, n, 1.5, 84, 1)); c *= (1 - oil * .55)[..., None]; rust = st(.6, .8, fbm(n, n, 1.1, 85, 3)); c = mix(c, col(98, 60, 36), rust * .4)
    save('cfloor_old', c, (f - .5) * 6 + (g - .5) * 3 - k * 6, np.clip(.8 - oil * .55 + (g - .5) * .2, .06, 1))
def ceil(old):
    n = 1024; y, x = np.mgrid[0:n, 0:n]; s = n / 4; fx, fy = x % s, y % s; e = np.minimum(np.minimum(fx, s - fx), np.minimum(fy, s - fy)); bar = 1 - st(4.5, 5.5, e); r = np.random.default_rng(91)
    pit = st(.64, .7, fbm(n, n, .35, 92, 70)); c = flat(n, n, col(214, 212, 204)); c *= (1 - pit * .28)[..., None]; c = mix(c, col(226, 226, 222), bar); Hh = bar * 5 - pit * 2.4; R = .92 - bar * .5
    if not old: return save('ceil_new', c, Hh, R)
    v = r.random((4, 4))[(y // s).astype(int), (x // s).astype(int)]; f = fbm(n, n, 1.5, 93, 1); c *= (.72 + v * .16)[..., None]; stn = st(.5, .72, f); ring = st(.035, 0, np.abs(f - .56)); c = mix(c, col(120, 88, 48), stn * .55 + ring * .4)
    mo = st(.56, .8, fbm(n, n, .9, 94, 6) * .6 + f * .4); c = mix(c, col(36, 34, 26), mo * .85); c = mix(c, col(92, 60, 36), bar * st(.4, .7, fbm(n, n, 1, 95, 6)) * .8); sag = fbm(n, n, 1.6, 96, 4)
    save('ceil_old', c, Hh + (sag - .5) * 14 * (1 - bar), R)
def grunge():
    n = 512; a = fbm(n, n, 1.25, 101, 2); b = np.zeros((n, n)); r = np.random.default_rng(102)
    from PIL import ImageDraw; im = Image.new('L', (n * 2, n * 2)); d = ImageDraw.Draw(im)
    for _ in range(260):
        x, y = r.random(2) * n * 2; t = r.normal(0, .5) + (np.pi / 2 if r.random() < .25 else 0); l = r.exponential(70); d.line([x, y, x + np.cos(t) * l, y + np.sin(t) * l], fill=int(r.integers(60, 230)))
    b = np.asarray(im.resize((n, n), 1), float) / 255; c = fbm(n, n, .5, 103, 16)
    Image.fromarray((np.stack([a, b, c], -1) * 255).astype('u1')).save(f'{OUT}/grunge.jpg', quality=88, subsampling=0)
    m = fbm(n, n, 1.35, 104, 1) * .8 + fbm(n, n, .8, 105, 8) * .2; o = np.argsort(np.argsort(m.ravel())).reshape(n, n) / n / n
    Image.fromarray((o * 255).astype('u1')).save(f'{OUT}/mask.jpg', quality=88)
    # 손전등 무늬
    y, x = (np.mgrid[0:n, 0:n] - n / 2 + .5) / (n / 2); q = np.hypot(x, y); v = np.exp(-(q / .26) ** 2) * .62 + st(.86, .5, q) * .34 + np.exp(-((q - .63) / .05) ** 2) * .07 + np.exp(-((q - .34) / .04) ** 2) * .06
    v *= 1 + (fbm(n, n, 1.2, 106, 2) - .5) * .22; v *= st(.98, .8, q); Image.fromarray((np.clip(np.stack([v, v * .985, v * .95], -1), 0, 1) * 255).astype('u1')).save(f'{OUT}/cookie.jpg', quality=92)
JOBS = [(paint, 1), (paint, 0), (walltile, 1), (walltile, 0), (conc,), (terrazzo, 1), (terrazzo, 0), (smalltile, 1), (smalltile, 0), (concfloor,), (ceil, 1), (ceil, 0), (grunge,)]
def go(j): j[0](*j[1:])
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    with ProcessPoolExecutor(4) as p: list(p.map(go, JOBS))
