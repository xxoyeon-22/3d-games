"""병원 도면과 배치. 게임 좌표(m): x 동쪽, y 위, z 남쪽. 층 높이 H"""
import numpy as np, json, struct, sys, os
import kit as K
from mesh import M, euler
H, CH, T = 3.8, 2.9, .08
RM = {}  # 방: 층, x0,z0,x1,z1, 벽, 바닥, 천장
def room(id, l, x0, z0, x1, z1, wall='paint', floor='floor', ceil='ceil', name=''): RM[id] = dict(id=id, l=l, r=(x0, z0, x1, z1), wall=wall, floor=floor, ceil=ceil, name=name, i=len(RM) + 1)
N0, S1 = -6.6, 9.4
for l in range(4):
    c = ('conc', 'cfloor', 'conc') if l == 0 else ('paint', 'floor', 'ceil')
    room(f'c{l}', l, 0, 0, 50, 2.8, *c, name=['지하 1층', '1층', '2층', '3층'][l] + ' 복도'); room(f'sa{l}', l, 0, N0, 3.4, 0, 'paint' if l else 'conc', 'cfloor', 'ceil', 'A 계단'); room(f'sb{l}', l, 40.2, N0, 43.6, 0, 'paint' if l else 'conc', 'cfloor', 'ceil', 'B 계단')
B = ('conc', 'cfloor', 'conc'); TL = ('tile', 'mosaic', 'ceil')
room('gen', 0, 3.4, N0, 13, 0, *B, '발전기실'); room('elec', 0, 13, N0, 18, 0, *B, '전기실'); room('boiler', 0, 21.2, N0, 40.2, 0, *B, '기계실'); room('store', 0, 43.6, N0, 50, 0, *B, '창고'); room('laundry', 0, 3.4, 2.8, 14, S1, 'tile', 'cfloor', 'conc', '세탁실'); room('morgue', 0, 14, 2.8, 26, S1, *TL, '영안실')
room('guard', 1, 3.4, N0, 9.4, 0, name='당직실'); room('pharm', 1, 9.4, N0, 18, 0, name='약국'); room('er', 1, 21.2, N0, 33, 0, *TL, '응급실'); room('xray', 1, 33, N0, 40.2, 0, name='방사선실'); room('wc1', 1, 43.6, N0, 50, 0, *TL, '화장실'); room('office', 1, 3.4, 2.8, 13, S1, name='원무과'); room('lobby', 1, 13, 2.8, 33, S1 + 2.6, name='로비'); room('cafe', 1, 33, 2.8, 48, S1, name='식당')
room('records', 2, 3.4, N0, 18, 0, name='의무기록실'); room('surgery', 2, 21.2, N0, 33, 0, *TL, '수술실'); room('recov', 2, 33, N0, 40.2, 0, *TL, '회복실'); room('wc2', 2, 43.6, N0, 50, 0, *TL, '화장실'); room('director', 2, 3.4, 2.8, 12, S1, name='원장실'); room('play', 2, 12, 2.8, 22, S1, name='놀이방'); room('rehab', 2, 22, 2.8, 36, S1, name='재활치료실'); room('lounge', 2, 36, 2.8, 48, S1, name='직원 휴게실')
W3 = {'301': (3.4, 10.7, 9.3), '302': (10.7, 18, 16.6), '303': (21.2, 27.5, 26), '304': (27.5, 33.8, 32.3), '305': (33.8, 40.2, 38.7), '306': (43.6, 50, 48.6)}
for k, (a, b, _) in W3.items(): room(k, 3, a, N0, b, 0, name=k + '호')
room('307', 3, 50, -4.6, 57.4, 5.0, name='307호'); room('linen', 3, 3.4, 2.8, 9, S1, name='린넨실'); room('treat', 3, 9, 2.8, 16, S1, *TL, '처치실'); room('station', 3, 16, 2.8, 26, S1, name='간호사실'); room('day', 3, 26, 2.8, 38, S1, name='휴게 공간'); room('bath', 3, 38, 2.8, 46.6, S1, *TL, '목욕실')
DOORS, WINS, OPEN = [], [], []
def door(id, l, x, side, w=1.0, kind='swing', label=None, h=2.1): DOORS.append(dict(id=id, l=l, x=x, z={'n': 0, 's': 2.8}.get(side, 1.4), side=side, w=w, h=h, kind=kind, label=label))
for l in range(4): door(f'sa{l}', l, 1.7, 'n', 1.1, 'steel', 'A 계단'); door(f'sb{l}', l, 41.9, 'n', 1.1, 'steel', 'B 계단')
for id, l, x, s, w, k in [('gen', 0, 8, 'n', 1.1, 'steel'), ('elec', 0, 15.5, 'n', 1, 'steel'), ('boiler', 0, 30, 'n', 1.1, 'steel'), ('store', 0, 46, 'n', 1, 'steel'), ('laundry', 0, 8, 's', 1, 'steel'), ('morgue', 0, 20, 's', 1.2, 'steel'),
    ('guard', 1, 8.2, 'n', .95, 'swing'), ('pharm', 1, 13.5, 'n', .95, 'swing'), ('er', 1, 26, 'n', 1.5, 'slide'), ('xray', 1, 36.5, 'n', 1.15, 'slide'), ('wc1', 1, 46, 'n', .95, 'swing'), ('office', 1, 8, 's', .95, 'swing'), ('cafe', 1, 40, 's', 1.5, 'slide'),
    ('records', 2, 10, 'n', .95, 'swing'), ('surgery', 2, 27, 'n', 1.5, 'slide'), ('recov', 2, 36.5, 'n', 1.15, 'slide'), ('wc2', 2, 46, 'n', .95, 'swing'), ('director', 2, 7.5, 's', .95, 'swing'), ('play', 2, 17, 's', 1.15, 'slide'), ('rehab', 2, 29, 's', 1.5, 'slide'), ('lounge', 2, 42, 's', .95, 'swing'),
    ('linen', 3, 6, 's', .95, 'swing'), ('treat', 3, 12.5, 's', 1.15, 'slide'), ('bath', 3, 42, 's', .95, 'swing')]: door(id, l, x, s, w, k, RM[id]['name'])
for k, (_, _, x) in W3.items(): door(k, 3, x, 'n', 1.15, 'slide', k)
door('307', 3, 50, 'e', 1.15, 'slide', '307')
def win(l, side, at, c, w=1.7, y=.95, h=1.45): WINS.append(dict(l=l, side=side, at=at, c=c, w=w, y=y, h=h))
for id, xs in dict(guard=[6.4], pharm=[12, 15.5], er=[23.6, 27.1, 30.6], xray=[], records=[6.5, 10.5, 14.5], recov=[36.6], **{k: [(a + b) / 2 - 1.15, (a + b) / 2 + 1.15] for k, (a, b, _) in W3.items()}).items(): [win(RM[id]['l'], 'n', N0, x) for x in xs]
for id, xs in dict(office=[6, 10], cafe=[35.5, 38.5, 42.5, 45.5], director=[6, 9.4], play=[14, 17, 20], rehab=[24, 27.2, 30.8, 34], lounge=[39, 45], treat=[12.5], station=[], day=[28, 31, 33, 36], bath=[]).items(): [win(RM[id]['l'], 's', S1, x) for x in xs]
for l in range(4): win(l, 'w', 0, 1.4, 1.3) if l else 0; win(l, 'e', 50, 1.4, 1.3) if l in (1, 2) else 0
for l in range(1, 4): win(l, 'n', N0, 1.7, 1.2, 1.9 + .5, 1.1); win(l, 'n', N0, 41.9, 1.2, 1.9 + .5, 1.1)
for z in (-2.9, -.2, 3.1): win(3, 'e', 57.4, z, 2.1, .75, 1.75)
win(3, 's', 5.0, 54.5, 1.7); [win(1, 's', S1 + 2.6, x, 3.4, .1, 2.5) for x in (15.6, 19.6, 26.4, 30.4)]
OPEN += [('lobby', 'n', 13.0, 33.0), ('station', 'n', 16, 26), ('day', 'n', 26, 38)]

class Lv:
    def __init__(s, l): s.l, s.st, s.ext, s.col, s.dyn, s.fix, s.lamps, s.quads = l, M(), [], [], [], [], [], []
