# 素材とライブラリの出所・ライセンス

## 素材（フォントと下の「外部の素材」以外は、すべてこのリポジトリの中で生成）
| 素材 | 作り方 |
|---|---|
| 3D モデル（赤血球、網膜の区画） | `tools/blender/*.py`（bpy）で生成 |
| 主人公 | 体の土台は MakeHuman（CC0、下記）。スーツ・装甲・ヘルメット・道具・骨は `tools/blender/make_hero.py` で生成 |
| 患者の視界の絵 | `tools/blender/make_patient_view.py`（Cycles で描画。実在の場所・人物ではない） |
| 音 | 実行時に Web Audio API で合成（`src/core/audio.ts`）。浄化の光の泡の音の一部だけ、下の録音から切り出した粒（`public/static/audio/sfx/bubbles.m4a`） |
| ナレーション（仮） | 端末の読み上げ機能（音声データは同梱していない） |
| フォント | Noto Sans JP（Google Fonts、SIL Open Font License 1.1、`public/static/fonts/OFL.txt`）。ゲームで使う文字だけを切り出して同梱（`tools/make_font.py`） |

## 外部の素材
| 素材 | 出所 | ライセンス | 使い方 |
|---|---|---|---|
| 人体のベース形状と体型の調整データ | MakeHuman（https://github.com/makehumancommunity/makehuman の makehuman/data/3dobjs/base.obj と targets の一部。版は assets/makehuman/SOURCE.txt） | CC0 1.0（assets/makehuman/LICENSE-CC0.md） | 主人公の体の土台。`tools/mh_body.py` で体型を調整し、`tools/blender/make_hero.py` でスーツ・装甲・骨を付ける |

| 泡の音の粒（14個） | Albert Murillo「Burbujas En La Piscina」（https://archive.org/details/BurbujasEnLaPiscina、プールでバケツの水をあそばせた音） | CC0 1.0 | `tools/make_bubble_bank.py` で、はっきりした泡の粒を選び、前後をなめらかに切り、低いうなりと 4kHz より上を削って1つにまとめる。浄化の光を病んだ所に当てている間、合成の泡と半々で鳴る |
| 足音の1歩（12個） | Red Library「R10-31 Walking in Water」（USC Cinema / Sunset Editorial の効果音集、https://archive.org/details/Red_Library_Footsteps_2） | CC0 1.0 | `tools/make_step_bank.py` で、はっきりした1歩を選び、前後をなめらかに切り、80Hz 以下と 3kHz より上を削って1つにまとめる。歩くたびに、器官の床の柔らかさに合わせて低く・こもらせて鳴らし、合成の足音を小さな芯として重ねる |
| じゅわっ の粒（12個） | Red Library「R13-57 Heavy Water Gurgles」（USC Cinema / Sunset Editorial の効果音集、https://archive.org/details/Red_Library_Water_1） | CC0 1.0 | `tools/make_squish_bank.py` で、ごぼごぼの中のはっきりした粒を選び、前後をなめらかに切り、80Hz 以下と 3kHz より上を削って1つにまとめる。光が病んだ所に当たった瞬間に、こもらせる周波数を下げながら鳴らし、合成の音を小さく重ねる |

## ライブラリ
| 名前 | 版 | ライセンス | 用途 |
|---|---|---|---|
| three | 0.187.0 | MIT | 描画（公開物に同梱） |
| meshoptimizer の復号器（three 同梱） | — | MIT | メッシュの復号（公開物に同梱） |
| Vite / TypeScript / vitest | 8.3.8 / 7.0.2 / 5.1.1 | MIT / Apache-2.0 / MIT | ビルドとテスト（同梱しない） |
| @gltf-transform | 4.5.1 | MIT | 素材の最適化（同梱しない） |
| bpy（Blender） | 5.3.0 | GPL | モデルの生成に使用（同梱しない。出力したモデルに GPL は及ばない） |
| iwer | 2.8.0 | MIT | VR の模擬による確認（同梱しない） |
| Playwright | 1.63 | Apache-2.0 | 画面の確認（同梱しない） |

| ナレーションの声 | 持ち主の音声会話の仕組み（voice-buddy）を通して OpenAI のリアルタイム音声で前もって録音し、サイトに同梱（実行時の外部読み込みはなし） |
