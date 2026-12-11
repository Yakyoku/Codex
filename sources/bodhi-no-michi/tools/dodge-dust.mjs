// 躱しの着地：横から、着地の直前・直後・0.2秒後・0.4秒後を撮る（土ぼこりの見え方）。DUST=数で粒の数を数えて出す
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright/index.js');
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.bin': 'application/octet-stream', '.woff2': 'font/woff2' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 300, height: 240 } });
const errs = [];
page.on('pageerror', e => errs.push(e.message));
await page.route('http://game.local/**', route => {
  let p = new URL(route.request().url()).pathname; if (p.endsWith('/')) p += 'index.html';
  const f = join(root, p);
  if (!existsSync(f)) return route.fulfill({ status: 404, body: 'nf' });
  route.fulfill({ status: 200, contentType: types[extname(f)] || 'application/octet-stream', body: readFileSync(f) });
});
await page.goto('http://game.local/?auto=jizo&ui=0');
await page.waitForFunction(() => window.__game && window.__game.game && window.__game.game.monk, null, { timeout: 180000 }); await page.waitForTimeout(1500); await page.evaluate(m => { window.__mode = m; }, process.env.MODE || '');
await page.evaluate(() => { const g = window.__game.game, mk = g.monk, keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'];
  const inp = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) };
  g.cine = null; g.mode = 'explore'; g.ps = 'free';
  let best = null;
  for (let x = -6; x <= 6; x += 1) for (let z = -40; z < 30; z += 1) { let lo = 9, hi = -9; for (let dz = -2; dz <= 4; dz += 0.5) { const y = mk.groundY(x, z + dz); lo = Math.min(lo, y); hi = Math.max(hi, y); } if (!best || hi - lo < best[0]) best = [hi - lo, x, z]; }
  if (window.__mode === 'trial') best = [0, -3, -6];   // 試練の間は前庭の中に限られる（外に置くと体だけ中へ戻され、足が置き去りになる）
  mk.place(best[1], best[2], 0); mk.vel.set(0, 0, 0);
  for (let i = 0; i < 60; i++) { g.mode = 'explore'; g.update(1 / 60, inp); }
  g.dodgeDir.set(Math.sin(mk.yaw), 0, Math.cos(mk.yaw)); g.ps = 'dodge'; g.pt = 0;
  const up = g.update.bind(g); g.update = () => {}; g.updateCamera = () => {};
  window.__step = n => { for (let i = 0; i < n; i++) { g.mode = window.__mode || 'explore'; g.cine = null; up(1 / 60, inp); } const b = mk.pos, c = g.stage.camera; c.position.set(b.x - 3.6, b.y + 1.0, b.z); c.lookAt(b.x, b.y + 0.6, b.z); c.fov = 40; c.updateProjectionMatrix();
    const D = g.dustFx; window.__dbg = [mk.feet.map(f => +Math.hypot(f.pos.x - mk.pos.x, f.pos.z - mk.pos.z).toFixed(2)), mk.feet.map(f => f.stepping), g.ps, +g.pt.toFixed(2), g.mode, !!D, !!mk.root.parent, g.landT]; return D ? Array.from({ length: D.n }, (_, i) => D.p[i * 8 + 6]).filter(l => l > 0).length : 0; };
  window.__step(0); });
const live = [];
let k = 0; for (const n of (process.env.STEPS ? process.env.STEPS.split(",").map(Number) : [22, 4, 12, 12])) { live.push(await page.evaluate(n => window.__step(n), n)); if (process.env.STEPS) console.log(n, JSON.stringify(await page.evaluate(() => window.__dbg))); await page.waitForTimeout(350); writeFileSync(`.shots/_d${k++}.png`, await page.screenshot()); }
console.log(JSON.stringify({ liveDust: live, dbg: await page.evaluate(() => window.__dbg) }));
if (errs.length) console.log('ERR', errs);
await browser.close();
