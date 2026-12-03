# 英語版の辞書：ステージ5「血管」（src/stages/vessel/*.ts）とステージ6「心臓」（src/stages/heart/*.ts）の語り・見出し。
# tools/en_ui.py がこのファイルの T と P を読みこんで src/data/en.json に足す。
T = {
# ---- 血管：共通 ----
"潜行士の身長 2µm ／ 壁ぎわの血漿の層 1〜3µm": "Diver height 2µm / plasma layer by the wall 1–3µm",
# ---- 血管 区域A：静脈の弁 ----
"静脈・弁　一方通行の回復": "Vein, valve — restore one-way flow",
"ゆるんだ弁": "Loose valve",
"こちらオペレーター。足の静脈に入りました。壁ぎわの、赤血球のいない血漿の層に降ります。":
"Operator here. You're inside a vein in the leg. Head down to the layer of plasma by the wall, where there are no red blood cells.",
"こちらオペレーター。足の静脈の中です。頭の上を、赤血球が流れていきます。前にあるポケットの形の膜が、静脈の弁。ゆるんで閉じきらず、心臓へ戻る血が逆にもどっています。弁の付け根に光を当てて、引きしめてください。":
"Operator here. You're inside a vein in the leg. Red blood cells are flowing over your head. The pocket-shaped flaps ahead are venous valves. They're loose and don't close all the way, so blood heading back to the heart is flowing backward. Shine the beam on the base of each valve to tighten it.",
"弁の付け根です。光を当て続けると、弁がしっかり閉じるようになります。":
"This is the base of a valve. Keep the beam on it, and the valve will close tightly again.",
"すべての弁が閉じるようになりました。血が、心臓の方へ一方通行で戻ります。":
"All the valves close again. Blood now flows one way, back toward the heart.",
"静脈の弁が戻りました。血がたまらずに、心臓へ戻っていきます。":
"The venous valves are working again. Blood no longer pools; it flows back to the heart.",
"一方通行が戻りました": "One-way flow restored",
"静脈の弁のゆるみ（逆流）": "Loose venous valves (backflow)",
"弁が閉じきらず、血が逆にもどっています。付け根に光を当て続けて、引きしめてください":
"The valve doesn't close all the way, so blood flows backward. Keep the beam on its base to tighten it",
"血のたまり": "Pooled blood",
"弁がゆるみ、血が逆にもどってたまっています": "The valve is loose, so blood flows backward and pools here",
"壁の傷み": "Damaged wall",
"内皮が傷み、壁がなめらかさを失っています": "The endothelium is damaged, and the wall has lost its smoothness",
"流れの乱れ": "Disturbed flow",
"狭くなった所で、血の流れが乱れています": "Blood flow is turbulent where the vessel is narrowed",
# ---- 血管 区域B：動脈のプラーク ----
"動脈・壁　なめらかさの回復": "Artery, wall — restore smoothness",
"プラーク": "Plaque",
"こちらオペレーター。足の動脈の中です。壁の下に脂質がたまって盛り上がったプラークが、血の通り道を狭めています。透けて見える丸い細胞は、脂質のしずくを抱えた泡沫細胞。光を当てて、小さくしてください。":
"Operator here. You're inside an artery in the leg. Fat (lipid) has built up under the wall into bumps called plaque, and they narrow the path for blood. The round see-through cells are foam cells, holding drops of lipid. Shine the beam on the plaque to shrink it.",
"プラークです。光を当て続けると、少しずつ小さくなります（本物は、ずっとゆっくりしか小さくなりません）。":
"This is plaque. Keep the beam on it, and it will slowly shrink. (Real plaque shrinks much, much more slowly.)",
"すべてのプラークが小さくなりました。血の通り道が広がります。":
"All the plaque has shrunk. The path for blood is wider now.",
"動脈の壁がなめらかになりました。血が、勢いよく流れていきます。":
"The artery wall is smooth again. Blood rushes through strongly.",
"血の通り道が広がりました": "The path for blood is wider",
"内皮の下（内膜の中）に脂質がたまったプラーク": "Plaque: lipid built up under the endothelium (inside the intima)",
"内膜の下に脂質がたまって盛り上がり、通り道を狭めています。光を当て続けて小さくしてください":
"Lipid has built up under the intima into a bump that narrows the path. Keep the beam on it to shrink it",
# ---- 血管 区域C：血栓 ----
"動脈・血栓　流れの回復": "Artery, thrombus — restore flow",
"血栓": "Thrombus",
"こちらオペレーター。プラークの覆いが破れた所に、血栓ができています。細い糸はフィブリン、とらえられた赤い円盤は赤血球、小さな板は血小板です。心臓が打つたびに、血栓が育とうとします。":
"Operator here. Where the cover of a plaque has torn, a thrombus (blood clot) has formed. The thin threads are fibrin, the trapped red discs are red blood cells, and the small plates are platelets. Every time the heart beats, the thrombus tries to grow.",
"血栓です。手当てを始めると、心臓が打つたびに血小板が集まる波が来ます。まわりを守りながら、フィブリンの網を溶かしてください。":
"This is a thrombus. Once you start healing it, a wave of gathering platelets comes with every heartbeat. Protect the area around you while you dissolve the fibrin net.",
"すべての血栓が溶けました。血が、足の先まで届きます。":
"Every thrombus has dissolved. Blood reaches all the way to the toes.",
"血栓が溶け、血が足の先まで流れはじめました。":
"The thrombus has dissolved, and blood is flowing all the way to the toes.",
"血の流れが戻りました": "Blood flow restored",
"破れたプラークにできた血栓": "A thrombus formed on a torn plaque",
"血栓（フィブリンの網）": "Thrombus (fibrin net)",
"フィブリンの網が赤血球と血小板をとらえ、通り道をふさいでいます。光を当て続けて溶かしてください（手当てを始めると、拍動のたびに血小板が集まる波が来ます）":
"A fibrin net has trapped red blood cells and platelets and is blocking the path. Keep the beam on it to dissolve it (once you start, a wave of gathering platelets comes with every heartbeat)",
# ---- 心臓 区域A：心内膜とプルキンエ線維 ----
"心室・内膜　合図の道の回復": "Ventricle, inner lining — restore the signal paths",
"途切れた合図の道": "Broken signal path",
"潜行士の身長 2µm ／ プルキンエ線維の太さ 約25µm": "Diver height 2µm / Purkinje fiber about 25µm thick",
"こちらオペレーター。血管を通って、心臓の左心室に入りました。内側の壁、心内膜に降ります。":
"Operator here. You've traveled through the blood vessels into the heart's left ventricle. Head down to the inner wall, the endocardium.",
"こちらオペレーター。左心室の内側の壁です。床の下を太く淡い線のように走るのが、プルキンエ線維。心臓の打つ合図を、心室じゅうへ速く配る道です。合図がところどころで途切れています。途切れた所に光を当てて、道をつないでください。":
"Operator here. This is the inner wall of the left ventricle. The thick, pale lines running under the floor are Purkinje fibers. They are paths that quickly carry the heart's beat signal all over the ventricle. The signal is broken in some places. Shine the beam on the breaks to connect the paths.",
"合図が途切れている所です。光を当て続けると、プルキンエ線維が合図を先へ渡せるようになります。":
"This is where the signal breaks. Keep the beam on it, and the Purkinje fiber will be able to pass the signal on again.",
"すべての合図の道がつながりました。打つたびに、光の波が心室じゅうへ広がります。":
"All the signal paths are connected. With every beat, a wave of light spreads across the ventricle.",
"合図の道がつながりました。心室の壁が、そろって縮みはじめます。":
"The signal paths are connected. The ventricle wall starts squeezing all together.",
"合図の道がつながりました": "Signal paths connected",
"プルキンエ線維の合図の途切れ": "Broken signals in the Purkinje fibers",
"プルキンエ線維が傷み、合図が先へ渡りません。光を当て続けて、道をつないでください":
"The Purkinje fiber is damaged, so the signal can't pass on. Keep the beam on it to connect the path",
"合図の弱まり": "Weak signal",
"合図がうまく届かず、壁がそろって縮めません": "The signal doesn't arrive well, so the wall can't squeeze all together",
"血のめぐりの不足": "Poor blood supply",
"血のめぐりが足りず、心筋が弱っています": "Not enough blood is reaching here, so the heart muscle is weak",
"リズムの乱れ": "Irregular rhythm",
"合図のずれで、縮むタイミングがそろっていません": "The signals are out of step, so the squeezing isn't in time",
# ---- 心臓 区域B：心筋の並び ----
"心筋・線維　そろった収縮の回復": "Heart muscle, fibers — restore squeezing together",
"線維化": "Fibrosis",
"潜行士の身長 2µm ／ サルコメア 約2µm ／ 心筋細胞の太さ 約16µm":
"Diver height 2µm / sarcomere about 2µm / cardiomyocyte about 16µm thick",
"こちらオペレーター。心筋の中、筋の層のすき間です。足もとの太い柱一本一本が、心筋細胞。細かい横縞はサルコメアで、ちょうど潜行士の身長くらいの間隔です。白っぽい糸の束は、コラーゲンがたまった線維化。合図をさえぎっています。":
"Operator here. You're inside the heart muscle, in a gap between muscle layers. Each thick column at your feet is a cardiomyocyte. The fine cross stripes are sarcomeres, spaced about as far apart as a diver is tall. The whitish bundles of thread are fibrosis, where collagen has built up. They are blocking the signal.",
"線維化です。光を当て続けると、コラーゲンの束がほどけ、合図が通るようになります（本物の傷あとは消えません）。":
"This is fibrosis. Keep the beam on it, and the collagen bundles will come loose so the signal can pass. (Real scars don't go away.)",
"すべての線維化がほどけました。合図の波が、心筋をそろって縮ませます。":
"All the fibrosis has come loose. The signal wave makes the heart muscle squeeze all together.",
"心筋がそろって縮むようになりました。横縞が、打つたびにいっせいに縮みます。":
"The heart muscle squeezes all together again. With every beat, the cross stripes shorten at the same time.",
"そろった収縮が戻りました": "Squeezing together restored",
"コラーゲンがたまった線維化": "Fibrosis: built-up collagen",
"線維化（コラーゲンの束）": "Fibrosis (collagen bundles)",
"心筋のあいだにコラーゲンがたまり、合図が通りません。光を当て続けて、ほどいてください":
"Collagen has built up between the heart muscle cells, so the signal can't pass. Keep the beam on it to loosen it",
# ---- 心臓 区域C：傷あとの迷路 ----
"心筋・傷あと　規則正しい拍の回復": "Heart muscle, scar — restore a steady beat",
"渦の通り道": "Swirl path",
"潜行士の身長 2µm ／ 生き残った心筋の帯 約20µm〜（心筋細胞の束）":
"Diver height 2µm / surviving heart-muscle bands about 20µm and up (bundles of cardiomyocytes)",
"こちらオペレーター。昔の傷あとの中です。コラーゲンの原の中に、細い心筋の帯が波打ちながら残っています。中央の傷あとのまわりを、合図がぐるぐる回り続けて、余計な拍を作っています。渦の通り道に光を当てて、止めてください。":
"Operator here. You're inside an old scar. Thin, wavy bands of heart muscle remain in a field of collagen. Around the scar in the middle, the signal keeps going round and round, making extra beats. Shine the beam on the swirl paths to stop it.",
"渦の通り道です。手当てを始めると、余計な拍のたびに乱れの波が来ます。まわりを守りながら、光を当て続けてください。":
"This is a swirl path. Once you start healing it, a wave of disorder comes with every extra beat. Protect the area around you and keep the beam on it.",
"渦が止まりました。合図は、洞結節からの規則正しい拍だけになります。":
"The swirl has stopped. Now the only signal is the steady beat from the sinus node.",
"渦が止まり、心臓が規則正しく打ちはじめました。":
"The swirl has stopped, and the heart is beating steadily.",
"規則正しい拍が戻りました": "A steady beat is back",
"傷あとのまわりを回る合図（リエントリー）": "A signal circling around the scar (reentry)",
"渦の通り道（遅く伝わる所）": "Swirl path (where the signal travels slowly)",
"傷あとの中で合図がジグザグに遅れて伝わり、回り続けています。光を当て続けて整えてください（手当てを始めると、余計な拍のたびに乱れの波が来ます）":
"Inside the scar, the signal zigzags and arrives late, so it keeps circling. Keep the beam on it to set it right (once you start, a wave of disorder comes with every extra beat)",
}
P = [
 [r"弁が一枚、しっかり閉じるようになりました。残りは (\d+) か所です。", "One valve now closes tightly. $1 left."],
 [r"プラークが小さくなり、壁がなめらかになりました。残りは (\d+) か所です。", "The plaque has shrunk, and the wall is smooth. $1 left."],
 [r"血栓が一つ溶けました。残りは (\d+) か所です。", "One thrombus has dissolved. $1 left."],
 [r"合図の道が一本つながりました。残りは (\d+) か所です。", "One signal path is connected. $1 left."],
 [r"線維化が一つほどけ、合図が通りました。残りは (\d+) か所です。", "One patch of fibrosis has come loose, and the signal gets through. $1 left."],
 [r"渦の通り道が一つ整いました。残りは (\d+) か所です。", "One swirl path is set right. $1 left."],
]
