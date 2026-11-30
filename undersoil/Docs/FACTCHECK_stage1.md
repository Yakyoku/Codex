# 事実確認の報告：ステージ1（生き物5種と土の要素5点）

- 確認日：2026-11-22
- 確認者：制作に関わっていない独立のサブエージェント（この報告書以外のファイルは変更していない）
- 対象：`Docs/SPECIES.md`、`src/data/species/*.json`（10枚のカード）、`Docs/REFERENCE/species/*.md`（5点、主要な数値の抜き取り）
- 方法：資料のページを自分で取得して本文を読み、該当箇所を照合した。開けなかった資料は「開けなかった」と書いた。Wikipedia など二次資料だけで裏づけたものは「弱い確認」とした。

## 1. 判定の集計

| 判定 | 件数 | 意味 |
|---|---|---|
| 確認 | 135（カード 43／台帳 58／仕様書 34） | 一次資料・公的資料の本文で裏づけた（計算で確かめたものを含む） |
| 弱い確認 | 25（カード 11／台帳 12／仕様書 2） | 二次資料（Wikipedia など）、検索結果の要約、または同じ仲間の一般的な性質でのみ裏づけた |
| 未確認 | 18（カード 2／台帳 7／仕様書 9） | 今回、裏づける資料を開けなかった／資料に書かれていなかった |
| 誤り | 1（カード 1／台帳 0／仕様書 0） | 資料や計算と合わない |

全体の評価：**明らかな作り話や、生き物の取り違えは見つからなかった。** カードの文で直すべき点は3つ（クマムシの「竹林」と「7倍」、コルポダの「水が戻ると」）。枯草菌の「数分で」は資料どおりだが、誤解を避ける言い換えを勧める。

### 資料を開けたか

| 資料 | 結果 |
|---|---|
| Plazi（クマムシ記載文、コルポダ） | 開けた（`/GgServer/xhtml/` の経路。表の中身は含まれない） |
| PMC：Setlow 2014、Pandey 2013、Guttenplan 2013、Plomp 2005、Funadani 2013、Sogame 2013、Nirody 2021、Halberg 2013、Tecon & Or 2017 | 開けた（本文） |
| PMC：Hara 2021、Mukherjee & Kearns 2014、Sugiura 2024 | PMC は機械判定の画面になり開けず。Europe PMC／PMC の OAI 経由で本文を取得 |
| PMC：Dechesne 2010 | 要旨は Europe PMC で確認。本文の数値は取得ツールの要約で確認（本文を直接は読めていない） |
| BOSO-Micro（arXiv 2105.11503） | PDF を開けた（表を確認） |
| USDA Handbook 314、USDA Plant Guide、UC IPM、国立環境研究所（2ページ）、LPSN、長野県 PDF | 開けた |
| Zootaxa 5134 の表（体長の平均、爪の寸法）、Sugiura 2019（生活史） | **開けなかった** |
| BacMap、東京家政大学 PDF（画像のみ）、農研機構 PDF（画像のみ）、慶應義塾プレスリリース PDF | **開けなかった／読めなかった** |
| Ping 2013、Tisdall & Oades 1982、Totsche 2018、Le Bissonnais 1996、Nelson 2004、Satognon & Akuku 2026 | 要旨のみ（Europe PMC／Crossref） |
| Griffiths 1986、Darbyshire 1994、Carrera 2007 | 題名のみ（Crossref） |

## 2. 誤り・未確認の一覧と、直す文の案

### 2-1. ゲーム内カード（`src/data/species/*.json`）— 直す必要があるもの

| # | ファイル・項目 | 今の文 | 判定 | 理由 | 直す文の案 |
|---|---|---|---|---|---|
| A | `paramacrobiotus-metropolitanus.json` intro | 「東京の竹林の落ち葉から見つかったクマムシです。」 | 未確認 | 記載文の採集地は「Tokyo, Nishi-Tokyo city, Tozenji temple; urban cemetery; bamboo leaf litter」。竹の落ち葉であることは確かだが、「竹林」とは書かれていない（寺の墓地）。 | 「東京の寺で、竹の落ち葉の中から見つかったクマムシです。」 |
| B | `paramacrobiotus-metropolitanus.json` sizeCompare | 「髪の毛の太さの 7 倍」 | 誤り（軽い） | 同じカードの「約 0.5 mm」を基準の 0.08 mm で割ると 6.25 倍。7 倍になるのは平均 0.54 mm を使った場合（6.75 倍）だが、その平均値は今回、表を開けず確認できなかった（体長の範囲 393〜711 µm は確認）。 | 「髪の毛の太さの 6〜7 倍」 |
| C | `colpoda.json` intro | 「水が戻ると殻を破って泳ぎ出し、細菌を食べます。」 | 未確認 | Funadani ら 2013 では、脱出は「植物の抽出液（小麦の葉の煮出し液）や銅クロロフィリン」で引き起こされる。水だけで起きるとは書かれていない。台帳（SPECIES.md）自身も「水だけで起きるとは確かめられていない」としており、カードと食い違う。 | 「乾いた土では丸い殻に閉じこもって眠り、水が落ち葉などの成分を運んでくると、殻を破って泳ぎ出し、細菌を食べます。」 |

### 2-2. ゲーム内カード — 資料とは合うが、言い換えを勧めるもの

| # | ファイル・項目 | 今の文 | 判定 | 理由 | 文の案 |
|---|---|---|---|---|---|
| D | `bacillus-subtilis.json` intro | 「水が養分を運んでくると、数分で目を覚まします。」 | 確認（注意つき） | Setlow 2014 の要旨に「return to life within minutes」とあり、文としては合う。ただし同じ論文に「待ち時間は芽胞ごとに数分から24時間以上」とあり、Pandey ら 2013 の実測は「始まるまで平均63±56分、変化そのものは3.5±0.9分」。全部の芽胞が数分で目覚めるように読めるのは強すぎる。 | 「水が養分を運んでくると、早いものは数分で目を覚まします。」 |
| E | `bacillus-subtilis.json`／`pseudomonas-fluorescens.json` sizeCompare | 「髪の毛の太さの 25 分の 1」 | 確認（計算） | 80 µm ÷ 3 µm ＝ 26.7。およその値として正しいが、「約」がない。 | 「髪の毛の太さの 約 25 分の 1」 |
| F | `colpoda.json` sizeCompare | 「髪の毛の太さほど」 | 確認（計算） | 60 µm ÷ 80 µm ＝ 0.75。「ほど」で許される範囲。より正確にするなら右の案。 | 「髪の毛の太さより少し小さい」 |
| G | `clay.json` intro | 「薄い板の形の鉱物です。」 | 弱い確認 | 層状の粘土鉱物（カオリナイトなど）には当てはまる。ただし台帳が自分で書いているとおり、舞台の関東ロームの粘土は板の形ではないアロフェンが主体とされる（この点は東京家政大学 PDF が画像のみで、今回確認できず）。 | 「岩が風化してできた、ごく細かい鉱物です。薄い板の形のものが多く、表面に養分と水を引きつけ、腐植と結びついて団粒の芯になります。」 |

### 2-3. `Docs/SPECIES.md` と `Docs/REFERENCE/species/*.md` — 誤り・未確認・注記

| # | ファイル・箇所 | 今の文 | 判定 | 理由 | 直す文の案 |
|---|---|---|---|---|---|
| H | SPECIES.md トウキョウチョウメイムシ「初登場時の説明文」 | 「東京の竹林の落ち葉から見つかりました」 | 未確認 | 上の A と同じ。 | 「東京の寺で、竹の落ち葉の中から見つかりました」 |
| I | SPECIES.md 同「実際の大きさ」／tardigrade.md 寸法表 | 「平均540µm」「標準偏差75」「ホロタイプは485µm」「髪の毛の太さの約7倍」 | 未確認 | 範囲（393〜711 µm）は記載文の本文で確認。平均・標準偏差・ホロタイプの値は表にあり、今回開けなかった。 | 表を確認できるまで「体長0.4〜0.7mm（髪の毛の太さの5〜9倍）」と書くのが安全。 |
| J | SPECIES.md コルポダ「初登場時の説明文」 | 「水が戻ると殻を破って泳ぎ出し」 | 未確認 | 上の C と同じ。 | C の案と同じ。 |
| K | SPECIES.md 枯草菌「分類」 | 「バシラス目」 | 弱い確認（注記が必要） | LPSN では Bacillales は「synonym」で、正しい名は Caryophanales（カリオファノン目）とされる。旧来の名としては通用する。 | 「バシラス目（LPSN では Caryophanales の異名）」 |
| L | SPECIES.md 枯草菌／bacillus-subtilis.md | 「細胞1個に約20本の付け根」 | 確認（注記が必要） | Mukherjee & Kearns 2014 の総説は「approximately 20」。その元の実測（Guttenplan ら 2013）は「平均26±6個（42細胞）」。 | 「細胞1個に約20〜26個の付け根」 |
| M | SPECIES.md 差し替えの一覧・理由 | 「オニクマムシは…肉食性の種」 | 弱い確認 | 英語版 Wikipedia は「omnivorous predator（藻類・ワムシ・線虫を食べる）」。捕食性であることは合うが、「肉食性」と言い切る一次資料は今回確認していない。 | 「ワムシや線虫などを食べる捕食性の種」 |
| N | tardigrade.md | 「9〜11日でふ化し、さらに約11日で成熟する」 | 未確認 | Hara 2021 の補足図・Sugiura 2019 にあると思われるが、今回開けなかった。 | 確認できるまで図鑑や字幕に日数を出さない。 |
| O | tardigrade.md | 爪の高さ（約7〜16µm ほか）、口の管の太さ（7.6〜12.0µm） | 未確認 | 表の値で、今回開けなかった（口の管の長さ 40〜58.4 µm は本文で確認）。 | — |
| P | tardigrade.md／SPECIES.md | 「爪が2本ずつ（外側と内側）」 | 未確認 | 記載文の本文で確認できたのは「hufelandi 型（Y字形）」「主枝に補助のとげ2つ」「半月形の台（lunule）はなめらか」まで。脚1本あたりの爪の数は、今回読めた本文には明記がなかった（チョウメイムシ科の一般的な特徴とされる）。 | モデルは変えなくてよいが、出所を1つ足すこと。 |
| Q | colpoda.md 寸法表 | 繊毛の列「約33〜35列」の根拠に国立環境研究所を併記／「北米の個体群は平均36.8列」「平均70.4µm」 | 未確認（一部） | 33〜35列は Kim ら 2016 で確認。国立環境研究所のページの値は「29-34 ciliary grooves」で、少し違う。北米の値は表にあり、今回開けなかった。 | 「約33〜35列（Kim ら 2016）。別の文献では29〜34本の溝（国立環境研究所）」 |
| R | pseudomonas-fluorescens.md／SPECIES.md | 「Pf-5株は複数の極鞭毛」「芽胞は作らない（BacMap）」 | 未確認 | BacMap に接続できなかった。英語版 Wikipedia に「has multiple flagella」とあるのみ（弱い裏づけ）。 | — |
| S | SPECIES.md 粘土鉱物・砂粒 | 「立川ローム層でアロフェン50%超」「重い鉱物の50%以上が輝石」 | 未確認 | 東京家政大学の PDF は画像のみで本文を読めなかった（台帳も「検索結果の要約」と明記している）。 | 数値を図鑑に出さない。 |
| T | trifolium-repens.md | 「20℃で半数が発芽するまで約6.5日」「黄色い種子は秋に硬実が多く…（農研機構）」 | 未確認 | 農研機構の PDF は画像のみで読めなかった。6.5日の原文も未確認。 | 図鑑や字幕に出さない（仕様書も同じ注意を書いている）。 |
| U | SPECIES.md シロツメクサ | 「発芽直後の子葉…3〜5mm」 | 未確認 | 台帳自身が「未確認、写真からの目測」と明記。資料の値は見つからなかった。 | — |
| V | bacillus-subtilis.md | 「炭疽菌の芽胞（長さ1.26〜1.67µm）」（Carrera 2007） | 未確認 | 題名しか確認できなかった。 | — |

