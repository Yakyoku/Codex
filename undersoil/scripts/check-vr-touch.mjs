// VR 版：手で生き物にさわると板が出る（同じものは手を離してから）、右スティックの押しこみで目の高さを合わせる
import { readFileSync } from 'node:fs';
import { launch, openPage, waitReady, ORIGIN } from './lib/browser.mjs';
const iwer = readFileSync(new URL('../node_modules/iwer/build/iwer.min.js', import.meta.url), 'utf8');
const SHIM = `{ const s = WeakMap.prototype.set; WeakMap.prototype.set = function (k, v) { return (k === null || k === undefined) ? this : s.call(this, k, v); }; }`;
const browser = await launch('webgl2'); const steps = []; const ok = (n, v) => { steps.push(`${v ? 'OK ' : 'NG '} ${n}`); return v; };
const { page, logs } = await openPage(browser, { viewport: { width: 640, height: 360 }, initScript: SHIM + iwer + `;window.__xrDevice = new IWER.XRDevice(IWER.metaQuest3); window.__xrDevice.installRuntime({ forceInstall: true }); window.__xrDevice.position.set(0, 1.2, 0);` });
await page.goto(ORIGIN + '/vr/'); await waitReady(page, 'ready', 400000);
const ev = (f) => page.evaluate(f);
ok('菌糸にさわると、菌根菌（判定）', await ev(() => { const v = window.__vr, h = v.game.hypha; h.grow = 1; return v.touchCheck(h.curve.getPointAt(0.5)) === 'rhizophagus-irregularis'; }));
ok('種にさわると、シロツメクサの種（判定）', await ev(() => window.__vr.touchCheck(window.__vr.game.seed.position.clone().add({ x: 50, y: 0, z: 0 })) === 'clover-seed'));
await ev(() => { window.__vr.panel.hide(); window.__vr.showTouched('clover-seed'); });
ok('さわって調べる板が出る', await ev(() => (window.__vr.panel.content?.tag ?? '') === 'さわって調べる'));
const y = await ev(() => { const v = window.__vr; v.rig.position.y += 7; v.recenter(); v.rig.updateMatrixWorld(true); const hw = v.cam(); let best = 1e9, py = 0; for (let i = 0; i <= 80; i++) { const p = v.game.world.path.getPointAt(i / 80); const dd = (p.x - hw.x) ** 2 + (p.z - hw.z) ** 2; if (dd < best) { best = dd; py = p.y; } } return hw.y - py; });
ok('目の高さを合わせ直す（道の高さ＋約 1）', Math.abs(y - 1) < 0.15);
console.log(steps.join('\n')); console.log('errors=', JSON.stringify(logs.errors.slice(0, 3)));
await browser.close(); process.exit(steps.some((s) => s.startsWith('NG')) || logs.errors.length ? 1 : 0);
