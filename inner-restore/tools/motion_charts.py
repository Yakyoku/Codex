# 「動き」の採点の根拠のグラフを作る（scripts/measure-motion.mjs の出力から）
# 使い方: python3 tools/motion_charts.py motion.json 出力.jpg
import json, sys
import matplotlib; matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib import font_manager
for f in ['/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc']:
    try: font_manager.fontManager.addfont(f); plt.rcParams['font.family'] = font_manager.FontProperties(fname=f).get_name()
    except Exception: pass
plt.rcParams['axes.unicode_minus'] = False
d = json.load(open(sys.argv[1]))
fig, ax = plt.subplots(3, 2, figsize=(13, 11), dpi=90)
w = d['walk']['series']; fps = 30
t = [i / fps for i in range(len(w['hL']))]
a = ax[0][0]; a.plot(t, w['hL'], label='左足首の床からの高さ'); a.plot(t, w['hR'], label='右足首')
for s in w['steps']:
    if 0 <= s < len(t): a.axvline(s / fps, color='#999', lw=0.6)
a.set_title(f"1・19・26 歩き（{d['walk']['speedMs']}m/秒相当）：灰色の線＝足音\n接地中の足すべり 60fps 1コマあたり 中央値{d['walk']['slip60']['med']}cm・9割{d['walk']['slip60']['p90']}cm"); a.set_xlabel('秒'); a.set_ylabel('cm（人の大きさに換算）'); a.legend(fontsize=8)
a = ax[0][1]; a.plot(t, w['handL'], label='左手の前後（体の中心から）'); a.plot(t, w['footR'], label='右足の前後')
a.set_title(f"8 腕振り：左手と右足の相関 {d['walk']['armLegCorr']['handL_footR']}（逆の手足がそろう）\n頭の上下 {d['walk']['headBobCM']}cm・前傾 {d['walk']['leanDeg']}°"); a.set_xlabel('秒'); a.set_ylabel('cm'); a.legend(fontsize=8)
tr = d['trans']['series']; tt = [i / fps for i in range(len(tr['spd']))]
a = ax[1][0]; a.plot(tt, tr['spd'], color='#2a7')
prev = None
for i, p in enumerate(tr['phase']):
    if p != prev: a.axvline(i / fps, color='#ccc', lw=0.6); a.text(i / fps, max(tr['spd']) * 0.98, p, fontsize=7, rotation=90, va='top'); prev = p
a.set_title(f"2・11・32 速さ（µm/秒）：入力の遅れ {d['trans']['latencyFrames30']}コマ、0→9割 {d['trans']['t90walk']}秒、止まる {d['trans']['tStop']}秒\n泳ぎ：9割まで {d['trans']['swimT90']}秒・止まる {d['trans']['swimStop']}秒（水の抵抗）"); a.set_xlabel('秒')
a = ax[1][1]; a.plot(tt, tr['pops'], color='#c44')
prev = None
for i, p in enumerate(tr['phase']):
    if p != prev: a.axvline(i / fps, color='#ccc', lw=0.6); a.text(i / fps, max(tr['pops']) * 0.98, p, fontsize=7, rotation=90, va='top'); prev = p
a.set_title(f"9 動きのつなぎ：骨が1コマで動いた最大の量（cm、体の向き基準）\nふだんの走り {d['trans']['steadyMaxCM']}cm／泳ぎ始め {d['trans']['maxLocalJumpCM']['swimUp']}cm・沈む {d['trans']['maxLocalJumpCM']['sink']}cm（手が飛ぶ）"); a.set_xlabel('秒')
idl = d['idle']['series']; ti = [i / fps for i in range(len(idl['jumps']))]
a = ax[2][0]; a.plot(ti, idl['jumps'], color='#c44', label='骨が1コマで動いた最大の量 cm'); a2 = a.twinx(); a2.plot(ti, idl['headYaw'], color='#57c', lw=0.8, label='頭の左右の向き °'); a.set_xlabel('秒')
a.set_title(f"7 待機20秒：呼吸の胸の上下 {d['idle']['breathEarlyCM']}cm（呼吸なし）・腰の左右 {d['idle']['pelvisSwayCM']}cm\n振り返り（頭 {d['idle']['headYawRangeDeg']}°）としゃがみはある／足と腕が1コマで最大 {d['idle']['idleJumpMaxCM']}cm 飛ぶ"); a.legend(fontsize=8, loc='upper left'); a2.legend(fontsize=8, loc='upper right')
sl = d['slope']['series']['stance']
a = ax[2][1]; a.scatter([x[0] for x in sl], [x[1] for x in sl], s=10)
a.axhline(d['slope']['stanceAnkleCM']['flat'], color='#2a7', lw=0.8)
a.set_title(f"4・10 坂（プラーク、最大{d['slope']['maxSlopeDeg']}°）：接地した足首の床からの高さ\n平ら {d['slope']['stanceAnkleCM']['flat']}cm／上り {d['slope']['stanceAnkleCM']['uphill']}cm（めり込む）・下り {d['slope']['stanceAnkleCM']['downhill']}cm、速さは上りでも同じ"); a.set_xlabel('坂の角度 °（+は上り）'); a.set_ylabel('cm')
plt.tight_layout(); plt.savefig(sys.argv[2], dpi=90, pil_kwargs={'quality': 82})