## 3. 全項目の表

判定の列は「確認／弱い確認／未確認／誤り」のいずれか。

### 3-1. ゲーム内カード（`src/data/species/*.json`）

| ID | カード・項目 | 文・数値 | 判定 | 出所と該当箇所 |
|---|---|---|---|---|
| J01 | trifolium-repens nameJa／sci | シロツメクサ／Trifolium repens | 確認 | 国立環境研究所 侵入生物DB https://www.nies.go.jp/biodiversity/invasive/DB/detail/80160.html 「和名 シロツメクサ…学名 Trifolium repens」 |
| J02 | 同 taxon | マメ科 シャジクソウ属 | 弱い確認 | マメ科は同DBで確認。「シャジクソウ属」は日本語版 Wikipedia「シロツメクサ」（二次資料） |
| J03 | 同 size | 種は 1〜1.5 mm | 確認 | USDA Handbook 314「Length and width are approximately equal, averaging about 1½ mm」（OCR では「li/^ mm」と崩れている）。下限の 1 mm は仕様書の写真目測による |
| J04 | 同 sizeCompare | ゴマ粒より小さい | 弱い確認 | 英語版 Wikipedia "Sesame"「Typically, the seeds are 3 to 4 mm」（二次資料） |
| J05 | 同 intro | ハート形の小さな種 | 確認 | USDA 314「broadly heart-shaped, triangular, or oval seed」 |
| J06 | 同 intro | 水を吸うとふくらんで根を出し、ふたばを地上へ持ち上げます | 確認 | USDA 314「The seedling is epigeal. Swelling of the cotyledons and growth of the radicle break the seedcoat…cotyledons and terminal bud are raised above the ground」 |
| J07 | 同 intro | 江戸時代にヨーロッパから来て | 確認 | 国立環境研究所「自然分布 ヨーロッパ」「1846年にオランダから渡来」。1846年（弘化3年）は江戸時代 |
| J08 | 同 intro | 日本中に広がった草です | 確認 | 同「国内移入分布 ほぼ全国」 |
| J09 | bacillus-subtilis nameJa／sci／taxon | 枯草菌／Bacillus subtilis／細菌 バシラス属 | 確認 | LPSN https://lpsn.dsmz.de/species/bacillus-subtilis 「Bacillus subtilis (Ehrenberg 1835) Cohn 1872」 |
| J10 | 同 size | 長さ 約 3 µm | 確認 | BOSO-Micro（arXiv 2105.11503）の表「Bacillus subtilis (2−4) × (0.7−0.8)」。Mukherjee & Kearns 2014 は「4 μm cell」。※英語版 Wikipedia は「4–10 µm」と書いており、資料によって幅がある |
| J11 | 同 sizeCompare | 髪の毛の太さの 25 分の 1 | 確認 | 計算：80÷3＝26.7。髪の太さは英語版 Wikipedia "Hair" で 17〜180 µm（二次資料）。80 µm はその範囲内。「約」を足すことを勧める（2-2 の E） |
| J12 | 同 intro | 棒の形の細菌です | 確認 | BOSO-Micro の寸法、Pandey 2013 の位相差像の記述 |
| J13 | 同 intro | 芽胞になって何年も眠り | 確認 | Setlow 2014 https://pmc.ncbi.nlm.nih.gov/articles/PMC3993344/ 「can remain in their dormant and resistant states for years」 |
| J14 | 同 intro | 水が養分を運んでくると（引き金は養分） | 確認 | 同「exposure to agents such as specific nutrients」「L-alanine…L-asparagine trigger germination」。「水が運ぶ」は演出上の説明で、資料の裏づけは養分が引き金である点まで |
| J15 | 同 intro | 数分で目を覚まします | 確認 | 同「return to life within minutes」。ただし「lag period…from a few minutes to >24 h」、Pandey 2013「Start of germination 63±56 min」「Germination time 3.5±0.9 min」。言い換えを勧める（2-2 の D） |
| J16 | pseudomonas-fluorescens nameJa／sci／taxon | シュードモナスの仲間／Pseudomonas fluorescens 群／細菌 シュードモナス属 | 確認 | LPSN https://lpsn.dsmz.de/species/pseudomonas-fluorescens 「Pseudomonas fluorescens Migula 1895」 |
| J17 | 同 size | 長さ 約 3 µm | 確認 | BOSO-Micro「Pseudomonas fluorescens 3.1 ± 0.8 × 0.9 ± 0.1…SBW25」 |
| J18 | 同 sizeCompare | 髪の毛の太さの 25 分の 1 | 確認 | 計算：80÷3.1＝25.8 |
| J19 | 同 intro | 体の端の鞭毛で（極鞭毛） | 弱い確認 | Ping 2013 要旨は「monotrichous…rotating a right-handed flagellum」「similarity to Caulobacter」まで。「端から生える」は属の一般的な性質で、今回開けた本文に明記はない（BacMap は接続できず） |
| J20 | 同 intro | 鞭毛（回して進む細い毛） | 確認 | Ping 2013 要旨「swims…by rotating a right-handed flagellum」 |
| J21 | 同 intro | 水の膜の中をすばやく泳ぐ | 確認 | BOSO-Micro「77.6 (max 102)」µm/s。Ping 2013 要旨「swims several times faster」（大腸菌との比較）。泳げるのはごく湿ったときだけ（Dechesne 2010 要旨） |
| J22 | 同 intro | 溶けにくいリンを溶かし、植物が使える形に変える仲間がいます | 確認 | Satognon & Akuku 2026 要旨（Crossref）「phosphate solubilization」を Pseudomonas spp. の働きとして列挙。要旨のみ |
| J23 | colpoda nameJa／sci／taxon | コルポダ／Colpoda cucullus／繊毛虫 コルポダ属 | 確認 | Plazi（Kim ら 2016）「Colpoda cucullus Müller, 1773」「Phylum Ciliophora…Genus Colpoda」 |
| J24 | 同 size | 長さ 約 0.06 mm | 確認 | 同「Size 60–70 × 40–50 μm in vivo」。国立環境研究所「40-110 um long」 |
| J25 | 同 sizeCompare | 髪の毛の太さほど | 確認 | 計算：60÷80＝0.75（2-2 の F） |
| J26 | 同 intro | そら豆の形をした繊毛虫 | 確認 | Plazi「broadly reniform」。国立環境研究所「Body distinctly reniform」 |
| J27 | 同 intro | 体じゅうの細かい毛で泳ぐ単細胞の生き物 | 確認 | Plazi「approximately 33–35 somatic kineties」「swimming in a spiral path」 |
| J28 | 同 intro | 乾いた土では丸い殻に閉じこもって眠り | 確認 | Funadani 2013「resting cysts that are resistant to drying and to high or low temperatures」。「丸い」はシストの形で、仕様書も写真未見としている |
| J29 | 同 intro | 水が戻ると殻を破って泳ぎ出し | 未確認 | 「殻を破る」は確認（同「ruptures the outermost cyst wall」）。「水が戻ると」は未確認：同「excystment is induced by the addition of plant extract…infusion of wheat leaves, or sodium copper chlorophyllin」（2-1 の C） |
| J30 | 同 intro | 細菌を食べます | 確認 | Funadani 2013／Sogame 2013「infusion of dried wheat leaves inoculated with…bacteria (Klebsiella pneumoniae)」 |
| J31 | paramacrobiotus nameJa | トウキョウチョウメイムシ | 確認 | Plazi（記載文）「refers to the Tokyo Metropolitan Area (Tokyo Cho-mei mushi in Japanese)」。カタカナ表記の使用例は未確認 |
| J32 | 同 sci | Paramacrobiotus metropolitanus | 確認 | 同上、Zootaxa 5134:92–112 の要旨（Europe PMC） |
| J33 | 同 taxon | 緩歩動物（クマムシ） チョウメイムシ科 | 弱い確認 | 学名の科は Plazi で確認（Family Macrobiotidae）。和名「チョウメイムシ科」は、群馬県立自然史博物館サイト掲載の研究報告 PDF「緩歩動物門 真クマムシ綱 ヨリヅメ目 チョウメイムシ科」で確認（専門の文献ではない）。慶應義塾の発表資料は開けなかった |
| J34 | 同 size | 体長 約 0.5 mm | 確認 | Plazi「393–711 μm in the new species」 |
| J35 | 同 sizeCompare | 髪の毛の太さの 7 倍 | 誤り | 計算：0.5÷0.08＝6.25。平均0.54mmなら6.75だが平均値は未確認（2-1 の B） |
| J36 | 同 intro | 東京の竹林の落ち葉から見つかった | 未確認 | Plazi「Tokyo, Nishi-Tokyo city, Tozenji temple; urban cemetery; bamboo leaf litter」。Hara 2021「collected from bamboo leaf litter at the Tozenji temple in Tokyo」。「竹林」の記述はない（2-1 の A） |
| J37 | 同 intro | 乾くと樽の形に縮んで乾眠に入り | 確認 | Hara 2021（Europe PMC 経由）「anhydrobiosis, with a contracted form called the ‘tun’」 |
| J38 | 同 intro | 乾眠（水をほぼ失ったまま生きのびる休眠） | 確認 | 同上。水の減り方の数値は別種（Halberg 2013「87 ± 5 % reduction in volume」） |
| J39 | 同 intro | 水が戻ると、また…歩き出します | 確認 | Hara 2021「proportion of active individuals after 1 h rehydration」「After 24 h…recovery rates were high (more than 60%)」 |
| J40 | 同 intro | 8本の脚 | 弱い確認 | 英語版 Wikipedia "Tardigrade"「four pairs of hollow unjointed legs」（門の共通の特徴。二次資料）。記載文は legs I–IV に言及 |
| J41 | aggregate intro | 土の粒と腐植が、微生物の出す「のり」や菌糸でくっついた小さなかたまり | 確認 | Tisdall & Oades 1982 要旨「transient, mainly polysaccharides…temporary, roots and fungal hyphae…persistent」 |
| J42 | 同 size／sizeCompare | 髪の毛の太さ以下〜数 mm／小さな団粒が集まって大きな団粒になる | 確認 | Totsche 2018 要旨「microaggregates…smaller than 250 µm」「composed of smaller building units」。Tisdall & Oades「macro-aggregates, defined as > 250 μm」 |
| J43 | 同 intro | すき間に水と空気をたくわえ、生き物のすみかになります | 確認 | Totsche 2018 要旨「provides a large variety of ecological niches」。Tecon & Or 2017（水と空気の分布） |
| J44 | water-film size | 平らな面で 10〜20 nm | 確認 | Tecon & Or 2017 https://pmc.ncbi.nlm.nih.gov/articles/PMC5812502/ 「–5 to –30 kPa…thickness of aqueous films on most smooth mineral surfaces is in the range of 10 to 20 nm」 |
| J45 | 同 sizeCompare | 細菌の太さの 50 分の 1 | 確認 | 計算：0.8 µm÷50＝16 nm |
| J46 | 同 intro | 粒の表面をおおう薄い水の層 | 確認 | 同上「adsorbed as thin liquid films on rough soil surfaces」 |
| J47 | 同 intro | すき間やくぼみにたまった水がつながったときだけ、細菌は泳いで移動できます | 確認 | 同「free swimming…limited to relatively narrow and infrequent range of wet condition near saturation」。Dechesne 2010 要旨「nearly ceased in liquid films…smaller than 1.5 microm」 |
| J48 | sand size | 0.02〜2 mm | 弱い確認 | 日本語版 Wikipedia「砂」「粗砂（2 mm - 0.2 mm）と細砂（0.2 mm - 0.02 mm）」、英語版 "Soil texture"（Atterberg の 20 µm、ISSS が採用）。公的資料は見つけられなかった |
| J49 | 同 intro | 岩が砕けてできた鉱物の粒…石英などからなり、土の骨組みになります | 弱い確認 | 日本語版 Wikipedia「土壌」「岩の破片と一次石英粒子によって構成」（二次資料） |
| J50 | 同 sizeCompare | 細菌から見れば、ビルのような岩 | 確認 | 計算：2 mm÷3 µm＝約670倍（身長1.7mの人にとっての約1100m）。0.02 mm なら約7倍。たとえとして大きい粒については成り立つ |
| J51 | clay size／sizeCompare | 0.002 mm より小さい／細菌と同じか、それより小さい | 弱い確認 | 日本語版 Wikipedia「土壌」「粘土は直径が 0.002 mm 以下」（二次資料）。細菌は長さ2〜4 µm（BOSO-Micro） |
| J52 | 同 intro | 岩が風化してできた、薄い板の形の鉱物 | 弱い確認 | 英語版 Wikipedia "Clay mineral"「sheet silicate (phyllosilicate) minerals」。アロフェンなど板でないものもある（2-2 の G） |
| J53 | 同 intro | 表面に養分と水を引きつけ | 弱い確認 | 同「to retain nutrient cations such as potassium and ammonium」 |
| J54 | 同 intro | 腐植と結びついて団粒の芯になります | 確認 | Totsche 2018 要旨「most important as microaggregate forming materials are the clay minerals and Fe- and Al-(hydr)oxides」。「芯」はたとえ |
| J55 | humus intro | 落ち葉や根が微生物に分解されてできた、黒っぽい有機物 | 弱い確認 | 英語版 Wikipedia "Humus"「characteristic black or dark brown color」（二次資料） |
| J56 | 同 intro | 土の粒をおおって団粒をつなぎ、水と養分をたくわえます | 確認 | Tisdall & Oades 1982 要旨（有機物が団粒を結びつける）。長野県 PDF「有機物の蓄積を促進し、土壌中の空隙…の確保」 |
| J57 | 同 intro | 黒い土は、腐植が多い土です | 確認 | 長野県環境保全研究所 PDF https://www.pref.nagano.lg.jp/kanken/johotekyo/midorinokoe/documents/p2.pdf 「黒色土は多量の有機物を含む真っ黒な腐植層を持つ」 |

