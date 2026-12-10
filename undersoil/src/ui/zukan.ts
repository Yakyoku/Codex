// 図鑑（依頼書の「初登場時の紹介と図鑑」）：一度紹介した生き物と土の要素を登録し、いつでも開ける。
//   ・3D モデルを指やマウスで回して、細部まで見られる（ゆっくり自動で回る）
//   ・実際の大きさを、主人公（20 µm）や身近なものと並べて比べられる
//   ・姿の特徴、動き方、土の中での働き、関係を、短い文章で読める（文章は台帳 SPECIES.md から scripts/zukan-text.py で写したもの）
//   ・出会っていないものは、輪郭（黒い影）だけを表示する
// 3D の表示には、図鑑を開いている間だけ小さな描画を 1 つ作り、閉じると捨てる（本体の描画は、その間止める）。
import { askOf, foundSet, missSet, mountPick } from './card';
import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SPECIES, type Species } from '../game/species';
import { makeModel } from './zukanModel';
import { openZoomTrip } from './zoomTrip';
import SOUNDS from '../data/sounds.json';

const KEY = 'undersoil.zukan';
const ORDER = ['water-film', 'aggregate', 'sand', 'humus', 'clay', 'bacillus-subtilis', 'pseudomonas-fluorescens', 'colpoda', 'paramacrobiotus-metropolitanus', 'rhizophagus-irregularis', 'clover-seed', 'trifolium-repens', 'horornis-diphone', 'alauda-arvensis', 'apis-mellifera'];
/** 大きさくらべ用のおおよその大きさ（µm）。カードの「実際の大きさ」と同じ値 */
// ステージ2（準備中）の 6 つ。ステージ1 の図鑑の数（完成のごほうび）には入れない
const ORDER2 = ['acanthamoeba', 'acrobeloides', 'nitrosospira', 'streptomyces', 'root-hair', 'root-mucilage'];
const ALL = [...ORDER, ...ORDER2];
const UM: Record<string, number> = { acanthamoeba: 30, acrobeloides: 400, nitrosospira: 2, streptomyces: 1, 'root-hair': 10, 'water-film': 0.015, aggregate: 250, sand: 200, humus: 50, clay: 1, 'bacillus-subtilis': 3, 'pseudomonas-fluorescens': 2.5, colpoda: 60, 'rhizophagus-irregularis': 90, 'horornis-diphone': 150000, 'alauda-arvensis': 170000, 'apis-mellifera': 13000, 'paramacrobiotus-metropolitanus': 500, 'clover-seed': 1200, 'trifolium-repens': 4000 };
const fmt = (x: number) => (x >= 10 ? Math.round(x).toLocaleString() : x >= 1 ? x.toFixed(1).replace(/\.0$/, '') : x >= 0.01 ? x.toFixed(2) : x.toFixed(3));

// 声の録音の出どころ（2026-12-03）：録った人・場所・日付・ライセンスを、声の絵の下にそのまま書く。
// とくにヒバリは日本ではなくフランスで録った同じ種の声なので、そのことが図鑑の上で分かるようにする
const REC_KEY: Record<string, string> = { 'horornis-diphone': 'uguisu', 'alauda-arvensis': 'hibari', 'apis-mellifera': 'honeybee' };
const recOf = (id: string) => { const k = REC_KEY[id]; const it = k ? (SOUNDS as { items: { file: string; by: string; where: string; license: string }[] }).items.find((x) => x.file.includes(k)) : null;
  return it ? `<span class="zk-rec">録音：${it.by}（${it.where}）・${it.license.replace(/（.*$/, '')}${k === 'hibari' ? '<br>日本ではなく、フランスで録った同じ種（ヒバリ）の声です' : ''}</span>` : ''; };