LV = [Lv(l) for l in range(4)]
def at(l, x, z):
    for r in RM.values():
        if r['l'] == l and r['r'][0] <= x <= r['r'][2] and r['r'][1] <= z <= r['r'][3]: return r['i']
    return 0
def put(l, o, x, z, rot=0, y=0, col=None, dec=(0, 1), room=None, sc=1, tilt=None):
    """col: (폭, 깊이[, 높이]) 부딪히는 크기. dec: 이 썩은 정도에서만 보인다"""
    L = LV[l]; k = L.st.k; L.st.put(o, x, l * H + y, z, rot, sc, tilt); n = L.st.k - k; q = RM[room]['i'] if room else at(l, x, z); L.ext.append(np.tile(np.array([q, round(dec[0] * 255), 255 - round(dec[1] * 255), q], 'u1'), (n, 1)))
    if col: L.col.append([round(float(v), 3) for v in (x, z, col[0] / 2, col[1] / 2, np.radians(rot), col[2] if len(col) > 2 else 1.2)])
def junk(l, o, x, z, rot=0, y=0, lo=.5): put(l, o, x, z, rot, y, dec=(lo, 1))
def dyn(l, kind, id, x, z, rot=0, y=0, **k): LV[l].dyn.append(dict(kind=kind, id=id, x=x, y=y, z=z, rot=rot, **k))
def fix(l, x, z, rot=0, br=0): put(l, K.fixture(br), x, z, rot, CH); LV[l].fix.append((x, z, rot))
def lamp(l, x, y, z, room, power=1., w=.5, d=.1, dir='d'): LV[l].lamps.append(dict(p=(x, l * H + y, z), room=room, power=power, w=w, d=d))

# ---------- 배치 ----------
rr = np.random.default_rng(3)
for l in range(4):
    for i, x in enumerate(np.arange(2.5, 50, 4.5)): fix(l, x, 1.4, 0, [0, 1, 0, 0, 1][(i + l * 2) % 5])
    for x0 in (3.42, 21.22, 43.62) if l else (): 
        pass
    if l:
        solid = sorted([(d['x'] - d['w'] / 2 - .12, d['x'] + d['w'] / 2 + .12) for d in DOORS if d['l'] == l and d['side'] == 'n'] + [(18.2, 21.)])
        x = .1
        for a, b in solid + [(49.9, 50)]:
            if a - x > .5: put(l, K.handrail(a - x - .06), (a + x) / 2, .08)
            x = b
        ops = [(a, b) for (rm, s, a, b) in OPEN if RM[rm]['l'] == l]; solid = sorted([(d['x'] - d['w'] / 2 - .12, d['x'] + d['w'] / 2 + .12) for d in DOORS if d['l'] == l and d['side'] == 's'] + ops); x = .1
        for a, b in solid + [(49.9, 50)]:
            if a - x > .5: put(l, K.handrail(a - x - .06), (a + x) / 2, 2.72, 180)
            x = b
    for x in (1.7, 41.9): put(l, K.exitsign(), x, .1, 0, 2.42)
    # 엘리베이터
    e = M(); K.steel(e, 0x9ba2a2); [e.box(s * .53, 1.05, .02, 1.04, 2.1, .03, .004) for s in (-1, 1)]; K.steel(e, 0x7f8686); [e.box(s * 1.13, 1.1, .03, .14, 2.24, .08, .008) for s in (-1, 1)]; e.box(0, 2.2, .03, 2.4, .16, .08, .008); K.plas(e, 0x2b3032); e.box(1.35, 1.15, .02, .12, .22, .03); e.mat(0xff7a3a, .4, 0, 0, 3); e.box(0, 2.2, .075, .14, .06, .004); put(l, e, 19.6, .08)
    # 계단: A는 위로, B가 다음 층에 닿는다
    for sx in (0, 40.2):
        s = M(); s.mat(0x8f8b80, .75, 0, .7); y0, y1 = l * H * 0, H
        if l < 3:
            for i in range(11): h = (i + 1) * H / 22; s.box(sx + .83, h - .09, -1.5 - (i + .5) * 3.6 / 11, 1.5, .18, 3.6 / 11 + .03, .008, seg=.6); s.box(sx + 2.57, H / 2 + h - .09, -5.1 + (i + .5) * 3.6 / 11, 1.5, .18, 3.6 / 11 + .03, .008, seg=.6)
            s.box(sx + 1.7, H / 2 - .1, -5.85, 3.24, .2, 1.5, .01, seg=.5)
            K.paint(s, 0x5f7f74)
            for x, a, b, ya, yb in ((1.6, -1.5, -5.1, 0, H / 2), (1.8, -5.1, -1.5, H / 2, H)):
                s.cyl((sx + x, ya + .95, a), (sx + x, yb + .95, b), .022, 8)
                for i in range(9): t = i / 8; s.cyl((sx + x, ya + (yb - ya) * t, a + (b - a) * t), (sx + x, ya + (yb - ya) * t + .95, a + (b - a) * t), .009, 5)
        if l == 0: K.paint(s, 0x6b6f68); s.box(sx + 2.55, 1.0, -1.56, 1.5, 2., .06); s.box(sx + 1.68, 1., -3.3, .05, 2., 3.5)
        if l == 3: K.paint(s, 0x6b6f68); [s.box(sx + .15 + i * .19, 1.1, -1.56, .025, 2.2, .025, .003) for i in range(8)]; s.box(sx + .83, 1.1, -1.56, 1.5, .05, .04); s.box(sx + .83, 2.15, -1.56, 1.5, .05, .04)
        n0 = LV[l].st.k; put(l, s, 0, 0, room=('sa' if sx == 0 else 'sb') + str(l)); put(l, K.fixture(0), sx + 1.7, -1.0, 0, 2.95); LV[l].fix.append((sx + 1.7, -1.0, 0))
        if l == 0: LV[l].col += [[sx + 2.55, -1.56, .75, .05, 0, 2], [sx + 1.68, -3.3, .05, 1.8, 0, 2]]
        if l == 3: LV[l].col.append([sx + .83, -1.56, .75, .05, 0, 2])
def ward(k, a, b, cov=1, seed=1):
    r = RM[k]; cx = (a + b) / 2
    put(3, K.bed(cov, seed), a + 1.18, -3.7, 90, col=(1.05, 2.15)); put(3, K.nightstand(), a + .36, -2.75, 90, col=(.5, .5)); put(3, K.panel(), a + .08, -3.7, 90, 1.5); put(3, K.lamp(), a + .08, -3.7, 90, 1.82); lamp(3, a + .22, 1.75, -3.7, k, 1., .5, .1)
    put(3, K.swbox(), a + .08, -2.72, 90, 1.28); dyn(3, 'lever', 'sw' + k, a + .15, -2.72, 90, 1.27); put(3, K.chair(), a + 1.7, -2.45, 160, col=(.45, .45)); put(3, K.cabinet(.9, 1.9, .5, 0xb9ad92), b - .36, -1.6, -90, col=(.9, .5))
    put(3, K.radiator(), cx, -6.38, 0, col=(1.2, .2)); [put(3, K.curtain(.9, 1.5, .75, seed + i, 0x9fb3ab), cx + s * 2.3, -6.42, 0) for i, s in enumerate((-1, 1))]; fix(3, cx, -3.3, 90, seed % 2); put(3, K.sink(), b - 1.0 if False else a + .75, -.3, 180, col=(.55, .5)); put(3, K.mirror(), a + .75, -.09, 180, 1.45)
    junk(3, K.papers(seed, 5), cx + .6, -2.2); junk(3, K.ctile(seed), cx + 1.2, -4.6, lo=.55); junk(3, K.debris(seed), cx - .2, -5.6)