### 3-2. `Docs/SPECIES.md`

| ID | 節 | 記述 | 判定 | 出所と該当箇所 |
|---|---|---|---|---|
| S01 | シロツメクサ | 別名 クローバー、オランダゲンゲ | 確認 | 国立環境研究所「シロツメクサ, クローバー, オランダゲンゲ, オランダウマゴヤシ」 |
| S02 | 同 | 学名 Trifolium repens L. | 弱い確認 | 学名は国立環境研究所。命名者 L. は英語版 Wikipedia（二次資料） |
| S03 | 同 | マメ目 マメ科、多年草 | 確認 | 国立環境研究所「マメ科 (Fabaceae, Fabales…)」「多年草」 |
| S04 | 同 | 1ポンド約70万〜78万粒＝1粒約0.6mg | 確認 | USDA 314「approximately 700,000 per pound」、Plant Guide「approximately 776,000 seeds per pound」。計算：453.6g÷70万＝0.65mg、÷77.6万＝0.58mg |
| S05 | 同 | 成長した葉の柄は6〜20cm | 確認 | 国立環境研究所「柄は6～20cm」 |
| S06 | 同 | 種子はなめらか、黄色、ときに赤み、古くなると茶色 | 確認 | USDA 314「smooth and yellow or sometimes reddish. It changes to brown with age and weathering」 |
| S07 | 同 | 子葉は長だ円形で毛がなく、短い柄 | 確認 | UC IPM https://ipm.ucanr.edu/weeds-identification-gallery/white-clover/ 「Cotyledons…small, hairless, oval to oblong, and stalked」 |
| S08 | 同 | 最初の本葉は1枚の丸い葉、次から3小葉 | 確認 | UC IPM「first leaf is simple, round to oval」、USDA 314「first leaf…is simple, but thereafter…trifoliolate」 |
| S09 | 同 | 茎は地面をはい、節から根を出す | 確認 | 国立環境研究所「茎は地表をはって不定根を出す」 |
| S10 | 同 | 胚軸がかぎ形のまま伸び、光でまっすぐになる（地上子葉型） | 確認 | USDA 314「epigeal」「hypocotyl elongates and straightens…straightening of the arch in bright light」 |
| S11 | 同 | 種子が水を吸うと糖などがしみ出し微生物の活動を引き起こす（種子圏） | 確認 | Nelson 2004 要旨「carbon compounds released into the soil once the seed begins to hydrate. These seed exudations drive the microbial activities」。糖・アミノ酸という内訳は要旨にない |
| S12 | 同 | 1846年、オランダからの献上品の詰め物、のち牧草・緑肥・緑化用 | 確認 | 国立環境研究所「オランダからの献上の器物の間に詰め物…牧草，緑肥，緑化用として輸入」「1846年」 |
| S13 | 同 | 在来の草や畑の作物と競合、法的規制なし | 確認 | 同「在来種，畑作物との競合」「法的扱い 特になし」 |
| S14 | 同 | 子葉3〜5mm（目測） | 未確認 | 台帳も未確認と明記 |
| S15 | 枯草菌 | (Ehrenberg 1835) Cohn 1872 | 確認 | LPSN |
| S16 | 同 | バシロータ門…バシラス目 バシラス科 | 弱い確認 | 科は LPSN で確認。目は LPSN で「Bacillales…Taxonomic status: synonym, Correct name: Caryophanales」（2-3 の K） |
| S17 | 同 | 細胞 長さ2〜4µm、太さ0.7〜0.8µm | 確認 | BOSO-Micro |
| S18 | 同 | 芽胞 長さ約1〜1.9µm、太さ約0.5〜0.7µm | 確認 | Plomp 2005 表1「B. subtilis sg dried…713 [nm]…1.85 [µm]」。下限側（約1µm、0.5µm）は Carrera 2007 によるとされ、未確認 |
| S19 | 同 | 位相差で芽胞は光り、発芽すると数分で暗くなる | 確認 | Pandey 2013「transition…from phase-bright to phase-dark」「Germination time 3.5±0.9 min」 |
| S20 | 同 | 側面全体の鞭毛、付け根は約20 | 確認 | Mukherjee & Kearns 2014「approximately 20 flagellar basal bodies along the length of the 4 μm cell」。Guttenplan 2013 は「26 +/− 6」（2-3 の L） |
| S21 | 同 | 鞭毛の長さ約7.5µm | 確認 | BOSO-Micro「L = 7.5」 |
| S22 | 同 | 速さ毎秒20〜32µm（体の約7〜10倍） | 確認 | BOSO-Micro「(20 − 32)」。計算：÷3 µm |
| S23 | 同 | 束で泳ぎ、ほどけて向きを変える | 確認 | Mukherjee & Kearns 2014「tumbling to acquire a new trajectory. Running and tumbling…」 |
| S24 | 同 | 土1gに約100万個の芽胞 | 弱い確認 | 英語版 Wikipedia "Bacillus subtilis"「about 10^6 spores per gram」（二次資料） |
| S25 | 同 | 芽胞は水だけでは目覚めず、L-アラニンなどが引き金 | 確認 | Setlow 2014 |
| S26 | シュードモナス | Migula 1895 | 確認 | LPSN。英語版 Wikipedia は「(Flügge 1886) Migula 1895」と表記 |
| S27 | 同 | シュードモナドータ門…シュードモナス科、グラム陰性 | 弱い確認 | Satognon & Akuku 要旨「Gram-negative」。上位分類は今回 LPSN の該当ページを開いていない |
| S28 | 同 | 3.1±0.8µm × 約0.9µm、鞭毛1.5±1.1本、長さ8.4µm | 確認 | BOSO-Micro「N = 1.5 ± 1.1, L = 8.4 ± 1.3」 |
| S29 | 同 | 毎秒約78µm（最大102）、体の約25倍、枯草菌の2〜4倍 | 確認 | BOSO-Micro。計算：77.6÷3.1＝25、77.6÷(20〜32)＝2.4〜3.9 |
| S30 | 同 | 前進・後退・方向転換・とどまる、面の近くで円を描き遅くなる | 確認 | Ping 2013 要旨「run…backup…turn…reorient…flip…hover」「swam in circles near flat surfaces with reduced velocity」 |
| S31 | 同 | Pf-5株は数本の束 | 未確認 | BacMap に接続できず（2-3 の R） |
| S32 | 同 | シデロフォアや抗菌物質で病原菌を抑える株 | 確認 | Satognon & Akuku 要旨「siderophore-mediated iron acquisition…secretion of antimicrobial metabolites」 |
| S33 | 同 | 蛍光は色素ピオベルジン（紫外線で光る） | 弱い確認 | 英語版 Wikipedia「secretion of a soluble fluorescent pigment called pyoverdin, which is a type of siderophore」と、紫外線下の培地の写真（二次資料） |
| S34 | 同 | P. putida は −2kPa で鞭毛の効果がほぼなくなる | 確認 | Dechesne 2010 要旨「decreased sharply within a small range of water potential (0 to -2 kPa)」 |
| S35 | 同 | Colpoda steinii と Pseudomonas の培養実験の論文 | 確認 | Crossref：Griffiths 1986「…mixed cultures of the ciliate protozoan Colpoda steinii, the nematode Rhabditis sp. and the bacterium Pseudomonas fluorescens」（題名） |
| S36 | コルポダ | O.F. Müller, 1773 | 確認 | Plazi、国立環境研究所「O.F. Muller, 1773…or 1786」（年に異説あり） |
| S37 | 同 | 繊毛虫門 コルポダ綱 コルポダ目 コルポダ科 | 確認 | Plazi「Class Colpodea Order Colpodida Family Colpodidae」 |
| S38 | 同 | 長さ40〜110µm、60〜70×40〜50µm | 確認 | 国立環境研究所、Plazi |
| S39 | 同 | 体は平たく硬い、無色 | 確認 | Plazi「colorless, rigid」、国立環境研究所「dorso-ventrally flatten[ed]」 |
| S40 | 同 | 繊毛の列 約33〜35、刻み目8〜10 | 確認 | Plazi「33–35 somatic kineties」「Keel with 9–10 notches」、国立環境研究所「Anterior keel with 8-10 indentations; 29-34 ciliary grooves」 |
| S41 | 同 | 収縮胞は後ろ寄りに1つ、大核1つ | 確認 | Plazi「Contractile vacuole slightly ahead of posterior end」「One macronucleus」 |
| S42 | 同 | らせんを描いて泳ぐ | 確認 | Plazi「swimming in a spiral path」 |
| S43 | 同 | C. steinii で窒素とリンの排出 | 確認 | Crossref：Darbyshire 1994 の題名 |
| S44 | 同 | シストは乾燥・高温・凍結に耐える | 確認 | Funadani 2013「resistant to drying and to high or low temperatures」（「凍結」は「low temperatures」の言い換え） |
| S45 | 同 | 脱出は植物の抽出液で起こる | 確認 | 同上 |
| S46 | 同 | 約30分で収縮胞が動き、さらに約90分で泳ぎ出す | 確認 | 同「began at 30 min in the earliest case」、図の時刻「0…88.9…95.5 min after the contractile vacuole began to pulsate」 |
| S47 | 同 | 高知県の土の株（Nag-1） | 確認 | Sogame 2013「Colpoda cucullus (Nag-1 strain) collected from the soil surface in Kochi Prefecture」 |
| S48 | 同 | 世界各地に分布 | 確認 | Plazi「Distribution. North America, Europe, Japan, India, New Zealand, Australia, Antarctic, Korea」 |
| S49 | トウキョウチョウメイムシ | Sugiura, Matsumoto & Kunieda, 2022 | 確認 | Zootaxa 要旨、Plazi |
| S50 | 同 | 真クマムシ綱 近爪目 チョウメイムシ科 | 弱い確認 | 学名は Plazi。和名は日本語版 Wikipedia「近爪目（ヨリヅメ目）」、J33 の資料 |
| S51 | 同 | 393〜711µm | 確認 | Plazi |
| S52 | 同 | 平均540µm、約7倍 | 未確認 | 表を開けず（2-3 の I） |
| S53 | 同 | 卵 58〜90µm（突起込み82〜112µm） | 確認 | Plazi「58.1–90.1 μm」「81.7–112.1 μm」 |
| S54 | 同 | 表面はなめらか、模様・穴・粒なし | 確認 | Plazi「Smooth body cuticle without pores, sculpturing or granulation」 |
| S55 | 同 | 成体は白っぽい、子どもは透明、眼はない | 確認 | Plazi「whitish under dark-field illumination, the juvenile transparent…Eyes absent in live animals」 |
| S56 | 同 | Y字形の爪 | 確認 | Plazi「Claws of the hufelandi type (Y-shaped)」 |
| S57 | 同 | 爪が2本ずつ | 未確認 | 2-3 の P |
| S58 | 同 | 口は前端の少し下、口針と咽頭 | 確認 | Plazi「Mouth anteroventral…ten peribuccal lamellae」 |
| S59 | 同 | 歩く速さは別種で毎秒約160µm、体の約半分 | 確認 | Nirody 2021「163.0 ± 49.9 μm/s…0.48 ± 0.11 body lengths per」 |
| S60 | 同 | 樽に縮んで乾眠、水で復活 | 確認 | Hara 2021 |
| S61 | 同 | ゆっくり乾いた個体は1時間以内に動き出すものが多い、24時間後に6割以上 | 確認 | Hara 2021「proportion of active individuals after 1 h rehydration positively correlated with the duration」「more than 60%」。「多い」の具体的な割合は図にあり未読 |
| S62 | 同 | 発見場所は都市の寺の墓地の竹の落ち葉（西東京市） | 確認 | Plazi の Type locality |
| S63 | 同 | 説明文「東京の竹林の落ち葉」 | 未確認 | 2-3 の H |
| S64 | 同 | オニクマムシは主にコケにすむ肉食性 | 弱い確認 | 2-3 の M |
| S65 | 団粒 | 0.25mmを境にミクロ／マクロ | 確認 | Tisdall & Oades 要旨「> 250 μm」、Totsche 要旨 |
| S66 | 同 | 入れ子の各段（<2µm→2〜20→20〜250→>250） | 弱い確認 | 英語版 Wikipedia "Soil aggregate stability"「mesoaggregates (20-250 μm)…microaggregates (2-20 μm)」（呼び名は台帳と少し違う） |
| S67 | 同 | スレーキング、ミクロ団粒は何十年も残る | 確認 | Le Bissonnais 1996 要旨「slaking」、Totsche 要旨「survive slaking in water…persist in soils for several decades」 |
| S68 | 同 | マクロ団粒は根と菌糸、ミクロ団粒は分解されにくい有機物や金属イオン | 確認 | Tisdall & Oades 要旨 |
| S69 | 水の膜 | 10〜20nm、でこぼこの面では10倍以上 | 確認 | Tecon & Or「at least an order of magnitude thicker」 |
| S70 | 同 | −30kPa で半径最大約0.8µm | 確認 | 同「for α = 30° and matric potential of –30 kPa…R = 0.81 micron」（すき間の角度30度の場合） |
| S71 | 砂粒 | 粗砂2〜0.2mm、細砂0.2〜0.02mm | 弱い確認 | J48 と同じ |
| S72 | 同 | 石英は無色〜白、透明、貝殻状の割れ口 | 弱い確認 | 英語版 Wikipedia "Quartz"「Colorless…Conchoidal…Transparent to nearly opaque」 |
| S73 | 同 | 関東ロームは輝石50%以上 | 未確認 | 2-3 の S |
| S74 | 粘土鉱物 | 2µm未満（分野により4µm未満）、層状ケイ酸塩 | 弱い確認 | 英語版 Wikipedia "Clay mineral"「less than 4 micrometers」「sheet silicate」 |
| S75 | 同 | アロフェンが主体（立川ロームで50%超） | 未確認 | 2-3 の S。アロフェンが火山灰に多いことは長野県 PDF で確認 |
| S76 | 腐植 | 黒い色は春先の土を温めやすくする | 弱い確認 | 英語版 Wikipedia "Humus"「helps to warm cold soils in spring」 |
| S77 | 同 | 黒ボク土の腐植はススキなどイネ科の草に由来 | 確認 | 長野県 PDF「腐植はススキ等のイネ科草本に由来する」 |

