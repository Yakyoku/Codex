// 止まり際の歩幅：全速（または歩き）から入力を離し、止まるまでの一歩ごとの歩幅（着いた足の移動量）と、最後の一歩が前より短いかを測る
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
await page.goto('http://game.local/?auto=jizo&ui=0'); await page.waitForFunction(() => window.__game && window.__game.game && window.__game.game.monk, null, { timeout: 180000 });
await page.waitForFunction(() => window.__game && window.__game.game && window.__game.game.monk, null, { timeout: 120000 }); await page.waitForTimeout(1000);
const res = await page.evaluate(() => {
  const g = window.__game.game, mk = g.monk, keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'];
  const inp = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) };
  const out = {};
  for (const my of [1, 0.4]) {
    g.cine = null; g.mode = 'explore'; g.ps = 'free'; mk.place(-4, -12, 0); g.camYaw = Math.PI; g.vrYaw = Math.PI;
    for (let i = 0; i < 30; i++) { g.mode = 'explore'; g.cine = null; g.update(1 / 60, inp); }
    for (let i = 0; i < 90; i++) { g.mode = 'explore'; g.cine = null; g.update(1 / 60, { ...inp, moveY: my }); }
    const steps = [], was = mk.feet.map(f => f.stepping), from = mk.feet.map(f => f.pos.clone()); let t = 0, stopT = null;
    for (let i = 0; i < 150; i++) { g.mode = 'explore'; g.cine = null; g.update(1 / 60, inp); t += 1 / 60;
      mk.feet.forEach((f, k) => { if (f.stepping && !was[k]) from[k] = f.pos.clone(); if (f.stepping) from[k].lift = Math.max(from[k].lift ?? 0, f.pos.y - mk.groundY(f.pos.x, f.pos.z)); if (!f.stepping && was[k]) steps.push([+t.toFixed(2), +(Math.hypot(f.pos.x - from[k].x, f.pos.z - from[k].z) * 100).toFixed(0), +((from[k].lift ?? 0) * 100).toFixed(1)]); was[k] = f.stepping; });
      if (stopT === null && Math.hypot(mk.vel.x, mk.vel.z) < 0.05) stopT = +t.toFixed(2); }
    // 止まってから2秒、着地（onStep）が何回鳴るかと、踏み出す時の足の位置と行き先の距離
    let ons = 0; const os = mk.onStep; mk.onStep = s => { ons++; os?.(s); }; const tos = [];
    for (let i = 0; i < 120; i++) { g.mode = 'explore'; g.cine = null; g.update(1 / 60, inp); mk.feet.forEach(f => { if (f.stepping && f.t < 0.05) { const hv = mk.home(f, new mk.pos.constructor()); let dy = mk.yaw - f.yw0; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); tos.push([+(Math.hypot(f.to.x - f.from.x, f.to.z - f.from.z) * 100).toFixed(1), +(Math.hypot(hv.x - f.from.x, hv.z - f.from.z) * 100).toFixed(1), +dy.toFixed(2), +mk.stepBoost.toFixed(2), +(mk.overLast ?? 0).toFixed(3), +f.t.toFixed(3)]); } }); }
    mk.onStep = os;
    out[my] = { steps, stopT, idleOnStep2s: ons, idleStepLenCm: tos.slice(0, 6) };
  }
  return out;
});
console.log(JSON.stringify(res));
if (errs.length) console.log('ERR', errs);
await browser.close();
