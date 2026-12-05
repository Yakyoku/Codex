# 未公開の候補（Netlify 本番）— dot への引き継ぎ

**2026-12-04 14:44 UTC：持ち主の依頼で「キャラクター」の観点を追加し、1時間ごとの定期実行を再開した（キャラクターが 10 点で止める → 2026-12-05 11:49 UTC の回で全部 10、定期実行を停止）。この一覧が、次の本番公開で出す内容のすべて。**

持ち主の決定（2026-12-04 13:15 JST）：Netlify の本番公開は全サイト合計で1日最大1回、日本時間 17:00〜17:59 のみ、dot が一元管理する。
INNER RESTORE の定期実行は、本番の公開・下書きの昇格・本番ブランチへの push／merge をしない。実装・確認・コミット・作業ブランチへのプッシュまで行い、ここに候補を積む。

## 対象
- サイト：inner-restore-web-20261122（本番 ID `df57e5ce-3511-45aa-854e-a1198fe2ce16`）https://inner-restore-web-20261122.netlify.app/
- ブランチ：`claude/inner-restore-game-dev-pu5f2t`（`inner-restore/` の中だけ）
- 公開の手順（dot が行う）：`cd inner-restore && npm run build` → Netlify MCP で proxy-path を取得 → `SKIP_BUILD=1 bash scripts/deploy.sh prod "<proxy>"`。進捗ページ（/progress/）も同じ公開に含まれる。
- いま本番に出ているもの：進捗ページの最新の節が「第2ラウンド⑮ 操作 8.5→9.0（入力の先行受付）」＝ コミット `0403d1f`（2026-12-03 11:40 UTC の公開。2026-12-04 04:45 UTC に本番の /progress/ を読んで確認）。

