# ナレーションの台本（Docs/NARRATION.md）を、紹介文・問いかけ・道しるべから作る。録音に差し替えるときの台本にする。
#   python3 scripts/narration-script.py
import json, re, glob, os
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sp = {}
for f in sorted(glob.glob(f'{R}/src/data/species/*.json')):
    d = json.load(open(f));
    if d.get('stage') == 1: sp[d['id']] = d
asks = json.load(open(f'{R}/src/data/asks.json'))
order = ['sand', 'aggregate', 'water-film', 'bacillus-subtilis', 'humus', 'pseudomonas-fluorescens', 'colpoda', 'rhizophagus-irregularis', 'paramacrobiotus-metropolitanus', 'clay', 'clover-seed', 'trifolium-repens']
q = open(f'{R}/src/game/quest.ts').read()
steps = re.findall(r"\{ zone: '([^']+)', text: '([^']+)'", q)
out = ['# ナレーション台本（ステージ1）', '', '`scripts/narration-script.py` で作る（手で直さない。直すときは元のデータを直す）。',
       '録音に差し替えるときは、`public/voice/<ファイル名>` に置き、`src/data/voices.json` に「id: ファイル名」を書く。書いた id は、ブラウザの読み上げの代わりに録音が流れる。',
       '読み方：やさしい女性の声、ふつうの速さ（1 分に 約 300 字）。（　）の中は読み仮名なので、読まない。', '', '## 1. 出会いの紹介（初めて出会ったとき）', '']
n = 0
for i, id_ in enumerate([x for x in order if x in sp], 1):
    d = sp[id_]; a = asks.get(id_, {}); t = f"{d['nameJa']}。{d['intro']}" + (f"　考えてみよう。{a['q']}" if a.get('q') else '')
    n += len(re.sub(r'（[^）]*）', '', t))
    out += [f"### {i}. {d.get('title', d['nameJa'])}　`id: {id_}`", '', f"> {t}", '']
out += [f'紹介の合計 約 {n} 字（読み上げ 約 {round(n / 300, 1)} 分）。', '', '## 2. 道しるべ（画面と VR の板に出す文。いまは読み上げない）', '']
for k, (z, t) in enumerate(steps, 1): out += [f'{k}. {z}：{t}']
out += ['', '## 3. 図鑑の「考えてみよう」の答え（読み上げない。図鑑で読む）', '']
for id_ in order:
    a = asks.get(id_)
    if not a: continue
    for x in [a] + a.get('more', []): out += [f"- **{sp[id_]['nameJa'] if id_ in sp else id_}**：{x['q']} → {x['a']}"]
open(f'{R}/Docs/NARRATION.md', 'w').write('\n'.join(out) + '\n')
print('written', len(out), 'lines', n, 'chars')
