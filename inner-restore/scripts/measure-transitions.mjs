// 動き⑨「動きのつなぎ」を、別の測り方で確かめる（2026-12-12、持ち主の決まり「3回上がらなければ方法を変える」による切り替え）。
// これまでの測り方：体の位置から見た骨の1コマの動き → 体が追いつく分まで数えてしまい、見えない値で止まっていた。
// この道具：すべての骨のワールドでの位置を 60fps で記録し、2階の差（1コマの加速、cm）を取る。
//   つなぎの間（切りかえの前後 0.6秒）の最大を、ふだんの歩き・走りの落ち着いた動き（同じ長さの窓）の最大と比べ、
//   それ以下なら「飛び（ポップ）なし」とする。前後の窓の値（before / after）も出す。
// 使い方: node scripts/measure-transitions.mjs [出力 JSON]   （SEED は measure-motion と同じ。既定 1）
import { launch, ORIGIN, waitReady } from './lib-browser.mjs';
import { writeFileSync } from 'node:fs';

const OUT = process.argv[2] || '';
const init = [`try{localStorage.setItem('ir.tts','off');localStorage.setItem('ir.tut','9');localStorage.setItem('ir.intro','off')}catch{}`];
const SEED = process.env.SEED ?? '1';
if (SEED !== 'off') init.push(`(()=>{let a=${Number(SEED) >>> 0}||1;Math.random=()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}})()`);

