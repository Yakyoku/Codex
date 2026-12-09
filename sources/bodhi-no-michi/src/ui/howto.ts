// 遊び方（1 枚）と、試練中に画面中央へ出す「次の一手」の合図。
import type { Action } from '../game/contracts';

export interface Cue { text: string; sub: string; action: Action | null; urgent: boolean }

const HOWTO_HTML = `<div class="bd-howto-in">
<h2>遊び方</h2>
<p class="bd-howto-lead">金剛力士は敵ではなく<b style="color:var(--shu)">師</b>です。<b style="color:var(--shu)">受けて、返す</b>。この一往復で認められ（印可）、上の朱の線が満ちると次の段へ。三段で試練を越えます。</p>
<div class="bd-demo" aria-label="受けて返す見本">
  <svg viewBox="-120 -120 240 240"><circle class="bd-demo-lotus" r="30"/><circle class="bd-demo-ring" r="30"/><text class="bd-demo-mi" y="-52">見事</text></svg>
  <div class="bd-demo-keys"><span class="bd-demo-k k1">受</span><span class="bd-demo-k k2">攻</span></div>
  <ol class="bd-demo-cap"><li class="c1">① 輪が縮む ― まだ押さない</li><li class="c2">② 重なって<b>朱</b>に ―「受」</li><li class="c3">③ 隙ができた ―「攻」で返す</li></ol>
</div>
<div class="bd-howto-grid">
  <div class="bd-howto-step"><div class="bd-howto-key shu">受</div><div><b>① 受ける</b>：尊格が構えると、蓮のまわりに<b>墨の輪</b>が現れて縮む。<b>輪が重なって朱に変わった瞬間</b>に「受」。決まれば「<b>見事</b>」。</div></div>
  <div class="bd-howto-step"><div class="bd-howto-key shu">攻</div><div><b>② 返す</b>：見事に受けると、尊格の構えが開く（<b>隙</b>）。すぐに「攻」で<b>返し</b>。これがいちばん大きく認められる。</div></div>
  <div class="bd-howto-step"><div class="bd-howto-key">躱</div><div><b>③ 躱す</b>：尊格が地を踏むと、<b>墨の波</b>が地面を広がる。届く寸前に「躱」で跳ぶ。</div></div>
  <div class="bd-howto-step"><div class="bd-howto-key">薙</div><div><b>薙ぎ払い</b>：阿形が金剛杵を背中へ大きく引いたら、受けでは止まらない。<b>「躱」で見切る</b>と、払い抜けた尊格に隙が生まれる。</div></div>
  <div class="bd-howto-step"><div class="bd-howto-key">溜</div><div><b>溜めの大技</b>：金の粒が手元に集まったら大技。輪が朱になる瞬間に受ければ<b>大見事</b>で長い隙ができ、<b>「重」で大返し</b>。早く押すと受けきれずに崩される。</div></div>
  <div class="bd-howto-step"><div class="bd-howto-key">挟</div><div><b>挟み撃ち</b>（第三段）：二尊が同時に構える。<b>阿形を受けて、すぐ吽形の波を躱す</b>。越えると二尊が同時に崩れる ―「重」で強く打てば、二尊へ一振りで返す<b>双返し</b>。</div></div>
  <div class="bd-howto-step"><div class="bd-howto-key">待</div><div><b>間外し</b>：吽形は、輪を途中で止めて間を外す。<b>輪が朱になるまで</b>押さない。</div></div>
  <div class="bd-howto-step"><div class="bd-howto-key">息</div><div><b>息を整える</b>：崩されたら、離れて「息」を長押し。左上の「心」と「体」が戻る。</div></div>
  <div class="bd-howto-step"><div class="bd-howto-key">心</div><div><b>連打は戒められる</b>：むやみに「攻」を押すと、尊格が素早い一手で戒めてくる。</div></div>
</div>
<h3 class="bd-howto-sub">第一章　<ruby>阿修羅<rt>あしゅら</rt></ruby> ― <ruby>忍辱<rt>にんにく</rt></ruby></h3>
<div class="bd-mini" aria-label="怒りの火の見本"><svg viewBox="-110 -60 220 120"><rect class="bd-mini-track" x="-90" y="-6" width="180" height="12" rx="6"/><rect class="bd-mini-anger" x="-90" y="-6" width="180" height="12" rx="6"/><text class="bd-mini-key m1a" x="-60" y="42">攻攻攻</text><text class="bd-mini-key m1b" x="50" y="42">息</text><text class="bd-mini-label" x="-90" y="-16">瞋</text></svg><ol class="bd-demo-cap"><li class="c1">① 打ち急ぐと、朱の火が伸びる</li><li class="c2">② 受ける・「息」で鎮まる</li><li class="c3">③ 火が低いときの返しが届く</li></ol></div>
<div class="bd-howto-grid">
  <div class="bd-howto-step"><div class="bd-howto-key shu">瞋</div><div><b>怒りの火</b>：隙のない所を打つ・打ち急ぐと、左上の朱の線（<ruby>瞋<rt>しん</rt></ruby>）が伸びる。受ける・「息」・静かに立つと鎮まる。<b>火が高いときの返しは届かない</b>。満ちると数秒「我を失う」。</div></div>
  <div class="bd-howto-step"><div class="bd-howto-key">面</div><div><b><ruby>三面<rt>さんめん</rt></ruby></b>（第三段）：横の顔がこちらを向き、頭の後ろが白く光ったら払いが来る。<b>受けずに「躱」</b>。正面の顔のときは打ちおろしなので「受」。</div></div>
</div>
<h3 class="bd-howto-sub">第二章　<ruby>四天王<rt>してんのう</rt></ruby> ― <ruby>持戒<rt>じかい</rt></ruby></h3>
<div class="bd-mini" aria-label="鈴の拍の見本"><svg viewBox="-110 -60 220 120"><circle class="bd-mini-bell b0" cx="-75" cy="0" r="12"/><circle class="bd-mini-bell b1" cx="-25" cy="0" r="12"/><circle class="bd-mini-bell b2" cx="25" cy="0" r="12"/><circle class="bd-mini-bell b3" cx="75" cy="0" r="18"/><text class="bd-mini-word m2w" x="75" y="-28">受</text><text class="bd-mini-small" x="-50" y="40">ち・ちん…</text></svg><ol class="bd-demo-cap"><li class="c1">① 鈴の数が、打ち込みの数</li><li class="c2">② 「ち・ちん」と拍を数える</li><li class="c3">③ 次の拍に「受」</li></ol></div>
<div class="bd-howto-grid">
  <div class="bd-howto-step"><div class="bd-howto-key shu">戒</div><div><b><ruby>戒<rt>かい</rt></ruby>の<ruby>珠<rt>たま</rt></ruby></b>：四人の師が一つずつ戒を授ける。左上の札が今の戒。破るたびに珠が一つ欠け、三つ欠けるとその段をやり直す。</div></div>
  <div class="bd-howto-step"><div class="bd-howto-key">東</div><div><b><ruby>持国天<rt>じこくてん</rt></ruby>「みだりに打たず」</b>：打ってよいのは「返す！」のときだけ。</div></div>
  <div class="bd-howto-step"><div class="bd-howto-key">南</div><div><b><ruby>増長天<rt>ぞうちょうてん</rt></ruby>「<ruby>退<rt>しりぞ</rt></ruby>かず」</b>：「躱」は使わない。すべて「受」で止める。</div></div>
  <div class="bd-howto-step"><div class="bd-howto-key">西</div><div><b><ruby>広目天<rt>こうもくてん</rt></ruby>「見てから動く」</b>：頭上の字のとおりに。「受」は受け、「躱」は躱し、「待」は<b>何も押さない</b>。</div></div>
  <div class="bd-howto-step"><div class="bd-howto-key">北</div><div><b><ruby>多聞天<rt>たもんてん</rt></ruby>「よく聞く」</b>：輪は出ない。鈴の数が打ち込みの数。「ち・ちん」と鳴った次の拍に「受」（画面上部の点でも分かる）。</div></div>
</div>
<h3 class="bd-howto-sub">第三章　<ruby>不動明王<rt>ふどうみょうおう</rt></ruby> ― <ruby>精進<rt>しょうじん</rt></ruby></h3>
<div class="bd-mini" aria-label="精進の灯の見本"><svg viewBox="-110 -60 220 120"><rect class="bd-mini-stand" x="-8" y="20" width="16" height="30" rx="3"/><ellipse class="bd-mini-flame" cx="0" cy="8" rx="12" ry="22"/><text class="bd-mini-word m3w" x="62" y="0">見事</text><text class="bd-mini-ghost m3g" x="-62" y="0">崩</text></svg><ol class="bd-demo-cap"><li class="c1">① 受ける・返すたびに、灯が育つ</li><li class="c2">② 崩されても、一段下がるだけ</li><li class="c3">③ 灯が高いほど、返しが深く届く</li></ol></div>
<div class="bd-howto-grid">
  <div class="bd-howto-step"><div class="bd-howto-key shu">灯</div><div><b><ruby>精進<rt>しょうじん</rt></ruby>の<ruby>灯<rt>ともしび</rt></ruby></b>：受ける・躱す・返すたびに、左上の灯が育つ（五段）。崩されても一段下がるだけで、消えない。灯が高いほど、返しが深く届く。離れて立ち尽くすと少しずつ細る。</div></div>
  <div class="bd-howto-step"><div class="bd-howto-key">縄</div><div><b><ruby>羂索<rt>けんじゃく</rt></ruby></b>（第二段）：地を這う縄は「躱」。捕らわれたら、鈴の拍に合わせて「息」を三度。<b>連打ではなく、拍に合わせる</b>。</div></div>
  <div class="bd-howto-step"><div class="bd-howto-key">炎</div><div><b><ruby>火焔<rt>かえん</rt></ruby></b>（第三段）：背の炎が燃え上がると大技。灯が三段以上なら、大見事のあとの大返しが大きく届く。</div></div>
</div>
<h3 class="bd-howto-sub">第四章　<ruby>千手観音<rt>せんじゅかんのん</rt></ruby> ― <ruby>布施<rt>ふせ</rt></ruby></h3>
<div class="bd-mini" aria-label="施しの花びらの見本"><svg viewBox="-110 -60 220 120"><ellipse class="bd-mini-petal p0" cx="-80" cy="-20" rx="8" ry="13"/><ellipse class="bd-mini-petal p1" cx="-58" cy="-20" rx="8" ry="13"/><ellipse class="bd-mini-petal p2" cx="-36" cy="-20" rx="8" ry="13"/><rect class="bd-mini-lantern" x="58" y="-4" width="26" height="34" rx="4"/><circle class="bd-mini-lfire" cx="71" cy="12" r="7"/><text class="bd-mini-key m4k" x="-58" y="42">息</text></svg><ol class="bd-demo-cap"><li class="c1">① 見事のたびに、花びらを一枚</li><li class="c2">② 間のあるときに「息」で渡す</li><li class="c3">③ 灯籠に火がともり、印可が進む</li></ol></div>
<div class="bd-howto-grid">
  <div class="bd-howto-step"><div class="bd-howto-key shu">施</div><div><b>施しの花びら</b>：見事に受ける・見切るたびに花びらを一枚授かる（左上、三枚まで）。間のあるときに「息」を押すと、池の<ruby>灯籠<rt>とうろう</rt></ruby>へ渡して火がともり、印可が進む。<b>三枚を抱えたままだと、新しい花びらは萎れる</b>。ともした灯籠が多いほど返しが深く届く。</div></div>
  <div class="bd-howto-step"><div class="bd-howto-key">脇</div><div><b>千の手</b>：師が蓮の脇へ回り込んで打つことがある。輪の出る方へ向き直って「受」。</div></div>
  <div class="bd-howto-step"><div class="bd-howto-key">金</div><div><b>差しのべる手</b>：金に光る手は打ち込みではなく、花を差し出している。<b>打たずに「息」</b>で受け取ると花びら二枚。打つと花は散る。</div></div>
</div>
<h3 class="bd-howto-sub">第五章　<ruby>文殊<rt>もんじゅ</rt></ruby>・<ruby>普賢<rt>ふげん</rt></ruby> ― <ruby>智慧<rt>ちえ</rt></ruby></h3>
<div class="bd-mini" aria-label="幻を見極める見本"><svg viewBox="-110 -60 220 120"><ellipse class="bd-mini-shadow" cx="-50" cy="34" rx="26" ry="7"/><circle class="bd-mini-fig" cx="-50" cy="0" r="18"/><circle class="bd-mini-fig bd-mini-fake" cx="50" cy="0" r="18"/><circle class="bd-mini-ring m5r" cx="-50" cy="0" r="18"/><circle class="bd-mini-ring m5r bd-mini-fake" cx="50" cy="0" r="18"/><text class="bd-mini-word m5w" x="-50" y="-30">受</text><text class="bd-mini-ghost" x="50" y="-30">幻</text></svg><ol class="bd-demo-cap"><li class="c1">① 二人が同時に構える</li><li class="c2">② 足もとに<b>影</b>のある方が真</li><li class="c3">③ 真の技に合わせる（剣なら「受」）</li></ol></div>
<div class="bd-howto-grid">
  <div class="bd-howto-step"><div class="bd-howto-key">二</div><div><b>二人の師</b>：<ruby>文殊<rt>もんじゅ</rt></ruby>の剣は「受」、<ruby>普賢<rt>ふげん</rt></ruby>の地を踏む波と払いは「躱」。二人は交互に来る。</div></div>
  <div class="bd-howto-step"><div class="bd-howto-key shu">影</div><div><b><ruby>幻<rt>まぼろし</rt></ruby></b>（第二段から）：二人が同時に構えたら、どちらか一方は幻。<b>月は真の姿にだけ影を落とす</b>。足もとに影のある方の技に合わせる（剣なら「受」、払いなら「躱」）。見極めるたびに印可が大きく進む。</div></div>
</div>
<h3 class="bd-howto-sub">第六章　<ruby>弥勒<rt>みろく</rt></ruby> ― <ruby>禅定<rt>ぜんじょう</rt></ruby></h3>
<div class="bd-mini" aria-label="空の手の見本"><svg viewBox="-110 -60 220 120"><circle class="bd-mini-fig" cx="0" cy="0" r="18"/><circle class="bd-mini-ring m6r" cx="0" cy="0" r="18"/><text class="bd-mini-word m6w" x="0" y="-30">不動</text></svg><ol class="bd-demo-cap"><li class="c1">① 輪が縮む</li><li class="c2">② 最後の一瞬で<b>止まる</b></li><li class="c3">③ 押さずに見送れば「不動」</li></ol></div>
<div class="bd-howto-grid">
  <div class="bd-howto-step"><div class="bd-howto-key shu">空</div><div><b><ruby>空<rt>くう</rt></ruby>の手</b>：師の構えの中には、最後の一瞬で止まる手が交じる。<b>早く「受」「躱」を押すと「心が動いた」</b>。輪が朱になるまで待てば、止まる手は見送れて（不動）、本物の手には間に合う。</div></div>
  <div class="bd-howto-step"><div class="bd-howto-key">定</div><div><b>定の珠</b>（左上）：動かずに見送れた数。第二段は三度見送るまで終わらない。</div></div>
</div>
<h3 class="bd-howto-sub">第七章　<ruby>阿弥陀<rt>あみだ</rt></ruby> ― <ruby>委<rt>ゆだ</rt></ruby>ねる</h3>
<div class="bd-mini" aria-label="光の流れの見本"><svg viewBox="-110 -60 220 120"><circle class="bd-mini-glow" cx="50" cy="0" r="26"/><circle class="bd-mini-fig" cx="50" cy="0" r="18"/><circle class="bd-mini-monk" cx="-70" cy="10" r="9"/><text class="bd-mini-word m7w" x="50" y="-34">重</text></svg><ol class="bd-demo-cap"><li class="c1">① 胸の前が<b>金</b>に光る</li><li class="c2">② 何も押さず、身を任せる</li><li class="c3">③ 師のかたわらへ運ばれ ―「重」で大返し</li></ol></div>
<div class="bd-howto-grid">
  <div class="bd-howto-step"><div class="bd-howto-key shu">光</div><div><b>光の流れ</b>：師の胸の前が金に光ったら、打ち込みではない。<b>何も押さず、動かずに身を任せる</b>と、流れが師のかたわらへ運んでくれる。着いたら大きな隙 ―「重」で大返し。運ばれている途中で動いたり押したりすると「抗った」。</div></div>
  <div class="bd-howto-step"><div class="bd-howto-key">委</div><div><b>委の珠</b>（左上）：身を任せられた数。第二段は二度委ねるまで終わらない。</div></div>
</div>
<h3 class="bd-howto-sub">第八章　<ruby>大日<rt>だいにち</rt></ruby> ― <ruby>一如<rt>いちにょ</rt></ruby></h3>
<div class="bd-howto-grid">
  <div class="bd-howto-step"><div class="bd-howto-key shu">葉</div><div><b><ruby>八葉<rt>はちよう</rt></ruby>の光</b>：壇の中央の八枚の花弁に、これまでの師たちの光が眠っている。<b>「見事」「見切り」「委ねた」のたびに一枚ずつ灯る</b>。打ち込みには「受」「躱」、金の光には何もせず身を任せる ― これまでの学びを一つにして使う。</div></div>
  <div class="bd-howto-step"><div class="bd-howto-key">段</div><div>第一段は三枚、第二段は六枚、第三段は八枚すべてを灯すまで終わらない。</div></div>
</div>
<p class="bd-howto-pc">最初の一回は、時間が止まって教えてくれます。倒れても罰はなく、その段からやり直せます。<br>キーボード：移動 WASD／攻 J／重 K／受 L・Shift／躱 Space／息 E／一時停止 Esc。ゲームパッドにも対応。</p>
<button class="bd-howto-go" type="button">はじめる</button>
</div>`;

