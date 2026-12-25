"""병원 소품. 원점은 바닥 가운데, 앞은 +z"""
import numpy as np
from mesh import M, bez, round_path, euler
CR, WH, GY, DK, BK = 0xd9d4c3, 0xe4e6e2, 0x9aa0a0, 0x4a4f50, 0x1c1e1f
MINT, WOOD, WOOD2, STEEL, BLUE = 0x9dbdac, 0x9a7148, 0x6b4a2e, 0xb9bfc0, 0x5f86a3
R = np.random.default_rng(7)
def steel(m, c=STEEL): return m.mat(c, .32, .9, .75)
def paint(m, c=CR): return m.mat(c, .42, 0, .8)
def plas(m, c=GY): return m.mat(c, .5, 0, .45)
def rub(m): return m.mat(BK, .8, 0, .4)
def cloth(m, c=WH): return m.mat(c, .95, 0, .7)
def wood(m, c=WOOD): return m.mat(c, .55, 0, .6)
def caster(m, x, z, r=.05):
    steel(m); m.cyl((x, r * 1.1, z), (x, r * 2 + .05, z), .012, 6); rub(m); m.cyl((x - .014, r, z), (x + .014, r, z), r, 12); plas(m, 0x888c8c); m.cyl((x - .017, r, z), (x + .017, r, z), r * .5, 8)
def wrinkle(seed, amp=.02, k=5):
    r = np.random.default_rng(seed); w = [(r.normal(0, k, 2), r.uniform(0, 6.28), r.random()) for _ in range(9)]
    return lambda u, v: sum(np.sin(a[0] * u * 3 + a[1] * v * 3 + p) * q for a, p, q in w) * amp / 3
def bed(cov=0, seed=1, rail=True, pillow=True):
    """머리는 -z쪽. cov: 0 시트만, 1 이불 반쯤 젖힘"""
    m = M(); paint(m, 0xcfd2cc)
    for sx in (-1, 1):
        m.tube(round_path([(sx * .43, .42, -.98), (sx * .43, .42, .98)]), .022, 8)
        for z in (-.86, .86): m.cyl((sx * .4, .17, z), (sx * .43, .42, z), .02, 8); caster(m, sx * .4, z, .062); paint(m, 0xcfd2cc)
    for z in (-.7, 0, .7): m.box(0, .42, z, .86, .03, .05)
    m.box(0, .47, 0, .88, .035, 1.96); m.cyl((-.3, .3, .95), (.3, .3, .95), .012, 6)
    for z, h in ((-1.03, 1.0), (1.03, .82)):
        steel(m); m.tube(round_path([(-.45, .2, z), (-.45, h, z), (.45, h, z), (.45, .2, z)], .1, 5), .019, 8); wood(m, 0xb89a70); m.box(0, (h + .52) / 2, z, .8, h - .58, .028, .01)
    if rail:
        steel(m)
        for sx in (-1, 1):
            m.tube(round_path([(sx * .47, .5, -.55), (sx * .47, .82, -.5), (sx * .47, .82, .32), (sx * .47, .5, .37)], .08, 4), .013, 7)
            for z in np.linspace(-.38, .2, 5): m.cyl((sx * .47, .5, z), (sx * .47, .82, z), .007, 5)
            m.cyl((sx * .47, .66, -.52), (sx * .47, .66, .34), .007, 5)
    w = wrinkle(seed, .012, 4); w2 = wrinkle(seed + 50, .03, 2.4); cloth(m, 0xdfe2dd)
    def top(u, v):
        x, z = (u - .5) * .93, (v - .5) * 1.95; e = np.minimum(np.minimum(u, 1 - u) * .93, np.minimum(v, 1 - v) * 1.95); r = np.clip(e / .05, 0, 1); return x, .49 + .14 * np.sqrt(1 - (1 - r) ** 2) + w(u, v) * r - .015 * np.exp(-((x / .25) ** 2 + ((z + .1) / .6) ** 2)), z
    m.surf(top, 22, 44)
    if pillow:
        def pl(u, v): x, z = (u - .5) * .56, (v - .5) * .36; r = np.clip((1 - np.abs(2 * u - 1) ** 6) * (1 - np.abs(2 * v - 1) ** 6), 0, 1) ** .5; return x + .02 * w(v, u) * 10, .625 + r * .085 - .035 * np.exp(-((x / .11) ** 2 + (z / .1) ** 2)) * r + w(u * 2, v * 2) * .5, z - .72
        cloth(m, 0xe6e8e4); m.surf(pl, 18, 12)
    if cov:
        cloth(m, [0, 0x9fb7b0, 0xb3a58f, 0x8f9fb2][cov])
        def bl(u, v): z = -.12 + v * 1.12; x = (u - .5) * 1.34; side = np.clip(np.abs(x) - .46, 0, 1); return np.sign(x) * (np.minimum(np.abs(x), .46) + side * .12 + w2(u, v) * side), .652 - side * .95 + w2(u * 2, v) * .6 + .05 * np.exp(-(v * 14) ** 2) + .012 * np.sin(v * 9 + u * 4), z + .05 * w2(u, 1)
        m.surf(bl, 40, 34)
    return m
def nightstand():
    m = M(); paint(m, 0xd3cfc2); m.box(0, .42, 0, .46, .7, .44); wood(m, 0xb08d62); m.box(0, .785, 0, .5, .03, .48); paint(m, 0xdedacd); m.box(0, .63, .225, .4, .2, .016); m.box(0, .3, .225, .4, .38, .016); steel(m)
    m.cyl((-.05, .63, .245), (.05, .63, .245), .008, 6); m.cyl((.15, .25, .245), (.15, .36, .245), .008, 6)
    for x in (-.19, .19):
        for z in (-.18, .18): caster(m, x, z, .025)
    return m
