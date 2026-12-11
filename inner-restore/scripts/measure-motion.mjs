// 「動き」の観点（2026-12-09 追加）の根拠を自動で測る。藤田さんの実機プレイは使わず、入力を固定して1コマずつ進めて記録する。
// 使い方: node scripts/measure-motion.mjs [出力 JSON のパス]
//   人の大きさに換算した値（cm・m/秒）は、潜行士の身長 2µm を 1.7m とみなして出す（1µm＝85cm 相当）
import { launch, ORIGIN, waitReady } from './lib-browser.mjs';
import { writeFileSync } from 'node:fs';

const OUT = process.argv[2] || '';
const init = [`try{localStorage.setItem('ir.tts','off');localStorage.setItem('ir.tut','9');localStorage.setItem('ir.intro','off')}catch{}`];
// 乱数を決まった種で固定する（2026-12-11）：待機の仕草・呼吸の長さが Math.random で決まり、同じ測り方でも値が揺れていた（沈んで着地 12.8〜19.8cm）。
// SEED=数字 で種を変えられる。SEED=off で固定しない
const SEED = process.env.SEED ?? '1';
if (SEED !== 'off') init.push(`(()=>{let a=${Number(SEED) >>> 0}||1;Math.random=()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};})()`);

async function run(zone, fn, arg) {
  const { browser, page } = await launch({ width: 480, height: 270, initScripts: init });
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(ORIGIN + `/?zone=${zone}&noentry&post=off`); await waitReady(page);
  await page.evaluate(() => { window.__begin(); window.__force = { x: 0, y: 0 }; window.__advance(60); });
  await page.evaluate(LIB);
  const r = await page.evaluate(fn, arg);
  await browser.close();
  return { ...r, errs };
}

// ページの中で使う道具（window.M に置く）
const LIB = () => {
  const D = window.__diver, st = window.__stage, P = window.__pos, CM = 85;
  const V = P.constructor;
  const B = (n) => D.b[n].bone;
  const wp = (n) => { const v = new V(); B(n).getWorldPosition(v); return v; };
  const steps = []; const au = window.__audio; const orig = au.step.bind(au); let frame = 0; au.step = (...a) => { steps.push(frame); return orig(...a); };
  const fwd = () => new V(Math.sin(D.root.rotation.y), 0, Math.cos(D.root.rotation.y));
  const adv = (n = 1, dt = 1 / 30) => { for (let i = 0; i < n; i++) { window.__advance(1, dt); frame++; D.root.updateMatrixWorld(true); } };
  const sample = () => {
    const f = fwd(), pv = wp('pelvis'), o = {};
    for (const n of ['footL', 'footR', 'handL', 'handR', 'head', 'chest', 'pelvis']) { const w = wp(n); o[n] = { x: w.x, y: w.y, z: w.z, fl: st.floorHeight(w.x, w.z), fw: (w.x - pv.x) * f.x + (w.z - pv.z) * f.z, sd: (w.x - pv.x) * f.z - (w.z - pv.z) * f.x }; }
    // 胸の前への傾き（度）：胸から頭への向きと、真上との角度を、進む向きに投影
    const c = wp('chest'), h = wp('head'); const dx = h.x - c.x, dy = h.y - c.y, dz = h.z - c.z;
    o.lean = Math.atan2(dx * f.x + dz * f.z, dy) * 180 / Math.PI;
    o.root = { x: P.x, y: P.y, z: P.z }; o.face = D.root.rotation.y; o.frame = frame;
    const cam = window.__camera; o.cam = { x: cam.position.x, y: cam.position.y, z: cam.position.z };
    // 足首より先の、ひざから下に対する足の角度（かかと着地・つま先蹴りの代わりの目安）
    for (const s of ['L', 'R']) { const a = wp('shin' + s), b = wp('foot' + s); o['shinV' + s] = Math.atan2(Math.hypot(b.x - a.x, b.z - a.z) * Math.sign((b.x - a.x) * f.x + (b.z - a.z) * f.z), a.y - b.y) * 180 / Math.PI; }
    return o;
  };
  // 局所の骨の位置（体の向きを基準）：遷移で姿勢が飛ぶかを見る
  const local = () => { const out = {}; const inv = D.root.matrixWorld.clone().invert(); for (const n of Object.keys(D.b)) { const v = wp(n).applyMatrix4(inv); out[n] = v; } return out; };
  const contact = (rec, foot) => { const h = rec.map((r) => r[foot].y - r[foot].fl); const m = Math.min(...h); return h.map((x) => x < m + 0.012); };   // 足首の高さの最低から 1cm（0.012µm）以内。2026-12-11 に 5cm 相当（0.05）から直した：下ろしてくる途中の足（床から約8cm）を「着いている」と数えていた
  const slip = (rec, foot) => { const c = contact(rec, foot), d = []; for (let i = 1; i < rec.length; i++) if (c[i] && c[i - 1]) d.push(Math.hypot(rec[i][foot].x - rec[i - 1][foot].x, rec[i][foot].z - rec[i - 1][foot].z) * CM); return d; };
  const q = (a, p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
  const corr = (a, b) => { const n = a.length, ma = a.reduce((s, x) => s + x, 0) / n, mb = b.reduce((s, x) => s + x, 0) / n; let sab = 0, sa = 0, sb = 0; for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); sa += (a[i] - ma) ** 2; sb += (b[i] - mb) ** 2; } return sab / Math.sqrt(sa * sb); };
  const r2 = (x, k = 2) => +x.toFixed(k);
  window.M = { D, st, P, CM, V, wp, adv, sample, local, contact, slip, q, corr, r2, steps, fwd, get frame() { return frame; } };
};

