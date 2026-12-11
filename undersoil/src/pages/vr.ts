import * as THREE from 'three/webgpu';
import '../ui/base.css';
import '../ui/game.css';
import { createRenderer } from '../core/renderer';
import { setProgressListener } from '../core/assets';
import { detectDevice } from '../core/platform';
import { createGame } from '../game/game';
import { makeDemo } from '../game/demo';
import { pushOut } from '../game/controls';
import { makeHud } from './hud';
import { buildSurface } from '../game/surface';
import { makeTools } from '../game/tools';
import { addVRPad, feel } from '../core/haptics';
import { makeBridgeSong, voiceOf } from '../game/bridgeSong';
import { createAudio } from '../audio/engine';
import { makePanel } from '../vr/panel';
import { makeZoomVR } from '../vr/zoomVR';
import { makeEncounters } from '../game/encounters';
import { makeQuest } from '../game/quest';
import { SPECIES } from '../game/species';
import { makeModel } from '../ui/zukanModel';
import { addOk, askOf, introMode, missSet, narrate, setMiss, stopNarration } from '../ui/card';
import PHOTOS from '../data/photos.json';
import SOUNDS from '../data/sounds.json';
import { startRuby } from '../ui/ruby';
// 2026-12-07：画面に出る「漢字（よみ）」を、漢字の上の小さなルビにする
startRuby();

const errors: string[] = [];
addEventListener('error', (e) => errors.push(e.message));
addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)));
const W = window as unknown as Record<string, unknown>;
const $ = (id: string) => document.getElementById(id)!;
/** VR の中での縮尺：身長 1.7 m の人が、土の中では 2 単位（20 µm）になる */
const RIG_SCALE = 2 / 1.7;

