// 尊格への礼：試練の間（尊格が静かなとき）に立ち止まった蓮が、尊格を見上げて小さく礼をするかを確かめて横から撮る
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
await page.goto('http://game.local/?auto=court&ui=0');
await page.waitForFunction(() => window.__game && window.__game.game && window.__game.game.monk, null, { timeout: 120000 }); await page.waitForTimeout(1500);
await page.setViewportSize({ width: 320, height: 300 }); await page.addStyleTag({ content: 'body > *:not(canvas) { display: none !important; }' });
const res = await page.evaluate(() => {
  const g = window.__game.game, mk = g.monk, keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'], up = g.update.bind(g);
  const inp = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) };
  g.update = () => {}; g.updateCamera = () => {};
  const d = g.nio[0]; mk.place(d.h.pos.x, d.h.pos.z + 6, 0); mk.yaw = Math.PI;
  const log = []; let peakT = -1, peak = 0;
  window.__run = n => { for (let i = 0; i < n; i++) { g.cine = null; g.mode = 'trial'; for (const x of g.nio) { x.st = 'rest'; x.active = false; x.cool = 9; } up(1 / 60, inp);
      if (g.gestKind === 'bow' && g.gestT >= 0) { const c = mk.rig.b('chest').rotation.x; if (c > peak) { peak = c; peakT = g.time; } } }
    const c = g.stage.camera, b = mk.pos; c.position.set(b.x + 3.2, b.y + 1.3, b.z - 0.6); c.lookAt(b.x, b.y + 1.0, b.z); c.fov = 40; c.updateProjectionMatrix();
    return [g.gestKind, +g.gestT.toFixed(2), +g.stillT.toFixed(1), +peak.toFixed(2)]; };
  for (let i = 0; i < 12 * 60; i++) { const r = window.__run(1); if (r[0] === 'bow' && r[1] > 0) { log.push(r); break; } }
  return { started: log, d: [+d.h.pos.x.toFixed(1), +d.h.pos.z.toFixed(1)] };
});
console.log(JSON.stringify(res));
const { writeFileSync: wf } = await import('node:fs');
for (const [k, n] of [[0, 20], [1, 40], [2, 50], [3, 70]]) { const r = await page.evaluate(n => window.__run(n), n); console.log(k, JSON.stringify(r)); await page.waitForTimeout(300); wf(`.shots/_bow${k}.png`, await page.screenshot()); }
if (errs.length) console.log('ERR', errs);
await browser.close();
