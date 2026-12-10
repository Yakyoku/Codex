// 揺れものの二つのばね：走って止まったあと、根もと（袖・裾の上）と垂れた先（裾の先・天衣）の振れの周期と遅れを測る。SHOT=1で止まった直後を横から撮る
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright/index.js');
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.bin': 'application/octet-stream', '.woff2': 'font/woff2' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 240, height: 300 } });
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
  g.cine = null; g.ps = 'free'; mk.place(-6, -13, 0); mk.vel.set(0, 0, 0); g.camYaw = Math.PI;
  for (let i = 0; i < 30; i++) { g.mode = 'explore'; window.__up(1 / 60, inp); }
  for (let i = 0; i < 60; i++) { g.mode = 'explore'; window.__up(1 / 60, { ...inp, moveY: 1 }); }
  const A = [], B = [], c = Math.cos(mk.yaw), s = Math.sin(mk.yaw);
  for (let i = 0; i < 150; i++) { g.mode = 'explore'; window.__up(1 / 60, inp); const a = mk.sway, b = mk.sway2; A.push(a.x * s + a.z * c); B.push(b ? b.x * s + b.z * c : 0); }   // 進む向きの成分
  const peaks = X => { const p = []; for (let i = 1; i < X.length - 1; i++) if (Math.abs(X[i]) > 0.004 && Math.abs(X[i]) >= Math.abs(X[i - 1]) && Math.abs(X[i]) > Math.abs(X[i + 1])) p.push(+(i / 60).toFixed(2)); return p; };
  const amp = X => +(Math.max(...X.map(Math.abs)) * 100).toFixed(1);
  let best = 0, lag = 0; for (let L = 0; L < 40; L++) { let sum = 0; for (let i = 0; i + L < A.length; i++) sum += A[i] * B[i + L]; if (sum > best) { best = sum; lag = L; } }
  return { rootPeaksS: peaks(A).slice(0, 5), tipPeaksS: peaks(B).slice(0, 5), rootAmpCm: amp(A), tipAmpCm: amp(B), tipLagS: +(lag / 60).toFixed(2) };
});
console.log(JSON.stringify(res));
if (process.env.SHOT) {
  await page.addStyleTag({ content: 'body > *:not(canvas) { display: none !important; }' });
  await page.evaluate(() => { const g = window.__game.game, mk = g.monk, inp = window.__inp; g.updateCamera = () => {};
    mk.place(-6, -13, 0); mk.vel.set(0, 0, 0); for (let i = 0; i < 30; i++) { g.mode = 'explore'; window.__up(1 / 60, inp); }
    for (let i = 0; i < 60; i++) { g.mode = 'explore'; window.__up(1 / 60, { ...inp, moveY: 1 }); }
    window.__adv = n => { for (let i = 0; i < n; i++) { g.mode = 'explore'; window.__up(1 / 60, inp); } const c = g.stage.camera, p = mk.pos; c.position.set(p.x - 3.6, p.y + 1.0, p.z); c.lookAt(p.x, p.y + 0.85, p.z); c.fov = 40; c.updateProjectionMatrix(); }; window.__adv(0); });
  const { writeFileSync: wf } = await import('node:fs');
  for (let k = 0; k < 5; k++) { await page.evaluate(() => window.__adv(15)); await page.waitForTimeout(350); wf(`.shots/_cl${k}.png`, await page.screenshot()); }
}
if (errs.length) console.log('ERR', errs);
await browser.close();
