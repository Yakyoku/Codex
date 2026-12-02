// VR 版：目の前の板を右手で指さして選ぶ（図鑑：右のほう＝次へ、まん中＝閉じる）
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
// 右手を頭の位置に置き、板の方（少し下）へ向ける。yaw で左右にずらす
const aim = (yaw) => ev((yaw) => { const d = window.__xrDevice, r = d.controllers.right; r.position.set(d.position.x, d.position.y, d.position.z); const e = { x: -0.31, y: yaw, z: 0 }; const cx = Math.cos(e.x / 2), sx = Math.sin(e.x / 2), cy = Math.cos(e.y / 2), sy = Math.sin(e.y / 2); r.quaternion.set(sx * cy, cx * sy, -sx * sy, cx * cy); }, yaw);
await ev(() => { const v = window.__vr; v.met.add('colpoda'); v.met.add('sand'); v.met.add('clay'); v.zkOpen = true; v.showZukan(); });
await until(() => window.__vr.panel.mesh.visible, 60000); await aim(-0.26); await page.waitForTimeout(4000);
const i0 = await ev(() => window.__vr.zkI); await ev(() => window.__vr.pointPanel()); const i1 = await ev(() => window.__vr.zkI);
ok('図鑑：板の右のほうを指して引き金 → 次のページ', i1 === i0 + 1);
await aim(0); await page.waitForTimeout(4000); await ev(() => window.__vr.pointPanel());
ok('板のまん中を指して引き金 → 閉じる', await ev(() => !window.__vr.panel.open));
console.log(steps.join('\n')); console.log('errors=', JSON.stringify(logs.errors.slice(0, 3)));
await browser.close(); process.exit(steps.some((s) => s.startsWith('NG')) || logs.errors.length ? 1 : 0);
