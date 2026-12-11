// VR 酔い（2026-12-11）：VR 版の全区域で、1コマの描画の重さ（描画の呼び出し数・三角形の数）を測る。
// Quest 3 では、コマが落ちる（72fps を割る）ことが酔いの大きな原因になる。ヘッドセットなしの VR ページで、
// 足場を 90° ずつ4方向へ回して、それぞれ数コマ待ってから renderer.info を読む（いちばん重い向きを記録）。
// 使い方：node scripts/measure-vr-draws.mjs [区域id,...]
import { launch, ORIGIN, waitReady } from './lib-browser.mjs';
const ids = process.argv[2] ? process.argv[2].split(',') : ['retina','lens','photo','cilia','mucus','olfactory','bronchiole','alveolus','alvwall','villi','colon','crypt','valve','plaque','clot','endo','myo','scar','bbb','cortex','amyloid'];
const out = {};
for (const id of ids) {
  const { browser, page } = await launch({ width: 960, height: 540 });
  try {
    await page.goto(ORIGIN + `/vr/?zone=${id}&xrscale=0.2`); await waitReady(page, '__irReady', 240000);
    const rec = [];
    for (let k = 0; k < 4; k++) {
      await page.evaluate((k) => { window.__rig.rotation.y = k * Math.PI / 2; }, k);
      const f0 = await page.evaluate(() => window.__irFrames || 0);
      await page.waitForFunction((f) => (window.__irFrames || 0) > f + 3, f0, { timeout: 120000 });
      rec.push(await page.evaluate(() => { const r = window.__renderer.info.render; return { draws: r.drawCalls, tris: r.triangles, pts: r.points }; }));
    }
    const mx = (k) => Math.max(...rec.map((r) => r[k]));
    out[id] = { draws: mx('draws'), tris: mx('tris'), pts: mx('pts'), each: rec.map((r) => r.draws) };
  } catch (e) { out[id] = { err: String(e).slice(0, 120) }; }
  await browser.close();
  console.error(id, JSON.stringify(out[id]));
}
console.log(JSON.stringify(out));
