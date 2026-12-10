// 話し手の似顔絵（キャラクター⑥）。字幕の頭に小さく出す。平たい絵で、まばたき（.eyes）と、話している間の口の動き（.mouth）を CSS で付ける。
//   オペレーター：灯先生と同じ研究室の医師（Docs/GDD.md）。名前・性別は物語で決めていないので、短い髪・白衣・ヘッドセットで「研究室の医師」と分かる姿にする。
//   灯先生：全身マップの模型と同じ、銀髪のボブと丸い眼鏡、患者衣。
// 表情（キャラクター⑫、動き⑳で驚きと強さの段階を追加）：.brows（まゆ）・.ej（にっこりの目）・.smile（笑った口）・.sweat（汗）・.ck（ほお）・.spk2（きらきら）を
//   CSS で出し分ける（#subs[data-mood]＝normal／joy／worry／surprise、data-lv＝1 ふつう／2 強い）。
// 胸のバッジは研究室のしるし（灯の炎）＝主人公のスーツの胸のしるしと同じ。
const BADGE = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="2.4" fill="#2a1a3a"/><path d="M${x} ${y - 1.6}c.9 1.1 1.4 1.8 1.4 2.6a1.4 1.4 0 0 1-2.8 0c0-.8.5-1.5 1.4-2.6z" fill="#ffc890"/>`;
export const OP_SVG = `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="24" fill="#123039"/>
<path d="M5 48c2-9 9-13.5 19-13.5S41 39 43 48z" fill="#eef4f6"/><path d="M19 35l5 7 5-7" fill="none" stroke="#9fb3bc" stroke-width="1.2"/><path d="M20.5 30h7v5.5l-3.5 2.5-3.5-2.5z" fill="#e9b892"/>
${BADGE(33, 41)}
<circle cx="24" cy="22" r="10" fill="#f0c7a2"/><path d="M13.6 21.5c0-7.4 4.6-11.4 10.4-11.4s10.4 4 10.4 11.4c-1.6-3.6-5.2-5.6-10.4-5.6s-8.8 2-10.4 5.6z" fill="#3b2a22"/>
<g class="ck"><circle cx="18.6" cy="26" r="1.6" fill="#f2a29a" opacity=".55"/><circle cx="29.4" cy="26" r="1.6" fill="#f2a29a" opacity=".55"/></g>
<g class="eyes"><ellipse cx="20.2" cy="22.6" rx="1.25" ry="1.45" fill="#2a1d18"/><ellipse cx="27.8" cy="22.6" rx="1.25" ry="1.45" fill="#2a1d18"/></g>
<ellipse class="mouth" cx="24" cy="27.6" rx="2.1" ry=".9" fill="#9a4a3e"/>
<g class="brows" stroke="#3b2a22" stroke-width="1.1" stroke-linecap="round"><path class="brL" d="M18.7 19.5h3"/><path class="brR" d="M26.3 19.5h3"/></g>
<g class="ej" fill="none" stroke="#2a1d18" stroke-width="1.2" stroke-linecap="round"><path d="M19 23.2q1.2-1.5 2.4 0M26.6 23.2q1.2-1.5 2.4 0"/></g>
<path class="sweat" d="M32.2 17.2c.9 1.3 1.4 2.1 1.4 2.8a1.4 1.4 0 0 1-2.8 0c0-.7.5-1.5 1.4-2.8z" fill="#9fe3ff"/>
<path class="smile" d="M21.4 26.9q2.6 2.3 5.2 0" fill="none" stroke="#9a4a3e" stroke-width="1.2" stroke-linecap="round"/>
<path class="frown" d="M21.9 28.7q2.1-1.5 4.2 0" fill="none" stroke="#9a4a3e" stroke-width="1.2" stroke-linecap="round"/>
<path class="tear" d="M19.5 24.6c.6.9.9 1.4.9 1.9a.9.9 0 0 1-1.8 0c0-.5.3-1 .9-1.9z" fill="#9fe3ff"/>
<g class="spk2" fill="#ffe7a8"><path d="M37.5 11l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/><path d="M9.8 14.5l.5 1.4 1.4.5-1.4.5-.5 1.4-.5-1.4-1.4-.5 1.4-.5z"/></g>
<path d="M12.6 22a11.4 11.4 0 0 1 22.8 0" fill="none" stroke="#7fe0d2" stroke-width="1.7"/><rect x="11" y="19.5" width="3.6" height="6.6" rx="1.8" fill="#7fe0d2"/><path d="M13.2 26q.8 4.6 6 4.8" fill="none" stroke="#7fe0d2" stroke-width="1.3"/><circle cx="19.6" cy="30.8" r="1.1" fill="#7fe0d2"/></svg>`;
// オペレーターの全身（キャラクター③ 2026-12-10）：今までは字幕の似顔絵（顔と肩）だけで、全身の姿が無かった。区域を治しきった画面に、
//   白衣・ヘッドセット・手もとの記録板（タブレット）を持った全身の姿で出て、片手を大きく振って喜ぶ（腕は .wv、CSS で振る）。顔は似顔絵と同じ形のにっこり顔
export const OP_FULL_SVG = `<svg viewBox="0 0 64 128" aria-hidden="true">
<path d="M25 82h6l-.6 31h-4.8zM33 82h6l-.6 31h-4.8z" fill="#34495e"/><ellipse cx="27.6" cy="114.4" rx="4.8" ry="2.3" fill="#1d2731"/><ellipse cx="36.4" cy="114.4" rx="4.8" ry="2.3" fill="#1d2731"/>
<path d="M20.5 38.5q-4.5 10-3.8 21.5" fill="none" stroke="#e3ecf0" stroke-width="5.4" stroke-linecap="round"/>
<path d="M20 36q12-5 24 0l4 50q-16 4-32 0z" fill="#eef4f6"/><path d="M32 45v40" stroke="#c9d6dc" stroke-width=".9"/><path d="M27.5 35.5l4.5 9 4.5-9" fill="none" stroke="#9fb3bc" stroke-width="1.1"/>
${BADGE(38.5, 50)}
<g transform="rotate(-14 16.5 60)"><rect x="11.5" y="53.5" width="10" height="13" rx="1.3" fill="#123039" stroke="#7fe0d2" stroke-width=".8"/><path d="M13.5 57.5h6M13.5 60h4.5M13.5 62.5h5.2" stroke="#7fe0d2" stroke-width=".7" opacity=".8"/></g><circle cx="17.6" cy="61" r="2.4" fill="#f0c7a2"/>
<g class="wv"><path d="M43.5 38.5q6.2-6 7.2-17" fill="none" stroke="#eef4f6" stroke-width="5.4" stroke-linecap="round"/><circle cx="50.9" cy="18.6" r="2.7" fill="#f0c7a2"/></g>
<rect x="29" y="28" width="6" height="7" fill="#e9b892"/>
<g transform="translate(8 -2)"><circle cx="24" cy="22" r="10" fill="#f0c7a2"/><path d="M13.6 21.5c0-7.4 4.6-11.4 10.4-11.4s10.4 4 10.4 11.4c-1.6-3.6-5.2-5.6-10.4-5.6s-8.8 2-10.4 5.6z" fill="#3b2a22"/>
<circle cx="18.6" cy="26" r="1.6" fill="#f2a29a" opacity=".75"/><circle cx="29.4" cy="26" r="1.6" fill="#f2a29a" opacity=".75"/>
<g fill="none" stroke="#2a1d18" stroke-width="1.2" stroke-linecap="round"><path d="M19 23.2q1.2-1.5 2.4 0M26.6 23.2q1.2-1.5 2.4 0"/></g>
<g stroke="#3b2a22" stroke-width="1.1" stroke-linecap="round"><path d="M18.7 18.8h3M26.3 18.8h3"/></g>
<path d="M21.2 26.6q2.8 2.8 5.6 0z" fill="#9a4a3e"/>
<path d="M12.6 22a11.4 11.4 0 0 1 22.8 0" fill="none" stroke="#7fe0d2" stroke-width="1.7"/><rect x="11" y="19.5" width="3.6" height="6.6" rx="1.8" fill="#7fe0d2"/><path d="M13.2 26q.8 4.6 6 4.8" fill="none" stroke="#7fe0d2" stroke-width="1.3"/><circle cx="19.6" cy="30.8" r="1.1" fill="#7fe0d2"/></g></svg>`;
/** VR の板に描く全身の姿（CSS が効かないので、振る腕の角度 a°を焼きこんだ独立した SVG にする） */
export const opFullSVG = (a: number) => OP_FULL_SVG.replace('<g class="wv">', `<g class="wv" transform="rotate(${a} 43.5 38.5)">`).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="512" ');
// 灯先生の顔の窓（キャラクター⑯）：全身マップの模型の顔は小さいので、横に大きな顔を出す。AKARI_SVG に、開いた目（.eo）・閉じたまぶた（.ez）・
//   結んだ口（.mf）・眠りの「z」（.zz）を足したもの。どれを見せるかは #akf[data-st]（sleep／peek／awake）と .bl（まばたき）・.pk（まぶたが少し開く）で CSS が決める
const AK_FACE = `<g class="eo"><ellipse cx="20.2" cy="23.2" rx="1.35" ry="1.6" fill="#3a2a22"/><ellipse cx="27.8" cy="23.2" rx="1.35" ry="1.6" fill="#3a2a22"/><circle cx="20.7" cy="22.6" r=".45" fill="#fff"/><circle cx="28.3" cy="22.6" r=".45" fill="#fff"/></g>
<g class="ez" fill="none" stroke="#3a2a22" stroke-width="1.2" stroke-linecap="round"><path d="M18.6 23.6q1.6 1.2 3.2 0M26.2 23.6q1.6 1.2 3.2 0"/></g>
<path class="mf" d="M22.2 28.6h3.6" stroke="#9a5a48" stroke-width="1.1" stroke-linecap="round"/>
<g class="zz" fill="#bfe3ea" font-family="sans-serif" font-weight="700"><text x="35" y="15" font-size="5">z</text><text x="39" y="10" font-size="3.6">z</text></g>`;
export const AKARI_SVG = `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="24" fill="#2b2418"/>
<path d="M5 48c2-9 9-13.5 19-13.5S41 39 43 48z" fill="#bfe3ea"/><path d="M19.5 34.5l4.5 5.5 4.5-5.5" fill="none" stroke="#86b9c4" stroke-width="1.2"/><path d="M20.5 30h7v5l-3.5 2.5-3.5-2.5z" fill="#e2b48e"/>
<circle cx="24" cy="10.6" r="3.4" fill="#e6e8ef"/>
<path d="M12.6 30c-1-4-1.4-8-.6-11.6C13.4 12.6 18 10 24 10s10.6 2.6 12 8.4c.8 3.6.4 7.6-.6 11.6h-2.4V21c-2.4-2.6-5.6-4.2-9-4.2s-6.6 1.6-9 4.2v9z" fill="#e6e8ef"/>
<circle cx="24" cy="23" r="9.4" fill="#ecc3a0"/><path d="M14.6 21.6c1.6-3.6 5-5.6 9.4-5.6s7.8 2 9.4 5.6c-2.2-1.6-5.4-2.6-9.4-2.6s-7.2 1-9.4 2.6z" fill="#e6e8ef"/>
<g class="eyes"><path d="M18.6 23.6q1.6-1.4 3.2 0M26.2 23.6q1.6-1.4 3.2 0" fill="none" stroke="#3a2a22" stroke-width="1.2" stroke-linecap="round"/></g>
<circle cx="20.2" cy="23.2" r="3.2" fill="none" stroke="#fff" stroke-width=".9"/><circle cx="27.8" cy="23.2" r="3.2" fill="none" stroke="#fff" stroke-width=".9"/><path d="M23.4 23h1.2" stroke="#fff" stroke-width=".9"/>
<path d="M17.6 27.6l1.4-.4M30.4 27.6l-1.4-.4" stroke="#c99a7c" stroke-width=".7"/>
<path class="mouth" d="M21.6 28.4q2.4 1.8 4.8 0" fill="none" stroke="#9a5a48" stroke-width="1.1" stroke-linecap="round"/>
${BADGE(32.5, 41)}</svg>`;

export const AKARI_FACE_SVG = AKARI_SVG.replace('</svg>', `${AK_FACE}</svg>`);

// VR の字幕の板に描く似顔絵（キャラクター⑰）。VR は板（canvas）に描くので CSS が効かない。表情ごとに、見せない部品を取りのぞいた
//   独立した SVG を作る（mood：normal／worry／joy、blink：目を閉じた一瞬）。灯先生はいつもの にっこり顔
const rm = (s: string, cls: string) => s.replace(new RegExp(`<g class="${cls}"[\\s\\S]*?</g>`), '').replace(new RegExp(`<(path|ellipse)[^>]*class="${cls}"[^>]*/>`), '');
// 話している間の口（キャラクター㉒）：mouth は口の縦の大きさ（1＝閉じぎみのふだん。画面版の avTalk と同じ 0.5〜1.9 で開け閉めする）
export type Mood = 'normal' | 'worry' | 'joy' | 'surprise' | 'sad' | 'worry2' | 'joy2' | 'sad2';   // 2 がつくのは強い段階。sad（悲しみ）は動き⑳ 2026-12-10
// 目線（動き㉑ 2026-12-10・VR）：gx・gy は画面版の --gx・--gy と同じ -1〜1。目の部品だけをずらす（灯先生は閉じた目なので使わない）
export function portraitSVG(who: 'op' | 'akari', moodIn: Mood = 'normal', blink = false, mouth = 1, gx = 0, gy = 0) {
  const strong = moodIn.endsWith('2'), mood = moodIn.replace('2', '') as 'normal' | 'worry' | 'joy' | 'surprise' | 'sad';
  let s = who === 'akari' ? AKARI_SVG : OP_SVG;
  if (mouth !== 1) {
    const m = mouth.toFixed(2);
    s = s.replace('<ellipse class="mouth" cx="24" cy="27.6" rx="2.1" ry=".9"', `<ellipse class="mouth" cx="24" cy="27.6" rx="2.1" ry="${(0.9 * mouth).toFixed(2)}"`)
      .replace('<path class="smile" ', `<path class="smile" transform="translate(0 26.9) scale(1 ${m}) translate(0 -26.9)" `)
      .replace('<path class="mouth" d="M21.6 28.4', `<path class="mouth" transform="translate(0 28.4) scale(1 ${m}) translate(0 -28.4)" d="M21.6 28.4`);
  }
  if (who === 'op' && (gx || gy)) s = s.replace('<g class="eyes">', `<g class="eyes" transform="translate(${(gx * 1.8).toFixed(2)} ${(gy * 1.6).toFixed(2)})">`);
  if (who === 'op') {
    if (mood !== 'sad') s = rm(rm(s, 'frown'), 'tear');
    if (!(mood === 'joy' && strong)) s = rm(s, 'spk2');
    if (mood === 'joy' && strong) s = s.replace('<g class="ck">', '<g class="ck" transform="translate(24 26) scale(1.3) translate(-24 -26)">').replace(/opacity="\.55"/g, 'opacity=".95"');
    if (mood === 'joy') { s = rm(rm(rm(s, 'eyes'), 'mouth'), 'sweat'); }
    else if (mood === 'surprise') {   // 驚き：目を大きく、まゆを上げ、口を丸く
      s = rm(rm(rm(s, 'ej'), 'smile'), 'sweat').replace(/rx="1\.25" ry="1\.45"/g, 'rx="1.6" ry="1.95"').replace('class="brows"', 'class="brows" transform="translate(0 -1.6)"').replace('rx="2.1" ry=".9"', 'rx="1.5" ry="1.7"');
      if (blink) s = rm(s, 'eyes').replace('</svg>', '<path d="M19 22.8h2.4M26.6 22.8h2.4" stroke="#2a1d18" stroke-width="1.1" stroke-linecap="round"/></svg>');
    }
    else if (mood === 'sad') {   // 悲しみ：まゆの内側を上げて下げ、まぶたを半分に伏せ、口の端を下げる（話す間は小さな口）。強い段階は涙
      s = rm(rm(rm(s, 'ej'), 'smile'), 'sweat').replace('class="brL"', 'class="brL" transform="translate(0 .5) rotate(-14 20.2 19.5)"').replace('class="brR"', 'class="brR" transform="translate(0 .5) rotate(14 27.8 19.5)"');
      if (!strong) s = rm(s, 'tear');
      s = mouth !== 1 ? rm(s, 'frown').replace(/(<ellipse class="mouth" cx="24" cy="27.6" )rx="2.1"/, '$1rx="1.3"') : rm(s, 'mouth');
      s = blink ? rm(s, 'eyes').replace('</svg>', '<path d="M19 23.2h2.4M26.6 23.2h2.4" stroke="#2a1d18" stroke-width="1.1" stroke-linecap="round"/></svg>')
        : s.replace(/<ellipse cx="(20\.2|27\.8)" cy="22\.6" rx="1\.25" ry="1\.45"/g, '<ellipse cx="$1" cy="23.1" rx="1.25" ry=".88"');
    }
    else {
      s = rm(rm(s, 'ej'), 'smile'); if (mood !== 'worry') s = rm(s, 'sweat');
      if (mood === 'worry') s = s.replace('class="brL"', `class="brL" transform="rotate(${strong ? -32 : -22} 20.2 19.5)"`).replace('class="brR"', `class="brR" transform="rotate(${strong ? 32 : 22} 27.8 19.5)"`).replace('rx="2.1" ry=".9"', 'rx="1.3" ry=".8"');
      if (blink) s = rm(s, 'eyes').replace('</svg>', '<path d="M19 22.8h2.4M26.6 22.8h2.4" stroke="#2a1d18" stroke-width="1.1" stroke-linecap="round"/></svg>');
    }
  }
  return s.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" ');
}

// VR の全身マップの顔の窓（キャラクター⑳）：画面版の #akf と同じ出し分けを、CSS なしの独立した SVG で作る
//   st：sleep（閉じたまぶた・結んだ口・z）／peek（ふだんは閉じたまぶた、pk の間だけ細く開く）／awake（開いた目・にっこり、bl でまばたき）
export function akariFaceSVG(st: 'sleep' | 'peek' | 'awake', blink = false, pk = false) {
  let s = rm(rm(AKARI_FACE_SVG, 'eyes'), 'mouth');
  const open = st === 'awake' ? !blink : st === 'peek' && pk;
  if (!open) s = rm(s, 'eo'); else s = rm(s, 'ez');
  if (open && st === 'peek') s = s.replace('<g class="eo">', '<g class="eo" transform="translate(0 23.2) scale(1 .45) translate(0 -23.2)">');
  if (st !== 'sleep') s = rm(s, 'zz');
  if (st === 'awake') s = rm(s, 'mf').replace('</svg>', '<path d="M21.6 28.4q2.4 1.8 4.8 0" fill="none" stroke="#9a5a48" stroke-width="1.1" stroke-linecap="round"/></svg>');
  return s.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" ');
}