async function main() {
  const canvas = $('view') as HTMLCanvasElement;
  const btn = $('enterVR') as HTMLButtonElement; const msg = $('vrMsg');
  const device = detectDevice();
  setProgressListener((d, t) => { msg.textContent = `読み込み中… ${Math.round((d / Math.max(1, t)) * 100)}%`; });
  // VR 中は WebGL 2 で動かす（Quest 3 のブラウザでは VR 中の WebGPU がまだ試験的なため）
  const { renderer, isWebGPU } = await createRenderer(canvas, 'webgl2', { xr: true });
  renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor'); renderer.xr.setFoveation(1);
  const hud = makeHud($('hud'), { device, isWebGPU, tier: 'vr' });
  const game = await createGame(renderer, '../', 'vr');
  const { scene, camera, world } = game;
  // リグ：プレイヤーの体の位置。カメラ（頭）はこの中で、ヘッドセットの動きだけで動く。演出でカメラを勝手に動かさない
  const rig = new THREE.Group(); rig.scale.setScalar(RIG_SCALE); scene.add(rig); rig.add(camera);
  const start = world.path.getPointAt(0.03); rig.position.copy(start); rig.position.y -= 1.2;
  const ahead = world.path.getPointAt(0.09); rig.rotation.y = Math.atan2(-(ahead.x - start.x), -(ahead.z - start.z));
  camera.position.set(0, 1.25, 0); // ヘッドセットなしの確認用：座った目の高さ
  // 地上の場面（芽生え）：1 単位 = 1 mm。座った目の高さ 1.25 m を、地面から約 14 mm の高さにする（芽を、ひざの前の小さな木のように見下ろす）
  const surface = await buildSurface(renderer, '../', { shadows: false, density: 0.5 });
  // VR では顔を上げると空が見えるので、明け方の淡い空の色にし、地面の端は同じ色の霧に溶かす
  { const sky = new THREE.Color(0xcdd8de); surface.scene.background = sky; if (surface.scene.fog) (surface.scene.fog as THREE.Fog).color = sky; else surface.scene.fog = new THREE.Fog(sky, 18, 34); }
  const sRig = new THREE.Group(); sRig.scale.setScalar(14 / 1.25); surface.scene.add(sRig);
  sRig.position.set(-11, surface.groundY - 0.5, 10); sRig.rotation.y = Math.atan2(-11, 10);   // 芽（原点）のほうを向く（−Z が前なので、向き (11, −10) になる角度）
  let where: 'soil' | 'surface' = 'soil', growT = 0, fadeT = 0, pending: 'soil' | 'surface' | null = null;
  /** 場面の切り替え：一瞬暗くしてから、カメラ（頭）を別のリグに付けかえる。カメラを勝手に動かさない */
  const goTo = (w: 'soil' | 'surface') => { if (w === where || pending) return; pending = w; fadeT = 0.35; };
  const doSwitch = () => { if (!pending) return; where = pending; pending = null; (where === 'surface' ? sRig : rig).add(camera); (where === 'surface' ? sRig : rig).add(panel.mesh); panel.mesh.position.set(0, 0, 0); growT = 0; surface.setGrowth(0); if (!renderer.xr.isPresenting) pitch = where === 'surface' ? -0.75 : 0; toggleBtn.textContent = where === 'soil' ? '地上を見る' : '土の中へ戻る'; };
  const toggleBtn = document.createElement('button'); toggleBtn.className = 'btn'; toggleBtn.textContent = '地上を見る'; document.querySelector('.nav')!.prepend(toggleBtn);
  toggleBtn.addEventListener('click', () => goTo(where === 'soil' ? 'surface' : 'soil'));
  // ---- M2：VR の道具と、酔いにくさの設定
  const audio = createAudio(); const bsong = makeBridgeSong(game, audio); addEventListener('undersoil:speak', (e) => audio.duck(!!(e as CustomEvent).detail));   // VR でも画面版と同じ音（土の活力で変わる環境音、効果音）。「VR で遊ぶ」を押したときに鳴らし始める
  const tools = makeTools(scene, camera, world, game.seed.position, () => audio.chime(), (p, k) => { game.swarm.attract(p, k); game.swarm2.attract(p, k); if (p && k > 0) { const n = game.hypha.near(p); if (n.d < 4) game.hypha.lure(n.u, 30); } }, (k) => { audio.fx(k); feel(k); });
  game.hypha.onArrive = () => { const c = world.grid.cells[world.cellAt(game.hypha.curve.getPointAt(game.hypha.grow))]; if (c) c.microbes = Math.min(1, c.microbes + 0.03); };
  const opt = (id: string, key: string) => { const el = $(id) as HTMLSelectElement; try { const v = localStorage.getItem(key); if (v) el.value = v; } catch { /* noop */ } el.addEventListener('change', () => { try { localStorage.setItem(key, el.value); } catch { /* noop */ } }); return el; };
  const optSnap = opt('optSnap', 'undersoil.vr.snap'), optVig = opt('optVig', 'undersoil.vr.vig'), optSpeed = opt('optSpeed', 'undersoil.vr.speed');
  // 視野のまわりを暗くする輪（動いている間だけ。トンネル効果で酔いを減らす）
  const vig = new THREE.Mesh(new THREE.RingGeometry(0.19, 1.2, 48), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false }));
  vig.position.z = -0.3; vig.renderOrder = 999; vig.frustumCulled = false; camera.add(vig);
  // 手：0・1 番のコントローラー。左右は接続時に分かる
  const hands: { left: THREE.Object3D | null; right: THREE.Object3D | null } = { left: null, right: null };
  for (const i of [0, 1]) { const c = renderer.xr.getController(i); rig.add(c);
    c.addEventListener('connected', (e) => { const src = (e as unknown as { data: XRInputSource }).data; addVRPad(() => src.gamepad); const h = src.handedness; if (h === 'left') { hands.left = c; c.add(wrist); } else if (h === 'right') hands.right = c; });
    c.addEventListener('selectstart', () => { if (c === hands.right && pointPanel()) return; if (c === hands.right && where === 'soil') tools.sugar(c.getWorldPosition(new THREE.Vector3())); else if (c === hands.left && where === 'soil') toggleRide(); });
    c.addEventListener('squeezeend', () => { if (c === hands.right) zkGrab = null; });
    c.addEventListener('squeezestart', () => { if (c === hands.right && zkOpen && zkModel) { zkGrab = c.getWorldQuaternion(new THREE.Quaternion()); feel('grab'); return; } if (c === hands.right) { if (where === 'soil') tools.water(c.getWorldPosition(new THREE.Vector3())); } else goTo(where === 'soil' ? 'surface' : 'soil'); }); }
  // 手首の画面（スキャン）：左手の甲の上の小さな板。顔のほうへ向けると見える
  const wc = document.createElement('canvas'); wc.width = 512; wc.height = 384; const wctx = wc.getContext('2d')!; const wtex = new THREE.CanvasTexture(wc); wtex.colorSpace = THREE.SRGBColorSpace;
  const wrist = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.12), new THREE.MeshBasicMaterial({ map: wtex, transparent: true, opacity: 0, depthTest: false, fog: false }));
  wrist.position.set(0, 0.07, 0.03); wrist.rotation.x = -Math.PI / 2.6; wrist.renderOrder = 998;
  let wristT = 0, vrGoalDone = false;
  const drawWrist = (pos: THREE.Vector3) => {
    const r = tools.read(pos), g = wctx; g.clearRect(0, 0, 512, 384); g.fillStyle = 'rgba(8,20,22,.9)'; g.fillRect(0, 0, 512, 384); g.strokeStyle = '#78dcdc'; g.lineWidth = 3; g.strokeRect(2, 2, 508, 380);
    g.fillStyle = '#8fe6e0'; g.font = 'bold 30px sans-serif'; g.fillText(`スキャン　区画 ${r.cell + 1}`, 20, 44);
    const rows: [string, number][] = [['水', r.water], ['糖', r.carbon], ['微生物', r.microbes], ['団粒', r.structure]];
    rows.forEach(([n, v], k) => { const y = 84 + k * 44; g.fillStyle = '#d8f3f0'; g.font = '26px sans-serif'; g.fillText(n, 20, y + 8); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(130, y - 12, 300, 18); g.fillStyle = '#6fd6cf'; g.fillRect(130, y - 12, 300 * v, 18); g.fillStyle = '#d8f3f0'; g.fillText(String(Math.round(v * 100)), 445, y + 8); });
    g.fillStyle = '#ffd27a'; g.font = 'bold 28px sans-serif'; g.fillText(`土の活力 ${Math.round(r.vitality * 100)}%　水 ${tools.tank}　糖 ${tools.stock}`, 20, 276);
    r.all.forEach((v, k) => { g.fillStyle = `hsl(${Math.round(12 + v * 160)} 55% ${Math.round(22 + v * 22)}%)`; g.fillRect(20 + k * (472 / r.all.length), 296, 472 / r.all.length - 3, 20); if (k === r.cell) { g.strokeStyle = '#ffd27a'; g.strokeRect(20 + k * (472 / r.all.length) - 1, 294, 472 / r.all.length - 1, 24); } });
    { const c = quest.current(); g.fillStyle = '#bfe6ff'; g.font = '20px sans-serif'; g.fillText(`道しるべ ${c.n}/${c.of}：${c.text}`.slice(0, 24), 20, 340); }
    g.fillStyle = '#ffe2a8'; g.font = '18px sans-serif'; g.fillText(tools.message.slice(0, 28), 20, 368);
    wtex.needsUpdate = true;
  };
  const demo = makeDemo(world);
  // ---- M3：VR でも、出会いの紹介（読み上げつき）・道しるべ・結果・図鑑を、目の前に浮かぶ板で
  const panel = makePanel(rig);
  const photoOf = (id: string) => { const m = (PHOTOS as unknown as Record<string, { src: string; video?: boolean; credit?: string }[]>)[id]; const f = m?.find((x) => !x.video) ?? m?.[0]; if (!f) return { img: null, credit: undefined }; const im = new Image(); im.src = '../' + f.src + (f.video ? '.webp' : ''); return { img: im, credit: f.credit }; };
  let zkModel: THREE.Object3D | null = null, zkSeq = 0, zkGrab: THREE.Quaternion | null = null, zkAnim: ((t: number) => void) | undefined;
  const ZKEY = 'undersoil.zukan'; const met = new Set<string>(); try { for (const id of JSON.parse(localStorage.getItem(ZKEY) ?? '[]')) met.add(id); } catch { /* noop */ }
  const meet = (id: string) => { if (met.has(id)) return; met.add(id); try { localStorage.setItem(ZKEY, JSON.stringify([...met])); } catch { /* noop */ } };
  const cellW = (i: number) => world.grid.cells[i].water, cellM = (i: number) => world.grid.cells[i].microbes;
  const headPos = () => camera.getWorldPosition(new THREE.Vector3());
  const enc = makeEncounters([
    { id: 'sand', when: () => where === 'soil' && frames > 200 },
    { id: 'aggregate', when: () => where === 'soil' && frames > 400 },
    { id: 'water-film', when: () => where === 'soil' && cellW(1) > 0.4 },
    { id: 'bacillus-subtilis', when: () => where === 'soil' && cellM(2) > 0.3 },
    { id: 'humus', when: () => where === 'soil' && cellW(4) > 0.4 },
    { id: 'pseudomonas-fluorescens', when: () => where === 'soil' && cellM(6) > 0.3 },
    { id: 'colpoda', when: () => where === 'soil' && game.creatures.anyActive() && (game.creatures.nearest(headPos())?.distanceTo(headPos()) ?? 1e9) < 40 },
    { id: 'rhizophagus-irregularis', when: () => where === 'soil' && game.hypha.near(headPos()).d < 14 },
    { id: 'paramacrobiotus-metropolitanus', when: () => where === 'soil' && game.tardigrade.active() },
    { id: 'clay', when: () => where === 'soil' && cellW(8) > 0.4 },
    { id: 'clover-seed', when: () => where === 'soil' && headPos().distanceTo(game.seed.position) < 70 },
    { id: 'trifolium-repens', when: () => where === 'surface' && surface.growth > 0.75 },
  ], { gapSec: 5, calm: () => !panel.open && tools.wind !== 'on', present: (s, done) => {
    audio.chime(); meet(s.id);
    // 2026-12-05：細菌の出会いでは、板だけが出て、どの細菌のことか分からなかった。画面版と同じく、目の前のいちばん近い集まりを金色に光らせ、板を閉じたら消す
    const sw = s.id === 'bacillus-subtilis' ? game.swarm : s.id === 'pseudomonas-fluorescens' ? game.swarm2 : null;
    // 前に見つからなければ、横・上下・後ろも探す（画面版の anyDir と同じ考え）
    const findAny = (o: NonNullable<typeof sw>) => { const fw = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion())); const dirs = [fw, ...[[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1]].map((v) => new THREE.Vector3(...v).normalize())]; for (const d of dirs) { const f = o.find(headPos(), d); if (f) return f; } return null; };
    let where2 = '', tp: THREE.Vector3 | null = null;
    if (sw) { const f = findAny(sw); sw.highlight(f ? f.p : null); tp = f ? f.p : null; const d0 = done; done = () => { sw.highlight(null); d0(); }; }
    // コルポダ・クマムシ・菌根菌も、どちらの向きにいるかを板に出す（VR では頭を回さないと見えないことがあるため）
    else if (s.id === 'colpoda') tp = game.creatures.nearest(headPos())?.clone() ?? null;
    else if (s.id === 'paramacrobiotus-metropolitanus') tp = game.tardigrade.target()?.p ?? null;
    else if (s.id === 'rhizophagus-irregularis') tp = game.hypha.curve.getPointAt(game.hypha.near(headPos()).u);
    if (tp) { const fw = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize(), to = tp.clone().sub(headPos()).setY(0).normalize(); const a2 = Math.atan2(fw.clone().cross(to).y, fw.dot(to)); where2 = Math.abs(a2) < 0.6 ? '前' : Math.abs(a2) > 2.4 ? 'うしろ' : a2 > 0 ? '左' : '右'; }
    const mode = introMode(); if (mode === 'off') { done(); return; }
    const k = mode === 'all' ? askOf(s.id) : undefined, ask = k?.q;
    // 2026-12-06（自己評価「VR 版」）：画面版と同じく、予想の選択肢を板に出す（並びは毎回入れかえ、右手で指して引き金。正解まで）
    const picks = k?.pick ? k.pick.map((t, i) => ({ t, ok: i === 0, no: false })).sort(() => Math.random() - 0.5) : undefined;
    panel.show({ tag: s.kind === 'organism' ? 'はじめての出会い' : '土のしくみ', title: s.title ?? s.nameJa, sub: s.sci, size: `${s.size}　${s.sizeCompare}`, body: mode === 'all' ? s.intro : '', ask, picks, ...((p) => ({ img: p.img, credit: p.credit }))(photoOf(s.id)), foot: where2 ? `${sw ? `金色に光る所（${where2}）` : `${where2}の方`}にいます　右手の B ボタンで閉じる` : '右手の B ボタンで閉じる' }, mode === 'all' ? 14 : 5, done);
    let say = true; try { say = localStorage.getItem('undersoil.say') !== 'off'; } catch { /* noop */ }
    if (picks && k) vrPick = { id: s.id, a: k.a, picks, wrong: false, content: panel.content };
    if (mode === 'all' && say) narrate([s.nameJa + '。', s.intro, ...(ask ? ['考えてみよう。', ask] : []), ...(picks ? ['えらんでね。', ...picks.map((p) => p.t)] : [])]);
  } });
  // 提案：VR で鳥が鳴いたら、その方を向くと名前が出る（声の左右の向きを、頭の向きに対する方角に直す。左右いっぱい＝約 70°）
  let voice: { id: string; dir: THREE.Vector3; until: number } | null = null;
  audio.onSample = (url, pan, sec) => { const id = voiceOf(url); if (!id) return; const q2 = camera.getWorldQuaternion(new THREE.Quaternion()); const d = new THREE.Vector3(0, 0, -1).applyQuaternion(q2); d.y = 0; d.normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), -pan * 1.2); voice = { id, dir: d, until: performance.now() + Math.max(4000, sec * 1000 + 3000) }; };
  // 自己評価「VR 版」を上げる（2026-12-02）：手で生き物にさわると、その生き物の板が出る（指で「これは何？」と調べる感覚）
  const touchables = (): { id: string; p: THREE.Vector3; r: number }[] => { const out: { id: string; p: THREE.Vector3; r: number }[] = [];
    const cp = game.creatures.anyActive() ? game.creatures.nearest(headPos()) : null; if (cp) out.push({ id: 'colpoda', p: cp, r: 4 });
    const tg = game.tardigrade.target(); if (tg) out.push({ id: 'paramacrobiotus-metropolitanus', p: tg.p, r: 6 });
    out.push({ id: 'clover-seed', p: game.seed.position, r: 62 });
    return out; };
  let touchT = 0, lastTouched = '', awayT = 0;
  const touchCheck = (hp: THREE.Vector3) => {
    const hy = game.hypha.near(hp); if (hy.d < 1.2) return 'rhizophagus-irregularis';
    for (const t of touchables()) if (t.p.distanceTo(hp) < t.r) return t.id; return null; };
  // 同じものは、手をいったん離して（3 秒）から、もう一度さわったときだけ出す
  const touchStep = (id: string | null, dt: number) => { if (!id) { awayT += dt; return; } const fresh = id !== lastTouched || awayT > 3; awayT = 0; if (fresh && !panel.open && touchT <= 0) { lastTouched = id; showTouched(id); } };
  const showTouched = (id: string) => { const s = SPECIES[id]; if (!s) return; meet(id); touchT = 6; feel('grab'); const ask = askOf(id)?.q;
    panel.show({ tag: 'さわって調べる', title: s.title ?? s.nameJa, sub: s.sci, size: `${s.size}　${s.sizeCompare}`, body: s.look ?? s.intro, ask, ...((p) => ({ img: p.img, credit: p.credit }))(photoOf(id)), foot: '右手の B ボタンで閉じる', accent: 'rgba(143,208,255,.7)' }, 10); };
  // 自己評価「VR 版」（2026-12-02）：目の前の板を、右手で指さして選ぶ。板が出ている間は右手から細い光の線が出る。
  // 引き金で：図鑑なら板の左 3 分の 1＝前へ、右 3 分の 1＝次へ、まん中＝閉じる。ほかの板は閉じる
  const ray = new THREE.Raycaster(); const rayLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]), new THREE.LineBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.6, depthTest: false }));
  rayLine.renderOrder = 999; rayLine.visible = false; rayLine.scale.z = 1.2;
  const pointHit = () => { const h = hands.right; if (!h || !panel.open || !panel.mesh.visible) return null; const o = h.getWorldPosition(new THREE.Vector3()), d = new THREE.Vector3(0, 0, -1).transformDirection(h.matrixWorld); ray.set(o, d); return ray.intersectObject(panel.mesh, false)[0] ?? null; };
  const choosePick = (idx: number) => { if (!vrPick) return; const vp = vrPick, o = vp.picks[idx], c0 = panel.content!;
      audio.fx(o.ok ? 'right' : 'wrong');
      if (!o.ok) { if (!o.no) { o.no = true; if (!vp.wrong) setMiss(vp.id, true); vp.wrong = true; } panel.refresh({ ...c0 }, zkOpen ? 0 : 14); vp.content = panel.content; }
      else { if (!vp.wrong) { setMiss(vp.id, false); addOk(vp.id); } vrPick = null; panel.refresh({ ...c0, picks: undefined, ask: undefined, body: `○ そのとおり！　${vp.a}` }, zkOpen ? 0 : 14); let sy = true; try { sy = localStorage.getItem('undersoil.say') !== 'off'; } catch { /* noop */ } if (sy) narrate(['そのとおり。', vp.a]); }};
  const pointPanel = () => { const hit = pointHit(); if (!hit || !hit.uv) return false; feel('grab');
    if (zoomVR.active && panel.content === zoomVR.content) { zoomVR.tap(panel.pickAt(hit.uv)); return true; }
    if (vrPick && panel.content === vrPick.content && panel.pickAt(hit.uv) >= 0) choosePick(panel.pickAt(hit.uv));
    else if (zkOpen) { if (hit.uv.x < 0.33) { zkI--; showZukan(); } else if (hit.uv.x > 0.67) { zkI++; showZukan(); } else { zkOpen = false; panel.hide(); } }
    else { panel.hide(); stopNarration(); }
    return true; };
  // 2026-12-07：VR のズームの旅（体が縮んでいく旅）。左手の Y ボタンで始める・おわる
  const zoomVR = makeZoomVR(rig, camera, panel, (ok) => audio.fx(ok ? 'right' : 'wrong'), (t: string[]) => { let sy = true; try { sy = localStorage.getItem('undersoil.say') !== 'off'; } catch { /* noop */ } if (sy) narrate(t); });
  let vrPick: { id: string; a: string; picks: { t: string; ok: boolean; no: boolean }[]; wrong: boolean; content: unknown } | null = null;
  let surfSounds = false, wristSeen = 0, questShown = -1, resultShown = false, zkOpen = false, zkI = 0, zkFlip = true; const padPrev: Record<string, boolean> = {};
  const quest = makeQuest(world, { stats: tools.stats, wind: () => tools.wind, windOk: () => tools.stats.windSurvived, startWind: () => tools.startWind(), retryWind: () => tools.retryWind(), wake: () => game.wake, scanned: () => tools.scans + wristSeen });
  // 2026-12-03：画面版の /stage2/ で出会ったステージ2 の 6 つも、ステージ1 のあとに並べる（登録は画面版と同じ保存場所）
  const showZukan = () => { const ids = [1, 2].flatMap((st) => Object.keys(SPECIES).filter((id) => met.has(id) && SPECIES[id].stage === st)); if (!ids.length) { panel.show({ tag: '図鑑', title: 'まだ誰にも会っていません', body: '土の中を進むと、生き物や土のしくみに出会い、図鑑に登録されます。', foot: '左手の X か右手の A ボタンで閉じる' }); return; }
    zkI = (zkI + ids.length) % ids.length; const s = SPECIES[ids[zkI]]; const ask = askOf(s.id);
    // 2026-12-06：画面版の紹介カードや VR の出会いで、はじめの予想をまちがえた問いは、VR の図鑑でも選び直せる（画面版の図鑑と同じ）
    const zp = ask?.pick && missSet().has(s.id) ? ask.pick.map((t, i) => ({ t, ok: i === 0, no: false })).sort(() => Math.random() - 0.5) : undefined;
    panel.show({ tag: `図鑑　${zkI + 1} / ${ids.length}${s.stage === 2 ? '　ステージ2（準備中）' : ''}`, title: s.title ?? s.nameJa, sub: s.sci, size: `${s.size}　${s.sizeCompare}`, body: `${s.look ?? s.intro}`, ask: ask?.q, picks: zp, ...((p) => ({ img: p.img, credit: p.credit }))(photoOf(s.id)), foot: '左スティック・板の左右を指す：ページ　右スティック・右グリップ：模型を回す　X・A：閉じる　Y：ズームの旅', accent: 'rgba(143,208,255,.7)' }); vrPick = zp && ask ? { id: s.id, a: ask.a, picks: zp, wrong: false, content: panel.content } : null; void zkShowModel(ids[zkI]); };
  // VR の図鑑の 3D（2026-12-03、自己評価「VR 版」）：板の右に、その生き物の模型を浮かべる。右スティックの左右で回り、
  // 右手のグリップをにぎったまま手首をひねると、模型が手と同じだけ回る（手に取って裏側まで見る）。地上の生き物（声の絵）は模型なし
  const zkShowModel = async (id: string) => {
    const seq = ++zkSeq; if (zkModel) { zkModel.parent?.remove(zkModel); zkModel = null; }
    if (SPECIES[id]?.spect) return;
    const m = await makeModel('../', id); if (seq !== zkSeq || !zkOpen) return;
    const box = new THREE.Box3().setFromObject(m.group), c = box.getCenter(new THREE.Vector3()), sz = 0.26 / Math.max(...box.getSize(new THREE.Vector3()).toArray());
    m.group.position.sub(c); const holder = new THREE.Group(); holder.add(m.group); holder.scale.setScalar(sz); holder.position.set(0.66, 0.02, 0.08);
    holder.traverse((o) => { o.frustumCulled = false; }); panel.mesh.add(holder); zkModel = holder; zkAnim = m.animate;
  };
  const resize = () => { if (renderer.xr.isPresenting) return; renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
  addEventListener('resize', resize); resize();

  // 画面上での見回し（ヘッドセットなしの確認用）
  let yaw = 0, pitch = 0, drag = false, px = 0, py = 0;
  canvas.addEventListener('pointerdown', (e) => { drag = true; px = e.clientX; py = e.clientY; });
  addEventListener('pointerup', () => { drag = false; });
  addEventListener('pointermove', (e) => { if (!drag || renderer.xr.isPresenting) return; yaw -= (e.clientX - px) * 0.004; pitch = Math.max(-1.2, Math.min(1.2, pitch - (e.clientY - py) * 0.004)); px = e.clientX; py = e.clientY; });

  // 確認用：?scene=surface&g=0..1 で、地上の場面から始める
  { const Q = new URLSearchParams(location.search); if (Q.get('scene') === 'surface') { pending = 'surface'; doSwitch(); growT = Number(Q.get('g') ?? 0) * 26; surface.setGrowth(Math.min(1, growT / 26)); } }
  const xr = (navigator as Navigator & { xr?: XRSystem }).xr;
  let supported = false;
  try { supported = !!xr && await xr.isSessionSupported('immersive-vr'); } catch { supported = false; }
  await renderer.compileAsync(scene, camera);
  if (!supported) { btn.disabled = true; msg.textContent = 'このブラウザは VR に対応していません。Meta Quest 3 の標準ブラウザで開いてください。画面をドラッグすると見回せます。'; }
  else msg.textContent = '座って遊ぶのがおすすめです。左スティックで移動、右スティックで向きを変えます。ときどき休憩をとり、気分が悪くなったらすぐに中断してください。';
  setTimeout(() => demo.start(), 4000);
  let session: XRSession | null = null;
  btn.addEventListener('click', async () => {
    audio.start(); audio.setOutput('vr');
    if (session) { await session.end(); return; }
    try {
      session = await xr!.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] });
      session.addEventListener('end', () => { session = null; btn.textContent = 'VR で遊ぶ'; document.body.classList.remove('in-vr'); camera.position.set(0, 1.25, 0); resize(); });
      await renderer.xr.setSession(session);
      btn.textContent = 'VR を終了'; document.body.classList.add('in-vr');
    } catch (e) { msg.textContent = 'VR を開始できませんでした：' + (e as Error).message; errors.push(String(e)); }
  });

  // 菌糸の滑走（VR）：左手の引き金で乗る・降りる。酔いにくいように、速さを画面版の 4 割に抑え、視野のまわりを必ず暗くし、
  // 体の前に「乗り物の枠」（手すりのような半透明の輪）を出して、自分が何かに乗って動いていると分かるようにする
  let riding = false, rideU = 0, rideV = 0; const rideP = new THREE.Vector3(), tanV = new THREE.Vector3(), upY = new THREE.Vector3(0, 1, 0);
  const frame = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.012, 8, 48, Math.PI * 1.2), new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.45, depthWrite: false, fog: false }));
  frame.rotation.set(Math.PI / 2, 0, Math.PI * -0.1 + Math.PI); frame.position.set(0, 0.95, -0.05); frame.visible = false; rig.add(frame);
  /** 目の高さ：頭（カメラ）の高さを、いまいる道の高さ ＋ 1.0 単位（約 10 µm）にそろえる */
  const recenter = () => { const hw = camera.getWorldPosition(new THREE.Vector3()); let best = 1e9, py = hw.y; for (let i = 0; i <= 80; i++) { const p = world.path.getPointAt(i / 80); const dd = (p.x - hw.x) ** 2 + (p.z - hw.z) ** 2; if (dd < best) { best = dd; py = p.y; } } rig.position.y += py + 1.0 - hw.y; };
  const toggleRide = () => {
    const hw = camera.getWorldPosition(new THREE.Vector3());
    if (riding) { riding = false; frame.visible = false; feel('grab'); tools.say('菌糸から降りました'); return; }
    const n = game.hypha.near(hw); if (n.d > 2.5) { tools.say('菌糸の近くで、左手の引き金か右手の A ボタンを押すと乗れます'); return; }
    riding = true; rideU = n.u; rideV = 0; frame.visible = true; feel('grab'); tools.say('菌糸に乗りました。スティックの前後で滑ります');
  };
  // 移動：左スティックで、頭の向きへなめらかに（速度は控えめ、加減速は穏やか）。右スティックは 30 度ずつ向きを変える
  const vel = new THREE.Vector3(), want = new THREE.Vector3(), head = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3(), q = new THREE.Quaternion();
  let snapReady = true, frames = 0, last = 0;
  renderer.setAnimationLoop((now: number) => {
    if (!Number.isFinite(now)) now = performance.now();   // XR のコマでは時刻が渡らないことがある
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now;
    if (fadeT > 0) { fadeT -= dt; if (fadeT <= 0.17 && pending) doSwitch(); }
    if (where === 'surface') { growT += dt; surface.setGrowth(Math.min(1, growT / 26)); surface.update(dt, now / 1000); }
    if (renderer.xr.isPresenting && session) {
      if (where === 'surface') { /* 地上では移動しない（向きを変えるだけ） */ }
      let mx = 0, mz = 0, tx = 0, ry = 0;
      for (const src of session.inputSources) { const a = src.gamepad?.axes; if (!a) continue; const x = a[2] ?? a[0] ?? 0, y = a[3] ?? a[1] ?? 0; if (src.handedness === 'left') { mx = Math.abs(x) > 0.15 ? x : 0; mz = Math.abs(y) > 0.15 ? y : 0; } else if (src.handedness === 'right') { tx = x; ry = Math.abs(y) > 0.5 && Math.abs(y) > Math.abs(x) * 1.5 ? y : 0; } }
      // 2026-12-07：右手だけでも遊べるように、左スティックをさわっていないときは、右スティックの前後で進む・下がる（左右は今までどおり向きを変える）
      if (!mx && !mz && ry) mz = ry;
      // ボタン：左の X＝図鑑を開く・閉じる、右の B＝板を閉じる。図鑑を開いている間は、左スティックの左右でページをめくり、移動はしない
      for (const src of session.inputSources) { const b = src.gamepad?.buttons; if (!b) continue; const key = (n: number) => `${src.handedness}${n}`, down = (n: number) => { const p = !!b[n]?.pressed, was = !!padPrev[key(n)]; padPrev[key(n)] = p; return p && !was; };
        if (src.handedness === 'left' && down(5) && where === 'soil') { if (zoomVR.active) zoomVR.close(); else { zkOpen = false; void zoomVR.open(); } feel('grab'); }
        if (src.handedness === 'left' && down(4)) { zkOpen = !zkOpen; if (zkOpen) showZukan(); else panel.hide(); feel('grab'); }
        // 2026-12-07：右手だけでも遊べるように、右の A は「菌糸の近くなら乗る・降りる、そうでなければ図鑑を開く・閉じる」
        if (src.handedness === 'right' && down(4) && where === 'soil' && !zoomVR.active) { const n = game.hypha.near(camera.getWorldPosition(new THREE.Vector3())); if (riding || n.d <= 2.5) toggleRide(); else { zkOpen = !zkOpen; if (zkOpen) showZukan(); else panel.hide(); feel('grab'); } }
        if (src.handedness === 'right' && down(5)) { if (zoomVR.active) zoomVR.close(); if (zkOpen) zkOpen = false; panel.hide(); stopNarration(); } }
      // 右スティックを押しこむと、目の高さを合わせ直す（座っていても立っていても、粒のすき間で見やすい高さに）
      for (const src of session.inputSources) { const b = src.gamepad?.buttons; if (src.handedness !== 'right' || !b) continue; const p = !!b[3]?.pressed, was = !!padPrev['right3']; padPrev['right3'] = p;
        if (p && !was && where === 'soil') { recenter(); feel('grab'); tools.say('目の高さを合わせました'); } }
      if (zoomVR.active) { mx = 0; mz = 0; }
      if (zkOpen) { if (Math.abs(mx) > 0.7 && zkFlip) { zkI += Math.sign(mx); zkFlip = false; showZukan(); } else if (Math.abs(mx) < 0.3) zkFlip = true; mx = 0; mz = 0; }
      if (zkModel && !zkOpen) { zkSeq++; zkModel.parent?.remove(zkModel); zkModel = null; zkGrab = null; }
      if (zkModel) {
        zkAnim?.(now / 1000);
        if (zkGrab && hands.right) { const qn = hands.right.getWorldQuaternion(new THREE.Quaternion()); const d = qn.clone().multiply(zkGrab.clone().invert()); zkModel.quaternion.premultiply(d); zkGrab = qn; }
        else zkModel.rotation.y += dt * (0.35 + tx * 2.4);
        tx = 0;
      }
      if (Math.abs(tx) > 0.6 && snapReady) { rig.rotation.y -= Math.sign(tx) * Number(optSnap.value) * Math.PI / 180; snapReady = false; } else if (Math.abs(tx) < 0.3) snapReady = true;
      // 頭の位置と向きは、体（リグ）に付いたカメラから取る。renderer.xr.getCamera() は体の移動と向き変えを含まないことがある（2026-11-28 に見つけた不具合）
      const xrCam = camera; xrCam.getWorldQuaternion(q);
      fwd.set(0, 0, -1).applyQuaternion(q); right.set(1, 0, 0).applyQuaternion(q);
      want.set(0, 0, 0).addScaledVector(fwd, -mz).addScaledVector(right, mx); if (want.lengthSq() > 1) want.normalize();
      vel.lerp(want.multiplyScalar(3.2 * Number(optSpeed.value)), 1 - Math.exp(-dt * 3));
      if (riding && where === 'soil') {   // 菌糸の上：体（リグ）ごと、菌糸に沿って動かす
        game.hypha.tangentAt(rideU, tanV); const dirIn = -mz * Math.sign(fwd.dot(tanV) || 1);
        // 急な曲がりの手前では、体ごと運ばれる向きが 1 秒に 1 ラジアン（約 57°）より速く変わらないよう落とす（酔いにくさ。src/game/hypha.ts の bendSpeed）
        const max = Math.min(7 * Number(optSpeed.value), game.hypha.bendSpeed(rideU, dirIn || rideV, 1.0));
        rideV += (dirIn * max - rideV) * (1 - Math.exp(-dt * (dirIn ? 1.4 : 1.0))); rideU += rideV * dt / game.hypha.length;
        if (rideU <= 0 || rideU >= game.hypha.grow) { rideU = Math.max(0, Math.min(game.hypha.grow, rideU)); rideV = 0; }
        game.hypha.rideAt(rideU, upY, rideP); xrCam.getWorldPosition(head); rig.position.add(rideP.sub(head).multiplyScalar(1 - Math.exp(-dt * 6)));
        vel.copy(tanV).multiplyScalar(rideV); audio.setRide(Math.abs(rideV) / 7);
      } else { audio.setRide(0); if (where === 'soil') rig.position.addScaledVector(vel, dt); }
      // 頭の位置で粒との当たりを取り、ずれた分だけ体を戻す
      if (where === 'soil' && !riding) { xrCam.getWorldPosition(head); const before = head.clone(); pushOut(head, world.colliders, 0.7); rig.position.add(head.sub(before)); }
    } else camera.rotation.set(pitch, yaw, 0, 'YXZ');
    { // 道具と酔いにくさ
      const headW = camera.getWorldPosition(new THREE.Vector3());
      tools.update(dt, headW);
      // 種のゴール（画面版と同じ流れ）：乾きの風のあと、種が目覚めて、種のそばまで来ていたら、地上の芽生えへ。土の中で根が出ていた分だけ、芽生えも先から始まる
      if (where === 'soil' && !vrGoalDone && game.wake > 0.5 && headW.distanceTo(game.seed.position) < 95 && tools.wind !== 'on') { vrGoalDone = true; audio.chime(); goTo('surface'); }
      // 手ならではのふれ合い：水のある所に手を入れると、まわりの細菌が手から逃げる（糖のしずくを置いていないとき）
      if (renderer.xr.isPresenting && where === 'soil' && tools.stock === 3) { const h = hands.right ?? hands.left; if (h) { const hp = h.getWorldPosition(new THREE.Vector3()); const wet = world.grid.cells[world.cellAt(hp)]?.water ?? 0; const k = wet > 0.4 ? -0.5 : 0; game.swarm.attract(hp, k); game.swarm2.attract(hp, k); } }
      const mvig = vig.material as THREE.MeshBasicMaterial; const wantV = optVig.value === 'on' && renderer.xr.isPresenting && where === 'soil' ? Math.max(riding ? 0.55 : 0, Math.min(0.85, vel.length() / 2.2)) : riding && renderer.xr.isPresenting ? 0.55 : 0;; mvig.opacity += (wantV - mvig.opacity) * (1 - Math.exp(-dt * 6)); vig.visible = mvig.opacity > 0.01;   // 滑走中は、設定にかかわらず視野を絞る
      if (hands.left) { // 手首の板が顔のほうを向いているときだけ出す
        const wp = wrist.getWorldPosition(new THREE.Vector3()), n = new THREE.Vector3(0, 0, 1).transformDirection(wrist.matrixWorld), facing = n.dot(headW.clone().sub(wp).normalize());
        const wm = wrist.material as THREE.MeshBasicMaterial; wm.opacity += ((facing > 0.55 && where === 'soil' ? 1 : 0) - wm.opacity) * (1 - Math.exp(-dt * 8)); wrist.visible = wm.opacity > 0.02;
        wristT -= dt; if (wrist.visible && wristT <= 0) { wristT = 0.4; wristSeen = 1; drawWrist(headW); }
      }
    }
    // 出会い・道しるべ・結果
    enc.update(dt); if (quest.update(dt, where === 'soil')) audio.fx('link');
    if (where === 'soil' && quest.index !== questShown && !panel.open) { questShown = quest.index; const c = quest.current(); panel.show({ tag: `道しるべ　${c.n} / ${c.of}　${c.zone}`, title: c.text, foot: '手首の画面でも見られます', accent: 'rgba(143,208,255,.7)' }, 7); }
    if (where === 'surface' && surface.growth >= 1 && !resultShown) { resultShown = true; const st = tools.stats;
      panel.show({ tag: '今回の記録', title: '種が目を覚まし、地上で芽が開きました', body: `水をまいた回数 ${st.pours}　つないだ水の橋 ${st.links}　目覚めた区画 ${st.awakened}（12 のうち）　置いた糖のしずく ${st.sugars}　出会った生き物と土のしくみ ${met.size}　乾きの風 ${tools.wind === 'done' ? (st.windSurvived ? '○' : '△') : '—'}`, foot: '右手の B ボタンで閉じる' }); }
    if (voice && where === 'surface') { if (performance.now() > voice.until) voice = null; else { const f = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion())); f.y = 0; f.normalize();
      if (f.dot(voice.dir) > Math.cos(0.45) && !panel.open) { const s = SPECIES[voice.id]; meet(voice.id); panel.show({ tag: '聞こえた声', title: s.title ?? s.nameJa, sub: s.sci, body: s.intro, foot: '右手の B ボタンで閉じる', accent: 'rgba(255,214,120,.7)' }, 7); feel('grab'); voice = null; } } }
    touchT = Math.max(0, touchT - dt);
    if (renderer.xr.isPresenting && where === 'soil') { let id: string | null = null; for (const h of [hands.left, hands.right]) { if (!h) continue; id = touchCheck(h.getWorldPosition(new THREE.Vector3())); if (id) break; } touchStep(id, dt); }
    panel.update(dt, camera); zoomVR.update(dt, now);
    if (hands.right) { if (rayLine.parent !== hands.right) hands.right.add(rayLine); rayLine.visible = panel.open && renderer.xr.isPresenting; }
    if (where === 'surface' && !surfSounds) { surfSounds = true; audio.setSurfaceSamples(SOUNDS.play.map((x) => ({ ...x, url: '../' + x.url, kind: x.kind as 'bird' | 'insect' }))); }
    audio.setMode(where); audio.setVitality(world.grid.mean()); bsong.update(camera.getWorldPosition(new THREE.Vector3()), camera, tools.wind === 'on' ? 1 : 0); audio.setGrowth(surface.growth); audio.update(dt);
    demo.update(dt); game.update(dt, now / 1000);
    if (fadeT > 0) { renderer.setClearColor(0x000000, 1); renderer.clear(); }   // 切り替えの暗転
    else renderer.render(where === 'soil' ? scene : surface.scene, camera);
    hud.tick(now); frames++;
    W.__vr = { zoomVR, get vrPick() { return vrPick; }, tools, game, rig, goTo, toggleRide, panel, pointPanel, get zkI() { return zkI; }, set zkI(v: number) { zkI = v; }, touchCheck, showTouched, recenter, get voice() { return voice; }, quest, met, showZukan, get zkOpen() { return zkOpen; }, get zkModel() { return zkModel; }, set zkOpen(v: boolean) { zkOpen = v; }, get riding() { return riding; }, get rideU() { return rideU; }, frame, vig, get where() { return where; }, cam: () => camera.getWorldPosition(new THREE.Vector3()) };   // 確認用
    W.__state = { ready: frames > 3, frames, isWebGPU, supported, presenting: renderer.xr.isPresenting, errors, stats: world.stats };
  });
}
main().catch((e) => { errors.push(String(e)); console.error(e); $('vrMsg').textContent = '起動に失敗しました：' + String(e); W.__state = { ready: false, failed: true, errors }; });
