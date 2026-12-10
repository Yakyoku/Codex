// 僧の歩き：胸と腰の逆向きのひねり・腰の左右の傾き・頭の上下を、実際の操作で歩かせて測る（MOVE=入力の強さ）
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
await page.waitForTimeout(1500);
const res = await page.evaluate(mv => {
  const g = window.__game.game, mk = g.monk, V = mk.pos.constructor, v = new V(), keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'];
  const inp = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) };
  g.cine = null; g.mode = 'explore'; g.ps = 'free';
  // 長い平らな道を探す（z 方向に 12m）
  let best = null;
  for (let x = -6; x <= 6; x += 1) for (let z = -40; z < 30; z += 1) { let lo = 9, hi = -9; for (let dz = 0; dz <= 12; dz += 0.5) { const y = mk.groundY(x, z + dz); lo = Math.min(lo, y); hi = Math.max(hi, y); } if (!best || hi - lo < best[0]) best = [hi - lo, x, z]; }
  const E = mk.root.rotation.constructor, e = new E(), out = { flat: best };
  for (const m of [0.5, 1]) {
    mk.place(best[1], best[2], 0); mk.vel.set(0, 0, 0); g.camYaw = Math.PI; g.vrYaw = Math.PI;
    for (let i = 0; i < 30; i++) { g.mode = 'explore'; g.update(1 / 60, inp); }
    const run = { ...inp, moveY: m }, tw = [], ht = [], rl = [], hd = [], sp = [];
    for (let i = 0; i < 150; i++) { g.mode = 'explore'; g.update(1 / 60, run); mk.root.updateMatrixWorld(true);
      if (i > 60) { const hq = mk.rig.b('hips').quaternion, cq = mk.rig.b('chest').quaternion, sq = mk.rig.b('spine').quaternion;
        e.setFromQuaternion(hq, 'YXZ'); ht.push(e.y); rl.push(e.z);
        const q2 = sq.clone().multiply(cq); e.setFromQuaternion(q2, 'YXZ'); tw.push(e.y);
        mk.boneWorld('head', v); hd.push(v.y - mk.pos.y); sp.push(Math.hypot(mk.vel.x, mk.vel.z)); } }
    const rng = a => +((Math.max(...a) - Math.min(...a))).toFixed(4);
    // 胸と腰が逆向きにひねっているか：両者の相関（負なら逆向き）
    const mean = a => a.reduce((x, y) => x + y, 0) / a.length, ma = mean(tw), mb = mean(ht);
    const cor = tw.reduce((s, x, i) => s + (x - ma) * (ht[i] - mb), 0) / Math.sqrt(tw.reduce((s, x) => s + (x - ma) ** 2, 0) * ht.reduce((s, x) => s + (x - mb) ** 2, 0) || 1);
    out[m] = { speed: +mean(sp).toFixed(2), chestTwistDeg: +(rng(tw) * 57.3).toFixed(1), hipTwistDeg: +(rng(ht) * 57.3).toFixed(1), twistCorr: +cor.toFixed(2), hipRollDeg: +(rng(rl) * 57.3).toFixed(1), headBobCm: +(rng(hd) * 100).toFixed(1) };
  }
  return out;
}, 0);
console.log(JSON.stringify(res));
if (process.env.SHOT) {   // SHOT=1：歩きを正面やや上から 4 コマごとに撮る
  await page.setViewportSize({ width: 220, height: 300 });
  await page.evaluate(MV => { const g = window.__game.game, mk = g.monk, f = window.__flat;
    window.__up = g.update.bind(g); g.update = () => {}; g.updateCamera = () => {};
    window.__run = { moveX: 0, moveY: MV, lookX: 0, lookY: 0, usingTouch: false, held: {}, pressed: {} };
    mk.place(-6, -13, 0); for (let i = 0; i < 60; i++) { g.mode = 'explore'; window.__up(1 / 60, window.__run); }
    window.__step = n => { for (let i = 0; i < n; i++) { g.mode = 'explore'; window.__up(1 / 60, window.__run); } const b = mk.pos, c = g.stage.camera; c.position.set(b.x + 0.3, b.y + 1.9, b.z + 3.3 + (MV > 0.7 ? 1.2 : 0)); c.lookAt(b.x, b.y + 0.95, b.z); c.fov = 40; c.updateProjectionMatrix(); };
    window.__step(0); }, +(process.env.MV || 0.5));
  for (let k = 0; k < 7; k++) { await page.waitForTimeout(350); writeFileSync(`.shots/_w${k}.png`, await page.screenshot()); await page.evaluate(n => window.__step(n), +(process.env.STEP || 3)); }
}
if (errs.length) console.log('ERR', errs);
await browser.close();
