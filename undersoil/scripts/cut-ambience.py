# 地上の場面の本物の録音（鳥・虫）から、使う部分を切り出して、軽い形式（AAC .mp3、モノラル）にする。
#   python3 -I scripts/cut-ambience.py <録音のフォルダ> <出力先 public/sounds>
# 耳で聞けない環境なので、周波数で選ぶ：ウグイスとヒバリの歌は「澄んだ笛のような音」（帯域の中で、とがった山が立つ）、
# カラスやキジの声は「がさついた音」（山が平たい）。この差（音のとがり具合）と、帯域の大きさで、良いところを選ぶ。
import sys, subprocess, json, os, numpy as np
src, out = sys.argv[1], sys.argv[2]; os.makedirs(out, exist_ok=True)
SR = 22050
def load(f):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(src, f), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32)
def frames(x, lo, hi, hop=0.25):
    n = int(SR * 0.05); h = int(SR * hop); win = np.hanning(n); fr = np.fft.rfftfreq(n, 1 / SR); band = (fr >= lo) & (fr <= hi)
    e, tone = [], []
    for i in range(0, len(x) - n, h):
        s = np.abs(np.fft.rfft(x[i:i + n] * win))[band] + 1e-9; e.append(float((s ** 2).sum())); tone.append(float(s.max() / s.mean()))
    return np.array(e), np.array(tone), hop
def pick(x, lo, hi, n, sec, tonal=True, gap=None):
    e, tone, hop = frames(x, lo, hi); score = np.log10(e + 1e-12) + (np.log10(tone) * 2 if tonal else 0)
    w = int(sec / hop); sm = np.convolve(score, np.ones(w) / w, mode='valid'); picks = []
    for i in np.argsort(-sm):
        t = i * hop
        if all(abs(t - p) > (gap or sec) for p in picks): picks.append(t)
        if len(picks) >= n: break
    return sorted(picks), float(np.median(tone))
def cut(f, t0, dur, name, hp=None, lp=None):
    af = ['afade=t=in:d=0.4', f'afade=t=out:st={dur - 0.6}:d=0.6', 'loudnorm=I=-20:TP=-2']
    if hp: af.insert(0, f'highpass=f={hp}')
    if lp: af[0:0] = [f'lowpass=f={lp}'] * 4   # 4 回重ねて、上の音を強く削る
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(t0), '-t', str(dur), '-i', os.path.join(src, f), '-ac', '1', '-ar', '32000', '-af', ','.join(af), '-c:a', 'libmp3lame', '-b:a', '64k', os.path.join(out, name)], check=True)
    return name
made = []
# ウグイス（滋賀・守山 10 分）：澄んだ声の大きいところを 8 か所、7 秒ずつ
x = load('uguisu_shiga_peterson_aporee27605.ogg'); ps, med = pick(x, 1000, 4500, 8, 7)
for k, t in enumerate(ps): made.append({'file': cut('uguisu_shiga_peterson_aporee27605.ogg', t, 7, f'uguisu-shiga-{k + 1}.mp3', hp=900), 'from': 'shiga', 't': round(t, 1)})
# ウグイス（関東 85 秒）：本鳴きのところを 2 か所
x = load('uguisu_kanto_koba_note01.ogg'); ps, _ = pick(x, 900, 4500, 2, 8)
for k, t in enumerate(ps): made.append({'file': cut('uguisu_kanto_koba_note01.ogg', t, 8, f'uguisu-kanto-{k + 1}.mp3', hp=700), 'from': 'kanto', 't': round(t, 1)})
# ヒバリ（フランス 66 秒）：2 か所、12 秒ずつ
x = load('hibari_france_vanhecke_XC792347.mp3'); ps, _ = pick(x, 1500, 7000, 2, 12)
for k, t in enumerate(ps): made.append({'file': cut('hibari_france_vanhecke_XC792347.mp3', t, 12, f'hibari-{k + 1}.mp3', hp=1200), 'from': 'hibari', 't': round(t, 1)})
# ミツバチ（スペイン 30 秒）：羽音の大きいところを 2 か所、8 秒ずつ（羽音は 150〜600 Hz あたり。がさついた音なので、とがり具合は見ない）
x = load('bee_honeybee_spain_dobroide_FS31832_preview.mp3'); ps, _ = pick(x, 150, 900, 2, 8, tonal=False)
for k, t in enumerate(ps): made.append({'file': cut('bee_honeybee_spain_dobroide_FS31832_preview.mp3', t, 8, f'honeybee-{k + 1}.mp3', hp=120, lp=2000), 'from': 'honeybee', 't': round(t, 1)})
# ビロウドツリアブ（ドイツ 47 秒）：羽音のところを 2 か所、6 秒ずつ
x = load('bee_beefly_bumblebee_cologne_reinsamba_FS96178_preview.mp3'); ps, _ = pick(x, 150, 900, 2, 6, tonal=False)
for k, t in enumerate(ps): made.append({'file': cut('bee_beefly_bumblebee_cologne_reinsamba_FS96178_preview.mp3', t, 6, f'beefly-{k + 1}.mp3', hp=120, lp=1100), 'from': 'beefly', 't': round(t, 1)})
# 周波数の絵（スペクトログラム）で確かめて、使わないものを消す（2026-11-29）：
#   ウグイス 滋賀 2・3・4 は低い声（カラスかキジ。種が決められない）が強い／関東 1・2 は種が決められない → 使わない
#   ミツバチ・ビロウドツリアブの録音には、ヨーロッパの小鳥らしい声（1.8〜2.3 kHz）が入っていた → 1.1〜2 kHz より上を削った
#   ビロウドツリアブの録音には、日本にいないマルハナバチ（Bombus pascuorum）の羽音も入っていて、どちらの音か分けられない → 使わない
DROP = ['beefly-1.mp3', 'beefly-2.mp3', 'uguisu-shiga-2.mp3', 'uguisu-shiga-3.mp3', 'uguisu-shiga-4.mp3', 'uguisu-kanto-1.mp3', 'uguisu-kanto-2.mp3']
for d in DROP:
    try: os.remove(os.path.join(out, d))
    except FileNotFoundError: pass
made = [m for m in made if m['file'] not in DROP]
print(json.dumps(made, ensure_ascii=False))
