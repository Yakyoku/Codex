// VR 版（M1）：同じ網膜の区画の中に立ち、見回し、歩き、手のビームで治す。VR 中は WebGL 2。
import { setLowModels } from '../core/assets';
import { addRealism } from '../core/realism';
import * as THREE from 'three/webgpu';
import { registerSW } from '../core/sw-register';
registerSW();
import { createRenderer, fitRenderer } from '../core/renderer';
import { detectDevice, DEVICE_LABEL } from '../core/device';
import { Hud } from '../core/hud';
import { GameAudio } from '../core/audio';
import { ZONES, STAGES, stageZones } from '../stages/zone';
import { LINES } from '../data/lines';
import { loadSave, writeSave , setValidZones } from '../core/save';
import { ATLAS } from '../game/ui';
import { PurifyBeam } from '../game/beam';
import { HealFX } from '../game/healfx';
import { WeakSpot, weakModeFor } from '../game/weakspot';
import { BackLight } from '../game/backlight';
import { assistAim, aimLevel } from '../game/aimassist';
const vrAim = aimLevel((() => { try { return localStorage.getItem('ir.aim'); } catch { return null; } })());   // 画面版の設定「狙いの補助」と同じ強さ
import tuning from '../data/tuning.json';
import { haptic } from '../core/feel';
import { speak, voiceSettings, isSpeaking, mouthOpen } from '../core/voice';
import { Diagnosis } from '../game/diagnosis';
import { buildHubModel, faceState } from '../game/hub';
import { startI18n, tr } from '../core/i18n';
import { RESIDENTS } from '../data/residents';
import { residentGeo, sizeInfo, motionOf } from '../game/parade';
import { modelSrc } from '../game/viewer';
import { portraitSVG, akariFaceSVG, opFullSVG, type Mood } from '../game/portraits';

const W = window as unknown as Record<string, unknown>;
const errors: string[] = (W.__irErrors = []) as string[];
addEventListener('error', (e) => errors.push(String(e.message)));
addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)));
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** 世界の中に置く文字パネル（VR では HTML が使えないので、キャンバスに描いて貼る） */
class Panel {
  canvas = document.createElement('canvas'); ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture; mesh: THREE.Mesh;
  constructor(public w: number, public h: number, widthM: number) {
    this.canvas.width = w; this.canvas.height = h; this.ctx = this.canvas.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(widthM, (widthM * h) / w), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
    this.mesh.renderOrder = 60; this.mesh.visible = false;
  }
  wrap(text: string, x: number, y: number, maxW: number, lh: number) {
    // 英語は単語の切れ目で折り返す（日本語は1文字ずつ）
    const parts = /[A-Za-z]{2,} [A-Za-z]/.test(text) ? text.split(/(?<= )/) : [...text];
    let line = ''; for (const ch of parts) { if (line && this.ctx.measureText(line + ch).width > maxW) { this.ctx.fillText(line.trimEnd(), x, y); y += lh; line = ch.trimStart(); } else line += ch; }
    this.ctx.fillText(line, x, y); return y + lh;
  }
  clear(bg = 'rgba(6,11,13,0.86)') { const c = this.ctx; c.clearRect(0, 0, this.w, this.h); c.fillStyle = bg; c.fillRect(0, 0, this.w, this.h); }
}
const FONT = '"IRJP","Hiragino Sans","Yu Gothic UI","Noto Sans JP","Noto Sans CJK JP",sans-serif';

