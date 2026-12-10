// 大きな像の歩きの測定：尊格を一定の速さで歩かせ、歩幅・一歩の時間・接地中の足のすべり・身長あたりの速さを出す。
// 使い方: node tools/giant-walk.mjs [ch] [速さ m/秒]
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright/index.js');
const ch = process.argv[2] ?? '0', spd = +(process.argv[3] ?? 3.2);
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
await page.route('http://game.local/**', route => { let p = new URL(route.request().url()).pathname; if (p.endsWith('/')) p += 'index.html'; const f = join(root, p); if (!existsSync(f)) return route.fulfill({ status: 404, body: 'nf' }); route.fulfill({ status: 200, contentType: types[extname(f)] || 'application/octet-stream', body: readFileSync(f) }); });
await page.goto(`http://game.local/${ch === '0' ? '?auto=court' : `?ch=${ch}&auto=begin`}&ui=0`);
await page.waitForFunction(() => window.__game && window.__game.game.nio && window.__game.game.nio.length > 0, null, { timeout: 120000 });
await page.waitForTimeout(2000);
const r = await page.evaluate(([spd, RAMP]) => {
  const g = window.__game.game, h = g.nio[0].h, V = h.pos.constructor, v = new V();
  if (h.seat) { h.seat = null; h.seatBody?.(false); }   // 弥勒は章の始めに坐っている（遊びでは立ち上がってから歩く）
  // 6秒で進む道（約20m）が平らな所から歩かせる（四天王の段の外は急な斜面で、斜面を下りるすべりが混じっていた）
  { const D = spd * 6.2; let best = null; for (let x = -12; x <= 12; x += 1) for (let z = -40; z <= 40; z += 1) { let lo = 99, hi = -99; for (let dz = 0; dz <= D; dz += 0.5) for (const dx of [-0.6, 0, 0.6]) { const y = h.groundY(x + dx, z + dz); lo = Math.min(lo, y); hi = Math.max(hi, y); } if (!best || hi - lo < best[0] - 1e-6) best = [hi - lo, x, z]; }
    h.place(best[1], best[2], 0); for (let i = 0; i < 30; i++) { h.vel.set(0, 0, 0); h.update(1 / 60); } window.__flat = best; }
  h.root.updateMatrixWorld(true); h.boneWorld('head', v); const height = v.y - h.pos.y;
  const steps = []; const prev = h.onStep; let t = 0; h.onStep = s => { steps.push(t); prev?.(s); };
  let tw = [], rl = [], hy = []; let slide = 0, steady = 0, last = [null, null];
  for (let i = 0; i < 360; i++) {
    t = i / 60; h.vel.set(0, 0, spd * (RAMP ? 1 - Math.exp(-4.2 / Math.sqrt(h.scale) * t) : 1)); h.yaw = 0; h.pos.addScaledVector(h.vel, 1 / 60); h.update(1 / 60); h.root.updateMatrixWorld(true);
    if (i > 120) { const q = h.rig.b('chest').quaternion, e = new h.root.rotation.constructor().setFromQuaternion(q, 'XYZ'), e2 = new h.root.rotation.constructor().setFromQuaternion(h.rig.b('hips').quaternion, 'XYZ'); tw.push(e.y); rl.push(e2.z); hy.push(h.rig.b('hips').position.y); }
    ['footL', 'footR'].forEach((n, k) => { h.boneWorld(n, v); const f = h.feet[k]; if (i > 60 && !f.stepping && last[k]) { const s = Math.hypot(v.x - last[k][0], v.z - last[k][1]); slide = Math.max(slide, s); if (i > 120) steady = Math.max(steady, s); } last[k] = f.stepping ? null : [v.x, v.z]; });
  }
  h.onStep = prev;
  const st = steps.filter(x => x > 1); const per = (st[st.length - 1] - st[0]) / (st.length - 1);
  return { flat: window.__flat.map(x => +x.toFixed(2)), kind: h.kind, scale: h.scale, headH: +height.toFixed(2), speed: spd, heightsPerSec: +(spd / height).toFixed(2), stepPeriod: +per.toFixed(3), stride: +(spd * per).toFixed(2), strideOverHeight: +(spd * per / height).toFixed(2), slideMaxCm: +(slide * 100).toFixed(1), slideSteadyCm: +(steady * 100).toFixed(1), chestTwistDeg: +((Math.max(...tw) - Math.min(...tw)) * 57.3).toFixed(1), hipRollDeg: +((Math.max(...rl) - Math.min(...rl)) * 57.3).toFixed(1), hipBobCm: +((Math.max(...hy) - Math.min(...hy)) * h.scale * 100).toFixed(1) };
}, [spd, !!process.env.RAMP]);   // RAMP=1：遊びの中と同じく、重さに応じてゆっくり動き出す
console.log(JSON.stringify(r));
await browser.close();
