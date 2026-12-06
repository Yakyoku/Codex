// ズームの旅（2026-12-06）：クマムシから細菌まで、見る広さを 10 分の 1 ずつ縮めていく。
//   ・3 つの生き物を、本当の大きさの比のまま 1 つの場面に並べる（長さの単位は µm）
//   ・正射影のカメラで、画面の横はば 1 mm → 100 µm → 10 µm と縮める。目盛りの長さは、いつも本当の長さ
//   ・それぞれの段で「だいたい何倍？」を選んで答える。まちがえたら選び直し、正解すると次へ進める
//   ・大きさはカードの「実際の大きさ」と同じ値（図鑑の UM）：クマムシ 500、コルポダ 60、枯草菌 3、シュードモナス 2.5、髪の毛の太さ 80
import * as THREE from 'three/webgpu';
import { makeModel } from './zukanModel';
import { introMode, narrate } from './card';

type Step = { w: number; at: [number, number]; title: string; text: string; q: string; pick: string[]; a: string };
// um：いちばん長い所をこの長さ（µm）にそろえる。0 はモデルがもともと µm の単位で作ってあるもの（細菌）。枯草菌は 3 つつながった鎖のうち、まん中の 1 つだけを見せる。lab：名札の位置（物の中心からのずれ、µm）
const PUT: { id: string; um: number; at: [number, number, number]; name: string; len: number; lab: [number, number] }[] = [
  { id: 'paramacrobiotus-metropolitanus', um: 500, at: [0, -20, 0], name: 'クマムシ', len: 500, lab: [0, -105] },
  { id: 'colpoda', um: 60, at: [330, -40, 60], name: 'コルポダ', len: 60, lab: [0, -36] },
  { id: 'bacillus-subtilis', um: 0, at: [364, -39.2, 70], name: '枯草菌', len: 3, lab: [0, -0.75] },
  { id: 'pseudomonas-fluorescens', um: 0, at: [369, -41.2, 70], name: 'シュードモナス', len: 2.5, lab: [0.2, 0.75] },
];
const HAIR_Y = 175;
const STEPS: Step[] = [
  { w: 1000, at: [60, 40], title: '横はば 1 mm の世界', text: 'クマムシ（トウキョウチョウメイムシ）の体の長さは、約（やく）0.5 mm。上の茶色い帯（おび）は、髪（かみ）の毛の太さ（約 0.08 mm）。右下の小さな粒（つぶ）に気づいたかな？',
    q: 'クマムシの体の長さは、髪の毛の太さの、だいたい何本分？', pick: ['6 本分くらい', '60 本分くらい', '1 本分くらい'], a: '0.5 mm ÷ 0.08 mm で、約 6 本分。髪の毛を 6 本ならべると、クマムシの長さになるよ。' },
  { w: 100, at: [348, -40], title: '横はば 100 µm の世界（10 分の 1）', text: '1 mm の 10 分の 1 が 100 µm（マイクロメートル）。さっきの粒は、繊毛虫（せんもうちゅう）のコルポダ。長さは約 60 µm。コルポダの右にも、もっと小さな点があるよ。',
    q: 'コルポダの長さは、クマムシのだいたい何分の 1？', pick: ['約 8 分の 1', '約 2 分の 1', '約 100 分の 1'], a: '60 µm ÷ 500 µm で、約 8 分の 1。人の背の高さを 1.6 m とすると、20 cm くらいの大きさ。' },
  { w: 10, at: [366, -40.2], title: '横はば 10 µm の世界（さらに 10 分の 1）', text: '小さな点は、細菌（さいきん）だった。長い方が枯草菌（こそうきん、長さ約 3 µm）、短い方がシュードモナスの仲間（なかま、約 2.5 µm）。細い糸は、泳ぐための べん毛（もう）。',
    q: 'コルポダの長さだけ、枯草菌を一列にならべると、何こくらい？', pick: ['20 こくらい', '2 こくらい', '200 こくらい'], a: '60 µm ÷ 3 µm で、約 20 こ。細菌は、コルポダのえさにもなる大きさ。' },
  { w: 1000, at: [60, 40], title: 'もう一度、横はば 1 mm へ', text: 'もとの広さにもどってきた。枯草菌は、ここではもう見えないほど小さい。でも土の中には、こんな細菌が数え切れないほどいる。',
    q: 'クマムシの長さだけ、枯草菌を一列にならべると、何こくらい？', pick: ['約 170 こ', '約 17 こ', '約 1700 こ'], a: '500 µm ÷ 3 µm で、約 170 こ。10 倍を 2 回くり返すと 100 倍、3 回で 1000 倍。ズームの旅は、10 倍ずつのぼり下りする旅だったんだ。' },
];
const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const fmtLen = (um: number) => (um >= 1000 ? `${um / 1000} mm` : `${um} µm`);