async function main() {
  await startI18n();
  setValidZones(ZONES.map((z) => z.id));
  try { await document.fonts?.load('40px IRJP'); } catch { /* 端末のフォントで描く */ }
  const canvas = $('view') as unknown as HTMLCanvasElement, btn = $('entervr') as HTMLButtonElement, msg = $('vrmsg');
  const device = detectDevice();
  const { renderer, backendLabel } = await createRenderer(canvas, { xr: true });
  renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor'); renderer.xr.setFoveation(1);
  const xs = new URLSearchParams(location.search).get('xrscale'); if (xs) renderer.xr.setFramebufferScaleFactor(Number(xs));   // 確認用：描画解像度を下げる
  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 700);
  // 縮尺：現実の 1m = 1.18µm（身長 1.7m の人が、身長 2µm の潜行士になる）。世界は動かさず、足場（rig）だけを動かす
  const K = tuning.player.height / 1.7;
  const rig = new THREE.Group(); rig.scale.setScalar(K); rig.add(camera); camera.position.set(0, 1.25, 0);
  fitRenderer(renderer, camera, 1.5);
  // 区域：URL の ?zone= か、保存した続きから（画面版と同じ並び）
  const save = loadSave(), Qv = new URLSearchParams(location.search);
  let zi = ZONES.findIndex((z) => z.id === (Qv.get('zone') ?? save.zone ?? 'retina')); if (zi < 0) zi = 0;
  setLowModels(true, ['photo']);   // VR は視細胞の模型も軽い版
  const stage = await (await ZONES[zi].load()).build(renderer, 'vr');
  // VR 版は後処理がないので、区域ごとの明るさのばらつきを、色の変換の露出でそろえる（scripts/measure-exposure-vr.mjs で測った値。?expo で切る）
  if (!new URLSearchParams(location.search).has('expo')) renderer.toneMappingExposure = (tuning as unknown as { exposureVR?: Record<string, number> }).exposureVR?.[ZONES[zi].id] ?? 1;
  const real = addRealism(stage, renderer, 'vr', { grade: true }), realCam = new THREE.Vector3(), vrDir = new THREE.Vector3();   // 探照灯・足もとの影・漂う粒（VR は軽い設定）
  const M = stage.meta;
  stage.scene.add(rig);
  const [SX, SZ] = stage.size;
  rig.position.copy(stage.start.pos).setY(0); rig.rotation.y = Math.PI + stage.start.yaw;
  const audio = new GameAudio(); audio.theme = ZONES[zi].stage; audio.speaking = isSpeaking;

  // 手：硬質なスーツの前腕（右＝浄化の道具、左＝手首の端末）
  const shell = new THREE.MeshStandardMaterial({ color: 0x7c66c4, roughness: 0.28 }), dark = new THREE.MeshStandardMaterial({ color: 0x1c1236, roughness: 0.45 });
  const hands = [0, 1].map((i) => {
    const grip = renderer.xr.getControllerGrip(i), ray = renderer.xr.getController(i);
    const g = new THREE.Group();
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.042, 0.2, 16), shell); arm.rotation.x = Math.PI / 2; arm.position.z = 0.09;
    const fist = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 12), dark); fist.scale.set(1, 0.85, 1.2); fist.position.z = -0.03;
    g.add(arm, fist); grip.add(g); rig.add(grip, ray);
    return { grip, ray, on: false };
  });
  const emitter = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.09, 10), new THREE.MeshBasicMaterial({ color: 0xc9a8ff })); emitter.rotation.x = Math.PI / 2; emitter.position.set(0, 0, -0.07);
  const wrist = new Panel(512, 384, 0.11); wrist.mesh.visible = true; wrist.mesh.rotation.x = -Math.PI / 2; wrist.mesh.position.set(0, 0.046, 0.09);
  // 浄化の光線は画面版と同じもの（VR では少し細く）
  const noiseTex = new THREE.TextureLoader().load('/static/img/noise.webp'); noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
  const purify = new PurifyBeam(noiseTex, 0.8); stage.scene.add(purify.group); const healfx = new HealFX(0.8); stage.scene.add(healfx.group); const weak = new WeakSpot(0.8, weakModeFor(ZONES[zi].stage)); stage.scene.add(weak.group);   // 治った瞬間の光の帯と粒
  const backlight = new BackLight(stage.scene);   // 輪郭を浮かせる逆光（カメラの向こう側から）
  const beamFrom = new THREE.Vector3(), beamTo = new THREE.Vector3();

  // 視界の基準になる動かない枠（バイザーの縁）と、移動中に視野の周辺を暗くする幕
  const rim = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.9, 48), new THREE.MeshBasicMaterial({ color: 0x0a0c0e, fog: false, side: THREE.DoubleSide })); rim.position.z = -0.42; rim.renderOrder = 90; camera.add(rim);
  const vigMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false, side: THREE.DoubleSide });
  const vig = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.64, 48), vigMat); vig.position.z = -0.42; vig.renderOrder = 89; camera.add(vig);
  // VR 酔い（2026-12-09）：一歩ずつ移動・一定の角度で向きを変えるとき、視界が一瞬で飛ぶ。その瞬間だけ視界を暗くして（まばたき）、0.15 秒で戻す
  const blinkMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false });
  const blinkM = new THREE.Mesh(new THREE.CircleGeometry(0.9, 32), blinkMat); blinkM.position.z = -0.41; blinkM.renderOrder = 90; blinkM.visible = false; camera.add(blinkM);
  let blinkO = 0, blinkN = 0, blinkHold = 0; const blink = () => { blinkO = 0.92; blinkN++; };

  // 世界に置くパネル：紹介カード（対象の横）、字幕（視線の少し下に、ゆるやかについてくる）、患者の視界の窓
  const cardP = new Panel(1024, 560, 1.5 * K), subP = new Panel(1024, 300, 1.5 * K), patP = new Panel(640, 360, 1.0 * K);
  let subYaw = 0, subGo = 0, subY = 0, subFresh = true;   // 字幕の板の向き・回りこむ先・高さ
  stage.scene.add(cardP.mesh, subP.mesh, patP.mesh);
  // オペレーターの全身（キャラクター③ 2026-12-10・VR）：区域を治しきると、全身マップの反対側に、全身の姿の板が立ち、2回跳ねて手を振りつづける。
  //   腕の角度を4つ焼きこんだ絵を作りおき、順に描きかえる（板は CSS が効かないため）。板は いつもこちらを向く
  const opP = new Panel(256, 512, 0.6 * K), OP_ANG = [-12, -1, 10, 20], opImg = OP_ANG.map((a) => { const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(opFullSVG(a)); return im; });
  let opT = -1, opF = -1; const opBase = new THREE.Vector3(); stage.scene.add(opP.mesh);
  const pImg = new Image(); pImg.onerror = () => { if (pImg.src.endsWith('.webp')) pImg.src = pImg.src.replace(/\.webp$/, '.jpg'); };   // WebP が読めなければ JPEG に
  pImg.src = M.patient && !['sight', 'conscious'].includes(M.patient) ? `/static/img/patient_${M.patient}.webp` : '/static/img/patient_view.webp';
  let patDrawn = -1;
  function drawPatient(m: number) {
    if (!pImg.complete || !pImg.naturalWidth || Math.abs(m - patDrawn) < 0.02) return; patDrawn = m;
    const c = patP.ctx, k = 1 - m; c.filter = `blur(${(k * 26).toFixed(1)}px) brightness(${0.4 + 0.6 * m}) saturate(${0.35 + 0.65 * m})`; c.drawImage(pImg, 0, 0, patP.w, patP.h); c.filter = 'none';
    const g = c.createRadialGradient(patP.w * 0.46, patP.h * 0.52, 0, patP.w * 0.46, patP.h * 0.52, patP.w * 0.3); g.addColorStop(0, `rgba(20,16,14,${0.85 * k})`); g.addColorStop(1, 'rgba(20,16,14,0)'); c.fillStyle = g; c.fillRect(0, 0, patP.w, patP.h);
    c.fillStyle = '#fff'; c.font = `26px ${FONT}`; c.fillText('患者の視界', 18, patP.h - 18); patP.tex.needsUpdate = true;
  }
  // 目のほかの器官：患者の変化を、見出しと目盛りと一言で見せる（画面版の窓と同じ内容を、VR で読みやすい大きさに）
  const PAT: Record<string, { cap: string; bar: string; col: string; words: [string, string, string] }> = {
    smell: { cap: '患者の感じる におい', bar: 'におい', col: '#ffd0a0', words: ['ほとんど感じない', '少し戻った', 'ほぼ正常'] },
    breath: { cap: '患者の呼吸', bar: '呼吸の深さ', col: '#96ebdc', words: ['浅く速い（22回/分）', '少し深く', '深くゆっくり（15回/分）'] },
    comfort: { cap: '患者のおなかの調子', bar: '食欲', col: '#96ebb4', words: ['痛み・食欲がない', '少し楽に', '落ち着いている'] },
    circulation: { cap: '患者の足の血のめぐり', bar: '足先のあたたかさ', col: '#ffaa6e', words: ['冷たく、脈が弱い', '少し戻った', 'あたたかい・脈がふれる'] },
    rhythm: { cap: '患者の心電図', bar: 'リズムのそろい', col: '#78ffaa', words: ['乱れ（112回/分）', '少し乱れ', '規則正しい（72回/分）'] },
    conscious: { cap: '患者の脳波と、呼びかけへの反応', bar: '反応', col: '#aabeff', words: ['ない', 'かすかに', 'はっきり'] },
  };
  function drawGauge(m: number) {
    const P = PAT[M.patient ?? '']; if (!P || !pImg.complete || !pImg.naturalWidth || Math.abs(m - patDrawn) < 0.02) return; patDrawn = m;
    const c = patP.ctx, w = patP.w, h = patP.h; c.filter = `brightness(${0.3 + 0.35 * m}) saturate(${0.4 + 0.6 * m})`; c.drawImage(pImg, 0, 0, w, h); c.filter = 'none';
    c.fillStyle = 'rgba(8,12,14,.55)'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff'; c.font = `30px ${FONT}`; c.fillText(P.cap, 24, 52);
    c.font = `26px ${FONT}`; c.fillStyle = '#cfd8dc'; c.fillText(P.bar, 24, 150);
    c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(24, 170, w - 48, 26); c.fillStyle = P.col; c.fillRect(24, 170, (w - 48) * (0.08 + 0.92 * m), 26);
    c.fillStyle = '#fff'; c.font = `600 40px ${FONT}`; c.fillText(P.words[m > 0.95 ? 2 : m > 0.3 ? 1 : 0], 24, 270); patP.tex.needsUpdate = true;
  }
  const known = new Set<string>(); const queue: { id: string; at: THREE.Vector3 | null }[] = []; let cardT = 0, subT = 0, cardOn = false;
  function showCard(id: string, at: THREE.Vector3 | null) {
    const e = ATLAS.find((x) => x.id === id); if (!e) { known.add(id); return; } const c = cardP.ctx; cardP.clear(); known.add(id); audio.chime();
    c.fillStyle = '#7fe0d2'; c.fillRect(0, 0, 8, cardP.h); c.font = `26px ${FONT}`; c.fillText('初めて出会ったもの', 48, 60);
    c.fillStyle = '#e9eef2'; c.font = `600 76px ${FONT}`; c.fillText(e.ja, 48, 150); c.fillStyle = '#8fa3ad'; c.font = `30px ${FONT}`; c.fillText(e.en, 48, 198);
    c.fillStyle = '#f2b36b'; c.font = `34px ${FONT}`; let y = cardP.wrap(`${e.size}（${e.compare}）`, 48, 262, 930, 46);
    c.fillStyle = '#e9eef2'; c.font = `40px ${FONT}`; cardP.wrap(e.intro, 48, y + 22, 930, 58); cardP.tex.needsUpdate = true;
    // 対象の横（対象がなければ正面 1.8m 相当）に、こちらを向けて置く
    const head = camera.getWorldPosition(new THREE.Vector3()); const fwd = camera.getWorldDirection(new THREE.Vector3()); fwd.y = 0; fwd.normalize();
    const p = at ? at.clone() : head.clone().addScaledVector(fwd, 1.9 * K);
    if (at) { const side = new THREE.Vector3(fwd.z, 0, -fwd.x); p.addScaledVector(side, -1.0 * K); p.y = head.y + 0.05 * K; const d = p.clone().sub(head); d.y = 0; if (d.length() < 1.5 * K || d.length() > 4 * K) p.copy(head).addScaledVector(d.normalize(), 2.0 * K); }
    cardP.mesh.position.copy(p); cardP.mesh.lookAt(head); cardP.mesh.visible = true; cardT = 8; cardOn = true;
  }
  // 字幕の板の頭に、話し手の似顔絵（キャラクター⑰：画面版と同じ絵。オペレーターは知らせの中身で表情が変わり、4 秒あまりごとにまばたき）
  const faceImg = new Map<string, HTMLImageElement>();
  const faceOf = (key: string, svg: string) => { let im = faceImg.get(key); if (!im) { im = new Image(); im.onload = () => drawSub(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); faceImg.set(key, im); } return im; };
  let subCur = { text: '', who: '', mood: 'normal' as Mood }, subBlink = false, subMouth = 1, vbT = 3, vbOn = false, vbTwice = false, vgT = 1.5, vgX = 0, vgY = 0;   // subMouth：話している間の口の開き（キャラクター㉒）
  let lastFace: HTMLImageElement | null = null;
  function drawSub() {
    if (!subCur.text) return; const c = subP.ctx; subP.clear('rgba(4,7,9,0.72)');
    const ak = subCur.who.includes('灯'), key = ak ? `akari-${subMouth}` : `op-${subCur.mood}-${subBlink ? 1 : 0}-${subMouth}-${vgX}-${vgY}`, im = faceOf(key, ak ? portraitSVG('akari', 'normal', false, subMouth) : portraitSVG('op', subCur.mood, subBlink, subMouth, vgX, vgY));
    c.save(); c.beginPath(); c.arc(92, 96, 64, 0, Math.PI * 2); c.closePath(); c.fillStyle = '#123039'; c.fill(); c.clip(); const ok = im.complete && !!im.naturalWidth; if (ok) lastFace = im; if (ok || lastFace) c.drawImage(ok ? im : (lastFace as HTMLImageElement), 28, 32, 128, 128); c.restore();   // 新しい絵（目線・口）が読みこみ中の一瞬は、前の絵のまま（ちらつき防止）
    c.strokeStyle = subCur.mood.startsWith('joy') ? '#ffc890' : '#7fe0d2aa'; c.lineWidth = 3; c.beginPath(); c.arc(92, 96, 65, 0, Math.PI * 2); c.stroke();
    if (subMouth !== 1) { c.strokeStyle = '#ffc89066'; c.lineWidth = 8; c.beginPath(); c.arc(92, 96, 72, 0, Math.PI * 2); c.stroke(); }   // 話している間：似顔絵のまわりが灯の色にともる（画面版と同じ）
    c.fillStyle = '#ffc890'; c.font = `26px ${FONT}`; c.textAlign = 'center'; c.fillText(tr(subCur.who.replace('● ', '')), 92, 196); c.textAlign = 'left';
    c.fillStyle = '#eef3f5'; c.font = `38px ${FONT}`; subP.wrap(tr(subCur.text), 186, 58, 810, 52); subP.tex.needsUpdate = true;
  }
  function say(text: string, dur = 7, who = '● オペレーター', mood: Mood = 'normal') {
    speak(text);   // 読み上げ（声・速さは画面版の「設定」で選んだもの）
    subP.mesh.userData.off = !voiceSettings.subs; if (subCur.who !== who) lastFace = null; subCur = { text, who, mood }; subBlink = false; subMouth = 1; vgX = vgY = 0; drawSub();
    { const ak = who.includes('灯'); for (const mo of [0.5, 1.2, 1.9]) faceOf(ak ? `akari-${mo}` : `op-${mood}-0-${mo}-0-0`, ak ? portraitSVG('akari', 'normal', false, mo) : portraitSVG('op', mood, false, mo)); }   // 口の開いた絵を先に読みこむ（ちらつき防止）
    subP.mesh.visible = voiceSettings.subs; if (subT <= 0) subFresh = true; subT = dur; }
  function drawWrist(prog: number, scan: boolean) {
    const c = wrist.ctx; wrist.clear('rgba(4,9,11,0.94)'); c.fillStyle = '#8fa3ad'; c.font = `30px ${FONT}`; c.fillText(M.hud.slice(0, 16), 28, 56);
    c.fillStyle = '#e9eef2'; c.font = `300 120px ${FONT}`; c.fillText(`${Math.round(prog * 100)}%`, 28, 190); c.fillStyle = '#ffffff22'; c.fillRect(28, 222, 456, 10);
    const g = c.createLinearGradient(28, 0, 484, 0); g.addColorStop(0, '#f2b36b'); g.addColorStop(1, '#7fe0d2'); c.fillStyle = g; c.fillRect(28, 222, 456 * prog, 10);
    c.fillStyle = scan ? '#7fe0d2' : '#8fa3ad'; c.font = `28px ${FONT}`; c.fillText(scan ? 'スキャン中' : '端末を見るとスキャン', 28, 290);
    if (scan && diag.findings.length) { c.fillStyle = '#ffc070'; c.font = `26px ${FONT}`; diag.findings.slice(0, 2).forEach((f, i) => c.fillText(`病巣${i + 1} ${f.short} ${Math.round(f.dist)}µm`, 28, 332 + i * 34)); }
    else c.fillText(`知覚加速 ×${M.perception ?? tuning.flow.perceptionFactor}`, 28, 340);
    wrist.tex.needsUpdate = true;
  }

  // ---- VR の開始 ----
  const hud = new Hud(`${backendLabel} · VR · ${DEVICE_LABEL[device]}`);
  let session: XRSession | null = null;
  const xr = (navigator as Navigator & { xr?: XRSystem }).xr;
  const supported = !!xr && (await xr.isSessionSupported('immersive-vr').catch(() => false));
  btn.disabled = !supported;
  msg.textContent = supported ? '左スティック：移動　右スティック：向きを変える　右トリガー：浄化　左手首を見る：スキャン　握って引く：泳ぐ　左スティックを押しこむ：目の高さを合わせる　（水晶体では）左トリガー：導きの光'
    : 'このブラウザは VR に対応していません。Meta Quest 3 の標準ブラウザで開いてください。下は確認用の画面表示です（ドラッグで見回し、WASD で移動、F で浄化）。';
  if (!supported) { $('vrui').classList.add('min'); const m2 = document.createElement('div'); m2.className = 'ir-nav'; m2.innerHTML = '<span style="color:var(--dim);font-size:12px">確認モード：ドラッグ＝見回す　WASD＝移動　F＝浄化　Q＝スキャン</span>'; document.body.appendChild(m2); }
  let started = !supported; let t = 0;
  btn.addEventListener('click', async () => {
    if (session) { await session.end(); return; }
    try {
      session = await xr!.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] });
      session.addEventListener('end', () => { session = null; btn.textContent = 'VR で遊ぶ'; W.__irXR = false; });
      await renderer.xr.setSession(session);
      btn.textContent = 'VR を終了'; W.__irXR = true; recalib(); audio.start(); void audio.bed(`/static/audio/${M.id}.m4a`);
      if (!started) { started = true; say(M.arrive, 12, undefined, /止ま|途切れ|傷|濁|たま|弱|苦し|ふさ|詰ま|こわれ|壊れ|枯/.test(M.arrive) ? 'sad2' : 'worry2'); }   // 傷んだ組織を話す語りは悲しい顔（動き⑳ 2026-12-10。画面版はページごと）
    } catch (e) { msg.textContent = 'VR を開始できませんでした：' + String(e); errors.push(String(e)); }
  });
  // 右手・左手は、つながったコントローラーの種類（handedness）で決める
  let right = hands[1], left = hands[0];
  hands.forEach((h) => {
    h.ray.addEventListener('connected', (e) => { const hd = (e as unknown as { data: XRInputSource }).data.handedness; if (hd === 'right') { right = h; h.grip.add(emitter); } if (hd === 'left') { left = h; h.grip.add(wrist.mesh); } });
    h.ray.addEventListener('selectstart', () => (h.on = true)); h.ray.addEventListener('selectend', () => (h.on = false));
  });
  // 確認モード（ヘッドセットなし）：ドラッグで見回し、キーで移動
  const keys = new Set<string>(); let drag = false, yawD = 0, pitchD = 0;
  addEventListener('keydown', (e) => { keys.add(e.code); audio.start(); }); addEventListener('keyup', (e) => keys.delete(e.code));
  canvas.addEventListener('pointerdown', () => (drag = true)); addEventListener('pointerup', () => (drag = false));
  addEventListener('pointermove', (e) => { if (drag && !session) { yawD -= e.movementX * 0.004; pitchD = Math.max(-1.2, Math.min(1.2, pitchD - e.movementY * 0.004)); } });

  const v = new THREE.Vector3(), d = new THREE.Vector3(), hit = new THREE.Vector3(), q = new THREE.Quaternion(), vel = new THREE.Vector3();
  const FLOOR_TAPS: [number, number, number][] = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [0.7, 0.7, 0.7], [-0.7, 0.7, 0.7], [0.7, -0.7, 0.7], [-0.7, -0.7, 0.7]];
  let rigVY = 0, rigF: number | null = null;   // ならした床の高さと、その上下の速さ（ばねで追う）
  let snapReady = true, stepReady = true, finished = false, wristT = 0, scanOn = false, lastProg = -1;
  // 区域を選ぶ（画面版と同じ進み具合を使う）
  { const zs = $('v-zone') as HTMLSelectElement; zs.value = Qv.get('zone') ?? ''; zs.onchange = () => { location.href = `${location.pathname}${zs.value ? `?zone=${zs.value}` : ''}`; }; }
  const moveMode = () => ($('v-move') as HTMLSelectElement).value, vigMax = () => Number(($('v-vig') as HTMLSelectElement).value);
  // 酔いにくさの設定は、次に開いたときも同じにする
  for (const id of ['v-intense', 'v-move', 'v-vig', 'v-turn', 'v-eye', 'v-swim']) {
    const el = $(id) as HTMLSelectElement; try { const v = localStorage.getItem('ir.' + id); if (v) el.value = v; } catch { /* 保存できない */ }
    el.addEventListener('change', () => { try { localStorage.setItem('ir.' + id, el.value); } catch { /* 保存できない */ } });
  }
  // 目の高さ「自動」：VR を始めた直後と左スティックを押しこんだときに、本当の頭の高さを測り、座った標準の目の高さ（1.25）にそろえる。
  //   座っても立っても、寝ころび気味でも、見える高さが同じになる（低すぎる視点・高すぎる視点は酔いのもと）
  let autoLift = 0, calibT = -1, calibSum = 0, calibN = 0, stickWas = false;
  const recalib = () => { calibT = 0; calibSum = 0; calibN = 0; };
  const turnMode = () => ($('v-turn') as HTMLSelectElement).value, eyeLift = () => { const ev = ($('v-eye') as HTMLSelectElement).value; return ev === 'auto' ? autoLift : Number(ev); }, handSwim = () => ($('v-swim') as HTMLSelectElement).value === 'on';
  // 手で泳ぐ：握った手を引くと、その反対へ体が進む（水をかく）。体液の中では高さも変えられる
  let alt = 0; const swimV = new THREE.Vector3(); const prevHand = [new THREE.Vector3(), new THREE.Vector3()]; const gripOn = [false, false];
  hands.forEach((h, i) => { h.ray.addEventListener('squeezestart', () => { gripOn[i] = true; h.grip.getWorldPosition(prevHand[i]); }); h.ray.addEventListener('squeezeend', () => (gripOn[i] = false)); });
  const srcOf = (h: { grip: THREE.Object3D }) => (session ? Array.from(session.inputSources).find((s) => s.handedness === (h === right ? 'right' : 'left')) : undefined);
  // 導きの光（区域B）：左手から前へ向けた、やわらかな暖かい光
  const guide = new THREE.SpotLight(0xffe6c0, 0, 30 * K, 0.35, 0.6, 1.2); guide.position.set(0, 0, -0.05); guide.target.position.set(0, 0, -1);
  hands[0].ray.add(guide, guide.target);
  const diag = new Diagnosis(stage.health, stage.size as [number, number], stage.floorHeight, (x: number, z: number) => stage.causeAt(x, z), 0.8, stage.plugs); stage.scene.add(diag.group);
  let hubVR: Awaited<ReturnType<typeof buildHubModel>> | null = null; const hq = new THREE.Quaternion();
  // 全身マップの顔の窓（キャラクター⑳：画面版の #akf と同じ）。浮かべた人体の頭の横に、灯先生の大きな顔と様子の札。頭へ細い光の線
  const akP = new Panel(720, 300, 0.72 * K), akLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicNodeMaterial({ color: 0xffc890, transparent: true, opacity: 0.55, depthTest: false }));
  akLine.renderOrder = 61; akLine.frustumCulled = false; akLine.visible = false; stage.scene.add(akP.mesh, akLine);
  const AKF_TX: Record<string, string> = { sleep: '眠っています。脳を治すと、表情が戻ってきます', peek: 'ときどき、まぶたが動きます', awake: '目を覚ましました' };
  const akImg = new Map<string, HTMLImageElement>(); let akKey = '';
  const headW = new THREE.Vector3(), akTo = new THREE.Vector3();
  function drawAk(st: 'sleep' | 'peek' | 'awake', blink: boolean, pk: boolean) {
    const key = `${st}-${blink ? 1 : 0}-${pk ? 1 : 0}`; let im = akImg.get(key);
    if (!im) { im = new Image(); im.onload = () => { akKey = ''; }; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(akariFaceSVG(st, blink, pk)); akImg.set(key, im); }
    if (key === akKey || !im.complete || !im.naturalWidth) return; akKey = key;
    const c = akP.ctx; c.clearRect(0, 0, akP.w, akP.h); c.fillStyle = 'rgba(8,14,18,0.8)'; c.beginPath(); c.roundRect(4, 4, akP.w - 8, akP.h - 8, 146); c.fill();
    c.save(); c.beginPath(); c.arc(150, 150, 124, 0, Math.PI * 2); c.clip(); c.drawImage(im, 26, 26, 248, 248); c.restore();
    c.strokeStyle = st === 'awake' ? '#ffc890' : '#ffc89066'; c.lineWidth = 4; c.beginPath(); c.arc(150, 150, 125, 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#ffc890'; c.font = `44px ${FONT}`; c.fillText(tr('灯先生'), 300, 112);
    c.fillStyle = '#c4d2d8'; c.font = `30px ${FONT}`; akP.wrap(tr(AKF_TX[st]), 300, 166, 390, 42); akP.tex.needsUpdate = true;
  }
  let wasHit = false, scanWas = false, diagT = 0, lastStep = -1;
  const healAt = (i: number) => { const pl = stage.plugs[i]; if (pl) healfx.play(new THREE.Vector3(pl.p.x, stage.floorHeight(pl.p.x, pl.p.z), pl.p.z), true); };
  // 手のひらの住人（2026-12-05）：閉塞点がほぐれると、左の手のひらに、話した住人の小さな模型が乗る。上に名前・ひとこと・大きさの札。
  //   のぞきこめる大きさ（約6cm）で、ゆっくり回りながら弾む。9 秒で消える。VR に対応していない確認画面では、視界の右下に出す
  const palm = new THREE.Group(), palmP = new Panel(640, 300, 0.17); palmP.mesh.position.set(0, 0.075, 0); palm.add(palmP.mesh); palm.visible = false; (palmP.mesh.material as THREE.MeshBasicMaterial).depthTest = false; palmP.mesh.renderOrder = 70;   // 体の中の壁に隠れないように
  const palmMat = new THREE.MeshStandardMaterial({ color: 0xe4e0dc, roughness: 0.35 }); let palmM: THREE.Mesh | null = null, palmT = 0;
  async function showPalm(n: number) {
    const r = RESIDENTS[M.id]?.[Math.min(n, 2)], e = r && ATLAS.find((x) => x.id === r[0]); if (!r || !e) return;
    audio.cheer(motionOf(e.id), zi);
    const [geo, si] = await Promise.all([residentGeo(e.id), sizeInfo(e.id)]);
    if (palmM) { palm.remove(palmM); palmM = null; }
    if (geo) { geo.computeBoundingSphere(); palmM = new THREE.Mesh(geo, palmMat); palmM.scale.setScalar(0.03 / Math.max(0.01, geo.boundingSphere!.radius)); palm.add(palmM); }
    palmMat.color.setHex(modelSrc(e.id)?.col ?? (e.id === 'rbc' ? 0x9a1c18 : e.id === 'rpe' ? 0x4a2a1c : 0xe4e0dc));   // 図鑑の模型と同じ色
    const c = palmP.ctx; palmP.clear('rgba(14,30,34,0.96)'); c.strokeStyle = '#7fe8d0'; c.lineWidth = 3; c.strokeRect(2, 2, 636, 296);
    c.fillStyle = '#9ff5e0'; c.font = `600 40px ${FONT}`; c.fillText(tr(e.ja), 150, 62); c.fillStyle = '#eafff9'; c.font = `32px ${FONT}`; const y = palmP.wrap(tr(r[1]), 150, 112, 460, 42);
    if (si) { c.fillStyle = '#ffd9a8'; c.font = `28px ${FONT}`; c.fillText(tr(si.word), 150, Math.min(282, y + 6)); }
    const img = new Image(); img.onload = () => { c.save(); c.beginPath(); c.arc(76, 76, 56, 0, Math.PI * 2); c.clip(); c.drawImage(img, 20, 20, 112, 112); c.restore(); palmP.tex.needsUpdate = true; }; img.src = `/static/img/atlas/${e.id}.webp`;
    palmP.tex.needsUpdate = true; palmP.mesh.visible = true; palm.visible = true; palmT = 9;
  }
  const tickPalm = (dt: number) => {
    if (palmT <= 0) return; palmT -= dt; if (palmT <= 0) { palm.visible = false; return; }
    const host = session ? left.grip : camera; if (palm.parent !== host) { host.add(palm); if (session) palm.position.set(0, 0.07, -0.03); else palm.position.set(0.16, -0.14, -0.45); }
    if (palmM) { palmM.position.y = 0.012 * Math.abs(Math.sin(t * 3.5)); palmM.rotation.y += dt * 0.8; }
    palmP.mesh.lookAt(camera.getWorldPosition(v2));
  };
  const v2 = new THREE.Vector3();
  stage.setOnPlug((i, kind) => {
    if (kind === 'hit' || kind === 'pulse') { if (kind === 'pulse') haptic(srcOf(left), 0.4, 200); return; }
    const rest = stage.plugs.filter((p) => !p.cleared).length; audio.resolve(); purify.burst(); healAt(i); haptic(srcOf(right), 1, 300); haptic(srcOf(left), 0.6, 300);
    say(rest ? `塊がほぐれ、血が流れはじめました。残りの閉塞点は ${rest} か所です。` : 'すべての閉塞点がほぐれました。', 7, undefined, rest ? 'joy' : 'joy2');
    void showPalm(stage.plugs.length - rest - 1);
  });
  let last = performance.now();
  renderer.setAnimationLoop(() => {
    const now = performance.now(); const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
    // 入力
    let mx = 0, my = 0, turn = 0, fire = right.on;
    if (session) for (const src of session.inputSources) {
      const a = src.gamepad?.axes; if (!a) continue; const x = a[2] ?? a[0] ?? 0, y = a[3] ?? a[1] ?? 0;
      if (src.handedness === 'left') { mx = Math.abs(x) > 0.15 ? x : 0; my = Math.abs(y) > 0.15 ? -y : 0; const st = !!src.gamepad?.buttons[3]?.pressed; if (st && !stickWas) recalib(); stickWas = st; } else if (src.handedness === 'right') turn = x;
    } else {
      if (keys.has('KeyW')) my += 1; if (keys.has('KeyS')) my -= 1; if (keys.has('KeyD')) mx += 1; if (keys.has('KeyA')) mx -= 1; fire = keys.has('KeyF');
      camera.rotation.set(pitchD, yawD, 0, 'YXZ');
    }
    if (calibT >= 0) {   // 頭の高さを 1.2 秒ぶん平均して測る（測っている間は前の高さのまま）
      calibT += dt; if (session && camera.position.y > 0.3) { calibSum += camera.position.y; calibN++; }
      if (calibT > 1.2) { calibT = -1; if (calibN > 5) { autoLift = Math.max(-0.8, Math.min(0.6, 1.25 - calibSum / calibN)); if (($('v-eye') as HTMLSelectElement).value === 'auto') say('目の高さを合わせました（左スティックを押しこむと、もう一度合わせます）', 5); } } }
    // 向き：一定の角度ずつ変える（なめらかに回さない）
    if (turnMode() === 'smooth') { if (Math.abs(turn) > 0.2) rig.rotation.y -= turn * 1.2 * dt; }
    else { if (Math.abs(turn) > 0.6 && snapReady) { rig.rotation.y -= Math.sign(turn) * THREE.MathUtils.degToRad(Number(turnMode()) || tuning.vr.snapDeg); snapReady = false; blink(); } if (Math.abs(turn) < 0.3) snapReady = true; }
    // 移動：頭の向きを基準に、水平にだけ進む。加速と減速は穏やかに
    camera.getWorldDirection(d); d.y = 0; d.normalize();
    v.set(d.x * my - d.z * mx, 0, d.z * my + d.x * mx);
    if (moveMode() === 'step' && session) { if (v.length() > 0.7 && stepReady) { rig.position.addScaledVector(v.normalize(), 2.2); stepReady = false; blink(); } if (v.length() < 0.3) stepReady = true; vel.set(0, 0, 0); }
    else { vel.lerp(v.multiplyScalar(tuning.vr.moveSpeed * K * 1.6), Math.min(1, dt * 4)); rig.position.addScaledVector(vel, dt); }
    // 鼻：流れ（粘液の川）に乗ると運ばれる。拍子は手の道具の光で示す
    if (stage.drift) rig.position.addScaledVector(stage.drift(rig.position), dt);
    if (stage.beat) { const b = stage.beat(); (emitter.material as THREE.MeshBasicMaterial).color.setRGB(0.79 + 0.21 * Math.exp(-b * 9), 0.66 + 0.3 * Math.exp(-b * 9), 1); emitter.scale.setScalar(1 + 0.8 * Math.exp(-b * 9)); }
    stage.setDiver?.(rig.position);
    stage.collide?.(rig.position, 0.45 * K);
    rig.position.x = Math.max(-SX / 2 + 14, Math.min(SX / 2 - 14, rig.position.x)); rig.position.z = Math.max(-SZ / 2 + 12, Math.min(SZ / 2 - 12, rig.position.z));
    // 手で水をかく：握っている手の動き（世界の中での移動量）の反対へ、体を押し出す。離すと水の抵抗でゆっくり止まる
    if (session && handSwim()) for (let i = 0; i < 2; i++) {
      if (!gripOn[i]) continue; hands[i].grip.getWorldPosition(v); d.subVectors(v, prevHand[i]);
      if (d.length() < 0.5 * K) swimV.addScaledVector(d, -tuning.vr.swimPull / Math.max(dt, 1e-3) * Math.min(1, dt * 6));
      prevHand[i].copy(v);
    }
    swimV.multiplyScalar(Math.max(0, 1 - dt * tuning.vr.swimDrag));
    const sl = swimV.length(), maxS = tuning.vr.moveSpeed * K * 2.2; if (sl > maxS) swimV.multiplyScalar(maxS / sl);
    rig.position.x += swimV.x * dt; rig.position.z += swimV.z * dt; alt = Math.max(0, Math.min(M.swimCeil ?? tuning.player.swimCeil, alt + swimV.y * dt)); if (alt <= 0 && swimV.y < 0) swimV.y = 0;
    for (let i = 0; i < 2; i++) if (gripOn[i]) hands[i].grip.getWorldPosition(prevHand[i]);   // 体が動いたぶんを差し引く
    // 足場は急に上下させない（床の起伏＋泳いだ高さ＋目の高さの設定）
    //   VR 酔い②（2026-12-08）：床の凸凹をそのまま追うと、歩くだけで視界が上下に揺れていた（視細胞の区域で上下の速さ 最大 1.9m/秒相当）。
    //   足もとのまわり（半径 2.2m 相当）の床の高さをならした値を目指し、ばねのように穏やかに追う（上下の速さは 0.4m/秒相当まで）。
    //   床より下がりすぎるとき（急な上り）は、遅れに応じて追う速さを上げる（急に止めると、かえって揺れる）。
    //   絨毛の区域は、背の高い絨毛の山をならすと遅れが大きく、かえって揺れが増えたので、足もとだけを追う（下の VR 酔い⑥）
    const fx0 = rig.position.x, fz0 = rig.position.z, fh = stage.floorHeight(fx0, fz0), R = 2.2 * K; let fs = fh * 2, fw = 2;
    // VR 酔い⑥（2026-12-08）：絨毛はまわりをならさず足もとの高さだけを、ばねで穏やかに追う（下がってよい量は 0.9）。
    //   scripts/measure-vr-bob.mjs と同じ式で測ると、上下の加速度は 0.58 → 0.39（約3分の1減る）
    // VR 酔い⑧（2026-12-09）：全21区域を同じ式で測ると、プラークだけ上下の加速度が 0.70 と飛び抜けて高かった（ほかは 0.26 以下。山の高さ 7m 相当）。
    //   プラークは下がってよい量を 0.9、ばねを 2.0 にゆるめると 0.70 → 0.24（約3分の1）、上下の速さも最大 1.67 → 1.05 に下がる
    const villi = M.id === 'villi', plaque = M.id === 'plaque', LIM = (plaque ? 0.9 : 0.6) * K;
    {
      if (!villi) for (const [ox, oz, ww] of FLOOR_TAPS) { fs += stage.floorHeight(fx0 + ox * R, fz0 + oz * R) * ww; fw += ww; }
      const wantF = Math.max(fs / fw, fh - LIM);   // 泳いだ高さ（alt）はならさず、床の分だけをならす（上下に泳ぐ速さは変えない）
      if (rigF === null || Math.abs(wantF - rigF) > 6 * K) { rigF = wantF; rigVY = 0; }   // 区域の始めや大きな飛びは、すぐ合わせる
      else { const k = plaque ? 2.0 : 3.0, lag = Math.max(0, fh - rigF) / LIM, cap = 0.4 * K * (1 + 6 * Math.max(0, lag - 0.4));
        rigVY = Math.max(-cap, Math.min(cap, rigVY + (k * k * (wantF - rigF) - 2 * k * rigVY) * dt)); rigF = Math.max(rigF + rigVY * dt, fh - 2 * LIM); }
    }
    rig.position.y = rigF + alt + eyeLift() * K;
    vigMat.opacity += (Math.min(1, (vel.length() + swimV.length()) / (tuning.vr.moveSpeed * K)) * vigMax() - vigMat.opacity) * Math.min(1, dt * 6);
    blinkO = Math.max(blinkHold, blinkO - dt / 0.15); blinkMat.opacity = blinkO; blinkM.visible = blinkO > 0.01;
    rig.updateMatrixWorld(true);
    // 浄化：右手の向きの先の床
    let firing = false;
    if (fire && !finished) {
      const src = session ? right.ray : camera; src.getWorldPosition(v); src.getWorldQuaternion(q); d.set(0, 0, -1).applyQuaternion(q);
      let found = false; for (let s = 0.5; s < tuning.beam.range; s += 0.4) { hit.copy(v).addScaledVector(d, s); if (hit.y <= stage.floorHeight(hit.x, hit.z)) { found = true; break; } }
      if (found) { assistAim(hit, vrAim, !session, (x, z) => stage.health.sample(x, z), (x, z) => stage.floorHeight(x, z)); const hb = stage.health.sample(hit.x, hit.z); if (!wasHit && hb < 0.6) haptic(srcOf(right), 0.6, 90); else if (hb < 0.8 && Math.random() < dt * 4) haptic(srcOf(right), 0.12, 60); stage.heal(hit.x, hit.z, dt); firing = true; if (!session) v.y -= 0.5; beamFrom.copy(v); beamTo.copy(hit); stage.u.beamPos.value.copy(hit); }
    }
    wasHit = firing;
    // 閉塞点の弱いところ（画面版と同じ src/game/weakspot.ts）：光る輪を右手の光で狙うと、ほぐれる力が増す。当てた瞬間に右手が小さく震える
    if (weak.update(dt, stage.plugs, firing, beamTo, stage.floorHeight, camera) && !finished) { stage.heal(weak.pos.x, weak.pos.z, dt * (weak.mode === 'beat' ? 3.2 : 1.6)); if (weak.justHit) { haptic(srcOf(right), 0.5, 70); audio.hit(weak.pos); } }
    // 区域B（水晶体）だけ：左手のトリガーで「導きの光」。手のひらから瞳の光を導き、当てた所の濁りを少しずつ晴らす（光を導く遊びを、手で）
    if (M.id === 'lens' && session) {
      if (guide.parent !== left.ray) left.ray.add(guide, guide.target);   // 左手がどちらのコントローラーか分かってから付け替える
      const on = left.on && !finished; guide.intensity += ((on ? 26 : 0) - guide.intensity) * Math.min(1, dt * 8);
      if (on) { left.ray.getWorldPosition(v); left.ray.getWorldQuaternion(q); d.set(0, 0, -1).applyQuaternion(q);
        for (let s2 = 0.5; s2 < tuning.beam.range; s2 += 0.5) { hit.copy(v).addScaledVector(d, s2); if (hit.y <= stage.floorHeight(hit.x, hit.z)) { stage.heal(hit.x, hit.z, dt * 0.5); if (Math.random() < dt * 3) haptic(srcOf(left), 0.08, 40); break; } } }
    }
    const bo = stage.u.beamOn.value as number; stage.u.beamOn.value = bo + ((firing ? 1 : 0) - bo) * Math.min(1, dt * 10);
    purify.update(dt, beamFrom, beamTo, firing, camera); healfx.update(dt); backlight.update(camera, rig.position);
    // スキャン：左手首の端末を自分の顔に向けている間
    if (session) { left.grip.getWorldQuaternion(q); d.set(0, 1, 0).applyQuaternion(q); left.grip.getWorldPosition(v); camera.getWorldPosition(hit); scanOn = d.dot(hit.sub(v).normalize()) > 0.72; } else scanOn = keys.has('KeyQ');
    const sc = stage.u.scan.value as number; stage.u.scan.value = sc + ((scanOn ? 1 : 0) - sc) * Math.min(1, dt * 4);
    if (scanOn && (!scanWas || (diagT -= dt) <= 0)) { diag.analyze(rig.position.x, rig.position.z); diagT = 1; wristT = 0; lastProg = -1; } scanWas = scanOn; diag.update(dt, scanOn, rig.position.x, rig.position.z);
    stage.update(dt, t, camera);
    camera.getWorldPosition(realCam); real.update(dt, t, rig.position, realCam, Math.min(1, stage.progress() * 1.1)); camera.getWorldDirection(vrDir); audio.listen(realCam, vrDir);
    // 進み具合、紹介、字幕、患者の窓
    const mean = stage.health.mean(), prog = stage.progress();
    const stepNow = Math.floor(prog * 10); if (stepNow > lastStep && lastStep >= 0 && !finished) { audio.restored(stepNow); purify.burst(); healfx.play(beamTo, false); haptic(srcOf(right), 0.8, 160); haptic(srcOf(left), 0.5, 160); } lastStep = Math.max(lastStep, stepNow);
    wristT -= dt; if (wristT <= 0 && (Math.abs(prog - lastProg) > 0.004 || scanOn)) { drawWrist(prog, scanOn); wristT = 0.25; lastProg = prog; }
    if (started) {
      const near = (p: THREE.Vector3, r: number) => Math.hypot(p.x - rig.position.x, p.z - rig.position.z) < r && stage.health.sample(p.x, p.z) > 0.55;
      const enq = (id: string, at: THREE.Vector3 | null) => { if (!known.has(id) && !queue.some((x) => x.id === id)) queue.push({ id, at }); };
      for (const e of stage.encounters(rig.position, t, t * 0.8)) enq(e.id, e.at);
      if (cardOn) { cardT -= dt; if (cardT <= 0) { cardP.mesh.visible = false; cardOn = false; } } else if (queue.length && !firing && subT <= 0) { const x = queue.shift()!; showCard(x.id, x.at); }
    }
    camera.getWorldPosition(v); camera.getWorldDirection(d);
    tickPalm(dt);
    if (subT > 0 && !subCur.who.includes('灯')) { vbT -= dt; if (vbT <= 0) { vbOn = !vbOn; vbT = vbOn ? 0.13 : vbTwice ? 0.16 : 2.2 + Math.random() * 4.3; if (!vbOn) vbTwice = !vbTwice && Math.random() < 0.2; } if (vbOn !== subBlink) { subBlink = vbOn; drawSub(); } }   // まばたき（動き㉑：間隔を毎回変え、2割は2回続ける）
    // 目線（動き㉑ 2026-12-10）：画面版と同じ決め方。0.7〜2.8 秒ごと（まばたきの間に移すことが多い）、話している間は 7 割がこちら。
    //   値は5通り×上下の3段にそろえて、絵の作りおきが増えすぎないようにする
    if (subT > 0 && !subCur.who.includes('灯')) { vgT -= dt; if (vgT <= 0 || (vbOn && vgT < 0.5 && Math.random() < dt * 8)) { const c = Math.random() < (isSpeaking() ? 0.7 : 0.5), a = Math.random();
      const nx = c ? 0 : a < 0.4 ? -0.6 : a < 0.8 ? 0.6 : (Math.random() < 0.5 ? -0.35 : 0.35), ny = c ? 0 : a < 0.8 ? (Math.random() < 0.5 ? -0.1 : 0.1) : 0.4;
      vgT = 0.7 + Math.random() * 2.1; if (nx !== vgX || ny !== vgY) { vgX = nx; vgY = ny; drawSub(); } } }
    if (subT > 0) { const m0 = mouthOpen(), mo = isSpeaking() ? (m0 < 0.25 ? 0.5 : m0 < 0.6 ? 1.2 : 1.9) : 1; if (mo !== subMouth) { subMouth = mo; drawSub(); } }   // 話している間は、声の大きさで口を3段に開け閉め（動き㉑。画像は表情ごとに作りおき）
    // 字幕の板（VR 酔い③）：これまでは頭の向きに毎コマついて回り（上下の向き・小さな揺れまで）、視界の中で板がいつも動いていた。
    //   頭の左右の向きが板から 25° 以上ずれたときだけ、ゆっくり正面へ回りこむ（遊び＝不感帯）。高さは頭の上下の小さな揺れを拾わないようゆっくり合わせ、板は傾けずまっすぐ立てる
    if (subT > 0) { subT -= dt; const hy = Math.atan2(d.x, d.z);
      if (subFresh) { subYaw = subGo = hy; subY = v.y - 0.55 * K; subFresh = false; }
      let dd = Math.atan2(Math.sin(hy - subYaw), Math.cos(hy - subYaw)); if (Math.abs(dd) > 0.44) subGo = hy;
      dd = Math.atan2(Math.sin(subGo - subYaw), Math.cos(subGo - subYaw)); subYaw += dd * Math.min(1, dt * 3);
      subY += (v.y - 0.55 * K - subY) * Math.min(1, dt * 1.2);
      subP.mesh.position.set(v.x + Math.sin(subYaw) * 1.7 * K, subY, v.z + Math.cos(subYaw) * 1.7 * K); subP.mesh.lookAt(v.x, subY, v.z);
      if (subT <= 0) subP.mesh.visible = false; }
    { const SZ2 = stageZones(ZONES[zi].stage), si2 = SZ2.indexOf(ZONES[zi]), m = (si2 + prog) / SZ2.length; if (!M.patient || M.patient === 'sight') drawPatient(m); else drawGauge(m); }
    if (!finished && prog >= 1) {
      finished = true; stage.health.setAll(1); audio.resolve(); audio.finale();
      const SZS = stageZones(ZONES[zi].stage), next = SZS[SZS.indexOf(ZONES[zi]) + 1]; writeSave({ done: [...new Set([...(loadSave().done ?? []), M.id])], zone: next ? next.id : M.id });
      const st = STAGES.find((x) => x.id === ZONES[zi].stage), finale = !next && st === STAGES[STAGES.length - 1];
      // 最後の器官（脳）を治しきったら、灯先生の言葉（画面版の締めくくりの、最初と最後）
      if (finale) { say(`${M.done}${LINES.wakeLast}`, 10, undefined, 'joy2'); setTimeout(() => say(LINES.end1, 10, '● 灯先生'), 11000); setTimeout(() => say(LINES.end8, 12, '● 灯先生'), 22000); }
      else say(M.done + (next ? `次は ${next.name}。VR を終えて「次の区域へ」を押してください。` : `「${st?.ja}」の治療が終わりました。目の前の全身マップで、治した器官が脈打ちます。`), 14, undefined, 'joy2');
      // 全身マップ：目の前に、立体の人体を浮かべる（治した器官が脈打つ）。のぞき込める大きさで
      void buildHubModel(loadSave()).then((hm) => {
        const side = new THREE.Vector3(d.z, 0, -d.x);
        hm.group.scale.setScalar(0.55 * K); hm.group.position.copy(v).addScaledVector(d, 1.3 * K).addScaledVector(side, 0.9 * K); hm.group.position.y -= 0.9 * K;
        hm.group.lookAt(v.x, hm.group.position.y, v.z); stage.scene.add(hm.group);
        hubVR = hm;   // 動きは毎コマの更新で（VR 中は画面の requestAnimationFrame が動かないため）
      });
      { const side = new THREE.Vector3(d.z, 0, -d.x).normalize(), fl = new THREE.Vector3(d.x, 0, d.z).normalize(); opBase.copy(v).addScaledVector(fl, 1.4 * K).addScaledVector(side, -0.95 * K); opBase.y = v.y - 0.45 * K; opT = 0; opF = -1; opP.mesh.visible = true; }   // オペレーターの全身（キャラクター③）
      if (next) { const b = document.createElement('button'); b.className = 'btn'; b.textContent = `次の区域へ（${next.name}）`; b.onclick = () => (location.href = `${location.pathname}?zone=${next.id}`); $('vrui').appendChild(b); }
      d.y = 0; d.normalize(); patP.mesh.position.copy(v).addScaledVector(d, 1.8 * K); patP.mesh.position.y += 0.1 * K; patP.mesh.lookAt(v); patP.mesh.scale.setScalar(1.6); patP.mesh.visible = true;   // プレイヤーは動かさず、窓を目の前に出す
    }
    if (opT >= 0) { opT += dt; const k = Math.floor((Math.sin(opT * Math.PI / 0.55) * 0.5 + 0.5) * 3.999), hop = opT < 1.1 ? Math.abs(Math.sin(opT * Math.PI / 0.55)) * 0.07 * K : 0, rise = Math.min(1, opT / 0.4);
      if (k !== opF && opImg[k].complete && opImg[k].naturalWidth) { opF = k; opP.ctx.clearRect(0, 0, 256, 512); opP.ctx.drawImage(opImg[k], 0, 0, 256, 512); opP.tex.needsUpdate = true; }
      opP.mesh.position.set(opBase.x, opBase.y - (1 - rise) * 0.15 * K + hop, opBase.z); opP.mesh.lookAt(v.x, opP.mesh.position.y, v.z); (opP.mesh.material as THREE.MeshBasicMaterial).opacity = rise; }
    if (hubVR) { hubVR.t.value += dt; camera.getWorldQuaternion(hq); for (const m of hubVR.marks) m.mesh.quaternion.copy(hq); hubVR.group.rotation.y += dt * 0.15; }
    if (hubVR) {   // 顔の窓：頭の横（視界のまん中の側）に浮かべ、こちらを向かせる（模型と同じ時刻で表情を変える）
      const f = faceState(hubVR); drawAk(f.st, f.blink, f.peek);
      hubVR.group.localToWorld(headW.copy(hubVR.head)); const side = akTo.set(v.z - headW.z, 0, headW.x - v.x).normalize();
      akP.mesh.position.copy(headW).addScaledVector(side, 0.55 * K); akP.mesh.position.y += 0.16 * K; akP.mesh.lookAt(v); akP.mesh.visible = akKey !== '';
      const g = akLine.geometry.attributes.position as THREE.BufferAttribute; akTo.copy(headW).sub(akP.mesh.position).setY(0).normalize().multiplyScalar(0.3 * K).add(akP.mesh.position);   // 窓の頭がわのふちから
      g.setXYZ(0, akTo.x, akTo.y, akTo.z); g.setXYZ(1, headW.x, headW.y, headW.z); g.needsUpdate = true; akLine.visible = akP.mesh.visible;
    }
    audio.update(mean, stage.flowing(), firing, stage.u.heartPhase.value as number);
    renderer.render(stage.scene, camera);
    hud.tick(); W.__irFrames = ((W.__irFrames as number) || 0) + 1;
  });
  W.__stage = stage; W.__rig = rig; W.__renderer = renderer; W.__blink = () => { blink(); return blinkO; }; W.__blinkO = () => blinkO; W.__blinkN = () => blinkN; W.__blinkHold = (o: number) => { blinkHold = o; };   // 確認用：まばたきの濃さを止める W.__calib = (y: number) => { autoLift = Math.max(-0.8, Math.min(0.6, 1.25 - y)); return autoLift; }; W.__palm = showPalm; W.__say = say; W.__subCanvas = subP.canvas; W.__akCanvas = akP.canvas;
  W.__irReady = { backend: backendLabel, supported };
}
main().catch((e) => { errors.push(String(e)); console.error(e); });
