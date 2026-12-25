"""MakeHuman(에셋 CC0)로 사람을 만든다. people.py <makehuman data 폴더> [이름...]"""
import numpy as np, json, sys, os, gzip
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from layout import pack
D = sys.argv[1]; OUT = '../../public/hospital/people'; os.makedirs(OUT, exist_ok=True)
base = np.load(f'{D}/3dobjs/base.npz', allow_pickle=True); BC, BF, BU, BFU = base['coord'].astype(float), base['fvert'], base['texco'], base['fuvs']; TG = np.load(f'{D}/targets.npz')
SK = json.load(open(f'{D}/rigs/default.mhskel')); WT = json.load(open(f'{D}/rigs/default_weights.mhw'))['weights']
KEEP = {'root': 'root', 'spine05': 'sp0', 'spine03': 'sp1', 'spine01': 'sp2', 'neck01': 'neck', 'head': 'head', 'jaw': 'jaw'}
for s in 'LR':
    KEEP |= {f'clavicle.{s}': f'clav{s}', f'upperarm01.{s}': f'uarm{s}', f'lowerarm01.{s}': f'larm{s}', f'wrist.{s}': f'hand{s}', f'upperleg01.{s}': f'uleg{s}', f'lowerleg01.{s}': f'lleg{s}', f'foot.{s}': f'foot{s}', f'eye.{s}': f'eye{s}'} | {f'finger{i}-{j}.{s}': f'f{i}{j}{s}' for i in range(1, 6) for j in range(1, 4)}
PAR = {k: v['parent'] for k, v in SK['bones'].items()}
def under(b, r):
    while b: 
        if b == r: return True
        b = PAR[b]
    return False
FACE = [b for b in PAR if under(b, 'head') and b not in KEEP and not b.startswith(('tongue', 'temporalis01'))]
KEEP |= {b: 'F' + b.replace('.', '') for b in sorted(FACE, key=lambda b: sum(under(b, q) for q in PAR))}
NAMES = list(KEEP.values())
def up(b):
    while b not in KEEP: b = PAR[b]
    return b
W = np.zeros((len(BC), len(NAMES)))
for b, l in WT.items():
    j = NAMES.index(KEEP[up(b)]) if b in PAR else 0
    for v, w in l: W[v, j] += w
W[W.sum(1) == 0, 0] = 1; W /= W.sum(1, keepdims=True)
def faces():
    """표정 단위(MakeHuman 표정 자세, CC0)를 뼈마다 회전 벡터로 옮긴다. BVH는 z가 위다"""
    from scipy.spatial.transform import Rotation as Ro
    m = json.load(open(f'{D}/poseunits/face-poseunits.json'))['framemapping']; ls = open(f'{D}/poseunits/face-poseunits.bvh').read().split('\n'); J = [l.split()[1] for l in ls if l.strip().startswith(('ROOT', 'JOINT'))]; i = next(i for i, l in enumerate(ls) if l.startswith('Frame Time')); o = {}
    for k, l in zip(m, ls[i + 1:]):
        v = np.array(l.split(), float)[3:].reshape(-1, 3); q = {}
        for b, r in zip(J, v):
            if np.abs(r).max() < .15 or b not in KEEP or not under(b, 'head'): continue
            x, y, z = Ro.from_euler('XYZ', r, degrees=True).as_rotvec(degrees=True); q[KEEP[b]] = [round(float(a), 2) for a in (x, z, -y)]
        if q and k != 'Rest': o[k] = q
    json.dump(o, open(f'{OUT}/face.json', 'w'), separators=(',', ':')); print('face', len(o), 'units', os.path.getsize(f'{OUT}/face.json'))
def target(c, name, w):
    if w and name + '.index' in TG: c[TG[name + '.index']] += TG[name + '.vector'] / 1000. * w
