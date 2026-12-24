"""Cycles로 빛을 굽는다: bake.py <층> <상태 A|B|C|D> <크기> <샘플> <저장 폴더>
A 폭풍 치는 밤하늘, B 형광등, C 방 램프, D 새벽"""
import bpy, sys, numpy as np, time
T0 = time.time()
import layout as Y
from mesh import M
l, st, size, spp, out = int(sys.argv[1]), sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
A, P, E = Y.data()[l]; bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.render.engine = 'CYCLES'; C = S.cycles
C.samples = min(spp, 16); C.use_adaptive_sampling = False; C.max_bounces = 5; C.diffuse_bounces = 5; C.sample_clamp_indirect = 4; S.render.threads_mode = 'FIXED'; S.render.threads = 4; C.use_denoising = False
G = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)  # 게임 좌표 → 블렌더
def srgb(c): c = c / 255; return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def mk(name, v, n, f, mats=None, mi=None, uv=None, col=None):
    me = bpy.data.meshes.new(name); me.from_pydata(G(v), [], f.tolist()); me.update()
    if mats: [me.materials.append(m) for m in mats]
    if mi is not None: me.polygons.foreach_set('material_index', mi)
    me.polygons.foreach_set('use_smooth', np.ones(len(f), bool))
    if uv is not None: u = me.uv_layers.new(name='uv'); u.data.foreach_set('uv', uv[f.ravel()].astype('f4').ravel())
    if col is not None: a = me.attributes.new('col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[srgb(col.astype(float)), np.ones(len(col))].astype('f4').ravel())
    me.normals_split_custom_set_from_vertices(G(n).tolist()); o = bpy.data.objects.new(name, me); S.collection.objects.link(o); return o
def mat(name, c=None, attr=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); d = nt.nodes.new('ShaderNodeBsdfDiffuse'); o = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(d.outputs[0], o.inputs[0])
    if c: d.inputs[0].default_value = (*c, 1)
    if attr: a = nt.nodes.new('ShaderNodeAttribute'); a.attribute_name = attr; nt.links.new(a.outputs['Color'], d.inputs[0])
    return m
ALB = dict(paint=(.52, .54, .47), tile=(.6, .64, .62), conc=(.2, .19, .18), floor=(.34, .32, .28), mosaic=(.36, .42, .42), cfloor=(.16, .15, .14), ceil=(.62, .61, .58)); names = sorted(set(A[5]))
arch = mk('arch', A[0], A[1], A[6], [mat(n, ALB[n]) for n in names], np.array([names.index(m) for m in A[5]]), A[3])
v, n, c, a, f = P; old = E[:, 1] >= 100; fo = old[f[:, 0]]; pm = mat('props', attr='col')
def sub(mask): ix = np.unique(f[mask]); mp = np.full(len(v), -1); mp[ix] = np.arange(len(ix)); return ix, mp[f[mask]]
# 0.66 이상에서만 보이는 짝(꺼진 화면 등)과 잔해는 빛을 받기만 한다
i0, f0 = sub(~fo); i1, f1 = sub(fo); props = [(mk('props', v[i0], n[i0], f0, [pm], col=c[i0]), i0)] + ([(mk('junk', v[i1], n[i1], f1, [pm], col=c[i1]), i1)] if len(i1) else [])
def ghost(o): o.visible_diffuse = o.visible_shadow = o.visible_glossy = o.visible_transmission = False
if len(props) > 1: ghost(props[1][0])
# 움직이는 것에 쓸 빛 표본
pr = []
for r in Y.RM.values():
    if r['l'] != l: continue
    x0, z0, x1, z1 = r['r']; [pr.append((x, l * Y.H + 1.15, z)) for x in np.linspace(x0 + .5, x1 - .5, max(2, int((x1 - x0) / 1.5) + 1)) for z in np.linspace(z0 + .5, z1 - .5, max(2, int((z1 - z0) / 1.7) + 1))]
pr = np.array(pr); ax = np.array([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], float); tri = np.array([[a_, b_, c_] for a_ in (0, 1) for b_ in (2, 3) for c_ in (4, 5)])
pv = (pr[:, None] + ax[None] * .03).reshape(-1, 3); pn = np.tile(ax, (len(pr), 1)); pf = (np.arange(len(pr))[:, None, None] * 6 + tri[None]).reshape(-1, 3); po = mk('probe', pv, pn, pf, [mat('w', (.5, .5, .5))]); ghost(po); props.append((po, None))
def area(p, dirv, w, h, col, pw):
    L = bpy.data.lights.new('a', 'AREA'); L.shape = 'RECTANGLE'; L.size, L.size_y = w, h; L.color = col; L.energy = pw * w * h; o = bpy.data.objects.new('a', L); S.collection.objects.link(o); o.location = (p[0], -p[2], p[1])
    from mathutils import Vector; o.rotation_euler = Vector((dirv[0], -dirv[2], dirv[1])).to_track_quat('-Z', 'Y').to_euler()
y0 = l * Y.H; W = bpy.data.worlds.new('w'); S.world = W; W.use_nodes = True; W.node_tree.nodes['Background'].inputs[1].default_value = 0
if st in 'AD':
    for w in Y.WINS:
        if w['l'] != l: continue
        d = dict(n=(0, 0, 1), s=(0, 0, -1), w=(1, 0, 0), e=(-1, 0, 0))[w['side']]; at = w['at']; y = y0 + w['y'] + w['h'] / 2; p = (w['c'], y, at - d[2] * .1) if w['side'] in 'ns' else (at - d[0] * .1, y, w['c'])
        if st == 'A': area(p, (d[0], -.25, d[2]), w['w'], w['h'], (.42, .62, 1.), 11)
        else: k = 2.4 if w['side'] == 'e' else 1.; area(p, (d[0], -.3, d[2]), w['w'], w['h'], (1., .82, .66) if w['side'] == 'e' else (.72, .84, 1.), 60 * k)
    if st == 'D':
        L = bpy.data.lights.new('sun', 'SUN'); L.energy = 5; L.angle = .02; L.color = (1, .68, .42); o = bpy.data.objects.new('sun', L); S.collection.objects.link(o); from mathutils import Vector; o.rotation_euler = Vector((-1, .28, -.34)).to_track_quat('-Z', 'Y').to_euler()
if st == 'A':
    for x in (1.7, 41.9): area((x, y0 + 2.42, .2), (0, -.3, 1), .4, .17, (.12, 1., .42), 22)
    if l == 0: [area((x, y0 + 2.6, 1.4), (0, -1, 0), .15, .15, (1., .45, .16), 90) for x in (11, 24, 37)]; area((30, y0 + 2.6, -2.6), (0, -1, 0), .15, .15, (1., .45, .16), 90); area((20, 2.6, 6), (0, -1, 0), .3, .3, (.3, .7, 1), 14)
if st == 'B': [area((x, y0 + Y.CH - .085, z), (0, -1, 0), *((1.15, .2) if abs(r) < 1 else (.2, 1.15)), (.92, 1., .97), 95) for x, z, r in Y.LV[l].fix]
if st == 'C':
    for q in Y.LV[l].lamps: area(q['p'], (0, -1, 0), q['w'], q['d'], (1., .74, .42), 30 * q['power'] / (q['w'] * q['d'])); 
C.film_exposure = 1
t = time.time(); im = bpy.data.images.new('lm', size, size, float_buffer=True, alpha=True); im.colorspace_settings.name = 'Non-Color'
for m in arch.data.materials: tn = m.node_tree.nodes.new('ShaderNodeTexImage'); tn.image = im; m.node_tree.nodes.active = tn
def sel(o): [q.select_set(False) for q in S.objects]; o.select_set(True); bpy.context.view_layer.objects.active = o
B = S.render.bake; B.use_pass_direct = B.use_pass_indirect = True; B.use_pass_color = False; B.margin = 3; B.margin_type = 'EXTEND'
print('SETUP', round(time.time() - T0), flush=True); sel(arch); bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='IMAGE_TEXTURES'); px = np.empty(size * size * 4, 'f4'); im.pixels.foreach_get(px); px = px.reshape(size, size, 4)[..., :3]
print('ARCH', round(time.time() - T0), flush=True); C.samples = 48; vl = np.zeros((len(v), 3), 'f4'); pl = None
for o, ix in props:
    ca = o.data.color_attributes.new('bk', 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = ca; sel(o); bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS'); b = np.empty(len(o.data.vertices) * 4, 'f4'); o.data.color_attributes['bk'].data.foreach_get('color', b); b = b.reshape(-1, 4)[:, :3]
    if ix is None: pl = b
    else: vl[ix] = b
np.savez(f'{out}/{l}{st}.npz', lm=px.astype('f2'), vl=vl.astype('f2'), pl=pl.astype('f2'), pr=pr.astype('f4')); print('BAKED', l, st, round(time.time() - t), 's', 'lm', np.percentile(px.max(-1), [50, 90, 99, 100]).round(3), 'v', np.percentile(vl, [50, 90, 99]).round(3), 'p', pl.mean().round(4), flush=True)