def ventilator(on=0):
    """인공호흡기. 화면과 켜짐 표시는 발광 3"""
    m = M(); plas(m, 0xd8dbd6); m.box(0, 1.08, 0, .42, .4, .34, .03); m.mat(0x2b3236, .35, 0, .3); m.box(0, 1.13, .172, .33, .2, .012, .004); m.mat(0x3ddc84 if on else 0x0a0f0e, .25, 0, .2, 3 if on else 0); m.box(-.05, 1.14, .18, .2, .13, .006, .002)
    plas(m, 0x6c7678)
    for i in range(4): m.cyl((.09 + (i % 2) * .05, 1.16 - (i // 2) * .055, .178), (.09 + (i % 2) * .05, 1.16 - (i // 2) * .055, .196), .017, 12)
    steel(m); m.cyl((0, .16, 0), (0, .9, 0), .028, 10); m.box(0, .88, 0, .4, .025, .34)
    for a in range(5): t = a * 2 * np.pi / 5; m.cyl((0, .16, 0), (np.cos(t) * .27, .11, np.sin(t) * .27), .016, 6); caster(m, np.cos(t) * .27, np.sin(t) * .27, .035); steel(m)
    m.mat(0xcfd6d8, .4, 0, .3)
    for x, dx in ((-.1, -.02), (.0, .05)): m.cyl((x, .9, .17), (x, .96, .2), .022, 10)
    plas(m, 0x7fa7b5); m.lathe([(.0, 0), (.055, 0), (.06, .02), (.06, .1), (.03, .13), (0, .13)], .16, .9, .12)
    return m
def hose(pts, r=.013, c=0xc9d4d6):
    m = M(); m.mat(c, .45, 0, .25); p = bez(*pts, n=46); rr = r * (1 + .13 * np.sin(np.arange(46) * 2.6)); m.tube(p, rr, 7); return m
def monitor(on=0):
    m = M(); plas(m, 0xcfd2cc); m.box(0, 0, 0, .34, .27, .1, .02); m.mat(0x39d98a if on else 0x070b0c, .2, 0, .2, 3 if on else 0); m.box(-.02, .015, .052, .25, .18, .006, .002); plas(m, 0x59686c); m.cyl((.135, .05, .05), (.135, .05, .066), .016, 12); m.box(.135, -.02, .054, .03, .03, .01); steel(m); m.tube(round_path([(0, 0, -.05), (0, 0, -.2), (0, -.1, -.3)], .05), .015, 8); return m
def ivstand(bag=1):
    m = M(); steel(m); m.cyl((0, .1, 0), (0, 1.9, 0), .011, 8)
    for a in range(5): t = a * 2 * np.pi / 5 + .3; m.cyl((0, .13, 0), (np.cos(t) * .26, .07, np.sin(t) * .26), .011, 6); caster(m, np.cos(t) * .26, np.sin(t) * .26, .022); steel(m)
    for s in (-1, 1): m.tube(bez((0, 1.88, 0), (s * .06, 1.96, 0), (s * .13, 1.9, 0), (s * .13, 1.84, 0), n=8), .006, 6)
    if bag:
        m.mat(0xcad3cf, .2, 0, .3); m.box(.13, 1.72, 0, .1, .2, .03, .014); m.mat(0xdfe4e2, .3, 0, .2); m.tube(bez((.13, 1.61, 0), (.13, 1.2, .02), (.02, 1.1, .05), (.06, .8, .1), n=16), .003, 5)
    return m
def chair(c=0x4f6d78):
    m = M(); steel(m)
    for s in (-1, 1): m.tube(round_path([(s * .2, .0, .2), (s * .2, .44, .2), (s * .2, .45, -.18), (s * .2, .0, -.24)], .06), .011, 7); m.cyl((s * .2, .43, -.18), (s * .19, .84, -.27), .011, 7)
    m.mat(c, .5, 0, .7)
    m.surf(lambda u, v: ((u - .5) * .44, .47 - .03 * np.sin(u * np.pi) - .02 * (v - .5) ** 2, (v - .5) * .42), 8, 8); m.surf(lambda u, v: ((u - .5) * .44, .46 - .03 * np.sin(u * np.pi) + 0 * v - .012, (v - .5) * .42), 8, 8)
    m.surf(lambda u, v: ((u - .5) * .42, .62 + v * .25, -.235 - .03 * np.sin(u * np.pi) - v * .05), 8, 6); return m
def stool():
    m = M(); m.mat(0x31464e, .5, 0, .6); m.lathe([(0, .5), (.16, .5), (.175, .48), (.175, .44), (0, .44)]); steel(m); m.cyl((0, .12, 0), (0, .44, 0), .02, 8)
    for a in range(5): t = a * 1.2566; m.cyl((0, .12, 0), (np.cos(t) * .22, .06, np.sin(t) * .22), .013, 6); caster(m, np.cos(t) * .22, np.sin(t) * .22, .025); steel(m)
    return m
def curtain(w=2., h=1.95, gather=1., seed=0, c=0xa9bdb4):
    """천장 레일에 걸린 커튼. x 방향으로 펼친다"""
    m = M(); r = np.random.default_rng(seed); ph = r.uniform(0, 6, 3); cloth(m, c); f = 9 * w / gather
    m.surf(lambda u, v: ((u - .5) * w * gather + .02 * np.sin(v * 3 + ph[0]), 2.42 - v * h, (.045 + v * .02) * np.sin(u * f * 3 + ph[1] + .3 * np.sin(v * 2)) + .02 * np.sin(u * 7 + ph[2] + v)), int(60 * w), 9); steel(m); m.cyl((-w / 2, 2.44, 0), (w / 2, 2.44, 0), .01, 6); return m
def desk(w=1.3, c=0xb49467):
    m = M(); wood(m, c); m.box(0, .735, 0, w, .03, .68); paint(m, 0x8f9896); m.box(-w / 2 + .22, .4, 0, .4, .63, .6)
    for i in range(3): paint(m, 0xa3aba8); m.box(-w / 2 + .22, .6 - i * .2, .305, .37, .185, .016); steel(m); m.box(-w / 2 + .22, .62 - i * .2, .318, .12, .014, .012)
    paint(m, 0x7d8684); m.box(w / 2 - .03, .36, 0, .035, .72, .6); m.box(.1, .5, -.28, w - .5, .4, .02); return m
def ochair():
    m = M(); m.mat(0x2d3437, .85, 0, .7); m.box(0, .47, 0, .46, .08, .45, .035); m.box(0, .82, -.23, .42, .44, .07, .033, rot=(-.12, 0, 0)); steel(m); m.cyl((0, .1, 0), (0, .43, 0), .025, 8); m.box(0, .58, -.24, .06, .3, .02)
    for a in range(5): t = a * 1.2566; plas(m, 0x2a2d2e); m.cyl((0, .12, 0), (np.cos(t) * .28, .07, np.sin(t) * .28), .018, 6); caster(m, np.cos(t) * .28, np.sin(t) * .28, .027)
    return m
def cabinet(w=.9, h=1.8, d=.42, c=0x8d9a94, doors=2):
    m = M(); paint(m, c); m.box(0, h / 2 + .03, 0, w, h, d)
    for i in range(doors): x = (i + .5) / doors * w - w / 2; paint(m, c + 0x080808); m.box(x, h / 2 + .03, d / 2 + .006, w / doors - .02, h - .05, .014); steel(m); m.cyl((x + (.5 - i % 2) * (w / doors - .12), h * .5, d / 2 + .03), (x + (.5 - i % 2) * (w / doors - .12), h * .5 + .12, d / 2 + .03), .008, 6)
    return m
def locker(n=3, open_=-1):
    m = M()
    for i in range(n):
        x = (i - (n - 1) / 2) * .38; paint(m, 0x7c9088); m.box(x, .93, -.235, .375, 1.8, .02); m.box(x - .18, .93, 0, .015, 1.8, .47); m.box(x + .18, .93, 0, .015, 1.8, .47); m.box(x, 1.83, 0, .375, .02, .47); m.box(x, .05, 0, .375, .06, .47); paint(m, 0x8aa097)
        if i == open_: m.box(x - .3, .94, .4, .02, 1.72, .35, rot=(0, .5, 0))
        else:
            m.box(x, .94, .237, .35, 1.72, .018)
            for k in range(4): m.mat(0x222a27, .8, 0, .5); m.box(x, 1.6 + k * .035, .248, .18, .01, .004, .001)
            steel(m); m.box(x + .13, .98, .255, .02, .09, .02)
    return m
def shelf(w=1.2, h=2., d=.42, n=5, fill='file', seed=0):
    m = M(); r = np.random.default_rng(seed); paint(m, 0x77807c)
    for sx in (-1, 1):
        for sz in (-1, 1): m.box(sx * (w / 2 - .015), h / 2, sz * (d / 2 - .015), .03, h, .03, .003)
    ys = np.linspace(.12, h - .03, n)
    for y in ys: paint(m, 0x838c88); m.box(0, y, 0, w, .022, d, .003)
    pal = {'file': [0xa58f68, 0x8c7a5a, 0x6f8078, 0xb5a789, 0x7a5a48, 0x586a74], 'med': [0xe3e3dc, 0xb7d0d4, 0x9a5b3a, 0xdcd3a8, 0x7fa08c], 'linen': [0xdfe2dd, 0xc3d2cc, 0xe8e6dc], 'box': [0xa8895c, 0x9b7c50]}[fill]
    for y in ys[:-1]:
        g = (h - .1) / (n - 1) - .05; x = -w / 2 + .04
        while x < w / 2 - .06:
            if fill == 'file':
                t = r.uniform(.022, .06)
                if r.random() < .8: m.mat(pal[r.integers(len(pal))], .85, 0, .75); m.box(x + t / 2, y + .011 + min(g, .3) * .5 * .95, .02, t, min(g, .3) * .95, .27, .003, rot=(0, 0, r.normal(0, .02) + (r.random() < .08) * .25))
                x += t + .003
            elif fill == 'med':
                rr = r.uniform(.022, .045); hh = r.uniform(.07, .17)
                if r.random() < .66:
                    m.mat(pal[r.integers(len(pal))], .3, 0, .5); z = r.uniform(-.08, .1)
                    if r.random() < .5: m.lathe([(0, 0), (rr, 0), (rr, hh * .75), (rr * .5, hh * .88), (rr * .5, hh), (0, hh)], x + rr, y + .011, z, 10)
                    else: m.box(x + rr, y + .011 + hh / 2, z, rr * 1.9, hh, .06, .002)
                x += rr * 2 + r.uniform(.005, .05)
            else:
                t = r.uniform(.3, .42); hh = r.uniform(.14, .3)
                if r.random() < .85:
                    c = pal[r.integers(len(pal))]
                    if fill == 'linen':
                        for q in range(int(hh / .05)): cloth(m, c); m.box(x + t / 2 + r.normal(0, .006), y + .035 + q * .048, r.normal(0, .01), t - .03, .046, .34, .02)
                    else: m.mat(c, .9, 0, .8); m.box(x + t / 2, y + .011 + hh / 2, 0, t - .02, hh, .36, .004)
                x += t + .02
    return m
def bench(n=3, c=0x4b7080):
    m = M(); steel(m); m.cyl((-n * .29, .38, 0), (n * .29, .38, 0), .024, 8)
    for s in (-1, 1): x = s * (n * .29 - .2); m.cyl((x, .38, 0), (x, .05, 0), .022, 8); m.box(x, .03, 0, .05, .03, .5)
    for i in range(n):
        x = (i - (n - 1) / 2) * .56; m.mat(c, .4, 0, .75); m.surf(lambda u, v: (x + (u - .5) * .5, np.where(v < .5, .44 - .03 * np.sin(v * 2 * np.pi) + 0 * u, .44 + (v - .5) * .86), np.where(v < .5, .24 - v * .86, -.19 - (v - .5) * .24)), 6, 14); m.surf(lambda u, v: (x + (u - .5) * .5, np.where(v < .5, .43 - .03 * np.sin(v * 2 * np.pi), .43 + (v - .5) * .86) - .008, np.where(v < .5, .24 - v * .86, -.2 - (v - .5) * .24) - .01), 6, 14)
    return m
def crt(on=0):
    m = M(); plas(m, 0xc9c4b2); m.box(0, .2, 0, .38, .34, .3, .025); m.box(0, .2, -.2, .28, .26, .2, .04); m.box(0, .02, 0, .22, .04, .22); m.mat(0x54c98c if on else 0x0d1212, .15, 0, .2, 3 if on else 0); m.box(0, .215, .152, .3, .23, .006, .003); return m
def keyboard():
    m = M(); plas(m, 0xbdb8a6); m.box(0, .015, 0, .42, .025, .15, .006); m.mat(0xd6d2c4, .6, 0, .5); [m.box(-.185 + i * .0247, .033, -.05 + j * .027, .021, .012, .022, .003) for j in range(5) for i in range(16)]; return m
def phone():
    m = M(); m.mat(0xb9b098, .38, 0, .4); m.box(0, .035, 0, .2, .06, .23, .018); m.box(0, .085, -.035, .055, .05, .06, .012); m.mat(0x26292a, .5, 0, .3)
    [m.box(-.04 + i * .035, .069, .01 + j * .028, .024, .012, .018, .004) for i in range(3) for j in range(4)]; return m
def handset():
    m = M(); m.mat(0xb9b098, .34, 0, .4); m.tube(bez((-.1, 0, 0), (-.05, .045, 0), (.05, .045, 0), (.1, 0, 0), n=10), .017, 10); [m.lathe([(0, 0), (.03, 0), (.03, .03), (.018, .04), (0, .04)], s * .1, -.026, 0, 14) for s in (-1, 1)]; return m
def clock():
    m = M(); m.mat(0x3a3d3d, .4, 0, .5); m.put(M().mat(0x3a3d3d, .4, 0, .5).lathe([(.15, 0), (.165, 0), (.165, .03), (.15, .04), (.145, .02)], seg=30), tilt=(90, 0, 0)); return m
def fixture(broken=0):
    """천장 형광등. 발광 1"""
    m = M(); paint(m, 0xd7d9d4); m.box(0, -.03, 0, 1.22, .05, .3, .01); m.mat(0xf4fbff, .3, 0, .35, 1 if broken < 2 else 0)
    for z in (-.07, .07):
        if broken and z > 0: continue
        m.cyl((-.57, -.066, z), (.57, -.066, z), .014, 8)
    return m
def lamp():
    """침대 머리 등. 발광 2"""
    m = M(); paint(m, 0xd3d5ce); m.box(0, 0, .04, .62, .09, .08, .02); m.mat(0xffd9a0, .3, 0, .1, 2); m.box(0, -.046, .045, .56, .008, .05, .003); return m
def panel():
    """침대 머리 벽의 전원·산소 판"""
    m = M(); paint(m, 0xc6cac4); m.box(0, 0, .02, 1.5, .2, .04, .008); m.mat(0x2d3335, .5, 0, .4)
    for x in (-.55, -.42, .5): m.box(x, 0, .042, .09, .07, .008)
    for x, c in ((-.2, 0x3a9a5a), (-.05, 0xc9a53a), (.1, 0xdfe2df)): m.mat(c, .4, 0, .5); m.put(M().mat(c, .4, 0, .5).lathe([(0, 0), (.03, 0), (.03, .03), (.016, .035), (.016, .055), (0, .055)], seg=14), x, 0, .04, tilt=(90, 0, 0))
    return m
def swbox():
    """스위치 상자. 손잡이는 따로"""
    m = M(); m.mat(0x5c6468, .45, .3, .8); m.box(0, 0, .035, .16, .24, .07, .008); m.mat(0x16191a, .5, 0, .4); m.box(0, -.01, .071, .05, .12, .006, .002); m.mat(0xd8d2b8, .7, 0, .5); m.box(0, .09, .071, .11, .03, .003, .001); return m
def lever(): m = M(); m.mat(0xb3261e, .35, 0, .3); m.box(0, 0, .03, .03, .034, .06, .006); m.box(0, 0, .066, .055, .04, .02, .008); return m
def gurney():
    m = M(); steel(m)
    for s in (-1, 1):
        m.tube(round_path([(s * .3, .78, -.92), (s * .3, .78, .92)]), .016, 7); m.cyl((s * .28, .18, -.75), (s * .28, .74, .6), .013, 7); m.cyl((s * .28, .18, .75), (s * .28, .74, -.6), .013, 7); m.cyl((s * .28, .17, -.8), (s * .28, .17, .8), .014, 7); [caster(m, s * .28, z, .07) or steel(m) for z in (-.78, .78)]
    m.mat(0x2f3a3e, .45, 0, .7); m.box(0, .83, 0, .58, .08, 1.86, .03); return m
def wheelchair():
    m = M()
    for s in (-1, 1):
        rub(m); a = np.linspace(0, 2 * np.pi, 30, endpoint=False); m.tube(np.stack([np.full(30, s * .29), .3 + np.sin(a) * .29, -.08 + np.cos(a) * .29], 1), .014, 7, closed=True); steel(m); m.tube(np.stack([np.full(30, s * .325), .3 + np.sin(a) * .25, -.08 + np.cos(a) * .25], 1), .007, 6, closed=True)
        for k in range(12): t = k * np.pi / 6; m.cyl((s * .29, .3, -.08), (s * .29, .3 + np.sin(t) * .28, -.08 + np.cos(t) * .28), .0025, 4)
        m.cyl((s * .2, .3, -.08), (s * .33, .3, -.08), .02, 8); m.tube(round_path([(s * .22, .92, -.36), (s * .22, .9, -.24), (s * .22, .2, -.2)], .05), .012, 7); m.tube(round_path([(s * .22, .7, -.22), (s * .22, .7, .16), (s * .22, .48, .2), (s * .22, .46, -.2)], .05), .011, 7)
        m.cyl((s * .22, .46, .2), (s * .2, .12, .38), .011, 7); caster(m, s * .22, .2, .055); plas(m, 0x3a4042); m.box(s * .1, .1, .43, .15, .012, .16, .005); rub(m); m.cyl((s * .22, .92, -.36), (s * .22, .92, -.46), .016, 8); m.box(s * .22, .715, -.03, .045, .025, .3, .01)
    m.mat(0x27323a, .7, 0, .8); m.surf(lambda u, v: ((u - .5) * .43, .48 - .035 * np.sin(u * np.pi), -.19 + v * .39), 8, 6); m.surf(lambda u, v: ((u - .5) * .43, .5 + v * .4, -.215 - .035 * np.sin(u * np.pi)), 8, 6); return m
def radiator():
    m = M(); paint(m, 0xc7c5b8); [m.box((i - 5.5) * .085, .38, 0, .07, .6, .11, .03) for i in range(12)]; m.cyl((-.55, .14, 0), (.6, .14, 0), .02, 8); m.cyl((.6, .14, 0), (.6, 0, 0), .02, 8); return m
def bin_(): m = M(); plas(m, 0x59666a); m.lathe([(0, .01), (.13, .01), (.17, .42), (.18, .43), (.165, .43), (.125, .03), (0, .03)]); return m
def exting(): m = M(); m.mat(0xa3231c, .35, 0, .6); m.lathe([(0, 0), (.075, .0), (.08, .02), (.08, .4), (.05, .46), (.025, .48), (0, .48)]); m.mat(0x1c1e1f, .5, 0, .4); m.box(0, .52, .02, .03, .05, .12, .008); m.tube(bez((.02, .5, 0), (.14, .52, .02), (.12, .3, .03), (.09, .12, .02), n=12), .01, 6); return m
def crash():
    """처치 카트"""
    m = M(); paint(m, 0xa84038); m.box(0, .5, 0, .62, .68, .46, .015)
    for i in range(4): paint(m, 0xb9524a); m.box(0, .26 + i * .16, .235, .57, .14, .014); steel(m); m.box(0, .29 + i * .16, .248, .2, .012, .014)
    steel(m); m.box(0, .86, 0, .66, .02, .5); m.tube(round_path([(.33, .86, .2), (.42, .92, .2), (.42, .92, -.2), (.33, .86, -.2)], .05), .012, 7); [caster(m, x, z, .055) for x in (-.26, .26) for z in (-.18, .18)]; plas(m, 0xd3d6d0); m.box(-.12, .93, -.05, .26, .12, .22, .02); return m
def sink(w=.6):
    m = M(); m.mat(0xe2e4df, .18, 0, .7); P = [(.16, .62), (.24, .66), (.27, .8), (.28, .84), (.25, .84), (.22, .76), (.1, .7), (0, .7)]; m.put(M().mat(0xe2e4df, .18, 0, .7).lathe(P, seg=22), 0, 0, .06); m.lathe([(.06, 0), (.08, .02), (.06, .3), (.1, .64)], 0, 0, .02, 14); steel(m); m.tube(round_path([(0, .84, -.18), (0, .98, -.18), (0, .99, -.02), (0, .93, 0)], .05), .012, 8); [m.cyl((s * .09, .85, -.17), (s * .09, .9, -.17), .02, 8) for s in (-1, 1)]; return m
def toilet(): m = M(); m.mat(0xe2e4df, .15, 0, .8); m.lathe([(.11, 0), (.12, .05), (.1, .2), (.19, .36), (.21, .4), (.17, .41), (.13, .3), (0, .22)], 0, 0, .08, 20); m.box(0, .58, -.24, .4, .36, .18, .03); m.box(0, .78, -.24, .42, .03, .2, .012); return m
def stall(w=1.0, d=1.5): m = M(); paint(m, 0x9fb0a8); m.box(-w / 2, 1.05, 0, .03, 1.8, d); m.box(w / 2, 1.05, 0, .03, 1.8, d); m.box(-w / 2 + .1, 1.05, d / 2, .2, 1.8, .03); m.box(w / 2 - .1, 1.05, d / 2, .2, 1.8, .03); return m
def optable():
    m = M(); steel(m); m.box(0, .06, 0, .5, .1, .9, .03); m.box(0, .42, 0, .22, .64, .3, .02); m.box(0, .77, 0, .5, .05, 1.9, .015); m.mat(0x20282b, .5, 0, .6); [m.box(0, .83, z, .5, .07, l, .025) for z, l in ((-.72, .4), (-.1, .8), (.62, .6))]; steel(m); [m.box(s * .45, .8, -.35, .38, .025, .1, .008) for s in (-1, 1)]; return m
def oplight():
    """수술등. 발광 2(그 방 램프)"""
    m = M(); paint(m, 0xd9dcd8); m.cyl((0, 0, 0), (0, -.5, 0), .03, 10); m.tube(round_path([(0, -.45, 0), (.5, -.5, 0), (.5, -.75, 0)], .08), .025, 9); m.lathe([(0, .1), (.2, .09), (.42, .0), (.44, -.05), (.42, -.05), (0, -.03)], .5, -.8, 0, 30)
    for k in range(7): t = k * 1.0472; q = .26 if k < 6 else 0; m.mat(0xfff1d8, .2, 0, .1, 2); m.lathe([(0, 0), (.085, 0), (.085, -.012), (0, -.016)], .5 + np.cos(t) * q, -.845, np.sin(t) * q, 14)
    return m
def morgue(open_=()):
    """안치 냉장고 3x3. 열린 칸은 비워 둔다"""
    m = M(); m.mat(0x9aa2a3, .35, .7, .8); m.box(0, 1.05, -1.15, 2.7, 2.1, .04); m.box(-1.33, 1.05, -.56, .06, 2.1, 1.18); m.box(1.33, 1.05, -.56, .06, 2.1, 1.18); m.box(0, 2.1, -.56, 2.7, .06, 1.18)
    for i in range(4): m.box(0, .12 + i * .655, -.56, 2.6, .05, 1.16)
    for i in (1, 2): m.box(-1.3 + i * .867, 1.05, -.56, .05, 2., 1.16)
    return m
def mdoor(): m = M(); m.mat(0xb4bbbc, .28, .85, .7); m.box(0, 0, 0, .82, .61, .06, .02); steel(m, 0x8f9596); m.box(.28, .0, .05, .06, .2, .04, .012); m.cyl((.28, .06, .06), (.28, .06, .13), .014, 8); m.box(.2, .06, .13, .2, .03, .02, .008); m.mat(0xd8d2b8, .7, 0, .5); m.box(-.16, .05, .033, .2, .1, .004, .001); return m
def mtray(): m = M(); steel(m); m.box(0, 0, -.5, .72, .025, 1.05, .008); m.box(-.36, .025, -.5, .02, .05, 1.05); m.box(.36, .025, -.5, .02, .05, 1.05); return m
def washer(): m = M(); paint(m, 0xc9ccc6); m.box(0, .7, 0, .95, 1.36, .85, .02); m.mat(0x3b4446, .35, .5, .7); m.put(M().mat(0x9aa1a2, .3, .8, .7).lathe([(.33, 0), (.36, .03), (.33, .06), (.27, .05), (.27, .02)], seg=30), 0, .72, .425, tilt=(90, 0, 0)); m.mat(0x0c1012, .1, 0, .4); m.put(M().mat(0x0c1012, .1, 0, .4).lathe([(0, .05), (.15, .045), (.27, .02)], seg=24), 0, .72, .425, tilt=(90, 0, 0)); paint(m, 0x7f8a88); m.box(0, 1.28, .43, .88, .16, .02); return m
def generator():
    m = M(); m.mat(0x8a7a2c, .45, 0, .95); m.box(0, .16, 0, 2.9, .16, 1.05, .02); m.mat(0x3f5b4b, .4, .1, .95); m.box(-.45, .72, 0, 1.5, .8, .72, .04); m.box(-.45, 1.18, 0, 1.3, .16, .5, .04)
    for i in range(6): m.mat(0x55605c, .4, .6, .9); m.box(-1.02 + i * .22, 1.3, 0, .13, .12, .42, .03); steel(m, 0x7d8482); m.tube(bez((-1.02 + i * .22, 1.28, .22), (-1.02 + i * .22, 1.3, .42), (-1.02 + i * .22, 1.0, .46), (-1.02 + i * .22, .9, .38), n=8), .022, 7)
    m.mat(0x6d2f22, .7, .5, 1.); m.tube(round_path([(-1.0, 1.05, -.42), (.3, 1.05, -.42), (.3, 1.9, -.42), (.3, 3.0, -.42)], .15, 6), .07, 12); m.mat(0x2f4438, .4, .2, .9); m.put(M().mat(0x3c5747, .4, .2, .9).lathe([(0, 0), (.42, 0), (.44, .06), (.44, .82), (.4, .9), (0, .9)], seg=26), .4, .72, 0, tilt=(0, 0, -90)); m.mat(0x222726, .6, .4, .8); m.box(-1.32, .74, 0, .12, .86, .78, .02)
    for i in range(12): m.box(-1.39, .4 + i * .06, 0, .02, .02, .7, .004)
    m.mat(0x5e6a68, .4, .2, .8); m.box(1.05, 1.42, .05, .5, .62, .34, .02); steel(m); m.cyl((1.05, .95, .05), (1.05, 1.15, .05), .05, 8); return m
def boiler():
    m = M(); m.mat(0x7c4a3a, .5, .3, 1.); m.lathe([(0, .3), (.55, .3), (.7, .36), (.72, .45), (.72, 1.95), (.62, 2.15), (.3, 2.28), (0, 2.3)], seg=30); [m.lathe([(.725, y), (.745, y), (.745, y + .06), (.725, y + .06)], seg=30) for y in (.6, 1.2, 1.8)]; m.mat(0x3b3f3e, .5, .6, 1.); [m.box(np.cos(t) * .55, .15, np.sin(t) * .55, .1, .32, .1) for t in (.8, 2.36, 3.93, 5.5)]; m.box(0, .85, .71, .5, .42, .1, .03); m.cyl((0, 2.28, 0), (0, 3.0, 0), .11, 14); steel(m); m.put(M().mat(0xc9ccc6, .3, .5, .5).lathe([(0, 0), (.09, 0), (.09, .04), (0, .045)], seg=18), .2, 1.45, .71, tilt=(90, 0, 0)); return m
def valve(): m = M(); m.mat(0xa82a20, .4, .1, .8); a = np.linspace(0, 2 * np.pi, 24, endpoint=False); m.tube(np.stack([np.cos(a) * .13, np.sin(a) * .13, np.full(24, .1)], 1), .014, 7, closed=True); [m.cyl((0, 0, .1), (np.cos(t) * .13, np.sin(t) * .13, .1), .009, 6) for t in (0, 1.57, 3.14, 4.71)]; steel(m); m.cyl((0, 0, 0), (0, 0, .13), .018, 8); return m
def pipes(L, r=.05, c=0x6f6a60, n=2, gap=.16, flange=1.5):
    m = M()
    for i in range(n):
        m.mat([c, 0x7a3f2e, 0x5d6a66][i % 3], .5, .45, 1.); z = i * gap; m.cyl((-L / 2, 0, z), (L / 2, 0, z), r * (1 - i * .2), 10); x = -L / 2 + .4
        while x < L / 2: m.cyl((x - .03, 0, z), (x + .03, 0, z), r * (1.35 - i * .2), 12); x += flange
    return m
def epanel():
    m = M(); paint(m, 0x7b8784); m.box(0, 1.1, 0, .8, 1.5, .24, .012); paint(m, 0x8d9996); m.box(0, 1.1, .124, .74, 1.42, .012); m.mat(0x20262a, .4, 0, .4); m.box(0, 1.55, .134, .5, .3, .01)
    [m.mat(0x2a2f31, .4, 0, .5).box(-.24 + i * .08, 1.05 - j * .24, .14, .05, .13, .03, .006) for i in range(7) for j in range(2)]; return m
def vending(): m = M(); m.mat(0x3a5f8a, .35, .1, .75); m.box(0, .92, 0, 1.0, 1.8, .75, .025); m.mat(0xdff2ff, .15, 0, .3, 1); m.box(-.1, 1.2, .378, .68, .95, .012, .004); m.mat(0x15191c, .4, 0, .4); m.box(-.1, .45, .38, .6, .2, .02); m.box(.38, 1.15, .378, .14, .5, .012); [m.mat([0xb33a30, 0x3a8a4a, 0xc9a23a, 0x3a6ab3, 0xd9d9d3][(i + j) % 5], .3, .3, .3).cyl((-.35 + i * .085, .8 + j * .22, .389), (-.35 + i * .085, .93 + j * .22, .389), .028, 9) for i in range(7) for j in range(4)]; return m
def counter(w, h=1.05, d=.6, c=0xc9b48c):
    m = M(); wood(m, c); m.box(0, h, 0, w, .04, d + .1); paint(m, 0xb9c6be); m.box(0, h / 2, d / 2 - .02, w - .04, h - .04, .04); wood(m, 0x8b6a45); m.box(0, .06, d / 2 + .005, w - .04, .12, .02); wood(m, c); m.box(0, .74, -.12, w - .06, .03, d); [m.box(x, h / 2, 0, .03, h - .04, d) for x in np.linspace(-w / 2 + .03, w / 2 - .03, max(2, int(w / 1.6) + 1))]; return m
def table(w=1.5, d=.75, c=0xc7bfa9):
    m = M(); m.mat(c, .4, 0, .7); m.box(0, .72, 0, w, .03, d, .008); steel(m); [m.cyl((x, 0, z), (x, .7, z), .018, 8) for x in (-w / 2 + .08, w / 2 - .08) for z in (-d / 2 + .08, d / 2 - .08)]; m.box(0, .69, 0, w - .14, .03, .02); return m
def sofa(w=1.7, c=0x5f4a3a): m = M(); m.mat(c, .45, 0, .85); m.box(0, .22, 0, w, .26, .74, .03); [m.box((i - .5) * (w - .34) / 2 * 1 + 0, .41, .05, (w - .36) / 2, .16, .6, .06) for i in (0, 1)]; m.box(0, .62, -.3, w - .3, .46, .18, .07); [m.box(s * (w / 2 - .09), .42, .0, .18, .36, .74, .06) for s in (-1, 1)]; return m
def tv(on=0): m = M(); m.mat(0x24282a, .35, 0, .5); m.box(0, .3, 0, .66, .52, .42, .03); m.mat(0x0b0f10, .08, 0, .2, 3 if on else 0); m.box(-.05, .32, .213, .5, .38, .008, .006); return m
def fridge(): m = M(); paint(m, 0xd8d8cf); m.box(0, .82, 0, .62, 1.6, .62, .03); m.box(0, .58, .325, .6, 1.05, .04, .015); m.box(0, 1.38, .325, .6, .46, .04, .015); steel(m); [m.cyl((-.24, y, .37), (-.24, y + .25, .37), .011, 7) for y in (.7, 1.2)]; return m
def piano():
    m = M(); m.mat(0x2a1a12, .22, 0, .8); m.box(0, .62, -.18, 1.46, 1.2, .3, .012); m.box(0, .68, .1, 1.46, .1, .36, .01); [m.box(s * .7, .34, .22, .07, .66, .08, .01) for s in (-1, 1)]; m.box(0, 1.24, -.16, 1.5, .03, .38, .01); m.mat(0xe8e4d6, .25, 0, .5); [m.box(-.655 + i * .0257, .745, .18, .0245, .02, .15, .003) for i in range(52)]; m.mat(0x141414, .25, 0, .3); [m.box(-.642 + i * .0257, .762, .145, .013, .018, .09, .003) for i in range(51) if i % 7 not in (1, 4)]; return m
def pbars():
    m = M(); wood(m); [m.cyl((s * .33, .88, -1.6), (s * .33, .88, 1.6), .022, 10) for s in (-1, 1)]; steel(m); [m.cyl((s * .33, .04, z), (s * .33, .87, z), .02, 8) for s in (-1, 1) for z in (-1.3, 0, 1.3)]; [m.box(0, .02, z, .9, .04, .08) for z in (-1.3, 0, 1.3)]; m.mat(0x35506a, .9, 0, .8); m.box(0, .035, 0, .56, .02, 3.1); return m
def ball(r=.33, c=0x9a4a5a): m = M(); m.mat(c, .4, 0, .6); a = np.linspace(-np.pi / 2, np.pi / 2, 14); m.lathe(np.stack([np.cos(a) * r, np.sin(a) * r + r], 1), seg=24); return m
def mat_(c=0x3f6a8a): m = M(); m.mat(c, .7, 0, .8); m.box(0, .03, 0, 1., .06, 2., .02); return m
def horse():
    m = M(); m.mat(0xb0563a, .45, 0, .8); m.box(0, .42, 0, .16, .2, .5, .07); m.box(0, .66, .25, .11, .34, .16, .05, rot=(-.4, 0, 0)); m.box(0, .8, .36, .1, .13, .24, .045, rot=(.3, 0, 0)); [m.cyl((s * .06, .36, z), (s * .14, .08, z * 1.25), .022, 8) for s in (-1, 1) for z in (-.2, .2)]; m.mat(0xd2b04a, .5, 0, .7); [m.tube(bez((s * .15, .14, -.5), (s * .15, .02, -.2), (s * .15, .02, .2), (s * .15, .14, .5), n=14), .02, 7) for s in (-1, 1)]; m.mat(0x3a2418, .9, 0, .6); m.box(0, .72, .15, .05, .3, .05, .02, rot=(-.4, 0, 0)); m.cyl((-.12, .68, .27), (.12, .68, .27), .012, 6); return m
def blocks(seed=0): m = M(); r = np.random.default_rng(seed); [m.mat([0xb5433a, 0x3f7fae, 0xd0a63a, 0x4f8f5a, 0xc9c2ae][i % 5], .55, 0, .6).box(*(r.normal(0, .3), .04, r.normal(0, .3)), .08, .08, .08, .006, rot=(0, r.random() * 3, 0)) for i in range(16)]; return m
def bear(c=0x8a623f):
    m = M(); s = lambda x, y, z, r, q=1.: m.mat(c, .95, 0, .8).lathe([(np.cos(a) * r, np.sin(a) * r * q) for a in np.linspace(-1.57, 1.57, 9)], x, y, z, 12)
    s(0, .12, 0, .1, 1.1); s(0, .29, .01, .08); [s(k * .065, .36, 0, .03) for k in (-1, 1)]; [s(k * .1, .15, .04, .04) for k in (-1, 1)]; [s(k * .07, .05, .09, .045) for k in (-1, 1)]; m.mat(0x111111, .2); [m.lathe([(0, -.01), (.01, 0), (0, .01)], k * .028, .305, .085, 6) for k in (-1, 1)]; m.mat(0xb99a78, .9); m.lathe([(0, -.03), (.03, 0), (0, .03)], 0, .275, .08, 10); return m
def box_(w=.4, h=.3, d=.3, c=0xa8895c): m = M(); m.mat(c, .92, 0, .85); m.box(0, h / 2, 0, w, h, d, .005); m.mat(0xc2a878, .4, 0, .6); m.box(0, h + .001, 0, .05, .002, d); return m
def radio(on=0): m = M(); wood(m, 0x6b3f26); m.box(0, .1, 0, .34, .19, .13, .02); m.mat(0x3a3128, .9, 0, .4); m.box(-.06, .1, .066, .18, .13, .004); m.mat(0xffcf70 if on else 0xc9b98a, .3, 0, .3, 3 if on else 0); m.box(.1, .13, .066, .1, .05, .004); steel(m); [m.cyl((x, .06, .065), (x, .06, .085), .014, 10) for x in (.075, .125)]; m.cyl((.14, .19, -.03), (.26, .5, -.05), .003, 5); return m
def cassette(): m = M(); m.mat(0x2b2f31, .4, 0, .4); m.box(0, .06, 0, .3, .11, .16, .015); m.mat(0x121516, .15, 0, .2); m.box(-.03, .116, 0, .16, .004, .1); plas(m, 0x8e9696); [m.box(-.1 + i * .04, .115, .062, .032, .012, .025, .004) for i in range(6)]; return m
def tape(): m = M(); m.mat(0x39413f, .4, 0, .2); m.box(0, .006, 0, .1, .011, .064, .002); m.mat(0xe7e0c6, .8, 0, .2); m.box(0, .0122, -.006, .085, .001, .034, .0002); return m
def bowl(full=1): m = M(); m.mat(0xd9dcd6, .2, .1, .3); m.lathe([(0, .008), (.045, .008), (.05, 0), (.05, .01), (.085, .055), (.09, .07), (.085, .068), (.06, .03)], seg=24); m.mat(0xe5dcc0, .35, 0, 0); m.lathe([(0, .056), (.08, .056)], seg=24) if full else None; steel(m); m.box(.02, .078, 0, .2, .004, .014, .002, rot=(0, .4, .05)); return m
def gift(): m = M(); m.mat(0x35608a, .35, 0, .1); m.box(0, .09, 0, .2, .18, .2, .004); m.mat(0xe9dfc2, .3, .1, .05); m.box(0, .09, 0, .204, .182, .028, .002); m.box(0, .09, 0, .028, .182, .204, .002); [m.tube(bez((0, .18, 0), (s * .1, .28, .03), (s * .12, .17, .02), (0, .185, 0), n=12), .006, 6) for s in (-1, 1)]; return m
def globe():
    m = M(); m.mat(0x5a3a24, .3, 0, .1); m.lathe([(0, 0), (.065, 0), (.068, .015), (.055, .045), (.05, .05), (0, .05)], seg=26); m.mat(0x2f7f9a, .2, 0, 0); m.lathe([(0, .062), (.045, .06), (.05, .05)], seg=26); m.mat(0xe9dfc2, .7, 0, 0); m.box(.012, .075, 0, .02, .012, .035, .004); m.box(.012, .095, 0, .002, .04, .024, .0005); m.mat(0xb3261e, .5); m.lathe([(0, .06), (.008, .06), (.006, .1), (0, .108)], -.025, 0, -.01, 10); return m
def cot(): m = M(); steel(m); [m.tube(round_path([(s * .36, 0, -.7), (s * .36, .36, -.75), (s * .36, .36, .85), (s * .36, 0, .8)], .06), .014, 7) for s in (-1, 1)]; m.mat(0x4d5a45, .95, 0, .7); m.surf(lambda u, v: ((u - .5) * .72, .37 - .03 * np.sin(u * np.pi) * np.sin(v * np.pi), -.92 + v * 1.86), 10, 16); cloth(m, 0xc9c6b8); m.box(0, .41, -.72, .46, .09, .28, .04); return m
def blanket(c=0x7a5a4a, seed=3): m = M(); w = wrinkle(seed, .035, 3); cloth(m, c); m.surf(lambda u, v: ((u - .5) * .85 + .05 * w(v, u), .42 - np.clip(np.abs(u - .5) * 2 - .8, 0, 1) * 1.2 + w(u * 2, v * 2), -.35 + v * 1.25), 24, 30); return m
def sheetbody(L=1.7, seed=5, c=0xdfe2dd, H=.24):
    """흰 천을 덮은 사람 형체. 머리 -z"""
    m = M(); w = wrinkle(seed, .02, 5); cloth(m, c)
    def f(u, v):
        x, z = (u - .5) * .92, (v - .5) * (L + .25); g = lambda cx, cz, sx, sz, h: h * np.exp(-(((x - cx) / sx) ** 2 + ((z - cz) / sz) ** 2)); s = L / 1.7
        h = np.maximum.reduce([g(0, -.76 * s, .11, .13, H * .9), g(0, -.42 * s, .22, .27, H * .95), g(0, -.05 * s, .19, .3, H * .8), g(-.09, .35 * s, .09, .42, H * .62), g(.09, .35 * s, .09, .42, H * .62), g(-.09, .79 * s, .06, .08, H * .95), g(.09, .79 * s, .06, .08, H * .95)]); return x + w(v, u) * .4, h + w(u * 2, v * 2) * .5 * (.4 + h * 3) - np.clip(np.abs(x) - .4, 0, 1) * .5 + .008, z
    m.surf(f, 34, 60); return m
def scarf(): m = M(); w = wrinkle(9, .02, 4); cloth(m, 0xb04a4a); m.surf(lambda u, v: ((u - .5) * .17 + .05 * np.sin(v * 5), .02 + np.abs(w(u, v * 2)) + .012 * np.sin(u * 50) * .4, (v - .5) * .8), 14, 40); m.mat(0xd9c9a0, .4); [m.cyl((-.12 + i * .05, .05, .36), (.14 + i * .03, .07, .46), .004, 6) for i in (0, 1)]; m.mat(0xb04a4a, .95); m.lathe([(np.cos(a) * .055, np.sin(a) * .055 + .055) for a in np.linspace(-1.57, 1.57, 9)], .2, 0, .35, 14); return m
def helmet(): m = M(); m.mat(0xc9a32e, .4, 0, .8); m.lathe([(np.cos(a) * .13, np.sin(a) * .13 + .02) for a in np.linspace(0, 1.57, 10)] , seg=24); m.lathe([(.13, .02), (.17, .012), (.17, .006), (.128, .01)], seg=24); m.mat(0x2a2a2a, .4); m.box(0, .08, .125, .05, .05, .04, .012); return m
def frame(w=.18, h=.24): m = M(); wood(m, 0x4a3020); [m.box(s * w / 2, h / 2, 0, .016, h, .014, .003) for s in (-1, 1)]; [m.box(0, h / 2 + s * h / 2, 0, w + .016, .016, .014, .003) for s in (-1, 1)]; m.mat(0xd8d2b8, .7); m.box(0, h / 2, -.004, w, h, .004, .0005); return m
def debris(seed=0, n=26, r0=.7):
    m = M(); r = np.random.default_rng(seed)
    for _ in range(n): q = abs(r.normal(0, r0 * .5)); t = r.random() * 6.28; s = r.exponential(.035) + .012; m.mat([0xb7b2a4, 0x8d8576, 0xa39c8b, 0x6d6457][r.integers(4)], .95, 0, .5); m.box(np.cos(t) * q, s * .25, np.sin(t) * q, s * r.uniform(1, 2.4), s * r.uniform(.4, .8), s * r.uniform(.8, 1.8), s * .12, rot=(r.normal(0, .3), r.random() * 6, r.normal(0, .3)))
    return m
def ctile(seed=0): m = M(); r = np.random.default_rng(seed); m.mat(0xb9b5a8, .95, 0, .9); m.box(0, .02 + r.random() * .02, 0, .58, .016, .58 * r.uniform(.5, 1), .003, rot=(r.normal(0, .06), r.random() * 6, r.normal(0, .06))); m.put(debris(seed + 9, 10, .4)); return m
def papers(seed=0, n=7, r0=.6):
    m = M(); r = np.random.default_rng(seed)
    for _ in range(n): x, z = r.normal(0, r0 * .5, 2); t = r.random() * 6.28; k = r.uniform(.0, .03); m.mat([0xd9d3c0, 0xcfc8b2, 0xe0dccd][r.integers(3)], .92, 0, .7); m.surf(lambda u, v: (x + np.cos(t) * (u - .5) * .21 - np.sin(t) * (v - .5) * .297, .004 + k * (u - .5) ** 2 * 4 + k * .5 * np.sin(v * 4), z + np.sin(t) * (u - .5) * .21 + np.cos(t) * (v - .5) * .297), 4, 4)
    return m
def handrail(L): m = M(); wood(m, 0xa98a5e); m.box(0, .86, .055, L, .11, .03, .012); steel(m); [m.box(x, .86, .02, .04, .05, .045, .006) for x in np.arange(-L / 2 + .15, L / 2, .9)]; return m
def exitsign(): m = M(); m.mat(0x2fd37a, .4, 0, .15, 4); m.box(0, 0, 0, .4, .17, .05, .008); return m
def rsign(): m = M(); paint(m, 0xdfe3dd); m.box(0, 0, .16, .012, .2, .3, .004); steel(m); m.box(0, .06, 0, .02, .1, .03); return m
def board(w=1.2, h=.9, c=0x9a7a50): m = M(); m.mat(c, .95, 0, .7); m.box(0, 0, .012, w, h, .016); steel(m, 0xa9aeae); [m.box(0, s * h / 2, .015, w + .03, .03, .03) for s in (-1, 1)]; [m.box(s * w / 2, 0, .015, .03, h + .03, .03) for s in (-1, 1)]; return m
def mirror(): m = M(); steel(m); [m.box(0, s * .3, .012, .47, .02, .025) for s in (-1, 1)]; [m.box(s * .225, 0, .012, .02, .6, .025) for s in (-1, 1)]; m.mat(0x5a6266, .3); m.box(0, 0, .004, .45, .6, .006); return m
def candle(): m = M(); m.mat(0xe9e2cc, .4, 0, 0); m.lathe([(0, 0), (.02, 0), (.021, .07), (.016, .075), (0, .068)], seg=14); steel(m); m.lathe([(0, -.004), (.05, -.004), (.055, .01), (.05, .008), (0, .0)], seg=20); return m
def xray():
    m = M(); paint(m, 0xcdd2cf); m.box(0, .72, 0, .75, .12, 2.1, .03); m.box(0, .35, 0, .5, .62, 1.3, .03); m.cyl((-.6, 0, -.3), (-.6, 2.6, -.3), .06, 12); m.box(-.3, 1.75, -.3, .7, .12, .12, .02); m.box(.05, 1.62, -.3, .34, .28, .3, .03); m.mat(0x2a2f31, .4); m.lathe([(.07, -.16), (.1, -.2), (.09, -.2), (.06, -.16)], .05, 1.6, -.3, 14); return m
def viewbox(on=0): m = M(); paint(m, 0xc6cac4); m.box(0, 0, .04, 1.1, .5, .08, .01); m.mat(0xeaf6ff if on else 0xb9c2c4, .3, 0, .4, 3 if on else 0); m.box(0, 0, .082, 1.02, .42, .004, .001); return m
def tank(): m = M(); m.mat(0x3a7a52, .4, .2, .8); m.lathe([(0, 0), (.1, 0), (.11, .02), (.11, 1.1), (.07, 1.24), (.03, 1.28), (0, 1.28)]); steel(m); m.cyl((0, 1.27, 0), (0, 1.38, 0), .02, 8); m.cyl((-.05, 1.35, 0), (.05, 1.35, 0), .014, 8); return m
def bags(n=9, seed=0): m = M(); r = np.random.default_rng(seed); [m.mat([0x9b8c68, 0x8c7f5e, 0xa39470][i % 3], .95, 0, .8).box((i % 3 - 1) * .52 + (i // 3 % 2) * .2 + r.normal(0, .03), .09 + (i // 3) * .15, r.normal(0, .03), .5, .17, .32, .07, rot=(0, r.normal(0, .1), r.normal(0, .05))) for i in range(n)]; return m
def torch(): m = M(); m.mat(0x24282a, .35, .5, .2); m.put(M().mat(0x23272a, .32, .6, .15).lathe([(0, 0), (.017, 0), (.018, .005), (.017, .11), (.02, .125), (.03, .15), (.031, .175), (.028, .178), (.026, .165)], seg=22), tilt=(90, 0, 0)); m.mat(0xfff4d6, .1, 0, 0, 3); m.put(M().mat(0xfff4d6, .1, 0, 0, 3).lathe([(0, .166), (.026, .168)], seg=18), tilt=(90, 0, 0)); m.mat(0xb3261e, .4); m.box(0, .02, .07, .01, .005, .022, .002); return m
def book(c=0x2f4a3f): m = M(); m.mat(c, .6, 0, .5); m.box(0, .004, 0, .23, .006, .31, .002); m.mat(0xe4decb, .9, 0, .4); m.box(0, .016, 0, .22, .018, .3, .002); return m
def cup(): m = M(); m.mat(0xcfd4cf, .25, 0, .5); m.lathe([(0, .004), (.035, 0), (.04, .09), (.036, .09), (.032, .01), (0, .01)], seg=18); m.tube(bez((.038, .075, 0), (.075, .08, 0), (.07, .02, 0), (.036, .025, 0), n=9), .005, 6); return m
def toolbox(): m = M(); m.mat(0xa3231c, .4, .2, .8); m.box(0, .1, 0, .44, .19, .2, .012); steel(m); m.tube(round_path([(-.12, .19, 0), (-.12, .25, 0), (.12, .25, 0), (.12, .19, 0)], .02), .008, 7); [m.box(s * .13, .15, .102, .03, .04, .01) for s in (-1, 1)]; return m
def cable(pts, r=.012, c=0xd96a1a): m = M(); m.mat(c, .5, 0, .2); m.tube(round_path(pts, .25, 7), r, 6); return m
def pole(): m = M(); steel(m); m.cyl((0, 0, 0), (0, 1.5, 0), .012, 8); return m
def bags2(): return bags(6, 4)
def jerry(c=0x9a2a1e):
    """기름통"""
    m = M(); m.mat(c, .42, .15, .9); m.box(0, .2, 0, .34, .38, .17, .035); m.box(0, .2, .088, .2, .22, .012, .01); m.box(0, .2, -.088, .2, .22, .012, .01); m.tube(round_path([(-.11, .385, 0), (-.11, .44, 0), (.05, .44, 0), (.05, .385, 0)], .025), .011, 7); m.mat(0x24282a, .5, .2, .4); m.cyl((.12, .38, 0), (.145, .435, 0), .026, 12); return m
def ambu():
    """손으로 짜는 호흡 주머니. 마스크는 -x"""
    m = M(); m.mat(0x3f7f96, .38, 0, .25); m.put(M().mat(0x3f7f96, .38, 0, .25).lathe([(0, -.11), (.02, -.11), (.034, -.095), (.058, -.05), (.062, 0), (.058, .05), (.034, .095), (.02, .11), (0, .11)], seg=28), tilt=(0, 0, 90)); m.mat(0xd8dedc, .3, 0, .1); m.cyl((-.105, 0, 0), (-.165, 0, 0), .017, 14); m.cyl((-.15, 0, 0), (-.15, -.045, 0), .014, 12); m.mat(0x9fd0dc, .16, 0, .1); m.lathe([(.016, 0), (.03, -.012), (.05, -.04), (.052, -.052), (.046, -.055)], -.15, -.045, 0, 24); m.mat(0xb9c4c2, .5, 0, .1); m.cyl((.105, 0, 0), (.14, 0, 0), .014, 12); return m
def boat():
    """종이배"""
    m = M(); m.mat(0xe9e4d2, .9, 0, .1); a = [(-.075, .03, 0), (.075, .03, 0), (0, 0, .024), (0, 0, -.024), (-.03, .0, 0), (.03, 0, 0), (0, .068, 0)]
    m.surf(lambda u, v: (-.075 + .15 * u, .03 * np.abs(u * 2 - 1) ** 1.5 + v * .022, (.028 * np.sin(np.pi * u)) * (.35 + .65 * v)), 12, 3); m.surf(lambda u, v: (-.075 + .15 * u, .03 * np.abs(u * 2 - 1) ** 1.5 + v * .022, -(.028 * np.sin(np.pi * u)) * (.35 + .65 * v)), 12, 3); m.surf(lambda u, v: ((u - .5) * .062 * (1.03 - v), .012 + v * .06, .003 * (1.03 - v)), 4, 6); m.surf(lambda u, v: ((u - .5) * .062 * (1.03 - v), .012 + v * .06, -.003 * (1.03 - v)), 4, 6); return m
def yarn(c=0xb3261e): m = M(); m.mat(c, .95, 0, .2); m.sph(0, .045, 0, .045) if hasattr(m, 'sph') else m.lathe([(0, 0), (.028, .008), (.044, .03), (.046, .046), (.042, .064), (.026, .084), (0, .09)], seg=20); return m
def linebag(): m = M(); m.mat(0x5a5f52, .95, 0, .5); m.box(0, .16, 0, .42, .3, .2, .06); m.tube(bez((-.12, .3, 0), (-.1, .46, 0), (.1, .46, 0), (.12, .3, 0), n=12), .011, 7); return m
def shoes(c=0x20211f): m = M(); m.mat(c, .5, 0, .6); [m.box(s * .062, .035, 0, .085, .06, .26, .025) for s in (-1, 1)]; [m.box(s * .062, .075, -.06, .08, .06, .13, .028) for s in (-1, 1)]; return m
def bunch(): m = M(); m.mat(0xd8c9a8, .9, 0, .1); m.lathe([(0, 0), (.02, 0), (.055, .16), (.05, .17), (0, .1)], seg=14); [(m.mat(c, .9, 0, .1), m.lathe([(0, .0), (.018, .008), (.022, .022), (0, .034)], np.cos(i * 1.7) * .03, .165 + (i % 3) * .008, np.sin(i * 1.7) * .03, 10)) for i, c in enumerate((0xf0ece0, 0xe9d9e2, 0xf0ece0, 0xf2e2b0, 0xf0ece0, 0xe9d9e2, 0xf0ece0))]; return m

def lock():
    """스위치를 덮은 쇠 덮개와 맹꽁이자물쇠"""
    m = M(); m.mat(0x59626a, .38, .65, .7); m.box(0, .005, .045, .15, .2, .1, .008); m.box(.085, -.04, .05, .03, .05, .03, .004); m.mat(0xb58a3a, .3, .7, .35); m.box(.03, -.125, .115, .07, .06, .03, .008); steel(m); m.tube(bez((.01, -.1, .115), (.01, -.03, .115), (.05, -.03, .115), (.05, -.1, .115), n=12), .006, 8); m.mat(0x1c1f20, .4); [m.cyl((.006 + i * .016, -.125, .129), (.006 + i * .016, -.125, .134), .006, 8) for i in range(4)]; return m
