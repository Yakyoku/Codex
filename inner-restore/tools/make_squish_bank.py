"""重い水のごぼごぼの録音から、短い「じゅわっ」を切り出して1つの音声ファイルにまとめる（効果音の質感の層・じゅわっ）。
   元の録音：Red Library「R13-57 Heavy Water Gurgles」（USC Cinema / Sunset Editorial の効果音集、CC0 1.0）
     https://archive.org/details/Red_Library_Water_1
   やること：音の立ち上がり（スペクトルの増え方）を見つけ、前が静かで、はっきりした粒を選ぶ。
     粒ごとに 110〜220ms、出だし 12ms・終わり 40ms でなめらかに（プツッとならないように）、
     80Hz 以下と 3kHz より上を削り（体の中の液はこもって聞こえる）、大きさをそろえる。明るさの違う 12 粒。
   AAC は 4kHz で帯域を切って書き出す（切らないと、圧縮の雑音が 5kHz より上に出て、静かな区域で「プツッ」と数えられた）。
   出力：public/static/audio/sfx/squish.m4a と、各粒の位置 src/data/squish.json
   使い方：python3 tools/make_squish_bank.py   （元の録音は無ければ archive.org から取ってくる） """
import numpy as np, subprocess, os, json, urllib.request, tempfile
ROOT = os.path.join(os.path.dirname(__file__), "..")
URL = "https://archive.org/download/Red_Library_Water_1/R13-57-Heavy%20Water%20Gurgles.flac"
SR, N, H = 32000, 1024, 128
tmp = tempfile.gettempdir(); src = os.path.join(tmp, "heavy_water_gurgles.flac")
if not os.path.exists(src): urllib.request.urlretrieve(URL, src)
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", src, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
x = np.frombuffer(raw, np.float32).astype(np.float64)
f = np.fft.rfft(x); fr = np.fft.rfftfreq(len(x), 1 / SR); f *= 1 / (1 + (80 / np.maximum(fr, 1)) ** 4); x = np.fft.irfft(f, len(x))
w = np.hanning(N); S = np.array([np.abs(np.fft.rfft(x[i:i + N] * w)) for i in range(0, len(x) - N, H)])
flux = np.maximum(0, np.diff(S, axis=0)).sum(1); fq = np.fft.rfftfreq(N, 1 / SR)
env = np.sqrt(np.convolve(x ** 2, np.ones(64) / 64, "same"))
cands = []
for i in range(2, len(flux) - 2):
    if flux[i] < np.median(flux) * 1.8 or flux[i] < flux[i - 1] or flux[i] < flux[i + 1]: continue
    s = (i + 1) * H
    if s < 3300 or s > len(x) - int(0.3 * SR): continue
    pre = env[s - 3200:s - 64].mean()
    seg = x[s:s + int(0.22 * SR)]; pk = np.abs(seg).max()
    if pk > 0.98 or pk < 0.02: continue
    e = np.sqrt(np.convolve(seg ** 2, np.ones(128) / 128, "same")); peak_at = e.argmax()
    tail = e[peak_at:] < e.max() * 0.08
    end = peak_at + np.argmax(tail) if tail.any() else len(seg)
    L = int(np.clip(end + 0.04 * SR, 0.11 * SR, 0.22 * SR))
    a = S[i + 1:i + 1 + L // H]; cen = float((a * fq).sum() / max(a.sum(), 1e-9))
    cands.append(dict(s=s - 384, L=L, score=pk / max(pre, 1e-4), cen=cen))
cands.sort(key=lambda c: -c["score"])
pick = []
for c in cands:
    if any(abs(c["s"] - p["s"]) < 0.25 * SR for p in pick): continue
    pick.append(c)
    if len(pick) >= 30: break
pick.sort(key=lambda c: c["cen"])
idx = np.linspace(0, len(pick) - 1, 12).round().astype(int); pick = [pick[i] for i in sorted(set(idx))]
out = []; meta = []; pos = 0; gap = int(0.03 * SR)
for c in pick:
    g = x[c["s"]:c["s"] + c["L"]].copy(); n = len(g)
    fi, fo = int(0.012 * SR), int(0.040 * SR)
    F = np.fft.rfft(np.concatenate([g, np.zeros(512)])); ff = np.fft.rfftfreq(n + 512, 1 / SR); F *= 1 / np.sqrt(1 + (ff / 3000) ** 16); g = np.fft.irfft(F, n + 512)[:n]
    g[:fi] *= np.linspace(0, 1, fi) ** 2; g[-fo:] *= np.cos(np.linspace(0, np.pi / 2, fo)) ** 2
    g *= 0.7 / np.abs(g).max()
    out += [g, np.zeros(gap)]; meta.append([round(pos / SR, 4), round(n / SR, 4), int(c["cen"])]); pos += n + gap
y = np.concatenate(out).astype(np.float32)
os.makedirs(os.path.join(ROOT, "public/static/audio/sfx"), exist_ok=True)
raw_out = os.path.join(tmp, "squish_bank.f32"); y.tofile(raw_out)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", raw_out, "-c:a", "aac", "-b:a", "64k", "-cutoff", "4000", os.path.join(ROOT, "public/static/audio/sfx/squish.m4a")], check=True)
json.dump({"source": "Red Library「R13-57 Heavy Water Gurgles」CC0 1.0 https://archive.org/details/Red_Library_Water_1", "grains": meta}, open(os.path.join(ROOT, "src/data/squish.json"), "w"), ensure_ascii=False)
print(len(meta), "grains", round(len(y) / SR, 2), "s", [(m[1], m[2]) for m in meta])
