// その場で向きを変えるとき：接地した足が地面の上でねじれる角度（足の向きと前の向きの差の最大）と、踏み替えの歩数を数える
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright/index.js');
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.bin': 'application/octet-stream', '.woff2': 'font/woff2' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: process.env.SHOT ? { width: 300, height: 260 } : { width: 320, height: 180 } });
const errs = [];
page.on('pageerror', e => errs.push(e.message));
await page.route('http://game.local/**', route => {
  let p = new URL(route.request().url()).pathname; if (p.endsWith('/')) p += 'index.html';
  const f = join(root, p);
  if (!existsSync(f)) return route.fulfill({ status: 404, body: 'nf' });
  route.fulfill({ status: 200, contentType: types[extname(f)] || 'application/octet-stream', body: readFileSync(f) });
});
await page.goto('http://game.local/?auto=jizo&ui=0');
await page.waitForTimeout(1500);
const res = await page.evaluate(() => {
  const g = window.__game.game, mk = g.monk, V = mk.pos.constructor, keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'];
  const inp = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) };
  g.cine = null; g.mode = 'explore'; g.ps = 'free';
  let best = null;
  for (let z = mk.pos.z - 25; z < mk.pos.z + 25; z += 0.5) { let lo = 9, hi = -9; for (let dz = -1; dz <= 1; dz += 0.25) for (let dx = -1; dx <= 1; dx += 0.5) { const y = mk.groundY(mk.pos.x + dx, z + dz); lo = Math.min(lo, y); hi = Math.max(hi, y); } if (!best || hi - lo < best[0]) best = [hi - lo, z]; }
  mk.place(mk.pos.x, best[1], 0); mk.vel.set(0, 0, 0);
  const step = () => { g.mode = 'explore'; g.update(1 / 60, inp); mk.root.updateMatrixWorld(true); };
  for (let i = 0; i < 90; i++) step();
  const out = {};
  for (const rate of [1.5, 4]) {   // 向きを変える速さ（ラジアン/秒）
    let steps = 0, was = [false, false], twist = 0, slide = 0; const fw = new V(), q = mk.root.quaternion.constructor, wq = new q();
    const last = [null, null];
    for (let i = 0; i < Math.round(Math.PI / rate * 60) + 40; i++) {
      if (i < Math.PI / rate * 60) mk.yaw += rate / 60;
      step();
      mk.feet.forEach((f, k) => {
        if (f.stepping && !was[k]) steps++; was[k] = f.stepping;
        const b = mk.rig.b(k === 0 ? 'footL' : 'footR'); b.getWorldQuaternion(wq); fw.set(0, 0, 1).applyQuaternion(wq); const a = Math.atan2(fw.x, fw.z);
        if (!f.stepping && f.planted > 0.05) { if (last[k] !== null) { let d = a - last[k]; d = Math.atan2(Math.sin(d), Math.cos(d)); slide = Math.max(slide, Math.abs(d)); twist += Math.abs(d); } last[k] = a; } else last[k] = null;
      });
    }
    out[rate] = { steps, plantedRotDeg: +(twist * 180 / Math.PI).toFixed(1), maxPerFrameDeg: +(slide * 180 / Math.PI).toFixed(2) };
  }
  return out;
});
console.log(JSON.stringify(res));
if (process.env.SHOT) {   // SHOT=1：その場で90度回るところを、斜め上から足もとを 0.1 秒ごとに撮る
  await page.evaluate(() => {
    const g = window.__game.game, mk = g.monk, keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'];
    const inp = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) };
    mk.yaw = 0; for (const f of mk.feet) f.yw = 0; const up = g.update.bind(g);
    for (let i = 0; i < 120; i++) { g.mode = 'explore'; up(1 / 60, inp); }
    window.__n = 0; window.__step = n => { for (let i = 0; i < n; i++) { if (window.__n++ < 24) mk.yaw += Math.PI / 2 / 24; g.mode = 'explore'; up(1 / 60, inp); } };
    g.update = () => {}; g.updateCamera = () => {};
    const cam = g.stage.camera, b = mk.pos; cam.position.set(b.x + 1.1, b.y + 1.5, b.z + 1.1); cam.lookAt(b.x, b.y + 0.05, b.z); cam.fov = 40; cam.updateProjectionMatrix();
  });
  for (let k = 0; k < 7; k++) { await page.waitForTimeout(400); writeFileSync(`.shots/_t${k}.png`, await page.screenshot()); await page.evaluate(() => window.__step(6)); }
}
if (errs.length) console.log('ERR', errs);
await browser.close();
