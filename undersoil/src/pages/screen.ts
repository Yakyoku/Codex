import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import '../ui/base.css';
import '../ui/game.css';
import facts from '../data/facts.json';
import { createRenderer } from '../core/renderer';
import { setProgressListener } from '../core/assets';
import { detectDevice, pickTier, rendererPref, TIER_LABEL, type QualityTier } from '../core/platform';
import { createGame } from '../game/game';
import { makeFreeControls, pushOut } from '../game/controls';
import { makeDemo } from '../game/demo';
import { makePost } from '../game/post';
import { buildSurface, type Surface } from '../game/surface';
import { buildMicroscope } from '../game/microscope';
import { makeMinimap } from '../ui/minimap';
import { buildColloids } from '../game/colloids';
import { makeTools } from '../game/tools';
import { makeQuest } from '../game/quest';
import { makeSizes } from '../ui/sizes';
import { makeNotebook, saveSong, songDots, songKey, TASKS, markTask, tasksDone, saveRec } from '../ui/notebook';
import { foundSet, markFound, okSet, missSet } from '../ui/card';
import { makeZukan } from '../ui/zukan';
import { makeEncounters } from '../game/encounters';
import { SPECIES } from '../game/species';
import { narrate, showCard, stopNarration } from '../ui/card';
import { makePointer } from '../ui/pointer';
import type { Target } from '../game/encounters';
import { mountSettings, savedOut, savedTier, savedBob, savedSpeed, savedLook, savedSwim, savedInvert } from '../ui/settings';
import { makeBridgeSong, voiceOf } from '../game/bridgeSong';
import { feel } from '../core/haptics';
import SOUNDS from '../data/sounds.json';
import { createAudio } from '../audio/engine';
import { makeHud } from './hud';
import { startRuby } from '../ui/ruby';
// 2026-12-07：画面に出る「漢字（よみ）」を、漢字の上の小さなルビにする
startRuby();

const errors: string[] = [];
addEventListener('error', (e) => errors.push(e.message));
addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)));
const W = window as unknown as Record<string, unknown>;
const Q = new URLSearchParams(location.search);
/** ちがう条件（2 回目の楽しみ）：?cond=summer（夏の乾き）／rain（雨のあと） */
const COND = Q.get('cond');
const $ = (id: string) => document.getElementById(id)!;

function runFacts() {
  const list = facts as { name: string; text: string }[]; if (!list.length) return () => {};
  let i = Math.floor(Math.random() * list.length); const el = $('fact');
  const show = () => { const f = list[i++ % list.length]; el.style.opacity = '0'; setTimeout(() => { el.innerHTML = ''; const s = document.createElement('small'); s.textContent = f.name; el.append(s, document.createTextNode(f.text)); el.style.opacity = '.92'; }, 400); };
  show(); const id = setInterval(show, 5200); return () => clearInterval(id);
}

