// 躱しの跳び：前・後ろ・横へ跳んだときの空中の姿（0.22秒）を撮り、胸の傾きを数える
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright/index.js');
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.bin': 'application/octet-stream', '.woff2': 'font/woff2' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 260, height: 300 } });
const errs = [];
page.on('pageerror', e => errs.push(e.message));
await page.route('http://game.local/**', route => {
  let p = new URL(route.request().url()).pathname; if (p.endsWith('/')) p += 'index.html';
  const f = join(root, p);
  if (!existsSync(f)) return route.fulfill({ status: 404, body: 'nf' });
  route.fulfill({ status: 200, contentType: types[extname(f)] || 'application/octet-stream', body: readFileSync(f) });
});
await page.goto('http://game.local/?auto=jizo&ui=0');
await page.waitForTimeout(1500);
const out = [];
if (process.env.LAND) await page.evaluate(n => { window.__land = n; }, +process.env.LAND);   // LAND=コマ数：躱しの何コマ目を撮るか（着地のつぶしを見るとき 26）
for (const [name, f, s, view] of [['forward', 1, 0, 'side'], ['back', -1, 0, 'side'], ['right', 0, 1, 'behind']]) {
  out.push(await page.evaluate(([f, s, view]) => {
    const g = window.__game.game, mk = g.monk, keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'];
    const inp = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) };
    if (!window.__up) { window.__up = g.update.bind(g); g.update = () => {}; g.updateCamera = () => {}; window.__x0 = mk.pos.clone(); }
    const up = window.__up; g.cine = null; g.mode = 'explore'; g.ps = 'free';
    mk.place(window.__x0.x, window.__x0.z, 0); mk.vel.set(0, 0, 0);
    for (let i = 0; i < 90; i++) { g.mode = 'explore'; up(1 / 60, inp); }
    const sy = Math.sin(mk.yaw), cy = Math.cos(mk.yaw);
    g.dodgeDir.set(sy * f + cy * s, 0, cy * f - sy * s); g.ps = 'dodge'; g.pt = 0;
    for (let i = 0; i < (window.__land ?? 13); i++) { g.mode = 'explore'; up(1 / 60, inp); }
    mk.root.updateMatrixWorld(true);
    const b = mk.pos, cam = g.stage.camera;
    if (view === 'side') cam.position.set(b.x + cy * 4, b.y + 1.1, b.z - sy * 4); else cam.position.set(b.x - sy * 4, b.y + 1.3, b.z - cy * 4);
    cam.lookAt(b.x, b.y + 0.9, b.z); cam.fov = 40; cam.updateProjectionMatrix();
    const c = mk.rig.b('chest'), h = mk.rig.b('hips'), P = mk.pos.constructor, pc = new P(), ph = new P(); c.getWorldPosition(pc); h.getWorldPosition(ph);
    const d = pc.sub(ph); return { sy: +mk.root.scale.y.toFixed(3), fwdLeanDeg: +(Math.atan2(d.x * sy + d.z * cy, d.y) * 57.3).toFixed(1), sideLeanDeg: +(Math.atan2(d.x * cy - d.z * sy, d.y) * 57.3).toFixed(1) };
  }, [f, s, view]));
  await page.waitForTimeout(400); writeFileSync(`.shots/_d${out.length - 1}.png`, await page.screenshot());
}
console.log(JSON.stringify(out));
if (errs.length) console.log('ERR', errs);
await browser.close();
