// 視線のさまよい：見る先がない待機中の蓮（地蔵の前）を20秒動かし、描いた瞳の寄り（gazeX・Y）と頭のちら見を記録する。
// 瞳だけの移動（サッカード）の回数、ちら見で目が頭より先に動いた時間（秒）を出す。SHOT=1 で瞳が大きく寄った瞬間の顔を撮る → .shots/ew_<番号>.png
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright/index.js');
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 220, height: 160 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.route('http://game.local/**', route => { let p = new URL(route.request().url()).pathname; if (p.endsWith('/')) p += 'index.html'; const f = join(root, p); if (!existsSync(f)) return route.fulfill({ status: 404, body: 'nf' }); route.fulfill({ status: 200, contentType: types[extname(f)] || 'application/octet-stream', body: readFileSync(f) }); });
await page.goto('http://game.local/?auto=jizo&ui=0');
await page.waitForFunction(() => window.__game && window.__game.game.monk && window.__game.game.mode, null, { timeout: 120000 });
await page.waitForTimeout(1500);
const res = await page.evaluate(() => {
  const g = window.__game.game, mk = g.monk, keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'];
  const inp = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) };
  g.cine = null; g.mode = 'explore'; g.ps = 'free';
  const up = g.update.bind(g); g.update = () => {}; window.__up = up; window.__inp = inp;
  const rows = []; let sac = 0, lead = 0, px = 0;
  for (let i = 0; i < 1200; i++) { g.mode = 'explore'; up(1 / 60, inp); const gx = mk.gazeX, gl = mk.glance ?? 0;
    if (Math.abs(gx - px) > 0.2) sac++; px = gx; if (Math.abs(gl) > 0.02 && Math.sign(gx) === Math.sign(gl) && Math.abs(gx) > 0.15) lead++;
    rows.push([+gx.toFixed(2), +mk.gazeY.toFixed(2), +gl.toFixed(2), mk.look ? 1 : 0]); }
  return { sac, leadS: +(lead / 60).toFixed(2), maxX: Math.max(...rows.map(r => Math.abs(r[0]))), looked: rows.filter(r => r[3]).length, rows };
});
writeFileSync('.shots/eye-wander.json', JSON.stringify(res.rows));
console.log(JSON.stringify({ saccades: res.sac, glanceEyeLeadS: res.leadS, maxGazeX: res.maxX, framesWithLookTarget: res.looked }));
if (process.env.SHOT) {
  await page.setViewportSize({ width: 200, height: 200 }); await page.addStyleTag({ content: 'body > *:not(canvas) { display: none !important; }' });
  let n = 0;
  for (let i = 0; i < 400 && n < 4; i++) {
    const gx = await page.evaluate(() => { const g = window.__game.game, mk = g.monk, cam = g.stage.camera; g.updateCamera = () => {}; for (let k = 0; k < 6; k++) { g.mode = 'explore'; window.__up(1 / 60, window.__inp); }
      const hb = mk.rig.b('head'), q = hb.getWorldQuaternion(cam.quaternion.clone()), V = cam.position.constructor, head = hb.getWorldPosition(new V()), fw = new V(0, 0, 1).applyQuaternion(q), upv = new V(0, 1, 0).applyQuaternion(q);
      head.addScaledVector(upv, 0.09); cam.position.copy(head).addScaledVector(fw, 0.32); cam.up.copy(upv); cam.lookAt(head); cam.fov = 24; cam.updateProjectionMatrix(); return mk.gazeX; });
    if (Math.abs(gx) > 0.3 || (i % 60 === 0 && Math.abs(gx) < 0.05)) { await page.waitForTimeout(300); writeFileSync(`.shots/ew_${n++}.png`, await page.screenshot()); console.log('shot', n - 1, gx.toFixed(2)); }
  }
}
if (errs.length) console.log('ERR', errs);
await browser.close();
