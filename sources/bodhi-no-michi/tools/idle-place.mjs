// 場所ごとの待機：地蔵の前・山門の前・参道の途中に30秒立たせ、何秒目にどの仕草をしたかを記録する。SHOT=1で山門を見上げる中ほどを撮る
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
const res = await page.evaluate(() => {
  const g = window.__game.game, mk = g.monk, inp = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: {}, pressed: {} };
  window.__up = g.update.bind(g); g.update = () => {}; window.__inp = inp;
  const sj = g.scene.jizoPos, out = {};
  const spots = { jizo: [sj.x + 1.8, sj.z - 1.5], gate: [null, -14], path: [null, 4] };
  for (const [name, [x0, z0]] of Object.entries(spots)) {
    const x = x0 ?? (window.__pathX ? window.__pathX(z0) : mk.pos.x), z = z0;
    g.cine = null; g.ps = 'free'; mk.place(x0 ?? 0, z, name === 'gate' ? Math.PI : Math.PI); mk.vel.set(0, 0, 0); g.gestT = -1; g.stillT = 0; g.gestN = 0; g.gestIn = 3; g.landT = 9;
    const log = []; let last = -1;
    for (let i = 0; i < 60 * 30; i++) { g.mode = 'explore'; window.__up(1 / 60, inp); if (g.gestT >= 0 && last < 0) log.push([+(i / 60).toFixed(1), g.gestKind]); last = g.gestT; }
    out[name] = log;
  }
  return out;
});
console.log(JSON.stringify(res));
if (process.env.SHOT) {
  await page.addStyleTag({ content: 'body > *:not(canvas) { display: none !important; }' });
  await page.evaluate(() => { const g = window.__game.game, mk = g.monk; g.updateCamera = () => {};
    g.ps = 'free'; mk.place(0, -14, Math.PI); mk.vel.set(0, 0, 0); g.gestT = -1; g.stillT = 0; g.gestN = 0; g.gestIn = 3; g.landT = 9;
    for (let i = 0; i < 60 * 20; i++) { g.mode = 'explore'; window.__up(1 / 60, window.__inp); if (g.gestKind === 'gate' && g.gestT >= 1.7) break; }
    const c = g.stage.camera, p = mk.pos; c.position.set(p.x + 2.6, p.y + 1.3, p.z + 1.6); c.lookAt(p.x - 0.3, p.y + 1.6, p.z - 2); c.fov = 50; c.updateProjectionMatrix(); });
  await page.waitForTimeout(500); writeFileSync('.shots/_gate.png', await page.screenshot());
}
if (errs.length) console.log('ERR', errs);
await browser.close();