def human(g, age, race='asian', muscle=0., fat=0., h=0., extra=()):
    """age: {young:.7, old:.3} 꼴"""
    c = BC.copy(); m = 'maxmuscle' if muscle > 0 else 'minmuscle'; f = 'maxweight' if fat > 0 else 'minweight'; T = 'targets/macrodetails/'
    for a, wa in age.items():
        target(c, f'{T}{race}-{g}-{a}', wa)
        for mm, wm in ((m, abs(muscle)), ('averagemuscle', 1 - abs(muscle))):
            for ff, wf in ((f, abs(fat)), ('averageweight', 1 - abs(fat))): target(c, f'{T}universal-{g}-{a}-{mm}-{ff}', wa * wm * wf); target(c, f"{T}height/{g}-{a}-{mm}-{ff}-{'max' if h > 0 else 'min'}height", wa * wm * wf * abs(h))
    for n, w in extra: target(c, 'targets/' + n, w)
    return c
def mhclo(path, c):
    n = os.path.basename(path); z = np.load(f'{D}/{path}/{n}.npz', allow_pickle=True); P, S, mode, dele = [], [1, 1, 1], '', np.zeros(len(BC), bool)
    for ln in open(f'{D}/{path}/{n}.mhclo'):
        t = ln.split()
        if not t or t[0][0] == '#': continue
        if t[0] in ('x_scale', 'y_scale', 'z_scale'): i = 'xyz'.index(t[0][0]); S[i] = abs(c[int(t[1]), i] - c[int(t[2]), i]) / float(t[3])
        elif t[0] == 'verts': mode = 'v'
        elif t[0] == 'delete_verts': mode = 'd'
        elif mode == 'v' and t[0].isdigit(): P.append([float(x) for x in t] if len(t) > 3 else [float(t[0])] * 3 + [1, 0, 0, 0, 0, 0])
        elif mode == 'd' and (t[0].isdigit()):
            i = 0
            while i < len(t):
                if i + 2 < len(t) and t[i + 1] == '-': dele[int(t[i]):int(t[i + 2]) + 1] = True; i += 3
                else: dele[int(t[i])] = True; i += 1
        elif mode == 'd': mode = ''
    P = np.array(P); ix = P[:, :3].astype(int); w = P[:, 3:6]; v = (c[ix] * w[..., None]).sum(1) + P[:, 6:9] * S; ww = np.clip(w, 0, None); ww /= ww.sum(1, keepdims=True); wt = (W[ix] * ww[..., None]).sum(1); return v, z['fvert'], z['texco'], z['fuvs'], wt, dele
def part(v, F, uv, FU, w, hide=None):
    """uv가 갈라지는 곳만 정점을 나눈다"""
    if hide is not None: k = ~hide[F].any(1); F, FU = F[k], FU[k]
    T = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]); U = np.concatenate([FU[:, [0, 1, 2]], FU[:, [0, 2, 3]]]); ok = (T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2]); T, U = T[ok], U[ok]
    n = np.zeros_like(v); g = np.cross(v[T[:, 1]] - v[T[:, 0]], v[T[:, 2]] - v[T[:, 0]]); [np.add.at(n, T[:, i], g) for i in range(3)]; n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    key = T.ravel().astype(np.int64) * 100000 + U.ravel(); u, inv = np.unique(key, return_inverse=True); vi, ui = u // 100000, u % 100000; W4 = w[vi]; o = np.argsort(-W4, 1)[:, :4]; q = np.take_along_axis(W4, o, 1); q /= q.sum(1, keepdims=True); q = np.round(q * 255).astype(int); q[:, 0] += 255 - q.sum(1)
    return v[vi], n[vi], uv[ui], o.astype('u1'), q.astype('u1'), inv.reshape(-1, 3).astype('u4')
def tex(im, name, s=1024, q=82): im = im.resize((s, s), Image.LANCZOS) if max(im.size) != s else im; im.save(f'{OUT}/{name}.webp', quality=q, method=6)
def recolor(im, col, con=1., lift=0., keep=None):
    """밝기만 남기고 색을 바꾼다"""
    im = im.convert('RGBA'); a = np.asarray(im, float) / 255; l = a[..., :3] @ [.3, .59, .11]; m = l[a[..., 3] > .5].mean(); l = np.clip((l / m - 1) * con + 1 + lift, 0, 2.2); r = np.clip(l[..., None] * (np.array(col) / 255), 0, 1)
    if keep is not None: r = r * (1 - keep[..., None]) + a[..., :3] * keep[..., None]
    return Image.fromarray((np.concatenate([r, a[..., 3:]], -1) * 255).astype('u1'))
