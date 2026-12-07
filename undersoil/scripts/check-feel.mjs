// 操作の手触りを数で測る（2026-12-07、「操作」の手法の見直し：実機の手の感じの代わりに、動き出し・止まり方を数える）
//   ?manual で 1 コマ（1/60 秒）ずつ時間を進め、前へ進むキーを押してから・離してからの、横方向の速さを 1 コマごとに記録する。
//   数えるもの：押してから動き出すまでのコマ数、最高速の 90% に届くまでの秒、離してから 10% 以下になるまでの秒と、その間に滑る距離。
//   目安（歩き）：動き出し 1 コマ以内、90% まで 0.25 秒以内、止まるまで 0.25 秒以内（顕微鏡の世界は水のねばりが勝ち、慣性はほとんどない）
//   node scripts/check-feel.mjs
import { launch, openPage, waitReady, ORIGIN } from './lib/browser.mjs';
const browser = await launch('webgl2'); const { page, logs } = await openPage(browser, { viewport: { width: 480, height: 270 } });
await page.goto(ORIGIN + '/?renderer=webgl2&tier=compat&manual&nopost&scene=soil'); await waitReady(page, 'ready', 400000);
await page.evaluate(() => document.getElementById('tour').click()); await page.waitForTimeout(1500);
const run = (frames, code, down) => page.evaluate(([frames, code, down]) => {
  const W = window; if (W.__t === undefined) W.__t = performance.now();
  if (code) dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
  const out = []; let p = W.__game.camera.position.clone();
  for (let i = 0; i < frames; i++) { W.__t += 1000 / 60; W.__frame(W.__t); const q = W.__game.camera.position; out.push(Math.hypot(q.x - p.x, q.z - p.z) * 60); p = q.clone(); }
  return out;
}, [frames, code, down]);
await run(30, null, false);
const go = await run(60, 'KeyW', true), stop = await run(60, 'KeyW', false);
const vmax = Math.max(...go.slice(30)); if (process.env.DBG) console.log(go.map((v) => v.toFixed(2)).join(' '), '\n', stop.map((v) => v.toFixed(2)).join(' '));
const first = go.findIndex((v) => v > vmax * 0.02), t90 = (go.findIndex((v) => v >= vmax * 0.9) + 1) / 60;
const s10 = stop.findIndex((v) => v <= vmax * 0.1), tStop = (s10 + 1) / 60, slide = stop.slice(0, s10 + 1).reduce((a, v) => a + v / 60, 0);
console.log(`歩き：最高速 ${vmax.toFixed(2)} 単位/秒（${(vmax * 10).toFixed(0)} µm/秒）`);
console.log(`動き出し ${first + 1} コマ目　90% まで ${t90.toFixed(2)} 秒　止まるまで ${tStop.toFixed(2)} 秒　滑る距離 ${slide.toFixed(2)} 単位（${(slide * 10).toFixed(1)} µm）`);
const bad = first > 1 || t90 > 0.25 || tStop > 0.25 || logs.errors.length;
console.log('[check-feel]', bad ? 'NG' : 'ok', 'errors=', JSON.stringify(logs.errors.slice(0, 3)));
await browser.close(); process.exit(bad ? 1 : 0);
