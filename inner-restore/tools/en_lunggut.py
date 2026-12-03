# 英語版の辞書：ステージ3「肺」（src/stages/lung）とステージ4「腸」（src/stages/gut）の語り・表示。
# python3 tools/en_ui.py が読みこんで src/data/en.json に足す。
T = {
# ---- 肺・区域B：肺胞の中 ----
"肺・肺胞　ガス交換の回復": "Lung, alveolus — restore gas exchange",
"潜行士の身長 2µm ／ 肺胞の直径 約200µm": "Diver height 2µm / alveolus about 200µm across",
"こちらオペレーター。肺胞の中に入りました。ぶどうの房の一粒の中です。壁の向こうを流れる赤い光は、毛細血管の中の赤血球。吸いこんだ粒子が壁に積もり、ガス交換を妨げています。息に合わせて、空気の流れと壁が動きます。":
"Operator here. You are inside an alveolus. It is like one grape in a bunch. The red light flowing behind the wall is red blood cells in the capillaries. Breathed-in particles have piled up on the wall and are blocking gas exchange. The air flow and the wall move with each breath.",
"粒子のたまり": "Particle buildup",
"壁に積もった粒子の塊です。吐く息のときに光を当てると、はがれやすくなります。":
"A clump of particles piled on the wall. Shine the beam while the patient breathes out, and it comes off more easily.",
"すべての粒子のたまりがはがれました。壁が澄み、血が酸素を受け取りはじめます。":
"All the particle buildups have come off. The wall is clear, and the blood starts taking in oxygen.",
"肺胞の壁が澄みました。息を吸うたびに、壁の向こうの血が明るい赤に変わります。":
"The alveolus wall is clear. With every breath in, the blood behind the wall turns bright red.",
"ガス交換が戻りました": "Gas exchange restored",
"壁に積もった粒子と、サーファクタントの不足": "Particles piled on the wall, and too little surfactant",
"吸いこんだ粒子が壁に積もり、空気と血の間をふさいでいます。光を当て続けてはがしてください（吐く息のときによくはがれます）":
"Breathed-in particles have piled on the wall and block the way between air and blood. Keep the beam on them to peel them off (they come off best when the patient breathes out)",
# ---- 肺・区域C：肺胞の壁 ----
"肺・肺胞の壁　呼吸の回復": "Lung, alveolus wall — restore breathing",
"潜行士の身長 2µm ／ 毛細血管の太さ 約7µm": "Diver height 2µm / capillary about 7µm wide",
"こちらオペレーター。肺胞の壁のすぐ上です。足もとの薄い膜の下を、毛細血管が走っています。この薄い膜ごしに、空気の酸素が血に移ります。奥に、粒子が深くたまって炎症が続いている所があります。":
"Operator here. You are right on top of the alveolus wall. Capillaries run under the thin layer at your feet. Oxygen from the air passes through this thin layer into the blood. Farther in, particles have piled up deep, and there is ongoing inflammation.",
"炎症の芯": "Inflammation core",
"粒子が深くたまった炎症の芯です。手当てを始めると、息のたびに炎症の波が広がります。壁を守りながら、ほどいてください。":
"An inflammation core where particles have piled up deep. Once you start treating it, a wave of inflammation spreads with every breath. Protect the wall while you calm it down.",
"すべての炎症の芯がおさまりました。": "All the inflammation cores have calmed down.",
"肺胞の壁が、また薄く澄みました。息を吸うと、酸素がまっすぐ血に届きます。":
"The alveolus wall is thin and clear again. With each breath in, oxygen goes straight into the blood.",
"呼吸が深くなりました": "Breathing is deep again",
"粒子のたまりと炎症": "Particle buildup and inflammation",
"炎症の芯（粒子のたまり）": "Inflammation core (particle buildup)",
"粒子が深くたまり、炎症が続いています。光を当て続けておさめてください（手当てを始めると、息のたびに炎症の波が広がります）":
"Particles have piled up deep, and the inflammation keeps going. Keep the beam on it to calm it (once you start, a wave of inflammation spreads with every breath)",
# 肺・スキャン診断
"粒子の積もり": "Piled-up particles",
"吸いこんだ粒子が壁に積もり、空気と血の間をふさいでいます": "Breathed-in particles have piled on the wall and block the way between air and blood",
"サーファクタントの不足": "Too little surfactant",
"壁の表面の液の膜が足りず、肺胞がふくらみにくくなっています": "The thin liquid layer on the wall is too thin, so the alveolus has trouble filling up",
# ---- 腸・区域A：絨毛の草原 ----
"増えすぎた菌の群れ": "Overgrown bacteria colony",
"小腸・絨毛　腸のバランスの回復": "Small intestine, villi — restore gut balance",
"潜行士の身長 2µm ／ 絨毛の幅 約100µm": "Diver height 2µm / villus about 100µm wide",
"こちらオペレーター。小腸に入りました。食べ物の流れに乗って、絨毛の草原へ降ります。":
"Operator here. You are in the small intestine. Ride the flow of food down to the meadow of villi.",
"こちらオペレーター。小腸の絨毛の先の上です。足もとのびろうどのような面は、微絨毛がびっしり並んだ刷子縁。まわりの丸い山は、となりの絨毛です。腸内細菌のバランスがくずれ、増えすぎた菌の群れが上皮に張りついています。光を当てて、粘液と、もとから住む細菌の勢力を取り戻してください。":
"Operator here. You are on the tip of a villus in the small intestine. The velvety surface at your feet is the brush border, packed with microvilli. The round hills around you are the neighboring villi. The balance of gut bacteria is off, and overgrown bacteria colonies are stuck to the lining. Shine the beam to bring back the mucus and the bacteria that normally live here.",
"増えすぎた菌の群れです。光を当て続けると、粘液が戻り、群れが散っていきます。":
"An overgrown bacteria colony. Keep the beam on it, and the mucus comes back and the colony breaks up.",
"すべての群れが散りました。勢力図が、塗り替わっていきます。":
"All the colonies have broken up. The map of who lives where is changing back.",
"絨毛のまわりのバランスが戻りました。吸収上皮細胞が、栄養を受け取りはじめます。":
"The balance around the villi is back. The enterocytes start taking in nutrients.",
"絨毛の草原が戻りました": "The villi meadow is restored",
"腸内細菌のバランスのくずれ（ディスバイオシス）": "Gut bacteria out of balance (dysbiosis)",
"粘液が薄くなった所に、菌が増えて上皮に張りついています。光を当て続けて、バランスを取り戻してください":
"Where the mucus got thin, bacteria have grown and stuck to the lining. Keep the beam on them to bring back the balance",
# ---- 腸・区域B：大腸の粘液 ----
"大腸・粘液　すみ分けの回復": "Large intestine, mucus — restore the separation",
"潜行士の身長 2µm ／ 細菌の長さ 約1〜4µm": "Diver height 2µm / bacteria about 1–4µm long",
"こちらオペレーター。大腸です。ここには、ひとつかみの土より多いほどの細菌が住んでいます。足もとのかたい層は、内側の粘液。ふだんは細菌がほとんど入れない壁ですが、薄くなって菌が近づいています。ぜん動の波で、床が波打ちます。":
"Operator here. This is the large intestine. More bacteria live here than in a handful of soil. The firm layer at your feet is the inner mucus. Normally it is a wall bacteria can hardly get into, but it has grown thin and bacteria are getting close. Waves of gut movement (peristalsis) make the floor ripple.",
"内側の粘液を越えてきた菌の群れです。光を当て続けて、粘液の壁を取り戻してください。":
"A bacteria colony that got past the inner mucus. Keep the beam on it to bring back the mucus wall.",
"すべての群れが押し戻されました。細菌と上皮の間に、粘液の壁が戻ります。":
"All the colonies have been pushed back. The mucus wall returns between the bacteria and the lining.",
"大腸の粘液の2つの層が戻りました。細菌は外側の層に、上皮は内側の層に守られています。":
"Both layers of mucus in the large intestine are back. The bacteria stay in the outer layer, and the lining is protected by the inner layer.",
"すみ分けが戻りました": "The separation is restored",
"内側の粘液の層が薄くなったこと": "The inner mucus layer got thin",
"粘液を越えた菌の群れ": "Bacteria colony past the mucus",
"内側の粘液が薄くなり、菌が上皮に近づいています。光を当て続けて粘液の壁を取り戻してください":
"The inner mucus has grown thin, and bacteria are getting close to the lining. Keep the beam on them to bring back the mucus wall",
# ---- 腸・区域C：陰窩 ----
"腸・陰窩　守りの回復": "Gut, crypts — restore the defenses",
"潜行士の身長 2µm ／ パネート細胞 約10µm": "Diver height 2µm / Paneth cell about 10µm",
"こちらオペレーター。腸の上皮の、陰窩（くぼみ）が並ぶ所です。くぼみの奥のパネート細胞は、抗菌の粒をたくわえて、くぼみを守っています。奥に、炎症が続いている芯があります。":
"Operator here. You are on the gut lining, where crypts (little pits) line up. Paneth cells deep in the pits store germ-fighting granules and guard the pits. Farther in, there is a core of ongoing inflammation.",
"炎症の芯です。手当てを始めると、ぜん動の波のたびに炎症が広がります。陰窩を守りながら、ほどいてください。":
"An inflammation core. Once you start treating it, inflammation spreads with every wave of gut movement. Protect the crypts while you calm it down.",
"パネート細胞が抗菌の粒を出しはじめました。腸の守りが戻りました。":
"The Paneth cells have started releasing their germ-fighting granules. The gut's defenses are back.",
"腸が、ふたたび整いました": "The gut is in balance again",
"バランスのくずれと炎症": "Lost balance and inflammation",
"炎症が続き、陰窩の守りが弱っています。光を当て続けておさめてください（手当てを始めると、ぜん動の波のたびに炎症が広がります）":
"The inflammation keeps going, and the crypts' defenses are weak. Keep the beam on it to calm it (once you start, inflammation spreads with every wave of gut movement)",
# 腸・スキャン診断
"菌のバランスのくずれ": "Bacteria out of balance",
"粘液が薄く、増えすぎた菌が上皮に近づいています": "The mucus is thin, and overgrown bacteria are getting close to the lining",
"粘液の薄さ": "Thin mucus",
"粘液の層が薄く、上皮の守りが弱っています": "The mucus layer is thin, and the lining's defenses are weak",
}
P = [
 [r"粒子がはがれました。肺胞マクロファージが、残りを片づけに向かいます。残りは (\d+) か所です。",
  "The particles came off. An alveolar macrophage is heading over to clean up. $1 left."],
 [r"炎症の芯が一つおさまりました。残りは (\d+) か所です。", "One inflammation core has calmed down. $1 left."],
 [r"群れが散りました。もとから住む細菌が戻ってきます。残りは (\d+) か所です。",
  "The colony broke up. The bacteria that normally live here are coming back. $1 left."],
 [r"粘液の壁が戻り、群れが外へ押し戻されました。残りは (\d+) か所です。",
  "The mucus wall is back, and the colony was pushed out. $1 left."],
]