### 3-3. `Docs/REFERENCE/species/*.md`（3Dモデルを決める数値の抜き取り）

| ID | ファイル | 数値・記述 | 判定 | 出所と該当箇所 |
|---|---|---|---|---|
| R01 | bacillus-subtilis.md | 細胞 2〜4µm × 0.7〜0.8µm | 確認 | BOSO-Micro |
| R02 | 同 | 芽胞 約1.85µm × 約0.71µm（乾燥、202個） | 確認 | Plomp 2005 表1「202 713 … 1.85」 |
| R03 | 同 | 鞭毛は側面全体、付け根約20、格子に近い並び | 確認 | Mukherjee & Kearns 2014「grid-like organization」、Guttenplan 2013「basal bodies occupy a grid…discouraged at the poles」「26 +/− 6」 |
| R04 | 同 | 鞭毛 長さ7.5µm、本数約12、1巻き約2.2µm | 確認 | BOSO-Micro「N ≈ 12, L = 7.5, λ=2.186」 |
| R05 | 同 | 待ち時間63±56分、変化3〜4分、最初の分裂まで254±34分、分裂62分 | 確認 | Pandey 2013 表「63±56…3.5±0.9…254±34…62±14」 |
| R06 | 同 | 中身の体積が1.5〜2倍 | 確認 | Setlow 2014「spore core increases 1.5- to 2-fold」 |
| R07 | 同 | 炭疽菌の芽胞1.26〜1.67µm（Carrera） | 未確認 | 題名のみ |
| R08 | pseudomonas-fluorescens.md | 3.1±0.8 × 0.9±0.1µm、鞭毛1.5±1.1本、8.4±1.3µm、2.5巻き、1.76µm、0.39µm | 確認 | BOSO-Micro「nw = 2.5, λ = 1.76, h = 0.39」 |
| R09 | 同 | 右巻き、1本（monotrichous） | 確認 | Ping 2013 要旨 |
| R10 | 同 | 鞭毛は片方の端だけ | 弱い確認 | J19 と同じ |
| R11 | 同 | Pf-5株は複数の極鞭毛、芽胞なし | 未確認 | BacMap に接続できず |
| R12 | 同 | 毎秒77.6µm（最大102）、回転2.4 | 確認 | BOSO-Micro「77.6 (max 102)…Ω = 2.4」（単位は仕様書どおり未確認） |
| R13 | 同 | −0.5kPa で毎時521µm、−2.0kPa で14µm | 確認 | Dechesne 2010 本文（取得ツールの要約で確認）「521 μm/h…(−0.5 kPa)」「14 μm/h at −2.0 kPa」 |
| R14 | colpoda.md | 60〜70×40〜50µm、染色標本60〜78×43〜53µm | 確認 | Plazi。仕様書の「平均63.8（60〜68）」は表の値で未読 |
| R15 | 同 | 繊毛の列33〜35、刻み目9〜10（8〜10） | 確認 | Plazi、国立環境研究所（2-3 の Q） |
| R16 | 同 | 北米の個体群 平均70.4µm、36.8列 | 未確認 | 表を開けず |
| R17 | 同 | 大核11.6×10.8µm、小核2.5×2.0µm、放出体1×0.5µm | 確認 | Plazi |
| R18 | 同 | 繊毛は多くが2本ずつ対 | 確認 | 国立環境研究所「cilia mostly paired」 |
| R19 | 同 | コルポダ sp. の繊毛10.7µm（推定） | 確認 | BOSO-Micro「Colpoda sp.…ℓ = 10.7?」 |
| R20 | 同 | 脱出の順番と時間（30分→約30分→約50分→5〜7分、合計約95分） | 確認 | Funadani 2013「stopped approximately 30 min after it began to pulsate」、時刻 44→88.9→95.5分 |
| R21 | 同 | 殻はふたが開くのでなく破れる | 確認 | 同「ruptures the outermost cyst wall (ectocyst) due to inner pressure」 |
| R22 | tardigrade.md | 体長393〜711µm | 確認 | Plazi |
| R23 | 同 | 平均540、標準偏差75、ホロタイプ485 | 未確認 | 表を開けず |
| R24 | 同 | 口の管 40.0〜58.4µm | 確認 | Plazi「40–58.4 μm in the new species」 |
| R25 | 同 | 爪の高さ、口の管の太さ | 未確認 | 表を開けず |
| R26 | 同 | 眼はない | 確認 | Plazi「Eyes absent in live animals」 |
| R27 | 同 | 脚4対、体節（頭1＋胴4） | 弱い確認 | 英語版 Wikipedia "Tardigrade" |
| R28 | 同 | 爪：hufelandi 型、Y字、補助のとげ2つ、なめらかな半月形の台 | 確認 | Plazi「two distinct accessory points…Lunules smooth」 |
| R29 | 同 | 爪は脚1本に2本 | 未確認 | 2-3 の P |
| R30 | 同 | 脚I〜IIIの内側のこぶ、脚IVの内側の粒 | 確認 | Plazi、Zootaxa 要旨「cuticular bulge on the inner side of legs I–III, and granulation on the inner side of legs IV」 |
| R31 | 同 | 口のまわりに10枚のひだ、硬い部品3つ＋小1つ | 確認 | Plazi「ten peribuccal lamellae」「third macroplacoid…Microplacoid present」 |
| R32 | 同 | 卵：突起は円すい形、卵黄は黄色、ばらばらに産む | 確認 | Plazi「Eggs laid freely, yellow yolk…transparent conical processes」 |
| R33 | 同 | 歩く速さ163±50、0.48±0.11、やわらかい足場で91 | 確認 | Nirody 2021「160.5 ± 57.8…on the 50-kPa…vs. 91.0 ± 32.0 μm/s on the 10-kPa」 |
| R34 | 同 | 磨いたガラスではほとんど歩けない | 確認 | 同「considerable difficulty…on standard, polished glass slides」 |
| R35 | 同 | 別種で体積87±5%減 | 確認 | Halberg 2013「87 ± 5 % (n=17)」 |
| R36 | 同 | トレハロースが2日で平均24倍 | 確認 | Hara 2021「increased 24 times on average」 |
| R37 | 同 | 9〜11日でふ化、約11日で成熟 | 未確認 | 2-3 の N |
| R38 | trifolium-repens.md | 種子 約1.5mm、長さと幅がほぼ同じ、胚が種子を満たす | 確認 | USDA 314「embryos fill the entire cavity of the seed and there is no visible endosperm」 |
| R39 | 同 | へそ・幼根の張り出し（非対称な形） | 確認 | 同「tip of the thick radicle is strongly divergent」「hilum between the two lobes」 |
| R40 | 同 | 硬実、30年以上、適温10〜20℃、高温で発芽しにくい | 確認 | 同「remain viable in the soil for 30 years or longer」「50° to 68° F」「High temperatures inhibit germination」 |
| R41 | 同 | 子葉：長だ円形、毛なし、柄あり | 確認 | UC IPM「small, hairless, oval to oblong, and stalked」 |
| R42 | 同 | 子葉の寸法3〜5×2〜2.5mm、最初の本葉5〜7mm | 未確認 | 写真の目測（仕様書も明記） |
| R43 | 同 | 最初の本葉は単葉、丸〜卵形、幅が広いことも | 確認 | UC IPM「simple, round to oval, often broader than long」 |
| R44 | 同 | ほふく茎は6〜8週間後 | 確認 | USDA 314「within 6 to 8 weeks into stolons」 |
| R45 | 同 | 20℃で約6.5日、農研機構の硬実の記述 | 未確認 | 2-3 の T |

