# 英語版の辞書：ステージ7「脳」の区域、区域の名前（zone.ts）、決まった言葉（lines.ts）、
# 画面版の知らせ・案内（main.ts のうち en_ui.py にないもの）、読み込み中の豆知識（ui.ts の TIPS_BY）。
# tools/en_ui.py が読み込んで src/data/en.json に足す。
T = {
"ゆっくり歩く：オフ": "Walk slowly: off",
"ゆっくり歩く（切りかえ）": "Walk slowly (toggle)",
"光の柱の所に「くすりの泡」があります。拾って、閉塞点か暗く濁った所まで運んでみよう": "There is a medicine bubble where the pillar of light stands. Pick it up and carry it to a blockage or a dark, cloudy place.",
"くすりの泡を拾った！ 閉塞点か、暗く濁った所まで運ぶと、はじけて治します": "You picked up the medicine bubble! Carry it to a blockage or a dark, cloudy place and it will burst and heal.",
"くすりの泡がはじけた！ まわりが一気に治りました": "The medicine bubble burst! The area around you healed all at once.",
"くすりの泡がはじけた！ 塊が半分ほぐれました": "The medicine bubble burst! The blockage is half undone.",
"光の波が来ます。「上へ」で泳ぐと、よけられます": "A wave of light is coming. Tap Up to swim and dodge it.",
"よけた！ 波は床の上を走ります": "Dodged! The wave only travels along the floor.",
"光る輪は、心臓の拍に合わせて光ります。光った瞬間に当てると、よくほぐれます": "The glowing ring flashes with the heartbeat. Hit it the moment it lights up to loosen the clump faster.",
"光る輪は、息のようにゆっくり左右にゆれます。追いかけて当てつづけよう": "The glowing ring sways slowly left and right, like breathing. Follow it and keep your light on it.",
# ---- 脳：区域A 血液脳関門 ----
"脳・毛細血管　関門の回復": "Brain, capillaries — restore the barrier",
"関門のすき間": "Barrier gap",
"潜行士の身長 2µm ／ 脳の毛細血管の太さ 約6µm": "Diver height 2µm / brain capillary about 6µm wide",
"こちらオペレーター。最後の器官、脳に入ります。灯先生の意識は、まだ戻っていません。大脳の表面の、毛細血管のそばに降ります。":
"Operator here. We're entering the last organ: the brain. Dr. Akari is still not awake. We'll go down next to a capillary on the surface of the brain.",
"こちらオペレーター。大脳の灰白質です。足もとの管は脳の毛細血管で、赤血球より細いので、赤血球は形を変えながら通ります。管を覆う平たい板は、アストロサイトの終足。血の中のものを脳へ入れすぎない関門を支えています。ところどころ、すき間から漏れています。光を当てて、関門をふさいでください。":
"Operator here. This is the brain's gray matter. The tube under your feet is a brain capillary. It is thinner than a red blood cell, so red blood cells change shape to squeeze through. The flat plates covering the tube are astrocyte end-feet. They help hold up a barrier that keeps too much from the blood out of the brain. In some places, things are leaking through gaps. Shine your beam to seal the barrier.",
"関門のすき間です。光を当て続けると、内皮細胞のすき間が閉じ直し、終足も管を覆い直して、漏れが止まります。":
"This is a gap in the barrier. Keep shining your beam. The gaps between the endothelial cells will close again, the end-feet will cover the tube again, and the leak will stop.",
"すべてのすき間がふさがりました。脳のまわりが、静かで澄んだ状態に戻ります。":
"Every gap is sealed. The brain's surroundings become calm and clear again.",
"血液脳関門が戻りました。神経細胞のまわりが、落ち着いた状態になります。":
"The blood–brain barrier is back. Things around the neurons are calm again.",
"関門が戻りました": "The barrier is restored",
"血液脳関門のすき間（漏れ）": "Gaps in the blood–brain barrier (leaks)",
"終足が管から離れ、血の中のものが漏れています。光を当て続けて、ふさいでください":
"The end-feet have come off the tube, and things from the blood are leaking out. Keep shining your beam to seal it",
# ---- 脳：区域B 神経細胞の森 ----
"脳・皮質　回路の回復": "Brain, cortex — restore the circuits",
"切れた回路": "Broken circuit",
"潜行士の身長 2µm ／ 神経細胞の体 約20µm ／ とげ 約1µm": "Diver height 2µm / neuron body about 20µm / spine about 1µm",
"こちらオペレーター。神経細胞の森です。上へまっすぐ伸びる幹は、錐体細胞の樹状突起。表面の小さなきのこの形は、ほかの細胞から信号を受け取るとげです。とげが消え、信号が届かなくなった細胞があります。光を当てて、回路をつないでください。":
"Operator here. This is the forest of neurons. The trunks reaching straight up are dendrites of pyramidal cells. The tiny mushroom shapes on them are spines that catch signals from other cells. Some cells have lost their spines, and signals can't reach them anymore. Shine your beam to connect the circuits.",
"回路が切れた細胞です。光を当て続けると、とげが戻り、信号が届くようになります。":
"This cell's circuit is broken. Keep shining your beam. Its spines will come back, and signals will reach it again.",
"すべての回路がつながりました。信号の光が、森じゅうを行き交います。":
"Every circuit is connected. Flashes of signals travel all through the forest.",
"神経細胞の回路がつながりました。森じゅうで、信号の光が行き交います。":
"The neuron circuits are connected. Flashes of signals travel all through the forest.",
"回路がつながりました": "The circuits are connected",
"とげの消えた、切れた回路": "Broken circuits that lost their spines",
"切れた回路（とげの消えた細胞）": "Broken circuit (a cell that lost its spines)",
"とげが消え、ほかの細胞からの信号を受け取れません。光を当て続けて、回路をつないでください":
"Its spines are gone, so it can't receive signals from other cells. Keep shining your beam to connect the circuit",
# ---- 脳：区域C アミロイドβのかたまり ----
"脳・皮質　沈着物の除去": "Brain, cortex — clear the deposits",
"潜行士の身長 2µm ／ かたまり 数µm〜約200µm": "Diver height 2µm / plaques a few µm to about 200µm",
"こちらオペレーター。沈着物のある所です。粒の集まったぼやけた輪が、アミロイドβのかたまり。中に、ふくれた神経の突起が見えます。まわりで丸くなって群がっているのは、ミクログリアです。光を当てて、かたまりを溶かしてください。":
"Operator here. This is where the deposits are. The blurry rings made of gathered grains are amyloid-beta plaques. Inside, you can see swollen nerve branches. The round cells crowding around them are microglia. Shine your beam to melt the plaques.",
"アミロイドβのかたまりです。手当てを始めると、乱れた信号の波が来ます。まわりを守りながら、光を当て続けてください（本物のかたまりを溶かす方法として描いているのではありません）。":
"This is an amyloid-beta plaque. When you start healing it, waves of jumbled signals will come. Protect the area around you and keep shining your beam. (This is not shown as a real way to melt plaques.)",
"すべてのかたまりが溶けました。信号が、脳じゅうへ届きはじめます。":
"Every plaque has melted. Signals are starting to reach the whole brain.",
"沈着物が消え、脳じゅうに信号が戻りました。……灯先生の脳波が、変わりはじめます。":
"The deposits are gone, and signals are back all over the brain. ……Dr. Akari's brain waves are starting to change.",
"意識が戻ります": "She is waking up",
"アミロイドβのかたまりと、まわりの炎症": "Amyloid-beta plaques and the inflammation around them",
"細い線維の粒が集まり、まわりの神経の突起がふくれています。光を当て続けて溶かしてください（手当てを始めると、乱れた信号の波が来ます）":
"Grains of thin fibers have clumped together, and the nerve branches around them are swollen. Keep shining your beam to melt it. (When you start healing, waves of jumbled signals will come.)",
"漏れ": "Leak",
"信号の弱まり": "Weak signals",
"関門のすき間から、血の中のものが漏れています": "Things from the blood are leaking through gaps in the barrier",
"信号がうまく伝わらず、回路が働いていません": "Signals aren't getting through, so the circuit isn't working",
"炎症": "Inflammation",
"ミクログリアが騒ぎ、まわりが落ち着いていません": "The microglia are stirred up, and the area isn't calm",

# ---- 区域の名前（zone.ts） ----
"区域A　網膜の内側の面": "Zone A: Inner surface of the retina",
"区域B　水晶体": "Zone B: The lens",
"区域C　視細胞の森　→　病巣の核：黄斑の中心": "Zone C: Forest of photoreceptors → Sick core: center of the macula",
"区域A　線毛の森": "Zone A: Forest of cilia",
"区域B　粘液の川": "Zone B: River of mucus",
"区域C　嗅上皮　→　病巣の核：炎症の中心": "Zone C: Olfactory lining → Sick core: center of the inflammation",
"区域A　細気管支": "Zone A: Bronchiole",
"区域B　肺胞の中": "Zone B: Inside an alveolus",
"区域C　肺胞の壁　→　病巣の核：炎症の芯": "Zone C: Alveolus wall → Sick core: heart of the inflammation",
"区域A　絨毛の草原（小腸）": "Zone A: Meadow of villi (small intestine)",
"区域B　大腸の粘液": "Zone B: Mucus of the large intestine",
"区域C　陰窩　→　病巣の核：炎症の芯": "Zone C: Crypt → Sick core: heart of the inflammation",
"区域A　静脈の弁": "Zone A: Venous valve",
"区域B　動脈のプラーク": "Zone B: Plaque in an artery",
"区域C　血栓　→　病巣の核": "Zone C: Blood clot → Sick core",
"区域A　心内膜とプルキンエ線維": "Zone A: Heart lining and Purkinje fibers",
"区域B　心筋の並び": "Zone B: Rows of heart muscle",
"区域C　傷あとの迷路　→　病巣の核：渦をまく信号": "Zone C: Maze of scars → Sick core: swirling signals",
"区域A　血液脳関門": "Zone A: Blood–brain barrier",
"区域B　神経細胞の森": "Zone B: Forest of neurons",
"区域C　アミロイドβのかたまり　→　病巣の核": "Zone C: Amyloid-beta plaques → Sick core",

# ---- 決まった言葉（lines.ts） ----
"患者の視界です。ぼやけていた光が、少しずつ形を結びはじめました。": "This is the patient's view. The blurry light is slowly starting to take shape.",
"患者の視界です。ぼやけていた光が、くっきりと形を結びました。": "This is the patient's view. The blurry light has come into sharp focus.",
"患者の感じる匂いが、少しずつ戻ってきました。": "The patient's sense of smell is slowly coming back.",
"患者が、深く息を吸いこみました。朝の空気の匂いが、色をともなって戻ってきます。": "The patient took a deep breath. The smell of morning air comes back, full of color.",
"患者の呼吸が、少しずつ深くなってきました。": "The patient's breathing is slowly getting deeper.",
"患者が、ゆっくりと深く息をしています。胸いっぱいに、空気が届いています。": "The patient is breathing slowly and deeply. Air is filling her whole chest.",
"患者のおなかの痛みが、少しやわらいできました。": "The patient's tummy ache is easing a little.",
"患者が、ほっと息をつきました。おなかが落ち着き、食欲が戻ってきます。": "The patient let out a sigh of relief. Her tummy is calm, and her appetite is coming back.",
"患者の足に、少しずつ温かさが戻ってきました。": "Warmth is slowly coming back to the patient's legs.",
"患者の足がぽかぽかと温まり、足首の脈が、はっきりと打っています。": "The patient's legs are nice and warm, and the pulse at her ankle beats clearly.",
"患者の心電図の波が、少しずつそろってきました。": "The waves on the patient's ECG are slowly becoming even.",
"患者の心臓が、規則正しく、力強く打っています。心電図の波も、きれいにそろいました。": "The patient's heart is beating steadily and strongly. The ECG waves are neat and even.",
"患者の脳波に、細かく速い波が混じりはじめました。呼びかけに、まぶたがかすかに動きます。": "Small, fast waves are starting to appear in the patient's brain waves. When we call her name, her eyelids move a tiny bit.",
"……灯先生が、目を開けました。": "……Dr. Akari has opened her eyes.",
"……ここは、研究室か。私は、ずいぶん長く眠っていたようだね。……これは、スーツの記録映像かい。": "……Is this the lab? It seems I've been asleep for a very long time. ……Is this the suit's recorded video?",
"目の奥で、光を受け取る細胞たちだ。講義で話した、あの森だよ。": "These are the cells at the back of the eye that catch light. That's the forest I talked about in my lectures.",
"鼻の線毛が、波のようにそろって打っている。ほこりを外へ運ぶ、小さな手の列だ。": "The cilia in the nose are beating together like a wave. They're rows of tiny hands that carry dust outside.",
"肺胞の、ごく薄い膜。この膜ごしに、吸った息の酸素が血に移る。": "The very thin wall of an alveolus. Oxygen from each breath passes through it into the blood.",
"腸の中には、私たちと一緒に暮らす、たくさんの細菌がいる。": "Inside the gut live lots of bacteria that share our lives with us.",
"心臓では、ひとつの合図が、たくさんの細胞をそろって縮ませる。": "In the heart, one signal makes many cells squeeze together at once.",
"そして、神経細胞の森。いまこの瞬間も、信号が行き交っている。": "And the forest of neurons. Even right now, signals are traveling back and forth.",
"ありがとう。君が見てきたものは、どれも、本物の体の中にあるものだ。": "Thank you. Everything you saw is something that really exists inside the body.",
"こちらオペレーター。網膜の内側の面に着きました。浄化で、流れを取り戻してください。": "Operator here. We've reached the inner surface of the retina. Use your cleansing beam to get the flow going again.",
"この声で読み上げます。": "This voice will read aloud.",

# ---- 画面版の知らせ・案内（main.ts） ----
"描画が止まりました（端末の負担が大きかったようです）。進み具合は保存されています。": "The graphics stopped (your device may have been working too hard). Your progress is saved.",
"読み込み直す": "Reload",
"操作の案内を、もう一度はじめから出します": "The control tips will show again from the start",
"端末の情報をコピーしました。報告に貼り付けてください": "Device info copied. Please paste it into your report",
"コピーできませんでした": "Couldn't copy",
"描画の準備をしています": "Getting the graphics ready",
"区域を組み立てています": "Building the zone",
"潜行士の準備をしています": "Getting the diver ready",
"次に読み込んだときから反映されます": "This takes effect the next time the page loads",
"キーを押してください…": "Press a key…",
"変えずに戻しました": "Left unchanged",
"元に戻しました": "Reset to default",
"カードをタップで閉じる ／ 図鑑に登録しました": "Tap the card to close / Added to the atlas",
"Y：閉じる ／ 図鑑に登録しました": "Y: close / Added to the atlas",
"E：閉じる　R：もう一度 ／ 図鑑に登録しました": "E: close   R: replay / Added to the atlas",
"語りの履歴（新しい順）": "Narration log (newest first)",
"まだありません": "Nothing yet",
"しばらく操作がなかったので、一時停止しました": "Paused because nothing happened for a while",
"コピーしました。別の端末の「読み込む」に貼り付けてください。": "Copied. Paste it into \"Import\" on your other device.",
"文字列を選んでコピーしてください。": "Please select the text and copy it.",
"いまの進み具合を、読み込んだ内容で置き換えますか？": "Replace your current progress with the imported data?",
"読み込めませんでした。書き出した文字列を、そのまま貼り付けてください。": "Couldn't import. Please paste the exported text exactly as it is.",
"患者の感じる におい": "What the patient smells",
"患者の呼吸": "Patient's breathing",
"患者のおなかの調子": "Patient's tummy",
"患者の足の血のめぐり": "Blood flow in the patient's legs",
"患者の心電図": "Patient's ECG",
"患者の脳波と反応": "Patient's brain waves and response",
"はっきり": "clear",
"目が動く": "eyes move",
"かすかに": "faint",
"ない": "none",
"リズム 正常": "Rhythm normal",
"リズム 少し乱れ": "Rhythm a little uneven",
"リズム 乱れ": "Rhythm uneven",
"正常の目安 60〜100回/分": "Normal range 60–100 /min",
"足先のあたたかさ": "Warmth of the toes",
"足首の脈": "Ankle pulse",
"おなかの痛み": "Tummy ache",
"食欲": "Appetite",
"正常の目安 呼吸 12〜20回/分・酸素 96〜99%": "Normal range: breathing 12–20 /min · oxygen 96–99%",
"この近くに大きな病巣はありません": "No big sick spots nearby",
"W A S D で進んでみましょう": "Try moving with W A S D",
"治療の記録": "Treatment record",
"塊のまわりの光る輪が弱いところ。狙うと速くほぐれます": "The glowing ring next to the clump is its weak spot. Aim there to break it up faster",
"自己ベスト更新！": "New personal best!",
"スキャンで閉塞点を先に見つけると、速く治せます": "Scan first to find the blockages, and you can heal faster",
"照準の輪が暖かい色の所を狙うと、ていねいさが上がります": "Aim where the target ring turns a warm color to raise your precision",
"左スティックで進んでみましょう": "Try moving with the left stick",
"画面の左側に触れて、指を動かすと進めます": "Touch the left side of the screen and move your finger to move around",
"マウスを動かすと、まわりを見回せます": "Move the mouse to look around",
"右スティックで、まわりを見回せます": "Use the right stick to look around",
"画面の右側をドラッグすると、まわりを見回せます": "Drag on the right side of the screen to look around",
"右クリック（または Q）でスキャン。病んでいる所がわかります": "Right click (or Q) to scan. It shows you where things are sick",
"LT でスキャン。病んでいる所がわかります": "Press LT to scan. It shows you where things are sick",
"「スキャン」を押すと、病んでいる所がわかります": "Press \"Scan\" to see where things are sick",
"左クリックを押し続けると、浄化の光で治せます": "Hold left click to heal with the cleansing beam",
"RT を押し続けると、浄化の光で治せます": "Hold RT to heal with the cleansing beam",
"「浄化」を押し続けると、光で治せます": "Hold \"Cleanse\" to heal with the beam",
"治療完了": "Treatment complete",
"目・鼻・肺・腸・血管・心臓・脳": "Eye · Nose · Lungs · Gut · Blood vessels · Heart · Brain",
"光の計算を準備しています": "Preparing the lighting",
"準備しています…": "Getting ready…",
"進み具合と図鑑を消して、はじめから遊びますか？（元に戻せません）": "Erase your progress and atlas and start over? (This can't be undone)",
"ネットにつながっていません。読み込み済みの区域は、そのまま遊べます": "You're offline. Zones that already loaded can still be played",
"ネットにつながりました": "Back online",
"コントローラーの接続が切れました。一時停止します": "The controller disconnected. Pausing the game",
"（A ボタンでも始まります）": "(You can also press the A button to start)",
"写真を保存しました": "Photo saved",
"この端末では写真を保存できませんでした": "Couldn't save the photo on this device",
"表示の不具合を避けるため、描画方式を WebGL 2 に切り替えました（設定で戻せます）": "To avoid display problems, the renderer was switched to WebGL 2 (you can change it back in Settings)",
"読み込みに失敗しました：": "Loading failed:",

# ---- 読み込み中の豆知識（ui.ts TIPS_BY） ----
"赤血球の直径は約7.8µm。網膜の毛細血管はそれより細い所があり、赤血球は形を変えて一列で通り抜けます。":
"A red blood cell is about 7.8µm across. Some capillaries in the retina are thinner than that, so red blood cells change shape and pass through in single file.",
"生きた網膜は、ほぼ透明です。眼底が橙赤色に見えるのは、その奥の色素上皮と脈絡膜にある、色素と血液の色です。":
"A living retina is almost see-through. The back of the eye looks orange-red because of the pigment and blood in the pigment layer and the choroid behind it.",
"硝子体は98%以上が水。ごく細いコラーゲンの線維が、透明なゼリーの形を保っています。":
"The vitreous body is more than 98% water. Very thin collagen fibers keep this clear jelly in shape.",
"網膜の毛細血管の壁は、内皮細胞どうしが固く結びついた「関門」になっています。":
"In the walls of the retina's capillaries, the endothelial cells are tightly joined to make a \"barrier\".",
"線毛は長さ 約5〜7µm、太さは髪の毛の約300分の1。細胞の表面に生えた、細い毛のような突起です。":
"Cilia are about 5–7µm long and about 1/300 as thick as a hair. They are thin, hair-like parts sticking out from the cell surface.",
"線毛の中には、細い管が「9+2」の形に並んでいます。そのあいだのモーターのたんぱくが、毛を曲げます。":
"Inside each cilium, thin tubes are lined up in a \"9+2\" pattern. Motor proteins between them bend the hair.",
"肺胞は直径 約200µm。両方の肺に、約5億個あります（人により3億〜8億個ほど）。":
"An alveolus is about 200µm across. Both lungs together have about 500 million of them (around 300 to 800 million, depending on the person).",
"肺胞の壁の毛細血管は、赤血球とほぼ同じ太さ。赤血球は1秒足らずで通り抜けるあいだに、酸素を受け取ります。":
"The capillaries in the alveolus walls are about as wide as a red blood cell. Red blood cells pick up oxygen as they pass through in less than 1 second.",
"小腸の絨毛は、高さ 約0.5〜1mm、太さは髪の毛1本強。この草原が、腸の表面を何倍にも広げています。":
"The villi of the small intestine are about 0.5–1mm tall and a little thicker than one hair. This meadow makes the gut's surface many times bigger.",
"微絨毛は長さ 約1µm。吸収上皮細胞の頭の面に、ブラシの毛のようにびっしり並んでいます。":
"Microvilli are about 1µm long. They are packed tightly on top of each enterocyte, like the bristles of a brush.",
"静脈には、向かい合う2枚の薄い膜の扉があります。血液を心臓の方へだけ通し、逆戻りを防ぎます。":
"Veins have doors made of 2 thin flaps facing each other. They let blood go only toward the heart and stop it from flowing back.",
"フィブリンの糸は、太さ 約0.1µm。赤血球の約80分の1の細さで、血を止める網を編みます。":
"Fibrin threads are about 0.1µm thick, about 1/80 the width of a red blood cell. They weave a net that stops bleeding.",
"心筋細胞は、長さ 約100〜150µm。端どうしで隣とつながり、電気の合図を受けると、みんなでそろって縮みます。":
"Heart muscle cells are about 100–150µm long. They join their neighbors end to end, and when an electric signal arrives, they all squeeze together.",
"サルコメアは長さ 約2µm。潜行士の背丈とほぼ同じ間隔で並び、心臓の縞もようをつくります。":
"A sarcomere is about 2µm long. Sarcomeres line up at about the diver's height apart, making the heart's stripes.",
"プルキンエ線維は、心室の内側の壁のすぐ下を走り、合図を心室のすみずみへ届けます。":
"Purkinje fibers run just under the inner wall of the ventricles and carry the signal to every corner of them.",
"大脳皮質の錐体細胞の体は、約20µm。枝のような突起で合図を受け取り、1本の長い線で次の細胞へ送ります。":
"The body of a pyramidal cell in the cerebral cortex is about 20µm. It receives signals with branch-like arms and sends them to the next cell along one long wire.",
"脳の毛細血管は内径 約6µmで、赤血球より細い管です。壁のすき間はぴったり閉じています。":
"Brain capillaries are about 6µm wide inside, thinner than a red blood cell. The gaps in their walls are sealed tight.",
"ミクログリアは、脳の見張り役。細胞体は動かさず、細い枝だけを伸ばし縮めして、まわりを調べています。":
"Microglia are the brain's lookouts. They keep their cell bodies still and stretch and pull back only their thin branches to check their surroundings.",

# ---- 本物との違い（src/data/simplify.json の脳の区域と全区域共通。main.ts で「・」を付けて出す） ----
"・本物の脳の中は細胞の突起がすき間なく詰まり、歩ける空間はありません。組織の表面の通り道を進む、という作り事です。":
"• In a real brain, cell branches are packed with no gaps, so there is no space to walk. Moving along paths on the tissue surface is made up.",
"・本物の脳の中は細胞の突起がすき間なく詰まっています。信号の速さは、見えるよう実物よりずっとゆっくり描いています。":
"• In a real brain, cell branches are packed with no gaps. Signals are shown much slower than real so you can see them.",
"・かたまりを光で溶かすのは演出です。本物の脳では、こうした治療はまだできません。":
"• Melting plaques with light is just for the game. This kind of treatment can't be done in a real brain yet.",
"・潜行士・スーツ・浄化の光は作り事です。光で組織が治るのも演出です。":
"• The diver, the suit and the cleansing beam are made up. Healing tissue with light is just for the game, too.",
"・時間はゆっくり見ています（画面の左上の「知覚加速」）。":
"• You see time in slow motion (the \"perception boost\" at the top left of the screen).",
"・髄鞘に包まれた神経の線維では、信号は1秒に 数十〜100m 前後で伝わります。":
"• In nerve fibers wrapped in myelin, signals travel about several tens to 100m per second.",
"・脳の毛細血管の中の赤血球も、1秒に 約1mm ほどの速さで流れます。":
"• Red blood cells in brain capillaries also flow at about 1mm per second.",
}

