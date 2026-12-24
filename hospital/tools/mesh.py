"""작은 메시 도구. 정점마다 색과 재질(금속, 거칠기, 녹, 발광 종류)을 들고 있다"""
import numpy as np
def rgb(h): return (h >> 16 & 255, h >> 8 & 255, h & 255)
class M:
    def __init__(s): s.v, s.n, s.c, s.a, s.f, s.k = [], [], [], [], [], 0; s.mat(0xffffff)
    def mat(s, color, rough=.6, metal=0., rust=.6, emis=0): s.cc = rgb(color) if isinstance(color, int) else color; s.aa = (int(metal * 255), int(rough * 255), int(rust * 255), emis); return s
    def add(s, v, n, f):
        v = np.asarray(v, float); s.v.append(v); s.n.append(np.asarray(n, float)); s.f.append(np.asarray(f, int).reshape(-1, 3) + s.k); s.k += len(v)
        s.c.append(np.tile(np.array(s.cc, 'u1'), (len(v), 1))); s.a.append(np.tile(np.array(s.aa, 'u1'), (len(v), 1))); return s
    def box(s, x, y, z, w, h, d, b=.006, seg=.4, rot=None):
        H = np.array([w, h, d]) / 2; b = min(b, H.min() * .9); I = H - b; ns = [max(1, int(np.ceil(2 * H[i] / seg))) for i in range(3)]; V, N, F, base, off = [], [], [], {}, 0
        for a in range(3):
            u, v = (a + 1) % 3, (a + 2) % 3
            for sg in (-1, 1):
                gu, gv = np.meshgrid(np.linspace(-I[u], I[u], ns[u] + 1), np.linspace(-I[v], I[v], ns[v] + 1), indexing='ij'); p = np.zeros((*gu.shape, 3)); p[..., u], p[..., v], p[..., a] = gu, gv, sg * H[a]
                n = np.zeros(3); n[a] = sg; id = np.arange(gu.size).reshape(gu.shape) + off; off += gu.size; base[a, sg] = id; V.append(p.reshape(-1, 3)); N.append(np.tile(n, (gu.size, 1)))
                q = np.stack([id[:-1, :-1], id[1:, :-1], id[1:, 1:], id[:-1, 1:]], -1).reshape(-1, 4); F += [q[:, [0, 1, 2]], q[:, [0, 2, 3]]]
        def row(a, sg, b_, t): id = base[a, sg]; return id[-1 if t > 0 else 0] if b_ == (a + 1) % 3 else id[:, -1 if t > 0 else 0]
        if b > 1e-5:
            for a in range(3):
                bb = (a + 1) % 3
                for sg in (-1, 1):
                    for t in (-1, 1): r0, r1 = row(a, sg, bb, t), row(bb, t, a, sg); F += [np.stack([r0[:-1], r0[1:], r1[1:]], 1), np.stack([r0[:-1], r1[1:], r1[:-1]], 1)]
            for sx in (-1, 1):
                for sy in (-1, 1):
                    for sz in (-1, 1): F.append(np.array([[base[0, sx][-1 if sy > 0 else 0, -1 if sz > 0 else 0], base[1, sy][-1 if sz > 0 else 0, -1 if sx > 0 else 0], base[2, sz][-1 if sx > 0 else 0, -1 if sy > 0 else 0]]]))
        V, N = np.concatenate(V), np.concatenate(N)
        if rot is not None: R = euler(*rot); V, N = V @ R.T, N @ R.T
        return s.add(V + [x, y, z], N, np.concatenate(F))
    def tube(s, path, r, seg=8, cap=True, closed=False):
        P = np.asarray(path, float); n = len(P); T = np.roll(P, -1, 0) - np.roll(P, 1, 0) if closed else np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9
        u = np.cross(T[0], [0, 1, 0]); u = u if np.linalg.norm(u) > .1 else np.cross(T[0], [1, 0, 0]); r = np.broadcast_to(r, n); V, N = [], []; a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
        for i in range(n):
            u = u - T[i] * (u @ T[i]); u /= np.linalg.norm(u); w = np.cross(T[i], u); d = np.cos(a)[:, None] * u + np.sin(a)[:, None] * w; V.append(P[i] + d * r[i]); N.append(d)
        id = np.arange(n * seg).reshape(n, seg); j = np.roll(id, -1, 1); A, B = (id, np.roll(id, -1, 0)) if closed else (id[:-1], id[1:]); C, D = (j, np.roll(j, -1, 0)) if closed else (j[:-1], j[1:])
        F = [np.stack([A, C, D], -1).reshape(-1, 3), np.stack([A, D, B], -1).reshape(-1, 3)]; V, N = np.concatenate(V), np.concatenate(N)
        s.add(V, N, np.concatenate(F))
        if cap and not closed:
            for i, sg in ((0, -1), (n - 1, 1)): s.add(np.vstack([P[i], V[i * seg:(i + 1) * seg]]), np.tile(T[i] * sg, (seg + 1, 1)), [[0, k + 1, (k + 1) % seg + 1] for k in range(seg)])
        return s
    def cyl(s, a, b, r, seg=14, r2=None): a, b = np.asarray(a, float), np.asarray(b, float); return s.tube([a, a + (b - a) * .5, b], [r, (r + (r2 or r)) / 2, r2 or r], seg)
    def lathe(s, prof, x=0, y=0, z=0, seg=20, smooth=True):
        P = np.asarray(prof, float); a = np.linspace(0, 2 * np.pi, seg, endpoint=False); V, N, F, k = [], [], [], 0
        for i in range(len(P) - 1):
            (r0, y0), (r1, y1) = P[i], P[i + 1]; t = np.array([y1 - y0, r0 - r1]); t = t / (np.linalg.norm(t) + 1e-9)
            for r, yy in ((r0, y0), (r1, y1)): V.append(np.stack([np.cos(a) * r + x, np.full(seg, yy + y), np.sin(a) * r + z], 1)); N.append(np.stack([np.cos(a) * t[0], np.full(seg, t[1]), np.sin(a) * t[0]], 1))
            i0 = np.arange(seg) + k; i1 = np.roll(i0, -1); F += [np.stack([i0, i1, i1 + seg], 1), np.stack([i0, i1 + seg, i0 + seg], 1)]; k += 2 * seg
        return s.add(np.concatenate(V), np.concatenate(N), np.concatenate(F))
    def surf(s, f, nu, nv):
        u, v = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1), indexing='ij'); P = np.stack(np.broadcast_arrays(*f(u, v)), -1).astype(float); du, dv = np.gradient(P, axis=0), np.gradient(P, axis=1); n = np.cross(du, dv); n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-9; m = n.reshape(-1, 3).mean(0); fl = m[1] < -.5 or m[2] < -.5  # 천은 늘 위나 방 안쪽을 본다
        if fl: n = -n
        id = np.arange(u.size).reshape(u.shape); q = np.stack([id[:-1, :-1], id[1:, :-1], id[1:, 1:], id[:-1, 1:]], -1).reshape(-1, 4); s.keep = True
        return s.add(P.reshape(-1, 3), n.reshape(-1, 3), np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])[:, ::-1 if fl else 1])
    def put(s, o, x=0, y=0, z=0, rot=0, sc=1, tilt=None):
        """다른 메시를 옮겨 붙인다. rot은 위에서 본 회전(도)"""
        v, n, c, a, f = o.get(); R = euler(0, np.radians(rot), 0)
        if tilt: R = R @ euler(*np.radians(tilt))
        s.v.append(v * sc @ R.T + [x, y, z]); s.n.append(n @ R.T); s.c.append(c); s.a.append(a); s.f.append(f + s.k); s.k += len(v); return s
    def get(s):
        if not s.v: return np.zeros((0, 3)), np.zeros((0, 3)), np.zeros((0, 3), 'u1'), np.zeros((0, 4), 'u1'), np.zeros((0, 3), int)
        if len(s.v) > 1: s.v, s.n, s.c, s.a, s.f = [np.concatenate(s.v)], [np.concatenate(s.n)], [np.concatenate(s.c)], [np.concatenate(s.a)], [np.concatenate(s.f)]
        v, n, f = s.v[0], s.n[0], s.f[0]; g = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); ok = np.linalg.norm(g, axis=1) > 1e-10; f, g = f[ok], g[ok]; bad = (g * n[f].sum(1)).sum(1) < 0; f = f.copy(); f[bad] = f[bad][:, [0, 2, 1]]; s.f = [f]
        return v, n, s.c[0], s.a[0], f
def euler(x, y, z):
    cx, sx, cy, sy, cz, sz = np.cos(x), np.sin(x), np.cos(y), np.sin(y), np.cos(z), np.sin(z)
    return np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]) @ np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
def bez(*p, n=10):
    p = np.asarray(p, float); t = np.linspace(0, 1, n)[:, None]
    while True:
        if len(p) == 1: return np.broadcast_to(p[0], (n, 3))
        q = [None] * (len(p) - 1)
        for i in range(len(p) - 1): q[i] = p[i] * (1 - t) + p[i + 1] * t
        p = q
        if len(p) == 1: return p[0]
def round_path(pts, r=.05, n=4):
    P = np.asarray(pts, float); o = [P[0]]
    for i in range(1, len(P) - 1):
        a, b = P[i - 1] - P[i], P[i + 1] - P[i]; la, lb = np.linalg.norm(a), np.linalg.norm(b); q = min(r, la * .45, lb * .45); o += list(bez(P[i] + a / la * q, P[i], P[i] + b / lb * q, n=n))
    return np.array(o + [P[-1]])
