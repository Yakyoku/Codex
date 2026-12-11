// 生き物の「動き」を数で測る（2026-12-09、評価観点「動き」の初回採点のため。藤田さんの実機プレイは使わず、1 コマずつ進めて記録する）
//   ?manual で描画を止め、ゲームの更新（game.update）だけを 1/60 秒ずつ呼んで時間を進め、土をしめらせて生き物を起こしてから、次を記録する。
//   クマムシ：体の位置と速さ、脚の先（目覚めた直後、最初に立ち止まって食べるまでの約 5 秒を記録。脚ごとの最下点から体長の 1% 以内を接地とみなす）（体のいちばん下の頂点の集まり 8 か所）の位置。接地中の脚の先が地面の上で滑る量と、脚が地面に着く順番
//   コルポーダ：泳ぐ速さ、1 コマあたりの向きの変わり方（30°以上はポップ）、速さが 1 コマで急に変わる回数、殻から出るときの大きさの飛び
//   node scripts/check-motion.mjs   （結果は Docs/motion-report.json にも書く）
import { writeFileSync } from 'node:fs';
import { launch, openPage, waitReady, ORIGIN } from './lib/browser.mjs';
const browser = await launch('webgl2'); const { page, logs } = await openPage(browser, { viewport: { width: 480, height: 270 } });
await page.goto(ORIGIN + '/?renderer=webgl2&tier=compat&manual&nopost&scene=soil'); await waitReady(page, 'ready', 400000);
const res = await page.evaluate(() => {
  const W = window, G = W.__game, T = G.tardigrade.group; if (W.__t === undefined) W.__t = performance.now();
  let tt = 0; const step = () => { tt += 1 / 60; G.update(1 / 60, tt); };
  const cols = G.creatures.group.children;
  const colRec = cols.map(() => ({ p: [], q: [], s: [], vis: [] }));
  const recCol = () => cols.forEach((r, i) => { colRec[i].p.push(r.position.toArray()); colRec[i].q.push(r.quaternion.toArray()); colRec[i].s.push(r.scale.x); });
  for (let i = 0; i < 30; i++) step();
  G.setWetAll(1);
  for (let i = 0; i < 240; i++) { step(); recCol(); }
  for (let i = 0; i < 1200 && !G.tardigrade.active(); i++) step();
  for (let i = 0; i < 90; i++) step();
  let body = null; T.traverse((o) => { if (o.isMesh && o.name.startsWith('tardigrade_body') && o.visible && o.morphTargetInfluences && !body) body = o; });
  const geo = body.geometry, pa = geo.attributes.position, mp = geo.morphAttributes.position;
  T.updateMatrixWorld(true);
  const W0 = []; for (let i = 0; i < pa.count; i++) W0.push(new (T.position.constructor)().fromBufferAttribute(pa, i).applyMatrix4(body.matrixWorld));
  let ymin = Infinity, ymax = -Infinity; for (const w of W0) { ymin = Math.min(ymin, w.y); ymax = Math.max(ymax, w.y); }
  const low = W0.map((w, i) => [w, i]).filter(([w]) => w.y < ymin + (ymax - ymin) * 0.12).sort((a, b) => a[0].y - b[0].y);
  let xs = W0.map((w) => w.x), zs = W0.map((w) => w.z); const len = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
  const groups = []; for (const [w, i] of low) { if (groups.some((g) => Math.hypot(g.c.x - w.x, g.c.z - w.z) < len * 0.07)) continue; groups.push({ c: w.clone(), idx: i }); if (groups.length >= 8) break; }
  const footAt = (idx) => { const v = new (T.position.constructor)().fromBufferAttribute(pa, idx); const inf = body.morphTargetInfluences; for (let j = 0; j < mp.length; j++) if (inf[j]) { v.x += mp[j].getX(idx) * inf[j]; v.y += mp[j].getY(idx) * inf[j]; v.z += mp[j].getZ(idx) * inf[j]; } return v.applyMatrix4(body.matrixWorld); };
  const head0 = new (T.position.constructor)(0, 0, -1).applyQuaternion(T.quaternion);
  const order = groups.map((g) => { const d = g.c.clone().sub(T.position); return { idx: g.idx, along: d.dot(head0), side: Math.sign(d.x * head0.z - d.z * head0.x) }; });
  const tp = [], feet = groups.map(() => []);
  for (let i = 0; i < 300; i++) { step(); T.updateMatrixWorld(true); tp.push(T.position.toArray()); groups.forEach((g, k) => feet[k].push(footAt(g.idx).toArray())); recCol(); }
  // 殻から出る場面：いったん乾かして殻にこもらせ、もう一度ぬらして、出る前後を記録する
  G.setWetAll(0); for (let i = 0; i < 60; i++) step();
  const exc = cols.map(() => ({ p: [], q: [], vis: [] }));
  for (const c of G.world.grid.cells) { c.water = 1; c.microbes = 1; c.carbon = 1; }
  for (let i = 0; i < 600; i++) { step(); cols.forEach((r, k) => { exc[k].p.push(r.position.toArray()); exc[k].q.push(r.quaternion.toArray()); let v = false; r.traverse((o) => { if (o.isMesh && o.visible && !/cyst/.test(o.name)) v = true; }); exc[k].vis.push(v); }); }
  // 2026-12-11：コルポーダが粒の中へ入りこむかを測るため、粒の当たり判定の球を返す
  const grains = G.world.colliders.map((c) => [c.x, c.y, c.z, c.r]);
  return { len, order, tp, feet, colRec, exc, grains, wake: G.tardigrade.active() };
});
const hyp = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const U = 10;
const out = { at: new Date().toISOString() };
{ const { tp, feet, len, order } = res;
  let dist = 0; for (let i = 1; i < tp.length; i++) dist += hyp(tp[i], tp[i - 1]); const v = dist / (tp.length / 60);
  const slips = [], sslip = [], contact = feet.map(() => []), sp = []; for (let i = 1; i < tp.length; i++) sp.push(hyp(tp[i], tp[i - 1])); const spMax = Math.max(...sp);
  feet.forEach((f, k) => { const ymin = Math.min(...f.map((p) => p[1])); for (let i = 1; i < f.length; i++) { const on = f[i][1] < ymin + len * 0.01 && f[i - 1][1] < ymin + len * 0.01; contact[k].push(on ? 1 : 0); if (on && sp[i - 1] > spMax * 0.5) { slips.push(hyp(f[i], f[i - 1]));
    // 向きつきの滑り：足先の動きを体の進む向きへ投影し、体の動きで割る（負＝足が後ろへ流れる＝体が遅すぎる、正＝体が速すぎて足が引きずられる）
    const bx = tp[i][0] - tp[i - 1][0], bz = tp[i][2] - tp[i - 1][2], bl = Math.hypot(bx, bz); if (bl > 1e-9) sslip.push(((f[i][0] - f[i - 1][0]) * bx + (f[i][2] - f[i - 1][2]) * bz) / (bl * bl)); } } });
  slips.sort((a, b) => a - b); const med = slips[Math.floor(slips.length / 2)] ?? 0, p90 = slips[Math.floor(slips.length * 0.9)] ?? 0;
  const bodyPerFrame = v / 60;
  // 2026-12-11：クマムシはときどき止まって食べる（乱数）ので、全体の平均の速さは測るたびにぶれる。歩いているコマ（その場の速さが最大の 8 割以上）だけの平均の速さも出す
  const walkF = sp.filter((s) => s > spMax * 0.8), vWalk = walkF.length ? (walkF.reduce((a, b) => a + b, 0) / walkF.length) * 60 : 0;
  const downs = contact.map((c) => { const t = []; for (let i = 1; i < c.length; i++) if (c[i] && !c[i - 1]) t.push(i); return t; });
  const legs = order.map((o, k) => ({ along: +(o.along / len).toFixed(2), side: o.side, touchdowns: downs[k].slice(0, 4), duty: +(contact[k].reduce((a, b) => a + b, 0) / contact[k].length).toFixed(2) }));
  out.tardigrade = { awake: res.wake, bodyLength_um: +(len * U).toFixed(0), speed_um_s: +(v * U).toFixed(1), speed_bodyLengths_s: +(v / len).toFixed(2), walkingSpeed_um_s: +(vWalk * U).toFixed(1), walkingSpeed_bodyLengths_s: +(vWalk / len).toFixed(3), walkingFrames: walkF.length, footSlipMedian_um_per_frame: +(med * U).toFixed(2), footSlipP90_um_per_frame: +(p90 * U).toFixed(2), slipRatioToBody: +(med / Math.max(bodyPerFrame, 1e-9)).toFixed(2), slipRatioToWalking: +(med / Math.max(vWalk / 60, 1e-9)).toFixed(2), signedSlipMedian: +([...sslip].sort((a, b) => a - b)[Math.floor(sslip.length / 2)] ?? 0).toFixed(2), contactSamples: slips.length, legs };
}
{ out.colpoda = res.colRec.map((c) => {
    const n = c.p.length; let vmax = 0, vs = [], jumps = 0, popTurns = 0, maxTurn = 0, scaleJumps = 0;
    // 1回目（240コマ）と2回目の記録のあいだは時間が飛んでいるので、つなぎ目の1コマは数えない
    for (let i = 1; i < n; i++) { if (i === 240) continue; const d = Math.hypot(c.p[i][0] - c.p[i - 1][0], c.p[i][1] - c.p[i - 1][1], c.p[i][2] - c.p[i - 1][2]) * 60; vs.push(d); vmax = Math.max(vmax, d);
      const q0 = c.q[i - 1], q1 = c.q[i]; const dot = Math.abs(q0[0] * q1[0] + q0[1] * q1[1] + q0[2] * q1[2] + q0[3] * q1[3]); const ang = 2 * Math.acos(Math.min(1, dot)) * 180 / Math.PI; maxTurn = Math.max(maxTurn, ang); if (ang > 30) popTurns++;
      if (Math.abs(c.s[i] - c.s[i - 1]) > 0.05) scaleJumps++; }
    for (let i = 1; i < vs.length; i++) if (i !== 239 && Math.abs(vs[i] - vs[i - 1]) > 0.5 * Math.max(vs[i], vs[i - 1], 1e-6) && Math.max(vs[i], vs[i - 1]) > 1) jumps++;
    // 体（長さ 約 50µm、半径 約 2 単位）が粒の当たり判定の球に重なるコマの数と、いちばん深い重なり
    let overlap = 0, deep = 0; for (const q of c.p) { let pen = 0; for (const g of res.grains) pen = Math.max(pen, g[3] + 2 - Math.hypot(q[0] - g[0], q[1] - g[1], q[2] - g[2])); if (pen > 0) overlap++; deep = Math.max(deep, pen); }
    vs.sort((a, b) => a - b); return { grainOverlapFrames: overlap, grainPenetrationMax_um: +(deep * U).toFixed(1), speedMedian_um_s: +(vs[Math.floor(vs.length / 2)] * U).toFixed(1), speedMax_um_s: +(vmax * U).toFixed(1), maxTurn_deg_per_frame: +maxTurn.toFixed(1), popTurns, speedJumps: jumps, scaleJumps, frames: n };
  }); }
out.excyst = res.exc.map((c) => { let born = c.vis.indexOf(true), vmax = 0, tmax = 0; const enc = c.vis[0] === false;
  for (let i = Math.max(1, born - 5); i < Math.min(c.p.length, born + 120); i++) { const d = Math.hypot(c.p[i][0] - c.p[i - 1][0], c.p[i][1] - c.p[i - 1][1], c.p[i][2] - c.p[i - 1][2]) * 60; vmax = Math.max(vmax, d);
    const q0 = c.q[i - 1], q1 = c.q[i]; const dot = Math.abs(q0[0] * q1[0] + q0[1] * q1[1] + q0[2] * q1[2] + q0[3] * q1[3]); tmax = Math.max(tmax, 2 * Math.acos(Math.min(1, dot)) * 180 / Math.PI); }
  return { encystedFirst: enc, bornFrame: born, speedMaxAroundBirth_um_s: +(vmax * U).toFixed(1), turnMaxAroundBirth_deg_per_frame: +tmax.toFixed(1) }; });
out.errors = logs.errors.slice(0, 3);
console.log(JSON.stringify(out, null, 1));
writeFileSync(new URL('../Docs/motion-report.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
await browser.close();
