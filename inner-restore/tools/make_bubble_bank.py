"""本物の水の泡の録音から、短い「ぷくっ」を切り出して1つの音声ファイルにまとめる（効果音の質感の層）。
   元の録音：Albert Murillo「Burbujas En La Piscina」（プールでバケツの水をあそばせた音、CC0 1.0）
     https://archive.org/details/BurbujasEnLaPiscina
   やること：音の立ち上がり（スペクトルの増え方）を見つけ、前が静かで、はっきりした粒を選ぶ。
     粒ごとに 60〜220ms、出だし 10ms（立ち上がりの 8ms 前から）・終わり 25ms でなめらかに（プツッとならないように）、低いうなり（90Hz 以下）と 4kHz より上を削り、大きさをそろえる。
     明るさ（重心の周波数）の違う粒を混ぜて 14 個。
   AAC は 4kHz で帯域を切って書き出す（切らないと、圧縮の雑音が 5kHz より上に出て、静かな区域で「プツッ」と数えられた）。
   出力：public/static/audio/sfx/bubbles.m4a と、各粒の位置 src/data/bubbles.json
   使い方：python3 tools/make_bubble_bank.py   （元の録音は無ければ archive.org から取ってくる） """
import numpy as np, subprocess, os, json, urllib.request, tempfile
ROOT = os.path.join(os.path.dirname(__file__), "..")
URL = "https://archive.org/download/BurbujasEnLaPiscina/Burbujas%20en%20la%20piscina.flac"
SR, N, H = 32000, 1024, 128
tmp = tempfile.gettempdir(); src = os.path.join(tmp, "burbujas.flac")
if not os.path.exists(src): urllib.request.urlretrieve(URL, src)
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", src, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
x = np.frombuffer(raw, np.float32).astype(np.float64)
# 低いうなりを削る（90Hz 以下）
f = np.fft.rfft(x); fr = np.fft.rfftfreq(len(x), 1 / SR); f *= 1 / (1 + (90 / np.maximum(fr, 1)) ** 4); x = np.fft.irfft(f, len(x))
w = np.hanning(N); S = np.array([np.abs(np.fft.rfft(x[i:i + N] * w)) for i in range(0, len(x) - N, H)])
flux = np.maximum(0, np.diff(S, axis=0)).sum(1); fq = np.fft.rfftfreq(N, 1 / SR)
env = np.sqrt(np.convolve(x ** 2, np.ones(64) / 64, "same"))
cands = []
for i in range(2, len(flux) - 2):
    if flux[i] < np.median(flux) * 5 or flux[i] < flux[i - 1] or flux[i] < flux[i + 1]: continue
    s = (i + 1) * H; pre = env[max(0, s - 1600):s - 64].mean() if s > 1700 else 1
    seg = x[s:s + int(0.22 * SR)]; pk = np.abs(seg).max()
    if pk > 0.98 or pk < 0.05: continue   # 割れている・小さすぎる粒は使わない
    e = np.sqrt(np.convolve(seg ** 2, np.ones(64) / 64, "same")); peak_at = e.argmax()
    end = peak_at + np.argmax(e[peak_at:] < e.max() * 0.06) if (e[peak_at:] < e.max() * 0.06).any() else len(seg)
    L = int(np.clip(end + 0.02 * SR, 0.06 * SR, 0.22 * SR))
    a = S[i + 1:i + 1 + L // H]; cen = float((a * fq).sum() / max(a.sum(), 1e-9))
    if cen > 3000: continue   # 高すぎる「ピッ」は、体の中の液の音に合わず、静かな区域で浮く
    cands.append(dict(s=s - 256, L=L, score=pk / max(pre, 1e-4), cen=cen))
cands.sort(key=lambda c: -c["score"])
pick = []
for c in cands:
    if any(abs(c["s"] - p["s"]) < 0.3 * SR for p in pick): continue
    pick.append(c)
    if len(pick) >= 40: break
pick.sort(key=lambda c: c["cen"])
idx = np.linspace(0, len(pick) - 1, 14).round().astype(int); pick = [pick[i] for i in sorted(set(idx))]
out = []; meta = []; pos = 0; gap = int(0.03 * SR)
for c in pick:
    g = x[c["s"]:c["s"] + c["L"]].copy(); n = len(g)
    fade_in, fade_out = int(0.010 * SR), int(0.025 * SR)
    g[:fade_in] *= np.linspace(0, 1, fade_in) ** 2; g[-fade_out:] *= np.cos(np.linspace(0, np.pi / 2, fade_out)) ** 2
    # 4kHz より上を急に落とす（泡の共鳴は 1〜3kHz にある。録音の鋭い出だしの 5kHz 以上の成分が、静かな区域で「プツッ」に聞こえるため）
    F = np.fft.rfft(np.concatenate([g, np.zeros(512)])); ff = np.fft.rfftfreq(n + 512, 1 / SR); F *= 1 / np.sqrt(1 + (ff / 3800) ** 16); g = np.fft.irfft(F, n + 512)[:n]
    g[:fade_in] *= np.linspace(0, 1, fade_in) ** 2; g[-fade_out:] *= np.cos(np.linspace(0, np.pi / 2, fade_out)) ** 2
    g *= 0.7 / np.abs(g).max()
    out += [g, np.zeros(gap)]; meta.append([round(pos / SR, 4), round(n / SR, 4), int(c["cen"])]); pos += n + gap
y = np.concatenate(out).astype(np.float32)
os.makedirs(os.path.join(ROOT, "public/static/audio/sfx"), exist_ok=True)
wav = os.path.join(tmp, "bubbles_bank.f32"); y.tofile(wav)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", wav, "-c:a", "aac", "-b:a", "64k", "-cutoff", "4000", os.path.join(ROOT, "public/static/audio/sfx/bubbles.m4a")], check=True)
json.dump({"source": "Albert Murillo「Burbujas En La Piscina」CC0 1.0 https://archive.org/details/BurbujasEnLaPiscina", "grains": meta}, open(os.path.join(ROOT, "src/data/bubbles.json"), "w"), ensure_ascii=False)
print(len(meta), "grains", round(len(y) / SR, 2), "s", [m[2] for m in meta])