// 1. 歩き・走り：足すべり・歩幅・腕振り・頭の上下・前傾・足音のずれ
const gaitTest = async ({ dash, dt, frames }) => {
  const { adv, sample, slip, contact, q, corr, r2, CM, steps, P } = window.M;
  window.__force = { x: 0, y: 1, yaw: window.__yaw?.() ?? undefined, dash }; adv(Math.round(1.5 / dt), dt);
  const rec = []; const s0 = steps.length; const p0 = { x: P.x, z: P.z };
  for (let i = 0; i < frames; i++) { adv(1, dt); rec.push(sample()); }
  const dist = Math.hypot(P.x - p0.x, P.z - p0.z), T = frames * dt, speed = dist / T;
  const sl = [...slip(rec, 'footL'), ...slip(rec, 'footR')].map((x) => x * ((1 / 60) / dt));   // 60fps の1コマあたりに直す（2026-12-11 まで逆に掛けていた：30fps で4倍・10fps で36倍の値になっていた）
  // 歩の着地（接地の始まり）
  const onsets = (foot) => { const c = contact(rec, foot), o = []; for (let i = 1; i < c.length; i++) if (c[i] && !c[i - 1] && (!o.length || i - o[o.length - 1] > 4)) o.push(i); return o; };
  const oL = onsets('footL'), oR = onsets('footR'); const all = [...oL, ...oR].sort((a, b) => a - b);
  const stepT = all.length > 2 ? (all[all.length - 1] - all[0]) / (all.length - 1) * dt : 0;
  const strideCM = stepT * speed * CM;   // 1歩で進む距離
  const fwdL = rec.map((r) => r.footL.fw), fwdR = rec.map((r) => r.footR.fw), hL = rec.map((r) => r.handL.fw), hR = rec.map((r) => r.handR.fw);
  const headY = rec.map((r) => r.head.y - r.root.y);
  const lean = rec.reduce((s, r) => s + r.lean, 0) / rec.length;
  const stepFrames = steps.slice(s0).map((f) => f - (window.M.frame - frames));
  const off = stepFrames.map((f) => { let best = 99; for (const o of all) if (Math.abs(o - f) < Math.abs(best)) best = o - f; return best; }).filter((x) => Math.abs(x) < 20);
  // 足の角度（すねに対する）：かかと着地のとき足首が上を向くか
  const ang = rec.map((r) => r.shinVL);
  return { speed: r2(speed), speedMs: r2(speed * 0.85), heightsPerSec: r2(speed / 2), slip60: { med: r2(q(sl, 0.5)), p90: r2(q(sl, 0.9)), max: r2(Math.max(...sl)) }, stepT: r2(stepT), stepsPerSec: r2(stepT ? 1 / stepT : 0), strideCM: r2(strideCM, 0),
    armLegCorr: { handL_footR: r2(corr(hL, fwdR)), handL_footL: r2(corr(hL, fwdL)), handR_footL: r2(corr(hR, fwdL)) }, handSwingCM: r2((Math.max(...hL) - Math.min(...hL)) * CM, 0),
    headBobCM: r2((q(headY, 0.95) - q(headY, 0.05)) * CM, 1), leanDeg: r2(lean, 1), footstepOffsetFrames: { n: off.length, mean: r2(off.reduce((s, x) => s + x, 0) / Math.max(1, off.length)), maxAbs: off.length ? Math.max(...off.map(Math.abs)) : null },
    footAngle: { min: r2(Math.min(...ang), 0), max: r2(Math.max(...ang), 0) }, series: { hL: rec.map((r) => r2((r.footL.y - r.footL.fl) * CM, 1)), hR: rec.map((r) => r2((r.footR.y - r.footR.fl) * CM, 1)), handL: hL.map((x) => r2(x * CM, 1)), footR: fwdR.map((x) => r2(x * CM, 1)), steps: stepFrames, cL: contact(rec, 'footL'), cR: contact(rec, 'footR') }, ankleClearCM: r2(Math.min(...rec.map((r) => Math.min(r.footL.y - r.footL.fl, r.footR.y - r.footR.fl))) * CM, 1) };
};