async function main() {
  const canvas = $('view') as HTMLCanvasElement;
  const device = detectDevice();
  if (Q.has('clean')) document.body.classList.add('clean');
  const stopFacts = runFacts();
  setProgressListener((d, t) => { ($('loadBar') as HTMLElement).style.width = `${Math.round((d / Math.max(1, t)) * 90)}%`; });
  const { renderer, isWebGPU, fallbackReason } = await createRenderer(canvas, rendererPref());
  const tier = (Q.get('tier') as QualityTier | null) ?? (savedTier() as QualityTier | null) ?? pickTier(device, isWebGPU);
  mountSettings($('settings'), { renderer: isWebGPU ? 'WebGPU' : 'WebGL 2', tier: TIER_LABEL[tier] });
  const hud = makeHud($('hud'), { device, isWebGPU, tier, note: fallbackReason });
  const game = await createGame(renderer, './', tier); W.__game = game;   // 確認用
  const { scene, camera, world } = game;
  renderer.shadowMap.enabled = game.q.shadows > 0; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const underFocus = uniform(12);
  // ピントの深さとぼけの強さ：生き物を紹介している間は、ピントを浅く、まわりを強くぼかして、その生き物に目が行くようにする
  const underRange = uniform(8), underBokeh = uniform(2.2);
  const post = Q.has('nopost') || !game.q.post.length ? null : makePost(renderer, scene, camera, game.q.post, { distance: underFocus as never, range: underRange as never, bokeh: underBokeh as never }, Q.has('nohaze') ? 0 : 0.012);
  const resize = () => {
    renderer.setPixelRatio(Math.min(devicePixelRatio, game.q.maxDpr)); renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    if (surfaceCam) { surfaceCam.aspect = innerWidth / innerHeight; surfaceCam.updateProjectionMatrix(); }
  };
  let surfaceCam: THREE.PerspectiveCamera | null = null;
  addEventListener('resize', resize); addEventListener('orientationchange', resize); resize();
  if (device === 'quest') $('toVR').classList.add('primary');

  // 確認用：?cam=0..1（道のりの位置）、?wet=0..1（全区画の濡れ）、?t=秒（時間を固定）、?freeze=コマ数、?pos=x,y,z,lx,ly,lz
  const camT = Q.get('cam'), wetQ = Q.get('wet'), fixedT = Q.get('t'), dbg = Q.get('pos');
  const freeze = Number(Q.get('freeze') ?? 0);
  const testing = camT !== null || dbg !== null || freeze > 0 || Q.has('manual') || Q.get('scene') !== null;
  if (wetQ !== null) game.setWetAll(Number(wetQ));
  // 地上の場面（?scene=surface&g=0..1 で直接確認できる）
  const surface: Surface = await buildSurface(renderer, './', { shadows: game.q.shadows > 0, density: game.q.grainCount });
  const postSurface = post ? makePost(renderer, surface.scene, surface.camera, game.q.post, { distance: surface.focusDistance as never, range: 9, bokeh: 3.5 }) : null;
  let mode: 'soil' | 'surface' = Q.get('scene') === 'surface' ? 'surface' : 'soil';
  let growT = 0; const GROW_SEC = Number(Q.get('grow') ?? 26);
  if (Q.get('g') !== null) surface.setGrowth(Number(Q.get('g')));
  const fade = document.createElement('div'); fade.className = 'fade'; document.body.append(fade);
  const switchTo = (m: 'soil' | 'surface') => { fade.classList.add('on'); setTimeout(() => { mode = m; growT = m === 'surface' ? game.root * 0.2 * GROW_SEC : 0; /* 土の中で根が出ていた分だけ、地上の芽生えも先へ進んだ所から始まる（同じ 1 つの出来事） */ surface.setGrowth(growT / GROW_SEC); document.body.classList.toggle('surface', m === 'surface'); renderer.toneMappingExposure = m === 'surface' ? 1.0 : 1.0; fade.classList.remove('on'); }, 900); };
  surfaceCam = surface.camera; resize();
  if (mode === 'surface') { document.body.classList.add('surface'); renderer.toneMappingExposure = 0.9; }
  let started = false;
  const audio = createAudio(); W.__audio = audio; W.__narrate = narrate; addEventListener('undersoil:speak', (e) => audio.duck(!!(e as CustomEvent).detail)); addEventListener('undersoil:out', (e) => audio.setOutput((e as CustomEvent).detail)); const bsong = makeBridgeSong(game, audio); W.__bsong = bsong;   // 確認用
  // 「考えてみよう」の予想を選んだときの音（紹介カード・図鑑・観察ノート）
  addEventListener('undersoil:ask', (e) => audio.fx((e as CustomEvent).detail?.ok ? 'right' : 'wrong'));
  try { audio.muted = localStorage.getItem('undersoil.muted') === '1'; } catch { /* noop */ }
  const demo = makeDemo(world);
  const controls = makeFreeControls(camera, canvas, world.colliders, $('stick')); controls.onBump = (k) => feel('bump', k); W.__controls = controls;   // 確認用
  let touring = true; controls.enabled = false;
  const look = new THREE.Vector3();
  const placeOnPath = (u: number) => { world.path.getPointAt(Math.min(0.985, u), camera.position); world.path.getPointAt(Math.min(1, u + 0.06), look); camera.position.y += 1.0; camera.lookAt(look); };
  placeOnPath(0.02);

  // シェーダーの初回コンパイルの引っかかりを避けるため、読み込み中に準備しておく
  await renderer.compileAsync(scene, camera);
  ($('loadBar') as HTMLElement).style.width = '100%';
  // 物語（GDD 2、第 1 案「祖父の畑の跡」）：ステージの初めに、短い一言だけ（説明しすぎない）
  const story = document.createElement('div'); story.className = 'story'; document.body.append(story);
  const showStory = () => { story.innerHTML = '<span>祖父の畑だった土は、十数年、車に踏み固められてきた。</span><span>その下で、一粒の種が、まだ眠っている。</span>'; story.classList.add('on'); document.body.classList.add('story-on'); setTimeout(() => { story.classList.remove('on'); document.body.classList.remove('story-on'); }, 7000); };
  const begin = () => { if (COND === 'rain') { game.setWetAll(0.55); setTimeout(() => tools.say('雨のあと：土はしっとりしています。生き物を、じっくり観察しよう'), 1500); } else if (COND === 'summer') setTimeout(() => tools.say('夏の乾き：土が乾きやすく、乾きの風も長く吹きます'), 1500);
    started = true; if (!testing) setTimeout(showStory, 600); audio.start(); audio.setOutput(savedOut()); setTimeout(() => $('loading').classList.add('hide'), 250); stopFacts(); };
  // 2026-12-05：開始 2.5 秒後に「自動で水を運ぶ」（M1 の見本）が勝手に動き、水の橋を先に全部かけてしまうため、プレイヤーが水をまいても新しい橋ができず、道しるべが 2/8 で止まっていた（PLAYTEST.md 1 回目の不具合 1）。見本はボタンを押したときだけ動かす
  // 確認用：?card=<id> で紹介カードをすぐ出す
  const cardQ = Q.get('card'); if (cardQ && SPECIES[cardQ]) setTimeout(() => { const T: Record<string, () => Target> = { sand: grain('quartz'), aggregate: grain('aggregate'), humus: grain('humus'), clay: grain('clay'), 'water-film': bridge, 'bacillus-subtilis': bacteria, 'pseudomonas-fluorescens': pseudo, colpoda, 'trifolium-repens': seedling, 'paramacrobiotus-metropolitanus': tardi }; const t = T[cardQ]; showCard(SPECIES[cardQ], { narration: false, holdMs: 600000, pointing: !!t }); pointer.show(t ?? null, SPECIES[cardQ].nameJa); if (ORGANISMS.includes(cardQ)) beginVisit(cardQ, t ?? null); scope.show(cardQ, SPECIES[cardQ].title ?? SPECIES[cardQ].nameJa); }, 1500);
  if (testing) begin(); else { const b = $('start') as HTMLButtonElement; b.hidden = false; b.addEventListener('click', begin, { once: true }); }

  // 出会いの順番（M1 の自動の流れ用。M3 で、プレイヤーの位置と行動に結び付ける）
  const cellW = (i: number) => world.grid.cells[i].water, cellM = (i: number) => world.grid.cells[i].microbes;
  // 紹介カードが指し示す相手（カメラの前にあるもの）
  const pointer = makePointer(camera, [scene]);
  const fwd = () => new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  const grain = (k: 'quartz' | 'aggregate' | 'humus' | 'clay') => (): Target => world.find(k, camera.position, fwd());
  const bridge = (): Target => { let best: THREE.Vector3 | null = null, bs = 0; const f = fwd(), d = new THREE.Vector3();
    game.bridges.centers.forEach((c, i) => { if (world.grid.cells[game.bridges.cells[i]].water < 0.3) return; d.subVectors(c, camera.position); const dist = d.length(); if (dist < 3 || dist > 30) return; const cs = d.dot(f) / dist; if (cs < 0.85) return; const sc = cs / (1 + dist * 0.06); if (sc > bs) { bs = sc; best = c; } });
    return best ? { p: (best as THREE.Vector3).clone(), r: 2.5 } : null; };
  // 細菌の集落：カメラの前になければ、まわりのどの向きからでも探す
  const dirs = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, 0)];
  const anyDir = (f: (d: THREE.Vector3) => Target) => () => { const a = f(fwd()); if (a) return a; for (const d of dirs) { const b = f(d); if (b) return b; } return null; };
  const bacteria = anyDir((d) => { const f = game.swarm.find(camera.position, d); return f ? { ...f, r: 0.6 } : null; });
  const pseudo = anyDir((d) => { const f = game.swarm2.find(camera.position, d); return f ? { ...f, r: 0.6 } : null; });
  const colpoda = (): Target => { const p = game.creatures.nearest(camera.position); return p ? { p: p.clone(), r: 4.5 } : null; };
  const tardi = (): Target => game.tardigrade.target();
  const hyphaT = (): Target => { const n = game.hypha.near(camera.position); return { p: game.hypha.curve.getPointAt(Math.min(n.u, game.hypha.grow)), r: 2.5 }; };
  const seedling = (): Target => mode === 'surface' ? { p: new THREE.Vector3(0.3, surface.groundY + 1.2, 0.2), r: 3.2 } : null;
  // 吸水した種：道の終わりの先。カメラから種の表面までのおおよその距離と、紹介カードが指す点（根の出ている所）
  const seedC = game.seed.position;
  const nearSeed = () => camera.position.distanceTo(seedC) - 55;
  const seedT = (): Target => mode === 'soil' ? { p: game.root > 0.05 ? game.seedLife.rootTip.clone() : seedC.clone().add(new THREE.Vector3(-50, 2, 0)), r: 20 } : null;
  let focusT: THREE.Vector3 | null = null;
  // 水の中をただよう小さな粒（ブラウン運動）。奥行きの手がかり
  const colloids = game.tier === 'vr' ? null : buildColloids(game.tier === 'pc-high' ? 1400 : game.tier === 'mobile-high' ? 800 : 300, 7, game.q.post.some((e: string) => e.startsWith('dof')) ? 0.15 : 1.6)   // ぼかしのない段階では、近すぎる粒は消す（くっきりした玉に見えるため）; if (colloids) scene.add(colloids.mesh);
  // 道具（M2）：スキャンと糖のしずく。自分で動くときに使う（E・Q キー、ゲームパッド X・Y、画面のボタン）
  let hitStop = 0, surfSounds = false;
  // 提案 1：糖のしずくを菌糸のそばに置くと、細菌が集まり、菌糸を道にして種のほうへ運ばれる（菌糸の道。本種の菌糸で、細菌が根のほうへ移動することが確かめられている）
  let carried = 0, lureAt = -1, lureCell = -1, gameT = 0;
  const lureHypha = (p: THREE.Vector3 | null, k: number) => { if (!p || k <= 0) return; const n = game.hypha.near(p); if (n.d > 4) return; game.hypha.lure(n.u, 30); if (lureAt < 0) { lureAt = gameT; lureCell = world.cellAt(p); }
    window.setTimeout(() => tools.say('糖のにおいに細菌が集まり、菌糸を道にして、種のほうへ運ばれていきます'), 1400); };
  const tools = makeTools(scene, camera, world, game.seed.position, () => audio.chime(), (p, k) => { game.swarm.attract(p, k); game.swarm2.attract(p, k); lureHypha(p, k); if (p && k > 0) sugarAt = gameT; }, (k) => { audio.fx(k); feel(k); if (k === 'link') hitStop = 0.16; });   // 橋がつながった瞬間：振動と、一瞬の間（世界が 0.16 秒だけゆっくりになる）
  controls.hypha = game.hypha; W.__tools = tools;   // 確認用
  // 提案（2 回目の楽しみ）：クリアしたあと、ちがう条件でもう一度。?cond=summer（夏の乾き）／rain（雨のあと）
  if (COND === 'summer') tools.setCondition({ dry: 1.8, wind: 90, front: 11 });
  const ride = () => { const was = controls.riding; if (controls.toggleRide()) { feel('grab'); game.hypha.highlight(false); tools.say(was ? '菌糸から降りました' : '菌糸に乗りました。前へ進むと、菌糸に沿って滑ります（もう一度押すと降ります）'); } else tools.say('菌糸の近くで乗れます。地図の「菌」の印のあたりを探そう'); };
  controls.onAction = (a) => { if (a === 'scan') tools.scan(); else if (a === 'sugar') tools.sugar(); else if (a === 'ride') ride(); else tools.water(); };
  $('rideBtn').addEventListener('click', ride);
  game.hypha.onArrive = (n) => {
    carried = n; const c = world.grid.cells[world.cellAt(game.hypha.curve.getPointAt(game.hypha.grow))]; if (c) c.microbes = Math.min(1, c.microbes + 0.03);
    if (lureAt >= 0) { // 提案（道くらべ）：菌糸の道でかかった時間と、水の橋で泳いで行けるかを並べる
      const sec = Math.round(gameT - lureAt); const g = world.grid; let wet = true; for (let k = Math.max(0, lureCell); k < g.count - 1; k++) if (!g.links[k].has(k + 1)) { wet = false; break; }
      lureAt = -1; W.__race = sec; tools.say(`道くらべ：菌糸の道で ${sec} 秒。` + (wet ? '水の橋も種までつながっているので、泳いでも行けます（水の膜の中は、粒をよけて曲がりくねった道です）' : '水の橋は途中で切れていて、泳いでは行けません。菌糸は、水の膜が切れたすき間にも、道をかけます'));
    } else if (n === 1) tools.say('菌糸を伝ってきた細菌が、種の近くに着きました'); else if (n === 10) tools.say('菌糸の道で、細菌が 10 個、種のまわりに運ばれました');
  };
  // 提案 2：種の根が顔を出すと、そのしみ出しに気づいて、菌糸の先が枝分かれを始める（何日もかかる変化を早回しで）
  game.hypha.onBranch = () => tools.say('根のしみ出しに気づいて、菌糸の先が枝分かれを始めました（本当は何日もかかる変化を、早回しで見せています）');
  // 提案 3：乗っているときに「管の中を見る」：視点を菌糸の表面へ近づけ、本物の動画（中の流れ）と見比べる
  let peekOn = false;
  const peek = (on = !peekOn) => { peekOn = on && controls.riding; $('peekBtn').classList.toggle('on', peekOn);
    if (peekOn) { scope.show('rhizophagus-irregularis', SPECIES['rhizophagus-irregularis']?.title ?? ''); if (!scope.compare) (document.querySelector('.scope-btn[data-a="cmp"]') as HTMLElement | null)?.click(); tools.say('管の中：細かい粒が、両方向に流れています。右は本物の動画です'); }
    else scope.hide(); };
  $('peekBtn').addEventListener('click', () => peek());
  // 提案：地上で聞こえた声の字幕（どの生き物が、どちらの方から）。初めて聞いた声は図鑑に登録する
  { const cap = document.createElement('div'); cap.className = 'sfx-cap'; document.body.append(cap); let capT = 0;
    audio.onSample = (url, pan, sec) => { const id = voiceOf(url); const s = id ? SPECIES[id] : null; if (!s) return;
      const side = pan < -0.3 ? '左のほうから' : pan > 0.3 ? '右のほうから' : '';
      cap.innerHTML = `<b>♪</b> ${s.nameJa}${side ? `<small>${side}</small>` : ''}`; cap.className = 'sfx-cap on ' + (pan < -0.3 ? 'l' : pan > 0.3 ? 'r' : 'c');
      clearTimeout(capT); capT = window.setTimeout(() => cap.classList.remove('on'), Math.min(8000, sec * 1000));
      if (id && !zukan.has(id)) { zukan.meet(id); tools.say(`図鑑に「${s.nameJa}」の声が登録されました`); }
      if (['horornis-diphone', 'alauda-arvensis', 'apis-mellifera'].every((x) => zukan.has(x))) doneTask('voices'); }; }
  // 提案（細菌の速さは 2 種類）：菌糸の上の細菌を押すと、その速さが出る
  { let dx = 0, dy = 0; const ray = new THREE.Raycaster();
    canvas.addEventListener('pointerdown', (e) => { dx = e.clientX; dy = e.clientY; });
    canvas.addEventListener('pointerup', (e) => { if (touring || mode !== 'soil' || Math.hypot(e.clientX - dx, e.clientY - dy) > 6) return; const r = canvas.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      const hit = game.hypha.pick(ray.ray); if (!hit) return; feel('grab');
      tools.say(`この細菌は、1 秒に 約 ${hit.speed} µm（${hit.fast ? '速い群れ' : 'ゆっくりな群れ'}）。菌糸の上の細菌には、約 2 µm のゆっくりな群れと、約 24 µm の速い群れがいます`); }); }
  addEventListener('keydown', (e) => { if (e.code === 'KeyV' && controls.riding) peek(); });
  // 提案 4：滑走の記録（胞子のそばから、種の近くまで）。本物の菌糸が同じ長さを伸びる時間と比べる
  let rideT = -1; const KRIDE = 'undersoil.rideBest';
  // 提案 5：空になった管の謎（根が見つからない枝は、中身を引き上げて空になる）
  const nazo = document.createElement('div'); nazo.className = 'nazo'; document.body.append(nazo);
  // 提案（ステージ4へのつながり）：菌糸が伸びきり、種の根が出たら、「いつか根と根をつなぐ」予告を影絵で 1 回だけ
  let yokokuShown = (() => { try { return localStorage.getItem('undersoil.yokoku4') === '1'; } catch { return false; } })();
  const yokoku = document.createElement('div'); yokoku.className = 'nazo yokoku'; document.body.append(yokoku);
  const showYokoku = () => { yokokuShown = true; try { localStorage.setItem('undersoil.yokoku4', '1'); } catch { /* noop */ }
    yokoku.innerHTML = `<b>これから先</b><svg viewBox="0 0 300 110" aria-hidden="true"><g fill="none" stroke="#c9b48a" stroke-linecap="round"><path d="M40 0 C42 30 36 60 44 110" stroke-width="7"/><path d="M250 0 C246 35 256 70 248 110" stroke-width="7"/><path d="M44 30 C60 26 70 22 76 20" stroke-width="3"/><path d="M246 40 C232 36 222 30 214 28" stroke-width="3"/></g><g fill="none" stroke="#e8e2d2" stroke-width="1.4" opacity=".85"><path d="M46 50 C90 40 120 70 160 58 S220 40 246 56"/><path d="M44 78 C80 90 130 76 170 88 S226 96 248 84"/><path d="M100 46 C104 62 98 74 110 84"/><path d="M168 58 C176 70 170 80 180 89"/><path d="M130 66 C140 50 150 46 160 40"/></g></svg>
      <p>この菌糸は、やがて根の中に入り、根とつながります。そして、離れた根と根を結ぶ「菌糸の網」になっていきます（ステージ4）。</p><div><button type="button" class="btn" data-a="x">とじる</button></div>`;
    yokoku.classList.add('on'); yokoku.querySelector('[data-a="x"]')!.addEventListener('click', () => yokoku.classList.remove('on')); setTimeout(() => yokoku.classList.remove('on'), 20000); };
  // 提案（寄り道の小さな謎）：見つけると、図鑑の「考えてみよう」が 1 つ増える（4 か所）
  const SPOTS: { key: string; id: string; text: string; near: () => boolean }[] = [
    { key: 'empty-hypha', id: 'rhizophagus-irregularis', text: 'この枝の管は、中が空っぽで、ところどころ仕切りでふさがれています。どうして空っぽなのかな？', near: () => game.hypha.emptyAt.some((p) => p.distanceTo(camera.position) < 7) },
    { key: 'tun', id: 'paramacrobiotus-metropolitanus', text: '乾いたクマムシが、脚と頭を引っこめて、樽（たる）の形に縮んでいます。どうしてこの形になるのかな？', near: () => !game.tardigrade.active() && game.tardigrade.group.getWorldPosition(new THREE.Vector3()).distanceTo(camera.position) < 14 },
    { key: 'spore', id: 'bacillus-subtilis', text: 'ここには、眠っている枯草菌の芽胞（がほう）がたくさんあります。顕微鏡では明るく光って見えるそうです。どうしてかな？', near: () => world.grid.cells[2].microbes < 0.25 && world.cellAt(camera.position) === 2 },
    { key: 'crack', id: 'clover-seed', text: '種の皮が割れて、白い根が顔を出しています。かたい皮は、どうして割れるのかな？', near: () => game.root > 0.05 && camera.position.distanceTo(game.seed.position) < 75 },
  ];
  // 提案（雨のあとの特別な出会い）：雨のあとの条件でだけ、殻の中で 2 つに分かれて増えるコルポダ（分裂シスト）が見つかる
  let divCyst: THREE.Vector3 | null = null;
  if (COND === 'rain') { const g2 = new THREE.Group(); g2.name = 'divcyst'; const c0 = world.cellCenter(6).clone().add(new THREE.Vector3(0, -1.5, 3.5)); pushOut(c0, world.colliders, 3); g2.position.copy(c0);
    // 写真（図鑑のコルポダ、殻の中で 2 つに分かれているシスト）に合わせる：薄く透けた殻の中に、黄みの灰緑で、細かい粒の詰まった 2 つの体が向かい合う
    const wall = new THREE.Mesh(new THREE.SphereGeometry(2.6, 40, 28), new THREE.MeshPhysicalMaterial({ color: 0xd8d2b8, roughness: 0.2, transparent: true, opacity: 0.18, depthWrite: false, clearcoat: 1 })); g2.add(wall);
    const rim = new THREE.Mesh(new THREE.SphereGeometry(2.62, 40, 28), new THREE.MeshBasicMaterial({ color: 0x3a3424, transparent: true, opacity: 0.35, side: THREE.BackSide, depthWrite: false })); g2.add(rim);
    // 体は、ゲームの中のコルポダと同じ形と材質を使う（なければ、同じ色の楕円体）
    const src = game.creatures.group.getObjectByName('colpoda_body_LOD0') as THREE.Mesh | undefined;
    for (const sx of [-1, 1]) { let b: THREE.Object3D;
      if (src) { const m = new THREE.Mesh(src.geometry, src.material); m.geometry.computeBoundingBox(); const sz = m.geometry.boundingBox!.getSize(new THREE.Vector3()); m.scale.setScalar(3.2 / Math.max(sz.x, sz.y, sz.z)); m.rotation.set(0, sx > 0 ? Math.PI : 0, Math.PI / 2); b = m; }
      else { b = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), new THREE.MeshStandardMaterial({ color: 0x9a9264 })); b.scale.set(1, 1.7, 1.7); }
      b.position.set(sx * 1.05, 0, 0); g2.add(b); }
    scene.add(g2); divCyst = c0;
    SPOTS.push({ key: 'divcyst', id: 'colpoda', text: '雨のあとだけの出会い：殻の中で、コルポダが 2 つに分かれています。何をしているのかな？', near: () => !!divCyst && divCyst.distanceTo(camera.position) < 14 }); }
  let found = foundSet();
  // 提案（観察の課題）：じっくり見ると、観察ノートにスタンプ
  const taskT: Record<string, number> = {}; let sugarAt = -999;
  const doneTask = (k: string) => { if (!markTask(k)) return; const t = TASKS.find((x) => x.key === k); audio.chime(); feel('link'); tools.say(`観察の課題をひとつ達成：${t?.text ?? ''}（観察ノートにスタンプ）`); };
  // 提案（ヒントの地図）：まだの謎・課題がある区域（A＝区画 3、B＝区画 7、C＝区画 11 のあたり）に、地図でうっすら「？」
  const zoneC = (z: 'A' | 'B' | 'C') => world.cellCenter(z === 'A' ? 2 : z === 'B' ? 6 : 10);
  const HINT: Record<string, 'A' | 'B' | 'C'> = { spore: 'A', 'empty-hypha': 'A', tun: 'C', crack: 'C', divide: 'A', colpoda: 'B', claws: 'C', ride: 'B' };
  // 提案（図鑑完成のごほうび）：土の一年を、同じ場所で早回しに見る（夏の乾き → 秋の雨 → 冬の寒さ → 春の目覚め）。終わったら元の土に戻す
  const yearCap = document.createElement('div'); yearCap.className = 'year-cap'; document.body.append(yearCap);
  const YEAR: [string, string, () => void][] = [
    ['夏', '日照りが続くと、土が乾いていきます。細菌は芽胞に、コルポダは殻に、クマムシは樽の形になって、眠りにつきます。', () => demo.dry()],
    ['秋', '雨が土をうるおし、落ち葉が分解されはじめます。眠っていた生き物が、また動き出します。', () => game.setWetAll(0.65)],
    ['冬', '寒さで、生き物の動きはゆっくりになります。種や胞子は、土の中で春を待ちます。', () => game.setWetAll(0.35)],
    ['春', '水と温かさがもどり、土が目を覚まします。また、新しい芽が出る季節です。', () => game.setWetAll(0.95)],
  ];
  addEventListener('undersoil:year', () => {
    const snap = world.grid.toJSON(); let k = 0; feel('awake');
    const step = () => { if (k >= YEAR.length) { const g2 = world.grid; snap.cells.forEach((c, i) => { const cc = g2.cells[i]; [cc.water, cc.carbon, cc.microbes, cc.structure, cc.nutrient] = c; cc.dryness = 1; }); for (let i = 0; i < g2.count; i++) for (const j of [...g2.links[i]]) g2.unlink(i, j); snap.links.forEach((l, a2) => l.forEach((b2) => g2.link(a2, b2))); yearCap.classList.remove('on'); tools.say('土の一年が、ひとめぐりしました'); return; }
      const [t, txt, f] = YEAR[k++]; f(); audio.chime(); yearCap.innerHTML = `<b>${t}</b><span>${txt}</span>`; yearCap.classList.add('on'); setTimeout(step, 9000); };
    step(); });
  let hintT = 0;
  const updateHints = () => { const done = tasksDone(); const zs = new Set<'A' | 'B' | 'C'>(); for (const [k, z] of Object.entries(HINT)) if (!found.has(k) && !done.has(k)) zs.add(z); minimap.setHints([...zs].map(zoneC)); };
  const watch = (k: string, ok: boolean, sec: number, dt: number) => { if (tasksDone().has(k)) return; taskT[k] = ok ? (taskT[k] ?? 0) + dt : 0; if (taskT[k] >= sec) doneTask(k); };
  // 2026-12-05（PLAYTEST 1 回目の 2）：紹介カード・本物の姿の板と同時に出て、画面の真ん中をふさいだまま消えなかった。
  // 紹介カードが出ている間は待ってから出し、25 秒たったら自分で引っこむ（見つけた記録は残り、図鑑でいつでも読める）
  let nazoWait: (typeof SPOTS)[number] | null = null, nazoT = 0;
  setInterval(() => { if (nazoWait && !document.querySelector('.card.show') && !document.querySelector('dialog[open]')) { const sp = nazoWait; nazoWait = null; showNazoNow(sp); } }, 800);
  const showNazo = (sp: (typeof SPOTS)[number]) => { markFound(sp.key); found = foundSet(); zukan.meet(sp.id); if (document.querySelector('.card.show') || document.querySelector('dialog[open]')) { nazoWait = sp; return; } showNazoNow(sp); };
  const showNazoNow = (sp: (typeof SPOTS)[number]) => { clearTimeout(nazoT); nazoT = window.setTimeout(() => nazo.classList.remove('on'), 25000);
    nazo.innerHTML = `<b>ふしぎ発見　${sp.key === 'divcyst' ? '（雨のあとの特別）' : `${[...found].filter((k) => k !== 'divcyst').length} / 4`}</b><p>${sp.text}</p><div><button type="button" class="btn primary" data-a="zk">図鑑（ずかん）で答えを見る</button><button type="button" class="btn" data-a="x">あとで</button></div>`;
    nazo.classList.add('on'); feel('grab'); audio.chime();
    nazo.querySelector('[data-a="zk"]')!.addEventListener('click', () => { nazo.classList.remove('on'); zukan.open(sp.id); });
    nazo.querySelector('[data-a="x"]')!.addEventListener('click', () => nazo.classList.remove('on')); };
  $('waterBtn').addEventListener('click', () => tools.water());
  // 自己評価「遊びごたえ」（2026-12-02）：山場の前に、準備を 1 つ選ぶ（どれも本当の土で起きること）
  const prep = document.createElement('div'); prep.className = 'nazo prep'; document.body.append(prep);
  const PREP: [string, string, string, () => void][] = [
    ['aggregate', '団粒の中に水をためる', '団粒のすき間は、水をたくわえます。種のまわりの水が、はじめから多くなります', () => { for (const k of [9, 10, 11]) world.grid.addWater(k, 0.3); }],
    ['biofilm', '細菌のねばりで膜を守る', '細菌が出すねばねばした物質は、水を抱えこんで、乾きにくくします。種のまわりが乾く速さが、2 割ゆっくりに', () => tools.setCondition({ shield: 0.8 })],
    ['carry', '水を多めにくんでおく', '一度にくめる水が、3 回分から 5 回分になります', () => tools.setTankSize(5)],
  ];
  const askPrep = (force = false) => { if (!force && (testing || !started)) { tools.startWind(); return; }
    prep.innerHTML = `<b>乾きの風が来る前に</b><p>入口のほうから、乾いた風の気配がします。準備を 1 つ選ぼう。</p><div class="prep-opts">${PREP.map(([k, t, d]) => `<button type="button" class="btn" data-k="${k}"><b>${t}</b><small>${d}</small></button>`).join('')}</div>`;
    prep.classList.add('on'); feel('grab');
    prep.querySelectorAll<HTMLButtonElement>('[data-k]').forEach((b) => b.addEventListener('click', () => { const o = PREP.find((x) => x[0] === b.dataset.k)!; o[3](); prep.classList.remove('on'); W.__prep = o[0]; tools.say(`準備：${o[1]}。乾きの風が来ます`); setTimeout(() => tools.startWind(), 1500); })); };
  W.__askPrep = () => askPrep(true);   // 確認用
  const quest = makeQuest(world, { stats: tools.stats, wind: () => tools.wind, windOk: () => tools.stats.windSurvived, startWind: () => askPrep(), retryWind: () => tools.retryWind(), wake: () => game.wake, scanned: () => tools.scans });
  $('scanBtn').addEventListener('click', () => tools.scan()); $('sugarBtn').addEventListener('click', () => tools.sugar());
  const scope = await buildMicroscope('./'); W.__scope = scope;
  const sizes = makeSizes('./');
  const notebook = makeNotebook('./', (id) => scope.show(id, SPECIES[id]?.title ?? SPECIES[id]?.nameJa ?? ''), (z) => { audio.start(); audio.playSong(z); });
  $('sizes').addEventListener('click', () => sizes.open());
  $('notebook').addEventListener('click', () => notebook.open());
  let zukanOpen = false; const zukan = makeZukan('./', (o) => { zukanOpen = o; last = 0; });   // 図鑑を開いている間は、本体の描画を止める
  $('zukan').addEventListener('click', () => zukan.open());
  // 結果の画面：地上で芽が開ききったら、今回の記録を出す（1 回だけ）
  const result = document.createElement('dialog'); result.className = 'notebook result'; document.body.append(result); let resultShown = false;
  const showResult = () => { resultShown = true; try { localStorage.setItem('undersoil.cleared', '1'); } catch { /* noop */ } const st = tools.stats, n = notebook.count();
    // 3 つの目標（2026-12-03、自己評価「遊びごたえ」）：ねらいを持ってもう一度遊べるように。取れなかった目標には、次にどうすればよいかを一言そえる。
    // 一度取った目標は、条件（ふつうの春・夏の乾き・雨のあと）ごとに覚えておく
    const GOALS: [string, string, boolean, string][] = [
      ['half', '土の半分（6 区画）を目覚めさせる', st.awakened >= 6, '水の届いた区画に糖のしずくを置いて、微生物をふやす（糖は種のそばで補給できる。スキャンで活力が見える）'],
      ['meet', '7 つの生き物すべてに出会う', n >= 7, '寄り道の謎と、菌糸の道のまわりを見てまわる'],
      ['tasks', '観察の課題をすべて終える', tasksDone().size >= TASKS.length, '観察ノートの「課題」を見て、足りないものをさがす'],
    ];
    const gKey = 'undersoil.goals.' + (COND ?? 'spring'); let gHad: string[] = []; try { gHad = JSON.parse(localStorage.getItem(gKey) ?? '[]'); } catch { /* noop */ }
    const gNew = GOALS.filter((x) => x[2] && !gHad.includes(x[0])).map((x) => x[0]); try { localStorage.setItem(gKey, JSON.stringify([...new Set([...gHad, ...gNew])])); } catch { /* noop */ }
    const goalsHtml = `<div class="res-goals"><b>3 つの目標</b>${GOALS.map(([k, t, ok, hint]) => `<div class="${ok ? 'ok' : ''}"><i>${ok ? '★' : '☆'}</i><span>${t}${gNew.includes(k) ? '<em>はじめて達成</em>' : ''}${ok ? '' : `<small>つぎは：${hint}</small>`}</span></div>`).join('')}</div>`;
    W.__goals = GOALS.map((x) => [x[0], x[2]]);
    saveRec({ d: new Date().toISOString(), min: Math.round(gameT / 6) / 10, links: st.links, awakened: st.awakened, carried, met: Object.keys(SPECIES).filter((id) => zukan.has(id)).length, tasks: tasksDone().size, found: [...foundSet()].filter((k) => k !== 'divcyst').length, cond: COND ?? undefined, stars: GOALS.filter((x) => x[2]).length });
    result.innerHTML = `<h2>今回（こんかい）の記録（きろく）</h2><p class="nb-lead">種が目を覚まし、地上で芽が開きました。</p>
      <div class="res-grid"><div><b>${st.pours}</b><span>水をまいた回数</span></div><div><b>${st.links}</b><span>つないだ水の橋</span></div><div><b>${st.awakened}</b><span>目覚めた区画（12 のうち）</span></div><div><b>${st.sugars}</b><span>置いた糖のしずく</span></div><div><b>${carried}</b><span>菌糸で運ばれた細菌</span></div><div><b>${n}</b><span>出会った生き物（7 のうち）</span></div><div><b>${tools.wind === 'done' ? (st.windSurvived ? '○' : '△') : '—'}</b><span>乾きの風</span></div></div>
      ${goalsHtml}
      ${(() => { const ok = okSet().size, miss = missSet().size; return ok + miss ? `<p class="res-ask">考えてみよう：1 回目の予想で正解 <b>${ok}</b> 問${miss ? `　／　もう一度の問い ${miss} 問（観察ノートで答え直せます）` : ''}</p>` : ''; })()}${bsong.song.length ? `<div class="res-song"><b>自分の土の歌</b><span>つないだ水の橋の順に、音が並んでいます ${songDots(bsong.song)}</span>${songKey()}<div><button type="button" class="btn primary" data-play>▶ 聞く</button><button type="button" class="btn" data-keep>観察ノートに残す</button></div></div>` : ''}
      <div class="res-card"><button type="button" class="btn" data-card>記録カードを画像で保存</button></div>
      <div class="res-again"><b>ちがう条件で、もう一度</b><div><button type="button" class="btn" data-cond="summer">夏の乾き（むずかしい）</button><button type="button" class="btn" data-cond="rain">雨のあと（じっくり観察）</button>${COND ? '<button type="button" class="btn" data-cond="">ふつうの春</button>' : ''}</div></div>
      <div class="nb-actions"><button type="button" class="btn primary" data-nb>観察ノートを見る</button><button type="button" class="btn" data-close>とじる</button></div>`;
    result.querySelector('[data-card]')?.addEventListener('click', () => {
      // 記録カード：今回の記録を 1 枚の画像にする（端末に保存）
      const W2 = 1200, H2 = 675, cv = document.createElement('canvas'); cv.width = W2; cv.height = H2; const g = cv.getContext('2d')!;
      const grd = g.createLinearGradient(0, 0, 0, H2); grd.addColorStop(0, '#1b140e'); grd.addColorStop(1, '#0c0907'); g.fillStyle = grd; g.fillRect(0, 0, W2, H2);
      g.strokeStyle = 'rgba(217,164,65,.6)'; g.lineWidth = 3; g.strokeRect(20, 20, W2 - 40, H2 - 40);
      g.fillStyle = '#efe6d8'; g.font = '300 54px sans-serif'; g.fillText('U N D E R S O I L', 60, 105); g.fillStyle = '#bfb3a0'; g.font = '26px sans-serif'; g.fillText('土の下の、小さな春 ― 今回の記録　' + new Date().toLocaleDateString('ja-JP'), 62, 148);
      const items: [string, string][] = [[String(st.pours), '水をまいた回数'], [String(st.links), 'つないだ水の橋'], [`${st.awakened} / 12`, '目覚めた区画'], [String(st.sugars), '置いた糖のしずく'], [String(carried), '菌糸で運ばれた細菌'], [tools.wind === 'done' ? (st.windSurvived ? '○' : '△') : '—', '乾きの風'], [`${tasksDone().size} / ${TASKS.length}`, '観察の課題'], [`${[...foundSet()].filter((k) => k !== 'divcyst').length} / 4`, 'ふしぎ発見']];
      items.forEach(([v, k], i) => { const x = 60 + (i % 4) * 275, y = 215 + Math.floor(i / 4) * 120; g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(x, y, 255, 100); g.fillStyle = '#ffd27a'; g.font = 'bold 40px sans-serif'; g.fillText(v, x + 18, y + 52); g.fillStyle = '#bfb3a0'; g.font = '22px sans-serif'; g.fillText(k, x + 18, y + 84); });
      const metNames = Object.keys(SPECIES).filter((id) => zukan.has(id)).map((id) => SPECIES[id].nameJa); g.fillStyle = '#efe6d8'; g.font = '24px sans-serif'; g.fillText(`出会った生き物・土のしくみ（${metNames.length}）`, 60, 498);
      g.fillStyle = '#d8cdbb'; g.font = '21px sans-serif'; let line = '', y2 = 532; for (const n of metNames) { if (g.measureText(line + n + '、').width > W2 - 130) { g.fillText(line, 60, y2); y2 += 30; line = ''; } line += n + '、'; } if (line) g.fillText(line.replace(/、$/, ''), 60, y2);
      const song = bsong.song; const zc = ['--zone-a', '--zone-b', '--zone-c'].map((v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim()); g.fillStyle = '#efe6d8'; g.font = '22px sans-serif'; g.fillText('土の歌', 60, 630); song.forEach((z, i) => { g.fillStyle = zc[z] || '#8fd0ff'; g.beginPath(); g.arc(150 + i * 26, 622, 9, 0, Math.PI * 2); g.fill(); });
      const a2 = document.createElement('a'); a2.href = cv.toDataURL('image/png'); a2.download = `undersoil-record-${new Date().toISOString().slice(0, 10)}.png`; a2.click(); W.__cardMade = true; });
    result.querySelectorAll<HTMLButtonElement>('[data-cond]').forEach((b) => b.addEventListener('click', () => { const u = new URL(location.href); if (b.dataset.cond) u.searchParams.set('cond', b.dataset.cond); else u.searchParams.delete('cond'); location.href = u.toString(); }));
    result.querySelector('[data-play]')?.addEventListener('click', () => { audio.start(); audio.playSong(bsong.song); });
    result.querySelector('[data-keep]')?.addEventListener('click', (e) => { const b = e.currentTarget as HTMLButtonElement; b.disabled = true; b.textContent = saveSong(bsong.song) ? 'ノートに残しました' : '残せませんでした'; });
    result.querySelector('[data-close]')!.addEventListener('click', () => result.close()); result.querySelector('[data-nb]')!.addEventListener('click', () => { result.close(); notebook.open(); }); result.showModal(); };
  // 確認用：結果の画面をすぐ出す
  W.__showResult = showResult;
  // 気づきを送る：その場の位置と一言を、Netlify のフォーム（feedback）で届ける
  $('fb').addEventListener('click', async () => { const note = prompt('気になった所・気づいたことを書いてください'); if (!note) return;
    const info = `mode=${mode} tier=${tier} gpu=${isWebGPU ? 'webgpu' : 'webgl2'} pos=${camera.position.toArray().map((v) => v.toFixed(1)).join(',')} cell=${world.cellAt(camera.position)} scr=${innerWidth}x${innerHeight}`;
    try { const r = await fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ 'form-name': 'feedback', note, info, bot: '' }).toString() }); alert(r.ok ? '送りました。ありがとうございます' : '送れませんでした（' + r.status + '）'); } catch (e) { alert('送れませんでした：' + String(e)); } });
  const minimap = makeMinimap(world.path, { c: game.seed.position, r: 55 }, world.cavern);
  // ゴール：道の終わりで種にたどり着くと、種が目覚めていれば地上の芽生えへ。まだなら「水をあげよう」と知らせる
  const goal = document.createElement('div'); goal.className = 'goal'; document.body.append(goal);
  let goalState: 'away' | 'shown' | 'done' = 'away', goalT = 0;
  const goalTick = (dt: number) => {
    if (mode !== 'soil' || !started) { goal.classList.remove('on'); return; }
    if (!touring && quest.index < 7) return;   // 自分で動くときは、山場「乾きの風」を乗りきるまで、種のゴールは働かない（道しるべの順番どおり）
    // 2026-12-05：生き物に寄って見ている間（紹介・見比べ）は、カメラが道のりの位置にいないので、種のゴールを判定しない（図鑑から見比べたときに、クマムシのそばの種で、ゴールが早く出ていた）
    if (visit) return;
    const d = nearSeed();
    if (goalState === 'away' && d < 22) {
      goalState = 'shown'; goalT = 0;
      if (game.wake > 0.5) goal.innerHTML = '<b>種（たね）にたどり着きました！</b><span>種が目を覚まし、根が顔を出しています。地上（ちじょう）で芽が出るところへ行きます</span>';
      else goal.innerHTML = '<b>種（たね）にたどり着きました</b><span>でも、種はまだ眠っています。「水を運ぶ」で土をしめらせよう</span>';
      goal.classList.add('on'); audio.chime();
    }
    // 眠っている種のそばにいる間に、水が届いて種が目覚めたら、あらためて知らせて地上へ進む
    if (goalState === 'shown' && d < 30 && game.wake > 0.5 && !goal.textContent?.includes('地上')) { goalT = 0; goal.innerHTML = '<b>種（たね）が目を覚ましました！</b><span>根が顔を出しています。地上（ちじょう）で芽が出るところへ行きます</span>'; goal.classList.add('on'); audio.chime(); }
    if (goalState === 'shown') {
      goalT += dt;
      if (goalT > 5.5) goal.classList.remove('on');
      if (goalT > 5.5 && game.wake > 0.5 && goal.textContent?.includes('地上')) { goalState = 'done'; switchTo('surface'); }
      if (d > 60) goalState = 'away';
    }
    if (goalState === 'done' && d > 60) goalState = 'away';   // 一度地上へ行ったら、種から離れるまでは知らせない
  };
  // 生き物を見せに行く：カードが出ている間、カメラはその生き物のそばで止まり、離れていれば暗転して移る
  const ORGANISMS = ['bacillus-subtilis', 'pseudomonas-fluorescens', 'colpoda', 'paramacrobiotus-metropolitanus', 'rhizophagus-irregularis'];
  const VIEW: Record<string, number> = { 'bacillus-subtilis': 2.2, 'pseudomonas-fluorescens': 2.6, colpoda: 13, 'paramacrobiotus-metropolitanus': 70, 'water-film': 6 };
  let visit: { get: () => Target; dist: number; pos: THREE.Vector3; anchor: THREE.Vector3; ret: THREE.Vector3; retQ: THREE.Quaternion } | null = null;
  /** 生き物がよく見える位置：まわりの向きを順に試し、間に粒がない向きを選ぶ */
  const clear = (a: THREE.Vector3, b: THREE.Vector3, skip: number) => { const d = b.clone().sub(a), L = d.length(); d.divideScalar(L);
    for (const c of world.colliders) { const v = new THREE.Vector3(c.x, c.y, c.z).sub(a); const t = v.dot(d); if (t < 0.5 || t > L - skip) continue; if (v.lengthSq() - t * t < (c.r * 0.95) ** 2) return false; } return true; };
  const viewFor = (p: THREE.Vector3, dist: number, view?: THREE.Vector3) => {
    if (view) return view.clone();
    // まず、生き物が付いている粒の表面の真正面（粒の中心から外へ向かう向き）から見る
    let host: { x: number; y: number; z: number; r: number } | null = null, hd = 1e9;
    for (const c of world.colliders) { const d = Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z) - c.r; if (d < hd) { hd = d; host = c; } }
    if (host && hd < 1.5) { const n = p.clone().sub(new THREE.Vector3(host.x, host.y, host.z)).normalize(); const v = p.clone().addScaledVector(n, dist); pushOut(v, world.colliders, 0.6); if (clear(v, p, dist * 0.3)) return v; }
    const base = camera.position.clone().sub(p); base.y = 0; if (base.lengthSq() < 1e-4) base.set(1, 0, 0); base.normalize();
    for (let k = 0; k < 16; k++) {
      const ang = (k % 8) * Math.PI / 4 * (k % 2 ? 1 : -1) * 0.5 + (k >= 8 ? Math.PI : 0), el = k >= 8 ? 0.6 : 0.3;
      const d = base.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), ang); d.y = el; d.normalize();
      const v = p.clone().addScaledVector(d, dist); pushOut(v, world.colliders, 1.0);
      if (clear(v, p, dist * 0.35)) return v;
    }
    const v = p.clone().addScaledVector(base, dist); pushOut(v, world.colliders, 1.0); return v;
  };
  // 生き物に会いに行く間は、本物の明視野の写真に寄せる（ステージ2 と同じ）：奥を明るいもやで抜き、明るい地に半透明の体の暗いふちが浮かぶ。
  // コルポダとクマムシだけ（細菌は小さく暗い棒で、明るい地では見えにくくなるので暗い地のまま）。1 秒ほどでなめらかに切り替える
  const bfScene = game.scene, bfFog = bfScene.fog as THREE.FogExp2, bfC0 = bfFog.color.clone(), bfD0 = bfFog.density, bfBright = new THREE.Color(0xc9c3b4);
  let bfK = 0, bfWant = 0, bfDist = 10;
  const brightStep = (dt: number) => { if (bfK === bfWant) return; bfK = bfWant > bfK ? Math.min(bfWant, bfK + dt * 1.2) : Math.max(bfWant, bfK - dt * 1.2); bfFog.color.lerpColors(bfC0, bfBright, bfK); (bfScene.background as THREE.Color).copy(bfFog.color); bfFog.density = bfD0 + (0.33 / bfDist - bfD0) * bfK; };
  const beginVisit = (id: string, t: (() => Target) | null) => {
    if (!t || !touring) return; const first = t(); if (!first) return;
    const dist = VIEW[id] ?? 6, pos = viewFor(first.p, dist, first.view);
    // 手前の細かい粒で見えなくならないよう、見ている間だけ、カメラのすぐ前（距離の半分まで）は描かない
    // 2026-12-05：生き物が自分で見る位置（view）を持つとき（クマムシ）は、その距離で手前の面を決める。前は VIEW の 70 から 35 にしていて、48 先のクマムシ（半径 約 28）の手前半分が切れていた。
    // 手前の面は、生き物の体（半径 r）より手前で止める
    const dView = first.view ? first.view.distanceTo(first.p) : dist;
    camera.near = Math.max(0.08, Math.min(dView * (dView < 4 ? 0.8 : 0.5), dView - first.r * 1.3)); camera.updateProjectionMatrix();
    if (id === 'bacillus-subtilis') game.swarm.highlight(first.p); if (id === 'pseudomonas-fluorescens') game.swarm2.highlight(first.p);
    game.lights.fill.intensity = 7 + Math.min(60, dist * 0.9) * (dist < 20 ? 0.6 : 2);   // 近い生き物は、照らしすぎると白く飛ぶ
    // 2026-12-05：細菌の集まりの探し方（find）はカメラの位置から選び直すので、寄っていく途中で別の集まりに移り、カメラが空の所を見ることがあった。
    // 細菌の集まりは動かないので、最初に見つけた所に固定する
    const get = id === 'bacillus-subtilis' || id === 'pseudomonas-fluorescens' ? ((): Target => ({ ...first, p: first.p.clone() })) : t;
    visit = { get, dist, pos, anchor: first.p.clone(), ret: camera.position.clone(), retQ: camera.quaternion.clone() };
    if (id === 'colpoda' || id === 'paramacrobiotus-metropolitanus') { bfDist = dist; bfWant = 1; }
    underFocus.value = Math.min(underFocus.value, Math.max(1.2, dist * 0.25));   // ピント送りの始まり：いったん手前に
    if (camera.position.distanceTo(pos) > 12) { fade.classList.add('on'); setTimeout(() => { if (visit) { camera.position.copy(visit.pos); const f = visit.get(); if (f) camera.lookAt(f.p); } fade.classList.remove('on'); }, 700); }
  };
  const endVisit = () => { bfWant = 0; game.lights.fill.intensity = 7; game.swarm.highlight(null); game.swarm2.highlight(null); if (!visit) return; const v = visit; visit = null; setTimeout(() => { camera.near = 0.08; camera.updateProjectionMatrix(); }, 700); if (camera.position.distanceTo(v.ret) > 12) { fade.classList.add('on'); setTimeout(() => fade.classList.remove('on'), 700); } };
  const enc = makeEncounters([
    { id: 'sand', when: () => mode === 'soil' && started && !!grain('quartz')(), target: grain('quartz') },
    { id: 'aggregate', when: () => mode === 'soil' && started && !!grain('aggregate')(), target: grain('aggregate') },
    { id: 'water-film', when: () => mode === 'soil' && cellW(1) > 0.4 && !!bridge(), target: bridge },
    { id: 'bacillus-subtilis', when: () => mode === 'soil' && cellM(2) > 0.3 && !!bacteria(), target: bacteria },
    { id: 'humus', when: () => mode === 'soil' && cellW(4) > 0.4 && !!grain('humus')(), target: grain('humus') },
    { id: 'pseudomonas-fluorescens', when: () => mode === 'soil' && cellM(6) > 0.3 && !!pseudo(), target: pseudo },
    { id: 'colpoda', when: () => mode === 'soil' && game.creatures.anyActive(), target: colpoda },
    { id: 'rhizophagus-irregularis', when: () => mode === 'soil' && started && game.hypha.near(camera.position).d < 14, target: hyphaT },
    { id: 'paramacrobiotus-metropolitanus', when: () => mode === 'soil' && game.tardigrade.active(), target: tardi },
    { id: 'clay', when: () => mode === 'soil' && cellW(8) > 0.4 && !!grain('clay')(), target: grain('clay') },
    { id: 'clover-seed', when: () => mode === 'soil' && nearSeed() < 70, target: seedT },
    { id: 'trifolium-repens', when: () => mode === 'surface' && surface.growth > 0.75, target: seedling },
  ], { gapSec: 4, onShow: (id, t) => { audio.chime(); pointer.show(t, SPECIES[id]?.nameJa ?? ''); if (ORGANISMS.includes(id) || id === 'water-film') beginVisit(id, t); game.creatures.present(id === 'colpoda' ? camera : null); scope.show(id, SPECIES[id]?.title ?? SPECIES[id]?.nameJa ?? ''); notebook.meet(id); zukan.meet(id); }, onHide: () => { pointer.hide(); focusT = null; endVisit(); scope.hide(); } });
  // 2026-12-05：「ゲームの中と見比べる」は、いまの画面をそのまま見せるだけだったので、図鑑から開いたときや出会いが終わったあとは、その生き物が画面にいないことがあった。
  // 見比べを押したときに、その生き物のところへ寄っていなければ寄り、見比べを閉じたら元の場所へもどる
  const cmpT: Record<string, () => Target> = { 'bacillus-subtilis': bacteria, 'pseudomonas-fluorescens': pseudo, colpoda, 'paramacrobiotus-metropolitanus': tardi, 'rhizophagus-irregularis': hyphaT };
  let cmpVisit = false;
  window.addEventListener('scope-compare', (e) => {
    const { id, on } = (e as CustomEvent<{ id: string | null; on: boolean }>).detail;
    if (on && id && !visit && mode === 'soil' && !controls.riding && cmpT[id]) { beginVisit(id, cmpT[id]); cmpVisit = !!visit; }
    else if (!on && cmpVisit) { cmpVisit = false; endVisit(); }
  });
  $('meet').addEventListener('click', () => { enc.replay(ORGANISMS); if (!touring) $('tour').click(); });
  $('water').addEventListener('click', () => demo.start());
  $('dry').addEventListener('click', () => demo.dry());
  $('sprout').addEventListener('click', () => switchTo(mode === 'soil' ? 'surface' : 'soil'));
  const muteBtn = $('mute'); const showMute = () => { muteBtn.textContent = audio.muted ? '音：切' : '音：入'; }; showMute();
  muteBtn.addEventListener('click', () => { audio.start(); audio.setMuted(!audio.muted); showMute(); if (audio.muted) stopNarration(); try { localStorage.setItem('undersoil.muted', audio.muted ? '1' : '0'); } catch { /* noop */ } });
  // タブを切り替えて戻ったとき、音が壊れないように止めて再開する
  document.addEventListener('visibilitychange', () => audio.pause(document.hidden));
  // 操作の手引き：はじめて「自分で動く」にしたとき、30 秒だけ出す（押すと消える）
  const guide = document.createElement('div'); guide.className = 'guide'; document.body.append(guide); let guideShown = false;
  const showGuide = () => {
    if (guideShown) return; guideShown = true;
    const touch = matchMedia('(pointer: coarse)').matches, pad = !!navigator.getGamepads?.()[0];
    const rows = pad ? [['左スティック', '動く'], ['右スティック', '見回す'], ['A / B', '上へ / 下へ'], ['RB', '水をくむ・まく'], ['X', 'スキャン'], ['Y', '糖のしずく'], ['LB', '菌糸に乗る・降りる']]
      : touch ? [['画面の左下をなぞる', '動く'], ['そのほかをなぞる', '見回す'], ['「水をくむ／まく」', '入口でくみ、乾いた所でまく'], ['「スキャン」', '土のようすを調べる'], ['「糖のしずく」', '微生物を呼ぶ'], ['「菌糸に乗る」', '菌糸のそばで出る。乗ると速く進める']]
      : [['W A S D', '動く'], ['ドラッグ', '見回す'], ['スペース / C', '上へ / 下へ'], ['F', '水をくむ・まく'], ['E', 'スキャン'], ['Q', '糖のしずく'], ['G', '菌糸に乗る・降りる'], ['V', '乗っているとき：管の中を見る']];
    guide.innerHTML = '<b>動（うご）かしかた</b>' + rows.map(([k, v]) => `<div><kbd>${k}</kbd><span>${v}</span></div>`).join('') + '<small>水のある所では泳ぎ、乾いた所では歩きます。押すと消えます</small>';
    guide.classList.add('on'); const off = () => guide.classList.remove('on'); guide.addEventListener('click', off); setTimeout(off, 30000);
  };
  $('tour').addEventListener('click', () => {
    touring = !touring; controls.enabled = !touring; if (!touring) showGuide(); else guide.classList.remove('on'); $('tour').textContent = touring ? '自分で動く' : '自動で巡る';
    if (!touring) { const e = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ'); controls.yaw = e.y; controls.pitch = e.x; }
  });
  // 全画面：iPhone の Safari にはページの全画面がないので、ホーム画面に追加する方法を案内する
  const standalone = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
  const canFs = !!document.documentElement.requestFullscreen && document.fullscreenEnabled !== false;
  if (standalone) $('fs').style.display = 'none';
  $('fs').addEventListener('click', () => {
    if (canFs) { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen().catch(() => ($('fsHelp') as HTMLDialogElement).showModal()); }
    else ($('fsHelp') as HTMLDialogElement).showModal();
  });
  $('fsHelpClose').addEventListener('click', () => ($('fsHelp') as HTMLDialogElement).close());
  // 操作パネルは、数秒さわらないと薄くなる（映像を広く見せる）。どこかに触れると戻る
  let idleT = 0; const wake = () => { document.body.classList.remove('idle'); clearTimeout(idleT); idleT = window.setTimeout(() => document.body.classList.add('idle'), 4500); };
  for (const ev of ['pointerdown', 'pointermove', 'keydown', 'touchstart']) addEventListener(ev, wake, { passive: true }); wake();
  let hidden = false; document.addEventListener('visibilitychange', () => { hidden = document.hidden; last = 0; });

  const FAST = Number(Q.get('fast') ?? 1);
  let frames = 0, last = 0, tourU = 0.02, vitShown = -1, viewShift = 0;
  let gotoU: number | null = null, curU = 0.02;
  minimap.onGo = (p) => { let best = 0, bd = 1e9; for (let k = 0; k <= 100; k++) { const u = 0.02 + 0.84 * k / 100, d = world.path.getPointAt(u).distanceToSquared(p); if (d < bd) { bd = d; best = u; } }
    if (!touring) { let b2 = 1e9; for (let k = 0; k <= 100; k++) { const u = 0.02 + 0.84 * k / 100, d = world.path.getPointAt(u).distanceToSquared(camera.position); if (d < b2) { b2 = d; curU = u; } } $('tour').click(); }
    gotoU = best; };
  const driftQ = new THREE.Quaternion(); const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const frame = (now: number) => {
    if (hidden || zukanOpen) return;
    const t = fixedT !== null ? Number(fixedT) : now / 1000; const dt = (last ? Math.min(0.1, (now - last) / 1000) : 0) * FAST; last = now; const dtv = hitStop > 0 ? dt * 0.25 : dt; gameT += dt; W.__gameT = gameT; hitStop = Math.max(0, hitStop - dt / FAST);   // ?fast=N：通しの自動確認用の早回し
    brightStep(dt);
    // 大きなすき間（クマムシのいる空洞。さしわたし約 1 mm）の中では、もやを薄くする（2026-12-05、自己評価「見た目」）。
    // ふつうの濃さだと奥の壁（60〜120 単位先）が真っ黒に沈み、画面の半分が空っぽの穴に見えた。壁の粒がうっすら見えて、広い空間だと分かるようにする
    if (bfK === 0 && mode === 'soil') { const dc = camera.position.distanceTo(world.cavern.center), R = world.cavern.radius, k = Math.min(1, Math.max(0, (R + 25 - dc) / 35)); bfFog.density = bfD0 + (0.011 - bfD0) * k * k * (3 - 2 * k); }
    camera.quaternion.multiply(driftQ.invert()); driftQ.identity();   // 前のコマの手持ちの揺れを戻す
    if (dbg) { const v = (W.__pos as number[] | undefined) ?? dbg.split(',').map(Number);   // 確認用：W.__pos で、あとから置き直せる
    camera.position.set(v[0], v[1], v[2]); camera.lookAt(v[3], v[4], v[5]); }
    else if (camT !== null) placeOnPath(Number(camT));
    else if (touring && visit) { const f = visit.get(); if (f) { const want = f.view ? f.view : visit.pos.clone().add(f.p.clone().sub(visit.anchor)); camera.position.lerp(want, 1 - Math.exp(-dt * 1.2)); const q0 = camera.quaternion.clone(); camera.lookAt(f.p); camera.quaternion.slerp(q0, Math.exp(-dt * 3)); } }
    else if (touring && pointer.focus()) { const f = pointer.focus()!; focusT = focusT ? focusT.lerp(f, 1 - Math.exp(-dt * 2)) : look.clone(); const q0 = camera.quaternion.clone(); camera.lookAt(focusT); camera.quaternion.slerp(q0, Math.exp(-dt * 1.5)); }
    else if (gotoU !== null) { // 地図で押した所へ、道に沿って向かう。着いたら「自分で動く」に切り替える
      const dir = Math.sign(gotoU - curU), stepU = dt * 0.035; curU = Math.abs(gotoU - curU) <= stepU ? gotoU : curU + dir * stepU; placeOnPath(curU);
      if (curU === gotoU) { gotoU = null; if (touring) $('tour').click(); } }
    else if (touring) { tourU = (tourU + dt * 0.012) % 1; curU = 0.02 + 0.84 * (0.5 - 0.5 * Math.cos(tourU * Math.PI * 2)); placeOnPath(curU); /* 道の終わりで、吸水した種（seed.ts）に近づく */ }
    else { controls.swimStyle = savedSwim(); controls.speedK = savedSpeed(); controls.lookK = savedLook(); controls.invertY = savedInvert(); controls.bob = savedBob() && !reduceMotion; controls.water = world.grid.cells[world.cellAt(camera.position)]?.water ?? 0; controls.update(dtv); }
    tools.update(dt); if (quest.update(dt, !touring && mode === 'soil')) audio.fx('link'); { const mm = $('moveMode'); const txt = touring || mode !== 'soil' ? '' : controls.swimming ? '泳（およ）ぐ' : '歩（ある）く'; if (mm.textContent !== txt) mm.textContent = txt; $('sugarBtn').textContent = `糖のしずく ${tools.stock}`; { const can = controls.canRide(); $('rideBtn').classList.toggle('near', can || controls.riding); $('rideBtn').textContent = controls.riding ? '菌糸から降りる' : '菌糸に乗る'; if (!controls.riding) game.hypha.highlight(can); if (controls.riding && controls.rideSpeed > 8 && Math.random() < dt * 6) feel('slide'); document.body.classList.toggle('riding', controls.riding);
      if (!controls.riding && peekOn) peek(false);
      game.hypha.peek += ((peekOn ? 1 : 0) - game.hypha.peek) * (1 - Math.exp(-dt * 3));
      if (controls.riding) { const u = game.hypha.near(camera.position).u;
        if (u < 0.15) rideT = 0; else if (rideT >= 0) rideT += dt;
        if (rideT > 0 && u > 0.9) { const sec = Math.round(rideT * 10) / 10; rideT = -1; let best = Infinity; try { best = Number(localStorage.getItem(KRIDE) ?? Infinity); } catch { /* noop */ }
          if (sec < best) { try { localStorage.setItem(KRIDE, String(sec)); } catch { /* noop */ } }
          doneTask('ride'); tools.say(`胞子のそばから種の近くまで ${sec} 秒${sec < best ? '（新記録）' : ''}。本物の菌糸が同じ長さ（約 0.7 mm）を伸びるには、およそ 3〜6 時間かかります`); } }
      else rideT = -1;
      if (!yokokuShown && started && mode === 'soil' && game.root > 0.5 && game.hypha.grow > 0.97) showYokoku();
      hintT -= dt; if (hintT <= 0) { hintT = 1; updateHints(); }
      if (started && mode === 'soil' && !touring) { const hp = camera.position;
        const cp = game.creatures.anyActive() ? game.creatures.nearest(hp) : null; watch('colpoda', !!cp && cp.distanceTo(hp) < 15, 10, dt);
        const tg = game.tardigrade.active() ? game.tardigrade.target() : null; watch('claws', !!tg && tg.p.distanceTo(hp) < 10, 4, dt);
        watch('divide', gameT - sugarAt < 40 && (world.grid.cells[world.cellAt(hp)]?.microbes ?? 0) > 0.3, 8, dt); }
      if (started && mode === 'soil' && !touring && !nazo.classList.contains('on')) { const sp = SPOTS.find((x) => !found.has(x.key) && x.near()); if (sp) showNazo(sp); } } audio.setRide(controls.riding ? controls.rideSpeed / 18 : 0); { const ci = world.cellAt(camera.position); $('waterBtn').textContent = tools.tank < 3 && (ci === 0 || world.grid.cells[ci].water > 0.6) ? '水をくむ' : `水をまく ${tools.tank}`; } document.body.classList.toggle('free', !touring && mode === 'soil'); }
    if (wetQ === null) { demo.update(dt); if (FAST > 1) { for (let k = 0; k < FAST; k++) game.update(dtv / FAST, t); } else game.update(dtv, t); }   // 早回しのときも、土の計算は細かい刻みで進める
    // 手持ちカメラのごくわずかな揺れ（記録映像らしさ）：自動で巡るときだけ、0.15°以内。動きを減らす設定の端末では使わない
    if (touring && !reduceMotion && !testing) { const k = 0.0026; driftQ.setFromEuler(new THREE.Euler(Math.sin(t * 0.53) * k + Math.sin(t * 1.37) * k * 0.4, Math.sin(t * 0.41 + 1.2) * k + Math.sin(t * 1.11) * k * 0.35, 0)); camera.quaternion.multiply(driftQ); }
    if (mode === 'surface') {
      if (Q.get('g') === null) { growT += dt; surface.setGrowth(Math.min(1, growT / GROW_SEC)); }
      surface.update(dt, t);
      if (postSurface) postSurface.render(); else renderer.render(surface.scene, surface.camera);
    } else {
      // 拡大像の枠（右上）が出ている間は、映像を左へずらし、紹介している生き物が枠に隠れないようにする
      viewShift += ((scope.compare ? 0.25 : scope.on3d ? 0.15 : 0) - viewShift) * (1 - Math.exp(-dt * 3));
      if (viewShift > 0.002) camera.setViewOffset(innerWidth, innerHeight, innerWidth * viewShift, 0, innerWidth, innerHeight); else if (camera.view) camera.clearViewOffset();
      if (post) post.render(); else renderer.render(scene, camera);
    }
    if (colloids && mode === 'soil') colloids.update(dt, camera.position, world.grid.cells[world.cellAt(camera.position)]?.water ?? 0, !touring && controls.swimming, game.creatures.movers());
    if (mode === 'surface' && surface.growth >= 1 && !resultShown && (!testing || FAST > 1)) showResult();
    scope.tick(dt); minimap.update(camera, mode === 'soil' && started); goalTick(dt);
    if (!testing) enc.update(dt);
    pointer.update(dt);
    { // ピント：説明している物があればそこ、なければ画面中央の粒まで
      const f = pointer.focus(); let d = f ? camera.position.distanceTo(f) : 0;
      if (!f) { const ray = new THREE.Raycaster(camera.position, new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion)); let best = 1e9; for (const c of world.colliders) { const v = new THREE.Vector3(c.x, c.y, c.z).sub(camera.position); const t = v.dot(ray.ray.direction); if (t < 0) continue; const off = v.lengthSq() - t * t; if (off < c.r * c.r) best = Math.min(best, t - Math.sqrt(c.r * c.r - off)); } d = best < 1e8 ? best : 14; }
      // ピント送り：生き物の紹介に入ると、手前に合っていたピントが、その生き物へゆっくり移る（記録映像の撮り方）
      underFocus.value += (Math.max(2, Math.min(visit ? 80 : 30, d)) - underFocus.value) * (1 - Math.exp(-dt * (visit ? 0.9 : 3)));
      { const k = 1 - Math.exp(-dt * 2), vr = visit ? Math.max(0.8, visit.dist * 0.3) : 8, vb = visit ? 4.0 : 2.2; underRange.value += (vr - underRange.value) * k; underBokeh.value += (vb - underBokeh.value) * k; }
    }
    if (mode === 'surface' && !surfSounds) { surfSounds = true; audio.setSurfaceSamples(SOUNDS.play.map((x) => ({ ...x, url: './' + x.url, kind: x.kind as 'bird' | 'insect' }))); }   // 地上の本物の鳥と虫の声（初めて地上へ出たときに読み込む）
    audio.setMode(mode); audio.setVitality(world.grid.mean()); bsong.update(camera.position, camera, tools.wind === 'on' ? 1 : 0); audio.setGrowth(surface.growth); audio.update(dt);
    hud.tick(now); frames++;
    const vit = Math.round(world.grid.mean() * 100);
    $('sprout').textContent = mode === 'soil' ? '地上を見る' : '土の中へ戻る';
    if (vit !== vitShown) { vitShown = vit; $('vitNum').textContent = String(vit); ($('vitBar') as HTMLElement).style.width = vit + '%'; }
    const frozen = freeze > 0 && frames >= freeze; if (frozen) renderer.setAnimationLoop(null);
    W.__col = game.creatures.nearest(camera.position)?.toArray().map((v) => Math.round(v * 10) / 10);
    W.__state = { col: W.__col, ready: frames > 3, frozen, frames, isWebGPU, tier, device, errors, stats: world.stats, vitality: vit, bridges: game.bridges.count, swarm: game.swarm.count, mode };
  };
  // 動画づくり用：?manual を付けると、外から時間を1コマずつ進められる（この環境の描画は遅いので、そのまま録画しても滑らかにならない）
  if (Q.has('manual')) { W.__frame = (ms: number) => frame(ms); W.__switch = (m: 'soil' | 'surface') => { mode = m; growT = 0; surface.setGrowth(0); document.body.classList.toggle('surface', m === 'surface'); renderer.toneMappingExposure = m === 'surface' ? 1.0 : 1.0; }; W.__demo = () => demo.start(); frame(0); frame(16); frame(32); frame(48); frame(64); }
  else renderer.setAnimationLoop(frame);
}
main().catch((e) => { errors.push(String(e)); console.error(e); W.__state = { ready: false, failed: true, errors }; });
