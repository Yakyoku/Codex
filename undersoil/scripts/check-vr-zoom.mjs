// VR 版：ズームの旅（2026-12-07）。旅を始め、問いに答え（まちがい→正解）、予想して次の段へ進み、最後までたどって閉じる
import { readFileSync } from 'node:fs';
import { launch, openPage, waitReady, ORIGIN } from './lib/browser.mjs';
const iwer = readFileSync(new URL('../node_modules/iwer/build/iwer.min.js', import.meta.url), 'utf8');
const SHIM = `{ const s = WeakMap.prototype.set; WeakMap.prototype.set = function (k, v) { return (k === null || k === undefined) ? this : s.call(this, k, v); }; }`;
const shot = process.argv[2];
const browser = await launch('webgl2'); const steps = []; const ok = (n, v) => { steps.push(`${v ? 'OK ' : 'NG '} ${n}`); return v; };
const { page, logs } = await openPage(browser, { viewport: { width: 960, height: 540 }, initScript: SHIM + iwer + `;window.__xrDevice = new IWER.XRDevice(IWER.metaQuest3); window.__xrDevice.installRuntime({ forceInstall: true }); window.__xrDevice.position.set(0, 1.2, 0);` });
await page.goto(ORIGIN + '/vr/'); await waitReady(page, 'ready', 400000);
const ev = (f, a) => page.evaluate(f, a); const until = async (f, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(f)) return true; await page.waitForTimeout(1500); } return false; };
await ev(() => document.getElementById('enterVR').click());
ok('VR に入る', await until(() => window.__state?.presenting === true, 240000));
await ev(() => window.__vr.zoomVR.open()); await page.waitForTimeout(9000);
ok('旅が始まり、板に 1 段目', await ev(() => window.__vr.zoomVR.active && window.__vr.panel.content?.title?.includes('1 mm')));
if (shot) await page.screenshot({ path: shot + '0.png' });
const OK = ['6 本分くらい', '約 8 分の 1', '20 こくらい', '約 40 分の 1', '約 170 こ'];
const idxOf = (t) => ev((t) => window.__vr.panel.content.picks.findIndex((p) => p.t === t), t);
for (let i = 0; i < OK.length; i++) {
  const picks = await ev(() => window.__vr.panel.content.picks.map((p) => p.t));
  const wrong = picks.findIndex((p) => p !== OK[i]); await ev((k) => window.__vr.zoomVR.tap(k), wrong);
  const marked = await ev((k) => !!window.__vr.panel.content.picks[k].no, wrong);
  await ev((k) => window.__vr.zoomVR.tap(k), await idxOf(OK[i]));
  const solved = await ev(() => window.__vr.zoomVR.solved && window.__vr.panel.content.body.startsWith('○'));
  ok(`${i + 1} 段目：まちがいに ✕、正解で説明`, marked && solved);
  await ev(() => window.__vr.zoomVR.tap(0));
  if (await ev((n) => window.__vr.panel.content.picks.length === 3 && window.__vr.zoomVR.step === n, i)) await ev(() => window.__vr.zoomVR.tap(0));
  await page.waitForTimeout(9000);
  if (shot && i < 4) await page.screenshot({ path: shot + (i + 1) + '.png' });
  console.log('w', await ev(() => window.__vr.zoomVR.width));
  ok(`${i + 1} → 次の段`, await ev((n) => window.__vr.zoomVR.step === n, (i + 1) % OK.length));
}
const why = await ev(() => [window.__vr.zoomVR.active, window.__vr.panel.open, window.__vr.panel.content?.title]); await ev(() => window.__vr.zoomVR.close());
ok('閉じる（板は旅のものでなくなる）', await ev(() => !window.__vr.zoomVR.active && window.__vr.panel.content !== window.__vr.zoomVR.content && window.__vr.panel.content?.tag?.startsWith('ズームの旅') !== true)) || console.log(why, await ev(() => [window.__vr.zoomVR.active, window.__vr.panel.open, window.__vr.panel.content?.title]));
console.log(steps.join('\n')); console.log('errors=', JSON.stringify(logs.errors.slice(0, 3)));
await browser.close(); process.exit(steps.some((s) => s.startsWith('NG')) || logs.errors.length ? 1 : 0);