def T_(p): return Image.open(f'{D}/{p}')
TALL = dict(care=1.58, nurse=1.63, man=1.75, p301=1.5, p302=1.66, p303=1.76, p304=1.6, p305=1.56, p306=1.3, p307=1.22, ijun=1.72, seo=1.7, oh=1.71, w301=1.47, w302=1.64, w303=1.76, w304=1.59, w305=1.54, w306=1.74, wsj=1.63, wman=1.74)
def save(name, c, parts, meta={}):
    body = BF[np.asarray(base['group']) == 0] if False else None; used = c[:13380]; y0 = used[:, 1].min(); s = TALL[name] / (used[:, 1].max() - y0); off = np.array([0, y0, 0]); arr, info = {}, []
    J = {k: c[v].mean(0) for k, v in SK['joints'].items()}; bones = [dict(n=KEEP[b], p=NAMES.index(KEEP[up(PAR[b])]) if PAR[b] else -1, h=[round(float(x), 5) for x in (J[SK['bones'][b]['head']] - off) * s], t=[round(float(x), 5) for x in (J[SK['bones'][b]['tail']] - off) * s]) for b in KEEP]
    for i, (pn, t, P, kw) in enumerate(parts):
        v, n, uv, bi, bw, f = P; arr |= {f'p{i}': ((v - off) * s).astype('f4'), f'n{i}': np.c_[np.round(n * 127), np.zeros(len(n))].astype('i1'), f'u{i}': uv.astype('f4'), f'b{i}': bi, f'w{i}': bw, f'i{i}': f.ravel()}; info.append(dict(n=pn, tex=t, **kw))
    pack(f'/tmp/_q{name}.bin', dict(bones=bones, parts=info, height=round(float((used[:, 1].max() - y0) * s), 3), **meta), arr); open(f'{OUT}/{name}.binz', 'wb').write(gzip.compress(open(f'/tmp/_q{name}.bin', 'rb').read(), 9, mtime=0)); print(name, 'height', round(float((used[:, 1].max() - y0) * s), 2), 'tris', sum(len(p[2][5]) for p in parts), flush=True)
ISBODY = np.zeros(len(BF), bool); ISBODY[(BF < 13380).all(1)] = True
def normals(v, F):
    T = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]); n = np.zeros_like(v); g = np.cross(v[T[:, 1]] - v[T[:, 0]], v[T[:, 2]] - v[T[:, 0]]); [np.add.at(n, T[:, i], g) for i in range(3)]; return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)
def loosen(v, F, amt=.1, it=14, sel=None):
    """몸에 붙은 옷을 펴서 띄운다. 가장자리는 그대로 둔다"""
    E = np.concatenate([F[:, [i, (i + 1) % 4]] for i in range(4)]); E = E[E[:, 0] != E[:, 1]]; k, c = np.unique(np.sort(E, 1), axis=0, return_counts=True); edge = np.zeros(len(v), bool); edge[k[c == 1].ravel()] = True; m = ~edge if sel is None else ~edge & sel; o = v.copy()
    for _ in range(it):
        a, d = np.zeros_like(o), np.zeros(len(o)); [(np.add.at(a, k[:, i], o[k[:, 1 - i]]), np.add.at(d, k[:, i], 1)) for i in (0, 1)]; q = a / np.maximum(d, 1)[:, None]; o[m] = o[m] * .4 + q[m] * .6
    n = normals(o, F); f = np.where(m, 1., .35 if sel is None else 0); return o + n * amt * f[:, None]