const { browser, page } = await launch({ width: 480, height: 270, initScripts: init });
const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
await page.goto(ORIGIN + `/?zone=photo&noentry&post=off&sim=0`); await waitReady(page);
const res = await page.evaluate(() => {
  const D = window.__diver, P = window.__pos, V = P.constructor, CM = 85, st = window.__stage;
  window.__begin(); window.__force = { x: 0, y: 0 }; window.__advance(60, 1 / 30);
  for (let x = -60; x <= 60; x += 10) for (let z = -50; z <= 50; z += 10) st.health.heal(x, z, 12, 1);
  const bones = []; D.root.traverse((o) => { if (o.isBone) bones.push(o); });
  // 1コマごとの全骨のワールド位置
  const rec = [], sw = [], hh = []; const v = new V();
  const step = (f) => { window.__force = f; window.__advance(1, 1 / 60); D.root.updateMatrixWorld(true); rec.push(bones.map((b) => b.getWorldPosition(v).toArray())); hh.push(P.y - st.floorHeight(P.x, P.z)); sw.push(P.y - st.floorHeight(P.x, P.z) > 0.03); };
  const seg = (f, n) => { const a = rec.length; for (let i = 0; i < n; i++) step(typeof f === 'function' ? f(i) : f); return a; };
  // 加速（2階の差）の各コマの最大（骨の中で）
  const acc = (i) => { let m = 0; const a = rec[i - 1], b = rec[i], c = rec[i + 1]; for (let k = 0; k < b.length; k++) { const x = c[k][0] - 2 * b[k][0] + a[k][0], y = c[k][1] - 2 * b[k][1] + a[k][1], z = c[k][2] - 2 * b[k][2] + a[k][2]; m = Math.max(m, Math.hypot(x, y, z)); } return m * CM; };
  const maxIn = (s, e) => { let m = 0, at = s; for (let i = Math.max(1, s); i < Math.min(rec.length - 1, e); i++) { const a = acc(i); if (a > m) { m = a; at = i; } } return { m: +m.toFixed(2), at: at - s }; };
  P.x = -40; P.z = 0; window.__advance(30, 1 / 60);
  const yaw = Math.PI / 2, W = 36;   // 窓 0.6秒
  const out = {};
  // 0 待機 → 歩き → 走り → 止まる
  const idle = seg({ x: 0, y: 0 }, 90);
  const walk = seg({ x: 0, y: 0.5, yaw }, 120);
  const run = seg({ x: 0, y: 1, yaw, dash: true }, 120);
  const stop = seg({ x: 0, y: 0 }, 90);
  out.idle_walk = { tr: maxIn(walk - 6, walk + W), before: maxIn(idle + 30, idle + 30 + W), after: maxIn(walk + 60, walk + 60 + W) };
  out.walk_run = { tr: maxIn(run - 6, run + W), before: maxIn(walk + 60, walk + 60 + W), after: maxIn(run + 70, run + 70 + W) };
  out.run_stop = { tr: maxIn(stop - 6, stop + W), before: maxIn(run + 70, run + 70 + W), after: maxIn(stop + 50, stop + 50 + W) };
  // 泳ぎ始め（上へ）→ 泳ぎ → 沈んで着地（まっすぐ）
  const up = seg({ x: 0, y: 0, up: true }, 90);
  const sink = seg((i) => ({ x: 0, y: 0, down: hh[hh.length - 1] > 0.03 }), 300);
  const landAt = (from) => { for (let i = from + 1; i < sw.length; i++) if (sw[i - 1] && !sw[i]) return i; return -1; };
  const land = landAt(sink);
  out.swim_start = { tr: maxIn(up - 6, up + W), before: maxIn(stop + 50, stop + 50 + W), after: maxIn(up + 50, up + 50 + W) };
  if (land > 0) out.land_straight = { tr: maxIn(land - 12, land + W), before: maxIn(land - 12 - W, land - 12), after: maxIn(land + W + 30, land + 2 * W + 30) };
  // 進みながら泳ぎ → 進みながら着地 → そのまま歩き
  const up2 = seg({ x: 0, y: 0, up: true }, 60);
  const swimF = seg({ x: 0, y: 1, yaw: -yaw }, 60);
  const sinkF = seg((i) => ({ x: 0, y: 1, yaw: -yaw, down: hh[hh.length - 1] > 0.03 }), 300);
  const landF = landAt(sinkF);
  if (landF > 0) out.land_moving = { tr: maxIn(landF - 12, landF + W), before: maxIn(landF - 12 - W, landF - 12), after: maxIn(landF + W + 30, landF + 2 * W + 30) };
  // 泳いで止まる（進む → 手を離す）
  const up3 = seg({ x: 0, y: 0, up: true }, 40);
  const sw3 = seg({ x: 0, y: 1, yaw, up: true }, 90);
  const sw3s = seg({ x: 0, y: 0, up: true }, 90);
  out.swim_stop = { tr: maxIn(sw3s - 6, sw3s + W), before: maxIn(sw3 + 40, sw3 + 40 + W), after: maxIn(sw3s + 50, sw3s + 50 + W) };
  // 水中のつなぎ（2026-12-12 ㉜）：泳ぎながら向きを180°変える・上る→下る・前へ泳ぐ→上る。前後は「落ち着いて泳ぐ」窓
  const sw4 = seg({ x: 0, y: 1, yaw }, 60);
  const turn = seg({ x: 0, y: 1, yaw: -yaw }, 90);
  out.swim_turn = { tr: maxIn(turn - 6, turn + W), before: maxIn(sw4 + 20, sw4 + 20 + W), after: maxIn(turn + 50, turn + 50 + W) };
  const rise = seg({ x: 0, y: 0, up: true }, 60);
  const dive = seg((i) => ({ x: 0, y: 0, down: hh[hh.length - 1] > 1.2 }), 60);
  out.swim_up_down = { tr: maxIn(dive - 6, dive + W), before: maxIn(rise + 20, rise + 20 + W), after: maxIn(dive + 20, dive + 20 + W) };
  const fw5 = seg({ x: 0, y: 1, yaw }, 70);
  const fwUp = seg({ x: 0, y: 1, yaw, up: true }, 70);
  out.swim_fwd_up = { tr: maxIn(fwUp - 6, fwUp + W), before: maxIn(fw5 + 30, fw5 + 30 + W), after: maxIn(fwUp + 30, fwUp + 30 + W) };
  // 合格の線：ふだんの歩き・走りの落ち着いた動きの最大（足が着く・離れるときの加速）。つなぎがこれを超えると「飛び」として目に見える
  const base = Math.max(out.walk_run.before.m, out.walk_run.after.m);
  for (const k of Object.keys(out)) { const o = out[k]; if (o.tr) o.ok = o.tr.m <= base + 0.05; }
  out.base = base;
  out.meta = { hUp: hh.slice(up, up + 90).filter((_, i) => i % 15 === 0).map((x) => +x.toFixed(2)), hSink: hh.slice(sink, sink + 300).filter((_, i) => i % 30 === 0).map((x) => +x.toFixed(2)), frames: rec.length, land: land - sink, landF: landF - sinkF };
  return out;
});
console.log(JSON.stringify(res, null, 1));
if (errs.length) console.log('errors', errs);
if (OUT) writeFileSync(OUT, JSON.stringify(res, null, 2));
await browser.close();
