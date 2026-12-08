// VR 酔い②の測定：区域を横切ってまっすぐ歩いた（ぶつかりで押し戻されながら）ときの、足場の上下の揺れを、これまでの追い方（old）と、ならして穏やかに追う方式（neu）で比べる。
//   値は人の大きさに直した m 単位（K＝1m 相当）の上下の速さ（maxV_K）と加速度の二乗平均（rmsA_K）、床より下がった量の平均（lag_K）。
//   node scripts/measure-vr-bob.mjs 2 0.4 0.6 3.0   （潜行士の身長[世界の単位]・上下の速さの上限[m/秒]・下がってよい量[m]・ばねの強さ）
//   注意：これは vr.ts と同じ式をページの中でなぞったもの（ゲームの描画ループそのものは動かさない）
import { launch, ORIGIN, waitReady } from './lib-browser.mjs';
const H = Number(process.argv[2]), CAP = Number(process.argv[3]), LIM = Number(process.argv[4]), KK = Number(process.argv[5]);
for (const zone of (process.argv.slice(6).length ? process.argv.slice(6) : ['retina','photo','villi','alveolus','endo'])) {
  const { browser, page } = await launch({ width: 320, height: 200 });
  await page.goto(ORIGIN + `/vr/?zone=${zone}`); await waitReady(page);
  const r = await page.evaluate(([H, CAP, LIM, KK]) => {
    const st = window.__stage, K = H / 1.7, sp = 1.6 * K * 1.6, dt = 1 / 72; const [W, D] = st.size;
    const run = (mode) => { let lagS = 0, lagN = 0; let y = null, vy = 0, py = null, pv = 0, maxA = 0, sumA2 = 0, n = 0, maxV = 0;
      for (let lane = -2; lane <= 2; lane++) { const z = lane * D * 0.15; const P = window.__rig.position.clone(); P.set(-W / 2 + 16, 0, z); y = null; vy = 0; py = null;
        for (let it = 0; it < 20000 && P.x < W / 2 - 16; it++) { P.x += sp * dt; P.z += (z - P.z) * 0.02; st.collide?.(P, 0.45 * K); const x = P.x, zz = P.z; let want;
          if (mode === 'old') want = st.floorHeight(x, zz);
          else { let s = 0, w = 0; const R = 2.2 * K; for (const [ox, oz, ww] of [[0,0,2],[R,0,1],[-R,0,1],[0,R,1],[0,-R,1],[R*.7,R*.7,.7],[-R*.7,R*.7,.7],[R*.7,-R*.7,.7],[-R*.7,-R*.7,.7]]) { s += st.floorHeight(x + ox, zz + oz) * ww; w += ww; } want = Math.max(s / w, st.floorHeight(x, zz) - LIM * K); }
          if (y === null) { y = want; py = y; pv = 0; continue; }
          if (mode === 'old') y += (want - y) * Math.min(1, dt * 6);
          else { const k = KK; const a = k * k * (want - y) - 2 * k * vy; vy += a * dt; const lagK = Math.max(0, st.floorHeight(x, zz) - y) / (LIM * K); const cap = CAP * K * (1 + 6 * Math.max(0, lagK - 0.4)); vy = Math.max(-cap, Math.min(cap, vy)); y = Math.max(y + vy * dt, st.floorHeight(x, zz) - 2 * LIM * K); lagS += Math.max(0, st.floorHeight(x, zz) - y); lagN++; }
          const v = (y - py) / dt, a = (v - pv) / dt; if (n > 2) { maxA = Math.max(maxA, Math.abs(a)); sumA2 += a * a; maxV = Math.max(maxV, Math.abs(v)); } n++; py = y; pv = v; } }
      return { rmsA_K: +(Math.sqrt(sumA2 / n) / K).toFixed(2), maxV_K: +(maxV / K).toFixed(2), lag_K: lagN ? +(lagS / lagN / K).toFixed(2) : 0 }; };
    return { old: run('old'), neu: run('new') };
  }, [H, CAP, LIM, KK]);
  console.log(zone, JSON.stringify(r)); await browser.close();
}