for i, (k, (a, b, _)) in enumerate(W3.items()): ward(k, a, b, [3, 2, 1, 2, 3, 1][i], i + 2)
SCR = []
def scr(kind, l, x, y, z, rot, id): SCR.append(dict(kind=kind, l=l, x=round(x, 4), y=y, z=z, rot=rot, id=id))
def vent(l, x, z, rot, hx, hz, y=.72): put(l, K.ventilator(1), x, z, rot, dec=(0, .66), col=(.5, .5)); put(l, K.ventilator(0), x, z, rot, dec=(.661, 1)); put(l, K.hose([(x, 1.05, z), (x + (hx - x) * .2, 1.5, z), (hx, 1.35, hz), (hx, y, hz)]), 0, 0)
for k, (a, b, _) in W3.items(): scr('vent', 3, a + .42, 0, -4.75, 90, int(k)); scr('mon', 3, a + .35, 1.95, -4.45, 90, int(k)); vent(3, a + .42, -4.75, 90, a + .55, -3.75); put(3, K.monitor(1), a + .35, -4.45, 90, 1.95, dec=(0, .66)); put(3, K.monitor(0), a + .35, -4.45, 90, 1.95, dec=(.661, 1)); put(3, K.ivstand(), a + .75, -4.95, 0, col=(.3, .3))
# 방마다 사람 흔적
put(3, K.scarf(), 5.6, -3.6, 80, .66); put(3, K.bear(), 3.75, -2.8, 90, .8); put(3, K.helmet(), 11.05, -2.78, 60, .8); put(3, K.frame(), 11.1, -2.95, 110, .8, dec=(0, 1)); put(3, K.board(.85, .6, 0xdfe6e6), 22.9, -6.5 + 6.42, 180, 1.55); put(3, K.radio(), 21.55, -2.75, 90, .8); put(3, K.cassette(), 27.85, -2.75, 90, .8); put(3, K.chair(0x6b4a3a), 29.7, -4.9, 20, col=(.45, .45)); put(3, K.frame(), 34.1, -2.75, 90, .8); put(3, K.cot(), 38.9, -4.6, 0, col=(.75, 1.8, .5)); put(3, K.blocks(2), 47.2, -2.3); put(3, K.bear(0x9aa0a8), 45.2, -3.4, 60, .7)
# 307
put(3, K.bed(1, 9), 54.4, -3.42, 0, col=(1.05, 2.15)); put(3, K.nightstand(), 55.4, -4.2, 0, col=(.5, .5)); put(3, K.panel(), 54.4, -4.52, 0, 1.5); put(3, K.lamp(), 54.4, -4.52, 0, 1.82); lamp(3, 54.4, 1.75, -4.38, '307', 1., .5, .1); put(3, K.swbox(), 55.45, -4.52, 0, 1.28); dyn(3, 'lever', 'sw307', 55.45, -4.45, 0, 1.27); put(3, K.chair(), 53.35, -2.9, 100, col=(.45, .45)); scr('vent', 3, 53.3, 0, -4.15, 0, 307); scr('mon', 3, 53.75, 1.95, -4.25, 0, 307); scr('vent', 2, 25.4, 0, -5.1, 20, 306); scr('mon', 2, 25.3, 1.5, -4.4, 60, 306); vent(3, 53.3, -4.15, 0, 54.35, -4.05); put(3, K.monitor(1), 53.75, -4.25, 0, 1.95, dec=(0, .66)); put(3, K.monitor(0), 53.75, -4.25, 0, 1.95, dec=(.661, 1)); put(3, K.cabinet(1.1, 1.3, .45, 0xc9b48c), 50.4, -2.6, 90, col=(1.1, .5)); put(3, K.table(.9, .6), 51.6, 4.4, 180, col=(.9, .6)); put(3, K.stool(), 51.6, 3.7, col=(.35, .35)); put(3, K.bear(), 54.75, -3.1, 200, .72); put(3, K.radiator(), 57.2, 1.6, -90, col=(1.2, .2)); [put(3, K.curtain(.9, 1.9, .75, 40 + i, 0xb9cfe0), 57.22, z, 90) for i, z in enumerate((-4.2, 4.4))]; fix(3, 53.6, .6, 0); put(3, K.blocks(5), 52.6, 2.8); put(3, K.ivstand(), 55.15, -2.5, col=(.3, .3))
# 간호사실
put(3, K.counter(6.6), 20.6, 3.35, 180, col=(6.6, .7)); put(3, K.counter(2.2, .8), 16.75, 5.9, 90, col=(2.2, .7)); put(3, K.crt(1), 19.6, 3.55, 0, .755, dec=(0, .66)); put(3, K.crt(0), 19.6, 3.55, 0, .755, dec=(.661, 1)); put(3, K.keyboard(), 19.6, 3.85, 0, .755); put(3, K.phone(), 21.4, 3.6, 0, .755); dyn(3, 'handset', 'tel3', 21.4, 3.565, 0, .87); put(3, K.ochair(), 19.8, 4.6, 200, col=(.4, .4)); put(3, K.ochair(), 22.2, 4.7, 150, col=(.4, .4)); put(3, K.shelf(1.4, 2., .4, 5, 'file', 4), 17.6, 9.1, 180, col=(1.4, .45)); put(3, K.shelf(1.2, 2., .4, 5, 'med', 5), 19.1, 9.1, 180, col=(1.2, .45)); put(3, K.cabinet(1., 1.9), 20.5, 9.08, 180, col=(1., .45)); put(3, K.board(1.8, 1.), 23., 9.3, 180, 1.6); put(3, K.desk(1.4), 23.2, 8.6, 180, col=(1.4, .7)); put(3, K.ochair(), 23.1, 7.8, 20, col=(.4, .4)); put(3, K.crash(), 25.6, 5.4, -90, col=(.6, .5)); fix(3, 19, 6, 0); fix(3, 23.5, 6, 0, 1); junk(3, K.papers(8, 14, 1.4), 21, 5.8); junk(3, K.ctile(4), 24.4, 6.4)
# 중앙 모니터(경보)
m = M(); K.plas(m, 0x3a4144); m.box(0, .24, 0, .62, .44, .1, .015); m.mat(0x0a1013, .15, 0, .1); m.box(0, .25, .052, .56, .36, .004, .001); K.plas(m, 0x2a2f31); m.box(0, .015, 0, .3, .03, .2); m.mat(0x8a2018, .4, 0, .2); m.box(.22, .035, .053, .06, .03, .012, .004); put(3, m, 18.2, 3.6, 0, .755); dyn(3, 'spot', 'central', 18.2, 3.7, 0, 1.0)
put(3, K.sofa(1.8), 28.2, 8.9, 180, col=(1.8, .8)); put(3, K.sofa(1.8, 0x4a5a52), 34.2, 8.9, 180, col=(1.8, .8)); put(3, K.table(1.2, .7), 31.2, 7.2, 0, col=(1.2, .7)); [put(3, K.chair(0x8a6a3a), x, z, r, col=(.42, .42)) for x, z, r in ((30.9, 6.4, 10), (31.6, 8., 190))]; put(3, K.tv(1), 37.6, 5.2, -90, 1.5, dec=(0, .4)); put(3, K.tv(0), 37.6, 5.2, -90, 1.5, dec=(.401, 1)); put(3, K.wheelchair(), 27.0, 3.6, 40); fix(3, 29, 6, 0, 1); fix(3, 35, 6, 0); junk(3, K.debris(11, 40, 1.2), 33, 5); junk(3, K.ctile(12), 29.6, 5.2); junk(3, K.papers(13, 8, 1.), 35.6, 6.6)
[put(3, K.shelf(1.3, 2.1, .5, 5, 'linen', i), 4.3 + i * 1.4, 9.05, 180, col=(1.3, .5)) for i in range(3)]; put(3, K.shelf(1.3, 2.1, .5, 5, 'linen', 9), 3.75, 6., 90, col=(1.3, .5)); fix(3, 6.2, 6); put(3, K.gurney(), 8.2, 6.8, 0, col=(.65, 1.95))
put(3, K.counter(2.6, .9), 14.6, 9.05, 180, col=(2.6, .6)); put(3, K.sink(), 12.4, 9.1, 180, col=(.55, .5)); put(3, K.shelf(1.1, 2., .4, 5, 'med', 7), 9.4, 6, 90, col=(1.1, .45)); put(3, K.gurney(), 14.6, 5.4, 90, col=(.65, 1.95)); fix(3, 12.5, 6); put(3, K.curtain(2.2, 1.95, .8, 3), 13.2, 6.6, 0); put(3, K.crash(), 10., 8.6, 90, col=(.6, .5)); put(3, K.cabinet(1., 1.9), 15.6, 7.4, -90, col=(1., .45))
put(3, K.sink(), 39.5, 9.1, 180, col=(.55, .5)); put(3, K.gurney(), 43.4, 5.6, 0, col=(.65, 1.95)); [put(3, K.stall(1.1), 44.9 + 0 * i, 4.2 + i * 0, 180, col=None) for i in range(0)]; put(3, K.tank(), 46.2, 8.9, col=(.25, .25)); put(3, K.curtain(2.4, 1.95, .7, 6), 43.4, 7.2, 0); fix(3, 42, 6, 0, 1); put(3, K.stool(), 41.4, 7.4, col=(.35, .35))
# 3층 복도
put(3, K.gurney(), 13.6, 2.32, 90, col=(.65, 1.95)); put(3, K.bench(3), 41.2 + 3.6, 2.45, 180, col=(1.7, .55)); put(3, K.exting(), 26.2, .16, 0); put(3, K.bin_(), 38.4, 2.55); [junk(3, K.papers(20 + i, 6), x, 1.4 + .5 * (i % 2)) for i, x in enumerate((6, 14, 23, 30, 37, 47))]; [junk(3, K.ctile(30 + i), x, 1.2) for i, x in enumerate((11.5, 28.5, 39))]; [junk(3, K.debris(40 + i), x, z) for i, (x, z) in enumerate(((4, .4), (20, 2.2), (34, .5), (45, .6)))]
# ---- 지하
put(0, K.generator(), 7.4, -3.9, 0, col=(3., 1.2)); put(0, K.epanel(), 12.8, -2.4, -90, col=(.85, .3)); put(0, K.epanel(), 12.8, -3.5, -90, col=(.85, .3)); [put(0, M().mat(0x7a2f24, .5, .1, .95).lathe([(0, 0), (.29, 0), (.29, .28), (.3, .3), (.29, .32), (.29, .58), (.3, .6), (.29, .62), (.29, .88), (0, .88)], seg=22), x, z, col=(.6, .6)) for x, z in ((3.95, -5.9), (4.6, -6.05), (4., -5.2), (11.9, -6.0))]; put(0, K.pipes(9.4), 8.2, -6.3, 0, 2.5); lamp(0, 7.4, 2.55, -2.2, 'gen', 1.6, .15, .15); put(0, K.fixture(0), 7.4, -2.2, 0, 2.62, dec=(0, 1)); LV[0].fix.append((7.4, -2.2, 0)); put(0, K.table(1.2, .6), 11.2, -.5, 180, col=(1.2, .6)); put(0, K.toolbox(), 11.4, -.5, 170, .74)
[put(0, K.epanel(), x, -6.4, 0, col=(.85, .3)) for x in (14, 14.95, 15.9, 16.85)]; put(0, K.epanel(), 13.2, -3., 90, col=(.85, .3)); fix(0, 15.5, -3)
put(0, K.boiler(), 24.4, -4.6, 0, col=(1.5, 1.5)); put(0, K.boiler(), 27.4, -4.6, 0, col=(1.5, 1.5)); put(0, K.pipes(18.6, .07, n=3, gap=.22), 30.7, -6.3, 0, 2.3); put(0, K.pipes(18.6, .05, 0x7a3f2e, n=2), 30.7, -5.6, 0, 2.6); pm = K.pipes(3.4, .06, 0x6f6a60, 1); [put(0, pm, 34.6, -5.9 + 0 * i, 0, .75 + i * .45) for i in range(3)]; pv = M(); pv.mat(0x6f6a60, .5, .45, 1.); [pv.cyl((x, 0, 0), (x, 2.4, 0), .06, 10) for x in (-1.7, 1.7)]; put(0, pv, 34.6, -5.9, col=(3.6, .3)); [dyn(0, 'valve', f'valve{i}', 33.5 + i * 1.1, -5.82, 0, .75 + [0, .9, .45][i] + 0) for i in range(3)]
pu = M(); pu.mat(0x365a6a, .45, .2, .95); pu.put(M().mat(0x365a6a, .45, .2, .95).lathe([(0, 0), (.24, 0), (.24, .5), (.12, .58), (0, .58)], seg=22), 0, .34, 0, tilt=(0, 0, 90)); pu.lathe([(0, .05), (.3, .05), (.3, .3), (.12, .5), (.12, .9)], .3, 0, 0, 20); pu.box(0, .05, 0, 1.2, .1, .6, .01); put(0, pu, 37.6, -4.6, 0, col=(1.3, .7)); put(0, K.epanel(), 39.95, -3.6, -90, col=(.85, .3)); dyn(0, 'spot', 'pumpbox', 39.8, -3.6, -90, 1.2); put(0, K.shelf(1.4, 2., .45, 5, 'box', 3), 22.3, -.35, 180, col=(1.4, .5)); [fix(0, x, -3.2, 0, b) for x, b in ((25, 1), (31, 0), (37, 1))]; put(0, K.pipes(6, .06, n=1), 21.35, -3.4, 90, 1.1)
[put(0, K.shelf(1.4, 2., .45, 5, 'box', 20 + i), 44.6 + i * 1.5, -6.2, 0, col=(1.4, .5)) for i in range(4)]; fix(0, 46.8, -3.2, 0, 1); [put(0, K.box_(.5, .4, .4), x, z, r, y, col=(.5, .4)) for x, z, r, y in ((44.3, -2., 10, 0), (44.5, -2.05, 30, .4), (44.4, -1.2, -8, 0), (49.3, -3, 80, 0))]; put(0, K.wheelchair(), 48.8, -1.6, -130, col=(.6, .7)); put(0, K.horse(), 49.2, -4.6, 200, col=(.4, .8))
[put(0, K.washer(), 4.2 + i * 1.1, 8.9, 180, col=(1., .9)) for i in range(4)]; put(0, K.table(2.2, .9), 10.4, 6., 0, col=(2.2, .9)); [fix(0, x, 6, 0, 1) for x in (6.5, 11)]; put(0, K.shelf(1.3, 2., .5, 5, 'linen', 30), 13.6, 5., -90, col=(1.3, .5)); lc = M(); K.steel(lc); [lc.cyl((x, .15, z), (x, .9, z), .012, 6) for x in (-.4, .4) for z in (-.28, .28)]; K.cloth(lc, 0xb9bfb0); lc.box(0, .5, 0, .78, .6, .54, .06); put(0, lc, 7.4, 4.6, 15, col=(.8, .6)); put(0, lc, 12.4, 8.4, 70, col=(.8, .6))
put(0, K.morgue(), 20, 9.28, 180, col=None); LV[0].col += [[18.62, 8.72, .06, .6, 0, 2], [21.38, 8.72, .06, .6, 0, 2]]
for i in range(9): c, r = i % 3, i // 3; dyn(0, 'mdoor', f'md{i}', 20 + (c - 1) * .867, 8.1, 180, .45 + r * .655)
put(0, K.gurney(), 16, 5.6, 0, col=(.65, 1.95)); put(0, K.gurney(), 24.6, 6.6, 0, col=(.65, 1.95)); put(0, K.sheetbody(1.68, 12), 24.6, 6.6, 0, .87, dec=(0, .61)); put(0, K.sink(), 14.4, 7.6, 90, col=(.5, .55)); put(0, K.counter(2.2, .9), 14.5, 4.6 + 0, 90, col=(2.2, .6)); put(0, K.epanel(), 25.8, 4.2, -90, col=(.85, .3)); dyn(0, 'spot', 'mbreaker', 25.65, 4.2, -90, 1.2); fix(0, 18, 5.6); fix(0, 22, 5.6, 0, 1); lamp(0, 20, 2.75, 5.2, 'morgue', 1.2, .8, .2)
put(0, K.pipes(49, .08, n=3, gap=.24), 25, .35, 0, 2.62); put(0, K.pipes(49, .05, 0x5d6a66, n=2), 25, 2.45, 0, 2.7); [junk(0, K.debris(60 + i, 34, 1.), x, z, lo=0) for i, (x, z) in enumerate(((5, 2.3), (12, .6), (23, 2.2), (28, .6), (35, 2.2), (45, 1)))]; put(0, K.bags(9, 1), 44.6, 2.4, 0, col=(1.7, .4)); [put(0, K.tank(), 26.8 + i * .28, 2.6, col=(.25, .25)) for i in range(3)]; put(0, K.gurney(), 32.5, 2.3, 90, col=(.65, 1.95))
# ---- 1층
put(1, K.cot(), 4.0, -5.3, 0, col=(.75, 1.8, .5)); put(1, K.blanket(), 4.0, -5.3, 0); put(1, K.desk(1.5), 6.9, -6.05, 0, col=(1.5, .7)); put(1, K.ochair(), 6.9, -5.3, 170, col=(.4, .4)); put(1, K.phone(), 7.35, -6.0, 0, .755); dyn(1, 'handset', 'tel1', 7.35, -6.035, 0, .87); put(1, K.cup(), 6.4, -5.85, 40, .755); put(1, K.book(), 6.8, -5.88, 4, .755); dyn(1, 'spot', 'log', 6.8, -5.88, 0, .8); put(1, K.locker(3), 9.08, -5.3, -90, col=(1.15, .5)); put(1, K.cabinet(.9, 1.0, .42, 0x9a8a6a), 9.08, -3.6, -90, col=(.9, .45)); dyn(1, 'gift', 'gift', 9.08, -3.75, -80, 1.04); put(1, K.toolbox(), 4.0, -.4, 175, .0, col=(.45, .25)); dyn(1, 'spot', 'toolbox', 4.0, -.45, 0, .15); put(1, K.mirror(), 3.48, -2.6, 90, 1.5); dyn(1, 'spot', 'mirror', 3.6, -2.6, 90, 1.5); put(1, K.sink(), 3.75, -2.6, 90, col=(.5, .5)); fix(1, 6.4, -3.2, 0); put(1, K.radio(1), 9.05, -3.3, -100, 1.04); put(1, K.clock(), 6.6, -6.5, 0, 2.55 - .0); put(1, K.table(.7, .5), 5.3, -.4, 180, col=(.7, .5)); put(1, K.radiator(), 5.2, -6.4, 0)
dl = M(); K.steel(dl, 0x5c6468); dl.lathe([(0, 0), (.08, 0), (.085, .015), (0, .02)], seg=18); dl.tube([(0, .02, 0), (0, .3, -.05), (.0, .42, .06)], .008, 6); dl.mat(0x2f5a4a, .4, .1, .5); dl.lathe([(.03, .1), (.1, 0), (.095, 0), (.03, .09)], 0, .36, .08, 18); dl.mat(0xffe2b0, .3, 0, 0, 2); dl.lathe([(0, .02), (.05, .01)], 0, .36, .08, 14); put(1, dl, 6.25, -6.15, 0, .755); lamp(1, 6.25, 1.08, -6.05, 'guard', .55, .12, .12)
put(1, K.counter(4., 1.05), 13.6, -1.6, 0, col=(4., .7)); [put(1, K.shelf(1.4, 2.1, .42, 6, 'med', 40 + i), 10.3 + i * 1.5, -6.3, 0, col=(1.4, .45)) for i in range(5)]; [put(1, K.shelf(1.4, 2.1, .42, 6, 'med', 50 + i), 11.2 + i * 2.4, -4.2, 0, col=(1.4, .45)) for i in range(3)]; [fix(1, x, -3, 0, b) for x, b in ((11.6, 0), (15.6, 1))]; junk(1, K.debris(70), 12.4, -3)
for i in range(3): x = 23 + i * 3.5; put(1, K.gurney(), x, -5.2, 0, col=(.65, 1.95)); put(1, K.curtain(2.6, 1.95, .8 - i * .15, 60 + i), x + 1.3, -5.1, 90); put(1, K.monitor(0), x - .7, -6.45, 0, 1.6); put(1, K.ivstand(), x - .55, -6., col=(.3, .3))
put(1, K.crash(), 32.4, -2.4, -90, col=(.6, .5)); put(1, K.counter(2.4, .9), 22.6, -.5, 180, col=(2.4, .6)); put(1, K.sink(), 30.4, -.32, 180, col=(.55, .5)); [fix(1, x, -3, 0, b) for x, b in ((23.6, 1), (27.2, 0), (30.8, 1))]; junk(1, K.papers(71, 9), 28, -2.4); put(1, K.wheelchair(), 31.6, -4., 200, col=(.6, .7))
put(1, K.xray(), 36.4, -4.4, 90, col=(.9, 2.1)); put(1, K.viewbox(1), 33.1, -2.6, 90, 1.6, dec=(0, .5)); put(1, K.viewbox(0), 33.1, -2.6, 90, 1.6, dec=(.501, 1)); dyn(1, 'spot', 'viewbox', 33.3, -2.6, 90, 1.6); put(1, K.epanel(), 39.95, -1.6, -90, col=(.85, .3)); dyn(1, 'spot', 'xpanel', 39.8, -1.6, -90, 1.2); put(1, K.locker(3), 38.6, -6.3, 0, col=(1.15, .5)); fix(1, 36.6, -3)
for l in (1, 2):
    [put(l, K.stall(), 44.6 + i * 1.05, -5.8, 0) for i in range(3)]; [put(l, K.toilet(), 44.6 + i * 1.05, -6.1, 0, col=(.45, .6)) for i in range(3)]; LV[l].col += [[44.1 + i * 1.05, -5.8, .04, .75, 0, 2] for i in range(4)]; [put(l, K.sink(), 49.6, -4.4 + i * .9, -90, col=(.5, .55)) for i in range(3)]; [put(l, K.mirror(), 49.92, -4.4 + i * .9, -90, 1.5) for i in range(3)]; fix(l, 46.8, -3, 0, l % 2); junk(l, K.debris(80 + l), 46, -2)