P = [
 # 脳の区域：塊が一つ消えたとき
 [r"関門のすき間が一つふさがりました。残りは (\d+) か所です。", "One barrier gap is sealed. $1 left."],
 [r"回路が一つつながりました。残りは (\d+) か所です。", "One circuit is connected. $1 left."],
 [r"かたまりが一つ溶けました。ミクログリアが枝を伸ばし、見張りに戻ります。残りは (\d+) か所です。", "One plaque has melted. The microglia stretch out their branches and go back on watch. $1 left."],
 # キーの割り当て
 [r"(.+) は使えません（メニューの操作・移動に使うキーです）。ほかのキーを押してください", "{1} can't be used (it's for menus and moving). Please press another key"],
 [r"(.+?) を (.+?) に。(.+?) は (.+?) に入れ替えました", "{1} is now {2}. {3} was swapped to {4}"],
 [r"(.+?) を (.+?) にしました", "{1} is now {2}"],
 # 知らせ
 [r"実績「(.+?)」を手に入れました（(.+)）", "Achievement unlocked: \"{1}\" ({2})"],
 [r"解像度 ×([\d.]+)", "Res ×$1"],
 [r"コントローラーを認識しました（(.+)）", "Controller detected ($1)"],
 [r"内部エラー（(\d+)）([\s\S]*?)\s*— 設定で「描画方式：WebGL 2」「映像の仕上げ：切る」にすると直る場合があります",
  "Internal error ($1) $2 — setting \"Renderer: WebGL 2\" and \"Post-processing: Off\" in Settings may fix it"],
 [r"読み込みに失敗しました：([\s\S]*)", "Loading failed: $1"],
 # 操作の案内（キーの割り当てに合わせて変わる）
 [r"(.+?)：移動　(.+?)：走る　(.+?)／(.+?)：上へ／下へ泳ぐ　マウス：視点　左クリック長押し（(.+?)）：浄化　右クリック／(.+?)：スキャン　Tab：図鑑　(.+?)：視点　Esc／(.+?)：一時停止",
  "$1: move   {2}: run   {3} / {4}: swim up / down   Mouse: look   Hold left click ({5}): cleanse   Right click / {6}: scan   Tab: atlas   {7}: view   Esc / {8}: pause"],
 [r"(.+?) を押すと、ゆっくり歩けます（もう一度押すと、ふだんに戻ります）", "Press {1} to walk slowly (press it again to go back)"],
 [r"ゆっくり歩く：オン（もう一度 (.+?) で、ふだんの走りに戻ります）", "Walk slowly: on (press {1} again to go back to running)"],
 [r"(.+) で進んでみましょう", "Try moving with $1"],
 # 治療の記録（区域を治しきった画面）
 [r"時間 (\d+)分(\d+)秒（めやす (\d+)分）", "Time $1 min $2 s (target $3 min)"],
 [r"ていねいさ (\d+)%（光が病んだ所に当たった割合）", "Precision $1% (how much of your beam hit sick tissue)"],
 [r"いちばんの記録 (.+)", "Best record $1"],
 # 終わりの目印（HUD）
 [r"(.+) ([●○]+)（あと(\d+)つ）", "{1} $2 ($3 left)"],
[r"あと(\d+)秒はやく治すと、★がもう1つ", "Heal it $1 seconds faster to earn one more ★"],
 [r"あと約(\d+)分はやく治すと、★がもう1つ", "Heal it about $1 minutes faster to earn one more ★"],
 [r"ていねいさをあと(\d+)%上げると、★がもう1つ", "Raise your precision by $1% to earn one more ★"],
[r"光の波が来ます。(.+?) で上へ泳ぐと、よけられます", "A wave of light is coming. Press {1} to swim up and dodge it."],
 [r"この(.+?)のせいで、仕事ができなくて困っているんだ。ほぐしてくれる？", "This {1} is stopping us from doing our job. Can you clear it for us?"],
 [r"(.+) (●+)　あとは まわりを治しきろう", "{1} $2   Now heal everything around them"],
 [r"右クリック（または (.+)）でスキャン。病んでいる所がわかります", "Right click (or {1}) to scan. It shows you where things are sick"],
 # 全身マップ
 [r"(.+)（ステージ(\d+)）", "{1} (Stage $2)"],
 [r"(.+)。（これから作るステージです）", "{1}. (This stage is coming soon.)"],
 # 患者の様子（画面の小窓）
 [r"呼びかけへの反応：(.+)", "Response when called: {1}"],
 [r"心拍 (\d+)回/分　(.+)", "Heart rate $1 /min   {2}"],
 [r"呼吸 (\d+)回/分　酸素 (\d+)%", "Breathing $1 /min   Oxygen $2%"],
 # スキャン診断
 [r"病巣(\d+)", "Sick spot $1"],
 [r"(.+?)　健康度 (\d+)%・(\d+)µm", "{1}   health $2% · $3µm"],
 [r"(.+?)　(\d+)µm", "{1}   $2µm"],
 [r"区域の回復 (\d+)%　／　主な原因：(.+)", "Zone recovery $1%  /  Main cause: {2}"],
 # 区域を治したとき・タイトル
 [r"次は (.+) です。", "Next: {1}."],
 [r"ステージ(\d+)「(.+)」の治療が終わりました。全身マップで、次の器官を選べます。", "Stage $1 ({2}) is healed. Choose the next organ on the body map."],
 [r"つづきから（(.+)）", "Continue ({1})"],
 [r"治した区域 (\d+) / (\d+)　・　図鑑 (\d+) / (\d+)", "Zones healed $1 / $2  ·  Atlas $3 / $4"],
]
