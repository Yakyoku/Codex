// ステージ2「根のまわり」（制作中）の確認用ページ。ステージ1とは別のページ・別のかたまりとして、あとから読み込む。
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import '../ui/base.css';
import '../ui/game.css';
import { createRenderer } from '../core/renderer';
import { detectDevice, pickTier, rendererPref, type QualityTier } from '../core/platform';
import { savedTier } from '../ui/settings';
import { createStage2 } from '../stage2/scene';
import { makePost } from '../game/post';
import { makeHud } from './hud';
import { SPECIES } from '../game/species';
import { showCard, hideCard } from '../ui/card';
import { makeZukan } from '../ui/zukan';
import { buildMicroscope } from '../game/microscope';
import { makeFreeControls } from '../game/controls';
import { startRuby } from '../ui/ruby';
// 2026-12-07：画面に出る「漢字（よみ）」を、漢字の上の小さなルビにする
startRuby();

const errors: string[] = []; addEventListener('error', (e) => errors.push(e.message)); addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)));
const W = window as unknown as Record<string, unknown>; const $ = (id: string) => document.getElementById(id)!;
async function main() {
  const Q = new URLSearchParams(location.search); const canvas = $('view') as HTMLCanvasElement; const device = detectDevice();
  const { renderer, isWebGPU } = await createRenderer(canvas, rendererPref());
  const tier = (Q.get('tier') as QualityTier | null) ?? (savedTier() as QualityTier | null) ?? pickTier(device, isWebGPU);
  const hud = makeHud($('hud'), { device, isWebGPU, tier });
  const st = await createStage2(renderer, '../', tier, Q.get('zone') === '2' ? 2 : 1); const { scene, camera, world } = st;
  const focus = uniform(14);
  const post = Q.has('nopost') || !st.q.post.length ? null : makePost(renderer, scene, camera, st.q.post, { distance: focus as never, range: 9, bokeh: 2.2 });
  const resize = () => { renderer.setPixelRatio(Math.min(devicePixelRatio, st.q.maxDpr)); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
  addEventListener('resize', resize); resize();
  if (Q.get('wet') !== null) st.setWetAll(Number(Q.get('wet')));
  let target = Q.get('wet') !== null ? Number(Q.get('wet')) : 0, cur = target;
  $('rich').addEventListener('click', () => { target = 1; }); $('poor').addEventListener('click', () => { target = 0; });
  const look = new THREE.Vector3(); const camT = Q.get('cam'), dbg = Q.get('pos'), freeze = Number(Q.get('freeze') ?? 0);
  // カメラ：道に沿ってゆっくり往復し、根のほうを少し向く
  const place = (u: number) => { world.path.getPointAt(Math.min(0.985, u), camera.position); world.path.getPointAt(Math.min(1, u + 0.06), look); camera.position.y += 1.0; const rc = st.root.curve.getPointAt(Math.min(1, 0.27 + u * 0.44)); look.lerp(rc, 0.35); camera.lookAt(look); };
  // 出会う：ステージ2 の 6 つの紹介カードと、本物の顕微鏡写真。カメラはその生き物のそばへ寄る
  const scope = await buildMicroscope('../');
  const IDS = ['acanthamoeba', 'acrobeloides', 'nitrosospira', 'streptomyces', 'root-hair', 'root-mucilage'];
  let fixed: { pos: THREE.Vector3; look: THREE.Vector3; clear?: number; fog?: number; cutTo?: THREE.Vector3; track?: () => { pos: THREE.Vector3; look: THREE.Vector3; clear?: number; cutTo?: THREE.Vector3 } | null } | null = null;
  let trackT = 0;
  const fog = scene.fog as THREE.FogExp2, fog0 = fog.density;
  // 根の紹介では、少し離れて根の全体と根毛を見せる：カメラと根のあいだの粒を隠し、もやを薄くする。
  // 紹介カードを開いている間は、植物のかけらの繊維（細長くて視線を横切りやすい）も隠す
  const hide = (a: THREE.Vector3 | null, b?: THREE.Vector3, r?: number) => { world.hideAlong(a, b, r); st.bridges.hideAlong(a, b, r); };
  // 「出会う」で生き物を見るときは、本物の明視野の写真に寄せる：奥を明るいもやで抜き、明るい地に生き物の暗いふちが浮かぶようにする。
  // もやの濃さは、生き物までの距離 d で決める（生き物の所は 1 割ほど、その 2.5 倍より奥はほぼ明るい地）。
  // ニトロソスピラは白く小さな細胞が明るい地に溶けて消えるので、暗い地のまま（根も、まわりとの関係を見せるので暗い地のまま）
  const fogC0 = fog.color.clone(), bg0 = (scene.background as THREE.Color).clone(), BRIGHT = new THREE.Color(0xc9c3b4);
  const brightfield = (d: number | null) => { if (d) { fog.color.copy(BRIGHT); (scene.background as THREE.Color).copy(BRIGHT); fog.density = 0.33 / d; } else { fog.color.copy(fogC0); (scene.background as THREE.Color).copy(bg0); } };
  const setView = (f: typeof fixed) => { brightfield(null); fog.density = f?.fog ?? fog0; st.fibres.visible = !f?.clear; if (f?.clear) hide(f.pos, f.cutTo ?? f.look, f.clear); else hide(null); };
  // 2026-12-04：生き物の紹介でも、カメラと生き物のあいだの粒を隠す。生き物が乗っている粒は隠さないよう、隠す線は生き物の手前（clear＋1.5）で止める
  const clearTo = (v: { pos: THREE.Vector3; look: THREE.Vector3 } | null, clear: number) => v && { ...v, clear, cutTo: v.look.clone().add(v.pos.clone().sub(v.look).normalize().multiplyScalar(clear + 1.5)) };
  // アメーバは平たいので、up を大きくして真上寄りから見る（横からだと薄くて粒と見分けられない）。
  // 根が視線をさえぎらない向きを選ぶ：同じ種類の居場所すべてと、まわり 8 方向＋真上を試し、視線と根の中心線の距離（根の太さを引いた残り）が大きいものにする
  const rootPts = Array.from({ length: 60 }, (_, i) => st.root.curve.getPointAt(i / 59)), RR = st.root.radius;
  const rootGap = (a: THREE.Vector3, b: THREE.Vector3) => { let m = Infinity; const q = new THREE.Vector3(); for (let i = 0; i <= 12; i++) { q.lerpVectors(a, b, i / 12); for (const r of rootPts) m = Math.min(m, q.distanceTo(r) - RR); } return m; };
  // 2026-12-04：根毛（豊かな状態で長さ 9〜45 単位）が視線を横切らないかも数える。線分どうしの近さをいくつかの点で調べる（太さ 0.65 ＋余り）
  const hairs = st.root.hairSegs().map((h) => ({ a: new THREE.Vector3(h[0], h[1], h[2]), b: new THREE.Vector3(h[0] + h[3] * h[6], h[1] + h[4] * h[6], h[2] + h[5] * h[6]) }));
  const segDist = (p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) => { const ab = b.clone().sub(a), t = THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1); return p.distanceTo(a.clone().addScaledVector(ab, t)); };
  const hairHits = (a: THREE.Vector3, b: THREE.Vector3) => { let n = 0; const q = new THREE.Vector3(); for (const h of hairs) { if (segDist(h.a, a, b) > 50) continue; for (let i = 1; i < 10; i++) { q.lerpVectors(a, b, i / 10); if (segDist(q, h.a, h.b) < 1.2) { n++; break; } } } return n; };
  const bestView = (list: number[][], dist: number, up = 0.5) => {
    let best: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null, bs = -Infinity;
    for (const v of list) { const p = new THREE.Vector3(v[0], v[1], v[2]), n = new THREE.Vector3(v[3], v[4], v[5]).normalize(); const t1 = new THREE.Vector3(1, 0, 0).cross(n).normalize(), t2 = n.clone().cross(t1);
      for (let k = 0; k < 9; k++) { const a = (k / 8) * Math.PI * 2, dir = k === 8 ? n.clone() : n.clone().multiplyScalar(up).addScaledVector(t1, Math.cos(a)).addScaledVector(t2, Math.sin(a)).normalize();
        const pos = p.clone().addScaledVector(dir, dist), g = rootGap(pos, p), sc = Math.min(g, 6) + (k === 8 ? 0.5 : 0) - 3 * hairHits(pos, p); if (sc > bs) { bs = sc; best = { pos, look: p }; } } }
    return best; };
  const spotOf = (id: string) => {
    const d = st.dwellers.spots(), m = st.microbes2.spots(), nA = st.dwellers.counts.amoeba, nC = m.length - st.microbes2.counts.streptomyces;
    const at = (v: number[] | undefined, dist: number) => { if (!v) return null; const p = new THREE.Vector3(v[0], v[1], v[2]), n = new THREE.Vector3(v[3], v[4], v[5]); const side = new THREE.Vector3(1, 0, 0).cross(n).normalize(); return { pos: p.clone().addScaledVector(n, dist).addScaledVector(side, dist * 0.5), look: p }; };
    if (id === 'acanthamoeba') return clearTo(bestView(d.slice(0, nA), 5, 2.2), 1.2);
    if (id === 'acrobeloides') {
      // 線虫は粒の上ではなく通り道の水の中にいるので、隠す線は線虫の体まで（体のまわりの粒も隠す）。線虫は通り道を往復して動くので、カメラが横からついていく（2026-12-08：左の紹介カードと右の写真のあいだに体全体が入るよう、30 → 46 単位に下げた。根にさえぎられない側。隠す粒は 0.5 秒ごとに更新）
      const now = () => { const v = st.dwellers.spots()[st.dwellers.counts.amoeba]; if (!v) return null; const p = new THREE.Vector3(v[0], v[1], v[2]), h = new THREE.Vector3(v[3], v[4], v[5]); const sd = h.clone().cross(new THREE.Vector3(0, 1, 0)).normalize(), a = p.clone().addScaledVector(sd, 46).add(new THREE.Vector3(0, 12, 0)), b = p.clone().addScaledVector(sd, -46).add(new THREE.Vector3(0, 12, 0)); const v2 = clearTo({ pos: rootGap(a, p) >= rootGap(b, p) ? a : b, look: p }, 7); return v2 && { ...v2, cutTo: p.clone() }; };
      const f = now(); return f && { ...f, track: now };
    }
    // 2026-12-08：手前の粒が主役を隠していると言われたので、少し近づき、視線の上の粒を広めに隠す（いくつかの向きから選ぶ方法は、横の団粒が大きく入ったのでやめた）
    if (id === 'nitrosospira') return clearTo(at(m[0], 1.3), 0.9);
    if (id === 'streptomyces') return clearTo(bestView(m.slice(nC), 9, 0.8), 2.5);
    return { ...st.root.viewFrom(id === 'root-hair' ? 0.55 : 0.92, id === 'root-hair' ? 70 : 55), fog: 0.008, clear: 16 };
  };
  // 図鑑：出会った 6 つは、ステージ1 と同じ図鑑の「ステージ2（準備中）」に登録される
  const zukan = makeZukan('../', () => {}); $('zukan').addEventListener('click', () => zukan.open());
  let meetOn = false;
  const meet = (id: string) => { const s = SPECIES[id]; if (!s) return; zukan.meet(id); fixed = spotOf(id); meetOn = !!fixed; setView(fixed); if (fixed && (id === 'acanthamoeba' || id === 'acrobeloides' || id === 'streptomyces')) brightfield(fixed.pos.distanceTo(fixed.look)); showCard(s, { narration: false, holdMs: 600000 }); scope.show(id, s.title ?? s.nameJa); };
  const bar = document.createElement('div'); bar.className = 's2-meet';
  bar.innerHTML = '<b>出会う</b>' + IDS.map((id) => `<button class="btn" data-id="${id}">${(SPECIES[id]?.nameJa ?? id).replace(/（.*?）/g, '')}</button>`).join('') + '<button class="btn" data-id="">道にもどる</button>';
  bar.addEventListener('click', (e) => { const id = (e.target as HTMLElement).closest('button')?.dataset.id; if (id === undefined) return; if (id) meet(id); else { meetOn = false; fixed = null; setView(null); hideCard(); scope.hide?.(); } });
  document.body.appendChild(bar);
  // 墨汁の実験（2026-12-03）：根の先が見える所へ寄って、墨の粒を 2 秒かけて広げる。粘液が、粒のない透明な層として浮かび上がる
  let inkT = Q.get('ink') !== null ? 1 : 0, inkV = 0, inkView: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null; const inkBtn = $('ink'), inkNote = $('inkNote');
  const setInk = (on: boolean) => { if (on && scanOn) setScan(false); inkT = on ? 1 : 0; inkBtn.textContent = on ? '墨汁をぬく' : '墨汁（ぼくじゅう）を入れる'; inkBtn.setAttribute('aria-pressed', String(on)); inkNote.hidden = !on; if (on) { meetOn = false; hideCard(); scope.hide?.(); fixed = spotOf('root-mucilage'); inkView = fixed; setView(fixed); } };
  inkBtn.addEventListener('click', () => setInk(inkT === 0));
  // スキャン：養分の流れ（GDD 10.2。スキャン中だけ、スーツの画面の表示として見える）
  let scanOn = false, sugarN = 0, zoneT = Q.get('grown') !== null ? 1 : 0; if (zoneT) st.root.setZone(1); const mP = $('mP'), mN = $('mN'), mDone = $('mDone'); const scanBtn = $('scan'), scanNote = $('scanNote');
  const setScan = (on: boolean) => { scanOn = on; st.flows.set(on); scanBtn.textContent = on ? 'スキャンを止める' : 'スキャン（養分の流れ）'; scanBtn.setAttribute('aria-pressed', String(on)); scanNote.hidden = !on; if (on) { if (inkT) setInk(false); meetOn = false; hideCard(); scope.hide?.(); const c = st.flows.center(); let u0 = 0.45; if (c) { let bd = 1e9; for (let k = 0; k <= 40; k++) { const d = st.root.curve.getPointAt(k / 40).distanceTo(c); if (d < bd) { bd = d; u0 = k / 40; } } } fixed = { ...st.root.viewFrom(u0, 75), fog: 0.005, clear: 14 }; setView(fixed); } };
  scanBtn.addEventListener('click', () => setScan(!scanOn));
  // 区域 2：乾いた所に水をまく（GDD 10.3.1 の (3)。自由に動ける操作は後で。いまは印をタップ）
  let waterOn = false, wetN = 0; const waterBtn = $('water'), waterNote = $('waterNote');
  const dryMarks = st.dryCells.map((c) => { const el = document.createElement('button'); el.className = 's2-dry'; el.type = 'button'; el.textContent = '乾いた所'; el.hidden = true; document.body.append(el);
    el.addEventListener('click', () => { if (st.wetAt(world.cellCenter(c)) >= 0) { wetN++; el.textContent = '水がつながった'; el.classList.add('done'); } }); return { c, el }; });
  const pv = new THREE.Vector3();
  const placeMarks = () => { for (const m of dryMarks) { pv.copy(world.cellCenter(m.c)).project(camera); const vis = waterOn && pv.z < 1 && Math.abs(pv.x) < 1 && Math.abs(pv.y) < 1; m.el.hidden = !vis; if (vis) { m.el.style.left = `${(pv.x * 0.5 + 0.5) * innerWidth}px`; m.el.style.top = `${(-pv.y * 0.5 + 0.5) * innerHeight}px`; } } };
  const setWater = (on: boolean) => { waterOn = on; waterBtn.textContent = on ? '水まきをやめる' : '水をまく'; waterBtn.setAttribute('aria-pressed', String(on)); waterNote.hidden = !on; if (on) { if (scanOn) setScan(false); if (inkT) setInk(false); meetOn = false; hideCard(); scope.hide?.(); const ctr = new THREE.Vector3(); dryMarks.forEach((m) => ctr.add(world.cellCenter(m.c))); ctr.divideScalar(Math.max(1, dryMarks.length)); fixed = { pos: ctr.clone().add(new THREE.Vector3(0, 45, 75)), look: ctr, fog: 0.004, clear: 12 }; setView(fixed); } placeMarks(); };
  waterBtn.hidden = st.zone !== 2; waterBtn.addEventListener('click', () => setWater(!waterOn));
  // スキャン中に画面をタップすると、そこに糖のしずくを置ける（根の先から糖がもれ出るのと同じ。細菌が糖からグルコン酸を作り、リンを溶かす）
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  canvas.addEventListener('pointerdown', (e) => {
    if (!scanOn) return;
    const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera); ray.far = 120;
    const hit = ray.intersectObjects([world.group, st.root.group], true).find((h) => h.object.visible && h.distance > 2);
    const p = hit ? hit.point.clone().addScaledVector(ray.ray.direction, -0.8) : ray.ray.at(40, new THREE.Vector3());
    st.sugarAt(p); sugarN++;
  });
  // URL の ?ink・?card は、描画が始まって生き物の位置が決まってから開く（2026-12-04：最初の描画より前に開くと、動く生き物の位置がまだ原点で、カメラが原点を向いていた）
  const cardQ = Q.get('card'); const startQ = () => { if (Q.get('free') !== null) setFree(true); if (Q.get('water') !== null && st.zone === 2) setWater(true); else if (inkT) setInk(true); else if (Q.get('scan') !== null) setScan(true); else if (cardQ) meet(cardQ); };
  // 自分で動く（GDD 10.3.1 の 3 の後半、2026-12-05）：ステージ1 と同じ操作（WASD・矢印・ドラッグで見回し・左下のスティック・ゲームパッド）。
  // 「出会う」「スキャン」「水をまく」で寄った視点が優先し、道にもどると、その場所から続けて動ける。?free で最初から
  const controls = makeFreeControls(camera, canvas, world.colliders, $('stick')); controls.enabled = false; W.__controls = controls;
  let free = false, wasFixed = false; const freeBtn = $('free');
  const syncLook = () => { const e = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ'); controls.yaw = e.y; controls.pitch = e.x; };
  const setFree = (on: boolean) => { free = on; controls.enabled = on; freeBtn.textContent = on ? '自動で巡る' : '自分で動く'; freeBtn.setAttribute('aria-pressed', String(on)); if (on) { if (inkT) setInk(false); if (scanOn) setScan(false); if (waterOn) setWater(false); meetOn = false; fixed = null; setView(null); hideCard(); scope.hide?.(); syncLook(); } };
  freeBtn.addEventListener('click', () => setFree(!free));
  await renderer.compileAsync(scene, camera);
  let last = 0, frames = 0, tu = 0.02;
  const frame = (now: number) => {
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now;
    if (Math.abs(inkT - inkV) > 0.001) { inkV += Math.sign(inkT - inkV) * Math.min(Math.abs(inkT - inkV), dt * 0.5); st.root.setInk(inkV, inkView ?? undefined); }
    if (Math.abs(target - cur) > 0.002) { cur += Math.sign(target - cur) * Math.min(Math.abs(target - cur), dt * 0.12); st.setWetAll(cur); }
    if (fixed?.track) { const t = fixed.track(); if (t) { fixed.pos.copy(t.pos); fixed.look.copy(t.look); trackT += dt; if (trackT > 0.5 && t.clear) { trackT = 0; hide(t.pos, t.cutTo ?? t.look, t.clear); } } }
    // 2026-12-08：出会う場面では、左の紹介カードと右の写真のあいだの空き（少し左寄り）に生き物を映す（横長の画面だけ）
    const shift = meetOn && fixed && !dbg && innerWidth > innerHeight * 1.2;
    if (shift) camera.setViewOffset(innerWidth, innerHeight, innerWidth * 0.04, 0, innerWidth, innerHeight); else if (camera.view?.enabled) camera.clearViewOffset();
    if (fixed && !dbg) { camera.position.lerp(fixed.pos, Math.min(1, dt * 2.5 + (frames < 4 ? 1 : 0))); camera.lookAt(fixed.look); }
    else if (dbg) { const v = dbg.split(',').map(Number); camera.position.set(v[0], v[1], v[2]); camera.lookAt(v[3], v[4], v[5]); }
    else if (free) { if (wasFixed) syncLook(); controls.enabled = true; controls.water = world.grid.cells[world.cellAt(camera.position)]?.water ?? 0; controls.update(dt); }
    else if (camT !== null) place(Number(camT)); else { tu = (tu + dt * 0.012) % 1; place(0.02 + 0.9 * (0.5 - 0.5 * Math.cos(tu * Math.PI * 2))); }
    wasFixed = !!fixed; if (fixed) controls.enabled = false;
    st.update(dt); if (waterOn) placeMarks();
    if (scanOn) { const g = st.flows.got; mP.style.width = `${Math.round(g.phosphate * 100)}%`; mN.style.width = `${Math.round(g.ammonium * 100)}%`; mDone.hidden = !(g.phosphate >= 1 && g.ammonium >= 1); if (!mDone.hidden && zoneT === 0) { zoneT = 0.001; fixed = { ...st.root.viewFrom(st.root.zoneU(0.6), 60), fog: 0.006, clear: 14 }; setView(fixed); } }
    if (zoneT > 0 && zoneT < 1) { zoneT = Math.min(1, zoneT + dt / 6); st.root.setZone(zoneT); }
    if (post) post.render(); else renderer.render(scene, camera);
    hud.tick(now); frames++; if (frames === 6) startQ();
    const frozen = freeze > 0 && frames >= freeze; if (frozen) renderer.setAnimationLoop(null);
    W.__s2 = st;
    W.__redraw = () => { if (post) post.render(); else renderer.render(scene, camera); };
    W.__state = { ready: frames > 3, frozen, free, cam: camera.position.toArray().map((x) => +x.toFixed(2)), frames, isWebGPU, tier, device, errors, stats: world.stats, hairs: st.root.hairCount, ink: st.root.inkCount, zone: +zoneT.toFixed(2), area: st.zone, dry: st.dryCells, wet: wetN, marks: dryMarks.filter((m) => !m.el.hidden).length, water: world.grid.cells.map((c) => +c.water.toFixed(2)), flows: { ...st.flows.counts, got: st.flows.got, sugars: st.flows.sugars, fed: st.flows.fed, placed: sugarN, level: +st.flows.level.toFixed(2) }, fixed: fixed ? [...fixed.pos.toArray(), ...fixed.look.toArray()].map((x) => +x.toFixed(2)) : null, dwellers: st.dwellers.counts, wormU: st.dwellers.wormU(), goal: st.dwellers.goal, wormCells: st.dwellers.spots().slice(st.dwellers.counts.amoeba).map((v) => world.cellAt(new THREE.Vector3(v[0], v[1], v[2]))), spots: st.dwellers.spots(), microbes2: st.microbes2.counts, spots2: st.microbes2.spots(), views: [0.55, 0.92].map((u) => { const v = st.root.viewFrom(u, u < 0.9 ? 70 : 55); return [...v.pos.toArray(), ...v.look.toArray()].map((x) => +x.toFixed(1)); }), rootA: st.root.curve.getPointAt(0).toArray(), rootB: st.root.curve.getPointAt(1).toArray(), rootR: st.root.radius };
  };
  renderer.setAnimationLoop(frame);
}
main().catch((e) => { errors.push(String(e)); console.error(e); W.__state = { ready: false, failed: true, errors }; });
