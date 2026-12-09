// 起動と全体の進行：題字 → 序章 → 印可。設定・保存・一時停止・静止画モード・絵づくりの調整パネル。
import * as THREE from 'three';
import { Rig } from '../engine/model';
import { Stage, type ArtMode } from '../engine/stage';
import { G } from '../engine/watercolor';
import { createUI } from '../ui/ui';
import { createInput } from './input';
import { createAudio } from './audio';
import { loadSave, writeSave, resetSave } from './save';
import { Prologue } from './prologue';
import { createHowto } from '../ui/howto';
import type { InputState, Settings } from './contracts';

export async function boot(canvas: HTMLCanvasElement, q: URLSearchParams): Promise<void> {
  const stage = new Stage(canvas);
  const uiRoot = document.getElementById('ui')!;
  let save = loadSave();
  const audio = createAudio();
  type Scr = 'title' | 'play' | 'pause' | 'photo';
  let scr: Scr = 'title';
  let vrActive = false;

  const applySettings = (s: Settings) => {
    audio.setVolumes({ music: s.volMusic, sfx: s.volSfx, ambience: s.volAmbience });
    const ql = s.quality;
    stage.maxPixelRatio = ql === 'low' ? 1 : ql === 'mid' ? 1.5 : 2;
    stage.post.kuwahara = ql === 'low' ? 0 : 2;
    autoQ = ql === 'auto'; stage.resize();
  };
  let autoQ = true;
  // 新しく授かった徳は、持ち枠が空いていればそのまま持っていく
  const gain = (v: string) => {
    save.virtues.push(v);
    const max = save.virtues.includes('ichinyo') ? 4 : 3;
    if (save.carried && v !== 'ichinyo' && v !== 'jodo' && save.carried.length < max) save.carried.push(v);
  };
  const ctx = () => ui.setContext({ settings: save.settings, zukan: save.zukan, virtues: save.virtues, carried: save.carried, reached: save.chapter });

  const ui = createUI(uiRoot, {
    onFirstGesture: () => { void audio.unlock().then(() => { if (scr === 'title') audio.playChapter('title'); }); },
    onTitle: c => {
      audio.sfx('uiSelect');
      if (c === 'new') { const st = save.settings; save = resetSave(); save.settings = st; writeSave(save); void begin('begin'); }
      else if (c === 'continue') void begin(save.checkpoint ? (save.checkpoint.id === 'court' ? 'court' : 'jizo') : 'begin');
      else if (c === 'howto') void howto.show();
      else if (c === 'chapters') ui.showChapterSelect(save.chapter);
      else if (c === 'zukan') ui.showZukanList(save.zukan);
      else if (c === 'settings') ui.showSettings(save.settings);
      else if (c === 'gallery') location.href = './gallery.html';
      else if (c === 'vr') void startVR();
    },
    onSettings: s => { save.settings = s; writeSave(save); applySettings(s); },
    onPause: a => {
      if (a === 'resume') resume();
      else if (a === 'photo') { scr = 'photo'; game.photo = true; ui.setPhotoMode(true); input.setEnabled(true); input.setTouchVisible(false); photoInit(); }
      else if (a === 'retry') { resume(); game.start(save.checkpoint ? 'court' : 'begin'); }
      else if (a === 'title') location.reload();
    },
    // 章ごとにゲームの作りが違うので、いま読み込んでいる章と違えば読み込み直す
    onCarry: ids => { save.carried = ids; writeSave(save); },
    onChapterSelect: ch => { const cur = +(q.get('ch') ?? 0) || 0; if (ch === cur) void begin('begin'); else location.href = './' + (ch >= 1 ? `?ch=${ch}&auto=begin` : '?auto=begin'); },
    onPhotoExit: () => { game.photo = false; ui.setPhotoMode(false); scr = 'pause'; ui.showPause(); input.setEnabled(false); },
  });
  ctx();
  const input = createInput(canvas, uiRoot);

  const howto = createHowto(uiRoot);
  const showHowto = async () => { const was = scr; if (was === 'play') { audio.setDucked(true); input.setEnabled(false); } await howto.show(); if (scr === 'play') { audio.setDucked(false); input.setEnabled(true); } };
  addEventListener('bodhi-howto', () => { void showHowto(); });
  // ?ch=1：第1章（阿修羅）を試す入口（まだ題字からは入れない）
  const Ch = q.get('ch') === '1' ? (await import('./ashura')).AshuraChapter : q.get('ch') === '2' ? (await import('./shitenno')).ShitennoChapter : q.get('ch') === '3' ? (await import('./fudo')).FudoChapter : q.get('ch') === '4' ? (await import('./senju')).SenjuChapter : q.get('ch') === '5' ? (await import('./monju')).MonjuChapter : q.get('ch') === '6' ? (await import('./miroku')).MirokuChapter : q.get('ch') === '7' ? (await import('./amida')).AmidaChapter : q.get('ch') === '8' ? (await import('./dainichi')).DainichiChapter : Prologue;
  const game = new Ch(stage, ui, audio, {
    onHowto: showHowto,
    onCheckpoint: id => { save.checkpoint = { chapter: 0, id }; writeSave(save); },
    onZukan: async id => { if (!save.zukan.includes(id)) { save.zukan.push(id); writeSave(save); ctx(); } audio.sfx('page'); if (!game.bot) await ui.showZukanCard(id); },
    onInka: async () => {
      if (q.get('ch') === '8') { if (!save.virtues.includes('ichinyo')) gain('ichinyo'); if (!save.cleared.includes(8)) save.cleared.push(8); save.chapter = Math.max(save.chapter, 9); writeSave(save); ctx(); if (!game.bot) await ui.showInka('一如', 'いちにょ', 'ばらばらに学んだものを、分けずに一つとして観る。受けることも任せることも、もとは一つ。<br>― これまでの徳が、少しずつ強く働く'); return; }
      if (q.get('ch') === '7') { if (!save.virtues.includes('yudaneru')) gain('yudaneru'); if (!save.cleared.includes(7)) save.cleared.push(7); save.chapter = Math.max(save.chapter, 8); writeSave(save); ctx(); if (!game.bot) await ui.showInka('委ねる', 'ゆだねる', 'すべてを自分で背負わず、信じて力を抜く。抜いた力の分だけ、流れが運んでくれる。<br>― 大きな隙に返すとき、印可が深く進む'); return; }
      if (q.get('ch') === '6') { if (!save.virtues.includes('zenjo')) gain('zenjo'); if (!save.cleared.includes(6)) save.cleared.push(6); save.chapter = Math.max(save.chapter, 7); writeSave(save); ctx(); if (!game.bot) await ui.showInka('禅定', 'ぜんじょう', '動きたい心を観て、動かずにいる。静かな心は、最後の一瞬に間に合う。<br>― 早く動いてしまっても、心が乱れにくくなる'); return; }
      if (q.get('ch') === '5') { if (!save.virtues.includes('chie')) gain('chie'); if (!save.cleared.includes(5)) save.cleared.push(5); save.chapter = Math.max(save.chapter, 6); writeSave(save); ctx(); if (!game.bot) await ui.showInka('智慧', 'ちえ', '真と幻を見分け、見分けたら迷わず動く。<br>― 同時に来る二つの技の、真の方が見えやすくなる'); return; }
      if (q.get('ch') === '4') { if (!save.virtues.includes('fuse')) gain('fuse'); if (!save.cleared.includes(4)) save.cleared.push(4); save.chapter = Math.max(save.chapter, 5); writeSave(save); ctx(); if (!game.bot) await ui.showInka('布施', 'ふせ', '惜しまずに与える。受け取ったものを抱えこまず、手放して渡す。<br>― 見事のたびに、心が澄みやすくなる'); return; }
      if (q.get('ch') === '3') { if (!save.virtues.includes('shojin')) gain('shojin'); if (!save.cleared.includes(3)) save.cleared.push(3); save.chapter = Math.max(save.chapter, 4); writeSave(save); ctx(); if (!game.bot) await ui.showInka('精進', 'しょうじん', 'たゆまず続ける。うまくいかなくても、また次の一手に向かう。<br>― 崩されても、すぐに構え直せる'); return; }
      if (q.get('ch') === '2') { if (!save.virtues.includes('jikai')) gain('jikai'); if (!save.cleared.includes(2)) save.cleared.push(2); save.chapter = Math.max(save.chapter, 3); writeSave(save); ctx(); if (!game.bot) await ui.showInka('持戒', 'じかい', '決めた戒めを守りぬく。守ると決めた者は、迷わずに動ける。<br>― 受けの構えが崩れにくくなる'); return; }
      if (q.get('ch') === '1') { if (!save.virtues.includes('ninniku')) gain('ninniku'); if (!save.cleared.includes(1)) save.cleared.push(1); save.chapter = Math.max(save.chapter, 2); writeSave(save); ctx(); if (!game.bot) await ui.showInka('忍辱', 'にんにく', '怒りに流されず、受けとめて耐える。<br>― 怒りの火が上がりにくくなる'); return; }
      if (!save.virtues.includes('kokyu')) gain('kokyu');
      if (!save.cleared.includes(0)) save.cleared.push(0);
      save.chapter = Math.max(save.chapter, 1); save.checkpoint = undefined; writeSave(save); ctx();
      if (!game.bot) await ui.showInka('呼吸', 'こきゅう', '阿で開き、吽で閉じる。息が整えば、心は澄み、一手は冴える。<br>― 調息が深くなった（心と体の戻りが速くなる）');
    },
    onDone: () => { void ending(); },
    difficulty: () => save.settings.difficulty,
    virtues: () => {
      // 持っていく徳（三つまで、一如で四つ）＋いつも身についている一如・成道
      const always = save.virtues.filter(v => v === 'ichinyo' || v === 'jodo');
      const pool = save.virtues.filter(v => v !== 'ichinyo' && v !== 'jodo');
      const max = always.includes('ichinyo') ? 4 : 3;
      const carry = (save.carried ?? pool.slice(-max)).filter(v => pool.includes(v)).slice(0, max);
      return [...carry, ...always];
    },
    vr: () => vrActive,
  });

  ui.showLoading(0.02, '紙を広げています');
  await game.load((p, l) => ui.showLoading(p, l));
  applySettings(save.settings);
  ui.hideLoading();

  // ── 絵づくりの調整（?art=1）と案の切り替え（?mode=A|B|C） ──
  if (q.get('mode')) stage.setArt(q.get('mode') as ArtMode);
  if (q.get('artv')) { const v = q.get('artv')!.split(',').map(Number); G.uArt.value.set(v[0] ?? 1, v[1] ?? 1, v[2] ?? 1, v[3] ?? 1); G.uArt2.value.x = v[4] ?? 1; G.uArt2.value.y = v[5] ?? 1; }
  if (q.get('art') === '1') artPanel(stage);

  const titleCam = (t: number) => {
    // 題字：蓮の背中越しに、正面の山門と二尊を見る
    const a = Math.sin(t * 0.06) * 0.6;
    stage.camera.position.set(0.9 + a, 2.3 + Math.sin(t * 0.05) * 0.15, 12.6);
    stage.camera.lookAt(-1.6 + a * 0.3, 4.3, -17); if (stage.camera.fov !== 50) { stage.camera.fov = 50; stage.camera.updateProjectionMatrix(); }
    (G.uFocus.value as THREE.Vector4).set(0, 3, -10, 16);
  };
  const neutral: InputState = input.update();

  async function begin(from: 'begin' | 'jizo' | 'court'): Promise<void> {
    void audio.unlock();
    await ui.wash(true, 900);
    ui.hideTitle(); scr = 'play';
    game.start(from);
    input.setEnabled(true); input.setTouchVisible(true);
    await ui.wash(false, 1200);
    const chB = +(q.get('ch') ?? 0) || 0;
    if (from === 'begin' && !game.bot && chB >= 1) {
      // 第1章以降：その章の名前と、授かる徳だけを示す（序章の導入は繰り返さない）
      const CARDS: [string, string][] = [['', ''], ['第一章　阿修羅', '― 忍辱 ―'], ['第二章　四天王', '― 持戒 ―'], ['第三章　不動明王', '― 精進 ―'], ['第四章　千手観音', '― 布施 ―'],
        ['第五章　文殊・普賢', '― 智慧 ―'], ['第六章　弥勒', '― 禅定 ―'], ['第七章　阿弥陀', '― 委ねる ―'], ['第八章　大日', '― 一如 ―']];
      if (CARDS[chB]) await ui.chapterCard(CARDS[chB][0], CARDS[chB][1], 3400);
    } else if (from === 'begin' && !game.bot) {
      // 導入：坐禅の中で、時と土地を越える旅が始まる
      input.setEnabled(false);
      await ui.subtitle('<ruby>得度<rt>とくど</rt></ruby>して、まだ<ruby>三月<rt>みつき</rt></ruby>。', '蓮', 3200);
      await ui.subtitle('夜明け前の<ruby>坐禅<rt>ざぜん</rt></ruby>で、<br>ふと、息を数えることさえ忘れた。', '', 4200);
      await ui.subtitle('目を開けると、霧の石段。<br>その上で、二尊の師が待っている。', '', 4600);
      input.setEnabled(true);
      await ui.chapterCard('序章　山門', '― 呼吸 ―', 3800);
    }
  }
  async function ending(): Promise<void> {
    const chN = +(q.get('ch') ?? 0) || 0, ch1 = chN === 1;
    if (chN === 8) await ui.chapterCard('第八章　了', '終章「菩提樹の下」は、ただいま制作中です', 5200);
    else if (chN === 7) await ui.chapterCard('第七章　了', '題字の「章を選ぶ」から、第八章「大日 ― 一如」へ進めます', 5200);
    else if (chN === 6) await ui.chapterCard('第六章　了', '題字の「章を選ぶ」から、第七章「阿弥陀 ― 委ねる」へ進めます', 5200);
    else if (chN === 5) await ui.chapterCard('第五章　了', '題字の「章を選ぶ」から、第六章「弥勒 ― 禅定」へ進めます', 5200);
    else if (chN === 4) await ui.chapterCard('第四章　了', '題字の「章を選ぶ」から、第五章「文殊・普賢 ― 智慧」へ進めます', 5200);
    else if (chN === 3) await ui.chapterCard('第三章　了', '題字の「章を選ぶ」から、第四章「千手観音 ― 布施」へ進めます', 5200);
    else if (chN === 2) await ui.chapterCard('第二章　了', '題字の「章を選ぶ」から、第三章「不動明王 ― 精進」へ進めます', 5200);
    else if (ch1) await ui.chapterCard('第一章　了', '題字の「章を選ぶ」から、第二章「四天王 ― 持戒」へ進めます', 5200);
    else await ui.chapterCard('序章　了', '題字の「章を選ぶ」から、第一章「阿修羅 ― 忍辱」へ進めます', 5200);
    // 旅の道筋：いまどこにいて、どこへ向かうのか
    await ui.mandala(chN);
    await ui.wash(true, 1200);
    location.href = location.pathname + (chN ? '' : location.search.replace(/[?&](auto|bot)=[^&]*/g, ''));
  }
  function clearCue(): void { howto.setCue(null); howto.hideRing(); input.highlight(null); }
  function resume(): void { ui.hidePause(); scr = 'play'; audio.setDucked(false); input.setEnabled(true); }
  function pause(): void { if (scr !== 'play' || ui.anyModalOpen) return; scr = 'pause'; clearCue(); ctx(); ui.showPause(); audio.setDucked(true); input.setEnabled(false); }
  addEventListener('bodhi-pause', pause);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

  // ── 静止画モード：止めた絵を、構図を変えて眺める ──
  const ph = { yaw: 0, pitch: 0.2, dist: 8, tgt: new THREE.Vector3() };
  function photoInit(): void {
    const c = stage.camera; ph.tgt.set(G.uFocus.value.x, G.uFocus.value.y, G.uFocus.value.z);
    const d = c.position.clone().sub(ph.tgt); ph.dist = d.length(); ph.yaw = Math.atan2(d.x, d.z); ph.pitch = Math.asin(d.y / ph.dist);
  }
  canvas.addEventListener('wheel', e => { if (scr === 'photo') ph.dist = Math.min(40, Math.max(1.5, ph.dist * (1 + e.deltaY * 0.001))); }, { passive: true });

  // ── VR ──
  let vr: import('./vr').VRRig | null = null;
  const vrSupported = !!navigator.xr && await navigator.xr.isSessionSupported('immersive-vr').catch(() => false);
  async function startVR(): Promise<void> {
    const { enterVR } = await import('./vr');
    void audio.unlock();
    vr = await enterVR(stage, game, audio, () => save.settings, () => { vrActive = false; vr = null; location.reload(); });
    vrActive = true; ui.hideTitle(); scr = 'play'; game.start(save.checkpoint ? 'jizo' : 'begin');
  }

  if (!q.get('auto')) ui.showTitle({ canContinue: !!save.checkpoint || save.cleared.length > 0, vrSupported });

  // ── 主ループ ──
  let last = performance.now(), slow = 0, fast = 0, frames = 0, fpsT = 0, fps = 60;
  const speed = +(q.get('speed') ?? 1);
  stage.renderer.setAnimationLoop(now => {
    const raw = (now - last) / 1000; last = now;
    const dt = Math.min(0.05, Math.max(0.001, raw));
    frames++; fpsT += raw; if (fpsT > 0.5) { fps = frames / fpsT; frames = 0; fpsT = 0; }
    // 画質の自動調整：重ければ解像度から落とす（水彩らしさは最後まで残す）
    if (autoQ && !vrActive && scr === 'play') {
      if (raw > 1 / 45) slow++; else slow = Math.max(0, slow - 1);
      if (raw < 1 / 58) fast++; else fast = 0;
      if (slow > 50 && stage.maxPixelRatio > 0.8) { stage.maxPixelRatio = Math.max(0.8, stage.maxPixelRatio - 0.25); stage.resize(); slow = 0; }
      else if (fast > 900 && stage.maxPixelRatio < 2) { stage.maxPixelRatio += 0.25; stage.resize(); fast = 0; }
    }
    const inp = vr ? vr.input(dt) : input.update();
    if (scr === 'play') {
      const frozen = (ui.anyModalOpen || howto.open) && !vrActive;
      if (!frozen) for (let i = 0; i < speed; i++) game.update(dt, i === 0 ? inp : neutral);
      ui.setHud(game.hud());
      // 字幕が出ている間は、合図と判定を出さない（言葉を優先し、重ねない）
      const subOn = !!uiRoot.querySelector('.bd-sub.is-on');
      const cue = vrActive || subOn ? null : game.cue(); howto.setCue(cue); input.highlight(cue?.action ?? null);
      const js = game.takeJudges();
      if (js.length && !vrActive && !subOn) {
        const r = canvas.getBoundingClientRect();
        const faces = game.faces().map(v => v.project(stage.camera)).filter(p => p.z < 1).map(p => ({ x: (p.x * 0.5 + 0.5) * r.width, y: (-p.y * 0.5 + 0.5) * r.height }));
        for (const j of js) howto.judge(j.text, j.sub, j.kind, faces);
      }
      const tg = vrActive ? null : game.telegraph();
      if (tg) {
        const p = tg.pos.clone().project(stage.camera), r = canvas.getBoundingClientRect();
        const sc = Math.max(0.55, Math.min(1, r.height / 820));
        howto.setRing((p.x * 0.5 + 0.5) * r.width, (-p.y * 0.5 + 0.5) * r.height, tg.k, tg.hot, sc);
      } else howto.hideRing();
      input.showContext(game.nearJizo && game.mode === 'explore' ? '手を合わせる' : null, 'interact');
      if (inp.pressed.pause) pause();
    } else if (scr === 'title') {
      G.uClarity.value = 1; game.idle(dt);
      titleCam(G.uTime.value);
    } else if (scr === 'photo') {
      ph.yaw -= inp.lookX; ph.pitch = Math.min(1.3, Math.max(-0.2, ph.pitch + inp.lookY));
      ph.tgt.x += (inp.moveX * Math.cos(ph.yaw) + inp.moveY * -Math.sin(ph.yaw)) * dt * 4; ph.tgt.z += (-inp.moveX * Math.sin(ph.yaw) + inp.moveY * -Math.cos(ph.yaw)) * dt * 4;
      stage.camera.position.set(ph.tgt.x + Math.sin(ph.yaw) * Math.cos(ph.pitch) * ph.dist, ph.tgt.y + Math.sin(ph.pitch) * ph.dist, ph.tgt.z + Math.cos(ph.yaw) * Math.cos(ph.pitch) * ph.dist);
      stage.camera.lookAt(ph.tgt);
    }
    if (vr) vr.update(dt);
    const c = stage.camera; c.updateMatrixWorld();
    const f = new THREE.Vector3(0, 0, -1).transformDirection(c.matrixWorld), u = new THREE.Vector3(0, 1, 0).transformDirection(c.matrixWorld), p = new THREE.Vector3().setFromMatrixPosition(c.matrixWorld);
    audio.setListener([p.x, p.y, p.z], [f.x, f.y, f.z], [u.x, u.y, u.z]);
    if (q.get('lod') !== '0') Rig.updateLods(stage.camera);
    stage.render();
  });

  // ── 確認用の窓口（自動操作・画面写真） ──
  const api = {
    game, stage, save: () => save, fps: () => fps, info: () => stage.info(),
    state: () => ({ scr, mode: game.mode, phase: game.phase, inka: +game.inka.toFixed(2), mind: +game.mind.toFixed(2), body: +game.body.toFixed(2), pos: game.monk.pos.toArray().map(v => +v.toFixed(1)), stats: game.stats, time: +game.time.toFixed(1), ...('anger' in game ? { anger: +(game as unknown as { anger: number }).anger.toFixed(2), angerLog: (game as unknown as { angerLog: unknown }).angerLog } : {}), ...('petals' in game ? { petals: (game as unknown as { petals: number }).petals, given: (game as unknown as { given: number }).given, petalLog: (game as unknown as { petalLog: unknown }).petalLog } : {}), ...('lamp' in game ? { lamp: +(game as unknown as { lamp: number }).lamp.toFixed(2), lampLog: (game as unknown as { lampLog: unknown }).lampLog } : {}), ...('beads' in game ? { beads: (game as unknown as { beads: number }).beads, preceptLog: (game as unknown as { preceptLog: unknown }).preceptLog } : {}), fps: +fps.toFixed(0), ...stage.info() }),
    begin, pause, ui,
  };
  (window as unknown as { __game: typeof api }).__game = api;
  if (q.get('bot') === '1') game.bot = true;
  if (q.get('rash') === '1') (game as unknown as { rash: boolean }).rash = true;
  if (q.get('auto')) { ui.hideTitle(); await begin(q.get('auto') as 'begin' | 'jizo' | 'court'); }
  if (q.get('ui') === '0') uiRoot.style.display = 'none';
  if (q.get('cam')) { const c = q.get('cam')!.split(',').map(Number); ui.hideTitle(); scr = 'photo'; const d = new THREE.Vector3(c[0] - c[3], c[1] - c[4], c[2] - c[5]); ph.tgt.set(c[3], c[4], c[5]); ph.dist = d.length(); ph.yaw = Math.atan2(d.x, d.z); ph.pitch = Math.asin(d.y / ph.dist); stage.camera.fov = +(q.get('fov') ?? 50); stage.camera.updateProjectionMatrix(); G.uFocus.value.set(0, 3, -8, 14); for (let i = 0; i < 150; i++) game.idle(0.03); setInterval(() => game.idle(0.016), 16); }
}

