// 尊格が押されたときの立て直し：返しの強さ（recv 0.6・0.8・1）ごとに、押された距離・歩数・着いた足のすべり・膝の最大を測る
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
  g.updateCamera = () => {}; const V = mk.pos.constructor, out = {}, d = g.nio[0], h = d.h;
  const tick = () => { g.cine = null; g.mode = 'trial'; for (const x of g.nio) { x.active = x === d; x.cool = 99; } up(1 / 60, inp); };
  for (const R of [0.6, 0.8, 1]) {
    mk.place(0, 2, Math.PI); h.pos.set(0, 0, -2.2); h.vel.set(0, 0, 0); h.yaw = 0; d.st = 'approach'; d.t = 0;
    for (let i = 0; i < 60; i++) { tick(); d.st = 'approach'; h.pos.set(0, 0, -2.2); h.vel.set(0, 0, 0); mk.pos.set(0, mk.pos.y, 2); }
    const p0 = h.pos.clone(); d.recv = R; d.st = 'receive'; d.t = -0.35; d.push = 2.6 * (0.7 + 0.4 * R); h.squash(0.03 + 0.03 * R);
    const last = [null, null], v = new V(); let slide = 0, steps = 0, knee = 0, first = -1; const was = [false, false];
    for (let i = 0; i < 100; i++) { tick(); mk.pos.set(0, mk.pos.y, 2); h.root.updateMatrixWorld(true);
      h.feet.forEach((f, k) => { h.boneWorld(k ? 'footR' : 'footL', v); if (!f.stepping && last[k]) slide = Math.max(slide, Math.hypot(v.x - last[k][0], v.z - last[k][1]) / h.scale); last[k] = f.stepping ? null : [v.x, v.z];
        if (f.stepping && !was[k]) { steps++; if (first < 0) first = i / 60; } was[k] = f.stepping;
        const b = h.rig.bones[f.side > 0 ? 'shinL' : 'shinR']; if (!f.stepping) knee = Math.max(knee, 2 * Math.acos(Math.min(1, Math.abs(b.quaternion.w))) * 57.3); });
      if (d.st !== 'receive' && i > 70) break; }
    out[R] = { pushedM: +Math.hypot(h.pos.x - p0.x, h.pos.z - p0.z).toFixed(2), firstStepS: +first.toFixed(2), steps, slideCmPerScale: +(slide * 100).toFixed(1), kneeMaxDeg: +knee.toFixed(0) };
  }
  return out;
});
console.log(JSON.stringify(res));
if (errs.length) console.log('ERR', errs);
await browser.close();
