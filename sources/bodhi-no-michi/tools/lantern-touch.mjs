// 物に手を添える：参道の縁を歩かせ、左手の側の石灯籠のそばを通るときの左手と灯籠の距離・手の高さを測り、横から撮る（SHOT=名前）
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
await page.goto('http://game.local/?auto=jizo&ui=0');
await page.waitForFunction(() => window.__game && window.__game.game && window.__game.game.monk, null, { timeout: 120000 }); await page.waitForTimeout(1000);
await page.evaluate(mx => { window.__mx = mx; }, +(process.env.MX ?? -0.12));
const res = await page.evaluate(() => {
  const g = window.__game.game, mk = g.monk, V = mk.pos.constructor, v = new V(), keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'];
  const inp = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) };
  const px = z => (z > 17 ? Math.sin((z - 17) * 0.07) * 3.2 : 0), L = [px(27) + 2.8, 27];
  g.cine = null; g.mode = 'explore'; g.ps = 'free'; mk.place(px(24) + 2.05, 24, 0); g.camYaw = Math.PI; g.vrYaw = Math.PI;
  for (let i = 0; i < 30; i++) { g.mode = 'explore'; g.cine = null; g.update(1 / 60, inp); }
  let minD = 9, at = null, hy0 = null, hyMax = -9, ext = 0, wMax = 0;
  for (let i = 0; i < 240; i++) { g.mode = 'explore'; g.cine = null; g.update(1 / 60, { ...inp, moveY: 0.35, moveX: window.__mx }); mk.root.updateMatrixWorld(true);
    mk.boneWorld('handL', v); const d = Math.hypot(v.x - L[0], v.z - L[1]); if (hy0 === null) hy0 = v.y - mk.pos.y;
    if (d < minD) { minD = d; at = [+mk.pos.z.toFixed(2), +(v.y - mk.groundY(L[0], L[1])).toFixed(2)]; } hyMax = Math.max(hyMax, v.y - mk.pos.y); wMax = Math.max(wMax, g.lanternW); }
  return { dbg: [g.scene.lanterns?.length, +mk.yaw.toFixed(2), +g.contact.toFixed(2), g.ps], lantern: L.map(x => +x.toFixed(2)), handToLanternMinM: +minD.toFixed(2), atZ_handHeight: at, handLiftCm: +((hyMax - hy0) * 100).toFixed(1), touchWeightMax: +wMax.toFixed(2), endZ: +mk.pos.z.toFixed(2), endX: +mk.pos.x.toFixed(2) };
});
console.log(JSON.stringify(res));
if (process.env.SHOT) {
  await page.setViewportSize({ width: 320, height: 260 }); await page.addStyleTag({ content: 'body > *:not(canvas) { display: none !important; }' });
  await page.evaluate(() => { const g = window.__game.game, mk = g.monk, c = g.stage.camera, up = g.update.bind(g); g.update = () => {}; g.updateCamera = () => {};
    const keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'], inp = { moveX: 0, moveY: 0.35, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) };
    const px = z => (z > 17 ? Math.sin((z - 17) * 0.07) * 3.2 : 0); mk.place(px(24) + 2.05, 24, 0); g.camYaw = Math.PI;
    for (let i = 0; i < 400 && mk.pos.z < 26.95; i++) { g.mode = 'explore'; g.cine = null; up(1 / 60, { ...inp, moveX: -0.15 }); }
    const b = mk.pos; c.position.set(b.x - 2.2, b.y + 1.6, b.z + 2.6); c.lookAt(b.x + 0.5, b.y + 0.9, b.z + 0.3); c.fov = 45; c.updateProjectionMatrix(); });
  await page.waitForTimeout(800); writeFileSync(`.shots/${process.env.SHOT}.png`, await page.screenshot());
}
if (errs.length) console.log('ERR', errs);
await browser.close();