## 4. 「よくできた話」として特に疑って調べた点

- **「江戸時代に、オランダからの献上品の詰め物として来た」**：国立環境研究所のデータベースに同じ内容がある（1846年）。確認。
- **「芽胞は数分で目を覚ます」**：総説の要旨どおり。ただし、待ち時間は芽胞ごとに大きく違う（平均は約1時間、長いものは1日以上）。「早いものは」を足すことを勧める。
- **「東京の竹林」**：竹の落ち葉は確か。場所は寺の墓地で、「竹林」は資料にない。
- **「水が戻ると」目覚める（コルポダ）**：実験では植物の成分が引き金。枯草菌のカードは「水が養分を運んでくると」と正しく書いているので、そろえるのがよい。
- **クマムシの眼**：本種の記載文に「生きた個体に眼はない」と明記。確認。
- **「蛍光性」の細菌が光る**：台帳は「光らせない」と正しく書いている。カードにも光る記述はない。
- **水の膜 10〜20 nm**：総説の本文どおり（ほどよく湿った土の、なめらかな鉱物の面での値）。

---

## 追加：アーバスキュラー菌根菌（2026-11-28）

- 確認日：2026-11-28
- 確認者：制作に関わっていない独立のサブエージェント（この節を書き足した以外、ファイルは変更していない）
- 対象：`Docs/SPECIES.md` の「アーバスキュラー菌根菌（リゾファガス・イレギュラリス）」の節と、採用・差し替えの一覧の行／`src/data/species/rhizophagus-irregularis.json`／`src/data/asks.json`・`meet.json`・`photos.json` の `rhizophagus-irregularis`／`src/data/hypha.json` の `_comment`
- 方法：`Docs/REFERENCE/am-fungus.md` は読んだが、印（○△✕）は信用せず、資料を自分で取り直した。PMC の画面は機械判定で開けなかったため、Europe PMC の全文 XML（Richter 2024 = PMC10964749、Oyarte Galvez 2025 = PMC11882455、He 2024 = PMC11520417、Klein 2024 = PMC11524933）で本文・図の説明・ライセンスを読んだ。Nature の補足動画 9（MOESM11）は Springer のサーバーから取得し、5.00 秒のコマをゲーム内の `public/photos/amf-v.*` と見比べた。Richter 2024 の Fig. 6 の画像も取得し、`amf-2.webp` と見比べた。

### 資料を開けたか

| 資料 | 結果 |
|---|---|
| INVAM *R. irregularis* の記載 https://invam.ku.edu/irregularis | 開けた（取得ツールの要約。数値は要約で確認） |
| INVAM 胞子の取り出し https://invam.ku.edu/spore-extraction ／ 根の染色 https://invam.ku.edu/staining-roots | 開けた（取得ツールの要約） |
| Richter et al. 2024 Lab Chip（PMC10964749） | Europe PMC の全文 XML で本文・図の説明・ライセンスを読んだ。Fig. 6 の画像を取得。補足資料（ESI の方法、動画）は**開けなかった** |
| Oyarte Galvez et al. 2025 Nature（PMC11882455） | Europe PMC の全文 XML で本文・補足動画の説明・ライセンスを読んだ。補足動画 9 の実物を取得 |
| He et al. 2024 ISME J（PMC11520417） | Europe PMC の全文 XML |
| Klein et al. 2024 Front. Microbiol.（PMC11524933） | Europe PMC の全文 XML |
| Yoneyama et al. 2007 Planta 225:1031、Bago et al. 2002 Plant Physiol、Savary et al. 2018 ISME J | 要旨（Europe PMC／Crossref） |
| Luginbuehl et al. 2017 Science 356:1175、Kakouridis et al. 2022 New Phytol 236:210、Stockinger et al. 2009 New Phytol 183:1176 | 書誌（Crossref）と検索結果の要約のみ |
| GBIF Backbone（分類と命名者） https://api.gbif.org/v1/species/match?name=Rhizophagus%20irregularis | 開けた |
| Index Fungorum | **開けなかった**（403） |
| 齋藤 2019 日本草地学会誌 64:276 | PDF は取得できたが、日本語の文字を取り出せず**本文を読めなかった** |
| Jolicoeur et al. 1998（PMC35034） | Europe PMC に全文がなく**開けなかった** |

### 集計

| 判定 | 件数 |
|---|---|
| 確認 | 35 |
| 弱い確認 | 12（うち AM21・AM26・AM40・AM48・AM50 は誤解を招くので、下の「直す文の案」AM-A〜E を出した） |
| 未確認 | 3 |
| 誤り | 0 |

（「主張ごとの判定」の AM01〜AM50 の 50 件を数えた。）

全体の評価：**数値・図・動画の出所に作り話や取り違えは見つからなかった。** 写真と動画は、書かれた論文・図・番号のとおりのもので、ライセンスも CC BY 3.0（Richter 2024）／CC BY 4.0（Oyarte Galvez 2025）で正しい。直すべき点は、(1)「糖をもらう」だけでは今の理解と合わない（脂肪酸も受け取る）、(2) 動画の説明「根とつながる前の菌糸」は、実際は「根なしで脂肪酸（ミリスチン酸）を与えて育てた菌糸の網」、(3) 流れの速さ 2〜10 µm/秒は「根とつながった網」で測った値、(4)「根を薄く切って染める」は実際の手順（根を透明にして、切った根の断片ごと染める）と違う、(5) カードの分類の行に「グロムス目」が抜けている、の5点。

### 直す文の案

| # | ファイル・項目 | 今の文 | 判定 | 理由 | 直す文の案 |
|---|---|---|---|---|---|
| AM-A | `rhizophagus-irregularis.json` intro ／ SPECIES.md「初登場時の説明文」 | 「根から糖をもらうかわりに」 | 弱い確認（誤解を招く） | 本種は脂肪酸を自分で作れず、宿主の植物が作った脂肪酸（脂質）を受け取る（Luginbuehl 2017 Science「*R. irregularis* is a fatty acid auxotroph… fatty acids synthesized in the host plant are transferred to the fungus」）。今は「糖と脂質の両方」が定説で、「糖だけ」と読める書き方は古い理解。SPECIES.md の「土の中での働き」は「炭素（糖や脂肪酸のもと）」と正しく書いており、説明文と食い違う。 | 「植物の根とつながると、根から糖やあぶら（脂肪酸）をもらうかわりに、根の届かない所の水やリンを運びます。」 |
| AM-B | `rhizophagus-irregularis.json` role | 「根から糖をもらい、かわりに、」 | 同上 | AM-A と同じ。 | 「根から糖やあぶら（脂肪酸）をもらい、かわりに、」 |
| AM-C | `photos.json` 1枚目（動画）caption | 「根とつながる前の菌糸の中の流れ。」 | 弱い確認（誤解を招く） | 補足動画 9 の説明は「flow in hyphae of *R. irregularis* in the absence of host root with carbon supplied as myristate」（Extended Data Fig. 10f、A5 株）。根を持たない皿で、脂肪酸（ミリスチン酸）をえさに育てた菌糸の網で、発芽したばかりの「根とつながる前の菌糸」そのものではない。また本文は、この条件では流れが「generally less active」だったと書いている。 | 「根のない皿で、あぶら（ミリスチン酸）をえさにして育てた菌糸の中の流れ。細かい粒が、両方向に流れている（目盛り 0.01 mm）」 |
| AM-D | `asks.json` a ／ カード motion | 「速さは 1 秒に 0.002〜0.01 mm ほどです。」／「（1 秒に 0.002〜0.01 mm ほど）」 | 弱い確認 | 2〜10 µm/秒は、根とつながった網での値（Oyarte Galvez 2025「speeds between 2 and 5 μm s−1 in 43 videos… between 5 and 10 μm s−1 in 26 videos」、He 2024「6.01 μm·s−1 without rhizobia」も根とつながった網）。根とつながる前の菌糸で測った値は見つからなかった。カードの場面は根とつながる前の菌糸なので、出所を添えるのが正確。 | 「速さは、根とつながった菌糸で測ると、1 秒に 0.002〜0.01 mm ほどです。」（motion は「（根とつながった菌糸で 1 秒に 0.002〜0.01 mm ほど）」） |
| AM-E | `meet.json` | 「根とつながった菌糸は、根を薄く切って染めると、根の中に見えます」 | 弱い確認（手順が違う） | INVAM の手順は、細い根を熱い 10% 水酸化カリウムで透明にし（中身を抜き）、酸で処理してから、切った根の断片ごと青い色素（direct blue など）で染める。薄く切る（切片を作る）手順は書かれていない。 | 「根とつながった菌糸は、根を薬で透明にしてから染めると、根の中に見えます（青い色は染めた色で、本当の色ではありません）。」 |
| AM-F | `rhizophagus-irregularis.json` taxon | 「菌類 グロムス菌門 グロムス科 リゾファガス属」 | 確認（抜けあり） | GBIF：Fungi／Glomeromycota／Glomeromycetes／Glomerales／Glomeraceae／*Rhizophagus*。SPECIES.md は「グロムス目」まで書いているのに、カードでは抜けている。誤りではないが台帳とそろえるべき。 | 「菌類 グロムス菌門 グロムス目 グロムス科 リゾファガス属」 |

### 言い換えを勧めるもの（誤りではない）

| # | ファイル・項目 | 今の文 | 判定 | 理由 | 文の案 |
|---|---|---|---|---|---|
| AM-G | カード sizeCompare | 「菌糸は、その 10 分の 1 くらい」 | 弱い確認（計算） | 菌糸 2〜10 µm ÷ 胞子 約 100 µm ＝ 1/10〜1/50。ゲームの主な菌糸 8 µm なら約 1/11 で合うが、細い枝（約 2 µm）は 1/50。 | 「菌糸は、その 10 分の 1 より細い」 |
| AM-H | `photos.json` 3枚目 caption | 「（26 時間後、目盛り 0.1 mm）」 | 確認（言葉を足すとよい） | Fig. 6 の説明「Timepoint 0 h was defined as the point of spore germination」。26 時間は「発芽してから」。画像はこの図の上段（26h）の、障害物の箱の手前までを切り抜いたもの。 | 「（発芽から 26 時間後、目盛り 0.1 mm）」 |
| AM-I | `photos.json` credit（3件とも） | 「Richter et al. 2024, Lab on a Chip / CC BY 3.0」など | 確認（表示を足すとよい） | ライセンスは正しい。ただし CC BY は「変更したことを示す」ことを求める（Oyarte Galvez 2025 のライセンス文「indicate if changes were made」）。写真は図の一部を切り抜き、動画は 30 秒を 16 秒に短くしている。 | 末尾に「（一部を切り抜き）」「（一部を切り出し）」を足す。例：「Richter et al. 2024, Lab on a Chip, Fig. 2a（一部を切り抜き）/ CC BY 3.0」 |
| AM-J | `photos.json` 2枚目 parts「胞子の柄（付着菌糸）」 | — | 弱い確認 | Fig. 2a の白い矢印は「germination site（発芽した場所）」で、胞子から矢印までのまっすぐな部分から新しい菌糸が伸びている。Fig. 3 の説明は、発芽の場所の多くが「cut ends of hyphal remnants（前の菌糸の切れ端）」だと書いている。この部分が付着菌糸か、前の菌糸の残りかは図の説明からは決められない。 | 「胞子の柄（付着菌糸）」→「胞子についた古い菌糸」でもよい。今のままでも大きな誤りではない。 |

### 主張ごとの判定

