// 演出の終わりのつなぎ：演出カメラ（cine）が終わって追いかけのカメラへ移るとき、1コマでカメラがどれだけ飛ぶか（位置と向き）を測る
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
  const g = window.__game.game, mk = g.monk, keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'];
  const inp = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) };
  const cam = g.stage.camera, V = cam.position.constructor, out = {};
  if (!window.__up) { window.__up = g.update.bind(g); g.update = () => {}; }
  for (const off of [6, 20]) {
    g.mode = 'explore'; g.cine = null; for (let i = 0; i < 60; i++) window.__up(1 / 60, inp);
    const p = mk.pos;
    g.cine = { from: new V(p.x + off, p.y + 3, p.z + 2), to: new V(p.x + off, p.y + 3, p.z + 2.5), lf: new V(p.x, p.y + 1.5, p.z), lt: new V(p.x, p.y + 1.5, p.z), t: 0, dur: 0.3 };
    for (let i = 0; i < 30; i++) window.__up(1 / 60, inp);
    g.cine = null; let pp = cam.position.clone(), d0 = new V(), d1 = new V(); cam.getWorldDirection(d0);
    let maxStep = 0, maxAng = 0, settle = 0;
    for (let i = 0; i < 120; i++) { window.__up(1 / 60, inp); const st = cam.position.distanceTo(pp); cam.getWorldDirection(d1); const a = d0.angleTo(d1) * 57.3;
      maxStep = Math.max(maxStep, st); maxAng = Math.max(maxAng, a); if (st > 0.02) settle = i + 1; pp.copy(cam.position); d0.copy(d1); }
    out[off + 'm'] = { maxStepM: +maxStep.toFixed(2), maxTurnDegPerFrame: +maxAng.toFixed(1), settleS: +(settle / 60).toFixed(2) };
  }
  return out;
});
console.log(JSON.stringify(r));
if (errs.length) console.log('ERR', errs);
await browser.close();
