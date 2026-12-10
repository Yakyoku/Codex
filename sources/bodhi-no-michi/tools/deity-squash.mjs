// 尊格の打ち込みのつぶし：阿形に4つの技を打たせ、打つ瞬間に体がどこまで縦につぶれるか（高さの比の最小）を測る。SHOT=1で踏みつけの前後を横から撮る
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
await page.waitForFunction(() => window.__game && window.__game.game.nio && window.__game.game.nio.length > 0, null, { timeout: 120000 });
await page.waitForTimeout(2000);
const r = await page.evaluate(() => {
  const g = window.__game.game, d = g.nio[0], h = d.h, mk = g.monk, out = {};
  g.update = () => {}; g.resolveStrike = () => {}; g.struckBy = () => {};
  for (const mv of ['smash', 'palm', 'stomp', 'sweep']) for (const big of [false, true]) {
    d.active = true; d.st = 'rest'; d.cool = 0; h.vel.set(0, 0, 0); mk.pos.set(h.pos.x, mk.pos.y, h.pos.z + 4);
    g.startAttack(d, false, mv); d.big = big; let mn = 1, at = -1;
    for (let i = 0; i < 150; i++) { g.updateDeity(d, 1 / 60); h.update(1 / 60); const ry = h.root.scale.y / h.scale; if (ry < mn) { mn = ry; at = i; } if (d.st !== 'windup' && d.st !== 'strike' && i > 20 && d.struck) break; }
    out[mv + (big ? '_big' : '')] = +mn.toFixed(3);
  }
  return out;
});
console.log(JSON.stringify(r));
if (process.env.SHOT) {
  await page.setViewportSize({ width: 260, height: 300 });
  await page.addStyleTag({ content: 'body > *:not(canvas) { display: none !important; }' });
  await page.evaluate(() => { const g = window.__game.game, d = g.nio[0], h = d.h, mk = g.monk; g.updateCamera = () => {};
    d.active = true; d.st = 'rest'; h.vel.set(0, 0, 0); mk.pos.set(h.pos.x, mk.pos.y, h.pos.z + 4); g.startAttack(d, false, 'stomp'); d.big = true;
    window.__adv = until => { for (let i = 0; i < 200; i++) { if (until()) break; g.updateDeity(d, 1 / 60); h.update(1 / 60); } const c = g.stage.camera, p = h.pos; c.position.set(p.x - 11, p.y + 2.6, p.z + 1.5); c.lookAt(p.x, p.y + 2.4, p.z); c.fov = 38; c.updateProjectionMatrix(); };
    window.__adv(() => d.impactIn <= 0.08); });
  const { writeFileSync: wf } = await import('node:fs');
  for (let k = 0; k < 3; k++) { await page.waitForTimeout(400); wf(`.shots/_q${k}.png`, await page.screenshot()); await page.evaluate(k => { const g = window.__game.game, d = g.nio[0]; let n = 0; const lim = k === 0 ? 7 : 10; window.__adv(() => n++ >= lim); }, k); }
}
if (errs.length) console.log('ERR', errs);
await browser.close();
