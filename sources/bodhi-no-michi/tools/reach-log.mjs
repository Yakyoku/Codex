// 腰の「届かないぶん落とす」(reach) が、歩き・止まり・走りでどれだけ効いているかを測る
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
const res = await page.evaluate(() => {
  const g = window.__game.game, mk = g.monk, keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'], up = g.update.bind(g);
  const inp = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) };
  g.cine = null; g.mode = 'explore'; mk.place(0, 6, 0);
  const out = [], seg = (name, n, my, run) => { inp.moveY = my; inp.held.dodge = !!run; let s = 0, mx = 0, ov = 0; for (let i = 0; i < n; i++) { g.cine = null; g.mode = 'explore'; up(1 / 30, inp); s += mk.reach; mx = Math.max(mx, mk.reach); ov += mk.overLast; } out.push([name, +(s / n * 100).toFixed(1), +(mx * 100).toFixed(1), +(ov / n * 100).toFixed(2), +(mk.reach * 100).toFixed(1), +mk.pos.z.toFixed(1), g.mode]); };
  window.__seg = (my, n) => { seg('x', n, my); const c = g.stage.camera, b = mk.pos; g.updateCamera = () => {}; c.position.set(b.x + 3.4, b.y + 1.0, b.z); c.lookAt(b.x, b.y + 0.85, b.z); c.fov = 40; c.updateProjectionMatrix(); return out[out.length - 1]; };
  seg('idle0', 60, 0); seg('walk', 90, 0.5); seg('idle1', 90, 0); seg('run', 90, 1); seg('idle2', 120, 0);
  return out;
});
console.log(JSON.stringify(res));
if (process.env.SHOT) { await page.setViewportSize({ width: 200, height: 260 }); await page.addStyleTag({ content: 'body > *:not(canvas) { display: none !important; }' });
  await page.evaluate(() => window.__game.game.monk.place(0, 6, 0));
  for (const [k, my, n] of [[0, 0.5, 45], [1, 0.5, 7], [2, 1, 60], [3, 0, 150]]) { console.log(k, JSON.stringify(await page.evaluate(([my, n]) => window.__seg(my, n), [my, n]))); await page.waitForTimeout(400); writeFileSync(`.shots/_r${process.env.TAG || ''}${k}.png`, await page.screenshot()); } }
if (errs.length) console.log('ERR', errs);
await browser.close();