put(1, K.counter(4.4, 1.05), 10., 4.2, 180, col=(4.4, .7)); put(1, K.desk(), 5.2, 8.6, 180, col=(1.3, .7)); put(1, K.desk(), 9.4, 8.6, 180, col=(1.3, .7)); put(1, K.crt(0), 5.2, 8.7, 180, .755); put(1, K.crt(0), 9.4, 8.7, 180, .755); put(1, K.ochair(), 5.2, 7.8, 10, col=(.4, .4)); put(1, K.ochair(), 9.4, 7.7, -30, col=(.4, .4)); [put(1, K.shelf(1.4, 2., .42, 5, 'file', 85 + i), 3.75, 4.2 + i * 1.5, 90, col=(1.4, .45)) for i in range(3)]; put(1, K.cabinet(.8, .9, .3, 0x6f7a78), 12.75, 7.2, -90, 1.0, col=(.8, .3)); dyn(1, 'spot', 'keybox', 12.6, 7.2, -90, 1.4); [fix(1, x, 6, 0, b) for x, b in ((5.8, 1), (10.4, 0))]; junk(1, K.papers(88, 12, 1.2), 8, 6.6)
put(1, K.counter(5., 1.1, .7), 30., 4.4, -90 + 90 + 0, col=(5., .8)); [put(1, K.bench(3), x, z, r, col=(1.7, .6)) for x, z, r in ((16.6, 7.2, 0), (18.8, 7.2, 0), (16.6, 8.9, 180), (18.8, 8.9, 180), (25., 7.6, 0), (27.2, 7.6, 0))]; put(1, K.vending(), 13.55, 5.2, 90, col=(1., .8)); put(1, K.vending(), 13.55, 6.4, 90, col=(1., .8)); put(1, K.bags(18, 3), 23, 11.3, 0, col=(1.8, .5)); [put(1, K.bags(12, 5 + i), 23 + s * 1.5, 11.35, s * 8, col=(1.8, .5)) for i, s in enumerate((-1, 1))]; put(1, K.wheelchair(), 20.8, 10.2, 30, col=(.6, .7))
for x in (18, 28): c = M(); c.mat(0xcfcabb, .6, 0, .9); c.box(0, 1.45, 0, .55, 2.9, .55, .02, seg=.3); put(1, c, x, 5.6, 0, col=(.55, .55, 3)); [fix(1, xx, z, 0, b) for xx, z, b in ((x - 2.6, 5, 0), (x + 2.6, 8.6, 1), (x - 2.6, 8.6, 1))]
[junk(1, K.debris(90 + i, 44, 1.4), x, z) for i, (x, z) in enumerate(((21, 6), (26, 9.4), (15.4, 10.4), (31, 7.4)))]; [junk(1, K.ctile(95 + i), x, z) for i, (x, z) in enumerate(((22.4, 7.4), (17.2, 5.4), (30.6, 9.6), (6, 1.5), (35, 1.2), (46, 1.7)))]; [junk(1, K.papers(100 + i, 8, 1.), x, z) for i, (x, z) in enumerate(((24, 5), (18, 10), (4, 1.5), (12, 1.3), (37, 1.6)))]
[put(1, K.table(1.6, .8), x, z, 0, col=(1.6, .8)) for x in (36, 39.6, 43.2) for z in (5.2, 7.8)]; [put(1, K.chair([0x8a6a3a, 0x4f6d78][i % 2]), x + s * .4 + rr.normal(0, .08), z + t * .62, (0 if t < 0 else 180) + rr.normal(0, 14), col=(.42, .42)) for i, x in enumerate((36, 39.6, 43.2)) for z in (5.2, 7.8) for s in (-1, 1) for t in (-1, 1)]; put(1, K.counter(3.6, 1.), 47.2, 6.1, -90, col=(3.6, .7)); put(1, K.fridge(), 47.6, 3.3, -90, col=(.65, .65)); [fix(1, x, 6, 0, b) for x, b in ((36.5, 0), (41, 1), (45.4, 0))]; put(1, K.radio(), 47.1, 7.3, -90, 1.02)
put(1, K.bench(3), 30.2, .5, 0, col=(1.7, .55)); put(1, K.gurney(), 48.6, 2.3, 90, col=(.65, 1.95)); put(1, K.exting(), 21.6, .16); put(1, K.bin_(), 11.2, 2.5)
# ---- 2층
for i in range(4): [put(2, K.shelf(1.5, 2.3, .5, 6, 'file', 110 + i * 3 + j), 5.4 + i * 3.4 + (1.7 if 0 else 0), -5.9 + j * 1.55, 90, col=(1.5, .55, 2.3)) for j in range(3)]
[put(2, K.shelf(1.5, 2.3, .5, 6, 'file', 130 + j), 17.6, -5.6 + j * 1.55, -90, col=(1.5, .55, 2.3)) for j in range(3)]; put(2, K.desk(1.2), 14.6, -.55, 180, col=(1.2, .7)); put(2, K.ochair(), 14.5, -1.3, 0, col=(.4, .4)); dyn(2, 'spot', 'recdesk', 14.6, -.6, 180, .8); [fix(2, x, -3.3, 90, b) for x, b in ((7.1, 1), (10.5, 0), (13.9, 1))]; put(2, dl, 14.95, -.45, 180, .755); lamp(2, 14.95, 1.08, -.55, 'records', .5, .12, .12); [junk(2, K.papers(140 + i, 16, 1.2), x, -2) for i, x in enumerate((6, 9, 12.6))]
put(2, K.optable(), 26.6, -3.9, 0, col=(.6, 2.)); put(2, K.oplight(), 26.1, -4.1, 0, CH); lamp(2, 26.6, 1.95, -4.1, 'surgery', 2.2, .5, .5); put(2, K.crash(), 29., -5.6, 0, col=(.6, .5)); put(2, K.ventilator(1), 25.4, -5.1, 20, dec=(0, .66), col=(.5, .5)); put(2, K.monitor(1), 25.3, -4.4, 60, 1.5, dec=(0, .66)); put(2, K.counter(3., .9), 31.2, -.5, 180, col=(3., .6)); put(2, K.cabinet(1.2, 1.9), 21.6, -3.4, 90, col=(1.2, .45)); put(2, K.cabinet(1.2, 1.9), 21.6, -4.9, 90, col=(1.2, .45)); put(2, K.stool(), 27.8, -3.2, col=(.35, .35)); put(2, K.tank(), 24.2, -6.2, col=(.25, .25)); put(2, K.tank(), 23.9, -6.2, col=(.25, .25)); [fix(2, x, -3, 0, b) for x, b in ((23.4, 0), (30.4, 1))]; put(2, K.viewbox(0), 32.9, -3.6, -90, 1.6); put(2, K.swbox(), 30.0, -6.52, 0, 1.28); dyn(2, 'lever', 'sw306b', 30.0, -6.45, 0, 1.27); put(2, K.ivstand(), 27.5, -5., col=(.3, .3))
[put(2, K.bed(0, 60 + i), 34.9 + i * 2.2, -5.1, 0, col=(1.05, 2.15)) for i in range(2)]; fix(2, 36.6, -3, 0); put(2, K.curtain(2.2, 1.95, .6, 66), 36., -4.9, 90); put(2, K.sink(), 39.5, -.32, 180, col=(.55, .5))
put(2, K.desk(1.8, 0x5a3420), 7.6, 7.7, 0, col=(1.8, .7)); put(2, K.ochair(), 7.6, 8.5, 180, col=(.4, .4)); put(2, K.sofa(1.8, 0x3a2a22), 10.8, 4.4 + 0, -90, col=(1.8, .8)); put(2, K.table(1., .5, 0x5a3420), 9.8, 5.2, 90, col=(1., .5)); put(2, K.shelf(1.5, 2.1, .4, 6, 'file', 150), 3.75, 5.2, 90, col=(1.5, .45)); put(2, K.shelf(1.5, 2.1, .4, 6, 'file', 151), 3.75, 6.8, 90, col=(1.5, .45)); put(2, K.phone(), 8.2, 7.6, 180, .755); fix(2, 7.6, 6, 0)
put(2, K.mat_(), 15, 6.6, 0); put(2, K.mat_(0xb5803a), 16.05, 6.6, 0); put(2, K.mat_(0x4a7a52), 17.1, 6.6, 0); put(2, K.horse(), 13.4, 8.2, 60, col=(.4, .8)); put(2, K.blocks(3), 16, 7); put(2, K.blocks(4), 15.2, 5.8); put(2, K.bear(), 17.3, 7.3, 200, .06); put(2, K.bear(0xb9b2a0), 19.2, 8.7, 160, .0, sc=1.3); put(2, K.piano(), 21.6, 6., -90, col=(1.5, .7)); dyn(2, 'spot', 'piano', 21.4, 6., -90, .8); put(2, K.stool(), 20.7, 6., col=(.35, .35)); put(2, K.table(1.2, .7), 19., 4., 0, col=(1.2, .7), sc=1); put(2, K.board(2., 1.1, 0xcfd8cc), 14.2, 2.88, 0, 1.55); dyn(2, 'spot', 'bday', 14.2, 3.0, 0, 1.55); put(2, K.shelf(1.4, 1.2, .35, 4, 'box', 160), 12.4, 5., 90, col=(1.4, .4)); [fix(2, x, 6, 0, b) for x, b in ((14.6, 1), (19, 0))]; put(2, K.ball(.24, 0xb5433a), 13.3, 6.3)
put(2, K.pbars(), 25.4, 6.4, 0, col=(.9, 3.4)); put(2, K.mat_(), 29.4, 7.8, 90); put(2, K.mat_(0x3a5a4a), 29.4, 6.7, 90); put(2, K.ball(.36), 32.6, 8.3); put(2, K.ball(.3, 0x3f6a9a), 31.9, 8.7); put(2, K.wheelchair(), 34.8, 5., -60, col=(.6, .7)); put(2, K.wheelchair(), 35, 6.4, -110, col=(.6, .7)); put(2, K.mirror(), 35.9, 7.6, -90, 1.2, sc=1.9); [fix(2, x, 6, 0, b) for x, b in ((24.6, 0), (29, 1), (33.4, 0))]; put(2, K.bench(3), 23.2, 3.3 + .3, 0, col=(1.7, .55)); put(2, K.stool(), 27.4, 5.2, col=(.35, .35))
put(2, K.locker(4), 37.2, 9.1, 180, col=(1.55, .5)); dyn(2, 'spot', 'nlocker', 37.0, 8.8, 180, 1.2); put(2, K.sofa(), 36.5, 5., 90, col=(1.8, .8)); put(2, K.table(1.2, .7), 41.6, 6.2, 0, col=(1.2, .7)); [put(2, K.chair(), x, z, r, col=(.42, .42)) for x, z, r in ((41.2, 5.5, 5), (42.1, 6.95, 185))]; put(2, K.fridge(), 47.6, 8.9, 180, col=(.65, .65)); put(2, K.counter(2.4, .9), 45.6, 9.05, 180, col=(2.4, .6)); put(2, K.tv(0), 47.55, 5.5, -90, 1.4); put(2, K.cot(), 46.9, 4.4 + .4, 0, col=(.75, 1.8, .5)); [fix(2, x, 6, 0, b) for x, b in ((39.5, 1), (44.5, 0))]; put(2, K.board(1.2, .8), 41, 9.3, 180, 1.6)
put(2, K.gurney(), 23.4, .5, 90, col=(.65, 1.95)); put(2, K.wheelchair(), 33.6, 2.2, 160, col=(.6, .7)); put(2, K.bench(3), 13, .48, 0, col=(1.7, .55)); put(2, K.bin_(), 24.8, 2.55); put(2, K.exting(), 21.6, .16); [junk(2, K.papers(170 + i, 8, .9), x, 1.4) for i, x in enumerate((5, 11, 22, 31, 39, 47))]; [junk(2, K.ctile(180 + i), x, 1.6) for i, x in enumerate((8, 26, 36, 44))]; [junk(2, K.debris(190 + i, 34, 1.1), x, z) for i, (x, z) in enumerate(((16, 2.), (30, .6), (24, 7), (41, 1), (19, 5)))]
[put(3, K.box_(), x, z, r, col=(.4, .3)) for x, z, r in ((4.3, 3.5, 20), (4.4, 3.4, -10))]

