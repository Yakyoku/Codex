// 石段でのやられ：地蔵の前の石段で大技を受けさせ、足の運びを横から6コマ撮る → .shots/sh_<名前>_<k>.png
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
await page.setViewportSize({ width: 260, height: 260 }); await page.addStyleTag({ content: 'body > *:not(canvas) { display: none !important; }' });
const TAG = process.env.TAG ?? 'x';
await page.evaluate(() => { const g = window.__game.game, mk = g.monk; window.__up = g.update.bind(g); g.update = () => {}; g.updateCamera = () => {}; g.cine = null; g.ps = 'free';
  const keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'];
  window.__inp = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) };
  for (let i = 0; i < 90; i++) { g.mode = 'explore'; window.__up(1 / 60, { ...window.__inp, moveY: 0.4 }); }
  for (let i = 0; i < 40; i++) { g.mode = 'explore'; window.__up(1 / 60, window.__inp); }
  const d = g.nio[0]; d.h.pos.set(mk.pos.x, mk.pos.y, mk.pos.z - 4); d.move = 'smash'; d.big = true; g.struckBy(d); for (const e of g.nio) e.h.root.visible = false;
  window.__cam = { x: mk.pos.x + 2.8, y: mk.pos.y + 0.8, z: mk.pos.z, tx: mk.pos.x, ty: mk.pos.y + 0.5, tz: mk.pos.z };
  window.__step = n => { for (let i = 0; i < n; i++) { g.mode = 'explore'; window.__up(1 / 60, window.__inp); } const c = g.stage.camera, b = mk.pos, sx = Math.cos(mk.yaw), sz = -Math.sin(mk.yaw); c.position.set(b.x + sx * 2.6, b.y + 0.75, b.z + sz * 2.6); c.lookAt(b.x, b.y + 0.45, b.z); c.fov = 42; c.updateProjectionMatrix(); };
  window.__step(28); });
for (let k = 0; k < 6; k++) { await page.waitForTimeout(400); writeFileSync(`.shots/sh_${TAG}_${k}.png`, await page.screenshot()); await page.evaluate(() => window.__step(3)); }
await browser.close();
