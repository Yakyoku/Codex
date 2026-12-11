// 菌糸に乗って進むときの、進む向きの変わる速さを測る（2026-12-11、評価観点「動き」の 12 乗り物）
//   ゲームと同じ式（src/game/controls.ts と src/pages/vr.ts の乗っているときの部分）で、菌糸の根もとから先まで、前を押し続けて進む。
//   1 コマ（1/60 秒）ごとのカメラ（VR では体）の位置から、進む向きの変わる速さ（度/秒）と速さを出す。曲がりで速さを落とす前（cap なし）とも比べる
//   node scripts/check-ride-turn.mjs   （結果は Docs/ride-report.json）
import { writeFileSync } from 'node:fs';
import { launch, openPage, waitReady, ORIGIN } from './lib/browser.mjs';
const browser = await launch('webgl2'); const { page, logs } = await openPage(browser, { viewport: { width: 480, height: 270 } });
await page.goto(ORIGIN + '/?nopost&renderer=webgl2&tier=compat&scene=soil&manual'); await waitReady(page, 'ready', 400000);
const out = await page.evaluate(() => {
  const h = window.__game.hypha, T = window.__game.camera.position.constructor; h.grow = 1;
  const run = (max0, turn, rate, follow) => {
    let u = 0.02, v = 0; const up = new T(0, 1, 0), p = new T(), cam = new T(); h.rideAt(u, up, cam); const P = [], V = [];
    for (let f = 0; f < 60 * 120 && u < 0.98; f++) { const dt = 1 / 60; const max = turn ? Math.min(max0, h.bendSpeed(u, 1, turn)) : max0;
      v += (max - v) * (1 - Math.exp(-dt * rate)); u += v * dt / h.length; h.rideAt(u, up, p); cam.lerp(p, 1 - Math.exp(-dt * follow)); P.push(cam.clone()); V.push(v); }
    const om = []; for (let i = 2; i < P.length; i++) { const a = P[i - 1].clone().sub(P[i - 2]), b = P[i].clone().sub(P[i - 1]); if (a.length() < 1e-5 || b.length() < 1e-5) continue; om.push(a.angleTo(b) * 60 * 57.3); }
    const s = [...om].sort((x, y) => x - y), q = (k) => +(s[Math.floor(s.length * k)] ?? 0).toFixed(0);
    return { seconds: +(P.length / 60).toFixed(1), turnDegPerSec: { median: q(0.5), p90: q(0.9), p99: q(0.99), max: +(s.at(-1) ?? 0).toFixed(0) }, speedMax_um_s: +(Math.max(...V) * 10).toFixed(0), speedMean_um_s: +(V.reduce((a, b) => a + b, 0) / V.length * 10).toFixed(0) };
  };
  return { screen: { before: run(18, 0, 2.2, 10), after: run(18, 2.0, 2.2, 10) }, vr: { before: run(7, 0, 1.4, 6), after: run(7, 1.0, 1.4, 6) } };
});
out.at = new Date().toISOString(); out.errors = logs.errors.slice(0, 3);
console.log(JSON.stringify(out, null, 1));
writeFileSync(new URL('../Docs/ride-report.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
await browser.close();
