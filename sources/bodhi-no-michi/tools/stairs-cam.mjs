// 石段のカメラ：僧に石段を下らせ（k=0、z22→）・上らせて（k=1、z32→）、ふだんのカメラのまま撮る（坂に合わせた上下の向きを確かめる）。camSlope と、カメラの見下ろし角を出す
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright/index.js');
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.bin': 'application/octet-stream', '.woff2': 'font/woff2' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 400, height: 250 } });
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
for (const k of [0, 1]) {
  const r = await page.evaluate(k => { const g = window.__game.game, mk = g.monk;
    if (!window.__up) { window.__up = g.update.bind(g); g.update = () => {}; }
    const inp = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: {}, pressed: {} };
    g.cine = null; g.ps = 'free'; const z0 = k ? 32 : 22; mk.place(Math.sin((z0 - 17) * 0.07) * 3.2, z0, k ? Math.PI : 0); g.camYaw = k ? 0 : Math.PI; g.vrYaw = g.camYaw; g.camInit = false;
    for (let i = 0; i < 30; i++) { g.mode = 'explore'; window.__up(1 / 60, inp); }
    for (let i = 0; i < 110; i++) { g.mode = 'explore'; window.__up(1 / 60, { ...inp, moveY: 0.6 }); }
    const c = g.stage.camera, d = g.camLook.clone().sub(c.position); return { slope: +(g.camSlope ?? 0).toFixed(3), lookDownDeg: +(Math.atan2(-d.y, Math.hypot(d.x, d.z)) * 57.3).toFixed(1), camAboveMonkM: +(c.position.y - mk.pos.y).toFixed(2), monkY: +mk.pos.y.toFixed(2) };
  }, k);
  out[k ? 'up' : 'down'] = r; await page.waitForTimeout(400); writeFileSync(`.shots/_c${k}.png`, await page.screenshot());
}
console.log(JSON.stringify(out));
if (errs.length) console.log('ERR', errs);
await browser.close();
