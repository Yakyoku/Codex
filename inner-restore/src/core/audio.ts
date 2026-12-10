// 音：Web Audio API。持続音・心拍・効果音はその場で合成し、区域の環境音は素材ファイル（tools/make_audio.py で作る）を重ねる。
// ユーザーの操作のあとで start() を呼ぶこと。
import { verbOf, makeImpulse } from './verb';
import BUB from '../data/bubbles.json';
import STEP from '../data/steps.json';
import SQ from '../data/squish.json';
export class GameAudio {
  ctx: AudioContext | null = null;
  private master!: GainNode; private muffle!: BiquadFilterNode;
  private drone: { o: OscillatorNode; o2?: OscillatorNode; g: GainNode; sick: number; well: number }[] = [];
  private flowG!: GainNode; private beamG!: GainNode; private lastBeat = 0;
  private music!: GainNode; private sfx!: GainNode; private verb!: ConvolverNode; private verbG!: GainNode; private beamTone!: OscillatorNode;
  private swimG!: GainNode; private swimLP!: BiquadFilterNode; private evT = 0; private noiseBuf?: AudioBuffer;
  volume = 0.8;
  /** 音楽（持続音・環境音）と効果音の大きさ（設定画面）。声の大きさは読み上げの設定 */
  musicVol = 1; sfxVol = 1;
  /** 片耳で聞く人向け：左右の音をまとめる */
  mono = false; private out!: AudioNode; private layers: { g: GainNode; at: number }[] = []; private hum!: GainNode; private beamWas = false; private foot = 1; private root = 1; private paused = false;
  /** 声が流れている間は、音楽を少し下げて声を聞き取りやすくする */
  speaking: () => boolean = () => false;
  /** 器官の音色の主題（start() の前に決める）：eye / nose / lung / gut / vessel / heart / brain */
  theme = 'eye';
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC({ latencyHint: 'interactive' }));
    this.master = c.createGain(); this.master.gain.value = this.volume;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
    this.muffle = c.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = 900; this.muffle.Q.value = 0.4;
    this.music = c.createGain(); this.sfx = c.createGain();
    // 本物の水の泡の録音から切り出した粒（tools/make_bubble_bank.py、CC0）。読めなければ、合成した泡だけで鳴らす
    void fetch('/static/audio/sfx/bubbles.m4a').then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => (b ? c.decodeAudioData(b) : null)).then((buf) => { if (buf) this.bubBank = buf; }).catch(() => {});
    void fetch('/static/audio/sfx/steps.m4a').then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => (b ? c.decodeAudioData(b) : null)).then((buf) => { if (buf) this.stepBank = buf; }).catch(() => {});
    void fetch('/static/audio/sfx/squish.m4a').then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => (b ? c.decodeAudioData(b) : null)).then((buf) => { if (buf) this.sqBank = buf; }).catch(() => {});
    // 音楽の低音を少し抑え（150Hz 以下を -5dB）、スマホでも聞こえる 300〜600Hz をわずかに持ち上げる。大きなスピーカーでは重みが少し減るが、小さなスピーカーで消えにくくなる
    const ls = c.createBiquadFilter(); ls.type = 'lowshelf'; ls.frequency.value = 150; ls.gain.value = -5 + (({ heart: -4, vessel: -3, lung: -1 } as Record<string, number>)[this.theme] ?? 0);   // 低音の多い器官（心臓・血管）は、さらに抑える
    const pk = c.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 450; pk.Q.value = 0.8; pk.gain.value = 3;
    this.music.connect(ls); ls.connect(pk); pk.connect(this.master); this.sfx.connect(this.master);
    this.muffle.connect(comp); comp.connect(this.music); // 最後に、音が割れないよう強くおさえる（いくつもの音が重なったとき）
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -9;   // 重なった瞬間の山を -3dBTP 程度までに（脳の区域で -1.7 まで来ていた）
     lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.12;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 30; hp.Q.value = 0.7;   // 聞こえない 30Hz 未満を削り、音割れの余裕を作る
    this.master.connect(hp); hp.connect(lim); lim.connect(c.destination); this.out = lim;
    // 確認用：最終の出力を録音できる口（scripts/audio-check.mjs が使う）
    if (new URLSearchParams(location.search).has('audiotap')) { const d = c.createMediaStreamDestination(); lim.connect(d); (window as unknown as { __audioTap?: MediaStream }).__audioTap = d.stream; }
    if (this.mono) { c.destination.channelCount = 1; c.destination.channelCountMode = 'explicit'; c.destination.channelInterpretation = 'speakers'; }
    // 残響：器官ごとに、長さだけでなく響きの性格（間・こもり・明るさ・壁のはね返り・管の反射・脈打ち・広がり）を作り分ける（src/core/verb.ts）
    const vp = verbOf(this.theme), ir = makeImpulse(vp, c.sampleRate), vb = c.createBuffer(2, ir[0].length, c.sampleRate); vb.copyToChannel(ir[0] as Float32Array<ArrayBuffer>, 0); vb.copyToChannel(ir[1] as Float32Array<ArrayBuffer>, 1);
    this.verb = c.createConvolver(); this.verb.buffer = vb; this.verbG = c.createGain(); this.verbG.gain.value = vp.wet;
    this.verb.connect(this.verbG); this.verbG.connect(this.master); this.sfx.connect(this.verb); comp.connect(this.verb);
    // iPhone などで、画面に触れるたびに音の再生を確実に再開する（自動で止められたとき）
    const wake = () => { if (c.state !== 'running') void c.resume(); }; addEventListener('touchend', wake); addEventListener('pointerdown', wake); addEventListener('keydown', wake);
    // 持続音：病んだ状態は半音でぶつかる濁った響き、健康な状態は開いた協和音。器官ごとに音色の主題を変える
    //   目＝ガラス質（澄んだ正弦波と高い倍音）／鼻＝息と風（やわらかい三角波、高め）／肺＝深い息と管楽器（低い三角波）／腸＝低い木管と水（低い三角波＋ゆっくりした揺れ）
    //   血管＝流れる弦（のこぎり波を濾す、ビブラート）／心臓＝低弦（低いのこぎり波）／脳＝電子音と弦（矩形波と、高いのこぎり波）
    const TH: Record<string, { root: number; type: OscillatorType; gain: number; vib: number; cut: number; top?: OscillatorType }> = {
      eye: { root: 110, type: 'sine', gain: 1, vib: 0, cut: 6000 }, nose: { root: 146.83, type: 'triangle', gain: 0.8, vib: 0, cut: 3200 },
      lung: { root: 87.31, type: 'triangle', gain: 0.9, vib: 0, cut: 2200 }, gut: { root: 73.42, type: 'triangle', gain: 0.9, vib: 0.6, cut: 1500 },
      vessel: { root: 98, type: 'sawtooth', gain: 0.32, vib: 5.2, cut: 1800 }, heart: { root: 65.41, type: 'sawtooth', gain: 0.36, vib: 4.4, cut: 1100 },
      brain: { root: 123.47, type: 'square', gain: 0.22, vib: 0, cut: 2600, top: 'sawtooth' },
    };
    const th = TH[this.theme] ?? TH.eye, k = th.root / 110;
    const tones: [number, number][] = [[110, 110], [116.54, 164.81], [155.56, 220], [233.08, 277.18], [311.13, 329.63]];
    const tone = c.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = th.cut; tone.Q.value = 0.5; tone.connect(this.muffle);
    tones.forEach(([sick, well], n) => {
      const o = c.createOscillator(); o.type = n >= 3 && th.top ? th.top : th.type; o.frequency.value = sick * k;
      const g = c.createGain(); g.gain.value = 0.0; const tg = c.createGain(); tg.gain.value = th.gain * (o.type === 'sawtooth' && th.type !== 'sawtooth' ? 0.5 : 1); o.connect(g); g.connect(tg); tg.connect(tone); o.start();
      const l = c.createOscillator(); l.frequency.value = 0.07 + Math.random() * 0.1; const lg = c.createGain(); lg.gain.value = 0.012; l.connect(lg); lg.connect(g.gain); l.start();
      if (th.vib > 0) { const v = c.createOscillator(); v.frequency.value = th.vib * (0.9 + 0.2 * Math.random()); const vg = c.createGain(); vg.gain.value = sick * k * 0.004; v.connect(vg); vg.connect(o.frequency); v.start(); }
      // スマホの小さなスピーカーは 約150Hz より低い音をほとんど鳴らせない。低い声部には1オクターブ上の音を重ね、小さなスピーカーでも音の高さが聞こえるようにする（録音して測ると、心臓・血管などの音楽は5〜7割が 40〜150Hz だった）
      let o2: OscillatorNode | undefined;
      if (sick * k < 160) { o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = sick * k * 2; const g2 = c.createGain(); g2.gain.value = 0.85; o2.connect(g2); g2.connect(g); o2.start(); }
      this.drone.push({ o, o2, g, sick: sick * k, well: well * k });
    });
    // 回復とともに育つ音楽：治るほど、上の声部（5度・オクターブ・9度）が一つずつ加わり、ゆっくり揺れる和音になる
    this.root = k;
    [[220, 0.25], [329.63, 0.45], [440, 0.65], [493.88, 0.85]].forEach(([f, at]) => {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f * k; const g = c.createGain(); g.gain.value = 0;
      const tr = c.createOscillator(); tr.frequency.value = 0.18 + Math.random() * 0.1; const tg = c.createGain(); tg.gain.value = 0.006; tr.connect(tg); tg.connect(g.gain); tr.start();
      o.connect(g); g.connect(tone); o.start(); this.layers.push({ g, at });
    });
    // 病んだ所を狙っているときの、かすかな濁ったうなり（どこを治せばよいかを、耳でも知らせる）
    { const a = c.createOscillator(), b = c.createOscillator(); a.type = b.type = 'triangle'; a.frequency.value = 196 * k; b.frequency.value = 207.65 * k; this.hum = c.createGain(); this.hum.gain.value = 0;
      a.connect(this.hum); b.connect(this.hum); this.hum.connect(this.sfx); a.start(); b.start(); }
    // 血流：低く濾した雑音
    const noise = this.noise(4);
    const ns = c.createBufferSource(); ns.buffer = noise; ns.loop = true;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260;
    this.flowG = c.createGain(); this.flowG.gain.value = 0; ns.connect(lp); lp.connect(this.flowG); this.flowG.connect(this.muffle); ns.start();
    // 浄化ビーム：やわらかな帯域の雑音＋高い純音
    const bs = c.createBufferSource(); bs.buffer = noise; bs.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 2.5;
    this.beamG = c.createGain(); this.beamG.gain.value = 0; bs.connect(bp); bp.connect(this.beamG);
    const sh = c.createOscillator(); sh.frequency.value = 880; this.beamTone = sh; const shg = c.createGain(); shg.gain.value = 0.25; sh.connect(shg); shg.connect(this.beamG); sh.start();
    this.beamG.connect(this.sfx); bs.start();
    // 泳ぐ音：水をかく、やわらかな低い雑音（速く泳ぐほど大きく明るく）
    const ws = c.createBufferSource(); ws.buffer = noise; ws.loop = true; ws.playbackRate.value = 0.7;
    this.swimLP = c.createBiquadFilter(); this.swimLP.type = 'lowpass'; this.swimLP.frequency.value = 300; this.swimG = c.createGain(); this.swimG.gain.value = 0;
    ws.connect(this.swimLP); this.swimLP.connect(this.swimG); this.swimG.connect(this.sfx); ws.start();
    // 滑る音（動き⑪ 2026-12-10）：つるつるの床を滑る間の、なめらかな「しゅー」（速いほど大きく明るい。高すぎる音は落とす）
    const ss = c.createBufferSource(); ss.buffer = noise; ss.loop = true; ss.playbackRate.value = 0.9;
    this.slideBP = c.createBiquadFilter(); this.slideBP.type = 'bandpass'; this.slideBP.frequency.value = 900; this.slideBP.Q.value = 0.8;
    const slp = c.createBiquadFilter(); slp.type = 'lowpass'; slp.frequency.value = 2200; slp.Q.value = 0.5;
    this.slideG = c.createGain(); this.slideG.gain.value = 0; ss.connect(this.slideBP); this.slideBP.connect(slp); slp.connect(this.slideG); this.slideG.connect(this.sfx); ss.start();
  }
  private slideG?: GainNode; private slideBP?: BiquadFilterNode; slideLevel = 0;
  /** 滑る音の大きさ（0〜1）。0.12 秒かけて変える（急に変えると「プツッ」が出る） */
  slide(level: number) { const c = this.ctx; if (!c || !this.slideG || !this.slideBP) return; const k = Math.max(0, Math.min(1, level)); this.slideLevel = k;
    this.slideG.gain.setTargetAtTime(this.paused ? 0 : 0.05 * k, c.currentTime, 0.12); this.slideBP.frequency.setTargetAtTime(700 + 600 * k, c.currentTime, 0.12); }
  /** ねばる床（粘液・腸・血のかたまり）：足を上げるときに「ぬちゃ」と小さく鳴らす（動き⑪ 2026-12-10） */
  sticky = false; stickyN = 0;
  /** つるつるの膜の床（水晶体・肺胞。main.ts が決める）：足音に、膜の上で靴がこすれる小さな「きゅっ」を重ねる（動き㉖ 2026-12-10） */ slick = false; slickN = 0;
  private noise(sec: number) {
    const c = this.ctx!; const b = c.createBuffer(1, c.sampleRate * sec, c.sampleRate); const d = b.getChannelData(0); let last = 0;
    for (let i = 0; i < d.length; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
    return b;
  }
  // 区域の環境音（素材ファイル）：病んでいる間は高い音を削ってくぐもらせ、治るほど澄ませる
  private bedLP?: BiquadFilterNode; private bedG?: GainNode;
  async bed(url: string, pre?: Promise<ArrayBuffer | null>) {
    const c = this.ctx; if (!c || this.bedG) return;
    try {
      const data = (pre ? await pre : null) ?? await (await fetch(url)).arrayBuffer();
      const buf = await c.decodeAudioData(data);
      const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
      this.bedLP = c.createBiquadFilter(); this.bedLP.type = 'lowpass'; this.bedLP.frequency.value = 500;
      this.bedG = c.createGain(); this.bedG.gain.value = 0; src.connect(this.bedLP); this.bedLP.connect(this.bedG); this.bedG.connect(this.music); src.start();
      this.bedG.gain.setTargetAtTime(0.32, c.currentTime, 2);
    } catch { /* 読み込めなくても、合成の音だけで続ける */ }
  }
  /** 毎フレーム：健康度・流れ・ビームの状態を音に反映する */
  update(mean: number, flow: number, beam: boolean, heartPhase: number) {
    if (this.bedLP && this.ctx) this.bedLP.frequency.setTargetAtTime(400 + 5200 * mean * mean, this.ctx.currentTime, 0.8);
    const c = this.ctx; if (!c) return; const t = c.currentTime;
    this.master.gain.setTargetAtTime(this.volume, t, 0.1);
    // 器官ごとの音楽の大きさをそろえる係数（録音して測った値から、どの器官も 約 -26 LUFS に。scripts/audio-check.mjs）
    const trim = ({ eye: 0.8, nose: 0.96, lung: 1.14, gut: 1.11, vessel: 2.44, heart: 2.79, brain: 1.72 } as Record<string, number>)[this.theme] ?? 1;
    const sp = this.speaking(); const comp = 1 - (({ heart: 0.45, vessel: 0.4, brain: 0.3 } as Record<string, number>)[this.theme] ?? 0) * mean * mean;   // 倍音の多い音色（のこぎり波）は、治ってこもりが取れると大きく聞こえる（心筋で +5.5 LU）。治るほど少し下げて打ち消す
    if (!this.paused) this.music.gain.setTargetAtTime(this.musicVol * trim * 0.85 * comp * (sp ? 0.4 : 1), t, sp ? 0.15 : 0.6);   // 声（約 -22 LUFS）と音楽がほぼ同じ大きさだったため、音楽を少し下げ、声の間は -8dB
    // 効果音は、録音して測ると音楽より 約11 LU 小さく、手応えが埋もれていた（scripts/audio-check.mjs）。基準を上げる
    this.sfx.gain.setTargetAtTime(this.sfxVol * 1.6, t, 0.1);   // 2倍では、光の当たり始めに山が -2.5dBTP まで来たため 1.6倍（+4dB）
    this.events(t);
    this.melody(t, mean, sp);
    // 一区切り回復した直後の 3秒は、持続音のこもりが一度大きく晴れてから戻る（音楽の盛り上がり）
    const sw = Math.max(0, 1 - (t - this.swellT) / 3), swell = sw * sw * (t - this.swellT > 0.15 ? 1 : (t - this.swellT) / 0.15);
    if (!this.paused) this.muffle.frequency.setTargetAtTime(700 + 5200 * mean * mean + 3800 * swell, t, swell > 0 ? 0.25 : 0.4);
    this.drone.forEach((d, i) => {
      const fq = d.sick + (d.well - d.sick) * smooth(mean); d.o.frequency.setTargetAtTime(fq, t, 0.8); d.o2?.frequency.setTargetAtTime(fq * 2, t, 0.8);
      d.g.gain.setTargetAtTime((i === 0 ? 0.11 : 0.05) * (0.7 + 0.3 * mean), t, 0.5);
    });
    this.flowG.gain.setTargetAtTime(0.02 + 0.3 * flow, t, 0.5);
    for (const l of this.layers) l.g.gain.setTargetAtTime(mean > l.at ? 0.018 * Math.min(1, (mean - l.at) / 0.12) : 0, t, 1.2);
    // 光を出し始めた瞬間（ふくらむ音）と、止めた瞬間（抜ける音）
    if (beam !== this.beamWas) { this.beamWas = beam; const o = c.createOscillator(), e = c.createGain(); o.type = 'sine';
      if (beam) { o.frequency.setValueAtTime(440, t); o.frequency.exponentialRampToValueAtTime(880, t + 0.18); } else { o.frequency.setValueAtTime(880, t); o.frequency.exponentialRampToValueAtTime(330, t + 0.22); }
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.035, t + 0.03); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.25); o.connect(e); e.connect(this.sfx); o.start(t); o.stop(t + 0.3); }
    this.beamG.gain.setTargetAtTime(beam ? 0.05 : 0, t, 0.08);
    // 心拍：位相が一回りするたびに、低い二つの音（ドッ・クン）
    const beat = Math.floor(heartPhase / (Math.PI * 2));
    if (beat !== this.lastBeat) { this.lastBeat = beat; this.thump(t, 58, 0.5); this.thump(t + 0.16, 46, 0.32); this.knock(t, 0.06); this.knock(t + 0.16, 0.04); }
  }
  // ---- 器官ごとのテーマ旋律（第2ラウンド①）----
  //   持続音の調（A の長調系）の5音音階で、器官ごとに短い旋律と楽器を決める。
  //   病気のうち：旋律の最初の数音だけが、低く・こもって・まばらに聞こえる（何かが欠けている感じ）。
  //   治るほど：旋律が最後まで聞こえ、間隔が短くなり、明るい音色に。6割を超えると上の声（3度上）、85%を超えると低音の受け答えが加わる。
  //   区域を治しきったとき（finale）：テーマを和音つきで鳴らしきる。声が流れている間は新しい旋律を始めない（声を聞き取りやすく）
  private melT = 0; private melN = 0; private swellT = -99;   // swellT：一区切り回復したときの「ふくらみ」の始まり
  /** 測定用：?nomel で旋律を止める（旋律あり・なしの音量を比べるため） */
  private static noMel = typeof location !== 'undefined' && new URLSearchParams(location.search).has('nomel');
  private static MEL: Record<string, { notes: number[]; beats: number[]; bpm: number; inst: 'bell' | 'flute' | 'horn' | 'mallet' | 'pluck' | 'cello' | 'epiano'; oct: number }> = {
    eye: { notes: [4, 7, 6, 4, 5, 2, 4], beats: [1, 1, 2, 1, 1, 1, 3], bpm: 72, inst: 'bell', oct: 2 },
    nose: { notes: [2, 4, 5, 4, 2, 1, 2], beats: [0.5, 0.5, 1.5, 0.5, 1, 1, 3], bpm: 84, inst: 'flute', oct: 2 },
    lung: { notes: [0, 2, 4, 5, 4, 2, 4], beats: [2, 1, 1, 2, 1, 1, 4], bpm: 60, inst: 'horn', oct: 1 },
    gut: { notes: [4, 2, 4, 5, 7, 5, 4, 2], beats: [0.5, 0.5, 0.5, 0.5, 1, 0.5, 0.5, 2], bpm: 96, inst: 'mallet', oct: 2 },
    vessel: { notes: [0, 4, 5, 7, 5, 4, 2, 4], beats: [1, 0.5, 0.5, 1.5, 0.5, 1, 1, 3], bpm: 88, inst: 'pluck', oct: 2 },
    heart: { notes: [0, 2, 4, 2, 5, 4], beats: [1.5, 0.5, 2, 1, 1, 4], bpm: 66, inst: 'cello', oct: 1 },
    brain: { notes: [5, 7, 9, 7, 5, 4, 5, 2], beats: [0.5, 0.5, 1, 0.5, 0.5, 1, 1, 3], bpm: 92, inst: 'epiano', oct: 2 },
  };
  /** 5音音階の段（0=根音）を周波数に。0 1 2 3 4 = A B C# E F#、5 で1オクターブ上 */
  private deg(d: number, oct: number) { const P = [0, 2, 4, 7, 9]; const o = Math.floor(d / 5), i = ((d % 5) + 5) % 5; return 110 * this.root * 2 ** (oct + o + P[i] / 12); }
  // 立ち上がりは 10ms 以上（それより速いと、高い倍音で「プツッ」と聞こえる。scripts/check-clicks.mjs）
  private note(t: number, f: number, dur: number, g: number, inst: string, bright: number) {
    const c = this.ctx!; const out = c.createGain(); out.gain.value = 1; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900 + 5200 * bright; lp.Q.value = 0.4;
    out.connect(lp); lp.connect(this.music); lp.connect(this.verb);
    const env = (node: GainNode, a: number, peak: number, rel: number) => { node.gain.setValueAtTime(0, t); node.gain.linearRampToValueAtTime(peak, t + a); node.gain.setTargetAtTime(0, t + a, rel); };
    const osc = (type: OscillatorType, fr: number, gain: number, a: number, rel: number, detune = 0) => { const o = c.createOscillator(); o.type = type; o.frequency.value = fr; o.detune.value = detune; const e = c.createGain(); env(e, a, gain, rel); o.connect(e); e.connect(out); o.start(t); o.stop(t + a + rel * 9 + 0.05); return o; };   // 止めるのは -78dB まで下がってから（-52dB で止めると、のこぎり波の途中で切れて「プツッ」。心臓の区域で見つかった）
    if (inst === 'bell') { osc('sine', f, g, 0.012, dur * 0.9); osc('sine', f * 2.76, g * 0.25, 0.012, dur * 0.25); osc('sine', f * 5.4, g * 0.08, 0.012, dur * 0.12); }
    else if (inst === 'mallet') { osc('sine', f, g, 0.01, dur * 0.35); osc('sine', f * 4, g * 0.2, 0.012, dur * 0.08); }
    else if (inst === 'flute') { osc('triangle', f, g * 0.9, 0.06, dur * 0.5); osc('sine', f * 2, g * 0.15, 0.08, dur * 0.4, 4);
      const s = c.createBufferSource(); s.buffer = this.noiseBuf ?? (this.noiseBuf = this.noise(1)); const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 2; bp.Q.value = 6; const e = c.createGain(); env(e, 0.04, g * 0.25, dur * 0.3); s.connect(bp); bp.connect(e); e.connect(out); s.start(t, Math.random() * 0.5); s.stop(t + dur * 2 + 0.1); }
    else if (inst === 'horn') { osc('triangle', f, g, 0.12, dur * 0.6); osc('sawtooth', f, g * 0.12, 0.18, dur * 0.5, -5); }
    else if (inst === 'pluck') { lp.frequency.setValueAtTime(600 + 4800 * bright, t); lp.frequency.setTargetAtTime(400, t, dur * 0.25); osc('sawtooth', f, g * 0.7, 0.01, dur * 0.4); osc('triangle', f, g * 0.5, 0.01, dur * 0.6, 3); }   // はじいた弦：明るく始まり、すぐこもる
    else if (inst === 'cello') {
      // 低いのこぎり波は、1周に1回の段差に高い倍音が集まり、静かな心臓の区域では 5kHz 以上が 1 周ごとの「チッ」として浮く（scripts/check-clicks.mjs）。
      // もう1段の低域通過で、弓の弦らしい太さは残して、いちばん上の倍音だけを丸める
      const lp2 = c.createBiquadFilter(); lp2.type = 'lowpass'; lp2.frequency.value = 700 + 2600 * bright; lp2.Q.value = 0.5; out.disconnect(); out.connect(lp2); lp2.connect(lp);
      osc('sawtooth', f, g * 0.45, 0.1, dur * 0.7); osc('sawtooth', f, g * 0.35, 0.12, dur * 0.7, 7); osc('sine', f * 2, g * 0.3, 0.1, dur * 0.6); }
    else { const car = c.createOscillator(); car.frequency.value = f; const mod = c.createOscillator(); mod.frequency.value = f * 2; const mg = c.createGain(); mg.gain.setValueAtTime(f * 1.6, t); mg.gain.setTargetAtTime(f * 0.2, t, 0.15); mod.connect(mg); mg.connect(car.frequency);
      const e = c.createGain(); env(e, 0.012, g, dur * 0.45); car.connect(e); e.connect(out); car.start(t); mod.start(t); car.stop(t + dur * 3 + 0.1); mod.stop(t + dur * 3 + 0.1); }
  }
  private phrase(t: number, mean: number, full: boolean) {
    const m = GameAudio.MEL[this.theme] ?? GameAudio.MEL.eye; const sp = 60 / m.bpm; const healed = full ? 1 : mean;
    const n = full ? m.notes.length : healed < 0.35 ? 3 : healed < 0.6 ? Math.max(4, m.notes.length - 2) : m.notes.length;
    const oct = m.oct - (healed < 0.35 ? 1 : 0), bright = 0.15 + 0.85 * healed, g = (full ? 0.042 : 0.022 + 0.014 * healed) * (healed < 0.35 ? 0.8 : 1);   // 声（-20 LUFS）より前に出ないよう、録音して測って決めた（網膜で山 -3dBTP 以下）
    let at = t;
    for (let i = 0; i < n; i++) {
      const dur = m.beats[i] * sp * (full ? 0.75 : 1);
      this.note(at, this.deg(m.notes[i], oct), dur, g, m.inst, bright);
      if (full || healed > 0.6) this.note(at, this.deg(m.notes[i] + 2, oct), dur, g * 0.45, m.inst, bright);   // 上の声（5音音階で2段上＝おおむね3度上）
      at += dur;
    }
    if (full || healed > 0.85) this.note(at, this.deg(0, m.oct - 1), sp * 3, g * 0.9, m.inst === 'bell' || m.inst === 'mallet' ? 'horn' : m.inst, bright);   // 低音の受け答え（根音で終わる）
    return at - t;
  }
  private melody(t: number, mean: number, speaking: boolean) {
    if (this.paused || !this.ctx || GameAudio.noMel) return;
    if (this.melT === 0) { this.melT = t + 6; return; }   // 区域に入ってすぐは鳴らさない（語りと環境音を先に）
    if (t < this.melT || speaking) return;
    const len = this.phrase(t + 0.05, mean, false); this.melN++;
    this.melT = t + len + (mean < 0.35 ? 10 + Math.random() * 4 : mean < 0.7 ? 6 + Math.random() * 3 : 4 + Math.random() * 2);
  }
  /** 区域を治しきったとき：テーマを和音つきで鳴らしきる */
  finale() { const c = this.ctx; if (!c) return; this.swellT = c.currentTime;
    // 盛り上がり：根音・5度・オクターブの和音が 1.2秒かけてふくらみ、そのあと旋律が和音つきで鳴りきる
    const t = c.currentTime, out = c.createGain(); out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(0.05, t + 1.2); out.gain.setTargetAtTime(0, t + 1.6, 1.2); out.connect(this.music); out.connect(this.verb);
    for (const [f, g] of [[this.deg(0, 0), 1], [this.deg(3, 0), 0.7], [this.deg(5, 0), 0.6]] as const) { const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = f; const e = c.createGain(); e.gain.value = g; o.connect(e); e.connect(out); o.start(t); o.stop(t + 9); }
    const len = this.phrase(t + 1.0, 1, true); this.melT = t + 1.0 + len + 8; }
  // 音の立ち上がりは直線で上げる（定期実行㉔）。指数で 0.0001 から上げると、立ち上がりの時間の最後の 1割で一気に大きくなり「プツッ」と鳴っていた（scripts/check-clicks.mjs で確認）
  private thump(t: number, f: number, g: number, out?: AudioNode) {
    const c = this.ctx!; const o = c.createOscillator(); const e = c.createGain();
    o.frequency.setValueAtTime(f * 1.6, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.08);
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + 0.02); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(e); e.connect(out ?? this.sfx); o.start(t); o.stop(t + 0.35);
  }
  /** 心拍の「こつっ」：低い「ドッ・クン」（46〜58Hz）はスマホでは聞こえないため、300Hz あたりの短い音を重ねる */
  private knock(t: number, g: number) {
    const c = this.ctx!; const s = c.createBufferSource(); s.buffer = this.noiseBuf ?? (this.noiseBuf = this.noise(1)); const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 320; bp.Q.value = 2.2;
    // 立ち上がり 15ms・1.5kHz より上を落とす（8ms では、心臓の区域で音の頭が「プツッ」と数えられていた。scripts/check-clicks.mjs）
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; lp.Q.value = 0.5;
    const e = c.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + 0.015); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.1); s.connect(bp); bp.connect(lp); lp.connect(e); e.connect(this.sfx); s.start(t, Math.random() * 0.5); s.stop(t + 0.13);
  }
  /** ガラス質の短い音（紹介・図鑑登録）。freqs を少しずつずらして鳴らす */
  chime(freqs = [1318.5, 1975.5], gain = 0.12) {
    const c = this.ctx; if (!c) return; const t = c.currentTime;
    freqs.forEach((f, i) => {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f; const e = c.createGain();
      const s = t + i * 0.11; e.gain.setValueAtTime(0, s); e.gain.linearRampToValueAtTime(gain, s + 0.01); e.gain.exponentialRampToValueAtTime(0.0001, s + 1.6);
      o.connect(e); e.connect(this.sfx); o.start(s); o.stop(s + 1.7);
    });
  }
  /** 浄化の光が病んだ組織に触れた瞬間：やわらかく「ぽっ」と当たる音 */
  hit(at?: { x: number; y: number; z: number }) { const c = this.ctx; if (!c) return; const out = at ? this.panAt(at) : undefined; this.thump(c.currentTime, 220, 0.13, out); this.squish(c.currentTime + 0.005, 0.07, out); this.chime([987.8], 0.025); }
  /** 立体音響：世界の位置に置いた音の出口（聞き手の向きに合わせて、左右・前後に聞こえる） */
  private panAt(p: { x: number; y: number; z: number }) {
    const c = this.ctx!, pn = c.createPanner(); pn.panningModel = 'HRTF'; pn.distanceModel = 'inverse'; pn.refDistance = 4; pn.rolloffFactor = 0.8;
    pn.positionX.value = p.x; pn.positionY.value = p.y; pn.positionZ.value = p.z; pn.connect(this.sfx); setTimeout(() => pn.disconnect(), 1500); return pn;
  }
  /** 聞き手（カメラ）の位置と向き。毎コマ呼ぶ */
  listen(pos: { x: number; y: number; z: number }, fwd: { x: number; y: number; z: number }) {
    const c = this.ctx; if (!c) return; const L = c.listener, t = c.currentTime;
    if (L.positionX) { L.positionX.setTargetAtTime(pos.x, t, 0.05); L.positionY.setTargetAtTime(pos.y, t, 0.05); L.positionZ.setTargetAtTime(pos.z, t, 0.05);
      L.forwardX.setTargetAtTime(fwd.x, t, 0.05); L.forwardY.setTargetAtTime(fwd.y, t, 0.05); L.forwardZ.setTargetAtTime(fwd.z, t, 0.05); L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; }
    else (L as unknown as { setPosition(x: number, y: number, z: number): void }).setPosition(pos.x, pos.y, pos.z);
  }
  /** 足音：濡れた膜を踏む、やわらかく短い音。床の柔らかさ（音の高さ）は器官ごと */
  step(strength: number) {
    const c = this.ctx; if (!c || this.sfxVol <= 0) return; const t = c.currentTime;
    // 録音の1歩があれば、本物の「ちゃぷ」を主にして、合成の音はやわらかい芯として小さく重ねる（音の第2ラウンド㉙）
    const real = !!this.stepBank; if (real) this.realStep(t, strength);
    if (real) strength *= 0.45;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf ?? (this.noiseBuf = this.noise(1)); src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = ({ heart: 260, vessel: 320, gut: 380, lung: 520, nose: 600, eye: 700, brain: 480 } as Record<string, number>)[this.theme] ?? 450; bp.Q.value = 1.4;
    // 立ち上がり 20ms・2kHz より上を落とす（心臓の区域で、足音の頭が「プツッ」と数えられていた。scripts/check-clicks.mjs）
    const lpf = c.createBiquadFilter(); lpf.type = 'lowpass'; lpf.frequency.value = 2000; lpf.Q.value = 0.5;
    const e = c.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.12 * strength, t + 0.02); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
    const pan = c.createStereoPanner(); this.foot = -this.foot; pan.pan.value = this.mono ? 0 : 0.18 * this.foot;   // 左右の足で、わずかに左右に振る
    src.connect(bp); bp.connect(lpf); lpf.connect(e); e.connect(pan); pan.connect(this.sfx); src.start(t, Math.random() * 0.5); src.stop(t + 0.2);
    if (this.sticky) { this.squish(t + 0.09, 0.035 * Math.min(1, strength / (real ? 0.45 : 1))); this.stickyN++; }   // 足が床からはがれる「ぬちゃ」
    if (this.slick) { this.squeak(t + 0.03, 0.022 * Math.min(1, strength / (real ? 0.45 : 1))); this.slickN++; }
  }
  private stepBank?: AudioBuffer; private stepLast = -1;
  /** 録音した水の中の1歩を鳴らす。床の柔らかい器官（心臓・血管）ほど低く・こもらせ、肺や目は明るく */
  private realStep(t: number, strength: number) {
    const c = this.ctx!; const G = STEP.grains as [number, number, number][];
    let i = Math.floor(Math.random() * G.length); if (i === this.stepLast) i = (i + 1 + Math.floor(Math.random() * (G.length - 1))) % G.length;
    this.stepLast = i; const [at, len] = G[i];
    const soft = ({ heart: 0.0, vessel: 0.15, gut: 0.3, brain: 0.5, lung: 0.7, nose: 0.8, eye: 0.9 } as Record<string, number>)[this.theme] ?? 0.5;
    const s = c.createBufferSource(); s.buffer = this.stepBank!; s.playbackRate.value = (0.72 + 0.2 * soft) * (0.94 + Math.random() * 0.1);   // 元より速くはしない
    // 2段でこもらせる（1段では、水しぶきの鋭い出だしの高い成分が、静かな区域で「プツッ」と数えられた。scripts/check-clicks.mjs）
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700 + 700 * soft;   // 明るい器官（網膜）でも 1.4kHz まで（1.9kHz では網膜でプツッが残った） lp.Q.value = 0.5;
    const lp2 = c.createBiquadFilter(); lp2.type = 'lowpass'; lp2.frequency.value = lp.frequency.value * 1.3; lp2.Q.value = 0.5;
    const e = c.createGain(); e.gain.value = 0.07 * strength;   // 0.13 では網膜・小腸の静かな所で、走る⇄止まるの間に小さなプツッが増えた（4〜6 か所）。半分ほどで合成だけの時と同じ数になる
    const pan = c.createStereoPanner(); pan.pan.value = this.mono ? 0 : -0.18 * this.foot;   // 合成の音と同じ足の側（このあと foot が入れかわる）
    s.connect(lp); lp.connect(lp2); lp2.connect(e); e.connect(pan); pan.connect(this.sfx); s.start(t, at, len);   // 響きには送らない（足もとの近い音。網膜の明るい響きに送ると、しぶきの高い成分が「プツッ」と数えられた）
  }
  /** 泳ぎ：速さに応じて、水をかく音の大きさと明るさを変える */
  swim(speed: number) { const c = this.ctx; if (!c || !this.swimG) return; const k = Math.min(1, speed / 3); this.swimG.gain.setTargetAtTime(0.14 * k, c.currentTime, 0.2); this.swimLP.frequency.setTargetAtTime(220 + 900 * k, c.currentTime, 0.2); }
  /** スキャンの波紋：水中のソナーのような、澄んだ短い音 */
  ping() {
    const c = this.ctx; if (!c) return; const t = c.currentTime; const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(1760, t); o.frequency.exponentialRampToValueAtTime(1320, t + 0.5);
    const e = c.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.05, t + 0.01); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.9); o.connect(e); e.connect(this.sfx); o.start(t); o.stop(t + 1);
  }
  /** 浄化の光の音の高さ：病んだ所に当たっているほど低く、治るにつれて澄んで高くなる */
  /** 狙っている所の病の度合い（0＝健康〜1＝重い）。うなりの大きさにする */
  aimSick(v: number) { const c = this.ctx; if (!c || !this.hum) return; this.hum.gain.setTargetAtTime(this.paused ? 0 : 0.012 * Math.max(0, Math.min(1, v)), c.currentTime, 0.25); }
  beamHealth(h: number) { const c = this.ctx; if (!c || !this.beamTone) return; this.beamTone.frequency.setTargetAtTime(660 + 440 * Math.max(0, Math.min(1, h)), c.currentTime, 0.15);
    // 効果音の厚み（音の第2ラウンド⑫）：病んだ所に光を当てている間、液の中で小さな泡がはじけるような音がぷつぷつと続く。病んでいるほど多く、低い
    const t = c.currentTime; if (this.paused || h > 0.78 || t < this.bubT) return;
    const sick = 1 - Math.max(0, h) / 0.78;
    // 録音の粒があれば、2回に1回ほどは本物の泡の音（病んでいるほど暗い粒を、低く・ゆっくり）。合成の泡と混ぜ、同じ音のくり返しに聞こえないように
    if (this.bubBank && Math.random() < 0.55) this.realBubble(t + 0.01, sick);
    else this.bubble(t + 0.01, 520 + 900 * (1 - sick) + Math.random() * 500, 0.008 + 0.012 * sick);
    this.bubT = t + 0.05 + Math.random() * (0.22 - 0.12 * sick); }
  private bubT = 0; private bubBank?: AudioBuffer; private bubLast = -1;
  /** 録音した泡の粒を1つ鳴らす。粒は前後をなめらかに切ってあるので、そのまま鳴らしてもプツッとならない */
  private realBubble(t: number, sick: number) {
    const c = this.ctx!; const G = BUB.grains as [number, number, number][];
    // 明るさの順に並んだ粒から、病の度合いで中心を決め、前後 4 つの中から（直前と同じ粒は避けて）選ぶ
    const mid = Math.round((1 - sick) * (G.length - 1)); let i = mid;
    for (let k = 0; k < 4 && (i === this.bubLast || k === 0); k++) i = Math.max(0, Math.min(G.length - 1, mid + Math.floor((Math.random() - 0.5) * 8)));
    this.bubLast = i; const [at, len] = G[i];
    const s = c.createBufferSource(); s.buffer = this.bubBank!; s.playbackRate.value = (0.7 + 0.25 * (1 - sick)) * (0.92 + Math.random() * 0.16);   // 元より速くはしない（高い成分が増えて、プツッと聞こえるため）
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800 + 1800 * (1 - sick); lp.Q.value = 0.5; const lp2 = c.createBiquadFilter(); lp2.type = 'lowpass'; lp2.frequency.value = lp.frequency.value * 1.4; lp2.Q.value = 0.5;   // 体の中の液は、外の水よりこもらせる（2段。録音の鋭い出だしの高い成分が、静かな区域で浮かないように）
    const e = c.createGain(); e.gain.value = 0.035 + 0.04 * sick;
    const pan = c.createStereoPanner(); pan.pan.value = this.mono ? 0 : (Math.random() - 0.5) * 0.6;
    s.connect(lp); lp.connect(lp2); lp2.connect(e); e.connect(pan); pan.connect(this.sfx); pan.connect(this.verb); s.start(t, at, len);
  }
  /** 泡のはじける音：音の高さが一瞬で上がる、ごく短い正弦波（立ち上がり 10ms 以上） */
  private bubble(t: number, f: number, g: number) {
    const c = this.ctx!; const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * (1.5 + Math.random() * 0.5), t + 0.05);
    const e = c.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + 0.011); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    const pan = c.createStereoPanner(); pan.pan.value = this.mono ? 0 : (Math.random() - 0.5) * 0.5;
    o.connect(e); e.connect(pan); pan.connect(this.sfx); pan.connect(this.verb); o.start(t); o.stop(t + 0.09);
  }
  private sqBank?: AudioBuffer; private sqLast = -1;
  /** 録音した水のごぼごぼの粒を、じゅわっと鳴らす。こもらせる周波数を 0.18 秒で下げ、光が触れて組織が縮む感じにする */
  private realSquish(t: number, g: number, out?: AudioNode) {
    const c = this.ctx!; const G = SQ.grains as [number, number, number][];
    let i = Math.floor(Math.random() * G.length); if (i === this.sqLast) i = (i + 1 + Math.floor(Math.random() * (G.length - 1))) % G.length;
    this.sqLast = i; const [at, len] = G[i];
    const s = c.createBufferSource(); s.buffer = this.sqBank!; s.playbackRate.value = 0.85 + Math.random() * 0.13;   // 元より速くはしない
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.7; lp.frequency.setValueAtTime(2200, t); lp.frequency.exponentialRampToValueAtTime(600, t + 0.18);
    const lp2 = c.createBiquadFilter(); lp2.type = 'lowpass'; lp2.Q.value = 0.5; lp2.frequency.value = 2600;   // 2段でこもらせる（足音・泡と同じく、静かな区域でプツッと数えられないように）
    const e = c.createGain(); e.gain.value = g * 1.2;
    s.connect(lp); lp.connect(lp2); lp2.connect(e); e.connect(out ?? this.sfx); s.start(t, at, Math.min(len, 0.22));
  }
  /** 湿った「じゅわっ」：雑音を、共鳴させながら高い音から低い音へ流す（濡れた組織に光が触れた感じ） */
  /** 膜の床の「きゅっ」：高めの正弦波を少し上げながら 0.07 秒。立ち上がり 12ms・2.4kHz より上を落とす（「プツッ」にならないように） */
  private squeak(t: number, g: number) {
    const c = this.ctx!; const o = c.createOscillator(); o.type = 'sine'; const f0 = 980 + Math.random() * 160;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 1.35, t + 0.06);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400; lp.Q.value = 0.5;
    const e = c.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + 0.012); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
    const pan = c.createStereoPanner(); pan.pan.value = this.mono ? 0 : 0.18 * this.foot;
    o.connect(lp); lp.connect(e); e.connect(pan); pan.connect(this.sfx); o.start(t); o.stop(t + 0.09);
  }
  private squish(t: number, g: number, out?: AudioNode) {
    const c = this.ctx!;
    // 録音のごぼごぼの粒があれば、それを主にして（高い音から低い音へ、こもらせていく）、合成の流れる雑音は小さく重ねる（音の第2ラウンド㉛）
    if (this.sqBank) { this.realSquish(t, g, out); g *= 0.4; } const s = c.createBufferSource(); s.buffer = this.noiseBuf ?? (this.noiseBuf = this.noise(1));
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 4; bp.frequency.setValueAtTime(1400, t); bp.frequency.exponentialRampToValueAtTime(320, t + 0.16);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3000;
    const e = c.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + 0.014); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    s.connect(bp); bp.connect(lp); lp.connect(e); e.connect(out ?? this.sfx); s.start(t, Math.random() * 0.5); s.stop(t + 0.22);
  }
  /** ボタンを押したときの、小さく柔らかい音 */
  click() {
    const c = this.ctx; if (!c) return; const t = c.currentTime; const o = c.createOscillator(); o.frequency.value = 1500; const e = c.createGain();
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.03, t + 0.008); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.07); o.connect(e); e.connect(this.sfx); o.start(t); o.stop(t + 0.08);
  }
  /** 器官ごとの、ときどき聞こえる環境の出来事（肺＝息の風／腸＝ごろごろ鳴る音／脳＝ぱちっと走る電気の合図／鼻＝空気の流れ／血管＝脈の流れ／目＝かすかなきらめき） */
  private events(t: number) {
    const c = this.ctx!; if (t < this.evT) return;
    const th = this.theme, nb = this.noiseBuf ?? (this.noiseBuf = this.noise(1));
    const burst = (f: number, q: number, g: number, a: number, d: number, rate = 1) => {
      const s = c.createBufferSource(); s.buffer = nb; s.loop = true; s.playbackRate.value = rate; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
      const e = c.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + a); e.gain.exponentialRampToValueAtTime(0.0001, t + a + d); s.connect(bp); bp.connect(e); e.connect(this.music); e.connect(this.verb); s.start(t); s.stop(t + a + d + 0.1);
    };
    const tone = (s0: number, f0: number, f1: number, g: number, d: number, type: OscillatorType) => {
      const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, s0); o.frequency.exponentialRampToValueAtTime(f1, s0 + d);
      const e = c.createGain(); e.gain.setValueAtTime(0, s0); e.gain.linearRampToValueAtTime(g, s0 + Math.min(0.02, d * 0.2)); e.gain.exponentialRampToValueAtTime(0.0001, s0 + d); o.connect(e); e.connect(this.music); e.connect(this.verb); o.start(s0); o.stop(s0 + d + 0.02);
    };
    if (th === 'lung') { burst(420, 0.7, 0.06, 1.6, 2.2, 0.6); this.evT = t + 4; }   // 息を吸って吐く（1分に 約15回）
    else if (th === 'gut') { for (let i = 0; i < 5; i++) tone(t + i * 0.09 + Math.random() * 0.05, 90 + Math.random() * 60, 50, 0.05, 0.15, 'sine'); this.evT = t + 5 + Math.random() * 9; }
    else if (th === 'brain') { const n = 2 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) tone(t + i * (0.03 + Math.random() * 0.05), 2400 + Math.random() * 1200, 2000, 0.005, 0.025, 'triangle'); this.evT = t + 0.6 + Math.random() * 2.5; }
    else if (th === 'nose') { burst(1800, 0.5, 0.025, 1.2, 1.8, 1.2); this.evT = t + 3.5 + Math.random() * 2; }
    else if (th === 'vessel') { burst(160, 1.2, 0.05, 0.08, 0.5, 0.5); this.evT = t + 0.9; }
    else if (th === 'eye') { this.chime([2637 + Math.random() * 400], 0.008); this.evT = t + 4 + Math.random() * 6; }
    else this.evT = t + 10;
  }
  /** 一区切り回復したとき：小さく和音が開く（回復の手応え） */
  restored(step: number) { const k = this.root; const base = [440, 493.88, 554.37, 659.25, 739.99, 880][step % 6] * k; this.chime([base, base * 1.5, base * 2], 0.04);
    // 音楽の盛り上がり（音の第2ラウンド⑧）：器官の楽器で、5音音階を駆け上がる短い音形（回復が進むほど高く始まる）。持続音のこもりも一度晴れる。
    //   次の旋律は待たずに早めに始める（治ったことに、音楽が応える）
    const c = this.ctx; if (!c || GameAudio.noMel) return; const t = c.currentTime + 0.12; this.swellT = c.currentTime;
    const m = GameAudio.MEL[this.theme] ?? GameAudio.MEL.eye, sp = 60 / Math.max(m.bpm, 84) / 2, st = Math.min(4, step) ;
    [0, 1, 2, 3, 4, 5].forEach((d, i) => this.note(t + i * sp, this.deg(st + d, m.oct), sp * (i === 5 ? 4 : 1.4), 0.026 * (0.7 + 0.06 * i), m.inst, 0.85));
    this.melT = Math.min(this.melT || Infinity, c.currentTime + 3.2); }   // 器官の持続音と同じ調で鳴らす
  /** 住人のお祝いの音（2026-12-05）：住人の動き方で音色を変えた短い音形。note は区域ごとの音（5音音階の何番目か。区域の順に1音ずつ上がる） */
  static TUNE = [0, 1, 2, 4, 3, 2, 1, 2, 3, 4, 6, 5, 4, 3, 4, 5, 7, 6, 5, 6, 7];   // 21 区域ぶんの、ひとつながりの旋律（5音音階の段）
  static noteHz(note: number) { const P = [0, 2, 4, 7, 9], d = GameAudio.TUNE[note % 21]; return 392 * Math.pow(2, (P[d % 5] + 12 * Math.floor(d / 5)) / 12); }
  private tone(t: number, f: number, dur: number, g: number, type: OscillatorType, glide = 1) {
    const c = this.ctx!; const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (glide !== 1) o.frequency.exponentialRampToValueAtTime(f * glide, t + dur * 0.6);
    const e = c.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + 0.012); e.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(e); e.connect(this.sfx); o.start(t); o.stop(t + dur + 0.05);
  }
  cheer(kind: string, note: number) {
    const c = this.ctx; if (!c) return; const t = c.currentTime + 0.05, f = GameAudio.noteHz(note);
    if (kind === 'swim') [0, 1, 2].forEach((i) => this.tone(t + i * 0.16, f * [1, 1.25, 1.5][i], 0.4, 0.035, 'sine', 1.06));          // くねくね：少しずり上がる、やわらかい音
    else if (kind === 'roll') [1.5, 1.25, 1, 1.25, 2].forEach((m, i) => this.tone(t + i * 0.07, f * m, 0.22, 0.03, 'triangle'));       // ころころ：速い上り下り
    else if (kind === 'crawl') [0.5, 0.75].forEach((m, i) => this.tone(t + i * 0.34, f * m, 0.7, 0.045, 'sine', 1.02));               // はう：低く、ゆっくり
    else [1, 1, 1.5].forEach((m, i) => this.tone(t + i * 0.13, f * m, 0.14, 0.03, 'triangle', 1.12));                                 // はねる：ぽんぽん、ぴょん
  }
  /** 集めた音を順に鳴らす（区域を治しきるたび、曲が1音ずつ長くなる） */
  tune(notes: number[], at = 0) {
    const c = this.ctx; if (!c || !notes.length) return; const t = c.currentTime + at, sp = Math.min(0.26, 3.2 / notes.length);
    notes.forEach((n, i) => { const f = GameAudio.noteHz(n); this.tone(t + i * sp, f, sp * 2.6, 0.04, 'sine'); this.tone(t + i * sp, f * 2, sp * 1.6, 0.012, 'triangle'); });
  }
  /** 回復の瞬間：和音が開く */
  resolve() { const k = this.root; this.chime([220, 277.18, 329.63, 440, 554.37, 659.25].map((f) => f * k * 2), 0.09); }
  /** 一時停止：音を止めずに、遠くでこもって聞こえるようにする（ボタンの音は鳴る） */
  suspend(on: boolean) { const c = this.ctx; if (!c) return; this.paused = on; const t = c.currentTime; this.muffle.frequency.setTargetAtTime(on ? 300 : 2000, t, 0.2); this.music.gain.setTargetAtTime(on ? this.musicVol * 0.35 : this.musicVol, t, 0.2); if (on) this.beamG.gain.setTargetAtTime(0, t, 0.05); }
  /** 区域を移るとき：音をぷつっと切らず、0.5秒で静かに消す */
  fadeOut(sec = 0.5) { const c = this.ctx; if (!c) return; this.master.gain.cancelScheduledValues(c.currentTime); this.master.gain.setTargetAtTime(0, c.currentTime, sec / 4); this.volume = 0; }
  /** 床に降り立ったとき・泳ぎ出したとき */
  land(strength: number) { const c = this.ctx; if (!c) return; this.thump(c.currentTime, 70, 0.2 * strength); this.step(strength); }
  swimOff() { const c = this.ctx; if (!c) return; const t = c.currentTime; const s = c.createBufferSource(); s.buffer = this.noiseBuf ?? (this.noiseBuf = this.noise(1)); const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(1200, t + 0.4);
    const e = c.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.08, t + 0.1); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.5); s.connect(bp); bp.connect(e); e.connect(this.sfx); s.start(t); s.stop(t + 0.55); }
}
const smooth = (x: number) => x * x * (3 - 2 * x);

/** ナレーション（仮の音声）：ブラウザの読み上げ機能。使えない機器では字幕だけになる */
// 読み上げは voice.ts に移した（設定画面で声・速さを選べる）
export { speak } from './voice';