def skirt(c, v, F, y0, y1, flare=.55, n=72, r=26, seed=2):
    """허리에서 무릎 아래까지. 옆모습은 몸에서 재고 주름은 아래로 갈수록 깊어진다"""
    rg = np.random.default_rng(seed); ph = rg.uniform(0, 6.28, 4); th = np.linspace(0, 2 * np.pi, n, endpoint=False); cz = v[np.abs(v[:, 1] - y0) < .4][:, 2].mean(); P, U, WW = [], [], []; R = np.zeros(n); L, Rr = NAMES.index('ulegL'), NAMES.index('ulegR'); LL, RL = NAMES.index('llegL'), NAMES.index('llegR'); side = 1 if c[SK['joints'][SK['bones']['upperleg01.L']['head']]].mean(0)[0] > 0 else -1
    for i in range(r + 1):
        t = i / r; y = y0 + (y1 - y0) * t; b = v[np.abs(v[:, 1] - y) < .28]; b = b[np.abs(b[:, 0]) < 2.6]; d = np.stack([np.sin(th), np.cos(th)], 1); sup = (d @ np.stack([b[:, 0], b[:, 2] - cz], 0)).max(1) if len(b) and t < .55 else np.zeros(n); R = np.maximum(R, sup + .12); q = R + flare * t ** 1.2; fold = sum(np.sin(k * th + ph[j]) * a for j, (k, a) in enumerate(((7, .5), (11, .3), (17, .2)))) * .16 * t ** .8; q = q + fold
        P.append(np.stack([np.sin(th) * q, np.full(n, y + .05 * np.sin(5 * th) * t), np.cos(th) * q + cz], 1)); U.append(np.stack([np.arange(n) / n, np.full(n, 1 - t)], 1)); x = P[-1][:, 0] * side; s = np.clip(x / 1.1 * .5 + .5, 0, 1); s = s * s * (3 - 2 * s); k = np.clip(t * 1.5 - .12, 0, 1) * .82; kn = np.clip((t - .72) / .28, 0, 1) * .25; w = np.zeros((n, len(NAMES))); w[:, 0] = 1 - k; w[:, L] = k * s * (1 - kn); w[:, Rr] = k * (1 - s) * (1 - kn); w[:, LL] = k * s * kn; w[:, RL] = k * (1 - s) * kn; WW.append(w)
    id = np.arange((r + 1) * n).reshape(r + 1, n); a, b = id[:-1], id[1:]; Q = np.stack([a, b, np.roll(b, -1, 1), np.roll(a, -1, 1)], -1).reshape(-1, 4); uu = np.concatenate([np.stack([np.arange(n + 1) / n, np.full(n + 1, 1 - i / r)], 1) for i in range(r + 1)]); iu = np.arange((r + 1) * (n + 1)).reshape(r + 1, n + 1); QU = np.stack([iu[:-1, :-1], iu[1:, :-1], iu[1:, 1:], iu[:-1, 1:]], -1).reshape(-1, 4); return np.concatenate(P), Q, uu, QU, np.concatenate(WW)
def nurse_wear(c, P):
    """흰 원피스 간호복에 남색 카디건"""
    v, F, uv, FU, w, d = mhclo(C + 'female_casualsuit01', c); jy = lambda b: c[SK['joints'][SK['bones'][b]['head']]].mean(0)[1]; hip, knee, neck = jy('upperleg01.L'), jy('lowerleg01.L'), jy('neck01'); waist = hip + 1.15; top = v[:, 1] > hip - .2; v1 = loosen(v, F, .1, 22, top); tex(nurse_cloth(), 'nurse_cloth', 1024); P.append(('nurse_cloth', 'nurse_cloth', part(v1, F, uv, FU, w), dict(rough=.9, double=True)))
    S = skirt(c, v1, F, waist, knee - .55); y, x = np.mgrid[:512, :512]; r = np.random.default_rng(4); from scipy.ndimage import gaussian_filter as G; k = G(r.normal(size=(512, 512)), (60, 5)); k = k / k.std(); im = np.array((214, 220, 219.)) * (1 + k * .025 - .16 * (y / 512) ** 3 * .5 + r.normal(size=(512, 512)) * .012)[..., None]; im[6:16] *= .8; im[486:488] *= .82; im[:, 252:255] *= .85; im[498:] *= .94; st = np.exp(-(((x - 330) / 40.) ** 2 + ((y - 400) / 55.) ** 2)) * .45; im = im * (1 - st[..., None]) + np.array((120, 84, 62)) * st[..., None]; tex(Image.fromarray(np.clip(im, 0, 255).astype('u1')), 'nurse_skirt', 512); P.append(('nurse_skirt', 'nurse_skirt', part(*S), dict(rough=.9, double=True)))
    v2, F2, uv2, FU2, w2, _ = mhclo(C + 'female_elegantsuit01', c); t2 = v2[:, 1] > hip - .5; q = loosen(v2, F2, .2, 12, t2); m = q[F2].mean(1); nz = normals(q, F2); ov = .3 + np.clip((neck - q[:, 1]) / 4., 0, 1) * .42; near = (nz[:, 2] > .05) & (np.abs(q[:, 0]) < ov) & (q[:, 1] < neck + .3); keep = (m[:, 1] > hip - .25) & ~near[F2].all(1); q[near, 0] = np.where(q[near, 0] < 0, -1, 1) * ov[near]; tex(fabric(dif('female_elegantsuit01'), (44, 54, 86), 'knit'), 'nurse_card', 1024); P.append(('nurse_card', 'nurse_card', part(q, F2[keep], uv2, FU2[keep], w2), dict(rough=.97, double=True))); return d
