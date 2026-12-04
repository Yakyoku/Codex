# 本物の写真との見比べ（追加）：ビフィズス菌・肺胞マクロファージ・静脈の弁

調べた日：2026-12-04。これまで「使ってよい写真が見つからない」としていた3つを探した。
Wellcome Collection に無かったものは、Europe PMC（論文の本文と図を公開している所）で、ライセンスが CC BY 4.0 の論文の図を探した。
図は Europe PMC の「補足資料」の窓口（`/webservices/rest/<PMCID>/supplementaryFiles?includeInlineImage=yes`）から取り出した。PMC や出版社の画像の住所は、この環境からは HTML しか返らなかった。
Openverse（CC 画像の検索）は、この環境からは利用の制限で断られた。
画像は `Docs/REFERENCE/img/compare/` に保存し、すべて目で見て確かめた。電子顕微鏡写真の色は参考にせず、形だけを見る。

## gut_bifidobacterium_sem_pmc13464953.jpg
- 出所：Wu ほか「Exploring the Adhesion Potential of Bifidobacterium bifidum Strains Isolated from Infant Feces」Foods（2026）図2。https://doi.org/10.3390/foods15152659 （PMC13464953）
- ライセンス：CC BY 4.0
- 写っているもの：赤ちゃんの便から取り出したビフィズス菌5株の走査電子顕微鏡写真（目盛り 2µm）。
- 見比べ：ほとんどが両端の丸い、まっすぐか少し曲がった棒（太さ 約0.6〜0.7µm、長さ 約1.5〜4µm）。名前の由来の Y 字に枝分かれしたものは、BB_Y10 の株に少し見えるだけ。表面には細かな横じわ。
  → ゲームは全部を Y 字の形にしていた（名前の由来を強調しすぎ）。7 割を両端の丸い棒（長さはまちまち）にし、3 割を Y 字のまま残した（`src/stages/gut/villi.ts`）。図鑑の説明文も「棒の形で、ときどき先が二股に分かれる」に直した。

## lung_alveolar_macrophage_sem_pmc13755991.jpg
- 出所：Gupta ほか「Detection and Inhalation Hazard Assessment of Wear Particles Arising From Abrasion of Market-relevant Graphene Reinforced Composites」Small（2026）図7。https://doi.org/10.1002/smll.76506 （PMC13755991）
- ライセンス：CC BY 4.0
- 写っているもの：粒子を取りこんだラットの肺胞マクロファージ（培養した細胞、NR8383）。上は共焦点顕微鏡、下（c）が走査電子顕微鏡写真（目盛り 2.5µm・5µm）。
- 見比べ：細胞の表面はひだでざらつき、ふちから細い突起（糸状仮足）が四方へ何本も伸びる（長さ 数µm、太さはごく細い）。取りこんだ粒子は、表面のかたまりとして見える。培養皿の上の細胞なので、肺胞の中より平たく広がっている。
  → ゲームの肺胞マクロファージは、なめらかな平たいかたまりと、進む側の薄い膜だけだった。ふちから床に沿って伸びる細い突起（1つに 22 本、長さ 2〜9µm、ゆっくり揺れる）と、表面のひだ（細胞自身の座標で貼る凹凸）を足した（`src/stages/lung/alveolus.ts`）。

## vessel_vein_valves_wellcome_pdm.jpg
- 出所：Wellcome Collection「Showing valves in the veins.」https://wellcomecollection.org/works/zw79mpyq
- ライセンス：Public Domain Mark（パブリックドメイン）
- 写っているもの：17 世紀ごろの解剖図の版画（図の題「TABVLA II」）。図 I は、縛った腕の静脈に、弁の位置ごとにこぶができる様子。図 II は、裏返した脚の静脈の内側に、ポケットの形の弁が間をあけて並ぶ様子。
- 見比べ：弁はポケット形の膜が向かい合う形で、静脈に沿って間をあけて並ぶ。ゲームの静脈の弁の区域（ポケット形の膜が血の流れの向きに開く）と合う。以前に集めた `vessel_valves_leg_vein_alberti.jpg`（同じ時代の解剖図）とも同じ。
- 残り：静脈の弁の顕微鏡写真で、使ってよいものは今回も見つからなかった（形は2枚の解剖図で確かめられている）。
