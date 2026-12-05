# 住人のお祝い（数あてクイズ・大きさくらべ・集めた音・VR の手のひら）の英語。2026-12-05
T = {
"光っている仲間は、いくつ集まったかな？": "How many glowing friends came?",
"おしい！ もう一度、数えてみよう": "So close! Count again.",
"図鑑にスタンプ": "Atlas stamp!",
"くねくね泳いで集まった": "They swam in, wiggling.",
"ころころ転がって集まった": "They rolled in.",
"体をのばして、はって集まった": "They crawled in, stretching out.",
"ぴょんぴょんはねて集まった": "They hopped in.",
"大きさ：潜行士と同じくらい": "Size: about the same as the diver",
"数えた！": "Counted!",
"お祝いに集まった仲間を数えた": "You counted the friends who came to celebrate",
"手のひらを見ると、住人がいます": "Look at your palm: a resident is there",
}
P = [
 [r"正解！ (\d+)つ", "Correct! $1"],
 [r"大きさ：潜行士の約(\d+)倍", "Size: about $1× the diver"],
 [r"大きさ：潜行士の約(\d+)分の1", "Size: about 1/$1 of the diver"],
 [r"集めた音 (\d+) / (\d+)：区域を治すたび、曲が1音ずつのびます", "Notes collected $1 / $2: the tune grows one note with every zone you heal"],
]