/** 絵づくりの調整パネル：つまみで強さを変え、設定値を文字で書き出す */
function artPanel(stage: Stage): void {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;right:8px;top:8px;z-index:50;background:#f4efe4ee;color:#2b3350;font:13px "Shippori Mincho",serif;padding:10px 12px;border:1px solid #2b335055;width:230px;max-height:92vh;overflow:auto;pointer-events:auto';
  const items: [string, () => number, (v: number) => void][] = [
    ['にじみ', () => G.uArt.value.x, v => (G.uArt.value.x = v)], ['縁の溜まり', () => G.uArt.value.y, v => (G.uArt.value.y = v)],
    ['粒状感', () => G.uArt.value.z, v => (G.uArt.value.z = v)], ['紙目・かすれ', () => G.uArt.value.w, v => (G.uArt.value.w = v)],
    ['輪郭線', () => G.uArt2.value.x, v => (G.uArt2.value.x = v)], ['彩度', () => G.uArt2.value.y, v => (G.uArt2.value.y = v)],
  ];
  const out = document.createElement('textarea'); out.readOnly = true; out.style.cssText = 'width:100%;height:44px;font:11px monospace;margin-top:6px';
  const write = () => { out.value = `artv=${items.map(i => i[1]().toFixed(2)).join(',')}&mode=${stage.art}`; };
  el.innerHTML = '<b>絵づくりの調整</b>';
  for (const [name, get, set] of items) {
    const row = document.createElement('label'); row.style.cssText = 'display:block;margin-top:6px';
    const val = document.createElement('span'); val.textContent = ' ' + get().toFixed(2);
    const r = document.createElement('input'); r.type = 'range'; r.min = '0'; r.max = '2'; r.step = '0.05'; r.value = String(get()); r.style.width = '100%';
    r.oninput = () => { set(+r.value); val.textContent = ' ' + (+r.value).toFixed(2); write(); };
    row.append(name, val, r); el.append(row);
  }
  const modes = document.createElement('div'); modes.style.marginTop = '8px'; modes.append('作り方の案：');
  for (const m of ['A', 'B', 'C'] as ArtMode[]) { const b = document.createElement('button'); b.textContent = m; b.style.cssText = 'margin:0 3px;padding:4px 10px'; b.onclick = () => { stage.setArt(m); write(); }; modes.append(b); }
  const note = document.createElement('div'); note.style.cssText = 'font-size:11px;margin-top:4px'; note.textContent = 'A=物体シェーダーのみ / B=後処理のみ / C=両方（採用）。下の文字を伝えると、そのまま反映できます。';
  el.append(modes, note, out); write();
  document.body.append(el);
}
