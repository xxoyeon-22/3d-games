"""쓰인 글자만 남겨 글꼴을 줄인다. python font.py <나눔글꼴 폴더>"""
import sys, os, glob
from fontTools import subset
D = os.path.dirname(os.path.abspath(__file__)); S = set(''.join(open(f, encoding='utf8').read() for p in ('story/*.js', 'engine/*.js', '*.js', '*.html') for f in glob.glob(f'{D}/../{p}'))) | set(map(chr, range(32, 127))) | set('막내생일ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ마맠만매낸새생이잌일')
for a, b in (('Myeongjo', 'myeongjo'), ('Pen', 'pen'), ('BarunGothic', 'gothic')):
    o = subset.Options(); o.flavor = 'woff2'; o.layout_features = []; o.hinting = False; f = subset.load_font(f'{sys.argv[1]}/Nanum{a}.ttf', o); s = subset.Subsetter(o); s.populate(text=''.join(S)); s.subset(f); p = f'{D}/../../public/hospital/font/{b}.woff2'; subset.save_font(f, p, o); print(b, os.path.getsize(p) // 1024, 'KB')
