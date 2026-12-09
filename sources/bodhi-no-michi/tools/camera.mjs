// カメラの動きを毎フレーム記録する。 使い方: node tools/camera.mjs '<query>' <秒> → .shots/camera.json
import { createRequire } from 'node:module';
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('/opt/node-tools/node_modules/playwright/index.js');
const [query = '?bot=1&auto=begin', secs = '90'] = process.argv.slice(2);
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
await page.route('http://game.local/**', route => {
  let p = new URL(route.request().url()).pathname; if (p.endsWith('/')) p += 'index.html';
  const f = join(root, p);
  if (!existsSync(f)) return route.fulfill({ status: 404, body: 'nf' });
  route.fulfill({ status: 200, contentType: types[extname(f)] || 'application/octet-stream', body: readFileSync(f) });
});
await page.goto('http://game.local/' + query);
await page.waitForFunction('window.__game && window.__game.game', null, { timeout: 60000 });
const rec = [];
await page.waitForTimeout(3000);
if (process.env.WALK) {
  // 探索で横へ歩かせ、カメラの向きの変化を見る（右へ4秒→止まる1秒→手前へ3秒）
  const r = await page.evaluate(() => {
    const g = window.__game.game, mk = g.monk, keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'];
    const inp = (mx, my) => ({ moveX: mx, moveY: my, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) });
    window.__cc = 0; const oc = g.updateCamera.bind(g); g.updateCamera = (a, b) => { window.__cc++; window.__cn = !!g.cine; oc(a, b); }; g.cine = null; g.mode = 'explore'; g.ps = 'free'; g.camYaw = 0; g.camInit = false;
    const L = [];
    for (let i = 0; i < 480; i++) { g.mode = 'explore'; const [mx, my] = i < 240 ? [1, 0] : i < 300 ? [0, 0] : [0, -1]; g.update(1 / 60, inp(mx, my)); if (i % 20 === 0) L.push([i, window.__cc, window.__cn, g.tut, +g.lookIdle?.toFixed(2), +Math.hypot(mk.vel.x, mk.vel.z).toFixed(2), g.photo, g.hooks.vr(), +g.camYaw.toFixed(3), +mk.yaw.toFixed(3), +mk.pos.x.toFixed(2), +mk.pos.z.toFixed(2)]); }
    return L;
  });
  for (const x of r) console.log(JSON.stringify(x));
  await browser.close(); process.exit(0);
}
if (process.env.PHASE) await page.evaluate(p => { const g = window.__game.game; g.cine = null; g.busy = false; g.beginPhase(p); }, +process.env.PHASE);
for (let c = 0; c < +secs / 10; c++) {
  const part = await page.evaluate(() => {
    const g = window.__game.game, keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'];
    const inp = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) };
    const L = [], cam = g.stage.camera, V = cam.position.constructor, d = new V();
    for (let i = 0; i < 600; i++) {
      g.update(1 / 60, inp);
      cam.getWorldDirection(d); const m = g.monk;
      L.push([i, g.mode, cam.position.x, cam.position.y, cam.position.z, d.x, d.y, d.z, m.pos.x, m.pos.y, m.pos.z, g.cine ? 1 : 0, cam.fov]);
    }
    return L;
  });
  rec.push(...part); console.log(c, part.at(-1)[1]);
}

mkdirSync('.shots', { recursive: true });
writeFileSync('.shots/camera.json', JSON.stringify(rec));
console.log('frames', rec.length);
await browser.close();
