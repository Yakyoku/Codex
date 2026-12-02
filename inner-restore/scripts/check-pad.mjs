// コントローラー（ゲームパッド）の操作の自動確認：ブラウザに偽のゲームパッドを差し込み、スティックとボタンで遊べるかを確かめる。
//   npm run build のあと node scripts/check-pad.mjs
//   確かめること：A で開始／左スティックで歩く／右スティックで見回す／RT で浄化（健康度が上がる）／LT でスキャン（診断が出る）／Start で一時停止
import { launch, ORIGIN, waitReady } from './lib-browser.mjs';
const fake = `(() => { const pad = { id: 'Fake Xbox Controller (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 0,
  axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  window.__pad = pad; navigator.getGamepads = () => [pad, null, null, null];
  window.__padSet = (o) => { if (o.axes) pad.axes = o.axes; for (const [i, v] of Object.entries(o.buttons || {})) pad.buttons[i] = { pressed: v > 0.5, touched: v > 0, value: v }; pad.timestamp++; }; })();`;
const { browser, page, logs } = await launch({ width: 960, height: 540, initScripts: [fake] });
await page.goto(ORIGIN + '/?zone=villi&noentry&post=off'); await waitReady(page);
const res = {};
// この環境は描画が遅い（1秒に数コマ）ので、秒数ではなく描いたコマ数で待つ（1コマ 最大 0.05秒ぶん進む）
const frames = async (n) => { const f0 = await page.evaluate(() => window.__irFrames); await page.waitForFunction((f) => window.__irFrames >= f, f0 + n, { timeout: 600000 }); };
await page.evaluate(() => { localStorage.setItem('ir.intro', 'off'); localStorage.setItem('ir.tut', '9'); window.__padSet({ buttons: { 0: 1 } }); }); await page.waitForTimeout(1200);
await page.evaluate(() => window.__padSet({ buttons: { 0: 0 } })); await page.waitForTimeout(600);
res.started = await page.evaluate(() => document.getElementById('title').style.opacity === '0' || document.getElementById('title').classList.contains('hide'));
const p0 = await page.evaluate(() => [window.__pos.x, window.__pos.z]);
await page.evaluate(() => window.__padSet({ axes: [0, -1, 0, 0] })); await frames(60); await page.evaluate(() => window.__padSet({ axes: [0, 0, 0, 0] }));
const p1 = await page.evaluate(() => [window.__pos.x, window.__pos.z]); res.walked = +Math.hypot(p1[0] - p0[0], p1[1] - p0[1]).toFixed(2);
const y0 = await page.evaluate(() => window.__yaw()); await page.evaluate(() => window.__padSet({ axes: [0, 0, 1, 0] })); await frames(20); await page.evaluate(() => window.__padSet({ axes: [0, 0, 0, 0] }));
res.lookTurnedDeg = +(Math.abs(await page.evaluate(() => window.__yaw()) - y0) * 180 / Math.PI).toFixed(1);
const m0 = await page.evaluate(() => window.__stage.health.mean()); await page.evaluate(() => window.__padSet({ buttons: { 7: 1 } })); await frames(60); await page.evaluate(() => window.__padSet({ buttons: { 7: 0 } }));
res.healDelta = +((await page.evaluate(() => window.__stage.health.mean())) - m0).toFixed(4);
await page.evaluate(() => window.__padSet({ buttons: { 6: 1 } })); await page.waitForTimeout(2500); res.scanShown = await page.evaluate(() => !document.getElementById('dx').classList.contains('hide')); await page.evaluate(() => window.__padSet({ buttons: { 6: 0 } }));
await page.evaluate(() => window.__padSet({ buttons: { 9: 1 } })); await page.waitForTimeout(800); await page.evaluate(() => window.__padSet({ buttons: { 9: 0 } })); await page.waitForTimeout(500);
res.paused = await page.evaluate(() => !document.getElementById('pause').classList.contains('hide'));
res.inputKind = await page.evaluate(() => window.__input.kind);
const ok = res.started && res.walked > 2 && res.lookTurnedDeg > 10 && res.healDelta > 0 && res.scanShown && res.paused;
console.log(JSON.stringify({ ok, ...res, errors: logs.errors.filter((e) => !/404/.test(e)).slice(0, 3) }, null, 1)); await browser.close();