export function createHowto(root: HTMLElement): { show(): Promise<void>; readonly open: boolean; setCue(c: Cue | null): void; setRing(x: number, y: number, k: number, hot: boolean, scale: number): void; hideRing(): void; judge(text: string, sub: string, kind: string, faces?: { x: number; y: number }[]): void } {
  const el = document.createElement('div'); el.className = 'bd-howto'; el.innerHTML = HOWTO_HTML; root.appendChild(el);
  let resolve: (() => void) | null = null;
  el.querySelector('.bd-howto-go')!.addEventListener('click', () => { el.classList.remove('is-on'); resolve?.(); resolve = null; });
  const cue = document.createElement('div'); cue.className = 'bd-cue';
  cue.innerHTML = '<div class="bd-cue-main"></div><div class="bd-cue-sub"></div>';
  root.appendChild(cue);
  const main = cue.firstElementChild as HTMLElement, sub = cue.lastElementChild as HTMLElement;
  let last = '';
  // 構えの輪：蓮のまわりで外の輪が縮み、内の輪に重なった瞬間が「受」
  const ring = document.createElement('div'); ring.className = 'bd-ring';
  ring.innerHTML = '<svg viewBox="-200 -200 400 400"><circle class="bd-ring-in" r="44"/><circle class="bd-ring-out" r="180"/></svg><b>受</b>';
  root.appendChild(ring);
  const rOut = ring.querySelector('.bd-ring-out') as SVGCircleElement;
  // 判定の文字
  const jd = document.createElement('div'); jd.className = 'bd-judge'; jd.innerHTML = '<b></b><small></small>'; root.appendChild(jd);
  const jdB = jd.firstElementChild as HTMLElement, jdS = jd.lastElementChild as HTMLElement;
  return {
    setRing(x, y, k, hot, scale) {
      ring.classList.add('is-on'); ring.classList.toggle('is-hot', hot);
      ring.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
      rOut.setAttribute('r', String(44 + (1 - k) * 150));
      rOut.style.opacity = String(0.35 + k * 0.65);
    },
    hideRing() { ring.classList.remove('is-on'); },
    judge(text, sub, kind, faces) {
      jdB.textContent = text; jdS.textContent = sub;
      // 師の顔にかからない高さを選ぶ（ふだんは 40%、かかるなら下へずらす。上は合図の場所）
      const W = root.clientWidth, H = root.clientHeight, band = Math.min(W, H) * 0.2 + 30;
      const hit = (top: number) => (faces ?? []).some(f => f.x > W * 0.18 && f.x < W * 0.82 && f.y > top - 24 && f.y < top + band + 24);
      const tops = (H <= 430 ? [0.36, 0.52, 0.44] : [0.4, 0.56, 0.48]).map(t => t * H);   // 上は合図の場所なので使わない
      const top = tops.find(t => !hit(t)) ?? tops[0];
      jd.style.top = top + 'px';
      jd.className = 'bd-judge is-' + kind; void jd.offsetWidth; jd.classList.add('is-on');
    },
    show() { el.classList.add('is-on'); return new Promise<void>(r => { resolve = r; }); },
    get open() { return el.classList.contains('is-on'); },
    setCue(c) {
      const key = c ? c.text + '|' + c.sub + '|' + c.urgent : '';
      if (key === last) return; last = key;
      cue.classList.toggle('is-on', !!c); cue.classList.toggle('is-urgent', !!c?.urgent);
      if (c) { main.textContent = c.text; sub.textContent = c.sub; }
    },
  };
}
