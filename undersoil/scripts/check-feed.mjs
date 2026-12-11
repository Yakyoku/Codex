// クマムシが食べるとき、口が粒の表面に届いているかを数で測る（2026-12-11、評価観点「動き」の 23 物とのやりとり）
//   ?manual で 1/60 秒ずつ進め、土をしめらせてクマムシを起こし、約 40 秒のあいだ、食べている（重み 0.9 以上）コマごとに
//   口（体の前の端、腹寄り）と、いちばん近い粒（当たり判定の球）の表面との距離を記録する。1 単位 = 10 µm
//   node scripts/check-feed.mjs   （結果は Docs/feed-report.json にも書く）
import { writeFileSync } from 'node:fs';
import { launch, openPage, waitReady, ORIGIN } from './lib/browser.mjs';
const browser = await launch('webgl2'); const { page, logs } = await openPage(browser, { viewport: { width: 480, height: 270 } });
await page.goto(ORIGIN + '/?renderer=webgl2&tier=compat&manual&nopost&scene=soil'); await waitReady(page, 'ready', 400000);
const res = await page.evaluate(() => {
  const G = window.__game, T = G.tardigrade.group; let tt = 0; const step = () => { tt += 1 / 60; G.update(1 / 60, tt); };
  for (let i = 0; i < 30; i++) step();
  G.setWetAll(1);
  for (let i = 0; i < 1500 && !G.tardigrade.active(); i++) step();
  let body = null; T.traverse((o) => { if (o.isMesh && o.name.startsWith('tardigrade_body') && o.visible && !body) body = o; });
  body.geometry.computeBoundingBox(); const bb = body.geometry.boundingBox, V = T.position.constructor;
  // GLB は −Z が前。口は前の端の、腹寄り（下から 3 割の高さ）
  const mouthL = new V((bb.min.x + bb.max.x) / 2, bb.min.y + (bb.max.y - bb.min.y) * 0.3, bb.min.z);
  const col = G.world.colliders, feedD = [], walkD = [];
  for (let i = 0; i < 2400; i++) { step(); T.updateMatrixWorld(true); const m = body.localToWorld(mouthL.clone());
    let d = Infinity; for (const c of col) d = Math.min(d, Math.hypot(m.x - c.x, m.y - c.y, m.z - c.z) - c.r);
    const w = T.userData.feedW ?? 0; if (w > 0.9) feedD.push(d); else if (w < 0.05) walkD.push(d); }
  return { feedD, walkD };
});
const U = 10, q = (a, f) => { const s = [...a].sort((x, y) => x - y); return s.length ? +(s[Math.floor((s.length - 1) * f)] * U).toFixed(1) : null; };
const out = { at: new Date().toISOString(), feedingFrames: res.feedD.length, mouthToGrain_um_whileFeeding: { min: q(res.feedD, 0), median: q(res.feedD, 0.5), max: q(res.feedD, 1) }, mouthToGrain_um_whileWalking: { median: q(res.walkD, 0.5) }, errors: logs.errors.slice(0, 3) };
console.log(JSON.stringify(out, null, 1));
writeFileSync(new URL('../Docs/feed-report.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
await browser.close();
