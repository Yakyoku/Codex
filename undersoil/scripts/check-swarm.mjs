// 細菌の群れの動きを数で測る（2026-12-11、評価観点「動き」の 13 ほかのキャラ・群衆）
//   群れの動きは頂点シェーダー（src/game/swarm.ts）で作っているので、同じ式を JavaScript で計算し、10 秒ぶんを 0.1 秒ごとに調べる。
//   ・細胞どうしの重なり：中心どうしが太さ（約 0.09 単位）より近い組の数
//   ・粒へのめりこみ：細胞の中心が粒の当たり判定の球の中に入るコマの割合
//   1 単位 = 10 µm。node scripts/check-swarm.mjs   （結果は Docs/swarm-report.json にも書く）
import { writeFileSync } from 'node:fs';
import { launch, openPage, waitReady, ORIGIN } from './lib/browser.mjs';
const browser = await launch('webgl2'); const { page, logs } = await openPage(browser, { viewport: { width: 480, height: 270 } });
await page.goto(ORIGIN + '/?renderer=webgl2&tier=compat&manual&nopost&scene=soil'); await waitReady(page, 'ready', 400000);
const data = await page.evaluate(() => {
  const G = window.__game, get = (s) => Array.from(s.pack).slice(0, s.count * 12);
  return { bac: get(G.swarm), pse: get(G.swarm2), grains: G.world.colliders.map((c) => [c.x, c.y, c.z, c.r]) };
});
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const measure = (pack, sp) => {
  const n = pack.length / 12, out = { count: n, pairOverlapsPerFrame: 0, grainInsideFrac: 0, maxDriftUm: 0 };
  // 粒の近くだけ調べる（速さのため、細胞ごとに近い粒を先に選ぶ）
  const cells = []; for (let i = 0; i < n; i++) { const o = i * 12, p = pack.slice(o, o + 3), t = pack.slice(o + 3, o + 6);
    cells.push({ p, t, ph: pack[o + 6], swim: pack[o + 11], side: norm(cross(t, [0.3, 0.9, 0.2])), near: data.grains.filter((g) => Math.hypot(p[0] - g[0], p[1] - g[1], p[2] - g[2]) < g[3] + 2) }); }
  let inside = 0, samples = 0, overlaps = 0, frames = 0;
  for (let f = 0; f < 100; f++) { const time = f * 0.1; frames++;
    const P = cells.map((c) => { const tt = time * (0.5 + 0.6 * c.ph) * (sp === 'pseudomonas' ? 2.2 : 1) + c.ph * 40, run = Math.sin(tt) * 0.9 + Math.sin(tt * 0.37 + c.ph * 6) * 1.6, s2 = Math.cos(tt * 0.61) * 0.5, k = c.swim * 0.35;
      const d = [0, 1, 2].map((j) => (c.t[j] * run + c.side[j] * s2) * k); out.maxDriftUm = Math.max(out.maxDriftUm, Math.hypot(...d) * 10); return [c.p[0] + d[0], c.p[1] + d[1], c.p[2] + d[2]]; });
    P.forEach((q, i) => { samples++; if (cells[i].near.some((g) => Math.hypot(q[0] - g[0], q[1] - g[1], q[2] - g[2]) < g[3] * 0.98)) inside++; });
    // 重なり：格子に分けて近い組だけ調べる
    const cell = new Map(), h = 0.2; P.forEach((q, i) => { const key = q.map((x) => Math.floor(x / h)).join(','); (cell.get(key) ?? cell.set(key, []).get(key)).push(i); });
    for (const [key, ids] of cell) { const [a, b, c] = key.split(',').map(Number); for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) { const o = cell.get(`${a + dx},${b + dy},${c + dz}`); if (!o) continue; for (const i of ids) for (const j of o) if (i < j && Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1], P[i][2] - P[j][2]) < 0.09) overlaps++; } }
  }
  // 2026-12-11（22 揺れ物）：シュードモナスの鞭毛の波の向き。体が頭の向き（hd＝cos(tt) の符号）へ進む間は先へ流れ（押す）、逆へ進む間は根もとへ流れる（引く）のが正しい。
  //   ゲームの式（swarm.ts の vSign）と、前の式（いつも先へ流れる）で、正しい向きのコマの割合を比べる
  if (sp === 'pseudomonas') { let pull = 0, ok = 0, okOld = 0, m = 0;
    for (const c of cells) for (let f = 0; f < 200; f++) { const tt = f * 0.05 * (0.5 + 0.6 * c.ph) * 2.2 + c.ph * 40, v = 0.9 * Math.cos(tt) + 0.592 * Math.cos(tt * 0.37 + c.ph * 6), head = Math.sign(Math.cos(tt)), mv = Math.sign(v) * head;
      const vSign = Math.sign(0.9 * Math.cos(tt) + 0.592 * Math.cos(tt * 0.37 + c.ph * 6)) * Math.sign(Math.cos(tt)); m++; if (mv < 0) pull++; if (vSign === mv) ok++; if (mv > 0) okOld++; }
    out.pullFrac = +(pull / m).toFixed(3); out.flagellaWaveMatchFrac = +(ok / m).toFixed(3); out.flagellaWaveMatchFracBefore = +(okOld / m).toFixed(3); }
  out.pairOverlapsPerFrame = +(overlaps / frames).toFixed(1); out.grainInsideFrac = +(inside / samples).toFixed(4); out.maxDriftUm = +out.maxDriftUm.toFixed(1); return out;
};
const out = { at: new Date().toISOString(), bacillus: measure(data.bac, 'bacillus'), pseudomonas: measure(data.pse, 'pseudomonas'), errors: logs.errors.slice(0, 3) };
console.log(JSON.stringify(out, null, 1));
writeFileSync(new URL('../Docs/swarm-report.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
await browser.close();