export function openZoomTrip(base: string, onOpenChange: (open: boolean) => void = () => {}) {
  const dlg = document.createElement('dialog'); dlg.className = 'zoomtrip'; document.body.append(dlg);
  dlg.innerHTML = `<div class="zt-head"><h2>ズームの旅<small>10 分の 1 ずつ、小さな世界へ</small></h2><button type="button" class="btn" data-close>とじる</button></div>
    <div class="zt-view"><canvas></canvas><div class="zt-labels"></div><div class="zt-scale"><i></i><span></span></div><div class="zt-width"></div></div>
    <div class="zt-cap"><div class="zt-steps"></div><h3></h3><p class="zt-text"></p><div class="zt-ask"></div></div><div class="zt-nav"><button type="button" class="btn" data-back>◀ もどる</button><button type="button" class="btn primary" data-next>もっと小さく ▶</button></div>`;
  const canvas = dlg.querySelector('canvas')!, view = dlg.querySelector<HTMLElement>('.zt-view')!, labels = dlg.querySelector<HTMLElement>('.zt-labels')!;
  const bar = dlg.querySelector<HTMLElement>('.zt-scale i')!, barT = dlg.querySelector<HTMLElement>('.zt-scale span')!, widthT = dlg.querySelector<HTMLElement>('.zt-width')!;
  const nextB = dlg.querySelector<HTMLButtonElement>('[data-next]')!, backB = dlg.querySelector<HTMLButtonElement>('[data-back]')!;
  let alive = true, step = 0, solved = new Set<number>();
  let cw = STEPS[0].w * 3, cx = STEPS[0].at[0], cy = STEPS[0].at[1];
  let from = { w: cw, x: cx, y: cy }, to = { w: STEPS[0].w, x: cx, y: cy }, t0 = performance.now(), dur = 1400;
  let renderer: THREE.WebGPURenderer | null = null;
  const anims: ((t: number) => void)[] = [];
  const close = () => { alive = false; renderer?.setAnimationLoop(null); renderer?.dispose(); renderer = null; try { window.speechSynthesis?.cancel(); } catch { /* noop */ } dlg.remove(); onOpenChange(false); };
  dlg.addEventListener('close', close);
  dlg.querySelector('[data-close]')!.addEventListener('click', () => dlg.close());

  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x15110c);
  scene.add(new THREE.HemisphereLight(0xfff4e6, 0x2a2018, 1.4)); const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(3, 4, 5); scene.add(key); const rim = new THREE.DirectionalLight(0xbfd6ff, 1.0); rim.position.set(-4, 1, -3); scene.add(rim);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 6000); camera.position.set(0, 0, 3000);
  // 髪の毛（太さ 80 µm）。クマムシの上を、画面の横いっぱいに通す
  const hair = new THREE.Mesh(new THREE.CylinderGeometry(40, 40, 4000, 24), new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.45 }));
  hair.rotation.z = Math.PI / 2; hair.position.set(0, HAIR_Y, -200); scene.add(hair);
  const tags: { el: HTMLElement; p: THREE.Vector3; um: number; lo: number; hi: number }[] = [];
  const tag = (name: string, p: THREE.Vector3, um: number, lo = 6, hi = Infinity) => { const el = document.createElement('span'); el.className = 'zt-tag'; el.textContent = name; labels.append(el); tags.push({ el, p, um, lo, hi }); };
  tag('髪の毛（太さ 80 µm）', new THREE.Vector3(-320, HAIR_Y - 62, 0), 80);

  // 細菌 2 つは、小さく見えている間は 1 つの名札にまとめる
  tag('細菌（2〜3 µm）', new THREE.Vector3(366.5, -45, 70), 3, 6, 90);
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
      tag(`${o.name}（${o.len} µm）`, new THREE.Vector3(o.at[0] + o.lab[0], o.at[1] + o.lab[1], o.at[2]), o.len, o.um ? 6 : 90);
    }
  };

  const ease = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
  const goto = (i: number) => {
    from = { w: cw, x: cx, y: cy }; to = { w: STEPS[i].w, x: STEPS[i].at[0], y: STEPS[i].at[1] }; t0 = performance.now();
    dur = 1500 + 400 * Math.abs(Math.log10(from.w / to.w)); step = i; caption();
  };
  const caption = () => {
    const s = STEPS[step];
    dlg.querySelector('.zt-steps')!.innerHTML = STEPS.map((x, i) => `<i class="${i === step ? 'on' : solved.has(i) ? 'done' : ''}">${fmtLen(x.w)}</i>`).join('');
    dlg.querySelector('h3')!.textContent = s.title; dlg.querySelector('.zt-text')!.textContent = s.text;
    const ask = dlg.querySelector<HTMLElement>('.zt-ask')!;
    ask.innerHTML = `<b>考えてみよう</b><p>${s.q}</p><div class="zt-pick"></div><p class="zt-msg"></p>`;
    const pk = ask.querySelector('.zt-pick')!, msg = ask.querySelector<HTMLElement>('.zt-msg')!;
    const okText = s.pick[0];
    const done = () => { msg.innerHTML = `<b class="zt-ok">○ そのとおり！</b>${s.a}`; pk.querySelectorAll('button').forEach((b) => { b.disabled = true; if (b.textContent === okText) b.classList.add('yes'); }); };
    for (const o of shuffle(s.pick)) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn zt-opt'; b.textContent = o; pk.append(b);
      b.addEventListener('click', () => {
        const ok = o === okText; window.dispatchEvent(new CustomEvent('undersoil:ask', { detail: { ok } }));
        if (!ok) { b.classList.add('no'); b.disabled = true; msg.textContent = 'ちがうみたい。もう一度考えてみよう'; return; }
        solved.add(step); done(); nav(); if (introMode() !== 'off') narrate('そのとおり。' + s.a);
      });
    }
    if (solved.has(step)) done();
    nav();
    if (introMode() !== 'off') narrate(`${s.title}。${s.text}${solved.has(step) ? '' : s.q}`);
  };
  const nav = () => {
    backB.disabled = step === 0; nextB.disabled = !solved.has(step);
    nextB.textContent = step === STEPS.length - 1 ? 'もう一度はじめから ▶' : step === STEPS.length - 2 ? 'もとの広さへもどる ▶' : 'もっと小さく ▶';
    nextB.title = solved.has(step) ? '' : '「考えてみよう」に答えると進めます';
  };
  nextB.addEventListener('click', () => { if (!solved.has(step)) return; if (step === STEPS.length - 1) { solved = new Set(); goto(0); } else goto(step + 1); });
  backB.addEventListener('click', () => { if (step > 0) goto(step - 1); });

  const v = new THREE.Vector3();
  const frame = () => {
    if (!renderer) return;
    const w = view.clientWidth || 300, h = view.clientHeight || 200; renderer.setSize(w, h, false);
    const k = ease(Math.min(1, (performance.now() - t0) / dur));
    cw = Math.exp(Math.log(from.w) + (Math.log(to.w) - Math.log(from.w)) * k);
    const kc = Math.min(1, k * 1.25); cx = from.x + (to.x - from.x) * kc; cy = from.y + (to.y - from.y) * kc;
    const hh = cw * h / w / 2; camera.left = cx - cw / 2; camera.right = cx + cw / 2; camera.top = cy + hh; camera.bottom = cy - hh; camera.updateProjectionMatrix();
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
  (window as unknown as { __zoom?: unknown }).__zoom = { get step() { return step; }, get width() { return cw; }, solve: () => { solved.add(step); caption(); }, next: () => nextB.click() };
  return dlg;
}