// 2. 加速・減速・遷移・入力の遅れ・カメラ
const transTest = async () => {
  const { adv, sample, local, q, r2, CM, P, D } = window.M;
  const yaw0 = window.__yaw?.(); const spd = []; let prev = { x: P.x, z: P.z }; const dt = 1 / 30;
  const pops = [], popB = []; let lp = local(); const phase = []; const cam = window.__camera; const camRot = []; let cprev = cam.getWorldDirection(new window.M.V());
  const stepRec = (label, n) => { for (let i = 0; i < n; i++) { adv(1); const v = Math.hypot(P.x - prev.x, P.z - prev.z) / dt; prev = { x: P.x, z: P.z }; spd.push(v); const l = local(); let m = 0, mb = ''; for (const k of Object.keys(l)) { const d = l[k].distanceTo(lp[k]); if (d > m) { m = d; mb = k; } } lp = l; pops.push(m * CM); popB.push(mb); phase.push(label); const cd = cam.getWorldDirection(new window.M.V()); camRot.push({ a: Math.acos(Math.min(1, cd.dot(cprev))) * 180 / Math.PI * 30, label, i: camRot.length }); cprev = cd; } };
  stepRec('stand', 30);
  window.__force = { x: 0, y: 1, yaw: yaw0 }; const t0 = spd.length; stepRec('walk', 60);
  let lat = spd.slice(t0).findIndex((v) => v > 0.01); const t90 = spd.slice(t0).findIndex((v) => v > 0.9 * 3.1);
  window.__force = { x: 0, y: 1, yaw: yaw0, dash: true }; stepRec('dash', 60);
  window.__force = { x: 0, y: 0, yaw: yaw0 }; const ts = spd.length; stepRec('stop', 60); const tStop = spd.slice(ts).findIndex((v) => v < 0.05);
  // 急な切り返し（後ろへ）と横（90°）：体の向きの1コマあたりの回転
  window.__force = { x: 0, y: 1, yaw: yaw0 }; stepRec('walk2', 45);
  const turn = []; let f0 = D.root.rotation.y; const camYaw = []; let cy0 = Math.atan2(cam.position.x - P.x, cam.position.z - P.z);
  const tr = (n) => { for (let i = 0; i < n; i++) { stepRec('turn', 1); const f = D.root.rotation.y; let d = f - f0; d = Math.atan2(Math.sin(d), Math.cos(d)); turn.push(Math.abs(d) * 180 / Math.PI); f0 = f; const cy = Math.atan2(cam.position.x - P.x, cam.position.z - P.z); let dc = cy - cy0; dc = Math.atan2(Math.sin(dc), Math.cos(dc)); camYaw.push(Math.abs(dc) * 180 / Math.PI * 30); cy0 = cy; } };
  window.__force = { x: 1, y: 0, yaw: yaw0 }; tr(45); const t90turn = turn.findIndex((x, i) => turn.slice(0, i + 1).reduce((s, y) => s + y, 0) > 80);
  window.__force = { x: -1, y: 0, yaw: yaw0 }; tr(45);
  window.__force = { x: 0, y: 0, yaw: yaw0 }; stepRec('stop2', 40);
  // 立ったまま向きを変える（視点だけ大きく回す）
  window.__force = { x: 0, y: 0, yaw: yaw0 + Math.PI / 2 }; stepRec('spin', 10); window.__force = { x: 0, y: 1, yaw: yaw0 + Math.PI / 2 }; tr(30); window.__force = { x: 0, y: 0, yaw: yaw0 + Math.PI / 2 }; stepRec('stop3', 45); const yawS = yaw0 + Math.PI / 2;
  // 泳ぎ：上がる→止める→沈んで着地
  window.__force = { x: 0, y: 0, yaw: yawS, up: true }; const sw0 = spd.length; const hy = []; window.__swimTrace = []; for (let i = 0; i < 40; i++) { stepRec('swimUp', 1); hy.push(P.y); const w = D.w; window.__swimTrace.push([spd.length - 1, r2(pops[pops.length - 1], 0), popB[popB.length - 1], Object.entries(w).filter(([, v]) => v > 0.02).map(([k, v]) => k + r2(v, 2)).join(' '), r2(D.swimPitch ?? 0, 2), r2(D.lbS ?? 0, 2), r2(D.waveT ?? 0, 1)]); }
  window.__force = { x: 0, y: 1, yaw: yawS }; const sv0 = spd.length; stepRec('swimFwd', 90); const swim90 = spd.slice(sv0).findIndex((v) => v > 0.9 * Math.max(...spd.slice(sv0)));
  window.__force = { x: 0, y: 0, yaw: yawS }; const sd0 = spd.length; stepRec('swimStop', 90); const swimStop = spd.slice(sd0).findIndex((v) => v < 0.05 * Math.max(...spd.slice(sv0)));
  window.__force = { x: 0, y: 0, yaw: yawS, down: true }; for (let i = 0; i < 150; i++) { stepRec('sink', 1); hy.push(P.y); const w = D.w; window.__swimTrace.push([spd.length - 1, r2(pops[pops.length - 1], 0), popB[popB.length - 1], Object.entries(w).filter(([, v]) => v > 0.02).map(([k, v]) => k + r2(v, 2)).join(' '), r2(D.swimPitch ?? 0, 2), r2(D.swimOn ?? 0, 2), r2(P.y, 2)]); }
  window.__force = { x: 0, y: 0, yaw: yawS }; stepRec('land', 40);
  const byPhase = {}; pops.forEach((m, i) => { const k = phase[i]; byPhase[k] = Math.max(byPhase[k] ?? 0, m); });
  const steady = Math.max(byPhase.walk ?? 0, byPhase.dash ?? 0);
  return { latencyFrames30: lat, t90walk: r2(t90 * dt), tStop: r2(tStop * dt), maxTurnDegPerFrame60: r2(Math.max(...turn) / 2, 1), t90turn: r2(t90turn * dt), camYawMaxDegPerSec: r2(Math.max(...camYaw), 0),
    swimT90: r2(swim90 * dt), swimStop: r2(swimStop * dt), landT90: r2(t90 * dt), maxLocalJumpCM: Object.fromEntries(Object.entries(byPhase).map(([k, v]) => [k, r2(v, 1)])), steadyMaxCM: r2(steady, 1),
    topJumps: pops.map((m, i) => ({ m: r2(m, 1), b: popB[i], p: phase[i], i })).sort((a, b) => b.m - a.m).slice(0, 8),
    camRotDegPerSec: { p50: r2(q(camRot.filter((c) => c.label !== 'spin').map((c) => c.a), 0.5), 0), p99: r2(q(camRot.filter((c) => c.label !== 'spin').map((c) => c.a), 0.99), 0), max: r2(Math.max(...camRot.filter((c) => c.label !== 'spin').map((c) => c.a)), 0), top: camRot.filter((c) => c.label !== 'spin').sort((a, b) => b.a - a.a).slice(0, 4).map((c) => [c.label, c.i, r2(c.a, 0)]) },
    swimTrace: window.__swimTrace, series: { spd: spd.map((v) => r2(v)), pops: pops.map((v) => r2(v, 1)), phase } };
};

