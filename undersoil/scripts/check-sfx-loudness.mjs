// 効果音の大きさの確認（2026-12-07、「音」の手法の見直し：耳の代わりに数で測る）
//   出力の手前に分析器をはさみ、音楽と環境音だけの大きさ（RMS の平均）と、音楽と環境音を止めて効果音を 1 つずつ鳴らした時の、
//   短い区間（約 46 ms）の大きさの最大（3 回の中央値）を測る。音楽との差と、効果音どうしのばらつきを dB で数える。
//   目安：音楽との差が −4〜+10 dB（効果音は高い音が多く、音楽の低い音とは重なりにくいので、少し小さくても聞こえる。大きすぎるとおどろく）。効果音どうしの差は 6 dB 以内（わざと小さくしたまちがいの音は除く）。まちがいの音は正解の音より小さい（責めない）。最大値が 1 をこえたら割れている
//   node scripts/check-sfx-loudness.mjs
import { launch, openPage, waitReady, ORIGIN } from './lib/browser.mjs';
const browser = await launch('webgl2'); const { page, logs } = await openPage(browser, { viewport: { width: 640, height: 360 } });
// 測り方：ページが重いと、決まった間隔で分析器を読む方法では短い音を取りこぼす。音の処理の中（AudioWorklet）で、すべての音のサンプルを
// 人の耳の感じ方に近づけるため、放送の音の大きさ（LUFS）と同じ K 特性（高い音を約 4 dB 持ち上げ、とても低い音を切る）をかけてから、
// 1024 サンプル（約 23 ms）ずつ区切って力を数え、区間の最大と平均を返す
await page.addInitScript(() => {
  const code = `class M extends AudioWorkletProcessor { constructor() { super(); this.r(); this.port.onmessage = (e) => { if (e.data === 'get') this.port.postMessage({ max: this.max, mean: this.n ? this.sum / this.n : 0, pk: this.pk }); this.r(); }; }
    r() { this.max = 0; this.sum = 0; this.n = 0; this.pk = 0; this.acc = 0; this.k = 0; }
    process(ins) { const ch = ins[0]; if (!ch || !ch[0]) return true; const L = ch[0], R = ch[1] || L;
      for (let i = 0; i < L.length; i++) { const v = (L[i] * L[i] + R[i] * R[i]) / 2; this.acc += v; this.pk = Math.max(this.pk, Math.abs(L[i]), Math.abs(R[i])); if (++this.k === 1024) { const p = this.acc / 1024; this.max = Math.max(this.max, p); this.sum += p; this.n++; this.acc = 0; this.k = 0; } }
      return true; } }
  registerProcessor('meter', M);`;
  const url = URL.createObjectURL(new Blob([code], { type: 'application/javascript' }));
  const orig = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (dst, ...rest) {
    if (dst instanceof AudioDestinationNode) { const c = this.context; if (!c.__tap) { c.__tap = c.createGain(); orig.call(c.__tap, dst); c.audioWorklet.addModule(url).then(() => { const m = new AudioWorkletNode(c, 'meter', { channelCount: 2, channelCountMode: 'explicit' }); const z = c.createGain(); z.gain.value = 0; const hs = c.createBiquadFilter(); hs.type = 'highshelf'; hs.frequency.value = 1681; hs.gain.value = 4; const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 38; hp.Q.value = 0.5; orig.call(c.__tap, hs); orig.call(hs, hp); orig.call(hp, m); orig.call(m, z); orig.call(z, dst); window.__meter = m; }); } return orig.call(this, c.__tap, ...rest); }
    return orig.call(this, dst, ...rest);
  };
});
await page.goto(ORIGIN + '/?renderer=webgl2&tier=compat'); await waitReady(page, 'ready', 400000);
await page.evaluate(() => { window.__audio.start(); window.__audio.setMuted(false); window.__audio.setTension(0); });
await page.waitForTimeout(6000); await page.waitForFunction(() => !!window.__meter, null, { timeout: 30000 });
// 測り始めに数をもどし、kind の音を鳴らして sec 秒待ち、そのあいだの区間の力の最大・平均と最大値を受け取る
const watch = (sec, kind) => page.evaluate(([sec, kind]) => new Promise((res) => {
  const m = window.__meter; m.port.onmessage = null; m.port.postMessage('reset');
  if (kind === 'chime') window.__audio.chime(); else if (kind === 'creak') window.__audio.creak(1); else if (kind) window.__audio.fx(kind);
  setTimeout(() => { m.port.onmessage = (e) => res(e.data); m.port.postMessage('get'); }, sec * 1000);
}), [sec, kind]);
const db = (p) => 10 * Math.log10(Math.max(p, 1e-12));
const bases = []; for (let k = 0; k < 3; k++) bases.push((await watch(3, '')).mean); const base = bases.reduce((a, b) => a + b, 0) / bases.length;
console.log(`音楽だけ：${db(base).toFixed(1)} dB（K 特性）`);
const mute = (on) => page.evaluate((on) => { const b = window.__audioBus, t = 0.05; b.music.gain.setTargetAtTime(on ? 0 : 0.9, b.music.context.currentTime, t); b.bedBus.gain.setTargetAtTime(on ? 0 : 1, b.music.context.currentTime, t); }, on);
await mute(true); await page.waitForTimeout(2500); const floor = (await watch(2, '')).mean; console.log(`音楽を止めた時（残りの音）：${db(floor).toFixed(1)} dB（K 特性）`);
// 前の音の残り（残響）が次の測定に混ざらないように、鳴らす直前 0.3 秒の大きさを引く。さらに、いちばん小さいまちがいの音を最初に測る。また、毎回、静かになる（−60 dB 以下。最長 約 8 秒）まで待ってから鳴らす
const quiet = async () => { for (let i = 0; i < 12; i++) { if ((await watch(0.4, '')).max < 1e-6) return; } };
const out = [];
for (const kind of ['wrong', 'pour', 'right', 'link', 'awake', 'chime', 'creak', 'wind']) {
  const r = []; for (let k = 0; k < 3; k++) { await quiet(); const pre = await watch(0.3, ''); const x = await watch(kind === 'wind' ? 3.5 : 2, kind); x.max = Math.max(1e-12, x.max - pre.max); r.push(x); }
  const max = r.map((x) => x.max).sort((a, b) => a - b)[1], pk = Math.max(...r.map((x) => x.pk));
  const fxDb = db(max), rel = fxDb - db(base);
  out.push({ kind, fxDb, rel, pk }); console.log(`${kind.padEnd(6)} 効果音 ${fxDb.toFixed(1)} dB　音楽との差 ${rel >= 0 ? '+' : ''}${rel.toFixed(1)} dB　最大値 ${pk.toFixed(2)}`);
}
const rels = out.filter((o) => o.kind !== 'wrong').map((o) => o.rel), spread = Math.max(...rels) - Math.min(...rels);
const ng = out.filter((o) => o.rel < -4 || o.rel > 10 || o.pk >= 1).map((o) => o.kind);
console.log(`効果音どうしの差 ${spread.toFixed(1)} dB（目安 6 dB 以内）`);
const bad = ng.length || spread > 6 || out.find((o) => o.kind === 'wrong').rel >= out.find((o) => o.kind === 'right').rel || logs.errors.length;
console.log('[check-sfx-loudness]', bad ? `NG ${ng.join(',')}` : 'ok', 'errors=', JSON.stringify(logs.errors.slice(0, 3)));
await browser.close(); process.exit(bad ? 1 : 0);