| ID | ファイル・項目 | 主張 | 判定 | 出所と該当箇所 |
|---|---|---|---|---|
| AM01 | SPECIES.md 学名 | *Rhizophagus irregularis* (Błaszk., Wubet, Renker & Buscot) C. Walker & A. Schüßler | 確認 | GBIF「Rhizophagus irregularis (Błaszk., Wubet, Renker & Buscot) C.Walker & A.Schüßler… ACCEPTED」。異名に *Glomus irregulare*、*Rhizoglomus irregulare*（Sieverding ら 2014 の属名）。*Rhizoglomus* を使う研究者もいることは注記してよい |
| AM02 | 同 | 旧名 *Glomus intraradices* として研究されてきた株を含む | 確認 | Stockinger, Walker & Schüßler 2009 New Phytol 183:1176「'Glomus intraradices DAOM197198'… is not Glomus intraradices」（題名。DAOM197198 は *G. irregulare* の系統） |
| AM03 | SPECIES.md 分類／カード taxon | 菌類 グロムス菌門 グロムス目 グロムス科 リゾファガス属 | 確認（注記つき） | GBIF「Fungi Glomeromycota Glomeromycetes Glomerales Glomeraceae」。Wijayawardene ら 2024（Fungal Diversity の分類体系）、Tedersoo ら 2024（MycoKeys）も Glomeromycota を門として扱う。一方 Spatafora ら 2016 はケカビ門（Mucoromycota）の中のグロムス亜門（Glomeromycotina）とした。どちらも使われていて「今は誤り」とは言えない。門の扱いに議論があることを台帳に一言書くとよい。カードは「グロムス目」が抜けている（AM-F） |
| AM04 | SPECIES.md 大きさ | 胞子 70〜165 µm（INVAM） | 確認 | INVAM「About 70 to 165 µm」 |
| AM05 | 同 | ほかの資料で 40〜140 µm | 弱い確認 | 英語版 Wikipedia のみ（台帳どおり二次資料） |
| AM06 | 同 | 付着菌糸 7.4〜19 µm（平均 11.2） | 確認 | INVAM「7.4 to 19 µm (mean 11.2 µm)」 |
| AM07 | 同 | 根に入る前の菌糸 2〜12 µm（Richter 2024） | 確認 | Richter 2024「asymbiotic hyphae (Ø = 2–12 μm; measured, Fig. S2)」 |
| AM08 | 同 | 発芽管 約 3 µm（Jolicoeur 1998） | 未確認 | 本文を開けなかった |
| AM09 | 同・カード look | 胞子は球形〜ほぼ球形、色はほぼ無色〜黄褐色、L3 が淡黄〜黄褐色、壁は3層 | 確認 | INVAM「Almost hyaline… to yellow brown」「Globose, subglobose, ovoid, or oblong」、L1・L2・L3 |
| AM10 | カード look | 「淡い黄色〜黄褐色の、丸い胞子」 | 確認 | INVAM（L3 の色）。ほぼ無色のものもあるが、カードの言い方で問題ない |
| AM11 | カード look | 「厚い壁」 | 弱い確認 | INVAM の壁の厚さ（L1 0.5〜1.5、L2 1.0〜4.9、L3 2.0〜5.5 µm）。胞子の大きさに比べて「厚い」と言えるかは見方による |
| AM12 | カード look／photos caption | 胞子の中に油の粒がぎっしり | 弱い確認 | Bago 2002 要旨「the main form of carbon stored by the mycobiont at all stages of its life cycle is triacylglycerol」。写真の粒が全部油かは確かめていない（caption の「油の粒など」は適切） |
| AM13 | カード look | 胞子の柄から菌糸が伸びる | 確認 | INVAM「A germ tube emerges from the lumen of the subtending hypha」 |
| AM14 | カード look | 菌糸は無色で透明に近く、ゆるく波打つ | 確認 | Richter 2024 Fig. 2・Fig. 6 の画像（目視）、「phase-bright hyphae」 |
| AM15 | カード look／SPECIES.md | 管には仕切りがない | 確認 | Oyarte Galvez 2025「their networks are composed of one continuous cytoplasm」 |
| AM16 | SPECIES.md | 生きた菌糸は位相差で明るく、中身の抜けた菌糸は暗い | 確認 | Richter 2024「“normal” phase-bright hyphae and “empty” phase-dark hyphae」 |
| AM17 | SPECIES.md | 青い菌糸は染色の色 | 確認 | INVAM の記載「stain darkly with trypan blue」、INVAM 根の染色の手順 |
| AM18 | カード motion／SPECIES.md | 横から枝を出す（先が二つに割れる分枝はない） | 確認 | Richter 2024「Several instances of lateral branching were observed… though no true apical branching was found」 |
| AM19 | カード motion／asks | 細胞質が両方向に同時に流れ、ときどき向きが変わる | 確認 | Oyarte Galvez 2025「simultaneous antiparallel streams of particles… abrupt direction switching」、根なしでも「similarly rich」 |
| AM20 | 同 | 流れるものは核や油の粒など | 弱い確認 | Bago 2002 要旨「lipid bodies moving in both directions along hyphae」（根とつながった *G. intraradices*）。Oyarte Galvez 2025 は粒の正体を区別していない（「any organelle or other biological object」）。核が流れることは一般的な記述として妥当 |
| AM21 | 同 | 速さ 2〜10 µm/秒 | 弱い確認 | AM-D。根とつながった網での値 |
| AM22 | SPECIES.md | まれに速い流れ | 確認 | Oyarte Galvez 2025「transiently up to 20 μm s−1… between 50 and 120 μm s−1」 |
| AM23 | SPECIES.md | 染色なしの明視野で記録 | 確認 | Oyarte Galvez 2025「label-free imaging using bright-field microscopy」 |
| AM24 | カード motion／SPECIES.md | 根が見つからないと中身を引き上げ、空の部分を仕切りで切り離す。本種では伸び直すことがある | 確認 | Richter 2024 Fig. 6・7「reversible cytoplasmic retraction」「up to 8 septa formed in a single retraction process and between 1 and 2 septa breached」 |
| AM25 | カード role／intro | 根の中に入りこんでつながる | 確認 | INVAM（根の中の樹枝状体・菌糸・胞子） |
| AM26 | カード role／intro | 根から糖をもらう | 弱い確認（誤解を招く） | AM-A |
| AM27 | 同 | 菌糸で集めたリンを根へ渡す | 弱い確認 | 菌根菌の一般的な働き（教科書的事実）。今回、一次資料の本文は開いていない |
| AM28 | 同 | 水を根へ渡す | 確認（仲間で） | Kakouridis 2022 New Phytol「direct evidence of water transport by arbuscular mycorrhizal fungi to host plants」（*R. intraradices* と表記、要約で確認）。量は大きくない、と添えるとより正確 |
| AM29 | SPECIES.md | 発芽管が出るまで 2〜7 日（25℃） | 確認 | Klein 2024「C2 germination started at 2–4 days」「A5 first germinated between day 4 and 7」「incubated… at 25°C in the dark」 |
| AM30 | カード relations／SPECIES.md | クローバーのなかまの根はストリゴラクトンを出す（アカツメクサで確認、シロツメクサでは未確認） | 確認 | Yoneyama 2007 Planta 225:1031 要旨「in red clover… promotes the release of a strigolactone, orobanchol」。シロツメクサでの報告は検索で見つからず、「未確認」の書き方は正しい |
| AM31 | カード relations | 「菌根菌を呼ぶ合図の物質」 | 確認（言い換えの範囲） | 同要旨「the signal for mycorrhizal symbionts」。実際の働きは枝分かれと活動をうながすことで、「呼ぶ」は子ども向けの言い換えとして許せる |
| AM32 | カード relations／SPECIES.md | 細菌は菌糸を道にして移動する（本種で根粒菌の移動、He 2024） | 確認 | He 2024 要旨「*Rhizophagus irregularis* helps *Shinorhizobium meliloti* to migrate towards the legume *Medicago truncatula*, triggering nodulation」 |
| AM33 | SPECIES.md | Buffi 2025 の約 2 µm/秒・約 24 µm/秒 | 未確認 | 今回は開いていない（台帳は別の菌糸の上の値と明記しており、書き方は適切） |
| AM34 | SPECIES.md | 世界中の土に広く分布（Savary 2018） | 確認 | Savary 2018 要旨「widely dispersed AMF genotypes at an intercontinental scale」 |
| AM35 | SPECIES.md・一覧の行 | 日本の草地はグロムス科が多い（齋藤 2019） | 未確認 | PDF の文字を取り出せなかった |
| AM36 | SPECIES.md・一覧の行 | 日本の草地で本種そのものの記録は未確認 | 確認（書き方） | 「見つからなかった」ことの確認なので、台帳の書き方（未確認と明記）で適切 |
| AM37 | 一覧の行 | 発芽と菌糸の動きの資料が最も多い種 | 弱い確認 | Richter 2024、Oyarte Galvez 2025、Klein 2024、Tominaga 2024 など、本種の資料は確かに多い。「最も」は比べていないので判断できない。「とても多い」が安全 |
| AM38 | meet | 土を水でかきまぜ、目の細かい網（約 0.05 mm）でこす | 確認 | INVAM 胞子の取り出し：下のふるいの目は「38, 45, or 53 µm」 |
| AM39 | meet | 黄色っぽい丸い粒が見つかる | 確認 | INVAM の色（ほぼ無色〜黄褐色）。ほかの種では赤褐色・黒もある |
| AM40 | meet | 根を薄く切って染める | 弱い確認（手順が違う） | AM-E |
| AM41 | photos 2枚目（amf-1） | 0・6・12 時間、目盛り 0.1 mm、本種 | 確認 | Richter 2024 Fig. 2a「*Rhizophagus irregularis* MUCL 41833」「Scale bars: 100 μm」。画像の左の 0h・6h・12h の表示を目視で確認。白い矢印は発芽した場所 |
| AM42 | photos 2枚目 method | 位相差顕微鏡 | 弱い確認 | 図の説明に方式は書かれていない。方法は補足資料（開けず）。本文は同じ装置の画像を「phase contrast」「phase-bright」と表現しており、見た目（明るい縁どり）も位相差に合う |
| AM43 | photos 3枚目（amf-2） | 1本の菌糸がゆるく波打って伸びる、26 時間後、目盛り 0.1 mm | 確認 | Richter 2024 Fig. 6 上段（26h、MUCL 41833、「Scale bars: 100 μm」「Timepoint 0 h was defined as the point of spore germination」）。取得した図と目視で一致 |
| AM44 | photos credit | Richter 2024 は CC BY 3.0 | 確認 | 全文 XML「licensed under a Creative Commons Attribution 3.0 Unported Licence」 |
| AM45 | photos 1枚目（amf-v） | Oyarte Galvez 2025 の補足動画 9 | 確認 | 全文 XML の補足資料一覧で MOESM11_ESM.mp4 ＝ Supplementary Video 9。取得した動画の 5.00 秒のコマが `amf-v.webp` と一致 |
| AM46 | photos credit | Oyarte Galvez 2025 は CC BY 4.0 | 確認 | 全文 XML「licensed under a Creative Commons Attribution 4.0 International License」 |
| AM47 | photos 1枚目 | 染色なし、明視野、目盛り 0.01 mm、細かい粒が両方向に流れる | 確認 | 動画内の目盛り「10μm」を目視。Extended Data Fig. 10f「shows bidirectional movement」、本文「label-free… bright-field」 |
| AM48 | photos 1枚目 | 「根とつながる前の菌糸」 | 弱い確認（誤解を招く） | AM-C |
| AM49 | hypha.json | 主な菌糸 8 µm、細い枝 2.4 µm、胞子 90 µm（r 0.4・branchR 0.12・spore 4.5 は半径で、単位 10 µm と合う） | 確認（計算） | 2〜12 µm（Richter 2024）、70〜165 µm（INVAM）の範囲内。細い枝の「約 2 µm」は総説の引用で △ のまま |
| AM50 | hypha.json | 中の流れ 2〜10 µm/秒 ○ | 弱い確認 | AM-D と同じ（根とつながった網の値。○ は「根とつながった網で」と書き添えるべき） |

