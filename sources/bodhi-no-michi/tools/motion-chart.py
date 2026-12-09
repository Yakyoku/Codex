# 「動き」の測定のグラフ（PIL で描く）：接地中の足のすべり量と、腕振りと足の位相
import json, math, sys
from PIL import Image, ImageDraw, ImageFont
d = json.load(open(sys.argv[1])); outp = sys.argv[2]
F = ImageFont.truetype('/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf', 18); Fs = ImageFont.truetype('/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf', 14)
W, H = 1200, 760; im = Image.new('RGB', (W, H), (244, 239, 228)); g = ImageDraw.Draw(im)
def panel(y0, title, series, ymin, ymax, unit, t0=1.0, t1=3.0):
    x0, x1, h = 70, W - 30, 280
    g.text((x0, y0 - 28), title, font=F, fill=(43, 51, 80))
    g.rectangle([x0, y0, x1, y0 + h], outline=(180, 175, 165))
    for k in range(5):
        v = ymin + (ymax - ymin) * k / 4; yy = y0 + h - h * k / 4
        g.line([x0, yy, x1, yy], fill=(225, 220, 210)); g.text((8, yy - 8), f'{v:.1f}{unit}', font=Fs, fill=(86, 96, 122))
    for k in range(int(t0 * 4), int(t1 * 4) + 1):
        t = k / 4; xx = x0 + (x1 - x0) * (t - t0) / (t1 - t0); g.text((xx - 12, y0 + h + 4), f'{t:.2f}s', font=Fs, fill=(86, 96, 122))
    lx = x0 + 10
    for name, col, pts in series:
        P = [(x0 + (x1 - x0) * (t - t0) / (t1 - t0), y0 + h - h * (min(ymax, max(ymin, v)) - ymin) / (ymax - ymin)) for t, v in pts if t0 <= t <= t1]
        if len(P) > 1: g.line(P, fill=col, width=2)
        g.rectangle([lx, y0 + 8, lx + 14, y0 + 20], fill=col); g.text((lx + 20, y0 + 5), name, font=Fs, fill=(43, 51, 80)); lx += 20 + g.textlength(name, font=Fs) + 24
def slide(L, f, st):
    out = []
    for a, b in zip(L, L[1:]):
        v = math.hypot(b[f][0] - a[f][0], b[f][2] - a[f][2]) * 100 if (not a[st] and not b[st]) else 0
        out.append((b['t'], v))
    return out
panel(50, '① 接地中の足のすべり（1フレームあたり cm、0 が理想。10点は 1cm 未満）', [('歩き 左足', (47, 111, 143), slide(d['walk'], 'fL', 'stepL')), ('走り 左足', (181, 67, 46), slide(d['run'], 'fL', 'stepL')), ('走り 右足', (217, 150, 70), slide(d['run'], 'fR', 'stepR'))], 0, 10, '')
R = d['run']
def fwd(k): return [(x['t'], -(x[k][2] - x['pos'][2])) for x in R]
panel(430, '② 走りの腕振りと足（体からの前後の位置 m）：左手は右足と同じ向きに動くのが自然（逆位相）', [('左手', (181, 67, 46), fwd('hL')), ('右足', (47, 111, 143), fwd('fR')), ('左足', (140, 160, 120), fwd('fL'))], -0.8, 0.8, 'm', 1.0, 2.2)
im.save(outp, quality=85)
