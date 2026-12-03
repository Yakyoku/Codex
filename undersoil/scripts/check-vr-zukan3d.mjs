// VR 版：図鑑の 3D 模型（板の右に浮かび、ゆっくり回る。閉じると消える。地上の生き物は模型なし）
import { readFileSync } from 'node:fs';
import { launch, openPage, waitReady, ORIGIN } from './lib/browser.mjs';
const iwer = readFileSync(new URL('../node_modules/iwer/build/iwer.min.js', import.meta.url), 'utf8');
const SHIM = `{ const s = WeakMap.prototype.set; WeakMap.prototype.set = function (k, v) { return (k === null || k === undefined) ? this : s.call(this, k, v); }; }`;
const browser = await launch('webgl2'); const steps = []; const ok = (n, v) => { steps.push(`${v ? 'OK ' : 'NG '} ${n}`); return v; };
const { page, logs } = await openPage(browser, { viewport: { width: 640, height: 360 }, initScript: SHIM + iwer + `;window.__xrDevice = new IWER.XRDevice(IWER.metaQuest3); window.__xrDevice.installRuntime({ forceInstall: true }); window.__xrDevice.position.set(0, 1.2, 0);` });
await page.goto(ORIGIN + '/vr/'); await waitReady(page, 'ready', 400000);
const ev = (f, a) => page.evaluate(f, a); const until = async (f, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(f)) return true; await page.waitForTimeout(1500); } return false; };
await ev(() => document.getElementById('enterVR').click());
ok('VR に入る', await until(() => window.__state?.presenting === true, 240000));
await ev(() => { const v = window.__vr; v.met.add('colpoda'); v.met.add('sand'); v.zkOpen = true; v.showZukan(); });
ok('図鑑を開くと、板の横に模型が出る', await until(() => !!window.__vr.zkModel && window.__vr.zkModel.parent === window.__vr.panel.mesh, 90000));
const y0 = await ev(() => window.__vr.zkModel.rotation.y); await page.waitForTimeout(3000); const y1 = await ev(() => window.__vr.zkModel.rotation.y);
ok('模型がゆっくり回る', Math.abs(y1 - y0) > 0.05);
await page.screenshot({ path: new URL('../shots/vr_zukan3d.png', import.meta.url).pathname });
await ev(() => { window.__vr.zkI++; window.__vr.showZukan(); });
ok('ページをめくると、模型が入れかわる', await until(() => !!window.__vr.zkModel, 60000));
// 2026-12-03：画面版の /stage2/ で出会ったステージ2 の生き物も、ステージ1 のあとに並び、模型が出る
await ev(() => { const v = window.__vr; v.met.add('acanthamoeba'); v.zkI = 2; v.showZukan(); });
ok('ステージ2 のアカントアメーバも、図鑑に模型つきで出る', await until(() => !!window.__vr.zkModel, 60000));
await page.waitForTimeout(2000); await page.screenshot({ path: new URL('../shots/vr_zukan_s2.png', import.meta.url).pathname });
await ev(() => { window.__vr.zkOpen = false; window.__vr.panel.hide(); }); await page.waitForTimeout(2500);
ok('閉じると、模型も消える', await ev(() => !window.__vr.zkModel));
console.log(steps.join('\n')); console.log('errors=', JSON.stringify(logs.errors.slice(0, 3)));
await browser.close(); process.exit(steps.some((s) => s.startsWith('NG')) || logs.errors.length ? 1 : 0);