# ---------- 벽 ----------
ARCH = [[] for _ in range(4)]  # (모서리, u, v, 법선, 크기, 재질, 방, uv 원점/배율)
def openings(rm, side):
    l, (x0, z0, x1, z1) = rm['l'], rm['r']; o = []
    for d in DOORS:
        if d['l'] != l: continue
        if d['side'] in 'ns' and side in 'ns' and abs(d['z'] - (z0 if side == 'n' else z1)) < .01 and x0 <= d['x'] <= x1: o.append((d['x'] - d['w'] / 2, d['x'] + d['w'] / 2, 0, d['h']))
        if d['side'] == 'e' and side in 'we' and abs(50 - (x0 if side == 'w' else x1)) < .01 and z0 <= 1.4 <= z1: o.append((1.4 - d['w'] / 2, 1.4 + d['w'] / 2, 0, d['h']))
    for w in WINS:
        if w['l'] != l: continue
        if side in 'ns' and w['side'] in 'ns' and abs(w['at'] - (z0 if side == 'n' else z1)) < .01 and x0 <= w['c'] <= x1: o.append((w['c'] - w['w'] / 2, w['c'] + w['w'] / 2, w['y'], w['y'] + w['h']))
        if side in 'we' and w['side'] in 'we' and abs(w['at'] - (x0 if side == 'w' else x1)) < .01 and z0 <= w['c'] <= z1: o.append((w['c'] - w['w'] / 2, w['c'] + w['w'] / 2, w['y'], w['y'] + w['h']))
    for (id, s, a, b) in OPEN:
        if (rm['id'] == id and side == 'n') or (rm['id'] == f'c{l}' and side == 's' and RM[id]['l'] == l): o.append((a, b, -1, 99))
    return o