def bangs(v, e):
    """눈을 가리는 앞머리를 눈썹 위로 걷어 올린다"""
    ye, ze = e[:, 1].mean(), e[:, 2].max(); yb = ye + .3; x = np.abs(v[:, 0] - e[:, 0].mean()); k = np.clip((.98 - x) / .3, 0, 1); k = k * k * (3 - 2 * k) * np.clip((v[:, 2] - (ze - .75)) / .35, 0, 1); q = v.copy(); lo = v[:, 1] < yb
    q[lo, 1] = v[lo, 1] + (yb + (v[lo, 1] - yb) * .1 - v[lo, 1]) * k[lo]; return q
def make(name, c, skin, hair, haircol, clothes=(), eyes=True, hide=True, sk_edit=None, lash=True, size=1024):
    dele = np.zeros(len(BC), bool); P = []
    if name == 'nurse': dele |= nurse_wear(c, P)
    for path, t, im in clothes:
        v, F, uv, FU, w, d = mhclo(path, c); dele |= d
        if im is not None: tex(im, t, 1024)
        P.append((t, t, part(v, F, uv, FU, w), dict(rough=.9, double=True)))
    im = T_(f'skins/textures/{skin}.png').convert('RGB'); im = sk_edit(im) if sk_edit else im; tex(im, name + '_skin', 2048 if name in ('nurse', 'man', 'seo', 'wsj') else size, 84)
    P.insert(0, ('body', name + '_skin', part(c, BF[ISBODY], BU, BFU[ISBODY], W, dele if hide else None), dict(rough=.52, skin=1)))
    if eyes: v, F, uv, FU, w, _ = mhclo('eyes/low-poly', c); P.append(('eyes', 'eye', part(v, F, uv, FU, w), dict(rough=.12)))
    if lash:
        for q, t in (('eyebrows/eyebrow009', 'brow'), ('eyelashes/eyelashes02', 'lash')): v, F, uv, FU, w, _ = mhclo(q, c); P.append((t, t, part(v, F, uv, FU, w), dict(rough=.8, alpha=.35 if t == 'brow' else .6, double=True)))
    if hair: v, F, uv, FU, w, _ = mhclo('hair/' + hair, c); v = bangs(v, mhclo('eyes/low-poly', c)[0]) if hair in ('bob01', 'bob02', 'short03') else v; t = f'{name}_hair'; tex(recolor(T_(f'hair/{hair}/{hair}_diffuse.png'), haircol, .8), t, 1024 if name == 'nurse' else 512, 88); P.append(('hair', t, part(v, F, uv, FU, w), dict(rough=.5, alpha=.45, double=True)))
    save(name, c, P)
tex(T_('eyes/materials/brown_eye.png').convert('RGB'), 'eye', 256); tex(recolor(T_('eyebrows/eyebrow009/eyebrow009.png'), (28, 22, 20)), 'brow', 256); tex(recolor(T_('eyelashes/eyelashes02/eyelashes02.png'), (18, 14, 14)), 'lash', 256)
def pale(k=.35, tint=(214, 200, 190), dark=1.):
    def f(im): a = np.asarray(im, float); l = a.mean(-1, keepdims=True); a = a * (1 - k) + (l * .5 + np.array(tint) * .5) * k; return Image.fromarray(np.clip(a * dark, 0, 255).astype('u1'))
    return f
