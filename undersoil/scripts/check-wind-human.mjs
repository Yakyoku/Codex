// 山場「乾きの風」のむずかしさ：人の速さ（水をまくのは 3 秒に 1 回、水をくみに行くのに 4 秒）で、ずるなしで守れるか。
//   node scripts/check-wind-human.mjs [まく間かく秒=3]
import { launch, openPage, waitReady, ORIGIN } from './lib/browser.mjs';
const gap = Number(process.argv[2] ?? 3);
const browser = await launch('webgl2'); const { page, logs } = await openPage(browser, { viewport: { width: 480, height: 270 } });
await page.goto(ORIGIN + '/?nopost&renderer=webgl2&tier=compat&scene=soil&fast=10'); await waitReady(page, 'ready', 400000);
const ev = (f, a) => page.evaluate(f, a);
await ev(() => { const t = document.getElementById('tour'); if (t.textContent.includes('自分で動く')) t.click(); }); await page.waitForTimeout(1500);
// 風の前：12 区画すべてに水と橋（ふつうの遊び方で）
await ev(() => { const g = window.__game, T = window.__tools; for (let c = 0; c < 12; c++) { g.camera.position.copy(g.world.cellCenter(0)); T.water(); g.camera.position.copy(g.world.cellCenter(c)); T.water(); T.water(); } });
await page.waitForTimeout(3000);
await ev(() => window.__tools.startWind());
// 風の間：人の速さで、種のまわり（区画 10〜12）に水をまく。水がなくなったら、近くの水のある区画でくむ（4 秒かかる）
await ev((gap) => { const g = window.__game, T = window.__tools; let next = window.__gameT + gap, k = 0, busyUntil = 0;
  const f = () => { if (T.wind === 'done') return; const now = window.__gameT;
    if (now >= busyUntil && now >= next) { if (T.tank <= 0) { const wet = [9, 10, 11, 8].find((c) => g.world.grid.cells[c].water > 0.6) ?? 0; g.camera.position.copy(g.world.cellCenter(wet)); T.water(); busyUntil = now + (wet === 0 ? 20 : 4); }
      else { g.camera.position.copy(g.world.cellCenter(9 + (k++ % 3))); T.water(); } next = now + gap; }
    requestAnimationFrame(f); }; requestAnimationFrame(f); }, gap);
const t0 = Date.now(); let st; while (Date.now() - t0 < 900000) { st = await ev(() => ({ wind: window.__tools.wind, ok: window.__tools.stats.windSurvived, w: window.__game.world.grid.cells.slice(9).map((c) => +c.water.toFixed(2)), gt: Math.round(window.__gameT) })); if (st.wind === 'done') break; await page.waitForTimeout(3000); }
console.log(`まく間かく ${gap} 秒:`, JSON.stringify(st), 'errors=', JSON.stringify(logs.errors.slice(0, 2)));
await browser.close();
