// 長く立っているとき：時間とともに仕草が変わるか（何秒目にどの仕草をしたか）を記録し、合掌・見上げの中ほどを正面から撮る
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright/index.js');
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.bin': 'application/octet-stream', '.woff2': 'font/woff2' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 260, height: 300 } });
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
const log = await page.evaluate(() => {
  const g = window.__game.game, mk = g.monk, keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'];
  const inp = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) };
  g.cine = null; g.mode = 'explore'; g.ps = 'free'; mk.vel.set(0, 0, 0);
  const up = g.update.bind(g), log = []; let last = -1;
  window.__shots = {};
  for (let i = 0; i < 60 * 70; i++) { g.mode = 'explore'; up(1 / 60, inp); if (g.gestT >= 0 && last < 0) log.push([+(i / 60).toFixed(1), g.gestKind]); last = g.gestT;
    if (g.gestT >= 0 && (g.gestKind === 'gassho' || g.gestKind === 'sky') && !window.__shots[g.gestKind] && g.gestT > (g.gestKind === 'gassho' ? 2.0 : 1.6)) { window.__shots[g.gestKind] = 1; break; } }
  window.__up = up; window.__inp = inp;
  g.update = () => {}; g.updateCamera = () => {};
  const cam = g.stage.camera, b = mk.pos, s = Math.sin(mk.yaw), c = Math.cos(mk.yaw); cam.position.set(b.x + s * 3.2 + c * 0.8, b.y + 1.4, b.z + c * 3.2 - s * 0.8); cam.lookAt(b.x, b.y + 1.0, b.z); cam.fov = 40; cam.updateProjectionMatrix();
  return log;
});
console.log(JSON.stringify(log));
writeFileSync('.shots/_i0.png', await page.screenshot());
// 続けて、もう一つの仕草（見上げ）まで進めて撮る
await page.evaluate(() => { const g = window.__game.game; for (let i = 0; i < 60 * 40; i++) { g.mode = 'explore'; window.__up(1 / 60, window.__inp); if (g.gestT >= 1.6 && g.gestKind === 'sky') break; } });
writeFileSync('.shots/_i1.png', await page.screenshot());
console.log(await page.evaluate(() => [window.__game.game.gestKind, window.__game.game.gestT]));
if (errs.length) console.log('ERR', errs);
await browser.close();