C = 'clothes/'; dif = lambda n: T_(f'{C}{n}/{n}_diffuse.png')
def fabric(src, col, kind, n=1024, seed=1):
    """옷감을 새로 짠다: 원본의 주름만 옅게 남기고 무늬와 박음질은 직접 그린다"""
    from scipy.ndimage import gaussian_filter as G
    r = np.random.default_rng(seed); im = src.convert('RGBA').resize((n, n), 1); a = np.asarray(im, float); l = a[..., :3] @ [.3, .59, .11]; m = a[..., 3] > 128; top = np.zeros((n, n), bool); top[:int(n * .425)] = True
    f = np.zeros((n, n))
    for s, k in ((60, 1.), (26, .8), (11, .5)): q = G(r.normal(size=(n, n)), (s * .5, s)); f += q / q.std() * k
    f = np.abs(f) ** .8; f = f / f.max(); w = r.normal(size=(n, n)); w = G(w, (1.2, .3)) + G(w, (.3, 1.2)); w /= w.std()
    lo = G(np.where(m, l, 0), 14) / (G(m.astype(float), 14) + .02); d = np.where(top, 0, np.clip((G(l, 2) - lo) / 90, -.5, .5)); v = 1 - f * .2 + d * .35 + w * .012; o = v[..., None] * np.array(col, float); y, x = np.mgrid[:n, :n]
    if kind == 'gown':
        g = 26; k = (((x + (y // g % 2) * g // 2) % g - g / 2) ** 2 + ((y % g) - g / 2) ** 2) ** .5; ring = np.clip(1.6 - np.abs(k - 4.2), 0, 1) * .5; o = o * (1 - ring[..., None]) + ring[..., None] * np.array((112, 142, 168.))
    if kind == 'knit': o = o * (1 + .1 * np.sin(x * .9)[..., None] * (.6 + .4 * np.sin(y * .7 + (x // 7 % 2) * 3.1)[..., None]))
    im2 = Image.fromarray(np.clip(o, 0, 255).astype('u1')); from PIL import ImageDraw; dr = ImageDraw.Draw(im2); S = n / 800; dk = tuple(int(c * .74) for c in col); R = lambda *q: tuple(int(v * S) for v in q)
    if kind == 'nurse':
        dr.line(R(424, 186, 716, 186), fill=dk, width=2); [dr.ellipse(R(x - 3, 189, x + 3, 195), fill=(206, 210, 206), outline=dk) for x in range(450, 710, 42)]
        dr.rectangle(R(600, 226, 648, 270), outline=dk, width=2); dr.line(R(640, 226, 640, 270), fill=dk, width=2); dr.rectangle(R(632, 236, 668, 240), fill=(28, 34, 60)); dr.rectangle(R(632, 246, 664, 249), fill=(140, 30, 30)); dr.rectangle(R(612, 112, 634, 158), fill=(240, 240, 236), outline=(90, 110, 104)); dr.rectangle(R(628, 112, 634, 158), fill=(52, 104, 92)); [dr.line(R(622, 120 + i * 9, 622, 125 + i * 9), fill=(40, 44, 44), width=4) for i in range(3)]
    return Image.fromarray(np.concatenate([np.asarray(im2.filter(__import__('PIL.ImageFilter', fromlist=['x']).GaussianBlur(.5))), np.full((n, n, 1), 255, 'u1')], -1))
nurse_cloth = lambda: fabric(dif('female_casualsuit01'), (212, 218, 214), 'nurse')
def jacket(coat, shirt, pants, mud=0., seed=5):
    """겉옷 한 벌을 색만 바꿔 여러 사람에게 입힌다: 겉옷, 속옷, 바지를 원본의 색으로 가른다"""
    from scipy.ndimage import gaussian_filter as G
    a = np.asarray(dif('male_casualsuit05').convert('RGB').resize((1024, 1024), 1), float); l = a @ [.3, .59, .11]; r, g, b = a[..., 0], a[..., 1], a[..., 2]; pn = G((b > r * 1.12).astype(float), 3) > .5; sh = ~pn & (G((r > g * 1.18).astype(float), 3) > .5); o = np.zeros_like(a)
    for m, c in ((~pn & ~sh, coat), (sh, shirt), (pn, pants)): lo = l[m].mean(); o[m] = np.clip((l[m] / lo - 1) * .85 + 1, 0, 2)[:, None] * np.array(c, float)
    o = o * .9 + G(o, (1.2, 1.2, 0)) * .1
    if mud: rg = np.random.default_rng(seed); n = G(rg.normal(size=(1024, 1024)), 18) + G(rg.normal(size=(1024, 1024)), 5) * .35; n = np.clip(n / n.std() * .5 + mud * (1 + pn * 1.4) - .6, 0, 1)[..., None]; o = o * (1 - n) + np.array((74, 58, 42.)) * n
    return Image.fromarray(np.clip(o, 0, 255).astype('u1')).convert('RGBA')
def grey(k): return lambda c: tuple(int(x * (1 - k) + 168 * k) for x in c)
def main():
    only = sys.argv[2:]; go = lambda n: not only or n in only; AD = dict
    if go('nurse'): make('nurse', human('female', AD(young=.93, old=.07), h=-.12, fat=-.35, muscle=-.3), 'young_lightskinned_female_diffuse2', 'long01', (26, 20, 20), [(C + 'shoes05', 'nurse_shoe', recolor(dif('shoes05'), (205, 206, 202), .5))], sk_edit=pale(.3))
    if go('man'): make('man', human('male', AD(young=.72, old=.28), h=.02, muscle=-.05), 'middleage_lightskinned_male_diffuse2', 'short02', (24, 22, 22), [(C + 'male_casualsuit05', 'man_cloth', dif('male_casualsuit05')), (C + 'shoes02', 'man_shoe', recolor(dif('shoes02'), (62, 52, 44), .7))], sk_edit=pale(.12))
    gown = lambda c: fabric(dif('male_casualsuit04'), (186, 196, 194), 'gown'); fg = lambda c: fabric(dif('female_casualsuit01'), (186, 196, 194), 'gown')
    if go('p301'): make('p301', human('female', AD(young=.02, old=.98), h=-.5, fat=-.5, muscle=-.6), 'old_lightskinned_female_diffuse', 'bob02', (196, 194, 190), [(C + 'female_casualsuit01', 'gownF', fg((196, 208, 204)))], sk_edit=pale(.25))
    if go('p302'): make('p302', human('male', AD(young=.3, old=.7), h=-.2, fat=-.2, muscle=.2), 'old_lightskinned_male_diffuse', 'short02', (120, 118, 116), [(C + 'male_casualsuit04', 'gownM', gown((190, 204, 206)))], sk_edit=pale(.2))
    if go('p303'): make('p303', human('male', AD(young=.93, old=.07), fat=-.9, muscle=-.95), 'young_lightskinned_male_diffuse2', 'short04', (26, 24, 24), [(C + 'male_casualsuit04', 'gownM', None)], sk_edit=pale(.35))
    if go('p304'): make('p304', human('female', AD(young=.7, old=.3), h=-.1, fat=-.2, muscle=-.5), 'middleage_lightskinned_female_diffuse', 'bob01', (30, 24, 22), [(C + 'female_casualsuit01', 'gownF', None)], sk_edit=pale(.35))
    if go('p305'): make('p305', human('female', AD(young=.45, old=.55), h=-.3, fat=.1, muscle=-.4), 'middleage_lightskinned_female_diffuse2', 'bob02', (92, 88, 86), [(C + 'female_casualsuit01', 'gownF', None)], sk_edit=pale(.3))
    if go('p306'): make('p306', human('male', AD(child=.88, baby=.12), fat=-.3, muscle=-.4), 'young_lightskinned_male_diffuse3', 'short03', (30, 24, 22), [(C + 'male_casualsuit04', 'gownM', None)], sk_edit=pale(.35, (224, 208, 200), 1.05))
    if go('p307'): make('p307', human('female', AD(child=.86, baby=.14), fat=-.35, muscle=-.5), 'young_lightskinned_female_diffuse3', 'ponytail01', (28, 22, 22), [(C + 'female_casualsuit01', 'gownF', None)], sk_edit=pale(.55, (212, 206, 208), 1.02))
    J5 = C + 'male_casualsuit05'; shoe = [(C + 'shoes03', 'w_shoe', recolor(dif('shoes03'), (44, 40, 38), .7))]
    if go('face'): faces()
    if go('seo'): make('seo', human('male', AD(young=.38, old=.62), h=-.05, fat=.05, muscle=-.2), 'middleage_lightskinned_male_diffuse', 'short01', (112, 110, 110), [(J5, 'seo_cloth', jacket((160, 164, 163), (96, 116, 142), (58, 58, 62)))] + shoe, sk_edit=pale(.1))
    if go('oh'): make('oh', human('male', AD(young=.62, old=.38), h=-.06, fat=.3, muscle=-.1), 'middleage_lightskinned_male_diffuse', 'short04', (40, 36, 34), [(J5, 'oh_cloth', jacket((104, 88, 66), (190, 186, 172), (62, 66, 80)))] + shoe, sk_edit=pale(.08, (206, 184, 164)))
    if go('w301'): make('w301', human('female', AD(young=.0, old=1.), h=-.6, fat=-.6, muscle=-.7), 'old_lightskinned_female_diffuse', 'bob02', (222, 220, 216), [(J5, 'w301_cloth', jacket((63, 36, 38), (216, 208, 196), (74, 70, 72)))] + shoe, sk_edit=pale(.2))
    if go('w302'): make('w302', human('male', AD(young=.1, old=.9), h=-.25, fat=-.3, muscle=.05), 'old_lightskinned_male_diffuse', 'short02', (190, 188, 186), [(J5, 'w302_cloth', jacket((36, 38, 34), (150, 146, 138), (60, 56, 52)))] + shoe, sk_edit=pale(.15))
    if go('w303'): make('w303', human('male', AD(young=.72, old=.28), fat=-.95, muscle=-.98), 'young_lightskinned_male_diffuse2', 'short04', (52, 50, 50), [(J5, 'w303_cloth', jacket((23, 28, 38), (206, 206, 204), (48, 50, 58)))] + shoe, sk_edit=pale(.3))
    if go('w304'): make('w304', human('female', AD(young=.45, old=.55), h=-.1, fat=-.1, muscle=-.5), 'middleage_lightskinned_female_diffuse', 'bob02', (92, 86, 84), [(J5, 'w304_cloth', jacket((96, 88, 76), (222, 214, 206), (82, 76, 74)))] + shoe, sk_edit=pale(.22))
    if go('w305'): make('w305', human('female', AD(young=.15, old=.85), h=-.35, fat=.1, muscle=-.5), 'old_lightskinned_female_diffuse2', 'bob02', (170, 166, 164), [(J5, 'w305_cloth', jacket((51, 48, 60), (214, 208, 206), (66, 64, 70)))] + shoe, sk_edit=pale(.2))
    if go('w306'): make('w306', human('male', AD(young=1., old=0.), h=.02, fat=-.5, muscle=-.4), 'young_lightskinned_male_diffuse2', 'short03', (24, 20, 20), [(J5, 'w306_cloth', jacket((20, 23, 30), (176, 180, 186), (40, 42, 50)))] + shoe, sk_edit=pale(.2))
    if go('wsj'): make('wsj', human('female', AD(young=.62, old=.38), h=-.12, fat=-.25, muscle=-.3), 'middleage_lightskinned_female_diffuse2', 'bob01', (38, 32, 32), [(J5, 'wsj_cloth', jacket((80, 66, 50), (232, 228, 220), (52, 52, 60)))] + shoe, sk_edit=pale(.25))
    if go('care'): make('care', human('female', AD(young=.6, old=.4), h=-.25, fat=.25, muscle=-.2), 'middleage_lightskinned_female_diffuse2', 'ponytail01', (46, 36, 32), [(C + 'female_casualsuit01', 'care_cloth', fabric(dif('female_casualsuit01'), (150, 104, 112), 'plain')), (C + 'shoes05', 'care_shoe', recolor(dif('shoes05'), (205, 206, 202), .5))], sk_edit=pale(.15))
    if go('wman'): make('wman', human('male', AD(young=.4, old=.6), h=.0, fat=-.2, muscle=-.1), 'middleage_lightskinned_male_diffuse2', 'short02', (140, 138, 138), [(J5, 'wman_cloth', jacket((32, 32, 33), (128, 126, 122), (50, 50, 54)))] + shoe, sk_edit=pale(.15))
    if go('ijun'): make('ijun', human('male', AD(young=1., old=0.), h=0, fat=-.6, muscle=-.5), 'young_lightskinned_male_diffuse2', 'short03', (24, 20, 20), [(C + 'male_casualsuit04', 'ijun_cloth', fabric(dif('male_casualsuit04'), (62, 72, 92), 'plain'))], sk_edit=pale(.25))
main()
