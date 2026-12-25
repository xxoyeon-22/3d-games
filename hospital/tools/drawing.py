"""크레용 그림 한 장을 그린다. drawing.py → public/hospital/draw.webp"""
import numpy as np
from PIL import Image, ImageFilter
rg = np.random.default_rng(11); W, H = 640, 460
A = np.full((H, W, 3), (233, 226, 206), float)
grain = np.asarray(Image.fromarray((rg.random((H, W)) * 255).astype('u1')).filter(ImageFilter.GaussianBlur(.8)), float); grain = (grain - grain.min()) / np.ptp(grain)
def line(pts, col, w=7, press=.6):
    """종이 결을 따라 끊기는 굵은 선"""
    pts = np.array(pts, float); q = []
    for a, b in zip(pts, pts[1:]): n = max(2, int(np.hypot(*(b - a)) / 2)); q += [a + (b - a) * t for t in np.linspace(0, 1, n)]
    q = np.array(q); q += np.cumsum(rg.normal(0, .35, q.shape), 0) * .5 + rg.normal(0, .5, q.shape)
    for x, y in q:
        x0, x1, y0, y1 = int(max(0, x - w)), int(min(W, x + w + 1)), int(max(0, y - w)), int(min(H, y + w + 1))
        if x1 <= x0 or y1 <= y0: continue
        Y, X = np.mgrid[y0:y1, x0:x1]; d = np.hypot(X - x, Y - y) / w; k = np.clip(1.25 - d * 1.2, 0, 1) * (grain[y0:y1, x0:x1] < press) * .55; A[y0:y1, x0:x1] += (np.array(col) - A[y0:y1, x0:x1]) * k[..., None]
def fill(poly, col, step=9, w=6, ang=.5, press=.55):
    """삐뚤빼뚤 칠한다"""
    P = np.array(poly, float); c, s = np.cos(ang), np.sin(ang); R = P @ np.array([[c, -s], [s, c]]); flip = 0
    for y in np.arange(R[:, 1].min(), R[:, 1].max(), step):
        xs = []
        for (x0, y0), (x1, y1) in zip(R, np.roll(R, -1, 0)):
            if (y0 <= y) != (y1 <= y): xs.append(x0 + (y - y0) / (y1 - y0) * (x1 - x0))
        xs.sort()
        for a, b in zip(xs[::2], xs[1::2]): a += rg.normal(-2, 4); b += rg.normal(2, 4); q = np.array([[a, y], [b, y + step * .6]][::-1 if flip else 1]) @ np.array([[c, s], [-s, c]]); line(q, col, w, press); flip ^= 1
K, Y, B, R, BR, G = (28, 28, 34), (244, 200, 40), (60, 88, 150), (200, 34, 30), (112, 70, 38), (70, 120, 96)
# 복도 바닥과 벽, 침대
line([(14, 392), (200, 386), (430, 394), (626, 388)], G, 5); fill([(16, 396), (626, 392), (626, 446), (16, 446)], (150, 168, 160), 15, 5, .06, .4)
line([(26, 384), (26, 290), (34, 384)], B, 5); line([(26, 338), (150, 338), (150, 384)], B, 5); fill([(34, 316), (62, 316), (62, 336), (34, 336)], (250, 250, 250), 7, 5); line([(48, 300), (58, 304), (60, 314), (48, 320), (40, 312), (48, 300)], BR, 3); fill([(66, 322), (146, 322), (146, 338), (66, 338)], (120, 160, 210), 7, 5)
# 손전등 빛
fill([(300, 232), (96, 60), (22, 250)], Y, 13, 7, -.25, .45); line([(300, 230), (90, 56)], Y, 6, .7); line([(300, 236), (20, 256)], Y, 6, .7)
# 까만 사람
hd = [(430 + 44 * np.cos(t), 92 + 46 * np.sin(t)) for t in np.linspace(0, 6.6, 26)]; fill(hd, K, 6, 7, .8, .8); line(hd, K, 6, .8)
bd = [(384, 142), (478, 140), (494, 290), (370, 292)]; fill(bd, K, 7, 8, .4, .8); line(bd + bd[:1], K, 6, .85)
line([(388, 160), (340, 206), (312, 230)], K, 12, .85); line([(476, 160), (520, 220), (524, 280)], K, 12, .85); fill([(400, 290), (426, 290), (420, 392), (396, 392)], K, 7, 8, .3, .8); fill([(446, 290), (474, 290), (478, 392), (452, 392)], K, 7, 8, .3, .8)
fill([(290, 222), (322, 214), (326, 238), (294, 246)], (90, 90, 96), 6, 5, .2, .8)
# 신발: 왼쪽 끈만 빨갛다
for x, c in ((398, (240, 236, 224)), (454, R)):
    s = [(x - 34, 414), (x - 20, 394), (x + 24, 390), (x + 28, 416)]; fill(s, BR, 5, 6, .1, .9); line(s + s[:1], (70, 40, 22), 3, .9)
    for i in range(3): line([(x - 16 + i * 11, 396), (x - 8 + i * 11, 408)], c, 4, .95); line([(x - 8 + i * 11, 396), (x - 16 + i * 11, 408)], c, 4, .95)
# 구김과 그늘
yy, xx = np.mgrid[:H, :W]; f = 1 - .1 * np.clip(np.abs(xx / W - .5) * 2, 0, 1) ** 3 - .05 * (np.abs(xx - W * .5) < 1.6) + (grain[..., None][..., 0] - .5) * .05; A = np.clip(A * f[..., None], 0, 255).astype('u1')
Image.fromarray(A).save('../../public/hospital/draw.webp', quality=86); print('ok')
