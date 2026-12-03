// 音の層の確認（耳を使わずに）：出力の手前に分析器をはさみ、山場の乾きの風（緊張の層は bridgeSong が毎コマ決めるので、風を実際に起こす）と目覚め（awaken）で、
// 大きさ（RMS・最大値）と、弦の層の音の高さ（D3・A3・D4 付近）のエネルギーが増えるかを数える。最大値が 1 を超えたら割れている
//   node scripts/check-music-layers.mjs
import { launch, openPage, waitReady, ORIGIN } from './lib/browser.mjs';
const browser = await launch('webgl2'); const { page, logs } = await openPage(browser, { viewport: { width: 640, height: 360 } });
await page.addInitScript(() => {
  const orig = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (dst, ...rest) {
    if (dst instanceof AudioDestinationNode) { const c = this.context; if (!c.__an) { c.__an = c.createAnalyser(); c.__an.fftSize = 16384; orig.call(c.__an, dst); window.__an = c.__an; window.__ac = c; } return orig.call(this, c.__an, ...rest); }
    return orig.call(this, dst, ...rest);
  };
});
await page.goto(ORIGIN + '/?renderer=webgl2&tier=compat'); await waitReady(page, 'ready', 400000);
await page.evaluate(() => { document.querySelector('#start,#begin,.start button,[data-start]')?.click(); window.__audio.start(); window.__audio.setMuted(false); });
const meas = (label) => page.evaluate((label) => {
  const an = window.__an; if (!an) return { label, err: 'no analyser' };
  const td = new Float32Array(an.fftSize); an.getFloatTimeDomainData(td); let s = 0, pk = 0; for (const v of td) { s += v * v; pk = Math.max(pk, Math.abs(v)); }
  const fd = new Float32Array(an.frequencyBinCount); an.getFloatFrequencyData(fd); const hz = window.__ac.sampleRate / an.fftSize;
  const band = (f) => { let m = -200; for (let i = Math.floor(f * 0.97 / hz); i <= Math.ceil(f * 1.03 / hz); i++) m = Math.max(m, fd[i]); return Math.round(m); };
  return { label, rms: +Math.sqrt(s / td.length).toFixed(4), peak: +pk.toFixed(3), D3: band(146.83), A3: band(220), D4: band(293.66), Fs4: band(369.99) };
}, label);
const avg = async (label) => { const r = []; for (let k = 0; k < 6; k++) { r.push(await meas(label)); await page.waitForTimeout(700); } const o = { label }; for (const key of ['rms', 'peak', 'D3', 'A3', 'D4', 'Fs4']) o[key] = key === 'peak' ? Math.max(...r.map((x) => x[key])) : +(r.reduce((a, x) => a + x[key], 0) / r.length).toFixed(key === 'rms' ? 4 : 1); return o; };
const out = [];
await page.evaluate(() => window.__audio.setTension(0)); await page.waitForTimeout(6000); out.push(await avg('calm'));
await page.evaluate(() => window.__tools.startWind()); await page.waitForTimeout(15000); out.push(await avg('tension'));
await page.evaluate(() => { window.__audio.awaken(); }); await page.waitForTimeout(1500); out.push(await avg('awaken'));
for (const o of out) console.log(JSON.stringify(o));
const bad = out.some((o) => o.err || o.peak >= 1);
console.log('[check-music-layers]', bad ? 'NG' : 'ok', 'errors=', JSON.stringify(logs.errors.slice(0, 3)));
await browser.close();