export function makeZukan(base: string, onOpenChange: (open: boolean) => void) {
  let met = new Set<string>(); try { met = new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]')); } catch { /* その場かぎり */ }
  const dlg = document.createElement('dialog'); dlg.className = 'zukan'; document.body.append(dlg);
  let r3: { renderer: THREE.WebGPURenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; controls: OrbitControls; model: THREE.Object3D | null; anim?: (t: number) => void; shadow: boolean; detail?: { at: THREE.Object3D; toward: THREE.Object3D; r: number; label: string } } | null = null;
  let cur = ALL.find((id) => met.has(id)) ?? ORDER[0], loadSeq = 0;

  const item = (id: string) => {
    const s = SPECIES[id], on = met.has(id);
    return `<button type="button" class="zk-item ${on ? '' : 'off'} ${id === cur ? 'cur' : ''}" data-id="${id}">${on ? (s.title ?? s.nameJa) : '？？？'}${on && askOf(id)?.pick && missSet().has(id) ? '<i class="zk-miss" title="もう一度考えてみよう">？</i>' : ''}<small>${s.habitat === 'surface' ? '地上の生き物（声）' : s.kind === 'organism' ? '生き物' : '土のしくみ'}</small></button>`;
  };
  const list = () => ORDER.filter((id) => SPECIES[id]).map(item).join('') + (ORDER2.some((id) => met.has(id)) ? `<p class="zk-sec">ステージ2（準備中）　${ORDER2.filter((id) => met.has(id)).length} / ${ORDER2.length}</p>` + ORDER2.filter((id) => SPECIES[id]).map(item).join('') : '');
  const sizeRow = (id: string) => {
    if (UM[id] === undefined) return '';
    const um = UM[id], me = 20, hair = 80;
    const rel = (x: number, name: string) => x / um >= 1.05 ? `${name}の ${fmt(x / um)} 分の 1` : um / x >= 1.05 ? `${name}の ${fmt(um / x)} 倍` : `${name}と同じくらい`;
    const lo = -2, hi = um > 9000 ? 6 : 4, X = (v: number) => ((Math.log10(Math.max(v, 0.01)) - lo) / (hi - lo)) * 100;
    return `<div class="zk-size"><div class="zk-bar"><i style="left:${X(um)}%" class="me-this"></i><i style="left:${X(me)}%" class="me-hero"></i><i style="left:${X(hair)}%" class="me-hair"></i></div>
      <div class="zk-legend"><span class="a">● これ</span><span class="b">● 主人公（20 µm）</span><span class="c">● 髪の毛の太さ（80 µm）</span><small>目盛りは 1 つ右へ行くごとに 10 倍（0.01 µm 〜 ${hi === 6 ? '1 m' : '10 mm'}）</small></div>
      <p>${rel(me, '主人公')}、${rel(hair, '髪の毛の太さ')}。</p></div>`;
  };
  const detail = (s: Species) => {
    const on = met.has(s.id);
    if (!on) return `<h3>？？？</h3><p class="zk-lock">まだ出会っていません。土の中を巡って、この生き物（もの）に出会うと、図鑑に登録されます。</p>`;
    const row = (k: string, v?: string) => (v ? `<dt>${k}</dt><dd>${v}</dd>` : '');
    return `<h3>${s.title ?? s.nameJa}</h3>${s.sci ? `<p class="zk-sci"><i>${s.sci}</i>　${s.taxon ?? ''}</p>` : ''}
      <p class="zk-size-t"><b>${s.size}</b>　${s.sizeCompare}</p>${sizeRow(s.id)}
      ${!s.look && s.intro ? `<p class="zk-intro">${s.intro}</p>` : ''}<dl>${row('姿（すがた）', s.look)}${row('動き方', s.motion)}${row('土の中での働き', s.role)}${row('関係', s.relations)}</dl>${(() => { const k = askOf(s.id); return k ? (k.pick && missSet().has(s.id) ? `<div class="zk-ask zk-retry"><b>考えてみよう</b><em>もう一度</em>${k.q}</div>` : '') + [...(k.pick && missSet().has(s.id) ? [] : [k]), ...(k.more ?? []).filter((x) => !x.key || foundSet().has(x.key))].map((x) => `<details class="zk-ask"><summary><b>考えてみよう</b>${x.q}<span>答えを見る</span></summary><p>${x.a}</p></details>`).join('') : ''; })()}`;
  };
  let cutFn: ((on: boolean) => void) | undefined;
  const extras = (id: string) => id !== 'rhizophagus-irregularis' || !met.has(id) ? '' : `<div class="zk-extra">
      <h4>胞子を半分に切る</h4><button type="button" class="btn" data-cut>半分に切る</button>
      <ul class="zk-cutkey"><li><i style="background:#f3efe4"></i>外側の壁（L1）：無色、厚さ 約 0.5〜1.5 µm。育つと、はがれていく</li><li><i style="background:#e9ddb9"></i>まん中の壁（L2）：無色、約 1〜5 µm</li><li><i style="background:#c8a050"></i>内側の壁（L3）：淡い黄色〜黄褐色、約 2〜5.5 µm。胞子の色はこの壁の色</li><li><i style="background:#e6cf8c"></i>中身：油の粒などが、ぎっしり詰まっている</li></ul>
      <h4>菌糸が伸びる（本物の時間の経過）</h4><div class="zk-tl" style="background-image:url(${base}photos/amf-1.webp)"></div><input type="range" min="0" max="2" step="1" value="0" data-tl><span class="zk-tlv">0 時間</span>
      <small>位相差顕微鏡、目盛り 0.1 mm。Richter et al. 2024, Lab on a Chip, Fig. 2a（一部を切り抜き）/ CC BY 3.0。12 時間で 約 0.2 mm 伸びている（図からの目測）</small></div>`;
  const render = () => {
    dlg.innerHTML = `<div class="zk-head"><h2>図鑑（ずかん）<small>${ORDER.filter((id) => met.has(id)).length} / ${ORDER.length}</small></h2>${ORDER.every((id) => met.has(id)) ? '<button type="button" class="btn primary" data-year>図鑑完成のごほうび：土の一年を見る</button>' : ''}<button type="button" class="btn" data-zoom>ズームの旅</button><button type="button" class="btn" data-close>とじる</button></div>
      <div class="zk-body"><nav class="zk-list">${list()}</nav>
      <section class="zk-main">${SPECIES[cur]?.spect ? `<div class="zk-3d zk-voice">${met.has(cur) ? `<img src="${base}${SPECIES[cur].spect}" alt=""><button type="button" class="btn primary" data-play>▶ 本物の声を聞く</button><span class="zk-hint">声の絵（横が時間、たてが音の高さ）。出典は「本物に会うには」と同じ一覧（Docs/LICENSES.md）</span>${recOf(cur)}` : '<span class="zk-hint">地上で声を聞くと、登録されます</span>'}</div>` : `<div class="zk-3d"><canvas></canvas><span class="zk-hint">${met.has(cur) ? '指やマウスで回せます。色は見分けるための色です' : '輪郭（りんかく）だけ表示しています'}</span></div>`}<div class="zk-text">${detail(SPECIES[cur])}${extras(cur)}</div></section></div>`;
    dlg.querySelector('[data-close]')!.addEventListener('click', () => dlg.close());
    // 2026-12-05：紹介カードで、はじめの予想をまちがえた問いは、図鑑でもう一度選んで答え直せる（正解まで）
    { const rt = dlg.querySelector('.zk-retry'), k = askOf(cur); if (rt && k) mountPick(rt, cur, k, () => {}, () => { rt.querySelector('em')?.remove(); dlg.querySelector(`.zk-item[data-id="${cur}"] .zk-miss`)?.remove(); }); }
    // 2026-12-06：ズームの旅（クマムシから細菌まで、10 分の 1 ずつ）。図鑑を閉じてから開き、旅を閉じるまで本体の描画は止めたまま
    dlg.querySelector('[data-zoom]')?.addEventListener('click', () => { dlg.close(); openZoomTrip(base, onOpenChange); });
    dlg.querySelector('[data-year]')?.addEventListener('click', () => { dlg.close(); window.dispatchEvent(new CustomEvent('undersoil:year')); });
    { const pb = dlg.querySelector<HTMLButtonElement>('[data-play]'); let au: HTMLAudioElement | null = null;
      pb?.addEventListener('click', () => { const sp = SPECIES[cur]; if (!sp?.sound) return; au?.pause(); au = new Audio(base + sp.sound); void au.play(); });
      dlg.addEventListener('close', () => au?.pause(), { once: true }); }
    { const cb = dlg.querySelector<HTMLButtonElement>('[data-cut]'); let cutOn = false; cb?.addEventListener('click', () => { cutOn = !cutOn; cutFn?.(cutOn); cb.textContent = cutOn ? 'もとにもどす' : '半分に切る'; if (r3) { r3.controls.autoRotate = !cutOn; if (cutOn) { r3.camera.position.set(0, 0.4, 5.2); r3.controls.target.set(0, 0, 0); } } });
      const tl = dlg.querySelector<HTMLInputElement>('[data-tl]'), tv = dlg.querySelector('.zk-tlv'), box = dlg.querySelector<HTMLElement>('.zk-tl');
      tl?.addEventListener('input', () => { const k = Number(tl.value); if (box) box.style.backgroundPosition = `0 ${k * 50}%`; if (tv) tv.textContent = `${k * 6} 時間`; }); }
    dlg.querySelectorAll<HTMLButtonElement>('.zk-item').forEach((b) => b.addEventListener('click', () => { cur = b.dataset.id!; render(); void show3d(); }));
  };
  const setupRenderer = async () => {
    const canvas = dlg.querySelector('.zk-3d canvas') as HTMLCanvasElement;
    if (r3) { r3.renderer.setAnimationLoop(null); r3.renderer.dispose(); r3 = null; }
    const renderer = new THREE.WebGPURenderer({ canvas, antialias: true, alpha: true }); await renderer.init();
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.toneMapping = THREE.NeutralToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene();
    // 2026-12-07：輪郭が背景にとけないよう、後ろの左右から2本の光で縁どり、下からも少し照らす（38回目の採点で、まだ輪郭がとけると言われ、縁どりの光を約 1.3 倍に）
    scene.add(new THREE.HemisphereLight(0xfff4e6, 0x3a2e22, 1.6)); const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(3, 4, 5); scene.add(key); const rim = new THREE.DirectionalLight(0xbfd6ff, 3.2); rim.position.set(-4, 1.5, -3); scene.add(rim); const rim2 = new THREE.DirectionalLight(0xffe2b8, 2.4); rim2.position.set(4, 2, -3.5); scene.add(rim2); const under = new THREE.DirectionalLight(0xffd9a8, 0.6); under.position.set(0, -4, 2); scene.add(under);
    const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 100); camera.position.set(0, 0.6, 5.2);
    const controls = new OrbitControls(camera, canvas); controls.enableDamping = true; controls.autoRotate = true; controls.autoRotateSpeed = 1.2; controls.enablePan = false; controls.minDistance = 2.2; controls.maxDistance = 10;
    r3 = { renderer, scene, camera, controls, model: null, shadow: false };
    const size = () => { const w = canvas.clientWidth || 300, h = canvas.clientHeight || 300; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }; size();
    const t0 = performance.now();
    // 小さくて全身の絵では読めない見どころ（線虫の頭の突起など）は、カードの左下の角に、もう 1 台のカメラで写した拡大の小窓を重ねる（WebGPU の画面の座標は左上が原点）
    const dcam = new THREE.PerspectiveCamera(32, 1, 0.001, 100), pa = new THREE.Vector3(), pt = new THREE.Vector3(), vs = new THREE.Vector4();
    renderer.setAnimationLoop(() => { if (!r3) return; size(); r3.controls.update(); r3.anim?.((performance.now() - t0) / 1000); renderer.render(scene, camera);
      const d = r3.detail; if (d && r3.model) { r3.model.updateMatrixWorld(true); d.at.getWorldPosition(pa); d.toward.getWorldPosition(pt); const rw = d.r * r3.model.scale.x, dist = rw / Math.tan((16 * Math.PI) / 180);
        dcam.position.copy(pt).sub(pa).normalize().multiplyScalar(dist).add(pa); dcam.near = dist * 0.2; dcam.far = dist * 5; dcam.lookAt(pa); dcam.updateProjectionMatrix();
        const w = canvas.clientWidth || 300, h = canvas.clientHeight || 300, sq = Math.round(Math.min(w, h) * 0.38), x0 = 12, y0 = h - 34 - sq; renderer.getViewport(vs);
        renderer.setScissorTest(true); renderer.setViewport(x0, y0, sq, sq); renderer.setScissor(x0, y0, sq, sq); const ac = renderer.autoClear; renderer.autoClear = false; renderer.clear(); renderer.render(scene, dcam); renderer.autoClear = ac; renderer.setScissorTest(false); renderer.setViewport(vs.x, vs.y, vs.z, vs.w); } });
  };
  const show3d = async () => {
    if (SPECIES[cur]?.spect) { if (r3) { r3.renderer.setAnimationLoop(null); r3.renderer.dispose(); r3 = null; } return; }   // 地上の生き物は、3D の代わりに声の絵
    await setupRenderer(); if (!r3) return;
    const seq = ++loadSeq, id = cur, on = met.has(id);
    const m = await makeModel(base, id); if (seq !== loadSeq || !r3) return;
    // 大きさをそろえて、真ん中に置く
    // 2026-12-03：表示されている物だけで大きさを測り、縦長の枠（スマホ・狭い画面）では横に長い物を小さめにして、はみ出さないようにする
    // シェイプキー（動き）でふくらんだ枠を使うと小さく映るので、元の頂点で測る
    const box = new THREE.Box3(), tb = new THREE.Box3(); m.group.updateMatrixWorld(true); m.group.traverseVisible((o) => { const me = o as THREE.Mesh; if (me.isMesh) { tb.setFromBufferAttribute(me.geometry.attributes.position as THREE.BufferAttribute).applyMatrix4(me.matrixWorld); box.union(tb); } });
    // 52〜57回目の採点（3人）：どの生き物もカードの 4〜5 割しか占めず小さいと言われた。基準の大きさを約 2 割上げる（縦の上限も同じだけ上げ、枠からははみ出さない範囲）
    const c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3()), fit = 2.5 / Math.max(sz.y, Math.max(sz.x, sz.z) / Math.min(1, r3.camera.aspect));
    // 2026-12-07：棒やらせんのような細い生き物は小さく見えるので、細いほど大きく映す（2026-12-08：最大 1.4 倍。ただし縦に長い線虫の尾が枠の下で切れたので、縦の高さは枠に収める）
    const dims = [sz.x, sz.y, sz.z].sort((a, b) => b - a), thin = Math.min(1, Math.max(0, (0.5 - dims[1] / Math.max(dims[0], 1e-6)) / 0.3)), s = Math.min(fit * (1 + 0.4 * thin) * (m.zoom ?? 1), 2.6 / Math.max(sz.y, 1e-6));
    const holder = new THREE.Group(); m.group.position.sub(c); holder.add(m.group); holder.scale.setScalar(s);
    if (!on) holder.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh) me.material = new THREE.MeshBasicMaterial({ color: 0x0b0907 }); });   // 出会う前は、黒い影だけ
    r3.scene.add(holder); r3.model = holder; r3.anim = on ? m.animate : undefined; r3.detail = on ? m.detail : undefined; { const box3 = dlg.querySelector('.zk-3d'); box3?.querySelector('.zk-inset')?.remove(); if (r3.detail && box3) { const el = document.createElement('div'); el.className = 'zk-inset'; el.innerHTML = `<span>${r3.detail.label}</span>`; box3.appendChild(el); } } r3.controls.autoRotate = true; cutFn = on ? m.cut : undefined;
  };
  dlg.addEventListener('close', () => { if (r3) { r3.renderer.setAnimationLoop(null); r3.renderer.dispose(); r3 = null; } onOpenChange(false); });
  return {
    /** 紹介カードが出たときに呼ぶ */
    meet(id: string) { if (ALL.includes(id) && !met.has(id)) { met.add(id); try { localStorage.setItem(KEY, JSON.stringify([...met])); } catch { /* noop */ } } },
    has(id: string) { return met.has(id); },
    // 開いたとき、出会ったものから見せる
    open(id?: string) { if (id && ALL.includes(id)) cur = id; else if (!met.has(cur)) cur = ALL.find((x) => met.has(x)) ?? cur; onOpenChange(true); render(); dlg.showModal(); void show3d(); },
    get isOpen() { return dlg.open; },
  };
}
