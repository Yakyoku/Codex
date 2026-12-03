# 英語版の辞書：一時停止の「この区域の、本物との違い」（src/data/simplify.json。画面では先頭に「・」が付く）
_S = {
"患者の心臓の拍動（画面の明るさの脈）は、知覚加速 ×200 では3分に1回になってしまうので、×2.2 だけゆっくりにしています。":"At a ×200 perception boost, the patient's heartbeat (the pulse in screen brightness) would come once every 3 minutes, so it is slowed only ×2.2.",
"肺胞マクロファージが這う速さ（実物 約0.5µm/分）は、見えるよう、知覚加速の ×2 よりずっと速く描いています。":"Alveolar macrophages really crawl about 0.5µm per minute; they are drawn much faster than the ×2 perception boost so you can see them move.",
"毛細血管の網目の間隔は、実物（約100µm）よりせまく描いています（歩いて回れる広さにするため）。":"The capillary mesh is drawn tighter than in real life (about 100µm apart) so you can walk around it.",
"本物の水晶体線維細胞はすき間なく重なっています。スーツの力で層の間を押し広げて進む、という作り事です。":"Real lens fiber cells are packed with no gaps. Pushing the layers apart with the suit is made up.",
"視細胞の間隔は実物（2.7〜3.4µm）より広い 4.6µm、中心窩も小さく縮めています（歩いて通れるように）。":"Photoreceptors are spaced 4.6µm apart, wider than real (2.7–3.4µm), and the fovea is made smaller, so you can walk through.",
"線毛の本数は実物の約半分です（描く負荷のため）。":"There are about half as many cilia as in real life (to keep drawing fast).",
"においの分子（約1nm）は小さすぎて見えないので、スーツが光の点で示しています（作り事の表示）。":"Odor molecules (about 1nm) are too small to see, so the suit shows them as dots of light (made-up display).",
"呼吸は ×2 ゆっくりですが、線毛の打つ速さだけは見えるよう ×12 ゆっくりにしています。":"Breathing is slowed ×2, but the cilia beat is slowed ×12 so you can see it.",
"光で粘液と細菌のバランスを整えるのは作り事です。特定の菌が病気を治すとは描いていません。":"Balancing mucus and bacteria with light is made up. The game does not claim any particular bacterium cures disease.",
"光で粘液と細菌のバランスを整えるのは作り事です。":"Balancing mucus and bacteria with light is made up.",
"本物のプラークは、治療をしても2年で約1%ほどしか小さくなりません。光で小さくするのは演出です。":"Real plaque shrinks only about 1% in 2 years even with treatment. Shrinking it with light is for the game.",
"細い管の中の赤血球は、少し縮めて描いています。":"Red blood cells in the narrow tubes are drawn a little smaller.",
"電気の合図の伝わる速さ（実物は秒速 0.5〜4m）は、見えるよう、ずっとゆっくり描いています。":"Electrical signals (really 0.5–4m per second) are drawn much slower so you can see them.",
"電気の合図の伝わる速さは、見えるよう、ずっとゆっくり描いています。":"Electrical signals are drawn much slower so you can see them.",
"本物の心筋梗塞の傷あとは消えません。光で整えるのは演出です。":"A real heart-attack scar does not go away. Fixing it with light is for the game.",
"網膜の毛細血管の中の赤血球は、実際には1秒に 約1〜2mm 進みます。":"In retinal capillaries, red blood cells really move about 1–2mm per second.",
"線毛は実際には1秒に 約11回打ち、粘液は1分に 約6mm 運ばれます。":"Cilia really beat about 11 times per second, moving mucus about 6mm per minute.",
"呼吸は、大人で1分に 約12〜20回です。":"Adults breathe about 12–20 times per minute.",
"赤血球は、肺胞の毛細血管を 約0.75秒で通り抜け、その間に酸素を受け取ります。":"A red blood cell passes through an alveolar capillary in about 0.75 seconds, picking up oxygen on the way.",
"心拍は、大人で1分に 約60〜100回。電気の合図は1秒に 0.5〜4m 伝わります。":"An adult heart beats about 60–100 times per minute. Its electrical signal travels 0.5–4m per second.",
}
T = {"・" + k: "• " + v for k, v in _S.items()}
