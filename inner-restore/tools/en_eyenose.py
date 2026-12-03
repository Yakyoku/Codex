# 英語版の辞書：目（src/stages/eye）と鼻（src/stages/nose。肺の細気管支を含む）の区域の語り・表示。
# tools/en_ui.py が読みこんで src/data/en.json に足す。
T = {
# ---- 目・水晶体（lens.ts）----
"水晶体・皮質　透明さの回復": "Lens cortex — restore clearness",
"こちらオペレーター。水晶体の中です。六角形の帯は、水晶体線維細胞。本当はすき間なく重なっていますが、スーツの力で層の間を押し広げて進みます。白く濁っているのは、固まったタンパクの粒です。光を通る道を晴らしてください。":
"Operator here. You are inside the lens. The six-sided bands are lens fiber cells. In real life they stack with no gaps, but your suit pushes the layers apart so you can move. The white cloudiness is clumped protein grains. Clear a path for the light.",
"凝集の核": "Clump core",
"濃い粒の塊に当たっています。固まったクリスタリンの集まりです。当て続けて、ほどいてください。":
"You are hitting a dense clump of grains. It is a cluster of stuck crystallin. Keep the beam on it to break it up.",
"すべての塊がほどけました。光が、層の奥まで届きます。":
"All the clumps are broken up. Light reaches deep into the layers.",
"水晶体が透明さを取り戻しました。光が、まっすぐ奥へ通ります。":
"The lens is clear again. Light passes straight through.",
"光の通り道が開きました": "The light path is open",
"クリスタリンの凝集（白内障）": "Crystallin clumping (cataract)",
"凝集の核（固まったタンパクの塊）": "Clump core (a lump of stuck protein)",
"形を崩したクリスタリンが大きな塊になり、光をさえぎっています。光を当て続けてほどくと、光が奥へ通ります":
"Misshapen crystallin has formed a big lump that blocks the light. Keep the beam on it to break it up, and light will pass through",
"白濁（タンパクの凝集）": "Cloudiness (protein clumping)",
"線維の中のクリスタリンが形を崩して固まり、光を散らしています":
"Crystallin inside the fibers has lost its shape and clumped, scattering the light",

# ---- 目・視細胞の層（photo.ts）----
"視細胞の層　光を受ける力の回復": "Photoreceptor layer — restore light sensing",
"こちらオペレーター。視細胞の層に着きました。足もとの暗い六角形は網膜色素上皮、立ち並ぶ柱が桿体と錐体です。傷んで短くなった視細胞を治しながら、奥の黄斑の中心へ向かってください。":
"Operator here. You have reached the photoreceptor layer. The dark hexagons under your feet are the retinal pigment epithelium. The standing pillars are rods and cones. Heal the damaged, shortened photoreceptors as you head to the center of the macula ahead.",
"ドルーゼン": "Drusen",
"黄斑の中心の、色素上皮の下の沈着物、ドルーゼンです。傷んだ色素上皮から、まわりを弱らせる波が出ています。波に負けないよう、視細胞を守りながらほどいてください。":
"These are drusen, deposits under the pigment epithelium at the center of the macula. The damaged pigment epithelium sends out waves that weaken everything around it. Protect the photoreceptors from the waves while you break the drusen up.",
"すべてのドルーゼンがほどけました。光が、中心窩に届きます。":
"All the drusen are broken up. Light reaches the fovea.",
"光が中心窩に届きました。視細胞が、光を受け止めています。":
"Light has reached the fovea. The photoreceptors are catching the light.",
"目が、ふたたび光をとらえました": "The eye catches light again",
"視細胞の外節の傷み／黄斑のドルーゼン": "Damaged photoreceptor outer segments / drusen in the macula",
"ドルーゼン（色素上皮の下の沈着物）": "Drusen (deposits under the pigment epithelium)",
"黄斑の中心で色素上皮を押し上げ、まわりの視細胞を弱らせています。光を当て続けてほどいてください":
"At the center of the macula, they push up the pigment epithelium and weaken the photoreceptors nearby. Keep the beam on them to break them up",
"黄斑の傷み": "Macula damage",
"ドルーゼンに押し上げられた色素上皮が弱り、錐体が光を受けられなくなっています":
"Pushed up by drusen, the pigment epithelium has weakened, and the cones can no longer catch light",
"外節の傷み": "Outer segment damage",
"視細胞の外節（光を受ける部分）が短く崩れ、光を受け止められません":
"The photoreceptor outer segments (the part that catches light) have crumbled short and cannot catch light",

# ---- 目・網膜の内側の面（retina.ts）----
"網膜・内側の面　血流の回復": "Retina, inner surface — restore blood flow",
"こちらオペレーター。硝子体の中に入りました。ほとんどが水の、透明なゼリーの中です。上から差す瞳の光の柱をたどって、網膜まで泳いで降りてください。":
"Operator here. You are inside the vitreous body, a clear jelly that is mostly water. Follow the column of light shining down from the pupil, and swim down to the retina.",
"こちらオペレーター。網膜の内側の面に着きました。足もとの白い濁りは、血流が止まった組織です。スキャンで閉塞点を探し、浄化で流れを取り戻してください。":
"Operator here. You have reached the inner surface of the retina. The white cloudiness under your feet is tissue where blood flow has stopped. Scan to find the blockages, and cleanse them to get the flow going again.",
"閉塞点": "Blockage",
"塊に当たっています。止まった赤血球の塊です。そのまま当て続けて、ほぐしてください。":
"You are hitting a clump. It is a pile of stuck red blood cells. Keep the beam on it to loosen it.",
"すべての閉塞点がほぐれました。網膜の血流が戻りつつあります。":
"All the blockages are loosened. Blood is starting to flow through the retina again.",
"血流が戻りました。網膜が、透明さを取り戻していきます。":
"Blood flow is back. The retina is becoming clear again.",
"区域の血流が戻りました": "Blood flow restored in this zone",
"毛細血管の血流停止（虚血）": "Blood flow stopped in the capillaries (ischemia)",
"毛細血管の閉塞": "Capillary blockage",
"赤血球が止まって詰まり、この先へ血が届いていません":
"Red blood cells are stuck and jammed, so blood cannot get past this point",
"虚血（血が届かない）": "Ischemia (no blood reaching here)",
"近くの血管が止まり、酸素が届かず濁っています":
"Nearby blood vessels have stopped, so no oxygen arrives and the tissue has turned cloudy",

# ---- 鼻・呼吸上皮と粘液の川、肺・細気管支（airway.ts）----
"潜行士の身長 2µm ／ 線毛の長さ 約6µm": "Diver height 2µm / cilium length about 6µm",
"粘液栓": "Mucus plug",
"水分を失って固まった粘液の塊、粘液栓です。光を当て続けて、水分を取り戻してください。":
"This is a mucus plug, a lump of mucus that dried out and hardened. Keep the beam on it to bring its water back.",
"粘液栓（固まった粘液の塊）": "Mucus plug (a lump of hardened mucus)",
"炎症で粘液が濃くなり、固まって線毛の動きを止めています。光を当て続けてほどいてください":
"Inflammation made the mucus thick. It hardened and stopped the cilia from moving. Keep the beam on it to break it up",
"鼻・呼吸上皮　線毛の波の回復": "Nose, respiratory lining — restore the cilia wave",
"こちらオペレーター。鼻の中に入りました。吸いこんだ空気の流れに乗って、粘膜へ降ります。":
"Operator here. You are inside the nose. Ride the stream of breathed-in air down to the lining.",
"こちらオペレーター。鼻の粘膜の上です。足もとは粘液の層、その下に線毛の森があります。炎症で線毛が寝て止まっています。照準の輪が脈打つ拍子に合わせて光を当てると、線毛の波がよくそろいます。":
"Operator here. You are on the nose lining. Under your feet is a layer of mucus, and below it a forest of cilia. Inflammation has made the cilia lie down and stop. Fire the beam in time with the pulsing aim ring, and the cilia wave will line up well.",
"すべての粘液栓がほどけました。線毛の波がそろいはじめます。":
"All the mucus plugs are broken up. The cilia wave is starting to line up.",
"線毛の波がそろいました。粘液が、喉の向きへ流れはじめます。":
"The cilia wave is in step. Mucus starts flowing toward the throat.",
"線毛の波が戻りました": "The cilia wave is back",
"炎症による線毛の停止と、粘液の固まり": "Cilia stopped by inflammation, and hardened mucus",
"鼻・粘液の川　流れの回復": "Nose, river of mucus — restore the flow",
"こちらオペレーター。粘液の川です。そろった線毛の波が、粘液を喉の向きへ運びます。流れをせき止めている粘液栓をほどき、喉までの流れを通してください。流れに乗ると、体ごと運ばれます。":
"Operator here. This is the river of mucus. The cilia wave, now in step, carries mucus toward the throat. Break up the mucus plugs that dam the flow, and open the way to the throat. If you ride the flow, it will carry you along.",
"せき止めがすべてほどけました。粘液が、喉まで流れます。":
"All the dams are broken up. Mucus flows all the way to the throat.",
"粘液の川が流れはじめました。ほこりも細菌も、喉へ運ばれていきます。":
"The river of mucus is flowing. Dust and bacteria are carried away to the throat.",
"粘液の流れが戻りました": "The mucus flow is back",
"粘液栓による流れのせき止め": "Flow dammed by mucus plugs",
"肺・細気管支　空気の通り道の回復": "Lung, bronchiole — restore the airway",
"潜行士の身長 2µm ／ 細気管支の太さ 約0.5mm（線毛の打つ速さだけは ×12 ゆっくり）":
"Diver height 2µm / bronchiole width about 0.5mm (only the cilia beat is slowed ×12)",
"こちらオペレーター。気管支の奥へ入りました。吸う息に乗って、細い気管支へ降ります。":
"Operator here. You are deep in the bronchi. Ride the incoming breath down into the narrow airways.",
"こちらオペレーター。肺の奥の細い気管支、細気管支です。丸く盛り上がった細胞はクラブ細胞。吸いこんだ細かな粒子が粘液にからまって固まり、線毛を止めています。吸う息と吐く息で、空気の流れが行き来します。吐く息のときに光を当てると、粒子がはがれやすくなります。":
"Operator here. This is a bronchiole, a narrow airway deep in the lung. The round, bulging cells are club cells. Tiny breathed-in particles got tangled in mucus and hardened, stopping the cilia. With each breath in and out, the air flows back and forth. Fire the beam while the breath goes out, and the particles come off more easily.",
"粒子のかたまり": "Particle clump",
"吸いこんだ粒子が、粘液と固まった塊です。光を当て続けて、ほどいてください。":
"This is a lump of breathed-in particles stuck together with mucus. Keep the beam on it to break it up.",
"すべての塊がほどけました。線毛が、粘液ごと粒子を喉へ送り返します。":
"All the clumps are broken up. The cilia send the particles, mucus and all, back to the throat.",
"細気管支の線毛が動きはじめました。空気の通り道が開きます。":
"The cilia in the bronchiole are moving again. The airway opens up.",
"空気の通り道が開きました": "The airway is open",
"吸いこんだ粒子と、固まった粘液": "Breathed-in particles and hardened mucus",
"吸いこんだ粒子が粘液と固まり、線毛を止めています。光を当て続けてほどいてください":
"Breathed-in particles have hardened with mucus and stopped the cilia. Keep the beam on them to break them up",
"線毛の停止": "Cilia stopped",
"炎症で線毛が寝て止まり、粘液が流れません":
"Inflammation made the cilia lie down and stop, so the mucus cannot flow",
"線毛の波の乱れ": "Cilia wave out of step",
"線毛が打つ拍子がそろわず、粘液を運べません":
"The cilia are not beating in step, so they cannot move the mucus",

# ---- 鼻・嗅上皮（olfactory.ts）----
"鼻・嗅上皮　においを感じる力の回復": "Nose, olfactory lining — restore the sense of smell",
"潜行士の身長 2µm ／ 嗅細胞の線毛 最大 約100µm": "Diver height 2µm / olfactory neuron cilia up to about 100µm",
"こちらオペレーター。鼻の奥の天井、嗅上皮です。粘液の中に寝そべる長い糸は、嗅細胞の線毛。まわりを支える支持細胞が傷み、嗅細胞が働けなくなっています。においの分子は小さすぎて見えないので、スーツが光の点で示します。":
"Operator here. This is the olfactory lining, on the ceiling at the back of the nose. The long threads lying in the mucus are the cilia of olfactory sensory neurons. The sustentacular cells that support them are damaged, so the neurons cannot work. Smell molecules are too small to see, so your suit shows them as points of light.",
"炎症の中心": "Center of inflammation",
"炎症の中心です。手当てを始めると、まわりへ炎症の波が広がります。嗅細胞を守りながら、ほどいてください。":
"This is a center of inflammation. Once you start treating it, waves of inflammation spread around it. Protect the olfactory neurons while you calm it down.",
"すべての炎症の中心がおさまりました。においの分子が、嗅細胞に届きます。":
"All the centers of inflammation have calmed down. Smell molecules reach the olfactory neurons.",
"嗅細胞が、においの分子をとらえました。信号が脳へ向かいます。":
"The olfactory neurons have caught the smell molecules. A signal heads to the brain.",
"においが戻りました": "The sense of smell is back",
"支持細胞の傷みと炎症": "Damaged sustentacular cells and inflammation",
"支持細胞が傷み、炎症が続いています。光を当て続けておさめてください（手当てを始めると、炎症の波が広がります）":
"The sustentacular cells are damaged and the inflammation keeps going. Keep the beam on it to calm it (once you start treating it, waves of inflammation spread)",
"炎症": "Inflammation",
"支持細胞が傷み、炎症が続いています": "The sustentacular cells are damaged and the inflammation keeps going",
"嗅細胞の働きの低下": "Weakened olfactory neurons",
"支える支持細胞が傷み、嗅細胞がにおいの分子をとらえられません":
"The supporting sustentacular cells are damaged, so the olfactory neurons cannot catch smell molecules",
}

P = [
 [r"塊がほどけて、光が奥へ通りはじめました。残りは (\d+) か所です。", "The clump broke up, and light is starting to pass deeper. $1 left."],
 [r"ドルーゼンが一つほどけました。残りは (\d+) つです。", "One patch of drusen is broken up. $1 left."],
 [r"塊がほぐれ、血が流れはじめました。残りの閉塞点は (\d+) か所です。スキャンで探してください。", "The clump loosened, and blood is starting to flow. $1 blockages left. Scan to find them."],
 [r"粘液栓がほどけました。線毛が打ちはじめます。残りは (\d+) か所です。", "The mucus plug broke up. The cilia start to beat. $1 left."],
 [r"せき止めがほどけ、流れが先へ進みました。残りは (\d+) か所です。", "The dam broke up, and the flow moves on. $1 left."],
 [r"塊がほどけました。粘液が粒子を運びはじめます。残りは (\d+) か所です。", "The clump broke up. The mucus starts carrying the particles away. $1 left."],
 [r"炎症の中心が一つおさまりました。残りは (\d+) か所です。", "One center of inflammation has calmed down. $1 left."],
]
