// 躱しの足のつなぎ：横から固定のカメラで、止まった所から後ろへ躱す8〜17コマ目を1コマずつ撮り、宙の足の1コマの移動量（cm）を出す → .shots/<名>_<コマ>.png（名は1つ目の引数、既定 df）
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright/index.js');
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.bin': 'application/octet-stream', '.woff2': 'font/woff2' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 240, height: 240 } });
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
await page.evaluate(() => { const g = window.__game.game, mk = g.monk, keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'];
  const inp = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) };
  g.cine = null; g.mode = 'explore'; g.ps = 'free';
  let best = null;
  for (let x = -6; x <= 6; x += 1) for (let z = -40; z < 30; z += 1) { let lo = 9, hi = -9; for (let dz = -2; dz <= 4; dz += 0.5) { const y = mk.groundY(x, z + dz); lo = Math.min(lo, y); hi = Math.max(hi, y); } if (!best || hi - lo < best[0]) best = [hi - lo, x, z]; }
  mk.place(best[1], best[2], 0); mk.vel.set(0, 0, 0);
  for (let i = 0; i < 60; i++) { g.mode = 'explore'; g.update(1 / 60, inp); }
  g.dodgeDir.set(-Math.sin(mk.yaw), 0, -Math.cos(mk.yaw)); g.ps = 'dodge'; g.pt = 0;
  const up = g.update.bind(g); g.update = () => {}; g.updateCamera = () => {};
  const b0 = mk.pos.clone(), V = mk.pos.constructor, v = new V(), last = {};
  window.__step = n => { for (let i = 0; i < n; i++) { g.mode = 'explore'; up(1 / 60, inp); } const c = g.stage.camera; c.position.set(b0.x - 3.2, b0.y + 0.6, b0.z + 0.9); c.lookAt(b0.x, b0.y + 0.4, b0.z + 0.9); c.fov = 34; c.updateProjectionMatrix();
    mk.root.updateMatrixWorld(true); const out = {}; for (const f of ['footL', 'footR']) { mk.boneWorld(f, v); out[f] = last[f] ? +(v.distanceTo(last[f]) * 100).toFixed(1) : 0; last[f] = v.clone(); } return out; };
  window.__step(0); });
const name = process.argv[2] ?? 'df', mv = [];
await page.evaluate(() => window.__step(8));
for (let k = 8; k <= 17; k++) { mv.push([k, await page.evaluate(() => window.__step(1))]); await page.waitForTimeout(250); writeFileSync(`.shots/${name}_${k}.png`, await page.screenshot()); }
console.log(JSON.stringify(mv));
if (errs.length) console.log('ERR', errs);
await browser.close();