def quad(l, o, u, v, n, mat, rm, uvo, uvs, holes=(), split=None):
    """o에서 u, v로 뻗은 면. holes는 (u0,u1,v0,v1)"""
    ARCH[l].append(dict(o=np.array(o, float), u=np.array(u, float), v=np.array(v, float), n=np.array(n, float), mat=mat, rm=rm, uvo=uvo, uvs=uvs, holes=list(holes), split=split))
for rm in RM.values():
    l, (x0, z0, x1, z1), i = rm['l'], rm['r'], rm['i']; y = l * H; st = rm['id'][:2] in ('sa', 'sb'); h = H if st and l < 3 else CH + (.05 if st else 0); W, F, C = rm['wall'], rm['floor'], rm['ceil']
    op = [o[0] for o in OPEN]; a0 = T if rm['id'] not in op else -T
    X0, X1, Z0, Z1 = x0 + T, x1 - T, z0 + a0, z1 - T; vs = 1 / (h if st else 2.9); sp = 'corr' if rm['id'][0] == 'c' and len(rm['id']) == 2 else None
    for side, p0, d, n, L, base in (('n', (X0, y, Z0), (1, 0, 0), (0, 0, 1), X1 - X0, X0), ('s', (X0, y, Z1), (1, 0, 0), (0, 0, -1), X1 - X0, X0), ('w', (X0, y, Z0), (0, 0, 1), (1, 0, 0), Z1 - Z0, Z0), ('e', (X1, y, Z0), (0, 0, 1), (-1, 0, 0), Z1 - Z0, Z0)):
        ho = [(a - base, b - base, c, e) for a, b, c, e in openings(rm, side)]
        if any(o[2] < 0 for o in ho) and rm['id'] in op: continue
        quad(l, p0, np.array(d) * L, (0, h, 0), n, W, i, (base / 5.8 + i * .37, 0), (1 / 5.8, vs), [(max(0, a), min(L, b), max(0, c), min(h, e)) for a, b, c, e in ho], sp)
    if not st or l == 0: quad(l, (X0, y, Z0), (X1 - X0, 0, 0), (0, 0, Z1 - Z0), (0, 1, 0), F, i, (X0 / 2.4, Z0 / 2.4), (1 / 2.4, 1 / 2.4), (), sp)
    elif st: quad(l, (X0, y, -1.5), (X1 - X0, 0, 0), (0, 0, Z1 + 1.5), (0, 1, 0), F, i, (X0 / 2.4, 0), (1 / 2.4, 1 / 2.4))
    if not st or l == 3: quad(l, (X0, y + h, Z0), (X1 - X0, 0, 0), (0, 0, Z1 - Z0), (0, -1, 0), C, i, (X0 / (2.4 if C == 'ceil' else 5.8), Z0 / 2.4), (1 / (2.4 if C == 'ceil' else 5.8), 1 / 2.4), (), sp)
    else: quad(l, (X0, y + CH, -1.5), (X1 - X0, 0, 0), (0, 0, Z1 + 1.5), (0, -1, 0), C, i, (X0 / 2.4, 0), (1 / 2.4, 1 / 2.4)); quad(l, (X0, y + CH, -1.5), (X1 - X0, 0, 0), (0, H - CH, 0), (0, 0, -1), W, i, (0, 0), (1 / 5.8, 1 / 5.8))
