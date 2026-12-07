// 音の仕組み（Web Audio API）。素材ファイルは使わず、その場で合成する（容量 0）。
// 土の活力（0〜1）ひとつで、乾いた音（風と砂）→ 湿った音（しずく、ピアノの単音、澄んだ和音）へ移る。
// ブラウザの決まりで、音は最初のクリック（「クリックして開始」）のあとにしか鳴らせない。

type Mode = 'soil' | 'surface';
export interface AudioEngine {
  start(): void;
  setVitality(v: number): void;
  setMode(m: Mode): void;
  /** 地上の場面の成長（0〜1）。子葉が開く瞬間に和音を開く */
  setGrowth(g: number): void;
  chime(): void;
  /** 効果音：水をまく、水の橋がつながる、乾きの風、区画の目覚め */
  fx(kind: 'pour' | 'link' | 'wind' | 'awake' | 'right' | 'wrong'): void;
  /** つながっている水の橋（つながった順）。値は区域（0＝A 細菌、1＝B コルポダ、2＝C 種の岸）。1 本ごとに旋律の音が 1 つ増え、区域で楽器が変わる */
  setBridges(zones: number[]): void;
  /** 旋律の k 番目の音が、delay 秒後に鳴る（同じ瞬間に、その橋を光らせるため） */
  onNote: ((k: number, delay: number) => void) | null;
  /** 近くにいる生き物（0〜1）：細菌のさざめき、コルポダの繊毛の音、クマムシの足音。panC・panT は左右の向き（−1＝左、1＝右） */
  setNear(bact: number, colp: number, tardi: number, panC?: number, panT?: number): void;
  /** 音の出し方：テレビ（左右を狭め、強めに圧縮して小さな音量でも聞こえる）／ヘッドホン（左右を広く）／VR */
  setOutput(o: 'tv' | 'phones' | 'vr'): void;
  /** 読み上げの間は、音楽と環境音を下げて、声を聞き取りやすくする */
  duck(on: boolean): void;
  /** 山場（乾きの風）の緊張の層（0〜1） */
  setTension(k: number): void;
  /** 根がきしむ音（強さ 0〜1。種の根が伸びるときに） */
  creak(k: number): void;
  /** 地上の場面の本物の録音（鳥・虫）。読み込んでおき、地上で、ときどき、ちがう方向から鳴らす。出所は Docs/LICENSES.md */
  setSurfaceSamples(list: { url: string; kind: 'bird' | 'insect'; gain: number }[]): void;
  /** 地上の録音を鳴らしたとき（どの録音か、左右の向き −1〜1、長さ 秒）。字幕と、VR で鳴いた方を向く遊びに使う */
  onSample: ((url: string, pan: number, sec: number) => void) | null;
  /** 菌糸の上を滑る速さ（0〜1）：やわらかい管の表面をこする音と、風を切るような音 */
  setRide(k: number): void;
  /** 自分がつないだ順の旋律（区域の列）を、通して鳴らす。長さ（秒）を返す */
  playSong(zones: number[]): number;
  /** 目覚め：重なってきた単音が、1 つの和音にまとまる */
  awaken(): void;
  setMuted(m: boolean): void;
  /** タブが隠れたときに止め、戻ったら再開する（消音の設定とは別） */
  pause(p: boolean): void;
  muted: boolean;
  /** 確認用：いまの橋の本数と、目覚めの和音が鳴ったか */
  state(): { bridges: number; awoken: boolean; running: boolean; samples: number };
  update(dt: number): void;
}

// ステージ1の主題：ピアノの単音。ペンタトニック（D の音階）で、どの音が重なっても濁らない
const SCALE = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0];
const CHORD = [146.83, 220.0, 293.66, 369.99, 440.0, 587.33]; // D の和音（開いた配置）

// 水の橋の旋律：橋が 1 本つながるごとに、この順で音が 1 つずつ加わる（最初は 1 音、8 本で 8 音のフレーズ）
const MOTIF = [0, 4, 2, 5, 3, 7, 4, 8, 6, 5, 7, 8].map((i) => SCALE[i]);
// 根の旋律：根がきしむたびに 1 音ずつ長くなり（土の中）、地上で芽が開く瞬間の和音は、この旋律から始まる（下で起きたことが、上の芽になる）
const ROOTM = [0, 3, 2, 4, 5].map((i) => SCALE[i] / 2);

