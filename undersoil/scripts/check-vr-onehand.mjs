// VR 版：座ったまま・右手だけで動けるか（2026-12-07、「VR 版」の手法の見直し：Quest 3 のまね（IWER）で、右手のスティックだけを動かして確かめる）
//   左手には何もさわらない。右スティックを前に倒すと前へ進み、左右に倒すと向きが変わるか。頭は座った高さ（1.2 m）のまま
//   node scripts/check-vr-onehand.mjs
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
const pos = () => ev(() => { const r = window.__vr.rig; return [r.position.x, r.position.y, r.position.z, r.rotation.y]; });
const stick = (x, y) => ev(([x, y]) => window.__xrDevice.controllers.right.updateAxes('thumbstick', x, y), [x, y]);
await page.waitForTimeout(3000); const p0 = await pos();
await stick(0, -1); await page.waitForTimeout(8000); await stick(0, 0); await page.waitForTimeout(1500); const p1 = await pos();
const moved = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]);
ok(`右スティックを前に倒すと進む（${moved.toFixed(2)} 動いた）`, moved > 0.5);
await stick(1, 0); await page.waitForTimeout(3000); await stick(0, 0); await page.waitForTimeout(1500); const p2 = await pos();
ok(`右スティックを右に倒すと向きが変わる（${((p2[3] - p1[3]) * 180 / Math.PI).toFixed(0)}°）`, Math.abs(p2[3] - p1[3]) > 0.1);
const p3 = await pos(); ok('右スティックを左右に倒している間は、前後には進まない', Math.hypot(p3[0] - p2[0], p3[2] - p2[2]) < 0.3);
// 右の A：菌糸から遠い所では図鑑が開き、もう一度で閉じる。菌糸のそばでは乗る
const btnA = async () => { await ev(() => window.__xrDevice.controllers.right.updateButtonValue('a-button', 1)); await page.waitForTimeout(2500); await ev(() => window.__xrDevice.controllers.right.updateButtonValue('a-button', 0)); await page.waitForTimeout(2500); };
await ev(() => { const v = window.__vr; v.rig.position.copy(v.game.world.cellCenter(0)); });
const farOk = await ev(() => { const v = window.__vr; return v.game.hypha.near(v.rig.position).d > 4; });
if (farOk) { await btnA(); ok('右の A（菌糸から遠い所）→ 図鑑が開く', await ev(() => window.__vr.zkOpen)); await btnA(); ok('もう一度 A → 図鑑が閉じる', await ev(() => !window.__vr.zkOpen)); }
for (const s of steps) console.log(s);
console.log('errors=', JSON.stringify(logs.errors.slice(0, 3)));
await browser.close(); process.exit(steps.some((s) => s.startsWith('NG')) || logs.errors.length ? 1 : 0);
