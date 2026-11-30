// VR 版の M3：道しるべ・出会いの紹介（板）・図鑑・結果が、VR の中の板に出るか。
import { readFileSync } from 'node:fs';
import { launch, openPage, waitReady, ORIGIN } from './lib/browser.mjs';
const iwer = readFileSync(new URL('../node_modules/iwer/build/iwer.min.js', import.meta.url), 'utf8');
const SHIM = `{ const s = WeakMap.prototype.set; WeakMap.prototype.set = function (k, v) { return (k === null || k === undefined) ? this : s.call(this, k, v); }; }`;
const init = SHIM + iwer + `;window.__xrDevice = new IWER.XRDevice(IWER.metaQuest3); window.__xrDevice.installRuntime({ forceInstall: true }); window.__xrDevice.position.set(0, 1.2, 0);`;
const browser = await launch('webgl2'); const steps = []; const ok = (n, v) => { steps.push(`${v ? 'OK ' : 'NG '} ${n}`); return v; }; const errs = [];
{ const { page, logs } = await openPage(browser, { viewport: { width: 640, height: 360 }, initScript: init });
  await page.goto(ORIGIN + '/vr/'); await waitReady(page, 'ready', 400000);
  const ev = (f) => page.evaluate(f); const until = async (f, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(f)) return true; await page.waitForTimeout(1500); } return false; };
  await ev(() => document.getElementById('enterVR').click());
  ok('VR に入る', await until(() => window.__state?.presenting === true, 240000));
  ok('道しるべが板に出る', await until(() => (window.__vr.panel.content?.tag ?? '').startsWith('道しるべ'), 120000));
  console.log('quest:', await ev(() => window.__vr.panel.content?.title));
  await ev(() => { window.__vr.panel.hide(); window.__vr.game.setWetAll(1); });
  ok('出会いの紹介が板に出る（読み上げの文と問いかけつき）', await until(() => (window.__vr.panel.content?.tag ?? '') === 'はじめての出会い' || (window.__vr.panel.content?.tag ?? '') === '土のしくみ', 400000));
  console.log('card:', await ev(() => JSON.stringify({ t: window.__vr.panel.content?.title, ask: window.__vr.panel.content?.ask })));
  await ev(() => { window.__vr.panel.hide(); window.__vr.met.add('colpoda'); window.__vr.zkOpen = true; window.__vr.showZukan(); });
  ok('図鑑が板に出る', await ev(() => (window.__vr.panel.content?.tag ?? '').startsWith('図鑑')));
  errs.push(...logs.errors); await page.close(); }
{ const { page, logs } = await openPage(browser, { viewport: { width: 640, height: 360 }, initScript: init });
  await page.goto(ORIGIN + '/vr/?scene=surface&g=1'); await waitReady(page, 'ready', 400000);
  const t0 = Date.now(); let r = false; while (Date.now() - t0 < 120000 && !r) { r = await page.evaluate(() => (window.__vr?.panel.content?.tag ?? '') === '今回の記録'); if (!r) await page.waitForTimeout(1500); }
  ok('結果が板に出る（地上の芽が開いたあと）', r);
  // 鳥が鳴いたら、その方を向くと名前が出る：鳴くのを待ち、体（リグ）をその方へ回す
  await page.evaluate(() => { window.__vr.panel.hide(); document.getElementById('enterVR')?.click(); });
  let v = false; const t1 = Date.now(); while (Date.now() - t1 < 240000 && !v) { v = await page.evaluate(() => !!window.__vr.voice); if (!v) await page.waitForTimeout(1500); }
  ok('VR：地上で鳥や虫の声が鳴る', v);
  if (v) { await page.evaluate(() => { const vr = window.__vr; vr.panel.hide(); const d = vr.voice.dir; vr.rig.parent && 0; const cam = vr.game.camera; const f = { x: 0, y: 0, z: -1 }; window.__turn = Math.atan2(-d.x, -d.z); });
    // 頭（カメラ）が付いているリグを、声の方角へ向ける
    await page.evaluate(() => { const vr = window.__vr; const sr = vr.game.camera.parent; const cur = new (vr.voice.dir.constructor)(0, 0, -1).applyQuaternion(vr.game.camera.getWorldQuaternion(new (vr.game.camera.quaternion.constructor)())); cur.y = 0; cur.normalize(); const a = Math.atan2(-vr.voice.dir.x, -vr.voice.dir.z) - Math.atan2(-cur.x, -cur.z); sr.rotation.y += a; });
    let named = false; const t2 = Date.now(); while (Date.now() - t2 < 120000 && !named) { named = await page.evaluate(() => (window.__vr.panel.content?.tag ?? '') === '聞こえた声'); if (!named) await page.waitForTimeout(1500); }
    ok('VR：鳴いた方を向くと、名前が出る', named); }
  errs.push(...logs.errors); }
console.log(steps.join('\n')); console.log('errors=', JSON.stringify(errs.slice(0, 5)));
await browser.close(); process.exit(steps.some((s) => s.startsWith('NG')) || errs.length ? 1 : 0);