// 3. 待機（20秒）：呼吸・重心移動・振り返り・しゃがみ／重心と足の位置
const idleTest = async () => {
  const { adv, sample, r2, CM, q } = window.M;
  window.__force = { x: 0, y: 0 }; const rec = []; const jumps = []; let lp = window.M.local(); for (let i = 0; i < 600; i++) { adv(1); rec.push(sample()); const l = window.M.local(); let m = 0, mb = ''; for (const k of Object.keys(l)) { const d = l[k].distanceTo(lp[k]); if (d > m) { m = d; mb = k; } } lp = l; jumps.push([i, r2(m * CM, 1), mb, r2(window.M.D.w.idle, 2), r2(window.M.D.w.squat, 2)]); }
  const cy = rec.map((r) => r.chest.y - r.root.y), headYaw = rec.map((r) => Math.atan2(r.head.sd, r.head.fw));
  // 胸の高さの山の数（呼吸）
  let peaks = 0; for (let i = 5; i < cy.length - 5; i++) if (cy[i] === Math.max(...cy.slice(i - 5, i + 6)) && cy[i] - Math.min(...cy.slice(i - 15 < 0 ? 0 : i - 15, i + 15)) > 0.002) peaks++;
  const pelvisSide = rec.map((r) => (r.pelvis.x - r.root.x) * Math.cos(r.face) - (r.pelvis.z - r.root.z) * Math.sin(r.face));   // 体の位置から見た腰の左右
  // 重心（骨盤の真下）が両足の間（足の長さ 12cm 相当の余裕つき）に入っているか
  let out = 0; for (const r of rec) { const a = { x: r.footL.x, z: r.footL.z }, b = { x: r.footR.x, z: r.footR.z }, p = { x: r.pelvis.x, z: r.pelvis.z };
    const abx = b.x - a.x, abz = b.z - a.z, t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.z - a.z) * abz) / (abx * abx + abz * abz))); const d = Math.hypot(p.x - (a.x + abx * t), p.z - (a.z + abz * t)); if (d * CM > 14) out++; }
  const squatDip = (q(rec.map((r) => r.pelvis.y - r.root.y), 0.95) - q(rec.map((r) => r.pelvis.y - r.root.y), 0.02)) * CM;
  const early = cy.slice(5, 125); const breathEarlyCM = r2((Math.max(...early) - Math.min(...early)) * CM, 2);
  const bigJ = jumps.filter((j) => j[1] > 6);
  const series = { feet: rec.map((r) => [r2((r.footL.y - r.footL.fl) * CM, 1), r2(r.footL.fw * CM, 1), r2(r.footL.sd * CM, 1), r2((r.footR.y - r.footR.fl) * CM, 1), r2(r.footR.fw * CM, 1), r2(r.footR.sd * CM, 1)]), jumps: jumps.map((j) => j[1]), chest: cy.map((v) => r2(v * CM, 2)), headYaw: headYaw.map((v) => r2(v * 57.3, 0)) };
  return { series, idleJumpMaxCM: Math.max(...jumps.map((j) => j[1])), idleJumpsOver6cm: bigJ.length, idleJumpSample: bigJ.slice(0, 40), breathEarlyCM, breathPeaks20s: peaks, chestAmpCM: r2((q(cy, 0.95) - q(cy, 0.05)) * CM, 2), headYawRangeDeg: r2((Math.max(...headYaw) - Math.min(...headYaw)) * 180 / Math.PI, 0), pelvisSwayCM: r2((Math.max(...pelvisSide) - Math.min(...pelvisSide)) * CM, 1), squatDipCM: r2(squatDip, 0), comOutsideFrac: r2(out / rec.length, 3) };
};