# 문·창 안쪽 면과 틀
def reveal(l, side, at_, a, b, y0, y1, thick=T, win=False):
    y = l * H; m = M(); K.paint(m, 0x8c9a94) if not win else K.paint(m, 0xc9cbc2); t = .055; dd = 2 * thick + .03; w = b - a; c = (a + b) / 2
    m.box(-w / 2 + t / 2 - .02, (y0 + y1) / 2, 0, t, y1 - y0, dd, .008); m.box(w / 2 - t / 2 + .02, (y0 + y1) / 2, 0, t, y1 - y0, dd, .008); m.box(0, y1 - t / 2 + .02, 0, w, t, dd, .008)
    if win: m.box(0, y0 - .01, 0, w + .08, .05, dd + .08, .012); m.box(0, (y0 + y1) / 2, 0, .05, y1 - y0, .05, .008) if w < 3 else [m.box(x, (y0 + y1) / 2, 0, .06, y1 - y0, .06) for x in (-w / 6, w / 6)]
    if side in 'ns': put(l, m, c, at_, 0, 0)
    else: put(l, m, at_, c, 90, 0)
for d in DOORS: reveal(d['l'], 'n' if d['side'] in 'ns' else 'e', 50 if d['side'] == 'e' else d['z'], (1.4 if d['side'] == 'e' else d['x']) - d['w'] / 2, (1.4 if d['side'] == 'e' else d['x']) + d['w'] / 2, 0, d['h'])
for w in WINS: reveal(w['l'], w['side'], w['at'], w['c'] - w['w'] / 2, w['c'] + w['w'] / 2, w['y'], w['y'] + w['h'], win=True)
for d in DOORS:
    if d['l'] and d['side'] in 'ns' and d['id'][:2] not in ('sa', 'sb'): put(d['l'], K.rsign(), d['x'] + d['w'] / 2 + .2, .08 if d['side'] == 'n' else 2.72, 0 if d['side'] == 'n' else 180, 2.2)