function noiseBuffer(ctx: AudioContext, sec: number, color: 'white' | 'brown' | 'pink') {
  const n = Math.floor(ctx.sampleRate * sec), buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch); let last = 0, b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (color === 'white') d[i] = w;
      else if (color === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else { b0 = 0.997 * b0 + w * 0.029591; b1 = 0.985 * b1 + w * 0.032534; b2 = 0.95 * b2 + w * 0.048056; d[i] = (b0 + b1 + b2 + w * 0.05) * 0.9; }
    }
  }
  return buf;
}

/** 部屋の響き（土の中のこもった空間）：減衰する雑音から作るインパルス応答 */
function reverbBuffer(ctx: AudioContext, sec: number, damp: number) {
  const n = Math.floor(ctx.sampleRate * sec), buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); let lp = 0; for (let i = 0; i < n; i++) { lp += (Math.random() * 2 - 1 - lp) * damp; d[i] = lp * Math.pow(1 - i / n, 3); } }
  return buf;
}

/** iPhone・iPad の Safari では、Web Audio の音は消音モードのときに鳴らない。
 *  音声セッションの種類を「再生」にすると、消音モードでも鳴る（動画アプリと同じ扱い）。古い OS 向けに、無音の <audio> を流す方法も併用する。 */
let unlocked = false;
function unlockIOS() {
  if (unlocked) return; unlocked = true;
  try { const as = (navigator as unknown as { audioSession?: { type: string } }).audioSession; if (as) as.type = 'playback'; } catch { /* noop */ }
  try {
    // 0.1 秒の無音の WAV（その場で作る）を、くり返し再生する
    const sr = 8000, n = 800, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
    const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
    const el = document.createElement('audio'); el.src = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' })); el.loop = true; el.setAttribute('playsinline', ''); el.volume = 0.01;
    void el.play().catch(() => { /* 対応していない場合は何もしない */ });
  } catch { /* noop */ }
}