### 参照した主な URL

- INVAM *R. irregularis*：https://invam.ku.edu/irregularis
- INVAM 胞子の取り出し：https://invam.ku.edu/spore-extraction ／ 根の染色：https://invam.ku.edu/staining-roots
- Richter et al. 2024：https://pmc.ncbi.nlm.nih.gov/articles/PMC10964749/ （全文 XML：https://www.ebi.ac.uk/europepmc/webservices/rest/PMC10964749/fullTextXML）
- Oyarte Galvez et al. 2025：https://doi.org/10.1038/s41586-025-08614-x （全文 XML：https://www.ebi.ac.uk/europepmc/webservices/rest/PMC11882455/fullTextXML、補足動画 9：https://static-content.springer.com/esm/art%3A10.1038%2Fs41586-025-08614-x/MediaObjects/41586_2025_8614_MOESM11_ESM.mp4）
- He et al. 2024：https://pmc.ncbi.nlm.nih.gov/articles/PMC11520417/
- Klein et al. 2024：https://doi.org/10.3389/fmicb.2024.1470469
- Luginbuehl et al. 2017：https://doi.org/10.1126/science.aan0081
- Bago et al. 2002：https://doi.org/10.1104/pp.010466
- Kakouridis et al. 2022：https://doi.org/10.1111/nph.18281
- Yoneyama et al. 2007：https://doi.org/10.1007/s00425-006-0410-1
- Savary et al. 2018：https://doi.org/10.1038/ismej.2017.153
- Stockinger et al. 2009：https://doi.org/10.1111/j.1469-8137.2009.02874.x
- GBIF：https://api.gbif.org/v1/species/match?name=Rhizophagus%20irregularis

## 追加：地上の生き物（ウグイス・ヒバリ・セイヨウミツバチ）（2026-11-30）

- 確認日：2026-11-30
- 確認者：制作に関わっていない独立のサブエージェント（この節を書き足した以外、ファイルは変更していない）
- 対象：`src/data/species/horornis-diphone.json`／`alauda-arvensis.json`／`apis-mellifera.json` の nameJa・sci・taxon・size・sizeCompare・intro・look・motion・role・relations。あわせて `Docs/LICENSES.md` の「録音」の節と `src/data/sounds.json` の食い違い（内部の一致だけ。ライセンスは元のページを開けたものだけ見た）
- 方法：資料のページを自分で取得して本文を読んだ。PDF は取得して文字を取り出し、本文を読んだ。開けなかったものは「開けなかった」と書いた。検索結果の要約や二次資料（Wikipedia など）でしか裏づけられなかったものは「弱い確認」とした。

### 資料を開けたか

| 資料 | 結果 |
|---|---|
| キヤノン 野鳥写真図鑑（ウグイス・ヒバリ） https://global.canon/ja/bird-branch/photo-gallery/uguisu/ ／ …/hibari/ | 開けた（取得ツールの要約。引用は本文どおり） |
| キヤノン 野鳥写真図鑑（スズメ） https://global.canon/ja/bird-branch/photo-gallery/suzume/ | 検索結果の要約のみ（「全長約14.5cm」） |
| 国土交通省 航空局 鳥種別の資料（ヒバリ） https://www.mlit.go.jp/koku/content/001728472.pdf | PDF を取得し、文字を取り出して本文を読んだ |
| 農研機構 花粉団子の DNA 解析の資料 https://www.naro.go.jp/brain/h27kakushin/keiei/result/files/keiei_2020_result-k022-y03.pdf | PDF を取得し、文字を取り出して本文を読んだ |
| 名古屋市 ミツバチの解説 https://www.city.nagoya.jp/kenkofukushi/eisei/1015269/1034848/1015298/1034489/1034408/1015369.html | 開けた |
| 科研費 17K07582 成果報告（ウグイスの谷渡り鳴き） https://kaken.nii.ac.jp/ja/report/KAKENHI-PROJECT-17K07582/17K07582seika | 開けた |
| tenki.jp「七十二候 黄鶯睍睆」 https://tenki.jp/lite/suppl/usagida/2017/02/08/20021.html | 開けた（一般向けの記事なので二次資料扱い） |
| 英語版 Wikipedia "Japanese bush warbler"、oiseaux.net "Eurasian Skylark" | 開けた（二次資料） |
| サントリー 日本の鳥百科（ウグイス 1384・ヒバリ 1481） | **開けなかった**（403）。検索結果の要約のみ（ウグイス ♂15.5cm・♀13.5cm、ヒバリ 17cm「頭には小さな冠羽」） |
| All About Birds（ウグイス）、BirdForum | **開けなかった**（403）。検索結果の要約のみ |
| 国立科学博物館 プレスリリース（谷渡り鳴き、2024） | **開けなかった**（移転）。検索結果の要約のみ |
| 吉田ら 1997（玉川大学 ミツバチ科学 18(4)）、静岡県の資料、愛知県の資料（農林水産省調べの全国値） | 検索結果の要約のみ |
| Altshuler et al. 2005 PNAS（PMC1312389） | 検索結果の要約のみ |
| 録音の元ページ：archive.org（ウグイス）、Freesound（ミツバチ） | 開けた ／ xeno-canto（ヒバリ）は**開けなかった**（機械判定で拒否） |

### 集計

| 判定 | 件数 |
|---|---|
| 確認 | 28 |
| 弱い確認 | 11（うち UG03・HB10・MB08 は下の「直す文の案」を出した） |
| 未確認 | 0 |
| 誤り | 0 |

録音の RC01〜RC07 は別に数えた：確認 5、未確認 1（RC07）、誤り 1（RC03＝RC-A、数え方）。

（下の「主張ごとの判定」の UG01〜UG15、HB01〜HB12、MB01〜MB12 の 39 件を数えた。録音の RC 行は別に数えた。）

全体の評価：**3種とも、作り話や取り違えは見つからなかった。** 「うぐいす色は実際のウグイスの色と違う」「谷渡り（ケキョケキョ…）」「ヒバリは地面に巣」「花粉を後ろ脚に団子にして運ぶ」「セイヨウミツバチがシロツメクサの花粉を集める」はどれも資料で裏づけた。直すとよいのは、(1) ウグイスの全長の上限「16 cm」が図鑑より少し大きい、(2) セイヨウミツバチの体色「茶色と黒」は、資料では「黄褐色〜黄橙色で、黒い部分がせまい」、(3) ヒバリの「一か所にとどまるように」は合うが、輪をえがくように飛ぶことも多い、(4) LICENSES.md／sounds.json の「uguisu-shiga-1.mp3 ほか 5 本」は、実際は全部で 5 本（1 本＋ほか 4 本）、の4点。

### 直す文の案

| # | ファイル・項目 | 今の文 | 判定 | 理由 | 直す文の案 |
|---|---|---|---|---|---|
| UG-A | `horornis-diphone.json` size | 「全長 約 14〜16 cm」 | 弱い確認（上限がやや大きい） | キヤノン「全長約14～15.5cm」。サントリー（検索要約）「オス 15.5cm、メス 13.5cm」。英語版 Wikipedia「typically 15.5 centimetres」。16 cm と書いた資料は見つからなかった。 | 「全長 約 14〜15.5 cm（オスのほうが大きい）」 |
| MB-A | `apis-mellifera.json` look | 「体は茶色と黒のしま模様で、」 | 弱い確認（色の言い方がずれる） | 名古屋市「体色は品種によって異なるが、黄褐色から黄橙色で、黒色部の狭いものが多い」。黒っぽいのはニホンミツバチのほう。「茶色と黒」だと、黒の多いハチに読める。 | 「体は黄色っぽい茶色と黒のしま模様で、」 |
| HB-A | `alauda-arvensis.json` motion | 「空中の一か所にとどまるように羽ばたきながら、長くさえずり続ける。」 | 弱い確認（言い換えを勧める） | RSPB のブログ「rising vertically up in the air with rapid wing beats, then hovering in mid-air」（検索要約）で、停空は合う。ただし oiseaux.net は、高く上がったあと「slow orbits over its territory」（なわばりの上をゆっくり回る）と書く。一か所だけに読めるのは少し強い。 | 「空高く上がり、羽ばたきながら一か所にとどまったり、ゆっくり輪をえがいたりして、長くさえずり続ける。」 |
| RC-A | `Docs/LICENSES.md` 録音の表／`src/data/sounds.json` items[0].file | 「uguisu-shiga-1.mp3 ほか 5 本（1・5・6・7・8）」 | 誤り（数え方） | `public/sounds/` にあるのは 1・5・6・7・8 の 5 本で、`play` の行も 5 本。「1 ほか 5 本」は全部で 6 本に読める。LICENSES.md は `scripts/licenses.py` で sounds.json から書き出すので、sounds.json を直す。 | 「sounds/uguisu-shiga-1・5・6・7・8.mp3（5 本）」 |

### 言い換えを勧めるもの・注意（誤りではない）

| # | ファイル・項目 | 内容 | 文の案 |
|---|---|---|---|
| MB-B | `apis-mellifera.json` size | 名古屋市「約13mm」、吉田ら 1997・静岡県の比較表（検索要約）「12〜14mm」。今の「12〜13」は範囲の中なので誤りではない。 | 資料にそろえるなら「働きバチの体長 約 12〜14 mm」 |
| HB-B | `alauda-arvensis.json` intro | 「日本で録られた声で、使えるものが見つからなかった」は、sounds.json の「日本で録られた、商用利用できる録音が見つからなかった」と意味が少しずれる（日本の録音はあるが、ライセンスが合わない）。また日本のヒバリは亜種 *A. a. japonica* で、録音はヨーロッパの亜種。sounds.json はそう書いている。 | 「（日本で録られた声で、自由に使えるものが見つかりませんでした）」 |
| RC-B | `public/sounds/uguisu.webp`・`hibari.webp`・`honeybee.webp`（声の図） | 録音から作った図なので元の録音のライセンス（ウグイス・ヒバリは CC BY-SA）を引き継ぐが、LICENSES.md の録音の表に載っていない。 | 録音の表の各行の「ファイル」に `…webp（声の図）` を足す |
| RC-C | ウグイスの録音 | archive.org の題は「Japanese bush warbler, pheasant, and crows」。切り出した 7 秒にキジやカラスの声が入っていないか、耳で確かめるとよい。元の録音にもすでに 1000 Hz のハイパスがかかっている（説明文「high-pass filter at 1000 Hz」）。 | 入っていれば、その切り出しは外す |

### 主張ごとの判定

#### ウグイス（`horornis-diphone.json`）