def leaf(w, h, kind):
    m = M()
    if kind == 'steel': K.paint(m, 0x6f7f7a); m.box(0, h / 2, 0, w - .02, h - .02, .045, .004); K.paint(m, 0x7d8d88); [m.box(0, y, s * .024, w - .2, hh, .006, .004) for y, hh in ((h * .27, h * .36), (h * .72, h * .4)) for s in (-1, 1)]; K.steel(m); [m.cyl((w / 2 - .1, 1.0, s * .025), (w / 2 - .1, 1., s * .07), .012, 8) for s in (-1, 1)]; [m.cyl((w / 2 - .1, 1., s * .07), (w / 2 - .22, 1., s * .07), .011, 8) for s in (-1, 1)]
    else:
        c = 0xb08d62 if kind == 'slide' else 0xa07c52; gw, g0, g1 = (.16, 1.0, 1.75) if kind == 'slide' else (.24, 1.35, 1.8); gx = w / 2 - .26 if kind == 'slide' else 0; K.wood(m, c); L, Rr = -w / 2 + .01, w / 2 - .01
        m.box((L + gx - gw / 2) / 2, h / 2, 0, gx - gw / 2 - L, h - .02, .04, .003); m.box((Rr + gx + gw / 2) / 2, h / 2, 0, Rr - gx - gw / 2, h - .02, .04, .003); m.box(gx, g0 / 2, 0, gw, g0 - .02, .04, .001); m.box(gx, (h + g1) / 2 - .005, 0, gw, h - g1 - .01, .04, .001); m.mat(0x39464a, .08, 0, .5); m.box(gx, (g0 + g1) / 2, 0, gw, g1 - g0, .008, .001); K.steel(m, 0x8f9696); m.box(0, .13, 0, w - .06, .22, .046, .002)
        K.steel(m)
        if kind == 'slide': [m.cyl((-w / 2 + .1, .85, s * .045), (-w / 2 + .1, 1.3, s * .045), .013, 8) for s in (-1, 1)]; [m.cyl((-w / 2 + .1, y, -.045), (-w / 2 + .1, y, .045), .009, 6) for y in (.88, 1.27)]
        else: [m.cyl((w / 2 - .08, 1., s * .02), (w / 2 - .08, 1., s * .065), .012, 8) for s in (-1, 1)]; [m.cyl((w / 2 - .08, 1., s * .065), (w / 2 - .2, 1., s * .065), .01, 8) for s in (-1, 1)]
    return m

# ---------- 내보내기 ----------
def pack(path, meta, arrays):
    off, info, out = 0, {}, []
    for k, a in arrays.items(): b = a.tobytes(); info[k] = [off, a.dtype.str[1:], a.shape[1] if a.ndim > 1 else 1, len(a)]; b += b'\0' * (-len(b) % 4); out.append(b); off += len(b)
    h = json.dumps(dict(meta, arrays=info), ensure_ascii=False, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); open(path, 'wb').write(struct.pack('<I', len(h)) + h + b''.join(out))
def qpos(v): o = v.min(0); s = float((v.max(0) - o).max()) or 1.; q = np.zeros((len(v), 4), 'u2'); q[:, :3] = np.round((v - o) / s * 65535); return q, [round(float(x), 5) for x in o], round(s, 6)
def qn(n): q = np.zeros((len(n), 4), 'i1'); l = np.linalg.norm(n, axis=1, keepdims=True); q[:, :3] = np.round(n / np.where(l > 0, l, 1) * 127); return q
def lightmap(l, size=2048):
    """면마다 라이트맵 자리를 잡는다"""
    qs = ARCH[l]; dims = [(np.linalg.norm(q['u']), np.linalg.norm(q['v'])) for q in qs]
    def tryd(d):
        it = sorted(range(len(qs)), key=lambda i: -min(dims[i])); x = y = rowh = 0; out = {}
        for i in it:
            w, h = dims[i]; rot = h > w; W, Hh = (h, w) if rot else (w, h); pw, ph = int(np.ceil(W * d)) + 4, int(np.ceil(Hh * d)) + 4
            if x + pw > size: x, y, rowh = 0, y + rowh, 0
            if y + ph > size or pw > size: return None
            out[i] = (x + 2, y + 2, pw - 4, ph - 4, rot); x += pw; rowh = max(rowh, ph)
        return out
    d = 60.
    while (o := tryd(d)) is None: d *= .985
    return o, d, size
CORR_ROOMS = {}
def arch_mesh(l):
    lm, dens, size = lightmap(l); V, N, U, U1, R_, MAT, F = [], [], [], [], [], [], []; k = 0
    corr = [(r['r'][0], r['r'][2], r['i']) for r in RM.values() if r['l'] == l and r['r'][3] == 0]
    for i, q in enumerate(ARCH[l]):
        L, Hh = np.linalg.norm(q['u']), np.linalg.norm(q['v']); us = {0., L}; vs = {0., Hh}
        for a, b, c, d in q['holes']: us |= {a, b}; vs |= {c, d}
        if q['split']: us |= {x - q['o'][0] for a, b, _ in corr for x in (a, b) if q['u'][0] > 0 and 0 < x - q['o'][0] < L}
        us, vs = sorted(us), sorted(vs); x, y, w, h, rot = lm[i]
        for a, b in zip(us, us[1:]):
            for c, d in zip(vs, vs[1:]):
                if b - a < 1e-4 or d - c < 1e-4 or any(p <= a + 1e-4 and b <= r + 1e-4 and s <= c + 1e-4 and d <= t + 1e-4 for p, r, s, t in q['holes']): continue
                rm = q['rm']
                if q['split']: X = q['o'][0] + (a + b) / 2 * (q['u'][0] / L); rm = next((i_ for x0, x1, i_ in corr if x0 <= X <= x1), rm)
                for s, t in ((a, c), (b, c), (b, d), (a, d)):
                    V.append(q['o'] + q['u'] * (s / L) + q['v'] * (t / Hh)); N.append(q['n']); U.append((q['uvo'][0] + s * q['uvs'][0], q['uvo'][1] + t * q['uvs'][1])); p, r = (t / Hh, s / L) if rot else (s / L, t / Hh); U1.append(((x + p * w) / size, (y + r * h) / size)); R_.append((rm, 0, 0, q['rm']))
                g = np.cross(V[k + 1] - V[k], V[k + 2] - V[k]); ix = [k, k + 1, k + 2, k, k + 2, k + 3] if g @ q['n'] > 0 else [k, k + 2, k + 1, k, k + 3, k + 2]; F += [ix[:3], ix[3:]]; MAT += [q['mat']] * 2; k += 4
    return np.array(V), np.array(N), np.array(U), np.array(U1), np.array(R_, 'u1'), np.array(MAT), np.array(F), dens
def data():
    out = []
    for l in range(4): out.append((arch_mesh(l), LV[l].st.get(), np.concatenate(LV[l].ext)))
    return out
KITS = dict(lever=K.lever, handset=K.handset, wheelchair=K.wheelchair, candle=K.candle, torch=K.torch, gift=K.gift, globe=K.globe, tape=K.tape, bowl=K.bowl, mdoor=K.mdoor, mtray=K.mtray, valve=K.valve, book=K.book, chair=K.chair, sheetbody=K.sheetbody, pole=K.pole, blanket=K.blanket, scarf=K.scarf, cup=K.cup, bear=K.bear, box=lambda: K.box_(.24, .1, .14, 0x4a5358), lock=K.lock, jerry=K.jerry, ambu=K.ambu, boat=K.boat, yarn=K.yarn, linebag=K.linebag, shoes=K.shoes, bunch=K.bunch, nightstand=K.nightstand, cable=lambda: K.pole(), frame=K.frame, stool=K.stool, radio=lambda: K.radio(1), toolbox=K.toolbox, tank=K.tank)
def kits():
    o = {k: f() for k, f in KITS.items()}
    for d in DOORS: o.setdefault(f"door_{d['kind']}_{d['w']}", leaf(d['w'], d['h'], d['kind']))
    return o
def meta(): return dict(H=H, CH=CH, rooms=[dict(id=r['id'], l=r['l'], r=r['r'], name=r['name'], i=r['i']) for r in RM.values()], doors=DOORS, wins=WINS, open=OPEN, col=[L.col for L in LV], dyn=[L.dyn for L in LV], fix=[L.fix for L in LV], lamps=[dict(d, l=L.l) for L in LV for d in L.lamps], screens=SCR)
if __name__ == '__main__':
    for l, (a, p, e) in enumerate(data()): print(l, 'arch v', len(a[0]), 'dens', round(a[7], 1), 'props v', len(p[0]), 't', len(p[4]), 'col', len(LV[l].col))
