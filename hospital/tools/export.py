"""구운 빛과 메시를 게임이 읽는 파일로 묶는다. export.py <npz 폴더> <decals.json>"""
import numpy as np, json, sys, os, gzip
from PIL import Image
from scipy.ndimage import gaussian_filter as G
import layout as Y
from denoise import denoise
SRC, OUT = sys.argv[1], '../../public/hospital'; SC = dict(A=.9, B=3.2, C=2.6, D=6.); rng = np.random.default_rng(1)
enc = lambda v, s: np.clip(np.sqrt(np.clip(v, 0, None) / s) * 255 + rng.random(v.shape) - .5 + .5, 0, 255).astype('u1')
def edge(q, n):
    """면 끝 줄은 굽는 점이 벽 너머로 나가 바깥 빛이 샌다. 안쪽 줄로 누른다"""
    q = q.copy(); h, w = q.shape[:2]
    if min(h, w) < 4 * n + 2: return q
    for i in range(n):
        for a, b in (((i,), (n,)), ((h - 1 - i,), (h - 1 - n,)), ((slice(None), i), (slice(None), n)), ((slice(None), w - 1 - i), (slice(None), w - 1 - n))): q[a] = np.minimum(q[a], q[b] * 1.04 + .001)
    return q
def smooth(px, l, size):
    """면 안에서만 뭉갠다"""
    lm, d, _ = Y.lightmap(l, 2048); k = size / 2048; pre = px.copy(); R = [tuple(int(round(t * k)) for t in (x, y, x + w, y + h)) for x, y, w, h, _ in lm.values()]
    # 면마다 따로, 가장자리를 거울처럼 늘려서 지운다. 옆 면의 빛이 번지지 않는다
    for a, b, c, e in R:
        q = edge(px[b:e, a:c], max(1, round(2 * k)))
        if min(q.shape[:2]) < 6: pre[b:e, a:c] = q; continue
        n = min(24, min(q.shape[:2]) - 1); pre[b:e, a:c] = denoise(np.pad(q, ((n, n), (n, n), (0, 0)), 'reflect'))[n:-n, n:-n]
    px = pre.astype(float); out = px.copy()
    for x, y, w, h, _ in lm.values():
        a, b, c, e = int(round(x * k)), int(round(y * k)), int(round((x + w) * k)), int(round((y + h) * k)); q = px[b:e, a:c]
        if min(q.shape[:2]) < 2: continue
        q = edge(q, max(1, round(2 * k))); Q = np.pad(q, ((2, 2), (2, 2), (0, 0)), 'edge'); q = np.minimum(q, np.maximum.reduce([Q[:-4, 2:-2], Q[4:, 2:-2], Q[2:-2, :-4], Q[2:-2, 4:]]) * 1.15 + .002); q = np.stack([G(q[..., i], .6, mode='nearest') for i in range(3)], -1); p = np.pad(q, ((3, 3), (3, 3), (0, 0)), 'edge'); y0, x0 = max(0, b - 3), max(0, a - 3); y1, x1 = min(size, e + 3), min(size, c + 3); out[y0:y1, x0:x1] = p[y0 - b + 3:y1 - b + 3, x0 - a + 3:x1 - a + 3]
    return out
def pack(name, meta, arr): Y.pack('/tmp/_p.bin', meta, arr); open(f'{OUT}/{name}.binz', 'wb').write(gzip.compress(open('/tmp/_p.bin', 'rb').read(), 9, mtime=0))
def main():
    dec = json.load(open(sys.argv[2])); os.makedirs(OUT, exist_ok=True); man = Y.meta(); man['scale'] = SC; man['decals'] = dec; man['states'] = []
    for l, (A, P, E) in enumerate(Y.data()):
        v, n, uv, uv1, room, mats, f, d = A; q, o, s = Y.qpos(v); names = sorted(set(mats)); order = np.argsort([names.index(m) for m in mats], kind='stable'); groups = []; k = 0
        for m in names: c = int((mats == m).sum()); groups.append([m, k * 3, c * 3]); k += c
        arr = dict(ap=q, an=Y.qn(n), au=uv.astype('f4'), al=np.round(uv1 * 65535).astype('u2'), ar=room, ai=f[order].astype('u4').ravel()); pv, pn, pc, pa, pf = P; q2, o2, s2 = Y.qpos(pv); rk = E[pf[:, 0], 0]; pf = pf[np.argsort(rk, kind='stable')]; rk = np.sort(rk); rg = [[int(r), int(np.searchsorted(rk, r)) * 3, int((rk == r).sum()) * 3] for r in np.unique(rk)]
        arr |= dict(pp=q2, pn=Y.qn(pn), pc=np.c_[pc, np.zeros(len(pc), 'u1')], pa=pa, pe=E, pi=pf.astype('u4').ravel()); st = []
        for S in 'ABCD':
            fn = f'{SRC}/{l}{S}.npz'
            if not os.path.exists(fn): continue
            z = np.load(fn); st.append(S); lm = z['lm'].astype(float); size = lm.shape[0]; print(l, S, size, 'max', round(float(np.percentile(lm, 99.9)), 2), 'med', round(float(np.median(lm)), 4)); im = Image.fromarray(enc(smooth(lm, l, size), SC[S])); im.save(f'{OUT}/lm{l}{S}.webp', quality=96, method=6)
            arr['v' + S] = np.c_[enc(z['vl'].astype(float), SC[S]), np.zeros(len(pv), 'u1')]; arr['b' + S] = enc(z['pl'].astype(float), SC[S]); arr['bp'] = z['pr']
        man['states'].append(st); pack(f'L{l}', dict(ap=[o, s], pp=[o2, s2], groups=groups, rooms=rg), arr)
    kit(); json.dump(man, open(f'{OUT}/map.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    print(sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT) if os.path.isfile(f'{OUT}/{f}')) // 1024, 'KB')
def kit():
    ks, arr = {}, {}
    for i, (k, m) in enumerate(Y.kits().items()): v, n, c, a, f = m.get(); arr |= {f'v{i}': v.astype('f4'), f'n{i}': Y.qn(n), f'c{i}': np.c_[c, np.zeros(len(c), 'u1')], f'a{i}': a, f'i{i}': f.astype('u4').ravel()}; ks[k] = i
    pack('kit', dict(kit=ks), arr); print('kit', len(ks))
if sys.argv[1] == '--kit': kit()  # 움직이는 물건만 다시
else: main()
