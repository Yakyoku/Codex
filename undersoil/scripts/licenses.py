# 外部の素材（本物の写真・動画・録音）の出所とライセンスの一覧 Docs/LICENSES.md を、データから作る（依頼書「Docs/LICENSES.md に出所とライセンスを記録する」）。
#   python3 scripts/licenses.py
import json, os
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
photos = json.load(open(f'{R}/src/data/photos.json'))
sounds = json.load(open(f'{R}/src/data/sounds.json')) if os.path.exists(f'{R}/src/data/sounds.json') else {'items': []}
out = ['# 外部の素材の出所とライセンス', '', '`scripts/licenses.py` で作る（手で直さない。直すときは `src/data/photos.json`・`src/data/sounds.json` を直す）。',
       '使ってよいのは、商用利用ができ、改変してよく、出所がはっきりしたものだけ（CC0・パブリックドメイン・CC BY・CC BY-SA）。NC（非営利のみ）・ND（改変禁止）は使わない。',
       '切り抜き・切り出し・圧縮などの改変をしたものは、そのことを書く。', '', '## 本物の写真・動画（顕微鏡の枠・図鑑・観察ノート・VR の板）', '', '| ファイル | 何か | 出典・作者 / ライセンス |', '|---|---|---|']
for sid, arr in photos.items():
    for m in arr:
        f = m['src'] + ('（.webm / .mp4 / .webp）' if m.get('video') else '')
        out.append(f"| `public/{f}` | {sid}：{m.get('caption', '')} | {m.get('credit', '')} |")
out += ['', '## 録音（地上の場面の鳥と虫の声）', '']
if sounds['items']:
    out += ['| ファイル | 種 | 録音した人・場所 | ライセンス | 元のページ | 改変 |', '|---|---|---|---|---|---|']
    for s in sounds['items']:
        out.append(f"| `public/{s['file']}` | {s['species']} | {s.get('by', '')}（{s.get('where', '')}） | {s['license']} | {s['page']} | {s.get('changes', '')} |")
else:
    out.append('まだない。')
out += ['', '## コードで作ったもの（外部の素材なし）', '', '- 音楽・環境音・効果音（`src/audio/engine.ts`。その場で合成）', '- 土の粒・生き物・芽生えの 3D の形（`assets/blender/` の bpy スクリプトで作成）', '- アイコン（`public/icon-*.png`、`apple-touch-icon.png`）：このゲームの地上の芽生えの画面から作ったもの', '- 文字：端末に入っている標準のフォントを使う（フォントのファイルは配っていない）']
open(f'{R}/Docs/LICENSES.md', 'w').write('\n'.join(out) + '\n')
print('written', len(out))
