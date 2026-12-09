// 尊格の重さ：歩き寄るとき、動き出してから速さの9割に届くまでと、止まるまでの時間を測る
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
  const g = window.__game.game, d = g.nio[0], h = d.h, mk = g.monk;
  g.update = () => {};
  const sp = [], run = (n) => { for (let i = 0; i < n; i++) { g.updateDeity(d, 1 / 60); h.update(1 / 60); sp.push(Math.hypot(h.vel.x, h.vel.z)); } };
  d.active = true; d.st = 'approach'; d.cool = 99; d.spam = 0; h.vel.set(0, 0, 0); g.busy = true;
  mk.pos.set(h.pos.x, mk.pos.y, h.pos.z + 14); run(120);
  const t90 = sp.findIndex(x => x > 3.2 * 0.9) / 60;
  mk.pos.set(h.pos.x, mk.pos.y, h.pos.z + 4.2); const i0 = sp.length; run(90);
  const stopI = sp.slice(i0).findIndex(x => x < 0.1) / 60;
  return { scale: h.scale, t90, stop: stopI, curve: sp.filter((_, i) => i % 6 === 0).map(x => +x.toFixed(2)) };
});
console.log(JSON.stringify(r));
if (errs.length) console.log('ERR', errs);
await browser.close();
