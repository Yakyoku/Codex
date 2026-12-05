# 本作で使う文字を含む書体の部分（unicode-range）だけを選んで src/ui/fonts.css を作る。
# 新しい文字（章・台詞）を足したら、npm run build の前に実行する: python3 tools/fonts.py
import re, glob, os
os.chdir(os.path.join(os.path.dirname(__file__), '..'))
used = set()
for f in glob.glob('src/**/*.ts', recursive=True) + glob.glob('src/**/*.css', recursive=True) + ['index.html', 'gallery.html'] + glob.glob('public/*.json'):
    used |= set(open(f, encoding='utf-8').read())
cps = {ord(c) for c in used if ord(c) >= 0x20}
def hit(spec):
    for part in spec.split(','):
        p = part.strip().replace('U+', '').replace('u+', '')
        a, b = (int(x, 16) for x in p.split('-')) if '-' in p else (int(p.replace('?', '0'), 16), int(p.replace('?', 'F'), 16))
        if any(a <= c <= b for c in cps): return True
    return False
base = 'node_modules/@fontsource/shippori-mincho/'
out = ['/* tools/fonts.py で生成。本作で使う文字を含む部分だけを読み込む */']
for w in ('400', '600'):
    for blk in re.findall(r'@font-face\s*\{[^}]*\}', open(base + w + '.css', encoding='utf-8').read()):
        m = re.search(r"url\(\./files/([^)]+?\.woff2)\)", blk); r = re.search(r'unicode-range:\s*([^;]+);', blk)
        if m and r and hit(r.group(1)):
            out.append("@font-face { font-family: 'Shippori Mincho'; font-style: normal; font-display: swap; font-weight: %s; src: url('../../node_modules/@fontsource/shippori-mincho/files/%s') format('woff2'); unicode-range: %s; }" % (w, m.group(1), r.group(1)))
open('src/ui/fonts.css', 'w').write('\n'.join(out) + '\n')
print('font faces:', len(out) - 1)
