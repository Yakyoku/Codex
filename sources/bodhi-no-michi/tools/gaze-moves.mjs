// 技ごとの視線：尊格が各技を溜めているとき、蓮の首がどこ（上下・左右の角度）を見ているかと、まばたきの回数を測る
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright/index.js');
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.bin': 'application/octet-stream', '.woff2': 'font/woff2' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: process.env.SHOT ? { width: 300, height: 260 } : { width: 300, height: 260 } });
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
const out = {};
for (const mv of ['smash', 'palm', 'stomp', 'sweep']) {
  out[mv] = await page.evaluate(mv => {
    const g = window.__game.game, mk = g.monk, d = g.nio[0], keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'];
    const inp = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) };
    if (!window.__up) { window.__up = g.update.bind(g); g.update = () => {}; g.updateCamera = () => {}; }
    g.cine = null; g.mode = 'trial'; for (const o of g.nio) o.active = false; d.active = true; d.st = 'approach'; d.cool = 99; g.busy = false;
    mk.place(d.h.pos.x, d.h.pos.z + 4.3, Math.PI); d.h.yaw = 0; g.ps = 'free';
    let blinks = 0, was = 0; const F = () => mk.faceState?.close ?? 0;
    for (let i = 0; i < 60; i++) { g.mode = 'trial'; d.cool = 99; window.__up(1 / 60, inp); }
    g.startAttack(d, false, mv);
    for (let i = 0; i < 36; i++) { g.mode = 'trial'; window.__up(1 / 60, inp); const c = F(); if (c > 0.6 && was <= 0.6) blinks++; was = c; }
    const b = mk.pos, cam = g.stage.camera, s = Math.sin(mk.yaw), c = Math.cos(mk.yaw);
    cam.position.set(b.x + s * 1.6 + c * 0.9, b.y + 1.7, b.z + c * 1.6 - s * 0.9); cam.lookAt(b.x, b.y + 1.5, b.z); cam.fov = 35; cam.updateProjectionMatrix();
    return { st: d.st, move: d.move, headPitchDeg: +(mk.lookP * 57.3).toFixed(1), headYawDeg: +(mk.lookY * 57.3).toFixed(1), blinks };
  }, mv);
  await page.waitForTimeout(400); writeFileSync(`.shots/_g_${mv}.png`, await page.screenshot());
}
console.log(JSON.stringify(out));
if (errs.length) console.log('ERR', errs);
await browser.close();