// 4. 坂：プラークの山を上り下りする間の、足首の床からの高さ（平らな所との差）と体の傾き
const slopeTest = async () => {
  const { adv, sample, contact, r2, CM, P, st, q } = window.M;
  const [W] = st.size; P.set(-W / 2 + 16, P.y, 0); window.__force = { x: 0, y: 0, yaw: Math.PI / 2 }; adv(30);
  window.__force = { x: 0, y: 1, yaw: Math.PI / 2 }; const rec = []; for (let i = 0; i < 900 && P.x < W / 2 - 20; i++) { adv(1); rec.push(sample()); }
  const slope = rec.map((r) => { const e = 0.5; return Math.atan2(st.floorHeight(r.root.x + e, r.root.z) - st.floorHeight(r.root.x - e, r.root.z), 2 * e) * 180 / Math.PI; });
  const res = { flat: [], steep: [] };
  for (const foot of ['footL', 'footR']) { const c = contact(rec, foot); rec.forEach((r, i) => { if (!c[i]) return; const h = (r[foot].y - r[foot].fl) * CM; (Math.abs(slope[i]) < 3 ? res.flat : Math.abs(slope[i]) > 12 ? res.steep : []).push(h); }); }
  // 接地とみなす高さの範囲（足首の高さ）を平らな所と比べる。坂で足が浮く・めり込むと、ここがずれる
  const lows = (foot) => rec.map((r, i) => ({ h: (r[foot].y - r[foot].fl) * CM, s: slope[i] }));
  const stance = []; for (const foot of ['footL', 'footR']) { const L = lows(foot); for (let i = 3; i < L.length - 3; i++) { const w = L.slice(i - 3, i + 4).map((x) => x.h); if (L[i].h === Math.min(...w)) stance.push(L[i]); } }
  const fl = stance.filter((x) => Math.abs(x.s) < 3).map((x) => x.h), up = stance.filter((x) => x.s > 12).map((x) => x.h), dn = stance.filter((x) => x.s < -12).map((x) => x.h);
  const med = (a) => r2(q(a, 0.5), 1);
  // 坂で速さが落ちるか
  const sp = rec.map((r, i) => i ? Math.hypot(r.root.x - rec[i - 1].root.x, r.root.z - rec[i - 1].root.z) * 30 : 0);
  const spUp = sp.filter((_, i) => slope[i] > 12), spFlat = sp.filter((_, i) => Math.abs(slope[i]) < 3);
  const series = { stance: stance.map((x) => [r2(x.s, 1), r2(x.h, 1)]) };
  return { series, maxSlopeDeg: r2(Math.max(...slope.map(Math.abs)), 0), stanceAnkleCM: { flat: med(fl), uphill: med(up), downhill: med(dn), n: [fl.length, up.length, dn.length] }, uphillLowestCM: r2(Math.min(...up), 1), downhillHighestCM: r2(Math.max(...dn), 1),
    speedFlat: r2(q(spFlat, 0.5)), speedUp: r2(q(spUp, 0.5)) };
};

const R = { at: new Date().toISOString() }; const ONLY = (process.env.ONLY || '').split(',').filter(Boolean); const want = (k) => !ONLY.length || ONLY.includes(k);
if (want('walk')) R.walk = await run('photo', gaitTest, { dash: false, dt: 1 / 30, frames: 150 });
if (want('dash')) R.dash = await run('photo', gaitTest, { dash: true, dt: 1 / 30, frames: 150 });
if (want('walkLowFps')) R.walkLowFps = await run('photo', gaitTest, { dash: false, dt: 1 / 10, frames: 50 });
if (want('trans')) R.trans = await run('photo', transTest);
if (want('idle')) R.idle = await run('photo', idleTest);
if (want('slope')) R.slope = await run('plaque', slopeTest);
console.log(JSON.stringify(R, null, 1));
if (OUT) writeFileSync(OUT, JSON.stringify(R, null, 1));
