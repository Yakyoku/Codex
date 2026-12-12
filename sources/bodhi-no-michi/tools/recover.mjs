import { createRequire } from 'node:module';
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright/index.js');
const out = process.argv[2] ?? '.shots/objects.json';
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.bin': 'application/octet-stream', '.woff2': 'font/woff2' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: process.env.SHOT ? 260 : 320, height: process.env.SHOT ? 300 : 180 } });
const errs = [];
page.on('pageerror', e => errs.push(e.message));
await page.route('http://game.local/**', route => {
  let p = new URL(route.request().url()).pathname; if (p.endsWith('/')) p += 'index.html';
  const f = join(root, p);
  if (!existsSync(f)) return route.fulfill({ status: 404, body: 'nf' });
  route.fulfill({ status: 200, contentType: types[extname(f)] || 'application/octet-stream', body: readFileSync(f) });
});
await page.goto('http://game.local/?auto=jizo&ui=0');
await page.waitForFunction(() => window.__game && window.__game.game.monk && window.__game.game.mode, null, { timeout: 120000 });
await page.waitForFunction(() => window.__game && window.__game.game && window.__game.game.monk, null, { timeout: 180000 }); await page.waitForTimeout(2000);
// 押されたときの立て直し：技ごとに、押されてから最初の一歩までの時間・歩数・接地した足のすべり・重心（腰）が足の間から外れた最大量
if (process.env.STOP) await page.evaluate(() => { window.__stop = 1; });
if (process.env.ATK) await page.evaluate(a => { window.__atk = a; }, process.env.ATK);   // ATK=light|heavy：一撃を横からコマ送りで撮る
if (process.env.MOVE) await page.evaluate(m => { window.__mv = m; }, process.env.MOVE);   // MOVE=palm|smash|sweep|stomp：撮る技
if (process.env.SHOT) {
  // 大技で押されたときを横から 0.07 秒ごとに撮って並べる
  await page.evaluate(() => {
    const g = window.__game.game, mk = g.monk, keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'];
    window.__inp = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) };
    g.cine = null; g.mode = 'explore'; g.ps = 'free'; mk.vel.set(0, 0, 0);
    // 段のない平らな所を探して立たせる（押されて下がる先 3m も平ら）
    let best = null;
    for (let z = mk.pos.z - 25; z < mk.pos.z + 25; z += 0.5) { const x = mk.pos.x; let lo = 9, hi = -9; for (let dz = -1; dz <= 4; dz += 0.25) for (let dx = -1; dx <= 1; dx += 0.5) { const y = mk.groundY(x + dx, z + dz); lo = Math.min(lo, y); hi = Math.max(hi, y); } if (!best || hi - lo < best[0]) best = [hi - lo, z]; }
    mk.place(mk.pos.x, best[1], Math.PI); window.__flat = best;
    for (let i = 0; i < 90; i++) { g.mode = 'explore'; g.update(1 / 60, window.__inp); }
    const d0 = g.nio[0]; d0.h.pos.set(mk.pos.x + Math.sin(mk.yaw) * 4, mk.pos.y, mk.pos.z + Math.cos(mk.yaw) * 4); d0.move = window.__mv || 'smash'; d0.big = d0.move === 'smash'; d0.h.root.visible = false;
    if (window.__stop) { const run = { ...window.__inp, moveY: 1 }; for (let i = 0; i < 50; i++) { g.mode = 'explore'; g.update(1 / 60, run); } }   // STOP=1：走ってから止まるところを撮る
    window.__base = mk.pos.clone(); window.__yaw = mk.yaw;
    const up = g.update.bind(g); window.__step = n => { for (let i = 0; i < n; i++) { g.mode = 'explore'; up(1 / 60, window.__inp); } };
    g.update = () => {}; g.updateCamera = () => {};
    const cam = g.stage.camera, a = mk.yaw + Math.PI / 2, b = window.__base; cam.position.set(b.x + Math.sin(a) * 4.2 - Math.sin(mk.yaw) * 0.6, b.y + 1.0, b.z + Math.cos(a) * 4.2 - Math.cos(mk.yaw) * 0.6); cam.lookAt(b.x - Math.sin(mk.yaw) * 0.6, b.y + 0.8, b.z - Math.cos(mk.yaw) * 0.6); cam.fov = 40; cam.updateProjectionMatrix();
    if (window.__atk) { g.ps = window.__atk; g.pt = 0; g.hitDone = false; d0.h.root.visible = true; } else if (!window.__stop) g.struckBy(d0);
  });
  const { writeFileSync: wf } = await import('node:fs'); const frames = [];
  const every = +(process.env.EVERY ?? 4);
  for (let k = 0; k < 7; k++) { await page.waitForTimeout(400); frames.push(await page.screenshot()); await page.evaluate(n => window.__step(n), every); }
  frames.forEach((b, i) => wf(`.shots/_r${i}.png`, b)); console.log('flat', JSON.stringify(await page.evaluate(() => window.__flat)));
  await browser.close(); process.exit(0);
}
const res = await page.evaluate(TR => {
  const g = window.__game.game, mk = g.monk, V = mk.pos.constructor, v = new V();
  const keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'];
  const inp = () => ({ moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) });
  const d0 = g.nio[0]; const out = {};
  g.cine = null;
  for (const [name, move, big, side] of [['palm', 'palm', false, 0], ['smash', 'smash', true, 0], ['sweep', 'sweep', false, 1], ['stomp', 'stomp', false, 0]]) {
    g.mode = 'explore'; g.ps = 'free'; const z = mk.pos.z; mk.place(mk.pos.x, z, Math.PI); mk.vel.set(0, 0, 0);
    for (let i = 0; i < 90; i++) { g.mode = 'explore'; g.update(1 / 60, inp()); }
    const a = mk.yaw + (side === 1 ? -Math.PI / 2 : 0);
    d0.h.pos.set(mk.pos.x + Math.sin(a) * 4, mk.pos.y, mk.pos.z + Math.cos(a) * 4); d0.move = move; d0.big = big;
    mk.root.updateMatrixWorld(true); mk.boneWorld('hips', v); const hy0 = v.y - mk.pos.y; let sink = 0;
    const p0 = mk.pos.clone(); g.struckBy(d0);
    let first = -1, steps = 0, slide = 0, outMax = 0, knee = 0, settle = -1; const last = [null, null];
    for (let i = 0; i < 90; i++) {
      const was = mk.feet.map(f => f.stepping);
      g.mode = 'explore'; g.update(1 / 60, inp()); mk.root.updateMatrixWorld(true);
      mk.feet.forEach((f, k) => { if (f.stepping && !was[k]) { steps++; if (first < 0) first = i / 60; } });
      ['footL', 'footR'].forEach((n, k) => { mk.boneWorld(n, v); const f = mk.feet[k]; if (!f.stepping && last[k]) { const dd = Math.hypot(v.x - last[k][0], v.z - last[k][1]); slide = Math.max(slide, dd); if (TR && dd > 0.015) (out.trace ??= []).push([name, i, k, +(dd * 100).toFixed(1), +f.planted.toFixed(2), +(Math.hypot(v.x - f.pos.x, v.z - f.pos.z) * 100).toFixed(1), +mk.overLast.toFixed(3)]); } last[k] = f.stepping ? null : [v.x, v.z]; });
      mk.feet.forEach(f => { const b = mk.rig.bones[f.side > 0 ? 'shinL' : 'shinR']; if (!f.stepping) knee = Math.max(knee, 2 * Math.acos(Math.min(1, Math.abs(b.quaternion.w))) * 57.3); });
      if (settle < 0 && i > 20 && !mk.feet.some(f => f.stepping) && mk.vel.length() < 0.05) settle = i / 60;   // 両足が着いて止まった時刻
      // 支えの外れ：腰（重心）の水平位置が、両足を結ぶ線分からどれだけ離れたか
      mk.boneWorld('hips', v); sink = Math.max(sink, mk.rig.rest.hips[1] - mk.rig.bones.hips.position.y);   // 腰の沈みは立ち姿の腰の高さから測る（押す前の位置合わせで足が残り、腰が高く出ることがあったため）
      const A = mk.feet[0].pos, B = mk.feet[1].pos, ax = B.x - A.x, az = B.z - A.z, L2 = ax * ax + az * az || 1;
      const t = Math.max(0, Math.min(1, ((v.x - A.x) * ax + (v.z - A.z) * az) / L2)); outMax = Math.max(outMax, Math.hypot(v.x - (A.x + ax * t), v.z - (A.z + az * t)));
    }
    out[name] = { kind: g.hurtKind, pushedM: +Math.hypot(mk.pos.x - p0.x, mk.pos.z - p0.z).toFixed(2), firstStepS: +first.toFixed(3), steps, slideCm: +(slide * 100).toFixed(1), comOutCm: +(outMax * 100).toFixed(1), kneeMaxDeg: +knee.toFixed(0), settleS: +settle.toFixed(2), hipSinkCm: +(sink * 100).toFixed(1) };
  }
  return out;
}, !!process.env.TRACE);
console.log(JSON.stringify(res));
if (errs.length) console.log('ERR', errs);
await browser.close();
