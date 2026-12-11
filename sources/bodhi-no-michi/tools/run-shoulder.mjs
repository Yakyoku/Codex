// 走りの肩：全速で走らせ、首から見た左右の肩（上腕の付け根）の上下の幅と、腰の弾みとの相関を測る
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
const res = await page.evaluate(k => { window.__clavK?.(k);
  const g = window.__game.game, mk = g.monk, V = mk.pos.constructor, v = new V(), w = new V(), keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'];
  const inp = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) };
  const out = {};
  for (const my of [0.4, 1]) {
    g.cine = null; g.mode = 'explore'; g.ps = 'free'; mk.place(-4, -12, 0); g.camYaw = Math.PI; g.vrYaw = Math.PI;
    for (let i = 0; i < 30; i++) { g.mode = 'explore'; g.cine = null; g.update(1 / 60, inp); }
    const R = [], L = [], H = [];
    for (let i = 0; i < 200; i++) { g.mode = 'explore'; g.cine = null; g.update(1 / 60, { ...inp, moveY: my }); mk.root.updateMatrixWorld(true);
      if (i < 70) continue; mk.boneWorld('neck', w); mk.boneWorld('armR', v); R.push(v.y - w.y); mk.boneWorld('armL', v); L.push(v.y - w.y); mk.boneWorld('hips', v); H.push(v.y - mk.pos.y); }
    const rg = a => +((Math.max(...a) - Math.min(...a)) * 100).toFixed(1);
    const cor = (a, b) => { const ma = a.reduce((x, y) => x + y) / a.length, mb = b.reduce((x, y) => x + y) / b.length; let s = 0, sa = 0, sb = 0; for (let i = 0; i < a.length; i++) { s += (a[i] - ma) * (b[i] - mb); sa += (a[i] - ma) ** 2; sb += (b[i] - mb) ** 2; } return +(s / Math.sqrt(sa * sb)).toFixed(2); };
    out[my] = { speed: +Math.hypot(mk.vel.x, mk.vel.z).toFixed(2), shoulderR_rangeCm: rg(R), shoulderL_rangeCm: rg(L), hipRangeCm: rg(H), corR_hip: cor(R, H), corL_hip: cor(L, H) };
  }
  return out;
}, +(process.env.K ?? 1));
console.log(JSON.stringify(res));
if (process.env.SHOT) {   // SHOT=名前：走り続けて、着地で沈んだコマと浮いたコマを横から撮る
  await page.setViewportSize({ width: 320, height: 300 }); await page.addStyleTag({ content: 'body > *:not(canvas) { display: none !important; }' });
  for (const [k, want] of [[0, -1], [1, 1]]) {
    const r = await page.evaluate(want => { const g = window.__game.game, mk = g.monk, keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'];
      const inp = { moveX: 0, moveY: 1, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) };
      const up = window.__up ??= g.update.bind(g); g.update = () => {}; g.updateCamera = () => {};
      if (want < 0) { mk.place(-4, -12, 0); g.camYaw = Math.PI; } let i = 0; for (; i < 300; i++) { g.mode = 'explore'; g.cine = null; up(1 / 60, inp); if (i > (want < 0 ? 80 : 3) && mk.runBob * want > 0.45) break; }
      const c = g.stage.camera, b = mk.pos; c.position.set(b.x + 3 * Math.cos(mk.yaw), b.y + 1.2, b.z - 3 * Math.sin(mk.yaw)); c.lookAt(b.x, b.y + 1.0, b.z); c.fov = 40; c.updateProjectionMatrix(); return [i, +mk.runBob.toFixed(2)]; }, want);
    console.log(k, JSON.stringify(r)); await page.waitForTimeout(300); writeFileSync(`.shots/${process.env.SHOT}${k}.png`, await page.screenshot());
  }
}
if (errs.length) console.log('ERR', errs);
await browser.close();
