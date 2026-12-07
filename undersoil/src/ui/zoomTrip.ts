// ズームの旅（2026-12-06）：クマムシから細菌まで、見る広さを 10 分の 1 ずつ縮めていく。
//   ・3 つの生き物を、本当の大きさの比のまま 1 つの場面に並べる（長さの単位は µm）
//   ・正射影のカメラで、画面の横はば 1 mm → 100 µm → 10 µm と縮める。目盛りの長さは、いつも本当の長さ
//   ・それぞれの段で「だいたい何倍？」を選んで答える。まちがえたら選び直し、正解すると次へ進める
//   ・大きさはカードの「実際の大きさ」と同じ値（図鑑の UM）：クマムシ 500、コルポダ 60、枯草菌 3、シュードモナス 2.5、髪の毛の太さ 80
import * as THREE from 'three/webgpu';
import { makeModel } from './zukanModel';
import { introMode, narrate } from './card';
import { makeEarthworm, makePillbug } from './bigBugs';

// pred：次の段へ進む前の「予想」（はじめが本当の答え。点はつけず、次の段で答え合わせ）
type Step = { w: number; at: [number, number]; title: string; text: string; q: string; pick: string[]; a: string; pred?: { q: string; pick: string[] } };
// um：いちばん長い所をこの長さ（µm）にそろえる。0 はモデルがもともと µm の単位で作ってあるもの（細菌）。枯草菌は 3 つつながった鎖のうち、まん中の 1 つだけを見せる。lab：名札の位置（物の中心からのずれ、µm）
export const PUT: { id: string; um: number; at: [number, number, number]; name: string; len: number; lab: [number, number] }[] = [
  { id: 'paramacrobiotus-metropolitanus', um: 500, at: [0, -20, 0], name: 'クマムシ', len: 500, lab: [0, -105] },
  { id: 'colpoda', um: 60, at: [330, -40, 60], name: 'コルポダ', len: 60, lab: [0, -36] },
  { id: 'bacillus-subtilis', um: 0, at: [364, -39.2, 70], name: '枯草菌', len: 3, lab: [0, -0.75] },
  { id: 'pseudomonas-fluorescens', um: 0, at: [369, -41.2, 70], name: 'シュードモナス', len: 2.5, lab: [0.2, 0.75] },
];
export const HAIR_Y = 175;
export const STEPS: Step[] = [
  { w: 1000, at: [60, 40], title: '横はば 1 mm の世界', text: 'クマムシ（トウキョウチョウメイムシ）の体の長さは、約（やく）0.5 mm。上の茶色い帯（おび）は、髪（かみ）の毛の太さ（約 0.08 mm）。右下の小さな粒（つぶ）に気づいたかな？',
    q: 'クマムシの体の長さは、髪（かみ）の毛の太さの、だいたい何本分？', pick: ['6 本分くらい', '60 本分くらい', '1 本分くらい'], a: '0.5 mm ÷ 0.08 mm で、約 6 本分。髪の毛を 6 本ならべると、クマムシの長さになるよ。',
    pred: { q: '10 倍に大きくして見る前に、予想しよう。右下の小さな粒は、何だと思う？', pick: ['小さな生き物', '砂の粒', '水のしずく'] } },
  { w: 100, at: [348, -40], title: '横はば 100 µm の世界（10 分の 1）', text: '1 mm の 10 分の 1 が 100 µm（マイクロメートル）。さっきの粒は、繊毛虫（せんもうちゅう）のコルポダ。長さは約 60 µm。右の青い玉は、主人公（約 20 µm）の大きさの目安。主人公は、ちょうどこの段の世界の住人。コルポダの右にも、もっと小さな点があるよ。',
    q: 'コルポダの長さは、クマムシのだいたい何分の 1？', pick: ['約 8 分の 1', '約 2 分の 1', '約 100 分の 1'], a: '60 µm ÷ 500 µm で、約 8 分の 1。人の背の高さを 1.6 m とすると、20 cm くらいの大きさ。',
    pred: { q: 'さらに 10 倍に大きくする前に、予想しよう。コルポダの右の小さな点は、何だと思う？', pick: ['もっと小さな生き物', '水の中のあわ', '土の粒'] } },
  { w: 10, at: [366, -40.2], title: '横はば 10 µm の世界（さらに 10 分の 1）', text: '小さな点は、細菌（さいきん）だった。長い方が枯草菌（こそうきん、長さ約 3 µm）、短い方がシュードモナスの仲間（なかま、約 2.5 µm）。細い糸は、泳ぐための べん毛（もう）。',
    q: 'コルポダの長さだけ、枯草菌（こそうきん）を一列にならべると、何こくらい？', pick: ['20 こくらい', '2 こくらい', '200 こくらい'], a: '60 µm ÷ 3 µm で、約 20 こ。細菌は、コルポダのえさにもなる大きさ。',
    pred: { q: 'さらに 10 倍に大きくする前に、予想しよう。枯草菌（こそうきん）の体の太さは、どのくらい？', pick: ['1 µm より少し細い', '10 µm くらい', '0.01 µm くらい'] } },
  // 1 µm の段（2026-12-07）：枯草菌の太さ 約 0.8 µm、べん毛の太さ 約 0.02 µm（20 nm）。図鑑のモデルのべん毛は、見やすく 約 0.05 µm でかいている
  { w: 1, at: [363.2, -38.7], title: '横はば 1 µm の世界（さらに 10 分の 1）', text: '枯草菌（こそうきん）の体のはしを、すぐそばから見ている。体の太さは約 0.8 µm。体から出ている細い糸が、べん毛。この絵では見やすいように約 0.05 µm でかいているけれど、本物のべん毛は約 0.02 µm（20 ナノメートル）と、もっと細い。',
    q: 'べん毛の太さ（0.02 µm）は、枯草菌（こそうきん）の体の太さ（0.8 µm）の、だいたい何分の 1？', pick: ['約 40 分の 1', '約 4 分の 1', '約 400 分の 1'], a: '0.8 µm ÷ 0.02 µm で、約 40。体の 40 分の 1 しかない細い糸を、モーターのように回して泳ぐ。' },
  { w: 1000, at: [60, 40], title: 'もう一度、横はば 1 mm へ', text: 'もとの広さにもどってきた。枯草菌（こそうきん）は、ここではもう見えないほど小さい。でも土の中には、こんな細菌が数え切れないほどいる。',
    q: 'クマムシの長さだけ、枯草菌（こそうきん）を一列にならべると、何こくらい？', pick: ['約 170 こ', '約 17 こ', '約 1700 こ'], a: '500 µm ÷ 3 µm で、約 170 こ。10 倍を 2 回くり返すと 100 倍、3 回で 1000 倍。ズームの旅は、10 倍ずつのぼり下りする旅だったんだ。' },
];
// 目線くらべ（2026-12-07）：同じ砂の粒（0.2 mm）が、体の大きさのちがう生き物からはどう感じられるか。人の背（1.6 m）に直して比べる
//   主人公 20 µm（この旅のための目安）→ 10 倍＝16 m。クマムシ 0.5 mm → 0.4 倍＝約 64 cm。オカダンゴムシ 約 10 mm → 50 分の 1＝約 3 cm。フトミミズの仲間 約 10 cm → 500 分の 1＝約 3 mm
const FEEL = ['5 階建てのビルくらい', '大きな岩（約 60 cm）くらい', 'ピンポン玉くらい', 'ゴマ粒くらい'];
type Eye = { key: string; name: string; w: number; at: [number, number]; text: string; ok: number; a: string; grain: [number, number]; lab: [number, number] };
const EYES: Eye[] = [
  { key: 'me', name: '主人公', w: 160, at: [-3060, 0], grain: [-3000, 0], lab: [-3000, -18], ok: 0,
    text: '主人公の大きさは、約 20 µm（細菌（さいきん）より大きく、クマムシよりずっと小さい。この旅のための目安）。目の前に、砂の粒が立ちはだかる。', a: '0.2 mm ÷ 20 µm で 10 倍。人の背の 10 倍は 16 m。5 階建てのビルを見上げる感じ。' },
  { key: 'tardi', name: 'クマムシ', w: 1300, at: [-60, 0], grain: [-450, -150], lab: [-450, -40], ok: 1,
    text: 'クマムシ（トウキョウチョウメイムシ、約 0.5 mm）。砂の粒は、体の半分くらいの大きさ。粒のすきまの水の中を、8 本の脚（あし）で歩く。', a: '0.2 mm ÷ 0.5 mm で 0.4 倍。人の背の 0.4 倍は 約 64 cm。ひざより高い岩を、よじ登る感じ。' },
  { key: 'pill', name: 'オカダンゴムシ', w: 26000, at: [101500, 0], grain: [106900, -1500], lab: [106900, -2700], ok: 2,
    text: 'オカダンゴムシ（大人で約 1 cm、大きいもので 1.8 cm）。落ち葉を食べて、ふんが土の材料になる。右の小さな点が砂の粒。', a: '0.2 mm ÷ 10 mm で 50 分の 1。人の背の 50 分の 1 は 約 3 cm。ピンポン玉をまたぐ感じ。' },
  { key: 'worm', name: 'フトミミズの仲間', w: 260000, at: [402000, 0], grain: [452500, -4000], lab: [452500, -12000], ok: 3,
    text: 'フトミミズの仲間（約 10 cm）。体は 100 こ前後の輪（体節）でできていて、頭の近くの太い帯を環帯（かんたい）という。砂の粒は、ここでは小さすぎて点にもならない。', a: '0.2 mm ÷ 100 mm で 500 分の 1。人の背の 500 分の 1 は 約 3 mm、ゴマ粒くらい。だからミミズは、砂の粒ごと土を飲みこんで進める。' },
];
// ごほうびカード「10 倍のはしご」（2026-12-07）：最後の問いに正解すると出る。もらったことは localStorage の undersoil.zoomCard に残す
const LADDER: [string, string][] = [['1 mm', 'クマムシ 0.5 mm・髪の毛の太さ 0.08 mm'], ['100 µm', 'コルポダ 60 µm・主人公 20 µm'], ['10 µm', '枯草菌 3 µm・シュードモナス 2.5 µm'], ['1 µm', '枯草菌の体の太さ 0.8 µm'], ['0.1 µm', 'べん毛の太さ 0.02 µm']];
const rewardHtml = () => `<div class="zt-reward"><b>ごほうびカード「10 倍のはしご」</b><ol>${LADDER.map(([w, t], i) => `<li style="--k:${i}"><em>${w}</em><span>${t}</span></li>`).join('')}</ol><small>1 段おりるごとに 10 分の 1。4 段で 1 万分の 1。つぎは「目線くらべ」で、ダンゴムシやミミズの目線も体験しよう。</small></div>`;
export const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
export const fmtLen = (um: number) => (um >= 10000 ? `${+(um / 10000).toPrecision(3)} cm` : um >= 1000 ? `${um / 1000} mm` : `${um} µm`);