export function createAudio(): AudioEngine {
  let ctx: AudioContext | null = null;
  let master: GainNode, music: GainNode, sfx: GainNode, verb: ConvolverNode, verbIn: GainNode;
  let dryBed: GainNode, wetBed: GainNode, surfBed: GainNode, under: BiquadFilterNode, rainLp: BiquadFilterNode, windBp: BiquadFilterNode, leafBp: BiquadFilterNode;
  let vit = 0, mode: Mode = 'soil', growth = 0, chordDone = false, noteT = 1.5, bridges = 0, zones: number[] = [], motifT = 2, awoken = false, nb = 0, nc = 0, nt = 0, fizzT = 0, stepT = 0, stepL = false, cilia: GainNode | null = null, rideG: GainNode | null = null, rideBp: BiquadFilterNode | null = null, rideK = 0, creakN = 0, surfSamples: { buf: AudioBuffer | null; kind: 'bird' | 'insect'; gain: number; url: string }[] = [], birdT = 4, bugT = 9, panC = 0, panT = 0, width = 1, tension = 0, tenseG: GainNode | null = null, strG: GainNode | null = null, ciliaPan: StereoPannerNode | null = null, comp: DynamicsCompressorNode | null = null, bedBus: GainNode | null = null, dripT = 0.8, grainT = 0.2, gust = 0;
  const api: AudioEngine = {
    muted: false,
    state: () => ({ bridges, awoken, running: !!ctx && ctx.state === 'running', samples: surfSamples.filter((x) => x.buf).length }),
    start() {
      unlockIOS();
      if (ctx) { void ctx.resume(); return; }
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext; if (!AC) return;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = api.muted ? 0 : 1.0;
      // 小さな音量でも大事な音が聞こえるように、全体を軽く圧縮する
      comp = ctx.createDynamicsCompressor(); comp.threshold.value = -24; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.3;
      master.connect(comp).connect(ctx.destination);
      verb = ctx.createConvolver(); verb.buffer = reverbBuffer(ctx, 3.2, 0.25); verbIn = ctx.createGain(); verbIn.gain.value = 0.5; verbIn.connect(verb).connect(master);
      music = ctx.createGain(); music.gain.value = 0.9; music.connect(master); music.connect(verbIn);
      sfx = ctx.createGain(); sfx.gain.value = 1.0; sfx.connect(master); sfx.connect(verbIn);
      // 土の中の音は、地面を通して聞こえるので高い音が削れる
      bedBus = ctx.createGain(); bedBus.gain.value = 1; bedBus.connect(master);
      // 確認スクリプト（check-sfx-loudness）が、音楽と効果音を分けて測れるように、まとめ役の音量のつまみを見えるところに置く
      (globalThis as unknown as Record<string, unknown>).__audioBus = { music, sfx, bedBus };
      under = ctx.createBiquadFilter(); under.type = 'lowpass'; under.frequency.value = 2600; under.Q.value = 0.3; under.connect(bedBus);
      const loop = (buf: AudioBuffer, gain: number, dest: AudioNode, rate = 1) => { const s = ctx!.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; const g = ctx!.createGain(); g.gain.value = gain; s.connect(g).connect(dest); s.start(); return g; };
      const brown = noiseBuffer(ctx, 6, 'brown'), pink = noiseBuffer(ctx, 5, 'pink'), white = noiseBuffer(ctx, 4, 'white');
      // 乾いた土：頭上を渡るくぐもった風（低い帯域の雑音が、ゆっくり強弱する）
      dryBed = ctx.createGain(); dryBed.gain.value = 0; dryBed.connect(under);
      windBp = ctx.createBiquadFilter(); windBp.type = 'bandpass'; windBp.frequency.value = 700; windBp.Q.value = 0.5; windBp.connect(dryBed);
      loop(pink, 1.4, windBp);
      // 湿った土：頭上から響く、くぐもった雨のような水の気配
      wetBed = ctx.createGain(); wetBed.gain.value = 0; wetBed.connect(under);
      rainLp = ctx.createBiquadFilter(); rainLp.type = 'lowpass'; rainLp.frequency.value = 1800; rainLp.connect(wetBed);
      loop(pink, 0.5, rainLp);
      // 地上：風と、葉ずれ（高めの帯域の雑音）
      surfBed = ctx.createGain(); surfBed.gain.value = 0; surfBed.connect(master);
      const surfWind = ctx.createBiquadFilter(); surfWind.type = 'bandpass'; surfWind.frequency.value = 800; surfWind.Q.value = 0.4; surfWind.connect(surfBed); loop(pink, 0.9, surfWind, 1.0);
      // 開始の合図：鳴っていることがすぐ分かるように、静かな和音を1つ
      setTimeout(() => { if (ctx) [293.66, 440, 587.33].forEach((f, i) => piano(f, ctx!.currentTime + 0.05 + i * 0.12, 0.22, 5)); }, 300);
      // コルポダの繊毛：帯域をしぼった雑音を、毎秒 7 回ほど細かく揺らす
      { const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1700; bp.Q.value = 2.5; cilia = ctx.createGain(); cilia.gain.value = 0;
        const trem = ctx.createGain(); trem.gain.value = 0.6; const lfo = ctx.createOscillator(); lfo.frequency.value = 7; const lg = ctx.createGain(); lg.gain.value = 0.4; lfo.connect(lg).connect(trem.gain); lfo.start();
        ciliaPan = ctx.createStereoPanner(); loop(pink, 0.8, bp); bp.connect(trem).connect(cilia).connect(ciliaPan).connect(sfx); }
      // 山場の層：低い D の脈（心臓の鼓動のように、ゆっくり強弱する）
      { tenseG = ctx.createGain(); tenseG.gain.value = 0; tenseG.connect(music); const beatG = ctx.createGain(); beatG.gain.value = 0.6; beatG.connect(tenseG); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 400; lp.connect(beatG);
        for (const f of [73.42, 73.9, 110]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const og = ctx.createGain(); og.gain.value = 0.12; o.connect(og).connect(lp); o.start(); }
        const beat = ctx.createOscillator(); beat.frequency.value = 1.1; const bg = ctx.createGain(); bg.gain.value = 0.4; beat.connect(bg).connect(beatG.gain); beat.start(); }
      // 山場の弦の層（2026-12-03、自己評価「音」）：低い脈の上に、弦のような持続音（D・A・D）を、緊張に合わせてゆっくり重ねる。
      // のこぎり波を 2 本ずつわずかにずらして重ね（合奏の厚み）、高い倍音を削って、ゆるいビブラートをかける
      { strG = ctx.createGain(); strG.gain.value = 0; strG.connect(music); const lp2 = ctx.createBiquadFilter(); lp2.type = 'lowpass'; lp2.frequency.value = 900; lp2.Q.value = 0.4; lp2.connect(strG);
        const vib = ctx.createOscillator(); vib.frequency.value = 4.8; const vibG = ctx.createGain(); vibG.gain.value = 3; vib.connect(vibG); vib.start();
        for (const f of [146.83, 220, 293.66]) for (const dc of [-5, 5]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = dc; vibG.connect(o.detune); const og = ctx.createGain(); og.gain.value = 0.05; o.connect(og).connect(lp2); o.start(); } }
      // 菌糸の滑走：帯域をしぼった雑音。速いほど高く、大きく
      { rideBp = ctx.createBiquadFilter(); rideBp.type = 'bandpass'; rideBp.frequency.value = 400; rideBp.Q.value = 1.2; rideG = ctx.createGain(); rideG.gain.value = 0; loop(pink, 1.0, rideBp); rideBp.connect(rideG).connect(sfx); }
      loadSamples();
      leafBp = ctx.createBiquadFilter(); leafBp.type = 'bandpass'; leafBp.frequency.value = 3800; leafBp.Q.value = 0.8; leafBp.connect(surfBed); loop(white, 0.09, leafBp);
    },
    setVitality(v) { vit = Number.isFinite(v) ? v : 0; },
    setMode(m) { if (m !== mode) { mode = m; growth = 0; chordDone = false; } },
    setGrowth(g) { growth = g; },
    pause(p) { if (!ctx) return; if (p) void ctx.suspend(); else void ctx.resume(); },
    onNote: null, onSample: null,
    setBridges(zs) {
      const n = Math.min(MOTIF.length, zs.length);
      if (ctx && n > bridges) {   // 新しい音：まず加わった音を少し強く鳴らし、すぐ後に、増えたフレーズを通して聞かせる
        const t = ctx.currentTime; voice(zs[n - 1], MOTIF[n - 1], t + 0.05, 0.24, 5); api.onNote?.(n - 1, 0.05); motifT = 1.6;
      }
      bridges = n; zones = zs.slice(0, n);
    },
    setRide(k) { rideK = fin(k); },
    setNear(b, c, d, pc = 0, pt = 0) { nb = fin(b); nc = fin(c); nt = fin(d); panC = Math.max(-1, Math.min(1, pc || 0)); panT = Math.max(-1, Math.min(1, pt || 0)); },
    setOutput(o) { width = o === 'tv' ? 0.45 : 1; if (comp && ctx) { comp.threshold.setTargetAtTime(o === 'tv' ? -32 : -24, ctx.currentTime, 0.2); comp.ratio.setTargetAtTime(o === 'tv' ? 7 : 4, ctx.currentTime, 0.2); } },
    duck(on) { if (ctx && music && bedBus) { const t = ctx.currentTime; music.gain.setTargetAtTime(on ? 0.4 : 0.9, t, on ? 0.15 : 0.8); bedBus.gain.setTargetAtTime(on ? 0.45 : 1, t, on ? 0.15 : 0.8); } },
    setTension(k) { tension = fin(k); },
    setSurfaceSamples(list) { surfSamples = list.map((x) => ({ ...x, buf: null })); loadSamples(); },
    creak(k) {
      if (!ctx) return; const t = ctx.currentTime, v = fin(k);
      // 根がきしむ：細い帯域の雑音が低くゆっくり滑り、こすれる細かい脈（引っかかっては滑る）が重なる
      const src = ctx.createBufferSource(); src.buffer = noiseBuffer(ctx, 1.6, 'brown'); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 9; bp.frequency.setValueAtTime(260, t); bp.frequency.exponentialRampToValueAtTime(120, t + 1.4);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.7 * v, t + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
      const am = ctx.createGain(); am.gain.value = 0.5; const lfo = ctx.createOscillator(); lfo.type = 'square'; lfo.frequency.setValueAtTime(18, t); lfo.frequency.linearRampToValueAtTime(9, t + 1.4); const lg = ctx.createGain(); lg.gain.value = 0.5; lfo.connect(lg).connect(am.gain);
      src.connect(bp).connect(am).connect(g).connect(under); src.start(t); src.stop(t + 1.6); lfo.start(t); lfo.stop(t + 1.6);
      creakN = Math.min(ROOTM.length, creakN + 1); ROOTM.slice(0, creakN).forEach((f, i) => piano(f, t + 1.4 + i * 0.5, 0.13 * (0.6 + v * 0.4), 4));   // きしみのあとに、根の旋律（段ごとに 1 音ずつ長く）
    },
    playSong(zs) {
      if (!ctx || !zs.length) return 0; const t = ctx.currentTime + 0.1, step = 0.36;
      zs.forEach((z, k) => voice(z, MOTIF[k % MOTIF.length] * (k >= MOTIF.length ? 2 : 1), t + k * step, 0.2, 3.5));
      const end = t + zs.length * step + 0.3; CHORD.forEach((f, i) => piano(f, end + i * 0.05, 0.16, 7));
      return zs.length * step + 3;
    },
    awaken() {
      if (!ctx || awoken) return; awoken = true; const t = ctx.currentTime;
      // ここまでの単音を速く重ね、低い D の和音に解決する
      MOTIF.slice(0, Math.max(3, bridges)).forEach((f, i) => piano(f, t + i * 0.07, 0.12, 6));
      CHORD.forEach((f, i) => piano(f, t + 0.7 + i * 0.05, 0.2, 8));
      bell(1174.66, t + 0.9, 0.05, 4, sfx);
      // 目覚めの弦：和音にあわせて、弦の層が 1 オクターブ上まで広がって満ち、8 秒かけて静まる
      { const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t + 0.6); g.gain.exponentialRampToValueAtTime(0.11, t + 2.6); g.gain.exponentialRampToValueAtTime(0.0001, t + 10.5); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1600; lp.connect(g).connect(music);
        for (const f of [293.66, 369.99, 440, 587.33]) for (const dc of [-6, 6]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = dc; const og = ctx.createGain(); og.gain.value = 0.06; o.connect(og).connect(lp); o.start(t + 0.6); o.stop(t + 11); } }
    },
    setMuted(m) { api.muted = m; if (ctx) master.gain.setTargetAtTime(m ? 0 : 1.0, ctx.currentTime, 0.1); },
    chime() {
      // 新しい生き物の紹介：短く上品な2音（鐘のような倍音）
      if (!ctx) return; const t = ctx.currentTime;
      [[880, 0], [1318.5, 0.16]].forEach(([f, dt]) => bell(f, t + dt, 0.095, 2.2, sfx));
    },
    // 2026-12-07：効果音の大きさを数で測ってそろえた（scripts/check-sfx-loudness.mjs）。水をまく音を少し上げ、根のきしむ音（あとの根の旋律も）を上げ、つながる音・新しい生き物の音を約 2 dB 下げた。まちがいの音は正解の音より少し小さく（責めない）
    fx(kind) {
      if (!ctx) return; const t = ctx.currentTime;
      if (kind === 'pour') { for (let k = 0; k < 4; k++) bell(1100 + Math.random() * 900, t + k * 0.06 + Math.random() * 0.03, 0.09, 0.35, sfx); }          // ぽたぽたと落ちる水
      else if (kind === 'link') { [[587.33, 0], [739.99, 0.1], [880, 0.2], [1174.66, 0.32]].forEach(([f, d]) => bell(f, t + d, 0.09, 1.8, sfx)); }           // 上っていく 4 音：つながった
      // 「考えてみよう」の予想（2026-12-06）：正解は明るく上がる 3 音。まちがいは責めない、低くやわらかい 1 音
      else if (kind === 'right') { [[1046.5, 0], [1318.5, 0.08], [1568, 0.16]].forEach(([f, d]) => bell(f, t + d, 0.08, 1.2, sfx)); }
      else if (kind === 'wrong') { bell(392, t, 0.08, 0.6, sfx); }
      else if (kind === 'awake') { [[440, 0], [659.25, 0.18]].forEach(([f, d]) => bell(f, t + d, 0.08, 2.6, sfx)); }
      else { const src = ctx.createBufferSource(); src.buffer = noiseBuffer(ctx, 3, 'pink'); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(500, t); bp.frequency.linearRampToValueAtTime(1500, t + 1.4); bp.frequency.linearRampToValueAtTime(600, t + 3); bp.Q.value = 0.8;
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5, t + 1.2); g.gain.linearRampToValueAtTime(0.0001, t + 3); src.connect(bp); bp.connect(g); g.connect(sfx); src.start(t); src.stop(t + 3.1); }   // 吹きこむ風
    },
    update(dt) {
      if (!ctx || ctx.state !== 'running') return;
      if (!Number.isFinite(dt) || dt < 0) dt = 0; if (!Number.isFinite(vit)) vit = 0; if (!Number.isFinite(gust)) gust = 0;   // VR の描画ループは、時刻が渡らないコマがある
      const t = ctx.currentTime, soil = mode === 'soil' ? 1 : 0;
      gust += dt * 0.13;
      const gustAmt = 0.55 + 0.45 * Math.sin(gust) * Math.sin(gust * 0.37 + 1);
      dryBed.gain.setTargetAtTime(soil * (1 - vit) * 0.5 * gustAmt + 0.0001, t, 0.4);
      windBp.frequency.setTargetAtTime(500 + 600 * gustAmt, t, 0.6);
      wetBed.gain.setTargetAtTime(soil * vit * 0.32 + 0.0001, t, 0.6);
      surfBed.gain.setTargetAtTime((1 - soil) * (0.22 + 0.2 * gustAmt) + 0.0001, t, 0.8);
      leafBp.frequency.setTargetAtTime(3200 + 1600 * gustAmt, t, 0.5);
      if (soil) {
        // 乾いた土：ときどき砂粒がこすれる、細かい音
        grainT -= dt; if (grainT <= 0) { grainT = 0.05 + Math.random() * 0.4 / (0.2 + (1 - vit)); if (Math.random() < 1 - vit) grain(t); }
        // 湿った土：水のしずく。活力が上がるほど増える
        dripT -= dt; if (dripT <= 0) { dripT = 0.6 + Math.random() * 3.5 * (1.2 - vit); if (vit > 0.08) drip(t, vit); }
        // ピアノの単音：活力が上がるほど、音の数と高さが増える
        // 水の橋の旋律：つながった本数だけの音を、間をあけてくり返す（1 本なら 1 音、増えるほどフレーズになる）
        if (bridges > 0) { motifT -= dt; if (motifT <= 0) { const step = 0.42; motifT = bridges * step + 3.2;
          for (let k = 0; k < bridges; k++) { voice(zones[k] ?? 0, MOTIF[k], t + k * step, 0.11 + vit * 0.06, 3.5); api.onNote?.(k, k * step); } } }
        // 近くの生き物の音
        fizzT -= dt; if (nb > 0.05 && fizzT <= 0) { fizzT = 0.03 + Math.random() * 0.25 / nb; fizz(t, nb); }   // 細菌：細かいさざめき（数が多いほど密に）
        rideG?.gain.setTargetAtTime(rideK * 0.22 + 0.0001, t, 0.15); rideBp?.frequency.setTargetAtTime(300 + rideK * 1400, t, 0.2);
        tenseG?.gain.setTargetAtTime(tension * 0.5 + 0.0001, t, 0.8); strG?.gain.setTargetAtTime(Math.max(0, tension - 0.15) * 0.45 + 0.0001, t, 2.5); ciliaPan?.pan.setTargetAtTime(panC * width, t, 0.2);
        cilia?.gain.setTargetAtTime(nc * 0.16 + 0.0001, t, 0.3);                                                // コルポダ：体じゅうの繊毛が水をかく、やわらかい音
        stepT -= dt; if (nt > 0.05 && stepT <= 0) { stepT = 0.55 + Math.random() * 0.25; stepL = !stepL; footstep(t, nt, stepL); }   // クマムシ：ゆっくりした足音
        // ピアノの単音：活力が上がるほど、音の数と高さが増える（旋律が鳴っている間は控えめに）
        noteT -= dt; if (noteT <= 0) { noteT = 2.6 + Math.random() * 3.2 - vit * 1.6 + bridges * 0.5; if (vit > 0.15) { const top = Math.min(SCALE.length - 1, 2 + Math.floor(vit * (SCALE.length - 2))); piano(SCALE[Math.floor(Math.random() * (top + 1))], t, 0.16 + vit * 0.1); } }
      } else {
        // 地上：子葉が開く瞬間に、和音が大きく開く
        if (!chordDone && growth > 0.64) { chordDone = true; ROOTM.forEach((f, i) => piano(f * 2, t + i * 0.32, 0.16, 5)); CHORD.forEach((f, i) => piano(f, t + ROOTM.length * 0.32 + i * 0.09, 0.2, 7)); }   // 根の旋律（1 オクターブ上）から、和音が開く
        // 本物の鳥の声：芽が開き始めたら、ときどき、遠く・中くらいの距離の、ちがう方向から（同じ録音の、ちがう部分を使う）
        // 朝から昼へ：芽が開くにつれて、鳥の声がにぎやかになり（間が 16→6 秒ほどに）、ミツバチが増える
        birdT -= dt; if (birdT <= 0) { birdT = (6 + Math.random() * 10) * (1.6 - growth); if (growth > 0.2) playSample('bird', t); }
        bugT -= dt; if (bugT <= 0) { bugT = (10 + Math.random() * 14) * (1.8 - growth * 1.2); if (growth > 0.35) playSample('insect', t); }
        noteT -= dt; if (noteT <= 0) { noteT = 3 + Math.random() * 3; if (growth > 0.3) piano(SCALE[Math.floor(Math.random() * SCALE.length)] * 2, t, 0.08); }
      }
    },
  };

  function loadSamples() {
    if (!ctx) return;
    for (const sm of surfSamples) if (!sm.buf && !(sm as { loading?: boolean }).loading) { (sm as { loading?: boolean }).loading = true;
      fetch(sm.url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))))).then((a) => ctx!.decodeAudioData(a)).then((b) => { sm.buf = b; }).catch(() => { /* 読めないときは鳴らさない */ }); }
  }
  /** 録音の一部（4〜9 秒）を、左右・遠さを変えて鳴らす。始めと終わりはなめらかに */
  function playSample(kind: 'bird' | 'insect', t: number) {
    const cands = surfSamples.filter((x) => x.kind === kind && x.buf); if (!cands.length) return; const sm = cands[Math.floor(Math.random() * cands.length)], b = sm.buf!;
    const len = b.duration <= 14 ? b.duration : Math.min(b.duration, kind === 'bird' ? 5 + Math.random() * 4 : 3 + Math.random() * 3), off = b.duration <= 14 ? 0 : Math.random() * Math.max(0, b.duration - len);   // 切り出した短い録音は、まるごと
    const src = ctx!.createBufferSource(); src.buffer = b; const g = ctx!.createGain(), pan = ctx!.createStereoPanner(), lp = ctx!.createBiquadFilter();
    const far = Math.random(); lp.type = 'lowpass'; lp.frequency.value = 9000 - far * 5000;   // 遠いほど、高い音が少し削れる
    const vol = sm.gain * (1 - far * 0.6); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.4); g.gain.setValueAtTime(vol, t + len - 0.8); g.gain.linearRampToValueAtTime(0.0001, t + len);
    const p0 = (Math.random() * 2 - 1) * 0.8; pan.pan.value = p0 * width; api.onSample?.(sm.url, p0, len);
    if (kind === 'insect') pan.pan.linearRampToValueAtTime((Math.random() * 2 - 1) * width, t + len);   // 羽音は、そばを横切っていく
    src.connect(lp).connect(g).connect(pan).connect(surfBed); src.start(t, off, len + 0.05);
  }
  const fin = (v: number) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);
  /** 区域ごとの楽器：A＝ピアノ、B＝木琴に近い音（倍音が 4 倍・10 倍で、すぐ消える）、C＝鐘の響き */
  function voice(z: number, f: number, t: number, vol: number, len: number) {
    if (z === 1) marimba(f, t, vol * 1.2); else if (z === 2) { bell(f, t, vol * 0.55, len * 1.3, music); piano(f / 2, t, vol * 0.35, len); } else piano(f, t, vol, len);
  }
  function marimba(f: number, t: number, vol: number) {
    const g = ctx!.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    const pan = ctx!.createStereoPanner(); pan.pan.value = (Math.random() - 0.5) * 0.6; g.connect(pan).connect(music);
    [[1, 1, 1.1], [3.99, 0.3, 0.25], [10.1, 0.08, 0.08]].forEach(([h, a, d]) => { const o = ctx!.createOscillator(); o.frequency.value = f * h; const og = ctx!.createGain(); og.gain.setValueAtTime(a, t); og.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(og).connect(g); o.start(t); o.stop(t + 1.2); });
  }
  /** 細菌のさざめき：ごく短く高い、かすかなはじけ */
  function fizz(t: number, k: number) {
    const o = ctx!.createOscillator(), g = ctx!.createGain(), pan = ctx!.createStereoPanner(); const f = 3500 + Math.random() * 4000;
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.7, t + 0.02);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.012 + 0.02 * k, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
    pan.pan.value = (Math.random() - 0.5) * 1.8; o.connect(g).connect(pan).connect(sfx); o.start(t); o.stop(t + 0.05);
  }
  /** クマムシの足音：やわらかく低い、短い音を左右交互に */
  function footstep(t: number, k: number, left: boolean) {
    const o = ctx!.createOscillator(), g = ctx!.createGain(), pan = ctx!.createStereoPanner();
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.12);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.18 * k, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    pan.pan.value = Math.max(-1, Math.min(1, (panT + (left ? -0.2 : 0.2)) * width)); o.connect(g).connect(pan).connect(sfx); o.start(t); o.stop(t + 0.2);
  }
  /** ピアノに似た音：倍音を重ね、速く立ち上がってゆっくり減衰する */
  function piano(f: number, t: number, vol: number, len = 4) {
    const g = ctx!.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(vol * 0.35, t + 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    const lp = ctx!.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(f * 6, t); lp.frequency.exponentialRampToValueAtTime(f * 1.5, t + len * 0.7);
    const pan = ctx!.createStereoPanner(); pan.pan.value = (Math.random() - 0.5) * 0.6;
    g.connect(lp).connect(pan).connect(music);
    [[1, 1], [2, 0.42], [3, 0.18], [4.02, 0.08], [5.03, 0.04]].forEach(([h, a]) => { const o = ctx!.createOscillator(); o.type = 'sine'; o.frequency.value = f * h * (1 + (Math.random() - 0.5) * 0.002); const og = ctx!.createGain(); og.gain.value = a; o.connect(og).connect(g); o.start(t); o.stop(t + len + 0.1); });
  }
  function bell(f: number, t: number, vol: number, len: number, dest: AudioNode) {
    const g = ctx!.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + len); g.connect(dest);
    [[1, 1], [2.76, 0.35], [5.4, 0.12]].forEach(([h, a]) => { const o = ctx!.createOscillator(); o.frequency.value = f * h; const og = ctx!.createGain(); og.gain.value = a; o.connect(og).connect(g); o.start(t); o.stop(t + len); });
  }
  /** 水のしずく：短く、音程が上へ滑る正弦波（空気の泡が水面で振動する音） */
  function drip(t: number, v: number) {
    const f0 = 600 + Math.random() * 900, o = ctx!.createOscillator(), g = ctx!.createGain(), pan = ctx!.createStereoPanner();
    o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * (1.6 + Math.random()), t + 0.06);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09 + 0.06 * v, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12 + Math.random() * 0.08);
    pan.pan.value = (Math.random() - 0.5) * 1.6; o.connect(g).connect(pan).connect(sfx); o.start(t); o.stop(t + 0.25);
  }
  /** 砂粒のこすれ：ごく短い、高い帯域の雑音のはじけ */
  function grain(t: number) {
    const n = Math.floor(ctx!.sampleRate * 0.03), b = ctx!.createBuffer(1, n, ctx!.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 6);
    const s = ctx!.createBufferSource(); s.buffer = b; const bp = ctx!.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2500 + Math.random() * 3500; bp.Q.value = 2;
    const g = ctx!.createGain(); g.gain.value = 0.05 + Math.random() * 0.05; const pan = ctx!.createStereoPanner(); pan.pan.value = (Math.random() - 0.5) * 1.8;
    s.connect(bp).connect(g).connect(pan).connect(under); s.start(t);
  }
  return api;
}
