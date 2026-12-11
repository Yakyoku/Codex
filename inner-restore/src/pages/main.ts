// 画面版の本体（M1：網膜の一区画）
import { setLowModels } from '../core/assets';
import * as THREE from 'three/webgpu';
import { registerSW } from '../core/sw-register';
registerSW();
import '../ui/ui.css';
import { createRenderer, fitRenderer, backendPrefFromURL } from '../core/renderer';
import { detectDevice, DEVICE_LABEL, pickTier, TIER_LABEL } from '../core/device';
import { Hud } from '../core/hud';
import { DynamicResolution } from '../core/dynres';
import { createPost } from '../core/post';
import { addRealism } from '../core/realism';
import { rumble, buzz, setHaptics } from '../core/feel';
import { Input } from '../core/input';
import { GameAudio, speak } from '../core/audio';
import { ZONES, STAGES, stageZones, stageProgress } from '../stages/zone';
import { loadSave, writeSave , setValidZones } from '../core/save';
import { Diver } from '../game/diver';
import { Strands } from '../game/strands';
import { AKARI_SVG, AKARI_FACE_SVG } from '../game/portraits';
import { PurifyBeam } from '../game/beam';
import { HealFX } from '../game/healfx';
import { Bubbles } from '../game/bubbles';
import { WeakSpot, weakModeFor } from '../game/weakspot';
import { Carry } from '../game/carry';
import { creditsHTML } from '../game/credits';
import { makeBadges, newBadges, achieveHTML } from '../game/achieve';
import { ACTS, ACT_JA, DEFAULT_KEYS, RESERVED, loadKeys, assign, keyLabel, type Act, PAD_ACTS, PAD_ACT_JA, DEFAULT_PAD, loadPad, assignPad, padLabels, padLabel, type PadAct } from '../core/keymap';
import { BackLight } from '../game/backlight';
import { assistAim, aimLevel } from '../game/aimassist';
import { Diagnosis } from '../game/diagnosis';
import { tunePanel } from '../game/tune';
import { bindSettings } from '../game/settings';
import { LINES } from '../data/lines';
import { voiceSettings, setVoice, isSpeaking, preloadLine, mouthOpen, mouthWide } from '../core/voice';
import { AtlasViewer, hasModel } from '../game/viewer';
import { HubView, organs, vitals } from '../game/hub';
import { resetSave } from '../core/save';
import { buildUI, renderAtlas, ATLAS, TIPS_BY } from '../game/ui';
import tuning from '../data/tuning.json';
import simplify from '../data/simplify.json';
import { startI18n, getLang, untranslated, tr } from '../core/i18n';
import { startLoadQuiz } from '../game/loadquiz';
import { RESIDENTS } from '../data/residents';
/** 遊びやすさ（2026-12-09）：句読点で区切った短いかたまり（9文字以下）は、途中で折り返さない（吹き出しで「ほぐ／して」と折れていた） */
const nb = (t: string) => t.replace(/([^、。！？<>]{1,9}[、。！？])/g, '<span class="nb">$1</span>');
import { startPadNav } from '../core/padnav';
import { Parade, preloadParade, sizeInfo, motionOf, MOTION_JA } from '../game/parade';
// 床の手ざわり（動き⑪ 2026-12-10）：[動き出しの速さの倍率, 止まるときの倍率]
const KICK_TAP = 0.6, KICK_FULL = 1.3, KICK_WIN = 0.25;   // けり出しの強さ（動き⑤）
const GROUND_DEF: [number, number] = [1, 1];
const GROUND: Record<string, [number, number]> = {
  mucus: [0.55, 1.35], villi: [0.7, 1.2], colon: [0.6, 1.3], clot: [0.55, 1.4],   // ねばる
  lens: [0.85, 0.4], alveolus: [0.9, 0.5], alvwall: [0.9, 0.5],                   // すべる
};

const W = window as unknown as Record<string, unknown>;
const errors: string[] = (W.__irErrors = []) as string[];
addEventListener('error', (e) => errors.push(String(e.message)));
addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)));
const Q = new URLSearchParams(location.search);
const store = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* 保存できなくても続ける */ } } };

