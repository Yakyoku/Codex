// 曲がりながら走る僧を後ろから撮る（右回り・左回り）。足もとから頭までの体全体の内への傾き（度）も出す
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright/index.js');
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.bin': 'application/octet-stream', '.woff2': 'font/woff2' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 240, height: 280 } });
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
await page.addStyleTag({ content: 'body > *:not(canvas) { display: none !important; }' });
const out = {};
for (const dir of [1, -1]) {
  out[dir > 0 ? 'right' : 'left'] = await page.evaluate(dir => { const g = window.__game.game, mk = g.monk, V = mk.pos.constructor, v = new V();
    if (!window.__up) { window.__up = g.update.bind(g); g.update = () => {}; g.updateCamera = () => {}; }
    g.cine = null; g.ps = 'free'; mk.place(0, 0, 0); mk.vel.set(0, 0, 0); g.camYaw = Math.PI;
    let leans = [];
    for (let i = 0; i < 200; i++) { const t = i / 60, a = dir * t * 1.2; g.camYaw = Math.PI + a; g.mode = 'explore'; window.__up(1 / 60, { moveX: 0, moveY: 1, lookX: 0, lookY: 0, usingTouch: false, held: {}, pressed: {} });
      if (i > 100) { mk.root.updateMatrixWorld(true); const fl = mk.feet[0].pos, fr = mk.feet[1].pos; mk.boneWorld('head', v); const mx = (fl.x + fr.x) / 2, mz = (fl.z + fr.z) / 2, rx = Math.cos(mk.yaw), rz = -Math.sin(mk.yaw); leans.push(Math.atan2((v.x - mx) * rx + (v.z - mz) * rz, v.y - (fl.y + fr.y) / 2) * 57.3); } }
    const c = g.stage.camera, p = mk.pos; c.position.set(p.x - Math.sin(mk.yaw) * 4.5, p.y + 1.3, p.z - Math.cos(mk.yaw) * 4.5); c.lookAt(p.x, p.y + 0.9, p.z); c.fov = 40; c.updateProjectionMatrix();
    return +(leans.reduce((a, b) => a + b, 0) / leans.length).toFixed(1); }, dir);
  await page.waitForTimeout(400); writeFileSync(`.shots/_tl${dir > 0 ? 0 : 1}.png`, await page.screenshot());
}
console.log(JSON.stringify(out));
if (errs.length) console.log('ERR', errs);
await browser.close();