## 差分（`0403d1f` より後、新しい順）
- （2026-12-05 11:49 UTC）キャラクター㉕：住人の仲間の輪の置き場所を、画面に写した位置で選ぶ（絨毛の坂ではみだし・潜行士に重なるのを直す）。キャラクターの観点がすべて 10、定期実行を停止。対象：`src/game/parade.ts`・`src/pages/main.ts`。確認：絨毛 3 か所・大腸・網膜の画面写真（エラー 0）、訳し漏れ 0、VR の自動確認（エラー 0）、npm run check 合格
- （2026-12-05 10:49 UTC）キャラクター㉔：30µm をこえる大きな住人は、ほぐした場所から顔を出す（視細胞の層の桿体が膜に隠れていた）。対象：`src/game/parade.ts`。確認：本物の閉塞点の位置で、視細胞の層・嗅上皮・水晶体の画面写真（エラー 0）、訳し漏れ 0、VR の自動確認（エラー 0）、npm run check 合格
- （2026-12-05 09:49 UTC）キャラクター㉓：大きな住人のお祝い（9〜30µm は1列で進んできて止まる・数あて、30µm 超は1体が床から顔を出す）。8µm 前後の住人も輪に加わる。対象：`src/game/parade.ts`・`src/pages/main.ts`。確認：肺胞・粘液の川・嗅上皮・視細胞の層・網膜の画面写真（エラー 0）、訳し漏れ 0、VR の自動確認（エラー 0）、npm run check 合格
- （2026-12-05 08:49 UTC）キャラクター㉒：VR の字幕の似顔絵が、話している間に口を開け閉めし、まわりが灯の色にともる。対象：`src/game/portraits.ts`・`src/pages/vr.ts`。確認：VR 確認画面の字幕の板 4 コマ×4 表情（エラー 0）、訳し漏れ 0、VR の自動確認（エラー 0）、npm run check 合格。実機 VR・本物の声との合い方は未確認
- （2026-12-05 07:49 UTC）キャラクター㉑：全身マップの灯先生の顔の線がうつむいている間ずれていた不具合を直し、まゆ・目じりの小じわ・頬の赤みを足す。対象：`src/game/hub.ts`。確認：全身マップの顔の寄り（眠り・目覚め、前後）とふだんの距離（エラー 0）、VR の自動確認（エラー 0）、訳し漏れ 0、npm run check 合格
- （2026-12-05 06:49 UTC）キャラクター⑳：VR の全身マップに灯先生の顔の窓（眠り・反応・目覚め、まばたき、頭へ光の線、英語も）。対象：`src/pages/vr.ts`・`src/game/portraits.ts`・`src/game/hub.ts`。確認：VR 確認画面の3つの状態（日本語・英語、エラー 0）、画面版の顔の窓が前と同じ（エラー 0）、訳し漏れ 0、VR の自動確認（エラー 0）、npm run check 合格。実機 VR は未確認
- （2026-12-05 05:49 UTC）キャラクター⑲：主人公の胸のしるしを大きくし、輪を正面に向け、灯の色で脈打って自ら光る。対象：`tools/blender/make_hero.py`・`src/game/diver.ts`・`public/static/models/diver.glb`・`assets/models/diver.raw.glb`・確認画像。確認：Blender の胸の拡大と4方向、ゲームの正面の画面写真（近く・遠く、エラー 0）、VR の自動確認（エラー 0）、npm run check 合格
- （2026-12-05 04:49 UTC）キャラクター⑱：主人公のおしりの腰当てを、ももの付け根までのばす。対象：`tools/blender/make_hero.py`・`public/static/models/diver.glb`・`assets/models/diver.raw.glb`・確認画像。確認：Blender の後ろ姿と4方向・走る姿、ゲームの画面写真（エラー 0）、VR の自動確認（エラー 0）、npm run check 合格
- （2026-12-05 03:49 UTC）キャラクター⑰：VR の字幕の板に話し手の似顔絵（オペレーターの表情・まばたき、灯先生）。対象：`src/game/portraits.ts`・`src/pages/vr.ts`。確認：VR 確認画面の字幕の板（4つの顔、日本語・英語の名札、エラー 0）、訳し漏れ 0、VR の自動確認（エラー 0）、npm run check 合格。実機 VR は未確認
- （2026-12-05 02:49 UTC）キャラクター⑯：全身マップに灯先生の顔の窓（眠り・反応・目覚めの表情、まばたきを模型とそろえる、英語も）。対象：`src/game/portraits.ts`・`src/game/hub.ts`・`src/pages/main.ts`・`src/ui/ui.css`・`tools/en_akari.py`（新規）・`src/data/en.json`。確認：全身マップの画面写真（3つの状態・日本語・英語、エラー 0）、訳し漏れ 0、VR の自動確認（エラー 0）、npm run check 合格
- （2026-12-05 01:49 UTC）キャラクター⑮：主人公の腰の後ろに淡い装甲の板（背骨の溝・背中の板との V 字の継ぎ目）。対象：`tools/blender/make_hero.py`・`public/static/models/diver.glb`（670→681KB）・`assets/models/diver.raw.glb`・確認画像。確認：Blender の後ろ姿と4方向、ゲームの画面写真（エラー 0）、VR の自動確認（エラー 0）、npm run check 合格
- （2026-12-05）キャラクター⑭：住人のお祝いに、数あてクイズ（3択・図鑑にスタンプ）、本物の動き方、潜行士とくらべた大きさ、住人ごとの音と集めた音の旋律、VR の手のひらの住人。対象：`src/game/parade.ts`・`src/pages/main.ts`・`src/pages/vr.ts`・`src/core/audio.ts`・`src/core/input.ts`・`src/game/ui.ts`・`src/game/loadquiz.ts`・`src/ui/ui.css`・`tools/en_parade.py`（新規）・`src/data/en.json`。確認：クイズ・動き方・図鑑・VR 確認画面の画面写真（エラー 0）、訳し漏れ 0、VR の自動確認（エラー 0）、npm run check 合格。実機 VR・音の聞き取りは未確認
- （2026-12-05 00:49 UTC）キャラクター⑬：閉塞点をほぐすと、話した住人の仲間の模型が集まってはね回るお祝い。対象：`src/game/parade.ts`（新規）・`src/game/viewer.ts`・`src/pages/main.ts`。確認：大腸・肺胞ほかの画面写真（エラー 0）、訳し漏れ 0、VR の自動確認（エラー 0）、npm run check 合格
- （2026-12-04 23:50 UTC）キャラクター⑫：オペレーターの似顔絵が知らせの中身で表情を変える（心配・うれしい）。対象：`src/game/portraits.ts`・`src/ui/ui.css`・`src/pages/main.ts`。確認：似顔絵の画面写真（3つの表情、エラー 0）、訳し漏れ 0、VR の自動確認（エラー 0）、npm run check 合格
- （2026-12-04 22:50 UTC）キャラクター⑪：主人公の手足の板を広く巻き、ももの裏とふくらはぎにも板。対象：`tools/blender/make_hero.py`・`public/static/models/diver.glb`（645→670KB）。確認：Blender の見比べ・4方向、ゲームの画面写真（前後、エラー 0）、VR の自動確認（エラー 0）、npm run check 合格
- （2026-12-04 21:50 UTC）キャラクター⑩：全身マップの灯先生の顔の表情（眠る→かすかに反応→目を開けてほほえむ、まばたき）、脳の目印で顔まで寄る。対象：`src/game/hub.ts`・`src/pages/main.ts`（確認用の `__hubView`）。確認：全身マップの画面写真（3つの状態・寄り、エラー 0）、VR の自動確認（エラー 0）、訳し漏れ 0、npm run check 合格
- （2026-12-04 20:50 UTC）キャラクター⑨：主人公の胸とおなかの板を分かれた曲線に（胸は左右に分かれた V、おなかは砂時計形）。対象：`tools/blender/make_hero.py`・`public/static/models/diver.glb`（645KB）。確認：Blender の見比べ・4方向、ゲームの画面写真（エラー 0）、VR の自動確認（エラー 0）、npm run check 合格
- （2026-12-04 19:50 UTC）キャラクター⑧：閉塞点をほぐすと住人の吹き出し（図鑑の絵の顔・名前・ひとこと、63 文、英語も）。対象：`src/data/residents.ts`（新規）・`src/pages/main.ts`・`src/ui/ui.css`・`tools/en_residents.py`（新規）・`src/data/en.json`。確認：PC・スマホ横向き英語の画面写真（エラー 0）、訳し漏れ 0、VR の自動確認（エラー 0）、npm run check 合格
- （2026-12-04 18:50 UTC）キャラクター⑦：主人公のヘルメットの後ろ姿（稜線・後頭部の灯のしるし・通気口、通信中は灯の色に光る）。対象：`tools/blender/make_hero.py`・`tools/blender/render_diver_closeup.py`・`public/static/models/diver.glb`（614→645KB）・`src/game/diver.ts`。確認：Blender の見比べ、ゲームの画面写真（エラー 0）、VR の自動確認（エラー 0）、訳し漏れ 0、npm run check 合格
- （2026-12-04 17:50 UTC）キャラクター⑥：字幕の頭にオペレーターの似顔絵（まばたき・話す間に口が動く）、締めくくりに灯先生の似顔絵。対象：`src/game/portraits.ts`（新規）・`src/game/ui.ts`・`src/ui/ui.css`・`src/pages/main.ts`。確認：PC・スマホ横向き英語・締めくくりの画面写真（エラー 0）、訳し漏れ 0、npm run check 合格
- （2026-12-04 17:05 UTC）キャラクター⑤：潜行士のバイザーに目の光（まばたき・治したときのにっこり）。対象：`tools/blender/make_hero.py`・`public/static/models/diver.glb`（607→614KB）・`src/game/diver.ts`・`src/pages/main.ts`。確認：正面の画面写真、ゲームの画面写真（エラー 0）、VR の自動確認（エラー 0）、npm run check 合格
- （2026-12-04 16:10 UTC）キャラクター④：全身マップの灯先生の姿勢が治るほど伸びる・呼吸・目を覚ますと説明が変わる、患者衣のこぶを直す。対象：`src/game/hub.ts`・`src/pages/main.ts`・`tools/blender/make_hub_body.py`・`public/static/models/hub_body.glb`・`tools/en_ui.py`・`src/data/en.json`。確認：Blender の確認画像、全身マップの画面写真（治療前・後、エラー 0）、訳し漏れ 0、npm run check 合格
- （2026-12-04 15:40 UTC）キャラクター③：主人公の模型 第8版（板のふちのギザギザ・丸いブーツ・腰の板と腰当てとベルト・大きな背中のユニット・胸のしるし・てかりを抑える）。対象：`tools/blender/make_hero.py`、`public/static/models/diver.glb`（502→607KB）、`src/game/diver.ts`。確認：Blender の確認画像、ゲームの画面写真（エラー 0）、npm run check 合格
- （2026-12-04 15:30 UTC）キャラクター②：字幕の頭に話し手のしるし（研究室の灯のマーク＋「オペレーター」／締めくくりは「灯先生」）、話す間ヘルメットの通信の灯り、VR 版の字幕の話し手と英語化。対象：`src/game/ui.ts`・`src/ui/ui.css`・`src/pages/main.ts`・`src/pages/vr.ts`・`src/game/diver.ts`・`tools/en_ui.py`・`src/data/en.json`。確認：PC・スマホ横向き英語の画面写真、訳し漏れ 0、npm run check 合格、エラー 0
- （2026-12-04 15:05 UTC）キャラクター①：全身マップの患者・灯先生を、物語どおりの老研究者に作り直す（年を重ねた体・患者衣・室内ばき・銀髪・丸い眼鏡・腕を下ろした立ち姿。部品ごとに色分け）。対象：`tools/blender/make_hub_body.py`、`public/static/models/hub_body.glb`（81→167KB、全身マップを開いたときだけ読む）、`public/static/data/hub.json`、`src/game/hub.ts`。確認：Blender の4方向の確認画像、全身マップの画面写真（エラー 0）、npm run check 合格
- （2026-12-04 14:50 UTC）採点にキャラクターの観点を追加、進捗ページに採点の表
- （2026-12-04 06:40 UTC の回）再現：ビフィズス菌の大半を棒の形に・肺胞マクロファージに細い突起と表面のひだ・図鑑のビフィズス菌の説明文（第2ラウンド㉞ 再現 9.5→10、全項目 10）。確認：エラー 0（5 区域・画面と VR）、訳し漏れ 0、npm run check 合格
- （2026-12-04 05:40 UTC の回）読み込み：使う TSL の名前だけを読み込み、プログラムを 18KB 軽く（第2ラウンド㉝ 読み込み 9.5→10）。確認：エラー 0（10 区域・画面と VR）、npm run check 合格
- （2026-12-04 04:40 UTC の回）その他：読み込み中の「大きいのはどっち？」を英語でも・未公開の候補の一覧を作る（第2ラウンド㉜ その他 9.5→10）
- 6f91e1d 12-04 03:50 UTC 音：じゅわっ を本物の水のごぼごぼの録音に、網膜の足音を少しこもらせる（第2ラウンド㉛ 音 9.5→10）
- 80d9244 12-04 03:04 UTC 映像：明るい照り返しのまわりが黒い楕円に沈むのを直す（後処理の明瞭度、第2ラウンド㉚ 映像 9.5→10）
- a21b9f4 12-04 02:12 UTC 音：足音を本物の水の中の録音に（第2ラウンド㉙ 音 9.5 据え置き）、プツッ点検の走る入力の誤りを直す
- 86da6cb 12-04 00:47 UTC 操作：泳ぎのけり出し・着地の受け止め・足から沈む（第2ラウンド㉘ 操作 9.5→10）
- 290e31e 12-03 23:48 UTC 再現：本物の写真（Wellcome、CC BY）と見比べ、陰窩の口がぜん動の波で埋もれていたのを直す（第2ラウンド㉗ 再現 9.0→9.5）
- 5a991e5 12-03 22:49 UTC 読み込み：英語の辞書を英語のときだけ読む（日本語のプログラム 363→319KB）、VR 版の入口を英語に（第2ラウンド㉖ 読み込み 9.0→9.5）
- 9f0f01f 12-03 21:54 UTC その他：図鑑の説明文を英語に（475文）、スマホ横向きで知らせを字幕の下へ（第2ラウンド㉕ その他 9.0→9.5）
- 25bf7a8 12-03 20:50 UTC 映像：影の範囲の端を距離でなめらかに薄くする（第2ラウンド㉔ 映像 9.0→9.5）
- aeb4eb0 12-03 20:30 UTC 音：浄化の泡に本物の水の泡の録音（CC0）の粒を混ぜる（第2ラウンド㉓ 音 9.0→9.5）
- 1643160 12-03 18:47 UTC 操作：コントローラーのボタンの割り当て（入れ替え・保存・操作説明に反映）（第2ラウンド㉒ 操作 9.0→9.5）
- 228ba6a 12-03 17:47 UTC INNER RESTORE: 図鑑の未確認3つを資料で埋める・知覚加速の点検 再現 8.5→9.0
- 833feb2 12-03 17:42 UTC INNER RESTORE: 知覚加速と合わない速さを「本物との違い」に明記（網膜の拍動・肺胞マクロファージ）
- f8a1796 12-03 16:47 UTC INNER RESTORE: 読み込みの待ち時間に「大きいのはどっち？」 読み込み 8.5→9.0
- 55d1e00 12-03 15:55 UTC INNER RESTORE: 英語版の第2段（区域の語り・字幕・本物との違い・患者の様子）その他 8.5→9.0
- 0419934 12-03 15:43 UTC INNER RESTORE: 英語の辞書を作り直す（目・鼻・肺・腸・血管・心臓）
- e7427dd 12-03 15:43 UTC INNER RESTORE: 英語の辞書（目・鼻・血管・心臓の区域）
- 763c9f8 12-03 15:43 UTC INNER RESTORE: 英語の辞書（肺・腸の区域）
- 3914de0 12-03 15:42 UTC INNER RESTORE: 英語の字幕を区切る前に訳す（声は日本語の台本のまま）
- 9414d0c 12-03 14:45 UTC INNER RESTORE: 影の範囲を潜行士のまわりに（くっきり・縁はやわらか）映像 8.5→9.0
- 80c877e 12-03 14:04 UTC INNER RESTORE: 心臓のプツッの正体（低いチェロの倍音）を丸める・前回の組み立て失敗を直す 音 8.5→9.0
- 9c05ec3 12-03 12:59 UTC INNER RESTORE: 旋律の音の止め方と遅れた始まりを直す（心臓のプツッ 4→2）
- d3bc2dc 12-03 12:29 UTC INNER RESTORE: 持ち主の決定を記録（英語の声は作らない）

## 確認の結果（各回の詳細は Docs/QUALITY_STRICT_2026-12-02.md の末尾）
- 各回で `npm run check` 合格、触った区域の `node scripts/check-errors.mjs` でエラー 0（画面版と VR 版）。
- 音の変更はプツッ（`scripts/check-clicks.mjs`）と音量（`scripts/audio-check.mjs`）を測定済み。耳では聞いていない。
- 映像は WebGL2 の代わりの描き方で撮った画面写真で確認。本物の WebGPU・実機（Quest 3・スマホ・コントローラー）は週末の持ち主の確認に残す。
- 英語版は `scripts/check-i18n.mjs` で訳し漏れ 0。英語の文を人の目で読む確認はしていない。
