"""표지판, 벽보, 그림, 분필 자국을 한 장에 그린다. decals.py <나눔글꼴 폴더> <decals.json>"""
import numpy as np, json, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import layout as Y
FD = sys.argv[1]; OUT = '../../public/hospital'
def F(n, s): return ImageFont.truetype(f'{FD}/Nanum{n}.ttf', s)
IT, PL = {}, [[] for _ in range(4)]
rg = np.random.default_rng(4)
def new(w, h, bg=(0, 0, 0, 0)): im = Image.new('RGBA', (w, h), bg); return im, ImageDraw.Draw(im)
def txt(d, xy, s, f, c, a='mm', sp=8): d.multiline_text(xy, s, font=f, fill=c, anchor=a, spacing=sp, align='center' if a[0] == 'm' else 'left')
def age(im, k=.5):
    a = np.asarray(im, float); h, w = a.shape[:2]; r = np.random.default_rng(w * h); n = np.asarray(Image.fromarray((r.random((max(3, h // 40), max(3, w // 40))) * 255).astype('u1')).resize((w, h), 3), float) / 255; n2 = r.random((h, w)); e = np.minimum(np.minimum(np.arange(w), w - 1 - np.arange(w))[None], np.minimum(np.arange(h), h - 1 - np.arange(h))[:, None]); ed = np.exp(-e / 9.)
    f = 1 - k * (.32 * np.clip(n * 1.6 - .5, 0, 1) + .2 * ed + .08 * n2); a[..., :3] *= f[..., None] ** np.array([.8, 1, 1.35]); return Image.fromarray(np.clip(a, 0, 255).astype('u1'))
def item(name, im): IT[name] = im
def place(l, name, x, y, z, rot, w, dec=(0, 1), tilt=0): PL[l].append(dict(n=name, x=round(x, 3), y=round(y, 3), z=round(z, 3), r=rot, w=w, d=dec, t=tilt))
def paper(w=210, h=297, c=(226, 220, 202, 255)): return new(w, h, c)
def wall(l, name, side, c, y, w, dec=(0, 1), at=None, tilt=0):
    """방 벽에 붙인다: side는 바라보는 방향이 아니라 붙은 벽"""
    e = .012; p = dict(n=(c, at + e, 0), s=(c, at - e, 180), w=(at + e, c, 90), e=(at - e, c, -90))[side]; place(l, name, p[0], y, p[1], p[2], w, dec, tilt)
INK, RED, BLUE_, GRN = (34, 34, 38, 255), (168, 32, 26, 255), (34, 72, 140, 255), (26, 98, 76, 255)
# 방 표지
for d in Y.DOORS:
    if not d['label'] or d['id'][:2] in ('sa', 'sb') or d['l'] == 0 or d['side'] == 'e': continue
    im, D = new(190, 126, (222, 226, 220, 255)); t = d['label']; D.rectangle([0, 98, 190, 126], fill=(74, 118, 104, 255)); txt(D, (95, 50), t, F('SquareEB', 78 if t.isdigit() else min(50, 190 // len(t) - 2)), INK); txt(D, (95, 112), '호' if t.isdigit() else '무진의료원', F('SquareB', 17), (240, 240, 236, 255)); item('s_' + d['id'], age(im, .4))
    x, s = d['x'] + d['w'] / 2 + .2, 1 if d['side'] == 'n' else -1; z = (.08 if s > 0 else 2.72) + s * .16
    for k in (-1, 1): place(d['l'], 's_' + d['id'], x + k * .009, 2.2, z, 90 * k, .28)
for l in range(1, 4):
    im, D = new(300, 330); txt(D, (150, 140), f'{l}F', F('SquareEB', 210), (60, 104, 90, 235)); txt(D, (150, 290), ['', '외래 · 응급실', '수술실 · 재활', '장기호흡기 병동'][l], F('SquareB', 38), (60, 104, 90, 235)); item(f'f{l}', im); wall(l, f'f{l}', 's' if l != 3 else 's', 1.6 if l != 3 else 1.6, 1.75, .8, at=2.72); wall(l, f'f{l}', 's' if l < 3 else 's', 39.3 if l == 3 else 49.0, 1.75, .8, at=2.72)
im, D = new(300, 330); txt(D, (150, 150), 'B1', F('SquareEB', 210), (150, 146, 134, 235)); txt(D, (150, 290), '관계자 외 출입금지', F('SquareB', 34), (150, 60, 44, 235)); item('f0', im); wall(0, 'f0', 's', 1.7, 1.75, .9, at=2.72); wall(0, 'f0', 's', 41.9, 1.75, .9, at=2.72)
for r in ('gen', 'elec', 'boiler', 'store', 'laundry', 'morgue'):
    d = next(q for q in Y.DOORS if q['id'] == r); im, D = new(300, 74); txt(D, (150, 37), d['label'], F('SquareEB', 60), (200, 196, 180, 235)); item('b_' + r, im); wall(0, 'b_' + r, d['side'], d['x'] + d['w'] / 2 + .55, 1.75, .75, at=.08 if d['side'] == 'n' else 2.72)
im, D = new(190, 126, (222, 226, 220, 255)); D.rectangle([0, 98, 190, 126], fill=(74, 118, 104, 255)); txt(D, (95, 50), '307', F('SquareEB', 78), INK); txt(D, (95, 112), '호', F('SquareB', 17), (240, 240, 236, 255)); item('s_307', age(im, .3)); wall(3, 's_307', 'e', .45, 1.72, .3, at=49.92)
# 안내문
def notice(n, title, body, c=GRN, big=34, w=230, h=325, bs=17):
    im, D = paper(w, h); D.rectangle([0, 0, w, 62], fill=c); txt(D, (w / 2, 31), title, F('SquareEB', big), (244, 242, 232, 255)); txt(D, (w / 2, 62 + (h - 62) / 2), body, F('BarunGothic', bs), INK, sp=10); item(n, age(im, .8))
notice('hand', '손을 씻읍시다', '흐르는 물에 30초 이상\n\n손바닥 · 손등\n손가락 사이 · 손톱 밑\n\n당신의 손이\n환자의 숨입니다', bs=20, big=28); notice('oxy', '산소 사용 중', '화기 엄금\n\n라이터 · 성냥 · 담배\n병동 안으로\n가져오지 마십시오', RED, bs=22, big=30); notice('visit', '면회 안내', '평일 14:00 – 15:00\n주말 14:00 – 17:00\n\n한 번에 두 분까지\n마스크를 써 주세요\n\n대답이 없어도\n듣고 계십니다', bs=20); notice('fall', '낙상 주의', '침상 난간을\n꼭 올려 주세요', (178, 118, 24, 255), bs=24); notice('power', '정전 시 행동 요령', '1. 비상 발전기 확인\n2. 호흡기 전원 확인\n3. 수동 환기 준비\n4. 환자 곁을\n떠나지 않는다', RED, bs=20, big=26); notice('typ', '태풍 북상', '9월 3일 외래 휴진\n\n입원 환자께서는\n오전 중 인근 병원으로\n나누어 이송합니다', BLUE_, bs=19)
for n, l, side, c, y, at in (('hand', 3, 'n', 7.8, 1.6, .08), ('oxy', 3, 'n', 14.6, 1.6, .08), ('visit', 3, 'n', 24.4, 1.6, .08), ('power', 3, 's', 15.2, 1.62, 2.72), ('fall', 3, 's', 39.0 + 1.2, 1.6, 2.72), ('oxy', 3, 'n', 35.8, 1.6, .08), ('typ', 1, 'n', 17.2, 1.6, .08), ('visit', 1, 'n', 34.0, 1.6, .08), ('hand', 1, 'n', 44.9, 1.6, .08), ('typ', 2, 'n', 16.4, 1.6, .08), ('hand', 2, 's', 34.0, 1.6, 2.72), ('fall', 2, 's', 24.6, 1.6, 2.72), ('power', 0, 'n', 6.6, 1.6, .08), ('visit', 3, 'w', .5, 1.6, .08)): wall(l, n, side, c, y, .36, at=at, tilt=float(rg.normal(0, 1.6)))
im, D = new(900, 170); txt(D, (450, 85), '무진의료원', F('MyeongjoExtraBold', 150), (54, 92, 80, 245)); item('logo', im); wall(1, 'logo', 'n', 27.0, 2.35, 2.6, at=.08)
im, D = new(420, 520, (46, 78, 70, 255)); txt(D, (210, 46), '층별 안내', F('SquareEB', 40), (236, 234, 220, 255))
for i, (a, b) in enumerate((('3F', '장기호흡기 병동 301–307\n간호사실 · 처치실'), ('2F', '의무기록실 · 수술실\n재활치료실 · 놀이방'), ('1F', '접수 · 응급실 · 약국\n방사선실 · 당직실'), ('B1', '발전기실 · 기계실\n영안실'))): txt(D, (52, 140 + i * 104), a, F('SquareEB', 44), (222, 196, 120, 255)); txt(D, (108, 140 + i * 104), b, F('SquareB', 25), (236, 234, 220, 255), 'lm')
item('dir', age(im, .5)); wall(1, 'dir', 'n', 33.3, 1.62, .9, at=.08); wall(1, 'dir', 'n', 16.0, 1.62, .9, at=.08)
im, D = paper(240, 170, (232, 226, 206, 255)); txt(D, (120, 60), '점 검 중', F('SquareEB', 50), RED); txt(D, (120, 122), '계단을 이용해 주세요\n시설팀', F('BarunGothic', 20), INK); item('elev', age(im, .8)); [wall(l, 'elev', 'n', 19.3, 1.5, .34, at=.12, tilt=float(rg.normal(0, 3))) for l in range(4)]
# 발전기실 분필
im, D = new(620, 560)
def chalk(D, p, w=5, c=(226, 224, 214)):
    for i in range(len(p) - 1):
        a, b = np.array(p[i], float), np.array(p[i + 1], float); n = max(2, int(np.hypot(*(b - a)) / 1.5))
        for t in np.linspace(0, 1, n): q = a + (b - a) * t + rg.normal(0, 1.1, 2); r = w * rg.uniform(.3, .62); D.ellipse([q[0] - r, q[1] - r, q[0] + r, q[1] + r], fill=(*c, int(rg.uniform(90, 215))))
for i in range(7):
    for j in range(7 - i): x, y = 60 + j * 62 + rg.normal(0, 3), 60 + i * 62 + rg.normal(0, 3); a = np.linspace(0, 6.5, 12); chalk(D, [(x + np.cos(t) * 19, y + np.sin(t) * 19) for t in a], 4.2)
chalk(D, [(300, 505), (560, 500)], 4); txt(D, (470, 455), '28', F('Pen', 110), (226, 224, 214, 190)); item('tri', im.filter(ImageFilter.GaussianBlur(.6))); wall(0, 'tri', 'n', 8.2, 1.5, 1.5, at=-6.52)
im, D = paper(330, 240, (206, 198, 160, 255)); txt(D, (165, 34), '비상 발전기 시동 순서', F('SquareEB', 28), INK); txt(D, (28, 142), '1  연료 밸브를 연다\n2  예열을 10초 누른다\n3  시동을 당긴다\n\n정격 7회로 · 연료 28칸', F('BarunGothicBold', 23), INK, 'lm', 9); item('gen', age(im, .9)); place(0, 'gen', 8.45, 1.77, -3.68, 0, .34)
im, D = paper(300, 210, (214, 206, 176, 255)); txt(D, (150, 34), '배수펌프 압력', F('SquareEB', 28), INK); txt(D, (150, 128), '붉은 관   2\n검은 관   4\n푸른 관   1', F('BarunGothicBold', 28), INK); item('pump', age(im, .9)); wall(0, 'pump', 'n', 36.8, 1.7, .5, at=-6.52)
# 아이들 그림
def kid(n, w, h, f, bg=(236, 232, 218, 255)): im, D = new(w, h, bg); f(D, w, h); item(n, age(im, .45))
def cray(D, p, c, w=5):
    for i in range(len(p) - 1):
        a, b = np.array(p[i], float), np.array(p[i + 1], float); n = max(2, int(np.hypot(*(b - a)) / 1.4))
        for t in np.linspace(0, 1, n): q = a + (b - a) * t + rg.normal(0, .8, 2); r = w * rg.uniform(.35, .6); D.ellipse([q[0] - r, q[1] - r, q[0] + r, q[1] + r], fill=(*c, 235))
def circ(D, x, y, r, c, w=5): cray(D, [(x + np.cos(t) * r, y + np.sin(t) * r) for t in np.linspace(0, 6.4, 18)], c, w)
def man(D, x, y, s, c, hair=0): circ(D, x, y - 44 * s, 15 * s, (40, 34, 34)); cray(D, [(x, y - 28 * s), (x, y + 12 * s)], c, 7 * s); cray(D, [(x - 22 * s, y - 14 * s), (x, y - 20 * s), (x + 22 * s, y - 14 * s)], c, 5); cray(D, [(x - 14 * s, y + 44 * s), (x, y + 12 * s), (x + 14 * s, y + 44 * s)], c, 5); [cray(D, [(x + k * 5 * s, y - 47 * s), (x + k * 5 * s + 1, y - 46 * s)], (30, 30, 30), 5) for k in (-1, 1)]; cray(D, [(x - 6 * s, y - 38 * s), (x, y - 35 * s), (x + 6 * s, y - 38 * s)], (180, 50, 50), 3); hair and [cray(D, [(x + k * 13 * s, y - 52 * s), (x + k * 19 * s, y - 24 * s)], (40, 30, 30), 6) for k in (-1, 1)]
def sea(D, w, h): [cray(D, [(x, h * .58 + i * 16 + 7 * np.sin(x * .09 + i)) for x in range(6, w - 4, 8)], (52, 120 + i * 8, 190), 9) for i in range(int(h * .42 / 16))]
def k1(D, w, h): sea(D, w, h); man(D, w * .36, h * .42, 1.1, (60, 96, 60)); man(D, w * .56, h * .47, .8, (220, 120, 150), 1); circ(D, w * .85, h * .16, 24, (230, 150, 40), 9); txt(D, (w / 2, h - 24), '아빠랑 바다', F('Pen', 44), (40, 40, 60, 255))
def k2(D, w, h): man(D, w * .28, h * .5, 1.25, (60, 96, 60)); cray(D, [(w * .36, h * .43), (w * .9, h * .22)], (235, 200, 60), 7); cray(D, [(w * .36, h * .43), (w * .9, h * .66)], (235, 200, 60), 7); [cray(D, [(w * .4, h * .43), (w * .86, h * (.27 + i * .08))], (240, 214, 90), 6) for i in range(5)]; txt(D, (w / 2, h - 26), '우리 아빠는 밤에 일한다', F('Pen', 34), (40, 40, 60, 255))
def k3(D, w, h): D.rectangle([w * .48, 20, w * .5, h - 60], fill=(120, 110, 100, 255)); man(D, w * .24, h * .5, 1., (220, 120, 150), 1); man(D, w * .75, h * .5, 1., (70, 110, 190)); [circ(D, w * .49 + k * 14, h * .4, 5, (220, 60, 50), 4) for k in (-1, 1)]; txt(D, (w / 2, h - 28), '이준이랑 벽 두드리기', F('Pen', 36), (40, 40, 60, 255))
def k4(D, w, h): cols = [(220, 120, 150), (70, 110, 190), (176, 74, 74), (200, 160, 50), (90, 90, 100), (120, 160, 120), (150, 110, 160)]; [man(D, 38 + i * (w - 76) / 6, h * .5 + (i % 2) * 8, .62, cols[i], i in (0, 2, 5)) for i in range(7)]; txt(D, (w / 2, h - 28), '우리 병실 친구들', F('Pen', 38), (40, 40, 60, 255))
def k5(D, w, h): [cray(D, [(w * .3, h * .7), (w * .7, h * .7), (w * .7, h * .5), (w * .3, h * .5), (w * .3, h * .7)], (220, 140, 170), 7)]; [cray(D, [(w * (.34 + i * .04), h * .5), (w * (.34 + i * .04), h * .4)], (90, 140, 200), 4) for i in range(9)]; txt(D, (w / 2, h * .2), '9월 9일', F('Pen', 60), (190, 60, 60, 255)); txt(D, (w / 2, h - 28), '아홉 살 되는 날', F('Pen', 38), (40, 40, 60, 255))
def k6(D, w, h): D.rectangle([0, 0, w, h], fill=(28, 30, 44, 255)); man(D, w * .5, h * .52, 1.1, (236, 236, 232), 1); cray(D, [(w * .62, h * .42), (w * .66, h * .34)], (240, 190, 70), 8); txt(D, (w / 2, h - 26), '수진 언니', F('Pen', 40), (230, 226, 210, 255))
[kid(f'k{i + 1}', 330, 236, f) for i, f in enumerate((k1, k2, k3, k4, k5, k6))]
for n, s, c, y, at, w in (('k1', 'w', 3.2, 1.6, 50.08, .55), ('k2', 'w', 3.9, 1.45, 50.08, .5), ('k4', 'w', -1.2, 1.7, 50.08, .55), ('k5', 'n', 56.3, 1.7, -4.52, .5), ('k3', 'w', -3.6, 1.65, 50.08, .5), ('k6', 's', 52.0, 1.6, 4.92, .5), ('k1', 's', 52.8, 1.45, 4.92, .45)): wall(3, n, s, c, y, w, at=at, tilt=float(rg.normal(0, 3)))
for n, s, c, y, at, w in (('k3', 'e', -5.0, 1.55, 49.92, .5), ('k6', 'e', -4.2, 1.7, 49.92, .45)): wall(3, n, s, c, y, w, at=at, tilt=2.)
for i, (x, y) in enumerate(((15.6, 1.5), (16.2 - .1, 1.85), (18.9, 1.6), (19.6, 1.45), (20.4, 1.75))): wall(2, f'k{[4, 1, 6, 3, 2][i]}', 'n', x, y, .42, at=2.88, tilt=float(rg.normal(0, 4)))
[wall(1, n, 'w', c, y, .42, at=3.48, tilt=t, dec=(0, .45)) for n, c, y, t in (('k2', -4.6, 1.5, 2), ('k1', -5.3, 1.65, -3), ('k5', -3.9, 1.65, 1))]
# 생일판
im, D = new(760, 418, (206, 216, 200, 255)); txt(D, (380, 48), '우리 병동 생일', F('SquareRoundEB', 52), (70, 100, 90, 255)); L = [('박순례', '1월 19일'), ('최만석', '11월 2일'), ('이정우', '6월 30일'), ('정미란', '4월 8일'), ('한명자', '12월 24일'), ('강이준', '3월 2일'), ('윤하은', '9월 9일')]
for i, (a, b) in enumerate(L): x, y = 200 + (i % 2) * 360, 118 + (i // 2) * 72; D.rounded_rectangle([x - 160, y - 30, x + 160, y + 30], 12, fill=[(240, 230, 200, 255), (232, 214, 214, 255), (214, 226, 236, 255)][i % 3]); txt(D, (x, y), f'{a}   {b}', F('Pen', 42), INK)
txt(D, (560, 334), '우리 막내!', F('Pen', 44), (196, 66, 60, 255)); cray(D, [(480, 334), (375, 336), (392, 326)], (196, 66, 60), 4); item('bday', age(im, .5)); wall(2, 'bday', 'n', 14.2, 1.55, 1.9, at=2.912)
# 글자판
im, D = new(850, 600, (226, 234, 234, 255)); ROW = ['ㄱㄴㄷㄹㅁㅂㅅ', 'ㅇㅈㅊㅋㅌㅍㅎ', 'ㅏㅑㅓㅕㅗㅛㅜ', 'ㅠㅡㅣㅐㅔㅘㅢ', '1234567', '890 ?!.']
for j in range(7): txt(D, (140 + j * 100, 40), str(j + 1), F('SquareB', 28), (150, 70, 60, 255))
for i, r in enumerate(ROW):
    txt(D, (46, 112 + i * 84), '가나다라마바'[i], F('SquareB', 28), (150, 70, 60, 255))
    for j, ch in enumerate(r): D.rectangle([92 + j * 100, 72 + i * 84, 188 + j * 100, 152 + i * 84], outline=(120, 136, 136, 255), width=2); txt(D, (140 + j * 100, 112 + i * 84), ch, F('SquareEB', 50), INK)
item('jamo', im); wall(3, 'jamo', 's', 22.9, 1.55, .82, at=-.105)
im, D = paper(300, 400, (214, 206, 186, 255)); txt(D, (150, 40), '무진일보', F('MyeongjoExtraBold', 40), INK); D.line([16, 70, 284, 70], fill=INK, width=2); txt(D, (150, 112), '갱도 무너진 지 아흐레\n파이프 두드려 살았다', F('MyeongjoExtraBold', 27), INK); D.rectangle([24, 156, 276, 290], fill=(96, 92, 84, 255)); [D.ellipse([60 + i * 60, 190, 100 + i * 60, 235], fill=(150, 144, 130, 255)) or D.rectangle([52 + i * 60, 232, 108 + i * 60, 290], fill=(60, 58, 54, 255)) for i in range(3)]; [D.line([24, 306 + i * 11, 276 - (i == 7) * 90, 306 + i * 11], fill=(90, 86, 78, 255), width=3) for i in range(8)]; item('news', age(im, .8)); wall(3, 'news', 'w', -2.0, 1.55, .34, at=10.78, tilt=-2)
im, D = new(420, 160, (0, 0, 0, 0)); txt(D, (210, 80), '열지 마시오', F('Brush', 110), (150, 34, 26, 230)); item('dont', im); wall(0, 'dont', 's', 20 - 1.3, 1.6, .9, at=2.72, dec=(.5, 1))
for i, (nm, dt) in enumerate((('박순례', '9. 4.'), ('최만석', '9. 5.'), ('이정우', '9. 6.'))): im, D = paper(200, 100, (226, 218, 190, 255)); txt(D, (100, 34), nm, F('Pen', 46), INK); txt(D, (100, 74), dt + ' 새벽', F('Pen', 34), INK); item(f'tag{i}', im)
im, D = paper(240, 170, (236, 226, 170, 255)); txt(D, (120, 85), '번호는 우리 병동\n막내 생일!\n까먹지 말기  - 수진', F('Pen', 38), INK); item('memo', im)
im, D = paper(420, 300, (232, 228, 214, 255)); txt(D, (210, 150), '시설팀\n윤 재 호', F('SquareEB', 70), INK); item('name', im)
def pack_(W=2048):
    it = sorted(IT.items(), key=lambda k: -k[1].size[1]); x = y = rh = 0; pos = {}
    for n, im in it:
        w, h = im.size[0] + 6, im.size[1] + 6
        if x + w > W: x, y, rh = 0, y + rh, 0
        pos[n] = (x + 3, y + 3); x += w; rh = max(rh, h)
    H = y + rh; A = Image.new('RGBA', (W, H), (128, 124, 112, 0))
    for n, (x, y) in pos.items(): im = IT[n]; im2 = im if im.getextrema()[3][0] < 255 else im; A.paste(im2, (x, y))
    return A, {n: [x / W, y / H, IT[n].size[0] / W, IT[n].size[1] / H, IT[n].size[1] / IT[n].size[0]] for n, (x, y) in pos.items()}
A, uv = pack_(); print(A.size, len(uv)); A.save(f'{OUT}/decals.webp', quality=86, method=6); json.dump(dict(uv={k: [round(v, 5) for v in q] for k, q in uv.items()}, place=PL), open(sys.argv[2], 'w'), ensure_ascii=False); A.convert('RGB').save('/home/user/work/dec.jpg')