async function main() {
  setValidZones(ZONES.map((z) => z.id));
  const canvas = document.getElementById('view') as HTMLCanvasElement;
  const device = detectDevice();
  const debugCam = Q.get('cam');
  const sim = Q.has('sim') ? Number(Q.get('sim')) : null;
  const { $ } = buildUI();
  await startI18n();
  ($('o-lang') as HTMLSelectElement).value = getLang();
  $('o-lang').addEventListener('change', (e) => { store.set('ir.lang', (e.target as HTMLSelectElement).value); location.reload(); });
  // 描画が止まったとき（端末のメモリ不足やタブの切り替えで、画面の描画の権利を失ったとき）：案内と、読み込み直すボタンを出す。進み具合は保存済み
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); const el = $('errline'); el.innerHTML = '描画が止まりました（端末の負担が大きかったようです）。進み具合は保存されています。 <button class="btn" id="b-reload">読み込み直す</button>'; el.classList.remove('hide'); ($('b-reload') as HTMLButtonElement).onclick = () => location.reload(); });
  const tipEl = $('load').querySelector('.tip') as HTMLElement, barEl = $('load').querySelector('i') as HTMLElement;
  // 読み込む区域の器官に合った豆知識を出す
  const TIPS = TIPS_BY[ZONES.find((z) => z.id === (Q.get('zone') ?? loadSave().zone ?? 'retina'))?.stage ?? 'eye'] ?? TIPS_BY.eye;
  // 待ち時間の小さな遊び「大きいのはどっち？」（日本語・英語とも。英語の大きさの文は loadquiz.ts に持つ）
  const lqBox = document.createElement('div'); lqBox.id = 'lq'; lqBox.className = 'hide'; $('load').appendChild(lqBox);
  const stopQuiz = !Q.has('noquiz') ? startLoadQuiz(lqBox, ZONES.find((z) => z.id === (Q.get('zone') ?? loadSave().zone ?? 'retina'))?.stage ?? 'eye') : () => {};
  // タイトルと読み込みの背景に、これから入る区域の主な住人の写真（図鑑の絵）を、暗くぼかして敷く
  { const ZB: Record<string, string> = { retina: 'rbc', lens: 'lens_fiber', photo: 'rod', cilia: 'cilium', mucus: 'goblet_cell', olfactory: 'olfactory_neuron', bronchiole: 'club_cell', alveolus: 'alveolus', alvwall: 'alveolus', villi: 'villus', colon: 'bacteroides', crypt: 'paneth_cell', valve: 'vein_valve', plaque: 'plaque', clot: 'fibrin', endo: 'purkinje_fiber', myo: 'cardiomyocyte', scar: 'collagen_scar', bbb: 'bbb', cortex: 'neuron', amyloid: 'amyloid_plaque' };
    const zid = Q.get('zone') ?? loadSave().zone ?? 'retina'; if (ZB[zid]) $('title').style.setProperty('--zbg', `url(/static/img/atlas/${ZB[zid]}.webp)`); }
  let tipI = Math.floor(Math.random() * TIPS.length); tipEl.textContent = TIPS[tipI];
  const tipTimer = setInterval(() => { tipI = (tipI + 1) % TIPS.length; tipEl.textContent = TIPS[tipI]; }, 5000);
  const progress = (p: number) => (barEl.style.width = `${p * 100}%`);
  const stat = (m: string) => { const el = $('load').querySelector('.st'); if (el) el.textContent = m; };
  if (device === 'quest') { $('l-vr').style.cssText = 'font-size:1.5em;border:1px solid var(--acc);padding:.5em 1em'; }
  ($('o-backend') as HTMLSelectElement).value = backendPrefFromURL();
  ($('o-post') as HTMLSelectElement).value = store.get('ir.post') ?? 'on';
  $('o-post').addEventListener('change', (e) => { store.set('ir.post', (e.target as HTMLSelectElement).value); location.reload(); });
  $('o-backend').addEventListener('change', (e) => { store.set('ir.backend', (e.target as HTMLSelectElement).value); location.reload(); });
  const introSel = $('o-intro') as HTMLSelectElement, ttsSel = $('o-tts') as HTMLSelectElement;
  introSel.value = store.get('ir.intro') ?? 'all'; if (store.get('ir.tts') === 'off') setVoice({ on: false }); ttsSel.value = voiceSettings.on ? 'on' : 'off';
  introSel.addEventListener('change', () => store.set('ir.intro', introSel.value)); ttsSel.addEventListener('change', () => store.set('ir.tts', ttsSel.value));
  // 設定画面（タイトルと一時停止から）
  const settingsUI = bindSettings($, () => {});
  // 見やすさ・酔いにくさ・電池の設定（字幕の大きさ・文字のくっきり・動きを控えめに・省電力）。この端末に保存する
  //   まだ自分で選んでいなければ、端末（OS）の「視差効果を減らす／動きを減らす」「コントラストを上げる」に合わせて始める（定期実行㉖）
  const osPref = (q: string) => { try { return matchMedia(q).matches; } catch { return false; } };
  const pick = (key: string, os: boolean) => { const v = store.get(key); return v === null || v === undefined ? os : v === '1'; };
  const view = { ts: store.get('ir.ts') ?? 'm', hc: pick('ir.hc', osPref('(prefers-contrast: more)')), calm: pick('ir.calm', osPref('(prefers-reduced-motion: reduce)')), saver: store.get('ir.saver') === '1' };
  const applyView = () => { document.body.classList.remove('ts-s', 'ts-m', 'ts-l'); document.body.classList.add('ts-' + view.ts); document.body.classList.toggle('hc', view.hc); document.body.classList.toggle('calm', view.calm); };
  applyView();
  for (const [id, k, key] of [['o-tsize', 'ts', 'ir.ts'], ['o-hc', 'hc', 'ir.hc'], ['o-calm', 'calm', 'ir.calm'], ['o-saver', 'saver', 'ir.saver']] as const) {
    const el = $(id) as HTMLSelectElement; el.value = typeof view[k] === 'boolean' ? (view[k] ? '1' : '0') : String(view[k]);
    el.onchange = () => { (view as Record<string, unknown>)[k] = k === 'ts' ? el.value : el.value === '1'; store.set(key, el.value); applyView(); };
  }
  $('rot-ok').onclick = () => document.body.classList.add('rot-ok');
  { const hp = $('o-haptic') as HTMLSelectElement; hp.value = store.get('ir.haptic') ?? '1'; setHaptics(hp.value === '1'); hp.onchange = () => { store.set('ir.haptic', hp.value); setHaptics(hp.value === '1'); }; }
  $('o-tutreset').onclick = () => { store.set('ir.tut', '0'); tut = 0; toast('操作の案内を、もう一度はじめから出します'); };
  $('o-diag').onclick = () => { const info = { ua: navigator.userAgent, screen: `${innerWidth}×${innerHeight}@${devicePixelRatio}`, irReady: W.__irReady, res: dyn?.scale, errors: errors.slice(-10), zone: ZONES[zi].id };
    void navigator.clipboard?.writeText(JSON.stringify(info, null, 1)).then(() => toast('端末の情報をコピーしました。報告に貼り付けてください'), () => toast('コピーできませんでした')); };
  // 操作の設定（視点の感度・上下の反転・浄化の押し方）。この端末に保存する
  const ctl = { look: Number(store.get('ir.look') ?? 1), inv: store.get('ir.inv') === '1', tog: store.get('ir.tog') === '1', aim: aimLevel(store.get('ir.aim')) };
  { const cr = $('credits'), close = () => { cr.classList.add('hide'); ($('l-credits') as HTMLElement).focus({ preventScroll: true }); };
    $('l-credits').onclick = (e) => { e.stopPropagation(); const b = cr.querySelector('.cbody') as HTMLElement; if (!b.childElementCount) b.innerHTML = creditsHTML(); cr.classList.remove('hide'); cr.scrollTop = 0; ($('c-close') as HTMLElement).focus({ preventScroll: true }); };
    $('c-close').onclick = close; cr.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }); }
  $('b-settings').onclick = (e) => { e.stopPropagation(); settingsUI.open(); };

  progress(0.1); stat('描画の準備をしています');
  // 区域のプログラムは、描画の準備と同時に取りに行く（待ち時間を重ねる）
  { const z0 = ZONES.find((z) => z.id === (Q.get('zone') ?? loadSave().zone ?? 'retina')) ?? ZONES[0]; void z0.load().catch(() => {}); }
  let info = await createRenderer(canvas, { pref: backendPrefFromURL() });
  const { renderer, isWebGPU, backendLabel } = info;
  const tier = pickTier(device, isWebGPU);
  const camera = new THREE.PerspectiveCamera(tuning.camera.fov, 1, 0.08, 700);
  const dprMax = Math.min(window.devicePixelRatio || 1, tier === 'pc-high' ? 1.5 : tier === 'compat' ? 1.25 : 1.5);
  fitRenderer(renderer, camera, dprMax);
  // モバイルは画素数が多いので、最初は控えめな解像度から始め、速さを見て上げ下げする
  // 描画解像度：前回この端末でちょうどよかった値から始める（毎回、重い所から下げ直さない）
  const dynKey = `ir.dyn.${tier}`, dynPrev = Number(store.get(dynKey) ?? 0);
  const dyn = Q.has('frames') || Q.has('sim') ? null : new DynamicResolution(renderer, 0.6, dprMax, dynPrev > 0 ? Math.min(dprMax, Math.max(0.6, dynPrev)) : tier === 'mobile-high' ? Math.min(1.1, dprMax) : dprMax);
  addEventListener('pagehide', () => { if (dyn) store.set(dynKey, dyn.scale.toFixed(2)); });
  W.__dyn = dyn;
  progress(0.3);
  // 区域：URL の ?zone= か、保存した続きから。区域ごとに別のファイルを後から読み込む
  const save = loadSave();
  let zi = ZONES.findIndex((z) => z.id === (Q.get('zone') ?? save.zone ?? 'retina')); if (zi < 0) zi = 0;
  // 入口：そのステージの最初の区域で、まだ治していなければ（網膜は一度着いたら省く）
  const firstOfStage = ZONES.findIndex((z) => z.stage === ZONES[zi].stage) === zi;
  const entrance = firstOfStage && !(save.done ?? []).includes(ZONES[zi].id) && !(zi === 0 && save.arrived) && !Q.has('h') && !Q.has('noentry') && !debugCam && sim === null;
  setLowModels(tier !== 'pc-high');   // 軽い模型（予算表の三角形の上限に収める）
  // 読み込みを並べて進める：主人公の模型・区域の環境音・最初の語りの声を、区域の組み立てと同時に取りに行く
  const diverP = Diver.load(tier === 'pc-high' || tier === 'mobile-high');
  const bedP = fetch(`/static/audio/${ZONES[zi].id}.m4a`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
  stat('区域を組み立てています');
  const stage = await (await ZONES[zi].load()).build(renderer, tier, { entrance });
  stat('潜行士の準備をしています');
  void preloadLine(stage.start.swimming && stage.meta.enter ? stage.meta.enter : stage.meta.arrive);
  // 同じステージ（器官）の区域の並び。区域を治しきると、この中の次へ進む
  const SZS = stageZones(ZONES[zi].stage), si = SZS.indexOf(ZONES[zi]);
  const M = stage.meta;
  ;(window as any).__ground = () => GROUND[M.id] ?? GROUND_DEF;
  progress(0.7);
  const diver = await diverP;
  stage.scene.add(diver.root);
  const diag = new Diagnosis(stage.health, stage.size as [number, number], stage.floorHeight, (x: number, z: number) => stage.causeAt(x, z), 1, stage.plugs, M.plugDiag); stage.scene.add(diag.group);
  // リアリティのしかけ（探照灯・接地の影・漂う粒。高画質では主光源の影も）。?real=off で切れる（見比べ用）
  const real = Q.get('real') === 'off' ? null : addRealism(stage, renderer, tier, { shadows: Q.get('shadows') !== '0' && (tier === 'pc-high' || tier === 'mobile-high' || Q.has('shadows')) });
  // 仕上げ（浅いピント・光のにじみ・色調）。?post=off で切れる
  // 映像の仕上げは設定で切れる（ir.post=off）。失敗したら自動で切って、そのまま描き続ける
  let post = Q.get('post') === 'off' || (store.get('ir.post') === 'off' && !Q.has('post')) ? null : createPost(renderer, stage.scene, camera, Q.get('post') === 'full' ? 'pc-high' : tier, { ao: Q.get('ao') !== '0' && (tier === 'pc-high' || Q.has('ao')) });
  const audio = new GameAudio(); audio.theme = ZONES[zi].stage; audio.speaking = isSpeaking; audio.sticky = (GROUND[M.id] ?? GROUND_DEF)[0] < 0.8; audio.slick = (GROUND[M.id] ?? GROUND_DEF)[1] < 0.8;   // ねばる床では足音に「ぬちゃ」を重ねる（動き⑪）
  audio.mono = store.get('ir.mono') === '1'; { const mo = $('o-mono') as HTMLSelectElement; mo.value = audio.mono ? '1' : '0'; mo.onchange = () => { store.set('ir.mono', mo.value); toast('次に読み込んだときから反映されます'); }; }
  audio.musicVol = Number(store.get('ir.mvol') ?? 1); audio.sfxVol = Number(store.get('ir.svol') ?? 1);
  for (const [id, k, key] of [['o-mvol', 'musicVol', 'ir.mvol'], ['o-svol', 'sfxVol', 'ir.svol']] as const) { const r = $(id) as HTMLInputElement; r.value = String(audio[k]); $(id + '-v').textContent = `×${audio[k].toFixed(2)}`;
    r.oninput = () => { audio[k] = Number(r.value); $(id + '-v').textContent = `×${audio[k].toFixed(2)}`; store.set(key, r.value); }; r.onchange = () => { if (k === 'sfxVol') audio.chime(); }; }
  // ボタンを押したときの小さな音（画面のボタンすべて）
  document.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest?.('button, .btn')) audio.click(); }, true);
  const input = new Input(canvas);
  input.gameActive = () => { try { return started && !paused && !finished; } catch { return false; } };   // 読み込み中（まだ状態の変数ができる前）に押されても落ちないように
  startPadNav({ active: () => { try { return started && !paused && !document.body.classList.contains('hubbing') && $('done').classList.contains('hide'); } catch { return false; } }, capturing: () => input.padCapturing });   // コントローラーでメニューを操作する
  input.sens = { mouse: tuning.camera.mouseSens, pad: tuning.camera.padSens, touch: tuning.camera.touchSens };
  input.lookMul = ctl.look; input.invertY = ctl.inv; input.fireToggle = ctl.tog;
  { const lk = $('o-look') as HTMLInputElement, iv = $('o-inv') as HTMLSelectElement, tg = $('o-tog') as HTMLSelectElement;
    lk.value = String(ctl.look); $('o-look-v').textContent = `×${ctl.look.toFixed(2)}`; iv.value = ctl.inv ? '1' : '0'; tg.value = ctl.tog ? '1' : '0';
    lk.oninput = () => { input.lookMul = Number(lk.value); $('o-look-v').textContent = `×${input.lookMul.toFixed(2)}`; store.set('ir.look', lk.value); };
    iv.onchange = () => { input.invertY = iv.value === '1'; store.set('ir.inv', iv.value); };
    tg.onchange = () => { input.fireToggle = tg.value === '1'; store.set('ir.tog', tg.value); }; }
  { // キーの割り当て
    input.binds = loadKeys(store.get('ir.keys')); const box = $('o-keys');
    let wait: Act | null = null;
    const draw = (note?: string) => { box.innerHTML = ACTS.map((a) => `<label>${ACT_JA[a]} <button type="button" class="kb${wait === a ? ' wait' : ''}" data-act="${a}" aria-label="${ACT_JA[a]}：いまは ${keyLabel(input.binds[a])}。押して変える">${wait === a ? 'キーを押してください…' : keyLabel(input.binds[a])}</button></label>`).join('') + `<div class="snote" aria-live="polite">${note ?? ''}</div>`; };
    const save = () => { store.set('ir.keys', JSON.stringify(input.binds)); refreshHints(); };
    const stop = () => { wait = null; input.capturing = false; removeEventListener('keydown', grab, true); };
    const grab = (e: KeyboardEvent) => { if (!wait) return; e.preventDefault(); e.stopPropagation(); const a = wait;
      if (e.code === 'Escape') { stop(); draw('変えずに戻しました'); } else if (RESERVED.has(e.code)) { draw(`${keyLabel(e.code)} は使えません（メニューの操作・移動に使うキーです）。ほかのキーを押してください`); return; }
      else { const sw = assign(input.binds, a, e.code); stop(); save(); draw(sw ? `${ACT_JA[a]} を ${keyLabel(e.code)} に。${ACT_JA[sw]} は ${keyLabel(input.binds[sw])} に入れ替えました` : `${ACT_JA[a]} を ${keyLabel(e.code)} にしました`); }
      (box.querySelector(`[data-act="${a}"]`) as HTMLElement | null)?.focus({ preventScroll: true }); };
    box.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest('button[data-act]') as HTMLElement | null; if (!b) return; if (wait) stop(); wait = b.dataset.act as Act; input.capturing = true; addEventListener('keydown', grab, true); draw(); (box.querySelector(`[data-act="${wait}"]`) as HTMLElement).focus({ preventScroll: true }); });
    $('o-keys-reset').onclick = () => { stop(); input.binds = { ...DEFAULT_KEYS }; save(); draw('元に戻しました'); };
    draw(); }
  { // コントローラーのボタンの割り当て（キーと同じく、選んでからボタンを押す。入れ替えあり）
    input.padBinds = loadPad(store.get('ir.pad')); const box = $('o-pad');
    let wait: PadAct | null = null, raf = 0, base: boolean[] = [], until = 0;
    const pressed = () => { const g = Array.from(navigator.getGamepads?.() ?? []).find((p) => p && p.connected); return g ? g.buttons.map((x) => x.pressed || x.value > 0.5) : null; };
    const draw = (note?: string) => { box.innerHTML = PAD_ACTS.map((a) => `<label>${PAD_ACT_JA[a]} <button type="button" class="kb${wait === a ? ' wait' : ''}" data-pact="${a}" aria-label="${PAD_ACT_JA[a]}：いまは ${padLabels(input.padBinds[a])}。押して変える">${wait === a ? 'ボタンを押してください…' : padLabels(input.padBinds[a])}</button></label>`).join('') + `<div class="snote" aria-live="polite">${note ?? ''}</div>`; };
    const save = () => { store.set('ir.pad', JSON.stringify(input.padBinds)); refreshHints(); };
    const stop = () => { wait = null; cancelAnimationFrame(raf); removeEventListener('keydown', esc, true); setTimeout(() => (input.padCapturing = false), 300); };
    const esc = (e: KeyboardEvent) => { if (e.code === 'Escape' && wait) { e.preventDefault(); e.stopPropagation(); stop(); draw('変えずに戻しました'); } };
    const watch = () => {
      if (!wait) return; const now = pressed();
      if (!now) { draw('コントローラーが見つかりません。つないで、どれかのボタンを1回押してから、もう一度選んでください'); stop(); return; }
      const b = now.findIndex((v, i) => v && !base[i]); base = base.map((v, i) => v && !!now[i]);
      if (b >= 0) { const a = wait; const sw = assignPad(input.padBinds, a, b); stop(); save(); draw(sw ? `${PAD_ACT_JA[a]} を ${padLabel(b)} に。${PAD_ACT_JA[sw]} は ${padLabels(input.padBinds[sw])} に入れ替えました` : `${PAD_ACT_JA[a]} を ${padLabel(b)} にしました`); (box.querySelector(`[data-pact="${a}"]`) as HTMLElement | null)?.focus({ preventScroll: true }); return; }
      if (performance.now() > until) { stop(); draw('時間切れです（10秒）。もう一度選んでください'); return; }
      raf = requestAnimationFrame(watch);
    };
    box.addEventListener('click', (e) => { const t = (e.target as HTMLElement).closest('button[data-pact]') as HTMLElement | null; if (!t) return; if (wait) stop();
      wait = t.dataset.pact as PadAct; input.padCapturing = true; base = pressed() ?? []; until = performance.now() + 10000; addEventListener('keydown', esc, true); draw(); (box.querySelector(`[data-pact="${wait}"]`) as HTMLElement).focus({ preventScroll: true }); raf = requestAnimationFrame(watch); });
    $('o-pad-reset').onclick = () => { stop(); input.padBinds = loadPad(null); save(); draw('元に戻しました'); };
    void DEFAULT_PAD; draw(); }
  { const am = $('o-aim') as HTMLSelectElement; am.value = String(ctl.aim); am.onchange = () => { ctl.aim = aimLevel(am.value); store.set('ir.aim', am.value); }; }
  { const st = $('o-stog') as HTMLSelectElement; st.value = store.get('ir.stog') ?? '0'; input.scanToggle = st.value === '1'; st.onchange = () => { input.scanToggle = st.value === '1'; store.set('ir.stog', st.value); }; }

  // 浄化ビーム（治療の光）。原色を避け、淡い白にわずかな青緑
  const noiseTex = new THREE.TextureLoader().load('/static/img/noise.webp'); noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
  const purify = new PurifyBeam(noiseTex); stage.scene.add(purify.group); const healfx = new HealFX(1); stage.scene.add(healfx.group); const bubbles = new Bubbles(1); stage.scene.add(bubbles.mesh); const weak = new WeakSpot(1, weakModeFor(ZONES[zi].stage)); stage.scene.add(weak.group);
  const carry = new Carry(stage.health, stage.size as [number, number], stage.start.pos, stage.plugs, stage.floorHeight, stage.collide ? (p: THREE.Vector3, r: number) => stage.collide!(p, r) : undefined); stage.scene.add(carry.group);   // くすりの泡を運ぶ（手ごたえ②）
  let walkTold = store.get('ir.walkTip') === '1', walkRunT = 0;
  let carryTold = store.get('ir.carry') === '1', carrySeen = store.get('ir.carry0') === '1';   // 治った瞬間の光の帯と粒
  const backlight = new BackLight(stage.scene);   // 輪郭を浮かせる逆光（カメラの向こう側から）
  const beamFrom = new THREE.Vector3(), beamTo = new THREE.Vector3();


  if (Q.has('h')) stage.health.setAll(Number(Q.get('h')));
  if (Q.has('heal')) { const [x, z, r] = Q.get('heal')!.split(',').map(Number); for (let i = 0; i < 40; i++) stage.health.heal(x, z, r, 0.1); }

  // ---- 状態 ----
  const [SX, SZ] = stage.size;
  const pos = stage.start.pos.clone(), vel = new THREE.Vector3();
  let yaw = stage.start.yaw, pitch = 0.22, facing = yaw, firstPerson = false, paused = false, started = false, finished = false, t = 0, walked = 0, moved = 0;   // moved：自分で動かした距離（操作の案内用。入口で沈むだけでは増えない）
  const known = new Set<string>((store.get('ir.known') ?? '').split(',').filter(Boolean));
  // 実績：治した区域と出会った住人から計算。新しく手に入れたら知らせる（ir.badges は知らせ済みの控え）
  const BADGES = makeBadges(ZONES.map((z) => ({ id: z.id, stage: z.stage })));
  const achState = () => ({ done: new Set(loadSave().done ?? []), known });
  const badgeHad = new Set((store.get('ir.badges') ?? '').split(',').filter(Boolean));
  if (store.get('ir.badges') === null) for (const b of BADGES) if (b.test(achState())) badgeHad.add(b.id);   // 実績の仕組みより前の保存：すでに満たしている分は知らせずに控えへ
  store.set('ir.badges', [...badgeHad].join(','));
  const checkBadges = () => { const nb = newBadges(BADGES, achState(), badgeHad); nb.forEach((b, i) => { badgeHad.add(b.id); setTimeout(() => { toast(`実績「${b.name}」を手に入れました（${b.desc}）`); audio.chime(); }, 900 + i * 2800); }); if (nb.length) store.set('ir.badges', [...badgeHad].join(',')); };
  const leadPrev = new THREE.Vector3(), leadVel = new THREE.Vector3(); let leadLat = 0, leadUp = 0, leadPrevY = 0;   // 動き⑯ カメラの先読み（左右・上下）
  const camCol = new THREE.Vector3(), camTarget = new THREE.Vector3(), camPos = new THREE.Vector3(), tmp = new THREE.Vector3(), dir = new THREE.Vector3(), hit = new THREE.Vector3(), focus = new THREE.Vector3();
  let moS = -1, mwS = -1, blT = 3, blOn = false, blTwice = false;   // 似顔絵の口の開き・横の広がり・まばたき（動き㉑）
  let gzT = 1.5, gzX = 0, gzY = 0, gazes = 0;   // 似顔絵の目線（動き㉑ 2026-12-10）
  let kickHold = 0, kickOn = false, swimTurnV = 0; let patientDone = false; let edgeT = 0; let swimming = stage.start.swimming, arrived = !stage.start.swimming; const swimVel = new THREE.Vector3(); let scanWas = false, diagT = 0;
  const F = tuning.feel; let hitStop = 0, shake = 0, rumbleT = 0, wasHitting = false, lastStep = -1;
  let winAmt = 0, winT = -1; const winP = new THREE.Vector3(), winL = new THREE.Vector3();   // 治しきったときの正面カメラ（キャラクター④）
  let idleCamT = 0, idleZ = 0;   // キャラクター① 立ち止まると寄るカメラ
  let focusAmt = 0; let focusOn = false; let scanT = 0; let curSpeed = 0; let shotReq = false; let glow = 0, gradeH = 0, lastFoot = -1, prefetched = false, rtT = 0, retT = 0, fovKick = 0, guideT = 0; const lookS = { x: 0, y: 0 }, guideP = new THREE.Vector3(), hitS = new THREE.Vector3(); let guideOn = false, hitSOk = false;
  const sbarI = $('sbar').querySelector('i') as HTMLElement, sbarS = $('sbar').querySelector('span') as HTMLElement; let sbarV = 0, sbarW = 0;
  const hud = new Hud(`${backendLabel} · ${TIER_LABEL[tier]} · ${DEVICE_LABEL[device]}`, () => dyn ? `解像度 ×${dyn.scale.toFixed(2)}` : '');
  $('pf').textContent = String(M.perception ?? tuning.flow.perceptionFactor); if (M.scaleNote) $('scalenote').textContent = M.scaleNote;

  // ---- 紹介カード ----
  const card = $('card'); let cardT = 0, cardDur = 0, cardCur: string | null = null, lastCard: string | null = null; const queue: { id: string; at: THREE.Vector3 | null }[] = [];
  // 体の住人のひとこと（キャラクター⑧）：閉塞点がほぐれると、その場所から住人の吹き出しがふわっと浮かび、元に戻った自分の仕事を話す（声は付けない＝オペレーターの声と重ねない）
  const rbub = document.createElement('div'); rbub.id = 'rbub'; rbub.setAttribute('aria-live', 'polite'); $('subs').parentElement!.appendChild(rbub);
  let rbT = 0, rbDelay = 0; const rbAt = new THREE.Vector3(), rbV = new THREE.Vector3();
  // 動き⑳（2026-12-09）：住人の絵（図鑑の3Dの絵）には顔が無く、助けを求めるときも、お祝いのときも同じ表情だった。
  //   絵の右下に小さな顔のしるしを重ねる：困る（八の字のまゆ・波の口・汗）／喜ぶ（にっこり目・笑う口）／大喜び（最後の閉塞点：大きな口・ほお・きらきら）
  const resFace = (k: 'sad' | 'joy' | 'big') => {
    const eyes = k === 'sad' ? '<path d="M6.8 10.8l3.4-1.8M17.2 10.8l-3.4-1.8" stroke="#5a3a1a" stroke-width="1.3" stroke-linecap="round"/><circle cx="9.2" cy="12.6" r="1.1" fill="#3a2614"/><circle cx="14.8" cy="12.6" r="1.1" fill="#3a2614"/>'
      : '<path d="M7.4 12.6q1.8-2.2 3.6 0M13 12.6q1.8-2.2 3.6 0" stroke="#3a2614" stroke-width="1.4" fill="none" stroke-linecap="round"/>';
    const mouth = k === 'sad' ? '<path d="M8.6 17.6q1.1-1 2.2 0t2.2 0t2.2 0" stroke="#3a2614" stroke-width="1.2" fill="none" stroke-linecap="round"/><path d="M19.2 6.2q1.6 2.4 0 3.4q-1.6-1 0-3.4z" fill="#8fd8ff"/>'
      : k === 'joy' ? '<path d="M8.4 15.6q3.6 3.8 7.2 0z" fill="#7a2f22"/>'
        : '<path d="M7.6 15q4.4 5.6 8.8 0z" fill="#7a2f22"/><circle cx="6.6" cy="15" r="1.4" fill="#ff9c8a" opacity=".7"/><circle cx="17.4" cy="15" r="1.4" fill="#ff9c8a" opacity=".7"/><path d="M20 3.6l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6z" fill="#fff4a8"/>';
    return `<i class="rf rf-${k}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12.5" r="9.5" fill="${k === 'sad' ? '#ffd9b8' : '#ffe7a8'}" stroke="#fff" stroke-width="1.2"/>${eyes}${mouth}</svg></i>`;
  };
  const resident = (i: number, n: number) => {
    const r = RESIDENTS[M.id]?.[Math.min(n, 2)], e = r && ATLAS.find((x) => x.id === r[0]); const pl = stage.plugs[i]; if (!r || !e || !pl) return;
    rbub.innerHTML = `<span class="avw"><span class="av"><img src="/static/img/atlas/${e.id}.webp" alt=""></span>${resFace(stage.plugs.every((q) => q.cleared) ? 'big' : 'joy')}</span><span class="tx"><b>${tr(e.ja)}</b><span>${nb(tr(r[1]))}</span></span>`;
    rbAt.set(pl.p.x, stage.floorHeight(pl.p.x, pl.p.z) + 1.6, pl.p.z); rbDelay = 0.9; rbT = 7.5; rbub.className = ''; rbub.dataset.ask = '';
    // 大きさくらべ（2026-12-05）：潜行士とならべた小さな図と倍率。大きすぎて仲間が来られない住人も、どれくらい大きいかがわかる
    void sizeInfo(e.id).then((si) => { if (!si || rbub.dataset.id !== e.id) return; rbub.querySelector('.tx')!.insertAdjacentHTML('beforeend', `<span class="sz">${si.svg}<i>${tr(si.word)}</i></span>`); });
    rbub.dataset.id = e.id; hideQuiz();
    audio.cheer(motionOf(e.id), zi);   // 住人のお祝いの音（動き方で音色、区域ごとに1音）
    // 住人の仲間が集まる（キャラクター⑬）。動き方は住人ごとに本物に合わせる。集まりきったら「いくつ集まった？」
    void parade.play(e.id, new THREE.Vector3(pl.p.x, 0, pl.p.z)).then((r) => { if (r && r.quiz && !finished) { quizFor = { id: e.id, n: r.n, kind: r.kind }; quizIn = r.n > 4 || r.n < 2 ? 3.8 : 4.4; parade.hold = true; } });
  };
  // キャラクター②（2026-12-08）：住人はお祝いのときにしか出てこなかった。閉塞点に初めて近づいたとき、その区域の住人が困った顔で助けを求める
  //   （目指す理由を、人物から伝える）。区域ごとに1回だけ
  let askDone = false;
  const residentAsk = (i: number) => {
    const r = RESIDENTS[M.id]?.[0], e = r && ATLAS.find((x) => x.id === r[0]); const pl = stage.plugs[i]; if (!r || !e || !pl || askDone) return false;
    askDone = true;
    rbub.innerHTML = `<span class="avw"><span class="av"><img src="/static/img/atlas/${e.id}.webp" alt=""></span>${resFace('sad')}</span><span class="tx"><b>${tr(e.ja)}</b><span>${nb(tr(`この${M.plugName}のせいで、仕事ができなくて困っているんだ。ほぐしてくれる？`))}</span></span>`;
    rbAt.set(pl.p.x, stage.floorHeight(pl.p.x, pl.p.z) + 1.6, pl.p.z); rbDelay = 0.3; rbT = 6.5; rbub.className = ''; rbub.dataset.id = e.id; rbub.dataset.ask = '1'; diver.point(pl.p.x, pl.p.z);
    return true;
  };
  // 数あてクイズ（2026-12-05）：集まった仲間の数を3つから選ぶ。数も選択肢の並びも毎回かわる。まちがえたらその答えを消して、正解まで数え直せる。
  //   正解すると図鑑にスタンプ（数えた住人）。マウス・タッチで選べる（キーボードなら 1・2・3）。
  const pq = document.createElement('div'); pq.id = 'pquiz'; pq.className = 'hide'; $('subs').parentElement!.appendChild(pq);
  const stamps = new Set<string>((store.get('ir.stamps') ?? '').split(',').filter(Boolean));
  let quizFor: { id: string; n: number; kind: ReturnType<typeof motionOf> } | null = null, quizIn = 0, quizOut = 0, quizUnlocked = false;
  function hideQuiz() { pq.className = 'hide'; quizUnlocked = false; quizFor = null; quizIn = 0; quizOut = 0; }
  function showQuiz() {
    const q = quizFor!; const near = [q.n - 2, q.n - 1, q.n + 1, q.n + 2].filter((v) => v >= 2).sort(() => Math.random() - 0.5).slice(0, 2);
    const ch = [q.n, ...near].sort(() => Math.random() - 0.5);   // 答えの位置は毎回かわる
    const kb = device === 'pc';
    pq.innerHTML = `<b>${tr('光っている仲間は、いくつ集まったかな？')}</b><div class="ch">${ch.map((v, i) => `<button class="btn" data-v="${v}">${kb ? `<kbd>${i + 1}</kbd>` : ''}${v}</button>`).join('')}</div><small class="msg"></small>`;
    pq.className = ''; void pq.offsetWidth; pq.className = 'on'; rbT = Math.min(rbT, 0.7);   // 住人の吹き出しは下げて、集まった仲間を見やすく
    if (input.locked) { input.quietUnlock = true; quizUnlocked = true; document.exitPointerLock?.(); }   // マウスの矢印を出して、選べるように（答えたら戻す）
    pq.querySelectorAll<HTMLButtonElement>('button').forEach((b) => (b.onclick = (ev) => { ev.stopPropagation(); answer(b); }));
  }
  function answer(b: HTMLButtonElement) {
    const q = quizFor; if (!q || b.disabled || quizOut) return; const msg = pq.querySelector('.msg') as HTMLElement;
    if (Number(b.dataset.v) !== q.n) { b.disabled = true; b.classList.add('no'); msg.textContent = tr('おしい！ もう一度、数えてみよう'); audio.click(); return; }
    b.classList.add('yes'); pq.querySelectorAll<HTMLButtonElement>('button').forEach((x) => (x.disabled = true));
    const fresh = !stamps.has(q.id); stamps.add(q.id); store.set('ir.stamps', [...stamps].join(','));
    msg.innerHTML = `${tr(`正解！ ${q.n}つ`)}　${tr(MOTION_JA[q.kind])}${fresh ? `<span class="st">${tr('図鑑にスタンプ')}</span>` : ''}`;
    audio.chime([1046.5, 1318.5, 1568], 0.08); buzz(30); parade.release(2.4); quizOut = 3;
    if (quizUnlocked) { quizUnlocked = false; if (!paused) canvas.requestPointerLock?.(); }   // 答えた操作のついでに、マウスの固定を戻す
  }
  addEventListener('keydown', (e) => { if (!quizFor || pq.className !== 'on' || paused || !/^Digit[1-3]$/.test(e.code)) return; const b = pq.querySelectorAll<HTMLButtonElement>('button')[Number(e.code.slice(5)) - 1]; if (b) answer(b); });
  const camFwd = new THREE.Vector3();
  const tickQuiz = (dt: number) => {
    if (quizIn > 0 && (quizIn -= dt) <= 0) showQuiz();
    if (quizOut > 0 && (quizOut -= dt) <= 0) hideQuiz();
    if (quizFor && !quizIn && !quizOut && !parade.active) hideQuiz();   // 答えないまま仲間が帰った
  };
  // 粘液の糸（動き⑪）：ねばる床で、足が床から離れるときに糸を引く
  const sticky = (GROUND[M.id] ?? GROUND_DEF)[0] < 0.8, strands = new Strands(); if (sticky) stage.scene.add(strands.group);
  const toeW = [new THREE.Vector3(), new THREE.Vector3()];
  const parade = new Parade((x, z) => stage.floorHeight(x, z)); stage.scene.add(parade.group); preloadParade((RESIDENTS[M.id] ?? []).map((r) => r[0]));
  const tickRes = (dt: number) => {
    if (rbT <= 0) return;
    const ask = rbub.dataset.ask === '1' ? 'ask ' : '';
    if (rbDelay > 0) { rbDelay -= dt; if (rbDelay <= 0) { void rbub.offsetWidth; rbub.className = ask + 'on'; } else return; }
    rbT -= dt; if (rbT <= 0) { rbub.className = ''; return; }
    if (rbT < 0.7) rbub.className = ask + 'on out';
    const w = innerWidth, h = innerHeight; rbV.copy(rbAt).project(camera);
    let x = (rbV.x * 0.5 + 0.5) * w, y = (0.5 - rbV.y * 0.5) * h - (7.5 - rbT) * 6;
    if (rbV.z > 1) { x = w / 2; y = h * 0.3; }   // カメラの後ろ：画面の上の方に
    const bw = rbub.offsetWidth / 2 + 12; x = Math.min(w - bw, Math.max(bw, x)); y = Math.min(h * 0.62, Math.max(h * (h < 500 ? 0.56 : 0.39), y));   // 左上の見出し・右上の患者の様子にかからない高さ（スマホ横向きは画面の中ほど）
    rbub.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
  };
  const subs = $('subs'); let subT = 0; const subTx = subs.querySelector('.stx') as HTMLElement;   // 字幕の本文（頭に話し手のしるし「オペレーター」）
  // 字幕：背の低い画面（横向きのスマホ）では2行ぶんしか出せないので、文の切れ目で区切り、順に切り替えて全文を見せる
  let subPages: string[] = [], subPageT = 0;
  const pageTime = (p: string) => Math.max(2.4, p.length * (/[\u3040-\u9fff]/u.test(p) ? 0.17 : 0.075));   // 英語は1文字が短い（1秒に 約13文字）   // 読み上げの速さ（1秒に 約6文字）に合わせる
  const paginate = (text: string): string[] => {
    const cs = getComputedStyle(subs), fs = parseFloat(cs.fontSize); let cap: number;
    if (matchMedia('(max-height: 520px)').matches) cap = Math.max(16, Math.floor(innerWidth * 0.5 / fs - 2) * 2);
    else {   // 大きい画面：字幕は画面の下端に3行まで（主人公に重ならないように）。幅は CSS と同じ計算
      const tu = Math.min(92, Math.max(64, Math.min(innerWidth, innerHeight) * 0.1));
      const w = document.body.classList.contains('tch') ? innerWidth - 14 - 4.4 * fs - (20 + tu * 2.2 + 30) : Math.min(innerWidth * 0.92, 62 * fs);
      cap = Math.max(24, Math.floor(w / fs - 1) * 3);
    }
    // 英語：1文字の幅がおよそ半分なので、入る文字数は約2倍。文は「. 」、長い文は「, 」で分ける（単語の途中では切らない）
    cap = Math.max(12, cap - 5);   // 1行目の頭は話し手のしるしの分だけ短い
    const en = getLang() === 'en'; if (en) cap = Math.floor(cap * 1.9);
    if (text.length <= cap) return [text];
    const SEN = en ? /(?<=[.!?])\s+/ : /(?<=。)/, CL = en ? /(?<=,)\s+/ : /(?<=、)/, J = en ? ' ' : '';
    // 「。」で文に分け、長い文は「、」でも分ける。入るだけ詰めて1枚にする
    const parts: string[] = []; for (const sen of text.split(SEN)) { if (sen.length <= cap) parts.push(sen); else for (const c of sen.split(CL)) { if (c.length <= cap) parts.push(c); else for (let i = 0; i < c.length; i += cap) parts.push(c.slice(i, i + cap)); } }
    const pages: string[] = []; let cur = ''; for (const q of parts) { if (cur && (cur + J + q).length > cap) { pages.push(cur); cur = q; } else cur += (cur ? J : '') + q; } if (cur) pages.push(cur);
    return pages;
  };
  const sayLog: string[] = [];
  // オペレーターの表情（キャラクター⑫）：知らせの中身で似顔絵の顔が変わる（joy：治った・回復した／worry：病のようす・塊に初めて当たった）
  let sayN = 0;
  // 動き⑳：surprise（驚き）を追加し、lv＝2 で強い表情（区域を治しきった喜び・病んだ区域に着いた心配）
  // 動き⑳（2026-12-10）：悲しみ。心配（worry）の語りのうち、傷んだ組織を話す文（止まった・途切れた・傷あと…）の字幕のページでは、
  //   悲しい顔（まぶたを伏せ、口の端を下げ、強い段階は涙）に変え、次のページで心配の顔に戻る
  const SAD_RE = /止ま|途切れ|傷|濁|たま|弱|苦し|ふさ|詰ま|こわれ|壊れ|枯|stopp|broken|scar|cloud|built up|weak|block|clog|damag/i;
  let subMood = '';
  const pageMood = (p: string) => (subMood === 'worry' && SAD_RE.test(p) ? 'sad' : subMood);
  const setPageMood = (p: string) => { const m = pageMood(p); if (subs.dataset.mood !== m) { subs.dataset.mood = m; subs.classList.remove('hop'); if (m) requestAnimationFrame(() => subs.classList.add('hop')); } };
  const say = (ja: string, dur = 6, voice = true, mood: '' | 'joy' | 'worry' | 'surprise' = '', lv = 1) => {
    subMood = mood; subs.dataset.mood = mood; subs.dataset.lv = String(lv);
    // キャラクター（2026-12-09）：区域の始まりの語りと、治った・回復したお祝い（joy）のときは、オペレーターの似顔絵を大きく出す（ふだんは字幕の小さな似顔絵だけで、顔が見えなかった）
    subs.classList.toggle('big', sayN++ === 0 || mood === 'joy');
    const text = tr(ja);   // 英語のときは字幕だけ訳す（声は日本語のまま＝持ち主の決定 2026-12-03）
    sayLog.push(text); if (sayLog.length > 30) sayLog.shift();
    subs.classList.add('on'); subPages = paginate(text);
    subs.dataset.mood = pageMood(subPages[0] ?? text);
    if (subPages.length > 1) { subTx.textContent = subPages[0]; subPageT = pageTime(subPages[0]); subT = Math.max(dur, subPages.reduce((a, p) => a + pageTime(p), 0) + 0.5); subPages.shift(); }
    else { subTx.textContent = text; subT = dur; subPages = []; }
    if (voice) speak(ja, ttsSel.value === 'on' && sim === null);   // 声は日本語の台本で（録音した声と合う）
    if (mood === '' || mood === 'joy') diver.nod(mood === 'joy' ? 1 : 0.6);   // オペレーターの言葉に、潜行士が小さくうなずく（動き⑱）
    subs.classList.remove('hop'); if (mood) requestAnimationFrame(() => subs.classList.add('hop'));   // 跳ねる・ふるえる動きを、せりふごとに始め直す
  };
  function showCard(id: string, at: THREE.Vector3 | null, replay = false) {
    const e = ATLAS.find((x) => x.id === id); const mode = introSel.value;
    if (!e) { known.add(id); return; }   // 台帳にまだない項目は出さない
    if (!replay) { known.add(id); store.set('ir.known', [...known].join(',')); audio.chime(); checkBadges(); }
    if (mode === 'off') return;
    card.querySelector('.n')!.textContent = e.ja; card.querySelector('.e')!.textContent = e.en;
    card.querySelector('.s')!.innerHTML = mode === 'name' ? '' : `${e.kind}　<b>${e.size}</b><span>　— ${e.compare}</span>`;
    card.querySelector('.d')!.textContent = mode === 'name' ? '' : e.intro;
    card.querySelector('.h')!.textContent = input.kind === 'touch' ? 'カードをタップで閉じる ／ 図鑑に登録しました' : input.kind === 'pad' ? 'Y：閉じる ／ 図鑑に登録しました' : 'E：閉じる　R：もう一度 ／ 図鑑に登録しました';
    card.classList.add('on'); cardCur = id; lastCard = id; cardT = 0; cardDur = mode === 'name' ? 3.5 : 8;
    if (mode === 'all') speak(`${e.ja}。${e.intro}`, ttsSel.value === 'on' && sim === null);
    if (at) { focus.copy(at); focusOn = true; } else focusOn = false;
  }
  let cardGap = 0;
  const hideCard = () => { card.classList.remove('on'); cardCur = null; cardGap = 6; focusOn = false; try { speechSynthesis.cancel(); } catch { /* 読み上げのない機器 */ } };
  card.addEventListener('click', hideCard);
  const enqueue = (id: string, at: THREE.Vector3 | null) => { if (!known.has(id) && !queue.some((q) => q.id === id) && cardCur !== id) queue.push({ id, at }); };

  // ---- UI の操作 ----
  const hints: Record<string, string> = {
    kbm: '',   // キーの割り当てから作る（kbmHint）
    pad: '',   // ボタンの割り当てから作る（padHint）
    touch: '左側：移動　右側をドラッグ：視点　上へ／下へ：泳ぐ　浄化ボタンを長押し（コントローラーはボタンを1回押すと使えます）',
  };
  const K = (a: Act) => keyLabel(input.binds[a]);
  const kbmHint = () => `${K('fwd')}${K('left')}${K('back')}${K('right')}：移動　${K('dash')}：走る　${K('up')}／${K('down')}：上へ／下へ泳ぐ　マウス：視点　左クリック長押し（${K('fire')}）：浄化　右クリック／${K('scan')}：スキャン　Tab：図鑑　${K('view')}：視点　Esc／${K('pause')}：一時停止`;
  const PB = (a: PadAct) => padLabels(input.padBinds[a]);
  const padHint = () => `左スティック：移動　${PB('up')}／${PB('down')}：上へ／下へ泳ぐ　右スティック：視点　${PB('fire')}：浄化　${PB('scan')}：スキャン　${PB('dash')}：速く　${PB('atlas')}：図鑑　${PB('pause')}：一時停止`;
  const refreshHints = () => { hints.pad = padHint(); hints.kbm = kbmHint(); TUT[0].kbm = `${K('fwd')} ${K('left')} ${K('back')} ${K('right')} で進んでみましょう`; TUT[2].kbm = `右クリック（または ${K('scan')}）でスキャン。病んでいる所がわかります`; if (input.kind === 'kbm') $('hint').textContent = hints.kbm; };
  const setKind = (k: string) => { $('hint').textContent = hints[k]; document.body.classList.toggle('tch', k === 'touch'); $('touch').classList.toggle('hide', k !== 'touch' || !started); $('reticle').classList.toggle('hide', !started); };
  input.onKind = setKind;
  input.onWalk = (on) => toast(on ? `ゆっくり歩く：オン（もう一度 ${K('walk')} で、ふだんの走りに戻ります）` : 'ゆっくり歩く：オフ');
  input.onStick = (on, ox, oy, dx, dy) => { const s = $('stick'); s.classList.toggle('hide', !on); if (on) { s.style.left = ox + 'px'; s.style.top = oy + 'px'; (s.firstElementChild as HTMLElement).style.transform = `translate(${dx}px,${dy}px)`; } };
  const hold = (id: string, set: (v: boolean) => void) => { const b = $(id); const on = (e: Event) => { e.preventDefault(); set(true); b.classList.add('on'); }; const off = () => { set(false); b.classList.remove('on'); };
    b.addEventListener('touchstart', on, { passive: false }); b.addEventListener('touchend', off); b.addEventListener('touchcancel', off); b.addEventListener('mousedown', on); b.addEventListener('mouseup', off); };
  hold('tb-fire', (v) => { input.touchFire = v; if (v) input.bump('fire'); }); { const b = $('tb-dash'); b.addEventListener('touchstart', (e) => { e.preventDefault(); input.touchDash = !input.touchDash; b.classList.toggle('on', input.touchDash); }, { passive: false }); } hold('tb-scan', (v) => { input.touchScan = v; if (v) input.bump('scan'); }); hold('tb-up', (v) => { input.touchUp = v; if (v) input.bump('up'); }); hold('tb-down', (v) => { input.touchDown = v; if (v) input.bump('down'); });
  // 一時停止の画面に「この区域の、本物との違い」（遊びやすさのために変えた所・作り事の所）を出す
  { const SM = simplify as unknown as Record<string, string[]> & { _speed: Record<string, string> }; const el = document.createElement('div'); el.className = 'simp'; el.innerHTML = `<b>この区域の、本物との違い</b>${[...(SM[ZONES[zi].id] ?? []), ...SM._all].map((x) => `<span>・${x}</span>`).join('')}${SM._speed[ZONES[zi].id] ? `<b style="margin-top:.5em">実際の速さ</b><span>・${SM._speed[ZONES[zi].id]}</span>` : ''}`; $('pause').insertBefore(el, $('p-hub')); }
  const setPause = (p: boolean) => { if (!started || finished) return; paused = p; $('pause').classList.toggle('hide', !p); audio.suspend(p); if (p) setTimeout(() => ($('p-resume') as HTMLButtonElement).focus({ preventScroll: true }), 0); else (document.activeElement as HTMLElement | null)?.blur?.(); if (p) document.exitPointerLock?.(); };
  const openAtlas = (o: boolean) => { if (o) { const g = $('atlas').querySelector('.grid') as HTMLElement; renderAtlas(g, known, openViewer, hasModel, stamps); g.insertAdjacentHTML('afterbegin', achieveHTML(BADGES, achState())); } $('atlas').classList.toggle('hide', !o); if (o) { paused = true; document.exitPointerLock?.(); } else if ($('pause').classList.contains('hide')) paused = false; };
  const full = () => { const d = document as Document & { webkitFullscreenElement?: Element }; const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
    if (document.fullscreenElement || d.webkitFullscreenElement) void document.exitFullscreen?.(); else (el.requestFullscreen?.() ?? el.webkitRequestFullscreen?.()); };
  input.onAction = (a) => {
    if (a === 'skip') hideCard(); if (a === 'replay' && lastCard && !cardCur) showCard(lastCard, null, true);
    if (a === 'atlas') openAtlas($('atlas').classList.contains('hide')); if (a === 'pause') setPause(!paused); if (a === 'escape' && !paused) setPause(true); if (a === 'view') firstPerson = !firstPerson;
  };
  $('p-settings').onclick = () => settingsUI.open();
  // 一時停止：操作の一覧・語りの履歴（聞き逃した案内を読み返せる）・写真
  const panel = $('p-panel'); const showPanel = (html: string) => { panel.innerHTML = html; panel.classList.toggle('hide', !html); };
  $('p-help').onclick = () => showPanel(`<b>操作の一覧</b>${Object.entries({ kbm: 'キーボード＋マウス', pad: 'コントローラー', touch: 'タッチ' }).map(([k, n]) => `<div><i>${n}</i>${hints[k]}</div>`).join('')}`);
  $('p-log').onclick = () => showPanel(`<b>語りの履歴（新しい順）</b>${sayLog.length ? [...sayLog].reverse().map((x) => `<div>${x}</div>`).join('') : '<div>まだありません</div>'}`);
  $('p-shot').onclick = () => { shotReq = true; setPause(false); };
  $('p-resume').onclick = () => setPause(false); $('p-atlas').onclick = () => openAtlas(true); $('a-close').onclick = () => openAtlas(false);
  $('p-full').onclick = full; $('b-full').onclick = full; $('b-atlas').onclick = () => openAtlas(true); $('b-pause').onclick = () => setPause(true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPause(true); });
  // 5分のあいだ何も操作がなければ、一時停止して描画を休ませる（電池と発熱のため）
  { let idle = 0; const reset = () => (idle = 0); for (const ev of ['pointerdown', 'keydown', 'touchstart', 'mousemove']) addEventListener(ev, reset, { passive: true });
    setInterval(() => { const pad = Array.from(navigator.getGamepads?.() ?? []).some((p) => p && (p.buttons.some((b) => b.pressed) || p.axes.some((a) => Math.abs(a) > 0.2))); if (pad) idle = 0; if ((idle += 5) >= 300 && started && !paused && !finished) { setPause(true); toast('しばらく操作がなかったので、一時停止しました'); } }, 5000); }

  // ---- 図鑑の3Dビューア ----
  const viewer = new AtlasViewer(renderer, canvas);
  const openViewer = (id: string) => { const e = ATLAS.find((x) => x.id === id)!; $('viewer').classList.remove('hide'); $('atlas').classList.add('hide'); input.blocked = true; document.body.classList.add('viewing');
    ($('viewer').querySelector('.vt b') as HTMLElement).textContent = e.ja; ($('viewer').querySelector('.vt span') as HTMLElement).textContent = `${e.en}　${e.size}（${e.compare}）`; void viewer.show(id).then(() => { if (viewer.note) ($('viewer').querySelector('.vt span') as HTMLElement).textContent += `　※${viewer.note}`; }); };
  $('v-close').onclick = () => { viewer.hide(); input.blocked = false; document.body.classList.remove('viewing'); $('viewer').classList.add('hide'); openAtlas(true); };
  // ---- 全身マップ（ハブ）----
  const hub = new HubView(renderer, canvas); let hubWasPaused = false;
  const hubEl = $('hubui'), orgEl = hubEl.querySelector('.org') as HTMLElement;
  // 灯先生の顔の窓（キャラクター⑯）：模型の顔はふだんの距離では小さいので、頭の横に大きな顔を出す。眠っている・ときどきまぶたが動く・目を覚ました、を
  //   模型と同じ時刻でまばたき・まぶたの動きまでそろえて見せる
  const akf = document.createElement('div'); akf.id = 'akf'; akf.innerHTML = `<span class="av">${AKARI_FACE_SVG}</span><span class="tx"><b>${tr('灯先生')}</b><small></small></span>`; hubEl.appendChild(akf);
  const AKF_TX: Record<string, string> = { sleep: '眠っています。脳を治すと、表情が戻ってきます', peek: 'ときどき、まぶたが動きます', awake: '目を覚ましました' };
  let akfSt = '';
  const tickFace = () => {
    const f = hub.face(); if (!f || !f.front) { akf.style.opacity = '0'; return; }
    if (f.st !== akfSt) { akfSt = f.st; akf.dataset.st = f.st; (akf.querySelector('small') as HTMLElement).textContent = tr(AKF_TX[f.st]); }
    akf.classList.toggle('bl', f.blink); akf.classList.toggle('pk', f.peek); akf.style.opacity = '1';
    const w = akf.offsetWidth, h = akf.offsetHeight, x = Math.min(innerWidth - w - 12, Math.max(12, f.x - w - 78)), y = Math.min(innerHeight - h - 90, Math.max(innerHeight * 0.2, f.y - h / 2));
    akf.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px)`;
    const lx = f.x - x - w, ly = f.y - y - h / 2; (akf.style as CSSStyleDeclaration).setProperty('--lw', `${Math.max(0, Math.hypot(lx, ly) - 8).toFixed(0)}px`); akf.style.setProperty('--la', `${Math.atan2(ly, lx).toFixed(3)}rad`);   // 顔への細い線
  };
  const openHub = async () => {
    hubWasPaused = paused; paused = true; input.blocked = true; document.exitPointerLock?.();
    document.body.classList.add('hubbing'); hubEl.classList.remove('hide'); orgEl.classList.add('hide'); $('done').classList.add('hide');
    const sv = loadSave();
    (hubEl.querySelector('.vit') as HTMLElement).innerHTML = vitals(sv).map((x) => `<div><b>${x.k}</b><span class="${x.ok ? 'ok' : ''}">${x.v}</span></div>`).join('') + '<small>数値はゲーム上の目安です</small>';
    { const sp = hubEl.querySelector('.hh span') as HTMLElement | null; const woke = stageProgress(sv.done, 'brain') >= 1;   // 灯先生のようす（キャラクター④）
      if (sp) sp.textContent = tr(woke ? '患者：灯（あかり）— ナノスーツの基礎理論を作った研究者。全身の器官が働きを取り戻し、目を覚ました。' : '患者：灯（あかり）— ナノスーツの基礎理論を作った研究者。全身の器官が、順に働きを失っている。'); }
    await hub.open(sv); hub.reset();
  };
  const closeHub = () => { hub.close(); hubEl.classList.add('hide'); document.body.classList.remove('hubbing'); input.blocked = false; paused = hubWasPaused && started; };
  hub.onPick = async (id) => {
    const j = await fetch('/static/data/hub.json').then((r) => r.json()); const o = organs(j.joints).find((x) => x.id === id)!; const sv = loadSave();
    hub.focus(id); orgEl.classList.remove('hide');
    orgEl.querySelector('h3')!.textContent = `${o.ja}（ステージ${o.stage}）`;
    (orgEl.querySelector('p') as HTMLElement).textContent = o.ready ? o.note : `${o.note}。（これから作るステージです）`;
    const zl = orgEl.querySelector('.zl') as HTMLElement;
    zl.innerHTML = o.ready ? stageZones(o.id).map((z) => `<button class="btn ${sv.done?.includes(z.id) ? 'done' : ''}" data-z="${z.id}">${z.name}</button>`).join('') : '';
    zl.querySelectorAll<HTMLButtonElement>('[data-z]').forEach((b) => (b.onclick = () => {
      const zid = b.dataset.z!;
      if (zid === M.id && !finished) { closeHub(); if (!started) begin(); return; }
      location.href = `${location.pathname}?zone=${zid}${zid === 'retina' ? '&noentry' : ''}`;
    }));
  };
  W.__hubPick = hub.onPick; W.__hubView = hub;
  $('h-close').onclick = () => { closeHub(); if (finished) $('done').classList.remove('hide'); };
  $('b-hub').onclick = () => void openHub(); $('p-hub').onclick = () => { $('pause').classList.add('hide'); void openHub(); }; $('b-dhub').onclick = () => void openHub();
  // ---- 進み具合の書き出し・読み込み（短い文字列）----
  const codeEl = $('o-code') as HTMLTextAreaElement, msgEl = $('o-msg');
  $('o-export').onclick = () => {
    // 設定（声・速さ・視点の感度・字幕の大きさ・動きを控えめに など）も一緒に書き出す。別の端末で設定をやり直さなくてよい
    const PREF = ['ir.lang', 'ir.pad', 'ir.voice', 'ir.tts', 'ir.look', 'ir.inv', 'ir.tog', 'ir.stog', 'ir.aim', 'ir.keys', 'ir.ts', 'ir.hc', 'ir.calm', 'ir.saver', 'ir.mvol', 'ir.svol', 'ir.mono', 'ir.haptic', 'ir.tut', 'ir.post'];
    const p: Record<string, string> = {}; for (const k of PREF) { const v = store.get(k); if (v !== null) p[k] = v; }
    const data = { s: loadSave(), k: [...known], i: store.get('ir.intro') ?? 'all', p };
    const code = 'IR1.' + btoa(unescape(encodeURIComponent(JSON.stringify(data)))).replace(/=+$/, '');
    codeEl.value = code; codeEl.select(); void navigator.clipboard?.writeText(code).then(() => (msgEl.textContent = 'コピーしました。別の端末の「読み込む」に貼り付けてください。'), () => (msgEl.textContent = '文字列を選んでコピーしてください。'));
  };
  $('o-import').onclick = () => {
    try {
      const c = codeEl.value.trim(); if (!c.startsWith('IR1.')) throw new Error('形式');
      const data = JSON.parse(decodeURIComponent(escape(atob(c.slice(4))))) as { s: object; k: string[]; i?: string; p?: Record<string, string> };
      if (typeof data !== 'object' || !data.s || !Array.isArray(data.k)) throw new Error('中身');
      if (!confirm(tr('いまの進み具合を、読み込んだ内容で置き換えますか？'))) return;
      localStorage.setItem('ir.save', JSON.stringify(data.s)); store.set('ir.known', data.k.filter((x) => typeof x === 'string').join(',')); if (data.i) store.set('ir.intro', data.i); if (data.p && typeof data.p === 'object') for (const [k, v] of Object.entries(data.p)) if (/^ir\.[a-z]+$/.test(k) && typeof v === 'string' && v.length < 400) store.set(k, v);
      location.href = location.pathname;
    } catch { msgEl.textContent = '読み込めませんでした。書き出した文字列を、そのまま貼り付けてください。'; }
  };
  // ---- 患者の視界 ----
  const pImg0 = $('patient').querySelector('img') as HTMLImageElement;
  pImg0.onerror = () => { if (pImg0.src.endsWith('.webp')) pImg0.src = pImg0.src.replace(/\.webp$/, '.jpg'); };   // WebP が読めなければ JPEG に
  // 器官ごとに、患者の目に映るものを変える（同じ病室の、花・カーテン・食事の盆・足もとの布団・点滴）。脳は、目覚めて最初に見る窓
  { const pv = ({ smell: 'smell', breath: 'breath', comfort: 'comfort', circulation: 'circulation', rhythm: 'rhythm' } as Record<string, string>)[M.patient ?? '']; if (pv) pImg0.src = `/static/img/patient_${pv}.webp`; }
  const pImg = pImg0, pSpot = $('patient').querySelector('.spot') as HTMLElement;
  // におい（鼻のステージ）：部屋の景色の色と、ただよう香りの帯で見せる。病のあいだは灰色で、香りの帯がない
  const breathP = M.patient === 'breath', comfortP = M.patient === 'comfort', circP = M.patient === 'circulation', rhyP = M.patient === 'rhythm', conP = M.patient === 'conscious';
  const smell = M.patient === 'smell', wc = $('patient').querySelector('.wisps') as HTMLCanvasElement, wx = wc.getContext('2d')!;
  { const ft = wx.fillText.bind(wx); wx.fillText = (t: string, x: number, y: number, mw?: number) => (mw === undefined ? ft(tr(t), x, y) : ft(tr(t), x, y, mw)); }   // 患者の様子は絵として描くので、英語のときはここで訳す
  if (smell) $('patient').querySelector('.cap')!.textContent = '患者の感じる におい';
  if (breathP) $('patient').querySelector('.cap')!.textContent = '患者の呼吸';
  if (comfortP) $('patient').querySelector('.cap')!.textContent = '患者のおなかの調子';
  if (circP) $('patient').querySelector('.cap')!.textContent = '患者の足の血のめぐり';
  if (rhyP) $('patient').querySelector('.cap')!.textContent = '患者の心電図';
  if (conP) $('patient').querySelector('.cap')!.textContent = '患者の脳波と反応';
  let wispM = 0;
  const drawWisps = (time: number) => {
    if (conP) {
      // 脳波（目安）：病のあいだは、ゆっくり大きな波がまばらに続く。治るほど、細かく速い波がそろい、呼びかけへの反応が戻る
      const w = (wc.width = wc.clientWidth || 300), h = (wc.height = wc.clientHeight || 170); wx.clearRect(0, 0, w, h);
      wx.fillStyle = 'rgba(8,10,20,.6)'; wx.fillRect(0, 0, w, h);
      const sec = 3, base = h * 0.58, k = wispM;
      wx.beginPath(); for (let x = 0; x <= w; x += 2) { const tt = time - (w - x) / w * sec;
        const slow = Math.sin(tt * 2 * Math.PI * 1.5) * 0.6 + Math.sin(tt * 2 * Math.PI * 0.8 + 1) * 0.4;
        const fast = Math.sin(tt * 2 * Math.PI * 10) * 0.45 + Math.sin(tt * 2 * Math.PI * 17 + 2) * 0.18 + Math.sin(tt * 2 * Math.PI * 6.5) * 0.12;
        const y = base - ((1 - k) * slow * 0.9 + k * fast * 0.55) * h * 0.22; if (x === 0) wx.moveTo(x, y); else wx.lineTo(x, y); }
      wx.strokeStyle = 'rgba(170,190,255,.95)'; wx.lineWidth = Math.max(1.4, h * 0.012); wx.shadowBlur = h * 0.05; wx.shadowColor = 'rgba(170,190,255,.8)'; wx.stroke(); wx.shadowBlur = 0;
      wx.fillStyle = 'rgba(230,236,255,.92)'; wx.font = `${Math.round(h * 0.11)}px IRJP, sans-serif`;
      wx.fillText(`呼びかけへの反応：${k > 0.95 ? 'はっきり' : k > 0.6 ? '目が動く' : k > 0.25 ? 'かすかに' : 'ない'}`, w * 0.05, h * 0.18);
      return;
    }
    if (rhyP) {
      // 心電図：病のあいだは、拍の間隔がばらばらで、ところどころ幅の広い余計な拍（期外収縮）が混じる。治るほど、P波・QRS・T波のそろった規則正しい波になる
      const w = (wc.width = wc.clientWidth || 300), h = (wc.height = wc.clientHeight || 170); wx.clearRect(0, 0, w, h);
      wx.fillStyle = 'rgba(6,16,12,.6)'; wx.fillRect(0, 0, w, h);
      wx.strokeStyle = 'rgba(80,160,120,.18)'; wx.lineWidth = 1; for (let gx = 0; gx < w; gx += h / 8) { wx.beginPath(); wx.moveTo(gx, 0); wx.lineTo(gx, h); wx.stroke(); } for (let gy = 0; gy < h; gy += h / 8) { wx.beginPath(); wx.moveTo(0, gy); wx.lineTo(w, gy); wx.stroke(); }
      const rate = Math.round(112 - 40 * wispM), sec = 4, base = h * 0.62;
      // 拍の時刻：規則正しい間隔に、病の度合いだけ揺らぎと余計な拍を足す（決まった乱数で、毎コマ同じ形）
      const rnd = (i: number) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
      const iv = 60 / rate, k = 1 - wispM, beats: { t: number; pvc: boolean }[] = [];
      let bt = Math.floor((time - sec) / iv) - 1; for (let n = 0; n < Math.ceil(sec / iv) + 3; n++, bt++) { const t0 = bt * iv + (rnd(bt) - 0.5) * iv * 0.5 * k; const pvc = k > 0.2 && rnd(bt * 3.1) < 0.25 * k; beats.push({ t: pvc ? t0 - iv * 0.35 : t0, pvc }); }
      const g = (x: number, c: number, s: number) => Math.exp(-(((x - c) / s) ** 2));
      const v = (tt: number) => { let y = 0; for (const b of beats) { const d = tt - b.t; if (d < -0.3 || d > 0.6) continue;
        y += b.pvc ? -0.35 * g(d, 0, 0.05) + 1.0 * g(d, 0.06, 0.06) - 0.4 * g(d, 0.25, 0.09) : 0.12 * g(d, -0.16, 0.035) - 0.12 * g(d, -0.02, 0.01) + 1.0 * g(d, 0, 0.012) - 0.22 * g(d, 0.025, 0.012) + 0.25 * g(d, 0.28, 0.06); } return y; };
      wx.beginPath(); for (let x = 0; x <= w; x += 2) { const tt = time - (w - x) / w * sec; const y = base - v(tt) * h * 0.42; if (x === 0) wx.moveTo(x, y); else wx.lineTo(x, y); }
      wx.strokeStyle = 'rgba(120,255,170,.95)'; wx.lineWidth = Math.max(1.5, h * 0.016); wx.shadowBlur = h * 0.05; wx.shadowColor = 'rgba(120,255,170,.8)'; wx.stroke(); wx.shadowBlur = 0;
      wx.fillStyle = 'rgba(220,255,235,.92)'; wx.font = `${Math.round(h * 0.11)}px IRJP, sans-serif`; wx.fillText(`心拍 ${rate}回/分　${wispM > 0.95 ? 'リズム 正常' : wispM > 0.4 ? 'リズム 少し乱れ' : 'リズム 乱れ'}`, w * 0.05, h * 0.18); wx.font = `${Math.round(h * 0.08)}px IRJP, sans-serif`; wx.fillText('正常の目安 60〜100回/分', w * 0.05, h * 0.95);
      return;
    }
    if (circP) {
      // 足の血のめぐり：足先の温かさ（冷たい青 → 温かい橙）と、足首の脈（弱い → はっきり）
      const w = (wc.width = wc.clientWidth || 300), h = (wc.height = wc.clientHeight || 170); wx.clearRect(0, 0, w, h);
      const g = wx.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(110,160,255,.55)'); g.addColorStop(1, 'rgba(255,170,110,.55)');
      wx.fillStyle = 'rgba(10,14,16,.55)'; wx.fillRect(w * 0.05, h * 0.1, w * 0.9, h * 0.32); wx.fillStyle = 'rgba(240,245,245,.92)'; wx.font = `${Math.round(h * 0.1)}px IRJP, sans-serif`; wx.fillText('足先のあたたかさ', w * 0.08, h * 0.22);
      wx.fillStyle = g; wx.fillRect(w * 0.08, h * 0.27, w * 0.84, h * 0.07); wx.fillStyle = '#fff'; wx.fillRect(w * (0.08 + 0.84 * (0.15 + 0.8 * wispM)) - 2, h * 0.25, 4, h * 0.11);
      wx.beginPath(); for (let x = 0; x <= w; x += 3) { const tt = time * 1.2 - (w - x) / w * 5; const ph = ((tt % 1) + 1) % 1; const y = h * 0.78 - (ph < 0.15 ? Math.sin(ph / 0.15 * Math.PI) : 0) * h * (0.06 + 0.2 * wispM); if (x === 0) wx.moveTo(x, y); else wx.lineTo(x, y); }
      wx.strokeStyle = 'rgba(255,140,140,.9)'; wx.lineWidth = Math.max(2, h * 0.02); wx.stroke(); wx.fillStyle = 'rgba(240,245,245,.9)'; wx.fillText('足首の脈', w * 0.08, h * 0.58);
      return;
    }
    if (comfortP) {
      // おなかの調子：痛みの目盛りが下がり、食欲の目盛りが上がる
      const w = (wc.width = wc.clientWidth || 300), h = (wc.height = wc.clientHeight || 170); wx.clearRect(0, 0, w, h);
      const bars: [string, number, string][] = [['おなかの痛み', 0.85 - 0.75 * wispM, '255,150,120'], ['食欲', 0.15 + 0.8 * wispM, '150,235,180']];
      bars.forEach(([lab, val, col], i) => { const y = h * (0.3 + i * 0.32); wx.fillStyle = 'rgba(10,14,16,.55)'; wx.fillRect(w * 0.05, y - h * 0.13, w * 0.9, h * 0.26);
        wx.fillStyle = 'rgba(240,245,245,.92)'; wx.font = `${Math.round(h * 0.1)}px IRJP, sans-serif`; wx.fillText(lab, w * 0.08, y - h * 0.01);
        wx.fillStyle = 'rgba(255,255,255,.15)'; wx.fillRect(w * 0.08, y + h * 0.03, w * 0.84, h * 0.06); wx.fillStyle = `rgba(${col},.95)`; wx.fillRect(w * 0.08, y + h * 0.03, w * 0.84 * val, h * 0.06); });
      return;
    }
    if (breathP) {
      // 呼吸の波形：病の間は浅く速い。治るほど深くゆっくり（1分あたり 約22回 → 約15回）
      const w = (wc.width = wc.clientWidth || 300), h = (wc.height = wc.clientHeight || 170); wx.clearRect(0, 0, w, h);
      const rate = 22 - 7 * wispM, amp = 0.12 + 0.26 * wispM;
      wx.beginPath(); for (let x = 0; x <= w; x += 3) { const tt = time - (w - x) / w * 8; const y = h * 0.62 - Math.sin(tt * rate / 60 * Math.PI * 2) * h * amp; if (x === 0) wx.moveTo(x, y); else wx.lineTo(x, y); }
      wx.strokeStyle = `rgba(150,235,220,${(0.5 + 0.5 * wispM).toFixed(2)})`; wx.lineWidth = Math.max(2, h * 0.025); wx.shadowBlur = h * 0.05; wx.shadowColor = 'rgba(150,235,220,.8)'; wx.stroke();
      wx.fillStyle = 'rgba(230,250,245,.9)'; wx.font = `${Math.round(h * 0.11)}px IRJP, sans-serif`; wx.fillText(`呼吸 ${Math.round(rate)}回/分　酸素 ${Math.round(91 + 7 * wispM)}%`, w * 0.05, h * 0.2); wx.font = `${Math.round(h * 0.08)}px IRJP, sans-serif`; wx.fillText('正常の目安 呼吸 12〜20回/分・酸素 96〜99%', w * 0.05, h * 0.95);
      return;
    }
    if (!smell) return; const w = (wc.width = wc.clientWidth || 300), h = (wc.height = wc.clientHeight || 170); wx.clearRect(0, 0, w, h);
    const cols = ['255,190,120', '255,150,170', '190,230,140', '255,225,150'];
    for (let i = 0; i < 7; i++) {
      wx.beginPath(); const y0 = h * (0.25 + i * 0.09);
      for (let x = 0; x <= w; x += 6) { const y = y0 + Math.sin(x * 0.02 + time * (0.6 + i * 0.1) + i) * h * 0.06 + Math.sin(x * 0.007 - time * 0.4) * h * 0.04; if (x === 0) wx.moveTo(x, y); else wx.lineTo(x, y); }
      wx.strokeStyle = `rgba(${cols[i % 4]},${(0.5 * wispM).toFixed(3)})`; wx.lineWidth = h * (0.02 + 0.015 * Math.sin(time + i)); wx.shadowBlur = h * 0.06; wx.shadowColor = `rgba(${cols[i % 4]},${wispM.toFixed(2)})`; wx.stroke();
    }
  };
  function patientView(m: number) {
    if (conP) { wispM = m; pImg.style.filter = `brightness(${(0.45 + 0.55 * m).toFixed(2)}) blur(${((1 - m) * 6).toFixed(1)}px)`; return; }
    if (rhyP) { wispM = m; pImg.style.filter = `brightness(${(0.55 + 0.45 * m).toFixed(2)}) saturate(${(0.5 + 0.5 * m).toFixed(2)})`; return; }
    if (circP) { wispM = m; pImg.style.filter = `brightness(${(0.55 + 0.45 * m).toFixed(2)}) saturate(${(0.45 + 0.55 * m).toFixed(2)})`; return; }
    if (comfortP) { wispM = m; pImg.style.filter = `brightness(${(0.55 + 0.45 * m).toFixed(2)}) saturate(${(0.45 + 0.55 * m).toFixed(2)})`; return; }
    if (breathP) { wispM = m; pImg.style.filter = `brightness(${(0.55 + 0.45 * m).toFixed(2)}) saturate(${(0.5 + 0.5 * m).toFixed(2)})`; return; }
    if (smell) { wispM = m; pImg.style.filter = `grayscale(${(1 - m).toFixed(2)}) brightness(${(0.6 + 0.4 * m).toFixed(2)})`; return; }
    if ($('patient').classList.contains('waking')) return;
    const k = 1 - m;
    pImg.style.filter = `blur(${(k * 0.9).toFixed(2)}em) brightness(${(0.4 + 0.6 * m).toFixed(2)}) saturate(${(0.35 + 0.65 * m).toFixed(2)}) contrast(${(0.75 + 0.25 * m).toFixed(2)})`;
    pSpot.style.background = `radial-gradient(ellipse 38% 42% at 46% 52%, rgba(20,16,14,${(0.85 * k).toFixed(2)}) 0%, rgba(20,16,14,0) 100%), radial-gradient(ellipse 22% 26% at 72% 36%, rgba(20,16,14,${(0.6 * k).toFixed(2)}) 0%, rgba(20,16,14,0) 100%)`;
  }

  // ---- スキャン診断の表示（病巣の札と、左の一覧）----
  const tags = Array.from($('tags').children) as HTMLElement[], dxEl = $('dx'), dxList = dxEl.querySelector('.l') as HTMLElement; let dxKey = '';
  const pv = new THREE.Vector3();
  function showDiag() {
    const on = diag.show > 0.05 && started;
    dxEl.classList.toggle('hide', !on); dxEl.style.opacity = String(Math.min(1, diag.show * 1.5));
    if (on) {
      const fl = stage.flowing();
      const key = diag.findings.map((f) => `${f.short}${Math.round(f.health * 20)}${Math.round(f.dist / 5)}`).join('|') + Math.round(fl * 20);
      if (key !== dxKey) { dxKey = key;
        dxList.innerHTML = (diag.findings.length ? diag.findings.map((f, i, all) => `<div><b>病巣${i + 1}</b>　${f.short}　${f.health < 0 ? '' : `健康度 ${Math.round(f.health * 100)}%・`}${Math.round(f.dist)}µm${i > 0 && all[i - 1].cause === f.cause ? '' : `<small>${f.cause}</small>`}</div>`).join('') : '<div>この近くに大きな病巣はありません</div>')
          + `<div><small>区域の回復 ${Math.round(fl * 100)}%　／　主な原因：${M.causeMain}</small></div>`; }
      // 同じ説明は最初の病巣だけに書く（上）。枠は左上の表示（知覚加速・実際の時間…）の下から、字幕の上までに収める（MacBook の確認で両方に重なっていた）
      { const hb = $('hud').getBoundingClientRect(), top = Math.round(hb.bottom + 10); dxEl.style.top = `${top}px`;
        const sr = subs.classList.contains('on') ? subs.getBoundingClientRect() : null, bottom = sr && sr.height > 0 && sr.top > innerHeight * 0.5 ? sr.top - 10 : innerHeight - 16;
        dxEl.style.maxHeight = `${Math.max(80, Math.round(bottom - top))}px`; }
    }
    for (let i = 0; i < 3; i++) {
      const f = diag.findings[i], el = tags[i];
      if (!f || !on) { el.style.opacity = '0'; continue; }
      pv.set(f.x, f.y + 6, f.z).project(camera);
      if (pv.z > 1 || Math.abs(pv.x) > 1.1 || Math.abs(pv.y) > 1.1) { el.style.opacity = '0'; continue; }
      el.style.left = `${Math.min(0.9, Math.max(0.1, pv.x * 0.5 + 0.5)) * innerWidth}px`; el.style.top = `${Math.min(0.85, Math.max(0.3, -pv.y * 0.5 + 0.5)) * innerHeight}px`; el.style.opacity = String(diag.show);
      el.innerHTML = `<b>病巣${i + 1}</b><span> ${f.short}　</span> ${Math.round(f.dist)}µm`;
    }
    // 病巣の札どうし・札と診断の枠が重ならないよう、あとの札を下（それでも重なれば枠の右）へずらす（MacBook の確認で重なっていた）
    if (on) { const placed: DOMRect[] = [], dxR = dxEl.getBoundingClientRect();
      for (let i = 0; i < 3; i++) { const el = tags[i]; if (el.style.opacity === '0') continue;
        for (let k = 0; k < 4; k++) { const r = el.getBoundingClientRect(); const hitR = (q: DOMRect) => r.left < q.right + 6 && r.right > q.left - 6 && r.top < q.bottom + 4 && r.bottom > q.top - 4;
          if (hitR(dxR)) { el.style.left = `${Math.round(dxR.right + 12 + r.width / 2 - (r.left + r.width / 2 - parseFloat(el.style.left)))}px`; continue; }
          const o = placed.find(hitR); if (!o) break; el.style.top = `${Math.round(parseFloat(el.style.top) + (o.bottom - r.top) + 6)}px`; }
        placed.push(el.getBoundingClientRect()); } }
  }

  // ---- 操作の案内（初めての人向け）----
  const TUT: Record<'kbm' | 'pad' | 'touch', string>[] = [
    { kbm: 'W A S D で進んでみましょう', pad: '左スティックで進んでみましょう', touch: '画面の左側に触れて、指を動かすと進めます' },
    { kbm: 'マウスを動かすと、まわりを見回せます', pad: '右スティックで、まわりを見回せます', touch: '画面の右側をドラッグすると、まわりを見回せます' },
    { kbm: '右クリック（または Q）でスキャン。病んでいる所がわかります', pad: 'LT でスキャン。病んでいる所がわかります', touch: '「スキャン」を押すと、病んでいる所がわかります' },
    { kbm: '左クリックを押し続けると、浄化の光で治せます', pad: 'RT を押し続けると、浄化の光で治せます', touch: '「浄化」を押し続けると、光で治せます' },
  ];
  refreshHints();   // 案内の文をキーの割り当てに合わせる
  // 画面の安全な範囲（iPhone の切り欠き・角の丸み）の幅を、CSS の env() から読む。向きが変わったら読み直す
  const safe = { l: 0, r: 0, t: 0, b: 0 }; { const pr = document.createElement('div'); pr.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'; document.body.appendChild(pr);
    const rd = () => { const cs = getComputedStyle(pr); safe.t = parseFloat(cs.paddingTop) || 0; safe.r = parseFloat(cs.paddingRight) || 0; safe.b = parseFloat(cs.paddingBottom) || 0; safe.l = parseFloat(cs.paddingLeft) || 0; }; rd(); addEventListener('resize', rd); }
  let tut = Number(store.get('ir.tut') ?? 0), tutT = 0, firedT = 0, lookMoved = 0;
  // ---- 1コマぶんの更新 ----
  function demoInput(time: number) {   // 自動操作（確認用の決まった経路）
    const cyc = time % 11; input.moveX = 0; input.moveY = cyc < 2.6 ? 1 : 0; input.fire = cyc >= 2.9 && cyc < 10.6; input.scan = time > 4.2 && time < 5.4; input.dash = false; input.swimUp = false; input.swimDown = false;
    const way = [[-40, -4], [-22, 6], [-6, 16], [14, 22], [32, 24]]; const w = way[Math.min(way.length - 1, Math.floor(time / 11))];
    const want = Math.atan2(w[0] - pos.x, w[1] - pos.z); let d = want - yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); yaw += d * 0.08; pitch += (0.34 - pitch) * 0.1;
  }
  function step(dt: number) {
    t += dt;
    const force = W.__force as { x: number; y: number; up?: boolean; down?: boolean; pitch?: number; yaw?: number; scan?: boolean; fire?: boolean; dash?: boolean } | undefined;   // 確認用：入力を固定して1コマずつ進める
    const look = force ? (input.moveX = force.x, input.moveY = force.y, input.fire = !!force.fire, input.scan = !!force.scan, input.dash = !!force.dash, input.swimUp = !!force.up, force.yaw !== undefined && (yaw = force.yaw), input.swimDown = !!force.down, force.pitch !== undefined && (pitch = force.pitch), { dx: 0, dy: 0 }) : sim !== null || Q.has('demo') ? (demoInput(t), { dx: 0, dy: 0 }) : input.poll(dt);
    // コントローラー・タッチの視点は、小刻みな揺れをならしてから使う（マウスはそのまま。遅れを感じさせない）
    if (input.kind !== 'kbm' && !force) { lookS.x += (look.dx - lookS.x) * Math.min(1, dt * 24); lookS.y += (look.dy - lookS.y) * Math.min(1, dt * 24); look.dx = lookS.x; look.dy = lookS.y; }
    yaw -= look.dx; pitch = Math.min(tuning.camera.pitchMax, Math.max(tuning.camera.pitchMin, pitch + look.dy));
    // コントローラーとタッチ：視点を動かさずに歩いていると、カメラがゆっくり主人公の後ろへ回りこむ（マウスでは回さない）
    if (!force && input.kind !== 'kbm' && input.lookIdle > 1.2 && curSpeed > 0.4 && !input.fire && !swimming) { let dy = facing - yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); if (Math.abs(dy) < 2.4) yaw += dy * Math.min(1, dt * 0.9); }
    const P = tuning.player;
    // 移動：カメラの向きを基準に。加速と減速に慣性を持たせる
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    let turnRate = 0;
    // 床から上へ泳ぎ出す（上へボタン）。床に向かって泳いで着くと、歩きに戻る
    // けり出しの強さ（動き⑤ 2026-12-10）：押した瞬間に軽くけり（KICK_TAP）、押しつづけた長さ（KICK_WIN 秒まで）だけ強くけり足す（最大 KICK_FULL）。
    //   ちょんと押せば小さく浮き、長く押せば大きく飛び出す。動き出しは遅らせない。けり切ると泡がもう一度出て、潜行士は足先までのばす
    if (!swimming && input.swimUp && !finished) { swimming = true; swimTurnV = 0; swimVel.set(vel.x, P.swimLift * KICK_TAP, vel.z); kickHold = 0; kickOn = true; audio.swimOff(); diver.kick(); bubbles.burst(pos); parade.react(1); }
    if (kickOn) { if (!swimming || !input.swimUp) kickOn = false; else { const d = Math.min(dt, KICK_WIN - kickHold); kickHold += d; swimVel.y += P.swimLift * (KICK_FULL - KICK_TAP) / KICK_WIN * d; diver.kickPow = kickHold / KICK_WIN;
      if (kickHold >= KICK_WIN - 1e-6) { kickOn = false; bubbles.burst(pos); } } }
    if (swimming) {
      // 体液の中：視点の向き（上下も含む）へ進む。上へ／下へボタンで浮き沈み。水の抵抗で、ゆっくり加速しゆっくり止まる
      const S = P.swimSpeed * (input.dash ? P.swimDash : 1) * (input.fire ? 0.5 : 1) * (input.scan ? 0.5 : 1);
      dir.set(fx * Math.cos(pitch), -Math.sin(pitch), fz * Math.cos(pitch));
      tmp.set(dir.x * input.moveY - fz * input.moveX, dir.y * input.moveY, dir.z * input.moveY + fx * input.moveX).multiplyScalar(S);
      tmp.y += ((input.swimUp ? 1 : 0) - (input.swimDown ? 1 : 0)) * S * 0.8;
      if (!arrived && !input.swimUp) tmp.y -= S * 0.3;   // 入口：何もしなくても、ゆっくり網膜へ沈んでいく
      const wantMove = tmp.lengthSq() > 0.01;
      swimVel.lerp(tmp, Math.min(1, dt * (wantMove ? P.swimAccel : P.swimDrag)));
      pos.addScaledVector(swimVel, dt);
      const fy = stage.floorHeight(pos.x, pos.z);
      if (pos.y > fy + (M.swimCeil ?? P.swimCeil)) { pos.y = fy + (M.swimCeil ?? P.swimCeil); swimVel.y = Math.min(0, swimVel.y); }
      if (pos.y <= fy + 0.02 && swimVel.y <= 0.05 && !input.swimUp) { pos.y = fy; swimming = false; audio.land(Math.min(1, 0.4 + Math.abs(swimVel.y))); diver.landHit(Math.abs(swimVel.y) / 2); parade.react(Math.min(1, 0.5 + Math.abs(swimVel.y) / 2)); curSpeed = Math.hypot(swimVel.x, swimVel.z); if (!arrived) { arrived = true; writeSave({ arrived: true }); if (started) say(M.arrive, 10); } }
      else pos.y = Math.max(pos.y, fy);
      // 床が近づいたら、潜行士は脚を下へのばし腕を下ろして着地を迎えにいく（動き⑤⑨。沈んでいるとき、床から約1.3m 以内）
      if (swimming) { const air = pos.y - fy; diver.landPrep(swimVel.y < -0.15 && !input.swimUp ? 1 - (air - 0.1) / 1.5 : 0); }
      const hs = Math.hypot(swimVel.x, swimVel.z), vs = swimVel.length();
      const wantFace = hs > 0.35 ? Math.atan2(swimVel.x, swimVel.z) : input.fire ? yaw : facing;
      let df = wantFace - facing; df = Math.atan2(Math.sin(df), Math.cos(df));
      // 動き㉜（2026-12-12）：泳いで向きを逆にすると、速さが0を通ったあと向きの目標が一度に 180° 変わり、回る速さが1コマで 0→毎秒 9.6rad（1コマ 9.6°）に跳ねて、
      //   指先の1コマの加速が 14.6cm（ふだんの歩きの約2倍）になっていた。回る速さ（swimTurnV）そのものを 0.12 秒ほどでなめらかに追わせる
      const wantV = dt > 0 ? df * Math.min(1, dt * 3.2) / dt : 0; swimTurnV += (wantV - swimTurnV) * Math.min(1, dt * 8.5);
      const dFace = Math.abs(swimTurnV * dt) > Math.abs(df) ? df : swimTurnV * dt; facing += dFace; turnRate = dt > 0 ? dFace / dt : 0;
      // 体は進む向きに沿わせる（水平に進むときは水平、まっすぐ上なら立つ）。ただよう間は、ほぼ立ち姿
      // 下へ進むときは、頭から逆さまに潜らず、足から沈む（まっすぐ下なら立ち姿のまま。横へも進むほど前へ倒れる）
      const along = swimVel.y >= 0 ? Math.min(2.3, Math.atan2(hs, swimVel.y)) : Math.min(1.5, Math.atan2(hs, -swimVel.y) * 1.15);
      const k = Math.min(1, Math.max(0, (vs - 0.3) / 1.2));
      diver.slide = 0; audio.slide(0);
    diver.setSwim(true, (input.fire ? 0.15 : along) * k + 0.08 * (1 - k), Math.max(-0.5, Math.min(0.5, -turnRate * 0.18)) * k);
      // 動き⑨（2026-12-11）：着地したコマも curSpeed に沈む速さ（縦を含む）を入れていたので、まっすぐ沈んで着地しても、沈む速さ（毎秒約2.5µm）で前へ滑り出していた。着地したら水平の速さ（上の着地の処理で入れた値）のままにする
      if (swimming) curSpeed = vs; walked += vs * dt; if (Math.hypot(input.moveX, input.moveY) > 0.2 || input.swimUp || input.swimDown) moved += vs * dt;
    } else {
    const sp = (input.dash ? P.dashSpeed : P.walkSpeed) * (input.fire ? 0.265 : 1) * (input.scan ? 0.35 : 1);
    tmp.set((fx * input.moveY - fz * input.moveX) * sp, 0, (fz * input.moveY + fx * input.moveX) * sp);
    const moving = tmp.lengthSq() > 0.01;
    // 向き：進みたい方向へ体を回す（速いほどゆっくり曲がる）。構えて止まっている間は狙う方向へ
    const wantFace = moving ? Math.atan2(tmp.x, tmp.z) : input.fire ? yaw : facing;
    let df = wantFace - facing; df = Math.atan2(Math.sin(df), Math.cos(df));
    // 動き③（2026-12-09 23:22）：90° の向き変えが 0.23〜0.28 秒で、本物（0.3〜0.5 秒）より速くて体が「くるっ」と回っていた。
    //   回る速さの上限を 走り 5.0・それ以外 5.5 rad/秒、追いかけを毎秒 10 にして、90° を 0.37〜0.39 秒にする（回り始めの半分までは 0.13〜0.15 秒で、入力への反応は保つ）
    const maxTurn = (curSpeed > 2 ? 5.0 : 5.5) * dt;
    const dFace = Math.max(-maxTurn, Math.min(maxTurn, df * Math.min(1, dt * P.turnLerp))); facing += dFace; turnRate = dt > 0 ? dFace / dt : 0;
    // 進む：体の向いている方向へだけ進む（足が地面を横に滑らないように）。向きが大きくずれている間は、まず向きを変えてから加速する
    const align = Math.cos(df);
    // 動き④（2026-12-09）：上り坂では速さを落とす（本物は上りで2〜3割遅くなる。傾き 20° で 25% 減。下りは変えない）
    const upG = (stage.floorHeight(pos.x + Math.sin(facing) * 0.5, pos.z + Math.cos(facing) * 0.5) - stage.floorHeight(pos.x - Math.sin(facing) * 0.5, pos.z - Math.cos(facing) * 0.5)) / 1.0;
    const slopeK = swimming ? 1 : 1 - 0.25 * Math.min(1, Math.max(0, Math.atan(upG) / 0.35));
    const targetSpeed = moving ? Math.hypot(tmp.x, tmp.z) * Math.min(1, Math.max(0.0, (align + 0.15) / 1.15)) * slopeK : 0;
    // 動き⑪（2026-12-10）：床の手ざわりで、動き出しと止まり方を変える。粘液・腸・血のかたまりは、ねばって動き出しが重い（すぐ止まる）。
    //   水晶体・肺胞の膜はつるつるで、止まるときに少しすべる。ほかの区域はこれまでどおり（VR 版は vr.ts で別。すべると酔いやすいので変えない）
    const gk = GROUND[M.id] ?? GROUND_DEF;
    curSpeed += (targetSpeed - curSpeed) * Math.min(1, dt * (targetSpeed > curSpeed ? P.accel * gk[0] : P.decel * gk[1]));
    diver.slide = gk[1] < 1 && !moving && curSpeed > 0.4 ? Math.min(1, (curSpeed - 0.4) / 1.6) : 0;   // つるつるの床で手を離したとき：足を止めて滑る姿勢
    audio.slide(diver.slide);   // 滑る音
    vel.set(Math.sin(facing) * curSpeed, 0, Math.cos(facing) * curSpeed);
    pos.addScaledVector(vel, dt); walked += curSpeed * dt; if (Math.hypot(input.moveX, input.moveY) > 0.2) moved += curSpeed * dt;
    pos.y = stage.floorHeight(pos.x, pos.z);
    diver.setSwim(false, 0, 0);
    }
    // 流れ（粘液の川など）に乗ると、体ごと運ばれる
    // 流れ（粘液の川など）に押される速さは、歩く速さの5割までにする。治るほど速くなる粘液の川（最大 毎秒5µm）では、歩き（3.1）・走り（4.2）でも上流へ戻れなくなっていた
    // 動き㉗（2026-12-09）：光の波に押されたとき、上半身はのけぞるのに足はその場のままで、腰が両足の間から外れていた。
    //   押された向きへ 0.5 秒で 0.45µm（約38cm）よろけ、潜行士は押された向きへ一歩踏み出して体を支える（下の diver.update に速さとして渡す）
    let stagV = 0; if (stagT < 0.5 && !swimming) { stagT += dt; const u = Math.min(1, stagT / 0.5); stagV = 0.45 * stagK * (Math.PI / 2) * Math.sin(Math.PI * u) / 0.5; pos.x += stagD.x * stagV * dt; pos.z += stagD.z * stagV * dt; }
    if (stage.drift && !swimming) { const dv = stage.drift(pos); const m = dv.length(), cap = P.walkSpeed * 0.5; if (m > cap) dv.multiplyScalar(cap / m); pos.addScaledVector(dv, dt); }
    stage.setDiver?.(pos);
    // 動き⑩（2026-12-09）：細胞や柱にぶつかっても、体は何も反応せず、押し戻されるだけだった。ぶつかり始めた瞬間に、
    //   ぶつかった向きの反対へ上半身をそらし、両腕が上がり、ひざが少し沈む（光の波のひるみ⑮を、ぶつかった速さに合わせて小さく使う）。速さも落ちる
    { const cx0 = pos.x, cz0 = pos.z; stage.collide?.(pos, 0.45); const nx = pos.x - cx0, nz = pos.z - cz0, nm = Math.hypot(nx, nz);
      bumpCool -= dt; const touching = nm > 1e-4;
      if (touching && !wasTouch && !swimming && bumpCool <= 0) { const into = -(vel.x * nx + vel.z * nz) / nm;
        if (into > 1.0) { const k = Math.min(0.6, 0.2 + into / 8); diver.hit(nx, nz, k); curSpeed *= 0.45; bumpCool = 0.8; bumps++; audio.step(Math.min(1, 0.5 + into / 6)); rumble(0.3 * k * F.rumble, 0.15 * k * F.rumble, 120); } }
      if (touching) { touchN++; if (!swimming) diver.touchWall(-nx, -nz); } wasTouch = touching; }   // 動き⑩（2026-12-11）：触れている柱の側の手をつく
    const px0 = pos.x, pz0 = pos.z;
    // 区域の端：急に止めず、端に近づくほど押し返す（壁にぶつかる感じを和らげる）。それでも越えた分だけ戻す
    { const ex = SX / 2 - 14, ez = SZ / 2 - 12, soft = 6; const push = (v: number, e: number) => (Math.abs(v) > e - soft ? -Math.sign(v) * (Math.abs(v) - (e - soft)) * 2.2 * dt : 0);
      pos.x += push(pos.x, ex); pos.z += push(pos.z, ez); }
    pos.x = Math.max(-SX / 2 + 14, Math.min(SX / 2 - 14, pos.x)); pos.z = Math.max(-SZ / 2 + 12, Math.min(SZ / 2 - 12, pos.z));
    // 知らせは、本当に端（押し返しの帯の外側）まで来て、なお自分で進もうとしているときだけ（始めたばかりや、流れで少し押されただけでは出さない。MacBook の確認で開始直後に出ていた）
    { const ex = SX / 2 - 14, ez = SZ / 2 - 12, atEdge = Math.abs(pos.x) > ex - 1.5 || Math.abs(pos.z) > ez - 1.5, moving = Math.hypot(input.moveX, input.moveY) > 0.3;
      edgeT -= dt; if ((px0 !== pos.x || pz0 !== pos.z) && atEdge && moving && edgeT <= 0 && started) { edgeT = 8; toast('区域の端です。向きを変えて、中ほどへ進んでください。'); } }
    // 泳ぐ間、潜行士の「かく」動きに渡す速さは、沈む分を4分の1に数える（足から沈むだけなら、腕を頭の上へ回さずただよう。
    //   沈んだまま腕を回していると、着地で陸の動きへ戻るときに腕が大きく飛んでいた：動き⑨）
    const speed = swimming ? Math.hypot(swimVel.x, swimVel.z, Math.max(0, swimVel.y)) + 0.25 * Math.max(0, -swimVel.y) : Math.max(curSpeed, stagV);
    // 構えて動くとき：脚は進む方向、上半身は狙う方向へひねる
    let aimTwist = 0; if (input.fire) { aimTwist = Math.atan2(Math.sin(yaw - facing), Math.cos(yaw - facing)); aimTwist = Math.max(-1.4, Math.min(1.4, aimTwist)); }
    diver.root.position.copy(pos); diver.root.rotation.y = facing; diver.root.visible = !firstPerson;
    // 視線（動き⑭）：助けを求める住人がいればそちら、いなければ 10µm 以内でいちばん近い閉塞点を見る
    { let gw = 0; if (rbT > 0) { diver.gaze(rbAt.x, rbAt.y, rbAt.z, 1); gw = 1; }
      else { let bd = 10; for (const pl of stage.plugs) { if (pl.cleared) continue; const d = Math.hypot(pl.p.x - pos.x, pl.p.z - pos.z); if (d < bd && d > 1.2) { bd = d; diver.gaze(pl.p.x, stage.floorHeight(pl.p.x, pl.p.z) + 0.6, pl.p.z, 1); gw = 1; } } }
      if (!gw) diver.gaze(0, 0, 0, 0); }
    diver.update(dt, speed, input.fire, pitch, turnRate, input.scan, aimTwist);
    if (sticky && diver.toeTip(0, toeW[0]) && diver.toeTip(1, toeW[1])) strands.update(dt, toeW, (x, z) => stage.surfaceHeight?.(x, z) ?? stage.floorHeight(x, z), !swimming);
    diver.footIK(stage.floorHeight, dt);
    // 拍手が合わさるたびに、集まった住人もいっしょに跳ねる（動き⑬）
    { const o = diver.clapOpen(); if (o >= 0 && o < 0.08 && clapPrev >= 0.08) parade.react(0.7); clapPrev = o < 0 ? 1 : o; }
    // 泳ぐときの泡（動き㉜）：頭の後ろ（背中の装置）から、かく速さに合わせて出る。一人称の画面では自分の泡は出さない
    { const hp = firstPerson ? null : diver.boneWorld('head', bubFrom); bubBack.set(-Math.sin(facing), 0, -Math.cos(facing)); bubbles.update(dt, diver.swimW, speed, hp, bubBack); }   // 坂で足が床にめり込まない・浮かない（動き④）
    // 足音：足が床に着く瞬間（歩き・走りの1周期に2回）。泳いでいる間は、水をかく音
    // 足音（動き㉖、2026-12-09）：かかとが床に着く（足首が下がるのが止まる）のは、歩の位相の 0 と 0.5 ちょうどではなく、
    //   左足 0.01（歩き）〜0.03（走り）、右足 0.555（歩き）〜0.59（走り）。位相の 0／0.5 で鳴らすと、走りで音が 2〜3 コマ（60fps）早かった。
    //   歩きと走りの割合で、かかとの着く位相に合わせて鳴らす（位相の輪の上で、左足の着く点から右足の着く点までを 0 とする）。止まりぎわの最後の一歩も小さく鳴らす
    if (!swimming && speed > 0.02) { const g = diver.gait, rs = diver.runShare, o0 = 0.995 + 0.02 * rs, o1 = 0.54 + 0.035 * rs, f = (g - o0 + 2) % 1 < (o1 - o0 + 2) % 1 ? 0 : 1; if (f !== lastFoot) { lastFoot = f; audio.step(Math.min(1, 0.45 + speed / 4) * (speed > 0.3 ? 1 : 0.5 + speed)); } }
    audio.swim(swimming ? swimVel.length() : 0);
    // カメラ：肩ごしの三人称。対象の紹介中は、ゆっくり対象のほうへ寄る
    dir.set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    focusAmt += ((focusOn ? 1 : 0) - focusAmt) * Math.min(1, dt * 1.6);
    camTarget.copy(pos); camTarget.y += swimming ? P.eyeHeight * 0.7 : P.eyeHeight;
    // 動き⑯（2026-12-09 23:52）：進む向きの先読み。画面の横へ進むとき、カメラを進む側へ少しずらし（速さ×0.22秒ぶん、最大0.8µm）、
    //   主人公の前に空きを作って行く先が見えるようにする。ゆっくり（毎秒1.8）寄せるので向きを細かく変えても揺れない。一人称・おだやか表示では使わない
    if (dt > 0) { leadVel.set((pos.x - leadPrev.x) / dt, 0, (pos.z - leadPrev.z) / dt); if (leadVel.lengthSq() > 64) leadVel.set(0, 0, 0); } leadPrev.copy(pos);
    { const latV = -leadVel.x * fz + leadVel.z * fx, want = firstPerson || view.calm ? 0 : Math.max(-0.8, Math.min(0.8, latV * 0.22));
      leadLat += (want - leadLat) * Math.min(1, dt * 1.8); camTarget.x += -fz * leadLat; camTarget.z += fx * leadLat; }
    // 動き⑯（2026-12-10）：上下の先読み。泳いで上る・下るとき、カメラの狙いを進む側へ少しずらす（上下の速さ×0.3秒ぶん、上へ最大0.7µm・下へ最大0.5µm）。
    //   上るときは主人公が画面の少し下に来て、頭の上（行く先）が広く見える。下るときは足もと（降りる先）が見える。左右と同じくゆっくり（毎秒1.4）寄せ、
    //   床に立っている間・一人称・おだやか表示では 0 に戻す
    { const vy = dt > 0 ? (pos.y - leadPrevY) / dt : 0; leadPrevY = pos.y; const wantV = firstPerson || view.calm || !swimming || Math.abs(vy) > 8 ? 0 : Math.max(-0.5, Math.min(0.7, vy * 0.3));
      leadUp += (wantV - leadUp) * Math.min(1, dt * 1.4); camTarget.y += leadUp; }
    // キャラクター①（2026-12-10）：ふだんの肩ごしの視点では潜行士が小さく、顔や胸のしるしがほとんど見えない。立ち止まって 3 秒たつと
    //   （2.2 秒で肩ごしに振り返ったあと）、カメラが 3 秒かけてゆっくり寄り（距離 0.58 倍）、肩ごしのずれも半分にして、潜行士を大きく見せる。
    //   動く・光を当てる・泳ぐ・スキャンすると すばやく（毎秒3）元へ戻る。一人称・おだやか表示・治しきった場面では使わない
    idleCamT = speed < 0.05 && !input.fire && !swimming && !input.scan && !finished ? idleCamT + dt : 0;
    { const want = firstPerson || view.calm || idleCamT < 3 ? 0 : Math.min(1, (idleCamT - 3) / 3); idleZ += (want - idleZ) * Math.min(1, dt * (want < idleZ ? 3 : 1.2)); }
    const izS = idleZ * idleZ * (3 - 2 * idleZ);
    if (firstPerson) { camPos.copy(camTarget).addScaledVector(dir, 0.2); }
    else { camTarget.x += fz * -0.75 * (1 - 0.5 * izS); camTarget.z += fx * 0.75 * (1 - 0.5 * izS); tmp.copy(camTarget).addScaledVector(dir, -tuning.camera.distance * (1 - 0.25 * focusAmt) * (1 - 0.42 * izS)); tmp.y += tuning.camera.height * 0.35;
      tmp.y = Math.max(tmp.y, stage.floorHeight(tmp.x, tmp.z) + 0.5);
      // カメラが細胞や柱の中に入りこまないよう、主人公と同じぶつかり判定で外へ押し出す（主人公が物の陰に隠れにくくなる）
      if (stage.collide) { camCol.copy(tmp); stage.collide(camCol, 0.7); if (camCol.distanceToSquared(tmp) > 1e-6) { tmp.lerp(camCol, 1); } }
      camPos.lerp(tmp, started || sim !== null ? Math.min(1, dt * tuning.camera.follow) : 1); }
    camera.position.copy(camPos);
    // キャラクター④（2026-12-09）：ふだんは後ろ姿しか見えず、潜行士の顔を正面から見る場面が無かった。
    //   区域を治しきると、カメラがゆっくり潜行士の斜め前へ回りこみ、こちらを向いて手を振る顔を見せる。動かす・光を当てると、いつもの肩ごしに戻る
    if (finished && winT >= 0) { winT += dt; if (winT > 1.2 && (curSpeed > 0.6 || input.fire)) winT = -1; }
    diver.faceCam = winAmt > 0.3;
    winAmt += ((finished && winT >= 0 && !firstPerson ? 1 : 0) - winAmt) * Math.min(1, dt * 1.1);
    if (winAmt > 0.002) { const ws = winAmt * winAmt * (3 - 2 * winAmt), fa = facing + 0.3;
      winP.set(pos.x + Math.sin(fa) * 3.6, pos.y + P.eyeHeight * 0.85, pos.z + Math.cos(fa) * 3.6); winP.y = Math.max(winP.y, stage.floorHeight(winP.x, winP.z) + 0.5);
      if (stage.collide) stage.collide(winP, 0.7);
      camera.position.lerp(winP, ws); winL.set(pos.x, pos.y + P.eyeHeight * 0.72, pos.z); }
    if (view.calm) shake = 0;
    if (shake > 0.001) { const a = shake * shake * F.shake; camera.position.x += (Math.random() - 0.5) * a; camera.position.y += (Math.random() - 0.5) * a; shake = Math.max(0, shake - dt * 5); }
    tmp.copy(firstPerson ? camPos : camTarget).addScaledVector(dir, 12); if (focusAmt > 0.001 && focus.distanceTo(pos) < 26) tmp.lerp(focus, focusAmt * 0.4); tmp.y -= 2.4 * izS;   // 寄るカメラ（キャラクター①）：少し見下ろして、足もとまで画面に入れる
    fovKick += ((!swimming && curSpeed > P.walkSpeed * 1.2 ? Math.min(1, (curSpeed - P.walkSpeed) / (P.dashSpeed - P.walkSpeed)) : 0) - fovKick) * Math.min(1, dt * 3);   // 走ると視野が少し広がる（速さの手応え）
    if (winAmt > 0.002) tmp.lerp(winL, winAmt * winAmt * (3 - 2 * winAmt));
    camera.lookAt(tmp); camera.fov = tuning.camera.fov - 8 * focusAmt + (view.calm ? 0 : 5 * fovKick); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    camera.getWorldDirection(dir); audio.listen(camera.position, dir);
    // 目盛り（顕微鏡の写真の目盛りと同じ）：主人公の位置で、画面の何ピクセルが何 µm かを示す（世界の 1 単位＝1µm）
    { const d = camera.position.distanceTo(pos), px = innerHeight / (2 * d * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
      const nice = [1, 2, 5, 10, 20, 50, 100, 200, 500].find((v) => v * px >= 48) ?? 500;
      if (nice !== sbarV || Math.abs(nice * px - sbarW) > 1) { sbarV = nice; sbarW = nice * px; sbarI.style.width = `${Math.round(sbarW)}px`; sbarS.textContent = `${nice}µm`; } }
    // 浄化ビーム：画面の中心が指す床の一点を治す
    // 手ごたえ・面白さ③（2026-12-09）：病巣の核から広がる光の波（各部位の最後の区域）は、これまで潜行士には何も起きなかった。
    //   床に立っていると波に当たって、光が 0.8 秒止まる（画面がゆれる）。上へ泳いで床から離れていれば、波は下を通りすぎる（よける遊び）
    { const rg = stage.scene.userData.ring as { c: THREE.Vector3; r: { value: number }; on: { value: number } } | undefined;
      ringCool -= dt; stunT -= dt;
      if (rg && rg.on.value > 0.25 && !finished && started && ringCool <= 0) {
        const gap = Math.hypot(pos.x - rg.c.x, pos.z - rg.c.z) - rg.r.value, air = pos.y - stage.floorHeight(pos.x, pos.z);
        if (Math.abs(gap) < 2) { ringCool = 1.5;
          if (air < 1.2) {
            // 動き⑮（2026-12-09）：波の強さで、ひるむ大きさ・よろける距離・ゆれを変える。波は広がるほど弱まり（区域の on の値）、
            //   残りの閉塞点が多いほど強い（区域の波が床を弱らせる量と同じ考え方）
            const left = stage.plugs.filter((q) => !q.cleared).length, hk = Math.max(0.35, Math.min(1, rg.on.value * 1.25) * (0.55 + 0.45 * Math.min(1, left / 3)));
            stunT = 0.8; shake = Math.max(shake, 0.5 + 0.6 * hk); diver.hit(pos.x - rg.c.x, pos.z - rg.c.z, hk); stagT = 0; stagK = hk; stagD.set(pos.x - rg.c.x, 0, pos.z - rg.c.z).normalize(); rumble(0.8 * F.rumble * hk, 0.4 * F.rumble * hk, 300); buzz(40); ringHit++; }
          else { ringDodge++; audio.hit(); if (ringDodge === 1) toast('よけた！ 波は床の上を走ります'); } } } }
    let firing = false;
    if (input.fire && !finished && stunT <= 0) {
      camera.getWorldDirection(dir); let found = false;
      for (let s = 2; s < tuning.beam.range + tuning.camera.distance; s += 0.4) { hit.copy(camera.position).addScaledVector(dir, s); if (hit.y <= stage.floorHeight(hit.x, hit.z)) { found = true; break; } }
      if (!found) { hit.set(pos.x + fx * 9, 0, pos.z + fz * 9); hit.y = stage.floorHeight(hit.x, hit.z); }
      // 照準の補助：設定の強さで、照準の近くのいちばん病んでいる所へ光の当たる点を寄せる（src/game/aimassist.ts）
      if (!force) assistAim(hit, ctl.aim, input.kind === 'kbm', (x, z) => stage.health.sample(x, z), (x, z) => stage.floorHeight(x, z));
      // 閉塞点の真上（ほぼ足もと）にいると、画面の中心の光は前の床に当たり、閉塞点に届かなかった（MacBook の確認で 90% のまま止まった）。
      //   足もとから 6µm 以内に残っている閉塞点があれば、光を閉塞点に当てる（下がって狙い直さなくてよい）
      for (const pl of stage.plugs) { if (pl.cleared) continue; if (Math.hypot(pl.p.x - pos.x, pl.p.z - pos.z) < 6 && Math.hypot(pl.p.x - hit.x, pl.p.z - hit.z) > 5) { hit.set(pl.p.x, stage.floorHeight(pl.p.x, pl.p.z), pl.p.z); break; } }
      const hBefore = stage.health.sample(hit.x, hit.z);
      stage.heal(hit.x, hit.z, dt); firing = true; recFire += dt; if (hBefore < 0.8) recSick += dt;
      // 手応え：病んだ組織に光が触れた瞬間に一瞬の間・小さな揺れ・振動・音。照射中は弱い振動を続ける
      if (!wasHitting && hBefore < 0.6) { hitStop = F.hitStop; shake = 1; rumble(0.35 * F.rumble, 0.8 * F.rumble, 110); buzz(18); audio.hit(hit); diver.recoil(0.35); }
      audio.beamHealth(hBefore);
      if ((rumbleT -= dt) <= 0) { rumbleT = 0.22; if (hBefore < 0.8) rumble(0.05 * F.rumble, 0.22 * F.rumble, 200); }
      // 光の当たる点は、床の凹凸でぴくぴく跳ねないよう、少しだけならす（狙いの遅れは 0.05秒ほど）
      if (!hitSOk) { hitS.copy(hit); hitSOk = true; } else hitS.lerp(hit, Math.min(1, dt * 20));
      diver.hand.getWorldPosition(beamFrom); beamTo.copy(hitS);
      stage.u.beamPos.value.copy(hit);
    }
    // 閉塞点の弱いところ（src/game/weakspot.ts）：狙い当てると、ほぐれる力が増す（光を当てつづけるだけにしない）
    if (weak.group.visible && !weakTold && started) { weakTold = true; store.set(weakKey, '1');
      toast(weak.mode === 'beat' ? '光る輪は、心臓の拍に合わせて光ります。光った瞬間に当てると、よくほぐれます' : weak.mode === 'sway' ? '光る輪は、息のようにゆっくり左右にゆれます。追いかけて当てつづけよう' : '塊のまわりの光る輪が弱いところ。狙うと速くほぐれます'); }
    if (weak.update(dt, stage.plugs, firing, hit, stage.floorHeight, camera) && !finished) {
      stage.heal(weak.pos.x, weak.pos.z, dt * (weak.mode === 'beat' ? 3.2 : 1.6));   // 拍に合わせるときは光っている間だけ効くので、そのぶん強く
      if (weak.justHit) { audio.hit(weak.pos); buzz(12); rumble(0.2 * F.rumble, 0.5 * F.rumble, 90); shake = Math.max(shake, 0.4); }
    }
    // ゆっくり歩く（動き①）：キーボードで走りつづけて 8 秒たったら、1回だけ切りかえのキーを知らせる（案内の行は長くなるので足さない）
    if (!walkTold && started && input.kind === 'kbm' && !input.slowWalk && subT <= 0) { walkRunT = speed > 2 ? walkRunT + dt : walkRunT; if (walkRunT > 8) { walkTold = true; store.set('ir.walkTip', '1'); toast(`${K('walk')} を押すと、ゆっくり歩けます（もう一度押すと、ふだんに戻ります）`); } }
    // くすりの泡（src/game/carry.ts）：拾って、濁った暗い所まで運ぶと、はじけてまわりを一気に治す
    { const ce = carry.update(dt, t, pos, speed, stage.health, stage.plugs, camera, started && !finished);
      if (!carrySeen && started && subT <= 0) { const nw = carry.nearestWaiting(pos); if (nw && nw.d < 30) { carrySeen = true; store.set('ir.carry0', '1'); toast('光の柱の所に「くすりの泡」があります。拾って、閉塞点か暗く濁った所まで運んでみよう'); } }
      if (ce?.kind === 'pick') { audio.chime(); buzz(20); rumble(0.2 * F.rumble, 0.3 * F.rumble, 80); if (!carryTold) { carryTold = true; store.set('ir.carry', '1'); toast('くすりの泡を拾った！ 閉塞点か、暗く濁った所まで運ぶと、はじけて治します'); } }
      if (ce?.kind === 'burst') { healfx.play(new THREE.Vector3(ce.at.x, stage.floorHeight(ce.at.x, ce.at.z), ce.at.z), true); audio.resolve(); buzz(50); rumble(0.7 * F.rumble, 0.7 * F.rumble, 260); shake = Math.max(shake, 0.6); glow = Math.max(glow, 0.8);
        if (ce.plug) stage.heal(ce.at.x, ce.at.z, 1.7);   // 閉塞点のそば：塊も半分ほぐれる
        toast(ce.plug ? 'くすりの泡がはじけた！ 塊が半分ほぐれました' : 'くすりの泡がはじけた！ まわりが一気に治りました'); } }
    wasHitting = firing; if (!firing) hitSOk = false;
    // 照準の輪：狙っている所が病んでいれば暖かい色、治っていれば青緑。光の届く範囲の外なら薄く（どこを狙えばよいかが一目でわかる）
    if ((retT -= dt) <= 0 && started) { retT = 0.08; camera.getWorldDirection(dir); let hh = -1;
      for (let s2 = 2; s2 < tuning.beam.range + tuning.camera.distance; s2 += 0.6) { tmp.copy(camera.position).addScaledVector(dir, s2); if (tmp.y <= stage.floorHeight(tmp.x, tmp.z)) { hh = stage.health.sample(tmp.x, tmp.z); break; } }
      const ret = $('reticle'); ret.classList.toggle('far', hh < 0); ret.classList.toggle('sick', hh >= 0 && hh < 0.55); ret.classList.toggle('well', hh >= 0.85); audio.aimSick(hh < 0 ? 0 : Math.max(0, (0.6 - hh) / 0.6)); }
    const bo = stage.u.beamOn.value as number; stage.u.beamOn.value = bo + ((firing ? 1 : 0) - bo) * Math.min(1, dt * 10);
    if (!firing) diver.hand.getWorldPosition(beamFrom);
    purify.update(dt, beamFrom, beamTo, firing, camera); healfx.update(dt); tickRes(dt); parade.update(dt, pos, camera.getWorldDirection(camFwd), camera); tickQuiz(dt); backlight.update(camera, pos);
    const sc = stage.u.scan.value as number; stage.u.scan.value = sc + ((input.scan ? 1 : 0) - sc) * Math.min(1, dt * (input.scan ? tuning.scan.fadeIn : tuning.scan.fadeOut));
    // スキャンの波紋：押している間、主人公から 1.4 秒ごとに輪が広がる
    if (input.scan) { scanT += dt; if (scanT > 1.4) { scanT = 0; rumble(0.05 * F.rumble, 0.25 * F.rumble, 90); audio.ping(); } if (!scanWas) { rumble(0.05 * F.rumble, 0.25 * F.rumble, 90); audio.ping(); } } else if (scanT > 0) scanT = Math.min(1.4, scanT + dt);
    // 診断：押した瞬間と、押している間は1秒ごとに病巣を調べ直す
    if (input.scan && (!scanWas || (diagT -= dt) <= 0)) { diag.analyze(pos.x, pos.z); diagT = 1; }
    scanWas = input.scan; diag.update(dt, input.scan, pos.x, pos.z); showDiag();
    stage.u.scanR.value = scanT * 48; stage.u.scanOrigin.value.copy(pos); stage.u.scanPulse.value = scanT > 0 && scanT < 1.4 ? 1 - scanT / 1.4 : 0;
    diver.lamp.intensity = tier === 'pc-high' ? 16 : tier === 'mobile-high' ? 9 : 0;   // 頭の灯り：モバイル高画質でも、主人公の前の細胞を少し照らす
    stage.update(dt, t, camera);
    // 出会い（落ち着いている時だけ出す）
    const mean = stage.health.mean();
    if (started || sim !== null) {
      for (const e of stage.encounters(pos, t, walked)) enqueue(e.id, e.at);
      if (cardCur) { cardT += dt; (card.querySelector('.p i') as HTMLElement).style.width = `${Math.min(100, (cardT / cardDur) * 100)}%`; { const tp = stage.track?.(cardCur); if (tp) focus.copy(tp); } if (cardT > cardDur) hideCard(); }
      // 図鑑のカードは、最初の2つの操作の案内（進む・見回す）が済むまで待たせる（カードの間は案内が隠れ、初めての人が8秒以上操作がわからなかった）。20秒たてば出す
      else if ((cardGap -= dt) <= 0 && queue.length && !firing && subT <= 0 && rbT <= 0 && t > 1.5 && (tut >= 2 || t - recT0 > 20)) { const q = queue.shift()!; showCard(q.id, q.at); }
    }
    // 初めて遊ぶ人への、操作の案内（一度できたら次へ。全部できたら二度と出さない）
    // 判断（2026-12-01）：語りが終わるまで待つと、初めての人が20秒以上歩き方もわからないまま待つことになる。語りの最中でも出し、字幕の下に重ならないよう置く
    if (started && tut < TUT.length && !cardCur) {
      const done = [() => moved > 6, () => lookMoved > 0.6, () => scanWas, () => firedT > 1.2][tut]();
      const el = $('tut'); if (done) { tut++; store.set('ir.tut', String(tut)); el.classList.remove('on'); tutT = 0; }
      else if ((tutT += dt) > 2.5) { el.textContent = TUT[tut][input.kind as 'kbm' | 'pad' | 'touch'] ?? TUT[tut].kbm; el.classList.add('on');
        const sb = subs.classList.contains('on') ? subs.getBoundingClientRect() : null; el.style.top = sb && sb.height > 0 && sb.top < innerHeight * 0.5 ? `${Math.round(sb.bottom + 8)}px` : '';
        // 遊びやすさ（2026-12-09）：住人の吹き出しに重なるときは、その下へずらす（スマホ縦で、住人の頼みが案内に隠れていた）
        const rb = $('rbub'); if (rb.classList.contains('on')) { const r = rb.getBoundingClientRect(), e = el.getBoundingClientRect(); if (r.height > 0 && e.bottom > r.top && e.top < r.bottom && e.right > r.left && e.left < r.right && r.bottom + 8 + e.height < innerHeight * 0.7) el.style.top = `${Math.round(r.bottom + 8)}px`; } }
    } else $('tut').classList.remove('on');
    if (firing) firedT += dt; lookMoved += Math.abs(look.dx) + Math.abs(look.dy);
    // 左上の小さな説明（知覚加速・実際の時間・大きさの比べ）は、最初の操作の案内の間と、動いている・光を当てている間は薄く隠す。
    //   止まって 1.2 秒たつと出る（遊びやすさ⑤：子どもには最初から読む量が多かった。区域の名前・回復の％・目盛りはいつも出す）
    { stillT = curSpeed < 0.4 && !firing ? stillT + dt : 0; const q = (tut < 2 && t - recT0 < 40) || stillT < 1.2; if (q !== hudQuiet) { hudQuiet = q; $('hud').classList.toggle('quiet', q); } }
    // 似顔絵の口と目（動き㉑）：口は声の大きさで開き、まばたきは 2.2〜6.5 秒の間で毎回変え、2割は2回続ける
    { const mo = mouthOpen(); if (Math.abs(mo - moS) > 0.04) { moS = mo; document.documentElement.style.setProperty('--mo', mo.toFixed(2)); }
      const mw = mouthWide(); if (Math.abs(mw - mwS) > 0.06) { mwS = mw; document.documentElement.style.setProperty('--mw', mw.toFixed(2)); }
      blT -= dt; if (blT <= 0) { if (blOn) { blOn = false; blT = blTwice ? 0.16 : 2.2 + Math.random() * 4.3; if (blTwice) blTwice = false; else blTwice = Math.random() < 0.2; } else { blOn = true; blT = 0.13; } document.documentElement.classList.toggle('avbl', blOn); }
      // 目線（動き㉑ 2026-12-10）：0.7〜2.8 秒ごとに、すばやく（0.06秒）目を動かす。話している間は 7 割がこちら（まん中）、黙っている間は半分。
      //   それ以外は左右・ななめ下を見る（考える・手もとを見る）。まばたきと同時に動かすことが多い（本物も まばたきで目線を移すことが多い）
      gzT -= dt; if (gzT <= 0 || (blOn && gzT < 0.5 && Math.random() < dt * 8)) { const c = Math.random() < (isSpeaking() ? 0.7 : 0.5), a = Math.random();
        const nx = c ? 0 : a < 0.4 ? -0.6 : a < 0.8 ? 0.6 : (Math.random() < 0.5 ? -0.35 : 0.35), ny = c ? 0 : a < 0.8 ? (Math.random() - 0.5) * 0.2 : 0.4;
        if (nx !== gzX || ny !== gzY) { gzX = nx; gzY = ny; gazes++; document.documentElement.style.setProperty('--gx', String(gzX)); document.documentElement.style.setProperty('--gy', String(gzY)); }
        gzT = 0.7 + Math.random() * 2.1; } }
    { const talk = isSpeaking(); subs.classList.toggle('talk', talk); diver.comm.value += ((talk ? 1 : 0) - diver.comm.value) * Math.min(1, dt * 6); diver.moodT -= dt; Diver.mood.value += ((diver.moodT > 0 ? 1 : 0) - Diver.mood.value) * Math.min(1, dt * 8); }   // 話している間：しるしが脈打ち、ヘルメットの通信の灯りがともる
    if (subT > 0) { subT -= dt; if (subPages.length && (subPageT -= dt) <= 0) { const p = subPages.shift()!; subTx.textContent = p; subPageT = pageTime(p); setPageMood(p); } if (subT <= 0) { subs.classList.remove('on'); subs.dataset.mood = ''; subMood = ''; }; }
    const prog = stage.progress();
    // 道しるべ：いちばん近い、まだ病んでいる所を 0.5秒ごとに探し、画面の外なら縁に矢印と距離を出す（迷わないように）
    if ((guideT -= dt) <= 0 && started && !finished) { guideT = 0.5; guideOn = false;
      for (let r = 6; r <= 72 && !guideOn; r += 6) for (let k = 0; k < 20; k++) { const a = k / 20 * Math.PI * 2 + r, x = pos.x + Math.cos(a) * r, z = pos.z + Math.sin(a) * r;
        if (Math.abs(x) > SX / 2 - 14 || Math.abs(z) > SZ / 2 - 12) continue; if (stage.health.sample(x, z) < 0.45) { guideP.set(x, stage.floorHeight(x, z) + 1, z); guideOn = true; break; } } }
      // 近く（72µm 以内）に見つからなければ、残っている閉塞点、それもなければ区域全体（8µm おき）から、いちばん近い病んだ所を探す（遠くに取り残しがあっても迷わない）
      if (!guideOn) { let bd = 1e9; for (const pl of stage.plugs) { if (pl.cleared) continue; const d = Math.hypot(pl.p.x - pos.x, pl.p.z - pos.z); if (d < bd) { bd = d; guideP.set(pl.p.x, stage.floorHeight(pl.p.x, pl.p.z) + 1, pl.p.z); guideOn = true; } }
        if (!guideOn) for (let x = -SX / 2 + 14; x <= SX / 2 - 14; x += 8) for (let z = -SZ / 2 + 12; z <= SZ / 2 - 12; z += 8) { if (stage.health.sample(x, z) < 0.45) { const d = Math.hypot(x - pos.x, z - pos.z); if (d < bd) { bd = d; guideP.set(x, stage.floorHeight(x, z) + 1, z); guideOn = true; } } } }
      // 病んだ所が閉塞点（細菌の群れ・血栓など）のまわりなら、縁ではなく閉塞点そのものを指す（ほぐさないと、まわりは治りきらない）
      if (guideOn) { let best: { p: THREE.Vector3 } | null = null, bd = 1e9; for (const pl of stage.plugs) { if (pl.cleared) continue; const d = Math.hypot(pl.p.x - guideP.x, pl.p.z - guideP.z); if (d < 26 && d < bd) { bd = d; best = pl; } }
        if (best) guideP.set(best.p.x, stage.floorHeight(best.p.x, best.p.z) + 1, best.p.z); }
    { const g = $('guide'); const show = guideOn && !finished && started && diag.show < 0.3 && !cardCur;
      if (show) { pv.copy(guideP).project(camera); const behind = pv.z > 1; let gx = pv.x, gy = pv.y; if (behind) { gx = -gx; gy = -gy; }
        const inView = !behind && Math.abs(gx) < 0.85 && Math.abs(gy) < 0.8; const d = Math.round(guideP.distanceTo(pos));
        if (inView || d < 8) g.style.opacity = '0'; else { const a = Math.atan2(gy, gx), m = Math.max(Math.abs(Math.cos(a)) / 0.9, Math.abs(Math.sin(a)) / 0.82);
          // iPhone の切り欠き・角の丸み（safe area）の内側に収める
          const L = safe.l + 24, R = innerWidth - safe.r - 24, T = safe.t + 24; let B = innerHeight - safe.b - 24;
          // 字幕が下に出ている間は、矢印と距離を字幕の上に置く（字幕の文字に重ねない）
          if (subs.classList.contains('on')) { const sr = subs.getBoundingClientRect(); if (sr.height > 0 && sr.top > innerHeight * 0.5) B = Math.min(B, sr.top - 30); }
          g.style.left = `${Math.min(R, Math.max(L, (0.5 + Math.cos(a) / m * 0.5) * innerWidth))}px`; g.style.top = `${Math.min(B, Math.max(T, (0.5 - Math.sin(a) / m * 0.5) * innerHeight))}px`; g.style.opacity = '1';
          (g.firstElementChild as HTMLElement).style.transform = `rotate(${-a}rad)`; (g.lastElementChild as HTMLElement).textContent = `${d}µm`; } }
      else g.style.opacity = '0'; }
    // 次の区域のプログラムを、治療が6割進んだころに前もって読んでおく（次へ進んだとき、待ち時間が短くなる）
    if (!prefetched && prog > 0.6 && SZS[si + 1]) { prefetched = true; void SZS[si + 1].load().catch(() => {}); void fetch(`/static/audio/${SZS[si + 1].id}.m4a`).catch(() => {}); }
    // 一区切り（10% ごと）回復するたびに、和音と振動と光の脈で知らせる
    const stepNow = Math.floor(prog * 10);
    if (stepNow > lastStep && lastStep >= 0 && !finished) { glow = 1; { const hm = $('hud'); hm.classList.remove('step'); void hm.offsetWidth; hm.classList.add('step'); } { const pw = $('patient'); pw.classList.remove('lift'); void pw.offsetWidth; pw.classList.add('lift'); } audio.restored(stepNow); diver.moodT = 2.6; rumble(0.5 * F.rumble, 0.5 * F.rumble, 180); buzz(30); purify.burst(); healfx.play(firing ? beamTo : new THREE.Vector3(pos.x, stage.floorHeight(pos.x, pos.z), pos.z), false); shake = Math.max(shake, 0.6); }
    lastStep = Math.max(lastStep, stepNow);
    // 実際の体の中で流れた時間（ゲームの時間 ÷ 知覚加速）。ゆっくり見ている、ということを数字でも示す
    if ((rtT -= dt) <= 0) { rtT = 0.5; const real = t / (M.perception ?? tuning.flow.perceptionFactor); $('rt').textContent = `　実際の体では ${real < 10 ? real.toFixed(2) : real.toFixed(0)}秒`; }
    $('hv').textContent = String(Math.round(prog * 100)); $('hm').style.width = `${prog * 100}%`;
    // 終わりの目印（遊びやすさ⑥）：％だけでは何をすれば終わりか分からなかった。塊（閉塞点など）の残りを ●○ で出し、すべて片づいたら「あとは まわりを治しきろう」
    if (!askDone && started && !cardCur && subT <= 0 && !quizFor && rbT <= 0) { const k = stage.plugs.findIndex((p) => !p.cleared && Math.hypot(p.p.x - pos.x, p.p.z - pos.z) < 22); if (k >= 0) residentAsk(k); }
  { const n = stage.plugs.length, left = stage.plugs.filter((p) => !p.cleared).length, key = `${left}/${n}`;
      if (n && key !== goalKey) { goalKey = key; let g = document.getElementById('goal'); if (!g) { g = document.createElement('div'); g.id = 'goal'; $('hm').parentElement!.after(g); }
        g.textContent = left ? `${M.plugName} ${'●'.repeat(n - left)}${'○'.repeat(left)}（あと${left}つ）` : `${M.plugName} ${'●'.repeat(n)}　あとは まわりを治しきろう`; g.classList.toggle('all', !left); } }
    // 拍子（線毛の波）：照準の輪が脈打つ
    if (stage.beat) { const b = stage.beat(); $('reticle').style.transform = `scale(${(1 + 0.45 * Math.exp(-b * 9)).toFixed(3)})`; $('reticle').classList.toggle('beat', b < 0.3); }
    if (!patientDone) patientView((si + prog) / SZS.length); $('reticle').classList.toggle('on', firing);
    audio.update(mean, stage.flowing(), firing, stage.u.heartPhase.value as number);
    if (!finished && prog >= 1 && !debugCam) finish();
  }
  // ---- 区域の回復 → 患者の変化 ----
  // 治療の記録（手ごたえ・面白さ③）：区域を治しきった時間と、光が病んだ所に当たった割合（ていねいさ）で、星を1〜3つ。いちばんの記録を残す
  let recT0 = 0, recFire = 0, recSick = 0;
  let stillT = 0, hudQuiet = false; let goalKey = '';
  const weakKey = weak.mode === 'move' ? 'ir.weak' : `ir.weak.${weak.mode}`; let weakTold = store.get(weakKey) === '1';   // 弱いところの知らせは、初めての1回だけ
  let clapPrev = 1, bumpCool = 0, wasTouch = false, bumps = 0, touchN = 0; const bubFrom = new THREE.Vector3(), bubBack = new THREE.Vector3(); let stagT = 9, stagK = 1; const stagD = new THREE.Vector3(); let ringCool = 0, stunT = 0, ringHit = 0, ringDodge = 0, ringTold = store.get('ir.ring') === '1';   // 光の波（よける遊び）
  function showRecord(): void {
    const sec = Math.max(1, Math.round(t - recT0)), parMin = Math.ceil((60 + 50 * stage.plugs.length) / 60), prec = recFire > 0.5 ? Math.round((recSick / recFire) * 100) : 100;
    const stars = 1 + (sec <= parMin * 60 ? 1 : 0) + (prec >= 70 ? 1 : 0);
    const sv = loadSave(), best = { ...(sv.best ?? {}) }, before = best[M.id] ?? 0; if (stars > before) { best[M.id] = stars; writeSave({ best }); }
    let el = document.getElementById('record'); if (!el) { el = document.createElement('div'); el.id = 'record'; $('donetext').after(el); }
    const star = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n);
    el.innerHTML = `<div class="rt">治療の記録</div><div class="rs">${star(stars)}</div><div>時間 ${Math.floor(sec / 60)}分${sec % 60}秒（めやす ${parMin}分）</div><div>ていねいさ ${prec}%（光が病んだ所に当たった割合）</div>`
      + (stars > before && before > 0 ? '<div class="rb">自己ベスト更新！</div>' : before > 0 ? `<div class="rp">いちばんの記録 ${star(Math.max(before, stars))}</div>` : '')
      + (stars < 3 ? `<div class="rh">${sec > parMin * 60 ? 'スキャンで閉塞点を先に見つけると、速く治せます' : '照準の輪が暖かい色の所を狙うと、ていねいさが上がります'}</div>` : '')
      // 手ごたえ（2026-12-09）：星があといくつで増えるかを数字で出す（「もう一回」の目標がはっきりする）
      + (sec > parMin * 60 ? `<div class="rg">${sec - parMin * 60 < 60 ? `あと${sec - parMin * 60}秒` : `あと約${Math.ceil((sec - parMin * 60) / 60)}分`}はやく治すと、★がもう1つ</div>` : '')
      + (prec < 70 ? `<div class="rg">ていねいさをあと${70 - prec}%上げると、★がもう1つ</div>` : '');
  }
  function finish() {
    finished = true; glow = 1.5; audio.resolve(); audio.finale(); stage.health.setAll(1); hideCard(); queue.length = 0;
    say(M.done, 5, true, 'joy', 2);
    winT = 0; diver.wave(); setTimeout(() => { if (winT >= 0) diver.cheer(); }, 2600);   // 正面へ回りこんで、こちらへ手を振る（キャラクター④）
    const done = [...new Set([...(loadSave().done ?? []), M.id])]; const next = SZS[si + 1];
    writeSave({ done, zone: next ? next.id : M.id }); checkBadges(); hideQuiz(); parade.release(1);
    // 集めた音（2026-12-05）：治した区域ごとに1音。区域を治しきるたび、集めた音を順に鳴らす（曲が1音ずつのびる）
    { const notes = ZONES.map((z, k) => (done.includes(z.id) ? k : -1)).filter((k) => k >= 0); setTimeout(() => { audio.tune(notes); toast(tr(`集めた音 ${notes.length} / ${ZONES.length}：区域を治すたび、曲が1音ずつのびます`)); }, 2000); }
    if (sim !== null) return;
    const last = !next;
    setTimeout(() => {
      // 目が開くように：まぶしい光でにじんだ状態から、ゆっくりピントが合っていく（途中の区域では、少しずつ晴れる）
      const pv = $('patient'); pv.classList.add('full', 'waking');
      const m = (si + 1) / SZS.length, blur = (1 - m) * 22;
      pImg.style.transition = 'none'; pImg.style.filter = 'blur(28px) brightness(2.1) saturate(0.4)'; pImg.style.transform = 'scale(1.06)';
      requestAnimationFrame(() => requestAnimationFrame(() => {
        pImg.style.transition = 'filter 6s cubic-bezier(.2,.6,.2,1), transform 9s ease-out';
        pImg.style.filter = smell ? `grayscale(${(1 - m).toFixed(2)})` : `blur(${blur.toFixed(1)}px) brightness(${(0.55 + 0.45 * m).toFixed(2)}) saturate(${(0.45 + 0.55 * m).toFixed(2)})`; pImg.style.transform = 'scale(1)'; if (smell || breathP || comfortP || circP || rhyP || conP) wispM = m;
      }));
      say(conP ? (last ? LINES.wakeLast : LINES.wakeMid) : rhyP ? (last ? LINES.rhythmLast : LINES.rhythmMid) : circP ? (last ? LINES.circLast : LINES.circMid) : comfortP ? (last ? LINES.comfortLast : LINES.comfortMid) : breathP ? (last ? LINES.breathLast : LINES.breathMid) : smell ? (last ? LINES.smellLast : LINES.smellMid) : last ? LINES.sightLast : LINES.sightMid, 7, true, 'joy', last ? 2 : 1);
    }, 4500);
    const finale = last && ZONES[zi].stage === STAGES[STAGES.length - 1].id;   // 最後の器官（脳）を治しきった：灯先生が目を開ける
    let shown = false;
    const showDone = () => {
      if (shown) return; shown = true; removeEventListener('pointerdown', skip); removeEventListener('keydown', skip);
      $('patient').classList.remove('full', 'waking'); pImg.style.transition = ''; pImg.style.transform = ''; patientDone = true;
      if (finale) { playEnding(); return; }
      $('done').classList.remove('hide'); $('done').querySelector('h2')!.textContent = M.doneTitle;
      const st = STAGES.find((x) => x.id === ZONES[zi].stage); const sn = STAGES.indexOf(st!) + 1;
      $('donetext').textContent = next ? `次は ${next.name} です。` : `ステージ${sn}「${st?.ja}」の治療が終わりました。全身マップで、次の器官を選べます。`;
      $('b-next').classList.toggle('hide', !next); showRecord(); document.exitPointerLock?.();
    };
    // 患者の変化を見せ始めて2秒たてば、押して先へ進める（待たせない）。押さなければ 13秒で進む
    const skip = () => showDone();
    setTimeout(() => { addEventListener('pointerdown', skip); addEventListener('keydown', skip); }, 6500);
    setTimeout(showDone, 13000);
  }

  // ---- 締めくくり：目を開けた灯先生が、スーツの記録映像（潜行士が見てきた体の中）を見る ----
  let ending = false;
  function playEnding() {
    document.exitPointerLock?.(); ending = true;   // 締めくくりの間は、後ろの3Dを描かない（重さを避ける）
    const shots: [string, string][] = [['photo', LINES.end2], ['cilia', LINES.end3], ['alveolus', LINES.end4], ['villi', LINES.end5], ['myo', LINES.end6], ['cortex', LINES.end7]];
    const el = document.createElement('div'); el.id = 'ending';
    el.style.cssText = 'position:fixed;inset:0;z-index:60;background:#000;display:flex;align-items:center;justify-content:center;flex-direction:column;opacity:0;transition:opacity 2.5s;font-family:IRJP,sans-serif;color:#f2eee8';
    const img = document.createElement('img'); img.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity 2s,transform 9s ease-out;transform:scale(1.04)';
    const cap = document.createElement('div'); cap.style.cssText = 'position:absolute;left:0;right:0;bottom:12%;text-align:center;font-size:clamp(16px,2.6vw,28px);text-shadow:0 2px 12px #000;padding:0 6%;line-height:1.7';
    const title = document.createElement('div'); title.style.cssText = 'position:relative;text-align:center;opacity:0;transition:opacity 3s';
    title.innerHTML = '<div style="font-size:clamp(28px,5vw,56px);letter-spacing:.3em">治療完了</div><div style="margin-top:1em;opacity:.8;font-size:clamp(14px,2vw,20px)">目・鼻・肺・腸・血管・心臓・脳</div>';
    const btn = document.createElement('button'); btn.className = 'btn'; btn.textContent = '全身マップへ'; btn.style.cssText = 'margin-top:2em;pointer-events:auto'; btn.onclick = () => { el.remove(); ending = false; void openHub(); };
    title.appendChild(btn); el.append(img, cap, title); document.body.appendChild(el);
    // 話し手のしるし：締めくくりで話すのは、目を開けた灯先生（字幕の「オペレーター」と同じ灯のしるし）
    const who = document.createElement('div'); who.style.cssText = 'display:inline-flex;align-items:center;gap:.4em;margin-bottom:.5em;padding:.1em .8em .1em .4em;border-radius:999px;background:#ffc8901f;border:1px solid #ffc89055;color:#ffd9ad;font-size:.62em;letter-spacing:.1em';
    who.innerHTML = `<span class="av" style="width:1.9em;height:1.9em">${AKARI_SVG}</span>${tr('灯先生')}`; const whoAv = who.querySelector('.av') as HTMLElement;
    const capTx = document.createElement('div');
    const line = (t: string, d: number) => { cap.replaceChildren(who, capTx); capTx.textContent = tr(t); speak(t, ttsSel.value === 'on' && sim === null); void d; whoAv.classList.add('talk'); const tk = setInterval(() => { if (!isSpeaking()) { whoAv.classList.remove('talk'); clearInterval(tk); } }, 300); };
    requestAnimationFrame(() => (el.style.opacity = '1'));
    setTimeout(() => line(LINES.end1, 6), 2500);
    shots.forEach(([id, text], i) => setTimeout(() => {
      img.style.opacity = '0';
      setTimeout(() => { img.style.transform = 'scale(1.04)'; img.src = `/static/img/ending/${id}.webp`; void img.decode().catch(() => undefined).then(() => requestAnimationFrame(() => { img.style.opacity = '1'; img.style.transform = 'scale(1.0)'; })); line(text, 7); }, 900);
    }, 9000 + i * 8000));
    const tEnd = 9000 + shots.length * 8000;
    setTimeout(() => { img.style.opacity = '0'; line(LINES.end8, 8); }, tEnd);
    setTimeout(() => { cap.replaceChildren(); title.style.opacity = '1'; }, tEnd + 9000);
  }
  $('b-next').onclick = () => { const next = SZS[si + 1]; if (!next) return; const f = $('fade'); f.style.transition = 'opacity .6s'; f.style.opacity = '1'; audio.fadeOut(0.5); setTimeout(() => { location.href = `${location.pathname}?zone=${next.id}&go=1`; }, 600); };   // 次の区域は、タイトルを挟まずに始める
  $('b-cont').onclick = () => { $('done').classList.add('hide'); finished = true; };

  // ---- 開始 ----
  camPos.set(pos.x - 6, 4, pos.z - 3);
  step(0.016);
  // 光と色の計算（シェーダー）の準備は、タイトルを出したあとも裏で続ける。準備の前に「はじめる」が押されたら、終わりしだい始める
  stat('光の計算を準備しています');
  let compiled = false; const compileP = renderer.compileAsync(stage.scene, camera).catch(() => { /* 事前準備に失敗しても、そのまま描く */ }).then(() => { compiled = true; stat(''); });
  await Promise.race([compileP, new Promise((r) => setTimeout(r, 2500))]);
  progress(1); clearInterval(tipTimer);
  const begin = (): void => {
    if (!compiled) { $('start').textContent = '準備しています…'; void compileP.then(begin); return; }
    if (started) return; started = true; recT0 = t; audio.start(); void audio.bed(`/static/audio/${M.id}.m4a`, bedP);
    $('title').style.opacity = '0'; setTimeout(() => $('title').classList.add('hide'), 900);
    { const f = $('fade'); f.style.transition = 'none'; f.style.opacity = '1'; requestAnimationFrame(() => requestAnimationFrame(() => { f.style.transition = 'opacity 1.4s ease-out'; f.style.opacity = '0'; })); }   // 黒から、ゆっくり体の中の景色が現れる
    for (const id of ['hud', 'patient', 'hint', 'topbtns']) $(id).classList.remove('hide');
    setTimeout(() => { $('hint').style.transition = 'opacity 2s'; $('hint').style.opacity = '0'; }, 20000);   // 操作の案内は、20秒で消える（一時停止の画面でいつでも見られる）
    setKind(input.kind); if (device === 'pc') canvas.requestPointerLock?.();
    say(stage.start.swimming && M.enter ? M.enter : M.arrive, 10, true, 'worry', 2);
    // 遊び始めて少ししたら、この区域で流れる語りの声と、全身マップの模型を、空いている時間に少しずつ取っておく（後で待たない）
    setTimeout(() => { const st = STAGES.find((x) => x.id === ZONES[zi].stage);
      const ls = [M.done, M.plugHit, ...[0, 1, 2].map((n) => M.plugCleared?.(n)), ...ATLAS.filter((e) => e.stage === st?.ja).map((e) => `${e.ja}。${e.intro}`)].filter((x): x is string => typeof x === 'string');
      ls.forEach((l, i) => setTimeout(() => void preloadLine(l), i * 400));
      void fetch('/static/data/hub.json').catch(() => {}); void fetch('/static/models/hub_body.glb').catch(() => {}); }, 6000);
    $('hud').querySelector('.lab')!.textContent = M.hud;
  };
  // タイトルのメニュー：続きがあれば「つづきから」
  const hasSave = !!(save.done?.length || save.zone || save.arrived);
  $('start').textContent = hasSave ? `つづきから（${ZONES[zi].name}）` : 'はじめる';
  if (hasSave) { const dn = (save.done ?? []).length; const sm = document.createElement('div'); sm.className = 'tsum'; sm.textContent = `治した区域 ${dn} / ${ZONES.length}　・　図鑑 ${known.size} / ${ATLAS.length}`; $('tmenu').prepend(sm); }
  $('b-new').classList.toggle('hide', !hasSave);
  stopQuiz(); $('tmenu').classList.remove('hide'); $('load').classList.add('hide'); $('start').addEventListener('click', begin);
  $('b-new').onclick = () => { if (!confirm(tr('進み具合と図鑑を消して、はじめから遊びますか？（元に戻せません）'))) return; resetSave(); store.set('ir.known', ''); location.href = location.pathname; };
  // ゲームパッド：認識したら知らせる（Safari は、ボタンを1回押すまで認識しない）。タイトルでは A／× ボタンでも開始できる
  const toast = (m: string) => { const t = $('toast'); t.textContent = m; t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 2600); };
  addEventListener('offline', () => toast('ネットにつながっていません。読み込み済みの区域は、そのまま遊べます')); addEventListener('online', () => toast('ネットにつながりました'));
  addEventListener('gamepaddisconnected', () => { toast('コントローラーの接続が切れました。一時停止します'); setPause(true); });
  addEventListener('gamepadconnected', (e) => { if (!started) $('start').textContent += '（A ボタンでも始まります）'; toast(`コントローラーを認識しました（${(e as GamepadEvent).gamepad.id.slice(0, 28)}）`); input.kind = 'pad'; setKind('pad'); });
  const padStart = () => { if (started) return; const pad = Array.from(navigator.getGamepads?.() ?? []).find((p) => p && p.connected); if (pad && (pad.buttons[0]?.pressed || pad.buttons[9]?.pressed) && (document.activeElement === document.body || document.activeElement?.id === 'start') && $('settings').classList.contains('hide') && $('credits').classList.contains('hide')) begin(); else requestAnimationFrame(padStart); };   // A かスタートで開始（十字キーはタイトルのボタンを選ぶのに使う）
  requestAnimationFrame(padStart);
  if (device !== 'pc') input.kind = 'touch';

  if (debugCam || sim !== null) {
    $('title').classList.add('hide');
    if (sim !== null) { for (const id of ['hud', 'patient', 'hint']) $(id).classList.remove('hide'); setKind('kbm'); $('reticle').classList.remove('hide'); const n = Math.round(sim * 30); for (let i = 0; i < n; i++) step(1 / 30); }
    else { const c = debugCam!.split(',').map(Number); diver.root.visible = false; for (let i = 0; i < 40; i++) stage.update(0.1, i * 0.1, camera); camera.position.set(c[0], c[1], c[2]); camera.lookAt(c[3], c[4], c[5]); camera.updateMatrixWorld(); stage.update(0, 4, camera); }
  }
  const dbgTarget = new THREE.Vector3(...(debugCam ? debugCam.split(',').map(Number).slice(3, 6) : [0, 0, 0]));
  const sway = new THREE.Vector3();
  const errSeen = new Set<string>();
  const report = (where: string, e: unknown) => { const m = `${where}: ${String((e as Error)?.message ?? e)}`.slice(0, 160); if (errSeen.has(m)) return; errSeen.add(m); errors.push(m); console.error(m, e);
    const el = $('errline'); el.textContent = `内部エラー（${errSeen.size}）${m}　— 設定で「描画方式：WebGL 2」「映像の仕上げ：切る」にすると直る場合があります`; el.classList.remove('hide'); };
  let last = performance.now();
  // 1コマの更新（ヒットストップの間は、時間を F.hitStopScale 倍にゆっくり進める）。確認用の __tick からも同じ処理を通す
  const tick = (dt: number) => { if (hitStop > 0) { hitStop -= dt; step(dt * F.hitStopScale); } else step(dt); };
  renderer.setAnimationLoop(() => {
    const now = performance.now(); if (view.saver && now - last < 30) return;   // 省電力：1秒に30コマまで
    // 動き㉙（2026-12-10）：前は1コマを最大 0.05 秒で切っていたので、1秒20コマを下回る機械ではゲーム全体がスローモーションになった
    //   （1秒2.5コマで、走っても実際の時間では 6分の1 しか進まない）。遊びの更新は 0.05 秒以下に分けて、実際の時間に追いつかせる。
    //   ただし 0.25 秒（1秒4コマ）より長い間（タブを裏にしていた等）は追わない。描画・後処理は1コマに1回のまま
    const el = Math.min(0.25, (now - last) / 1000), nSub = Math.max(1, Math.ceil(el / 0.05 - 1e-6)), dt = el / nSub; last = now;
    if (ending) return;
    // 1コマの更新で思わぬ失敗が起きても、止まらずに続ける（失敗は画面の右下と __irErrors に残す）
    try { if (!debugCam && sim === null && !paused) { if (started) { for (let i = 0; i < nSub; i++) tick(dt); } else { t += el; stage.update(el, t, camera); } if (!view.saver) dyn?.tick(el); } }
    catch (e) { report('update', e); }
    try { real?.update(paused ? 0 : el, now / 1000, diver.root.position, camera.position); } catch (e) { report('real', e); }
    // 顕微鏡の映像らしさ：手持ちでない機材でもわずかに揺れ、ピントがかすかに前後し、明るさが心拍に合わせて息づく（確認用の固定撮影では止める）
    const live = !debugCam && sim === null && !Q.has('frames') && !Q.has('still') && !view.calm;
    const tt = now / 1000;
    if (live) { sway.set(Math.sin(tt * 0.73) + 0.5 * Math.sin(tt * 1.91 + 1), Math.sin(tt * 0.61 + 2) + 0.4 * Math.sin(tt * 1.37), Math.sin(tt * 0.53 + 4)).multiplyScalar(0.012 * camera.position.distanceTo(diver.root.position)); camera.position.add(sway); }
    if (hub.active) { hub.render(renderer, el); tickFace(); } else if (viewer.active) { viewer.render(renderer, el); } else if (post) {
      if (post.useDof) post.focus.value += (camera.position.distanceTo(debugCam ? dbgTarget : diver.root.position) + 0.3 + (live ? 0.35 * Math.sin(tt * 0.45) : 0) - post.focus.value) * (debugCam ? 1 : 0.2);
      gradeH += (Math.min(1, stage.progress() * 1.1) - gradeH) * Math.min(1, el * 0.8); post.health.value = Q.has('grade') ? Number(Q.get('grade')) : gradeH; post.pulse.value = glow; post.vig.value = focusAmt; glow = Math.max(0, glow - el * 1.4);
      // 区域ごとの明るさのばらつきをそろえる係数（scripts/measure-exposure.mjs で測った値。?expo で切る）
      post.clarity.value = Q.has('clar') ? Number(Q.get('clar')) : (M.id === 'retina' ? 0.45 * (1 - gradeH) : 0) + (({ retina: 0.7, lens: 0.5, cilia: 0.65, mucus: 0.65, olfactory: 0.65, bronchiole: 0.55, alveolus: 0.45, alvwall: 0.45 } as Record<string, number>)[M.id] ?? 0.35);
      const ex0 = Q.has('expo') ? 1 : (tuning as unknown as { exposure?: Record<string, number> }).exposure?.[M.id] ?? 1;
      post.exposure.value = ex0 * (live ? 1 + 0.022 * Math.pow(0.5 + 0.5 * Math.sin(stage.u.heartPhase.value), 3) + 0.015 * Math.sin(tt * 0.21) : 1);
      try { post.render(); } catch (e) { report('post', e); post = null; renderer.render(stage.scene, camera); }
    } else renderer.render(stage.scene, camera);
    if (live) camera.position.sub(sway);
    // 写真：描いた直後の絵を、文字や枠を入れずに画像として保存する
    if (shotReq) { shotReq = false; try { canvas.toBlob((b) => { if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `inner-restore-${M.id}-${Date.now()}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('写真を保存しました'); }); } catch { toast('この端末では写真を保存できませんでした'); } }
    drawWisps(now / 1000);
    hud.tick();
    W.__irFrames = ((W.__irFrames as number) || 0) + 1;
    if (Q.has('frames') && (W.__irFrames as number) >= Number(Q.get('frames'))) { renderer.setAnimationLoop(null); W.__irDone = true; }
  });
  // 閉塞点：初めて光が当たったとき・ほぐれたときの手応えと案内
  let plugHelp = false;
  const healAt = (i: number) => { const pl = stage.plugs[i]; if (pl) healfx.play(new THREE.Vector3(pl.p.x, stage.floorHeight(pl.p.x, pl.p.z), pl.p.z), true); };
  stage.setOnPlug((i, kind) => {
    if (kind === 'hit') { if (!plugHelp) { plugHelp = true; say(M.plugHit, 8, true, 'surprise'); } return; }
    if (kind === 'pulse') { shake = Math.max(shake, 0.7); rumble(0.6 * F.rumble, 0.3 * F.rumble, 260); audio.hit();
      if (!ringTold && started) { ringTold = true; store.set('ir.ring', '1'); toast(input.kind === 'touch' ? '光の波が来ます。「上へ」で泳ぐと、よけられます' : `光の波が来ます。${input.kind === 'pad' ? padLabels(input.padBinds.up) : keyLabel(input.binds.up)} で上へ泳ぐと、よけられます`); }   // 操作（2026-12-09）：キーやボタンを入れ替えていても、いまの割り当てを出す
      return; }
    const left = stage.plugs.filter((p) => !p.cleared).length;
    hitStop = 0.16; shake = 1; glow = 1.2; rumble(0.9 * F.rumble, 0.9 * F.rumble, 320); buzz(60); audio.resolve(); purify.burst(); healAt(i); diver.recoil(1);   // 道具がはね上がる反動（動き㉕）
    say(M.plugCleared(left), 7, true, 'joy', left ? 1 : 2); resident(i, stage.plugs.length - left - 1); if (left) diver.clap(); else diver.wave();   // 途中は拍手、最後は手を振る（動き⑱）
  });
  // 読み上げの台本（AI の声を前もって録る道具が使う）
  if (Q.has('narration')) { const { collectLines, lineKey } = await import('../core/narration'); const ls = await collectLines(); W.__narration = ls.map((t) => ({ key: lineKey(t), text: t })); }
  if (Q.has('tune')) tunePanel(tuning as unknown as Record<string, unknown>);
  W.__carry = () => carry; W.__residentAsk = residentAsk; W.__bubbles = () => bubbles; W.__bumps = () => bumps; W.__touchN = () => touchN; W.__stagger = (dx: number, dz: number, k = 1) => { stagT = 0; stagK = k; stagD.set(dx, 0, dz).normalize(); diver.hit(dx, dz, k); }; W.__ring = () => ({ hit: ringHit, dodge: ringDodge, stun: stunT }); W.__renderer = renderer; W.__weak = weak; W.__healfx = healfx; W.__resident = resident; W.__parade = parade; W.__camera = camera; W.__sizeInfo = sizeInfo; W.__tuning = tuning; W.__untranslated = untranslated; W.__checkBadges = checkBadges; W.__heal = (big = true, d = 10) => { const c = camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize(); const f = new THREE.Vector3(pos.x + c.x * d, 0, pos.z + c.z * d); f.y = stage.floorHeight(f.x, f.z); healfx.play(f, big); }; W.__audio = audio; W.__guide = () => (guideOn ? { x: guideP.x, z: guideP.z } : null); W.__yaw = () => yaw; W.__gaze = () => ({ x: gzX, y: gzY, n: gazes }); W.__lead = () => leadLat; W.__idleZ = () => idleZ; W.__leadUp = () => leadUp; W.__strands = strands; W.__speed = () => curSpeed; W.__prog = () => stage.progress(); W.__ending = () => playEnding(); W.__finish = () => { if (!finished) finish(); }; W.__pos = pos; W.__diver = diver; W.__input = input; W.__stage = stage; W.__begin = begin; W.__advance = (n: number, fdt = 1 / 30) => { for (let i = 0; i < n; i++) step(fdt); }; W.__tick = (n: number, fdt = 1 / 60) => { for (let i = 0; i < n; i++) tick(fdt); }; W.__hitStop = () => hitStop;
  // WebGPU で不具合が出て WebGL 2 に切り替えたときは、一度だけ知らせる（設定の「描画方式」で戻せる）
  try { if (sessionStorage.getItem('ir.fellback') === '1' && !sessionStorage.getItem('ir.fellbackShown')) { sessionStorage.setItem('ir.fellbackShown', '1'); setTimeout(() => toast('表示の不具合を避けるため、描画方式を WebGL 2 に切り替えました（設定で戻せます）'), 1500); } } catch { /* 保存領域が使えない */ }
  // WebGPU の見張り：WebGPU 関係のエラー（Instance dropped など）が続く、または画面が真っ黒のままでエラーも出ている → 確かめ済みの WebGL 2 に切り替えて読み込み直す（1回だけ）
  if (isWebGPU) {
    const gpuErr = () => errors.filter((e) => /popErrorScope|Instance dropped|WebGPU|GPUValidation|Device Lost/i.test(e)).length;
    const fallback = () => { try { if (sessionStorage.getItem('ir.fellback')) return; sessionStorage.setItem('ir.fellback', '1'); localStorage.setItem('ir.backend', 'webgl'); } catch { return; } location.reload(); };
    const blackNow = () => { try { const c = document.createElement('canvas'); c.width = c.height = 8; const x = c.getContext('2d')!; x.drawImage(canvas, 0, 0, 8, 8); const d = x.getImageData(0, 0, 8, 8).data; let m = 0; for (let i = 0; i < d.length; i += 4) m = Math.max(m, d[i], d[i + 1], d[i + 2]); return m < 3; } catch { return false; } };
    let blacks = 0; const watch = setInterval(() => { if (gpuErr() >= 3) { clearInterval(watch); fallback(); return; } if (blackNow()) blacks++; if (blacks >= 2 && gpuErr() >= 1) { clearInterval(watch); fallback(); } }, 2500);
    setTimeout(() => clearInterval(watch), 30000);
  }
  if (navigator.webdriver) await compileP;   // 確認用の自動操作では、準備が終わってから始める（毎回同じ条件で撮るため）
  W.__irReady = { backend: backendLabel, tier, device };
  if (Q.has('go')) { begin(); const wake = () => { audio.start(); removeEventListener('pointerdown', wake); removeEventListener('keydown', wake); }; addEventListener('pointerdown', wake); addEventListener('keydown', wake); }   // 区域から区域へ進むときは、タイトルを挟まない
}
main().catch((e) => { errors.push(String(e)); console.error(e); const el = document.querySelector('#load .tip'); if (el) el.textContent = '読み込みに失敗しました：' + String(e); });
