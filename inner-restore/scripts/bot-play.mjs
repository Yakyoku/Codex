// 道しるべ（いちばん近い、まだ病んでいる所）だけを頼りに自動で遊び、区域を治しきれるかを確かめる。操作の遊びやすさを数で見るため。
//   npm run build のあと node scripts/bot-play.mjs [区域 …]（省略時 villi myo cortex）
//   出力：治しきるまでのゲーム内の秒数、歩こうとして止まっていた割合（引っかかり）、区域の端に押し返された回数
import { launch, ORIGIN, waitReady } from './lib-browser.mjs';
const zones = process.argv.slice(2).length ? process.argv.slice(2) : ['villi', 'myo', 'cortex'];
for (const z of zones) {
  const { browser, page } = await launch({ width: 320, height: 180 });
  await page.goto(ORIGIN + `/?zone=${z}&noentry&post=off`); await waitReady(page);
  const r = await page.evaluate(() => {
    localStorage.setItem('ir.intro', 'off'); localStorage.setItem('ir.tut', '9'); window.__begin();
    let t = 0, stuck = 0, moving = 0, lastP = 0, plateau = 0; const p = window.__pos;
    while (t < 900) {
      const g = window.__guide(); let x = 0, y = 0, fire = false, yaw = window.__yaw(), pitch = 0.35;
      if (g) { const dx = g.x - p.x, dz = g.z - p.z, d = Math.hypot(dx, dz); yaw = Math.atan2(dx, dz); if (d > 9) { y = 1; } else { fire = true; pitch = 0.35 + (9 - d) * 0.06; } }
      else { fire = true; pitch = 0.45; yaw += 0.02; }   // 近くはすべて治った：見回しながら照らす
      window.__force = { x, y, fire, pitch, yaw }; const px = p.x, pz = p.z; window.__advance(15); t += 0.5;
      if (y > 0) { moving++; if (Math.hypot(p.x - px, p.z - pz) < 0.15) stuck++; }
      const pr = window.__prog(); if (pr >= 0.999) break; if (pr - lastP < 0.002) plateau++; else plateau = 0; lastP = pr; if (plateau > 120) break;
    }
    return { seconds: t, progress: Math.round(window.__prog() * 100), stuckRatio: moving ? Number((stuck / moving).toFixed(2)) : 0, plateau };
  });
  console.log(z, JSON.stringify(r)); await browser.close();
}
