// 尊格の受け止め：打ちの強さ（ふだん・返し・大返し）ごとに、受けて沈んだ姿を横から撮り、腰の沈みを測る
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright/index.js');
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.bin': 'application/octet-stream', '.woff2': 'font/woff2' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: process.env.SHOT ? { width: 260, height: 300 } : { width: 300, height: 260 } });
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
for (const R of [0.1, 0.6, 1]) {
  out[R] = await page.evaluate(R => {
    const g = window.__game.game, mk = g.monk, d = g.nio[0], h = d.h, keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'];
    const inp = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) };
    if (!window.__up) { window.__up = g.update.bind(g); g.update = () => {}; g.updateCamera = () => {}; window.__h0 = h.pos.clone(); }
    g.cine = null; g.mode = 'trial'; for (const o of g.nio) o.active = false; d.active = true; d.st = 'approach'; d.cool = 99; g.busy = true;
    h.place(window.__h0.x, window.__h0.z, 0); mk.place(h.pos.x, h.pos.z + 4.3, Math.PI); g.ps = 'free';
    for (let i = 0; i < 60; i++) { g.mode = 'trial'; d.cool = 99; window.__up(1 / 60, inp); }
    h.root.updateMatrixWorld(true); const P = h.pos.constructor, v = new P(); h.boneWorld('hips', v); const y0 = v.y;
    d.st = 'receive'; d.t = R > 0.3 ? -0.35 : 0; d.recv = R; d.push = R > 0.3 ? 2.6 * (0.7 + 0.4 * R) : 0; h.squash(R > 0.3 ? 0.03 + 0.03 * R : 0);
    let low = 9; for (let i = 0; i < 45; i++) { g.mode = 'trial'; d.cool = 99; window.__up(1 / 60, inp); h.root.updateMatrixWorld(true); h.boneWorld('hips', v); low = Math.min(low, v.y); }
    const b = h.pos, cam = g.stage.camera; cam.position.set(b.x + 9, b.y + 3, b.z + 1); cam.lookAt(b.x, b.y + 2.4, b.z); cam.fov = 40; cam.updateProjectionMatrix();
    return { hipSinkCm: +((y0 - low) * 100).toFixed(1) };
  }, R);
  await page.waitForTimeout(400); writeFileSync(`.shots/_rc${R}.png`, await page.screenshot());
}
console.log(JSON.stringify(out));
if (errs.length) console.log('ERR', errs);
await browser.close();
