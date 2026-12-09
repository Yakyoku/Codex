import { createRequire } from 'node:module';
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright/index.js');
const out = process.argv[2] ?? '.shots/objects.json';
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.bin': 'application/octet-stream', '.woff2': 'font/woff2' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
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
await page.waitForTimeout(2000);
// 物とのやりとりの測定：立っているときの錫杖の石突きと地面、歩くときの石突き、祈りの片手合掌（左手首の、体の中心からの横・高さ・前）
const res = await page.evaluate(() => {
  const g = window.__game.game, mk = g.monk, V = mk.pos.constructor, v = new V(), w = new V();
  const keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'];
  const inp = (mx = 0, my = 0) => ({ moveX: mx, moveY: my, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) });
  const st = mk.staff; st.geometry.computeBoundingBox(); const bb = st.geometry.boundingBox;
  const foot = () => { st.updateMatrixWorld(true); v.set((bb.min.x + bb.max.x) / 2, bb.min.y, (bb.min.z + bb.max.z) / 2).applyMatrix4(st.matrixWorld); return v; };
  const ground = (x, z) => (g.groundAt ? g.groundAt(x, z) : mk.pos.y);
  g.cine = null; g.mode = 'explore'; g.ps = 'free'; g.camYaw = 0;
  const run = (n, fn) => { for (let i = 0; i < n; i++) { g.mode = 'explore'; g.update(1 / 60, inp(...(fn?.(i) ?? []))); mk.root.updateMatrixWorld(true); } };
  run(120);
  const idle = []; for (let i = 0; i < 180; i++) { run(1); const f = foot(); idle.push(+(f.y - mk.groundY(f.x, f.z)).toFixed(3)); } window.__dbg = [g.staffSlide, g.ps, Math.hypot(mk.vel.x, mk.vel.z), mk.groundY(mk.pos.x, mk.pos.z), mk.pos.y];
  const walk = []; for (let i = 0; i < 180; i++) { run(1, () => [0, 0.4]); const f = foot(); walk.push(+(f.y - mk.groundY(f.x, f.z)).toFixed(3)); }
  run(60, () => [0, 0]);
  g.ps = 'pray'; g.pt = 0; const pray = [];
  for (let i = 0; i < 150; i++) { g.mode = 'explore'; g.ps = 'pray'; g.update(1 / 60, inp()); mk.root.updateMatrixWorld(true); mk.boneWorld('handL', v); const dx = v.x - mk.pos.x, dz = v.z - mk.pos.z, c = Math.cos(mk.yaw), sn = Math.sin(mk.yaw); pray.push([+(dx * c - dz * sn).toFixed(3), +(v.y - mk.pos.y).toFixed(3), +(dx * sn + dz * c).toFixed(3)]); }
  return { dbg: window.__dbg, staffLen: +(bb.max.y - bb.min.y).toFixed(2), idle, walk, pray };
});
if (process.env.SEARCH) {
  const best = await page.evaluate(() => {
    const g = window.__game.game, mk = g.monk, V = mk.pos.constructor, v = new V(), w = new V(), keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'];
    const inp = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) };
    g.ps = 'pray'; g.update(1 / 60, inp); const P = mk.target; const R = [];
    // 片手合掌：右手は錫杖を立てたまま、左手だけを胸の前（体の中心、高さ約1.25m、前へ約0.2m）に立てる
    const T = [0, 1.25, 0.2];
    for (const ax of [-0.3, -0.1, 0.1, 0.3]) for (const ay of [-0.6, -0.8, -1.0, -1.2]) for (const az of [-0.7, -0.9, -1.1, -1.3]) for (const fy of [-1.6, -1.9, -2.2, -2.5]) {
      P.armL = [ax, ay, az]; P.foreL = [0, fy, 0]; P.handL = [0, 0, 0.5]; P.armR = [0.1, 0.25, 1.05]; P.foreR = [0, 1.25, 0]; P.handR = [0, 0, 0];
      for (let i = 0; i < 60; i++) { g.mode = 'explore'; g.ps = 'pray'; g.update(1 / 60, inp); }
      mk.root.updateMatrixWorld(true); mk.boneWorld('handL', v);
      const dx = v.x - mk.pos.x, dz = v.z - mk.pos.z, c = Math.cos(mk.yaw), sn = Math.sin(mk.yaw);
      const side = dx * c - dz * sn, fwd = dx * sn + dz * c, up = v.y - mk.pos.y;
      R.push([+Math.hypot(side - T[0], up - T[1], fwd - T[2]).toFixed(3), ax, ay, az, fy, +side.toFixed(2), +up.toFixed(2), +fwd.toFixed(2)]);
    }
    return R.sort((a, b) => a[0] - b[0]).slice(0, 12);
  });
  console.log(best.map(r => JSON.stringify(r)).join('\n')); await browser.close(); process.exit(0);
}
writeFileSync(out, JSON.stringify(res));
const st = a => ({ min: Math.min(...a), max: Math.max(...a), last: a.at(-1) });
console.log(JSON.stringify({ dbg: res.dbg, staffLen: res.staffLen, idleTipAboveGround: st(res.idle), walkTip: st(res.walk), prayHandL_side_up_fwd: res.pray.at(-1) }));
if (errs.length) console.log('ERR', errs);
await browser.close();