export function openZoomTrip(base: string, onOpenChange: (open: boolean) => void = () => {}) {
  const dlg = document.createElement('dialog'); dlg.className = 'zoomtrip'; document.body.append(dlg);
  dlg.innerHTML = `<div class="zt-head"><h2>ズームの旅</h2><div class="zt-tabs"><button type="button" class="btn on" data-mode="zoom">10 分の 1 ずつ小さく</button><button type="button" class="btn" data-mode="eye">目線くらべ</button></div><button type="button" class="btn" data-close>とじる</button></div>
    <div class="zt-view"><canvas></canvas><div class="zt-labels"></div><div class="zt-scale"><i></i><span></span></div><div class="zt-width"></div></div>
    <div class="zt-cap"><div class="zt-steps"></div><div class="zt-eyes"></div><h3></h3><p class="zt-text"></p><div class="zt-ask"></div></div><div class="zt-nav"><button type="button" class="btn" data-back>◀ もどる</button><button type="button" class="btn primary" data-next>もっと小さく ▶</button></div>`;
  const canvas = dlg.querySelector('canvas')!, view = dlg.querySelector<HTMLElement>('.zt-view')!, labels = dlg.querySelector<HTMLElement>('.zt-labels')!;
  const bar = dlg.querySelector<HTMLElement>('.zt-scale i')!, barT = dlg.querySelector<HTMLElement>('.zt-scale span')!, widthT = dlg.querySelector<HTMLElement>('.zt-width')!;
  const nextB = dlg.querySelector<HTMLButtonElement>('[data-next]')!, backB = dlg.querySelector<HTMLButtonElement>('[data-back]')!;
  let guess: { from: number; t: string; hit: boolean } | null = null;
  let alive = true, step = 0, solved = new Set<number>(), mode: 'zoom' | 'eye' = 'zoom', eye = 0;
  const eyeSolved = new Set<number>(), eyeObjs: THREE.Object3D[] = [];
  let cw = STEPS[0].w * 3, cx = STEPS[0].at[0], cy = STEPS[0].at[1];
  let from = { w: cw, x: cx, y: cy }, to = { w: STEPS[0].w, x: cx, y: cy }, t0 = performance.now(), dur = 1400;
  let renderer: THREE.WebGPURenderer | null = null;
  const anims: ((t: number) => void)[] = [];
  const close = () => { alive = false; renderer?.setAnimationLoop(null); renderer?.dispose(); renderer = null; try { window.speechSynthesis?.cancel(); } catch { /* noop */ } dlg.remove(); onOpenChange(false); };
  dlg.addEventListener('close', close);
  dlg.querySelector('[data-close]')!.addEventListener('click', () => dlg.close());

  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x15110c);
  scene.add(new THREE.HemisphereLight(0xfff4e6, 0x2a2018, 1.4)); const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(3, 4, 5); scene.add(key); const rim = new THREE.DirectionalLight(0xbfd6ff, 1.0); rim.position.set(-4, 1, -3); scene.add(rim);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 200000); camera.position.set(0, 0, 60000);
  // 髪の毛（太さ 80 µm）。クマムシの上を、画面の横いっぱいに通す
  const hair = new THREE.Mesh(new THREE.CylinderGeometry(40, 40, 4000, 24), new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.45 }));
  hair.rotation.z = Math.PI / 2; hair.position.set(0, HAIR_Y, -200); scene.add(hair);
  const tags: { el: HTMLElement; p: THREE.Vector3; um: number; lo: number; hi: number }[] = [];
  const tag = (name: string, p: THREE.Vector3, um: number, lo = 6, hi = Infinity, cls = '') => { const el = document.createElement('span'); el.className = 'zt-tag ' + cls; el.textContent = name; labels.append(el); tags.push({ el, p, um, lo, hi }); return el; };
  tag('髪の毛（太さ 80 µm）', new THREE.Vector3(-320, HAIR_Y - 62, 0), 80, 6, Infinity, 'hair');

  // 主人公の大きさの目安（20 µm の玉）を、100 µm の段に置く（2026-12-07）。1 mm の段では「右下の小さな粒」とまぎれるので、ある程度近づいてから見せる
  let heroBall: THREE.Object3D | null = null;
  { const hm = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), new THREE.MeshStandardMaterial({ color: 0x6fd6cf, roughness: 0.4, emissive: 0x1a4a46 })); hm.position.set(386, -45, 60); scene.add(hm); heroBall = hm; tag('主人公（20 µm）', new THREE.Vector3(386, -29, 60), 20, 30, Infinity, 'hero'); }
  tag('べん毛', new THREE.Vector3(363.02, -38.6, 70), 0.05, 30); tag('枯草菌の体（太さ 約 0.8 µm）', new THREE.Vector3(363.45, -38.84, 70), 0.8, 400);
  // 細菌 2 つは、小さく見えている間は 1 つの名札にまとめる。コルポダと細菌の名札は、近づくまで出さない（「予想してみよう」の答えが先に見えないように）
  tag('細菌（2〜3 µm）', new THREE.Vector3(366.5, -45, 70), 3, 40, 90);
  const place = async () => {
    for (const o of PUT) {
      const m = await makeModel(base, o.id); if (!alive) return;
      const box = new THREE.Box3(), tb = new THREE.Box3(); m.group.updateMatrixWorld(true);
      m.group.traverseVisible((x) => { const me = x as THREE.Mesh; if (me.isMesh) { tb.setFromBufferAttribute(me.geometry.attributes.position as THREE.BufferAttribute).applyMatrix4(me.matrixWorld); box.union(tb); } });
      const sz = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
      const holder = new THREE.Group(); holder.add(m.group);
      if (o.um) { m.group.position.sub(c); holder.scale.setScalar(o.um / Math.max(sz.x, sz.y, sz.z)); holder.rotation.x = 0.25; }
      else if (o.id === 'bacillus-subtilis') m.group.traverse((x) => { const me = x as THREE.Mesh; if (!me.isMesh) return; tb.setFromBufferAttribute(me.geometry.attributes.position as THREE.BufferAttribute).applyMatrix4(me.matrix); if (Math.abs(tb.getCenter(new THREE.Vector3()).x) > 1.6) me.visible = false; });
      holder.position.set(...o.at); scene.add(holder); if (m.animate) anims.push(m.animate);
      tag(`${o.name}（${o.len} µm）`, new THREE.Vector3(o.at[0] + o.lab[0], o.at[1] + o.lab[1], o.at[2]), o.len, o.id === 'colpoda' ? 80 : o.um ? 6 : 90);
    }
    // 目線くらべの物：砂の粒（図鑑と同じ石英の粒、0.2 mm）を 4 か所に、主人公の目安の玉、ダンゴムシとミミズ
    const sand = await makeModel(base, 'sand'); if (!alive) return;
    { const box = new THREE.Box3(), tb = new THREE.Box3(); sand.group.updateMatrixWorld(true); sand.group.traverseVisible((x) => { const me = x as THREE.Mesh; if (me.isMesh) { tb.setFromBufferAttribute(me.geometry.attributes.position as THREE.BufferAttribute).applyMatrix4(me.matrixWorld); box.union(tb); } });
      const sz = box.getSize(new THREE.Vector3()); sand.group.position.sub(box.getCenter(new THREE.Vector3()));
      for (const e of EYES) { const h = new THREE.Group(); h.add(e === EYES[0] ? sand.group : sand.group.clone()); h.scale.setScalar(200 / Math.max(sz.x, sz.y, sz.z)); h.position.set(e.grain[0], e.grain[1], 0); scene.add(h); eyeObjs.push(h);
        eyeObjs.push(tag('砂の粒（0.2 mm）', new THREE.Vector3(e.lab[0], e.lab[1], 0), 200, 0, Infinity, 'pin') as unknown as THREE.Object3D); } }
    const me = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), new THREE.MeshStandardMaterial({ color: 0x6fd6cf, roughness: 0.4, emissive: 0x1a4a46 })); me.position.set(-3116, -14, 0); scene.add(me); eyeObjs.push(me);
    eyeObjs.push(tag('主人公（20 µm）', new THREE.Vector3(-3116, 10, 0), 20, 0, Infinity, 'hero') as unknown as THREE.Object3D);
    const pb = makePillbug(); pb.position.set(100000, 0, 0); pb.rotation.set(0.55, -0.35, 0); scene.add(pb); eyeObjs.push(pb);
    eyeObjs.push(tag('オカダンゴムシ（約 1 cm）', new THREE.Vector3(100000, -5200, 0), 10000) as unknown as THREE.Object3D);
    const ew = makeEarthworm(); ew.position.set(400000, 0, 0); ew.rotation.set(1.1, 0, 0); scene.add(ew); eyeObjs.push(ew);
    eyeObjs.push(tag('フトミミズの仲間（約 10 cm）', new THREE.Vector3(400000, -30000, 0), 100000) as unknown as THREE.Object3D);
    showObjs();
  };

  // 目線くらべの物は、目線くらべの間だけ見せる（ズームの旅の 1 mm の場面に砂の粒が出ないように）
  const showObjs = () => { for (const o of eyeObjs) { if (o instanceof HTMLElement) o.style.display = mode === 'eye' ? '' : 'none'; else o.visible = mode === 'eye'; } };
  const flyTo = (w: number, at: [number, number]) => { from = { w: cw, x: cx, y: cy }; to = { w, x: at[0], y: at[1] }; t0 = performance.now(); dur = 1500 + 400 * Math.abs(Math.log10(from.w / to.w)); };
  const ease = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
  const goto = (i: number) => {
    flyTo(STEPS[i].w, STEPS[i].at); step = i; caption();
  };
  const caption = () => {
    dlg.classList.toggle('eye', mode === 'eye');
    if (mode === 'eye') { eyeCaption(); return; }
    const s = STEPS[step];
    dlg.querySelector('.zt-steps')!.innerHTML = STEPS.map((x, i) => `<i class="${i === step ? 'on' : solved.has(i) ? 'done' : ''}">${fmtLen(x.w)}</i>`).join('');
    dlg.querySelector('h3')!.textContent = s.title;
    const gs = guess && guess.from === step - 1 ? `予想は「${guess.t}」。${guess.hit ? '当たり！' : 'さて、本当は？'}　` : '';
    dlg.querySelector('.zt-text')!.textContent = gs + s.text;
    const ask = dlg.querySelector<HTMLElement>('.zt-ask')!;
    ask.innerHTML = `<b>考えてみよう</b><p>${s.q}</p><div class="zt-pick"></div><p class="zt-msg"></p>`;
    const pk = ask.querySelector('.zt-pick')!, msg = ask.querySelector<HTMLElement>('.zt-msg')!;
    const okText = s.pick[0];
    const done = () => { msg.innerHTML = `<b class="zt-ok">○ そのとおり！</b>${s.a}${step === STEPS.length - 1 ? rewardHtml() : ''}`; pk.querySelectorAll('button').forEach((b) => { b.disabled = true; if (b.textContent === okText) b.classList.add('yes'); }); };
    for (const o of shuffle(s.pick)) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn zt-opt'; b.textContent = o; pk.append(b);
      b.addEventListener('click', () => {
        const ok = o === okText; window.dispatchEvent(new CustomEvent('undersoil:ask', { detail: { ok } }));
        if (!ok) { b.classList.add('no'); b.disabled = true; msg.textContent = 'ちがうみたい。もう一度考えてみよう'; return; }
        solved.add(step); if (step === STEPS.length - 1) { try { localStorage.setItem('undersoil.zoomCard', '1'); } catch { /* noop */ } } done(); nav(); if (introMode() !== 'off') narrate('そのとおり。' + s.a);
      });
    }
    if (solved.has(step)) done();
    nav();
    if (introMode() !== 'off') narrate(`${s.title}。${s.text}${solved.has(step) ? '' : s.q}`);
  };
  const eyeCaption = () => {
    const e = EYES[eye];
    dlg.querySelector('.zt-eyes')!.innerHTML = EYES.map((x, i) => `<button type="button" class="btn${i === eye ? ' on' : ''}" data-eye="${i}">${eyeSolved.has(i) ? '✓ ' : ''}${x.name}の目線</button>`).join('');
    dlg.querySelectorAll<HTMLButtonElement>('[data-eye]').forEach((b) => b.addEventListener('click', () => { eye = Number(b.dataset.eye); flyTo(EYES[eye].w, EYES[eye].at); caption(); }));
    dlg.querySelector('h3')!.textContent = `${e.name}の目線`; dlg.querySelector('.zt-text')!.textContent = e.text;
    const okText = FEEL[e.ok], opts = shuffle([okText, ...shuffle(FEEL.filter((x) => x !== okText)).slice(0, 2)]);
    const q = `${e.name}にとって砂の粒（0.2 mm）は、人（背の高さ 1.6 m）にとっての何くらい？`;
    const ask = dlg.querySelector<HTMLElement>('.zt-ask')!;
    ask.innerHTML = `<b>考えてみよう</b><p>${q}</p><div class="zt-pick"></div><p class="zt-msg"></p>`;
    const pk = ask.querySelector('.zt-pick')!, msg = ask.querySelector<HTMLElement>('.zt-msg')!;
    const done = () => { msg.innerHTML = `<b class="zt-ok">○ そのとおり！</b>${e.a}${eyeSolved.size === EYES.length ? '<br>4 つの目線をぜんぶ体験した！同じ砂の粒でも、体の大きさで「山」にも「ゴマ粒」にもなる。' : ''}`; pk.querySelectorAll('button').forEach((b) => { b.disabled = true; if (b.textContent === okText) b.classList.add('yes'); }); };
    for (const o of opts) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn zt-opt'; b.textContent = o; pk.append(b);
      b.addEventListener('click', () => {
        const ok = o === okText; window.dispatchEvent(new CustomEvent('undersoil:ask', { detail: { ok } }));
        if (!ok) { b.classList.add('no'); b.disabled = true; msg.textContent = 'ちがうみたい。もう一度考えてみよう'; return; }
        eyeSolved.add(eye); done(); dlg.querySelector(`[data-eye="${eye}"]`)!.textContent = `✓ ${e.name}の目線`; if (introMode() !== 'off') narrate('そのとおり。' + e.a);
      });
    }
    if (eyeSolved.has(eye)) done();
    if (introMode() !== 'off') narrate(`${e.name}の目線。${e.text}${eyeSolved.has(eye) ? '' : q}`);
  };
  dlg.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) => b.addEventListener('click', () => {
    const m = b.dataset.mode as 'zoom' | 'eye'; if (m === mode) return; mode = m;
    dlg.querySelectorAll('[data-mode]').forEach((x) => x.classList.toggle('on', x === b)); showObjs();
    if (mode === 'eye') flyTo(EYES[eye].w, EYES[eye].at); else flyTo(STEPS[step].w, STEPS[step].at);
    caption();
  }));
  const nav = () => {
    backB.disabled = step === 0; nextB.disabled = !solved.has(step);
    nextB.textContent = step === STEPS.length - 1 ? 'もう一度はじめから ▶' : step === STEPS.length - 2 ? 'もとの広さへもどる ▶' : 'もっと小さく ▶';
    nextB.title = solved.has(step) ? '' : '「考えてみよう」に答えると進めます';
  };
  // 次の段へ進む前に予想させる（2026-12-07）。どれを選んでも進み、次の段の説明で答え合わせ
  const predict = () => {
    const pr = STEPS[step].pred!, ask = dlg.querySelector<HTMLElement>('.zt-ask')!;
    ask.innerHTML = `<b>予想してみよう</b><p>${pr.q}</p><div class="zt-pick"></div>`; nextB.disabled = true;
    for (const o of shuffle(pr.pick)) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn zt-opt'; b.textContent = o; ask.querySelector('.zt-pick')!.append(b);
      b.addEventListener('click', () => { guess = { from: step, t: o, hit: o === pr.pick[0] }; goto(step + 1); });
    }
    if (introMode() !== 'off') narrate(pr.q);
  };
  nextB.addEventListener('click', () => { if (!solved.has(step)) return; if (step === STEPS.length - 1) { solved = new Set(); guess = null; goto(0); } else if (STEPS[step].pred && guess?.from !== step) predict(); else goto(step + 1); });
  backB.addEventListener('click', () => { if (step > 0) goto(step - 1); });

  const v = new THREE.Vector3();
  const frame = () => {
    if (!renderer) return;
    const w = view.clientWidth || 300, h = view.clientHeight || 200; renderer.setSize(w, h, false);
    const k = ease(Math.min(1, (performance.now() - t0) / dur));
    cw = Math.exp(Math.log(from.w) + (Math.log(to.w) - Math.log(from.w)) * k);
    const kc = Math.min(1, k * 1.25); cx = from.x + (to.x - from.x) * kc; cy = from.y + (to.y - from.y) * kc;
    const hh = cw * h / w / 2; camera.left = cx - cw / 2; camera.right = cx + cw / 2; camera.top = cy + hh; camera.bottom = cy - hh; camera.updateProjectionMatrix();
    if (heroBall) heroBall.visible = mode === 'zoom' && cw < 300;
    const tt = performance.now() / 1000; for (const a of anims) a(tt);
    renderer.render(scene, camera);
    // 目盛り：画面の横はばの 2〜5 分の 1 くらいになる、きりのよい長さ（1・2・5 × 10 の何乗）
    const target = cw / 4, p10 = 10 ** Math.floor(Math.log10(target)), m = target / p10, nice = (m >= 5 ? 5 : m >= 2 ? 2 : 1) * p10;
    bar.style.width = `${(nice / cw) * w}px`; barT.textContent = fmtLen(+nice.toPrecision(3)); widthT.textContent = `横はば ${fmtLen(+cw.toPrecision(2))}`;
    for (const g of tags) {
      v.copy(g.p).project(camera); const px = (v.x + 1) / 2 * w, py = (1 - v.y) / 2 * h, size = (g.um / cw) * w;
      const show = size > g.lo && size < g.hi && size < w * 1.6 && px > -40 && px < w + 40 && py > -20 && py < h + 20;
      const half = g.el.offsetWidth / 2 + 4, qx = Math.min(Math.max(px, half), w - half);
      g.el.style.opacity = show ? '1' : '0'; g.el.style.transform = `translate(${qx}px, ${py}px) translate(-50%, -50%)`;
    }
  };

  dlg.showModal(); onOpenChange(true); caption();
  void (async () => {
    renderer = new THREE.WebGPURenderer({ canvas, antialias: true }); await renderer.init(); if (!alive) { renderer.dispose(); return; }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.toneMapping = THREE.NeutralToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setAnimationLoop(frame);
    await place(); t0 = performance.now();
  })();
  (window as unknown as { __zoom?: unknown }).__zoom = { get step() { return step; }, get width() { return cw; }, solve: () => { solved.add(step); caption(); }, next: () => nextB.click(), get mode() { return mode; }, get eye() { return eye; } };
  return dlg;
}