| # | 項目 | 主張 | 判定 | 出典・根拠 |
|---|---|---|---|---|
| UG01 | nameJa・sci | ウグイス *Horornis diphone* | 確認 | 英語版 Wikipedia「The Japanese bush warbler (Horornis diphone), known in Japanese as uguisu」。米国鳥学会のチェックリスト（検索要約）「Formerly included in the genus Cettia」 |
| UG02 | taxon | 鳥類 スズメ目 ウグイス科 | 確認 | キヤノン「スズメ目ウグイス科」 |
| UG03 | size | 全長 約 14〜16 cm | 弱い確認（上限やや大） | UG-A |
| UG04 | sizeCompare | スズメと同じくらい | 確認 | スズメ「全長約14.5cm」（キヤノン、検索要約）。ウグイス 14〜15.5 cm と同じくらい |
| UG05 | intro | 春の里山で「ホーホケキョ」とさえずる | 確認 | キヤノン「「ホーホケキョ」は繁殖期の春夏にメスを呼び、なわばりを宣言するための「さえずり」」 |
| UG06 | intro | やぶの中にいて姿はなかなか見えない | 確認 | キヤノン（検索要約）「たいてい、人目につかない笹薮などの中にいます」 |
| UG07 | intro | 滋賀県の竹やぶで録られた本物の声 | 確認 | archive.org「a small bamboo grove along the Yasugawa river」、守山市の座標、2015-04-19 |
| UG08 | look | 背中は緑がかった地味な茶色 | 弱い確認 | 英語版 Wikipedia「olive brown above and tending toward dusky colors below」。tenki.jp「真のウグイスとは、地味な茶系」 |
| UG09 | look | 目の上に白っぽい線 | 弱い確認 | 英語版 Wikipedia「pale eyebrows」。eBird・BirdForum（検索要約）「narrow white line above the eye」「pale supercilium」 |
| UG10 | look | 「うぐいす色」（黄緑）より、ずっと地味な色 | 確認 | キヤノン「鶯（うぐいす）色も、実際のウグイスの色彩より、メジロの明るい黄緑のほうが近いようだ」。tenki.jp も、梅で見る「きれいな鶯色の小鳥」はメジロだと説明 |
| UG11 | motion | やぶの中を枝から枝へ移りながら、虫などを探して食べる | 弱い確認 | tenki.jp（やぶでクモなどを集める）。食べ物を書いた図鑑の本文は開けなかった |
| UG12 | motion | 春から夏にかけて、オスがさえずる | 確認 | キヤノン「繁殖期の春夏に…オスだけの特別な鳴き方」 |
| UG13 | motion | 「ケキョケキョケキョ…」と長く続けて鳴くこともある（谷渡り） | 確認 | tenki.jp「『谷渡り』と呼ばれる「ケキョケキョケキョ」というさえずり」。科研費 17K07582：雄が捕食者や雌が現れたときに出す鳴き方で、雌が渡ってきた後に多い。国立科学博物館（検索要約）「ピルルルルルケッキョケッキョ……」 |
| UG14 | role | 虫などを食べる | 弱い確認 | UG11 と同じ |
| UG15 | relations | やぶの中に巣を作る | 確認 | キヤノン「子育てするにも低いやぶが不可欠」。All About Birds（検索要約）巣は低いやぶやササの中、地上約 1 m 以下 |

#### ヒバリ（`alauda-arvensis.json`）

| # | 項目 | 主張 | 判定 | 出典・根拠 |
|---|---|---|---|---|
| HB01 | nameJa・sci | ヒバリ *Alauda arvensis* | 確認 | 国交省「スズメ目 ヒバリ科 ヒバリ（Alauda arvensis）」 |
| HB02 | taxon | 鳥類 スズメ目 ヒバリ科 | 確認 | 同上 |
| HB03 | size | 全長 約 17 cm | 確認 | 国交省「全長 17cm、翼開長 32cm、体重 32～38g」。キヤノン「全長約17cm」 |
| HB04 | sizeCompare | スズメより少し大きい | 確認 | 17 cm と 14.5 cm。キヤノンもスズメと比べ「翼が大きく、体が長く見え、尾は短め」 |
| HB05 | intro | 春、畑や草地の上空へ高く舞い上がり、長く続けてさえずる | 確認 | 国交省「繁殖期には雄が飛びながら空中で囀り、なわばりを誇示する」。キヤノン「空中で飛びながら長時間さえずる」。oiseaux.net「a quick rise to a variable high altitude」 |
| HB06 | intro・relations | 巣は（畑や草地の）地面に作る | 確認 | 国交省「畑地、草地、河原など、開けた環境を好む」「地上で営巣する」 |
| HB07 | intro | フランスで録られた同じ種の声 | 確認（内部の一致） | sounds.json・LICENSES.md と一致。xeno-canto のページは開けなかった |
| HB08 | look | 茶色に黒いすじの入った、地味な色 | 確認 | 国交省「上面は淡い黄褐色で、黒褐色の班がある」「胸には淡い黒褐色の縦斑」 |
| HB09 | look | 頭に短い冠羽（立てられる羽） | 確認 | 国交省「雄は頭頂の羽をよく立てるが、雌は雄ほど立てない」。oiseaux.net「can become a short crest」。サントリー（検索要約）「頭には小さな冠羽」 |
| HB10 | motion | 空中の一か所にとどまるように羽ばたきながら、長くさえずり続ける | 弱い確認 | HB-A |
| HB11 | role | 草の種や虫などを食べる | 確認 | 国交省「繁殖期には昆虫類、クモ類など動物質を多く食し、非繁殖期には植物の種子などが主食」。キヤノン「虫や草の種子を食べる」 |
| HB12 | relations | 草で巣を作る | 弱い確認 | oiseaux.net：雌が地面に浅いくぼみを作り、草の株の陰にする。巣材を書いた日本の資料は開けなかった |

#### セイヨウミツバチ（`apis-mellifera.json`）

| # | 項目 | 主張 | 判定 | 出典・根拠 |
|---|---|---|---|---|
| MB01 | nameJa・sci | セイヨウミツバチ *Apis mellifera* | 確認 | 名古屋市、農研機構の資料 |
| MB02 | taxon | 昆虫 ハチ目 ミツバチ科 | 確認 | 標準の分類（ミツバチ属はミツバチ科）。名古屋市の解説と矛盾なし |
| MB03 | size | 働きバチの体長 約 12〜13 mm | 確認 | 名古屋市「働きバチの体長約13mm」。吉田ら 1997・静岡県（検索要約）「12〜14mm」（MB-B） |
| MB04 | sizeCompare | シロツメクサの種の 10 倍ほど | 確認（計算） | 種は 1〜1.5 mm（上の J03、USDA 314「averaging about 1½ mm」）、写真の説明は 1 粒約 1.2 mm。12.5 ÷ 1.2 ＝ 10.4、範囲では 8〜13 倍。「ほど」で許される |
| MB05 | intro・role | 花から花へ飛び、蜜と花粉を集める | 確認 | 農研機構「ミツバチは花蜜の他に、花粉を花粉団子とよばれる塊にして後ろ脚に付着させ、巣に持ち帰ります」 |
| MB06 | intro | 日本でも、はちみつを採るために広く飼われている | 弱い確認 | 愛知県の資料（農林水産省調べ、検索要約）：2022 年 1 月の全国の飼育戸数 11,276 戸、蜂群 24.2 万群、2021 年のはちみつ生産 2,745 t。農林水産省「養蜂をめぐる情勢」の本文は開けていない |
| MB07 | intro・relations | シロツメクサの受粉を助ける | 確認 | 農研機構の図「シロツメクサで花粉を集めるセイヨウミツバチ（左）と、巣に持ち帰った花粉団子（右）」「シロツメクサの花粉団子はこのように緑褐色」。McGregor「Insect Pollination of Cultivated Crop Plants」の白クローバーの項（検索要約）：多くの株は自家不和合で種をつけるのに虫が必要、ミツバチが最も重要な送粉者 |
| MB08 | look | 茶色と黒のしま模様 | 弱い確認 | MB-A |
| MB09 | look | 細かい毛におおわれている | 弱い確認 | 農研機構の写真（体の毛に花粉がつく）。毛を説明した本文は開けなかった |
| MB10 | look | 後ろ脚に、花粉を団子にしてつけて運ぶ | 確認 | 農研機構「セイヨウミツバチの後ろ脚の外側に、団子状の塊が付着しているのがわかります。これが花粉団子」 |
| MB11 | motion | とても速く羽ばたく。その羽ばたきが「ブーン」という音になる | 弱い確認 | Altshuler et al. 2005 PNAS（検索要約）：ホバリング時の羽ばたきは約 230 回／秒。録音の 120 Hz より下を削っても、この音は残る |
| MB12 | relations | 巣で、はちみつを作る | 確認 | 名古屋市の解説（群れの構成）、農研機構。養蜂の統計（MB06）とも合う |

#### 録音（`Docs/LICENSES.md` の「録音」と `src/data/sounds.json` の食い違い）

| # | 主張 | 判定 | 根拠 |
|---|---|---|---|
| RC01 | 3 行の録音者・場所・日付・ライセンス・ページ・改変が、LICENSES.md と sounds.json で一字一句同じ | 確認 | 2 つを突き合わせた（LICENSES.md は `public/` を前につけているだけ） |
| RC02 | ファイルが実在する | 確認 | `public/sounds/` に uguisu-shiga-1・5・6・7・8、hibari-1・2、honeybee-1・2 と、声の図 3 枚がある。`play` の 9 行と一致 |
| RC03 | 「uguisu-shiga-1.mp3 ほか 5 本（1・5・6・7・8）」 | 誤り（数え方） | RC-A |
| RC04 | ウグイス：Greg Peterson、滋賀県守山市、野洲川沿いの竹やぶ、2015-04-19、CC BY-SA 3.0 | 確認 | archive.org：creator Greg Peterson、所在地 Moriyama-shi、「bamboo grove along the Yasugawa river」、2015-04-19 14:26、CC BY-SA 3.0（題には「Yasu City」とあるが、座標と所在地は守山市） |
| RC05 | ミツバチ：dobroide、スペイン南部、ローズマリーの花、2007-02-28、CC BY 4.0 | 確認 | Freesound「buzz of a group of honeybees foraging in Rosmary flowers」、タグ south-spain、ファイル名 20070228、Attribution 4.0。日付はファイル名からの推定（ページの日付は投稿日 2007-03-04） |
| RC06 | ミツバチの種を「スペインの録音なので、この種と判断」 | 確認 | スペインで飼われ・野生でいるミツバチは *Apis mellifera*（イベリア亜種）だけで、判断は妥当 |
| RC07 | ヒバリ：Benoît Van Hecke、フランス・ヴィエンヌ県、2023-04-10、CC BY-SA 4.0 | 未確認 | xeno-canto のページが機械判定で開けなかった（内部の一致は確認） |

### 参照した主な URL

- キヤノン 野鳥写真図鑑：https://global.canon/ja/bird-branch/photo-gallery/uguisu/ ／ https://global.canon/ja/bird-branch/photo-gallery/hibari/ ／ https://global.canon/ja/bird-branch/photo-gallery/suzume/
- 国土交通省（ヒバリ）：https://www.mlit.go.jp/koku/content/001728472.pdf
- サントリー 日本の鳥百科：https://www.suntory.co.jp/eco/birds/encyclopedia/detail/1384.html ／ https://www.suntory.co.jp/eco/birds/encyclopedia/detail/1481.html
- 科研費 17K07582：https://kaken.nii.ac.jp/ja/report/KAKENHI-PROJECT-17K07582/17K07582seika
- tenki.jp：https://tenki.jp/lite/suppl/usagida/2017/02/08/20021.html
- 英語版 Wikipedia：https://en.wikipedia.org/wiki/Japanese_bush_warbler
- oiseaux.net：https://oiseaux.net/birds/eurasian.skylark.html
- RSPB Geltsdale のブログ：https://community.rspb.org.uk/placestovisit/geltsdale/b/geltsdale-blog/posts/listen-out-for-the-uplifting-song-of-the-skylark-in-and-around-rspb-geltsdale
- 名古屋市：https://www.city.nagoya.jp/kenkofukushi/eisei/1015269/1034848/1015298/1034489/1034408/1015369.html
- 農研機構：https://www.naro.go.jp/brain/h27kakushin/keiei/result/files/keiei_2020_result-k022-y03.pdf
- 吉田ら 1997：https://tamagawa.repo.nii.ac.jp/record/821/files/18-4_1997_165-174_Yoshida.pdf
- 愛知県（農林水産省調べの全国値）：https://www.pref.aichi.jp/uploaded/attachment/492953.pdf
- McGregor（白クローバー）：https://webarchive.library.unt.edu/eot2008/20090116180524/http:/www.beeculture.com/content/pollination_handbook/white.html
- Altshuler et al. 2005：https://pmc.ncbi.nlm.nih.gov/articles/PMC1312389
- 録音：https://archive.org/details/aporee_27605_31824 ／ https://freesound.org/people/dobroide/sounds/31832/ ／ https://xeno-canto.org/792347
