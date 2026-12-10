// 低いコマ数での動きの測定：同じ操作を、1コマの時間を 1/60〜1/10 秒に変えて回し、進んだ距離・歩幅と速さの比・接地中の足のすべり（一歩のあいだの合計）・
// 頭の高さの乱れ・数値の破綻を比べる。コマが粗くても、動きが同じになるか。使い方: node tools/lowfps.mjs [out.json]
import { createRequire } from 'node:module';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright/index.js');
const out = process.argv[2] ?? '.shots/lowfps.json';
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.route('http://game.local/**', route => { let p = new URL(route.request().url()).pathname; if (p.endsWith('/')) p += 'index.html'; const f = join(root, p); if (!existsSync(f)) return route.fulfill({ status: 404, body: 'nf' }); route.fulfill({ status: 200, contentType: types[extname(f)] || 'application/octet-stream', body: readFileSync(f) }); });
await page.goto('http://game.local/?auto=court&ui=0');
await page.waitForFunction(() => window.__game && window.__game.game.monk && window.__game.game.mode, null, { timeout: 120000 });
await page.waitForTimeout(3000);
const res = await page.evaluate(() => {
  const g = window.__game.game, mk = g.monk, V = mk.pos.constructor, v = new V();
  const keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'];
  const inp = (my = 0, press = {}) => ({ moveX: 0, moveY: my, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, !!press[k]])) });
  const R = {};
  // 引っかかり：60コマで走りながら、ときどき1コマが0.2・0.45・1.0秒に伸びる（重い機械・裏の処理）。ゲームの一コマは boot.ts で最大0.05秒に切り詰められるので、
  // 同じく切り詰めて回し、進んだ距離、足のすべり、体から見た骨の飛び（引っかかりの前後のコマ）、数値の破綻を見る
  { const spikes = { 40: 0.2, 90: 0.45, 140: 1.0, 190: 0.2 }; g.mode = 'explore'; g.cine = null; mk.place(0, 6, Math.PI); mk.vel.set(0, 0, 0); g.ps = 'free'; g.camYaw = 0;
    for (let i = 0; i < 60; i++) { g.mode = 'explore'; g.update(1 / 60, inp()); }
    const z0 = mk.pos.z; let T = 0, nan = false, slide = 0, after = 0, base = 0; const anchor = [null, null]; let lastLoc = null; const B = ['head', 'handL', 'handR', 'footL', 'footR'];
    const loc = () => B.map(n => { mk.boneWorld(n, v); return [v.x - mk.pos.x, v.y - mk.pos.y, v.z - mk.pos.z]; });
    for (let i = 0; i < 150; i++) { const dt = Math.min(0.05, spikes[i] ?? 1 / 60); T += dt; g.mode = 'explore'; g.update(dt, inp(1)); mk.root.updateMatrixWorld(true);
      const L = loc(); if (L.flat().some(x => !isFinite(x))) nan = true;
      if (lastLoc) for (let k = 0; k < B.length; k++) { const d = Math.hypot(L[k][0] - lastLoc[k][0], L[k][1] - lastLoc[k][1], L[k][2] - lastLoc[k][2]); if (spikes[i] || spikes[i - 1]) after = Math.max(after, d); else if (i > 20) base = Math.max(base, d); }
      lastLoc = L;
      ['footL', 'footR'].forEach((n, k) => { mk.boneWorld(n, v); const f = mk.feet[k]; if (f.stepping) anchor[k] = null; else if (!anchor[k]) anchor[k] = [v.x, v.z]; else slide = Math.max(slide, Math.hypot(v.x - anchor[k][0], v.z - anchor[k][1])); }); }
    R.spike = { simSec: +T.toFixed(2), distM: +Math.abs(mk.pos.z - z0).toFixed(2), boneMoveAtSpikeCm: +(after * 100).toFixed(1), boneMoveNormalMaxCm: +(base * 100).toFixed(1), stanceSlideCm: +(slide * 100).toFixed(1), nan }; }
  for (const fps of [60, 30, 20, 15, 10]) {
    const dt = 1 / fps, r = {};
    for (const [nm, my] of [['walk', 0.4], ['run', 1]]) {
      g.mode = 'explore'; mk.place(0, 6, Math.PI); mk.vel.set(0, 0, 0); g.ps = 'free'; g.camYaw = 0;
      for (let i = 0; i < 60; i++) { g.mode = 'explore'; g.update(1 / 60, inp()); }
      const z0 = mk.pos.z; let steps = 0, slide = 0, nan = false; const acc = [0, 0], anchor = [null, null]; const hy = [];
      const prev = mk.onStep; mk.onStep = s => { steps++; prev?.(s); };
      const N = Math.round(4 * fps);
      for (let i = 0; i < N; i++) {
        g.mode = 'explore'; g.update(dt, inp(my)); mk.root.updateMatrixWorld(true);
        ['footL', 'footR'].forEach((n, k) => { mk.boneWorld(n, v); if (!isFinite(v.x + v.y + v.z)) nan = true; const f = mk.feet[k];
          if (f.stepping) { anchor[k] = null; } else { if (!anchor[k]) anchor[k] = [v.x, v.z]; else slide = Math.max(slide, Math.hypot(v.x - anchor[k][0], v.z - anchor[k][1])); } });
        if (i * dt > 1) { mk.boneWorld('head', v); hy.push(v.y - mk.pos.y); }
      }
      mk.onStep = prev;
      const dist = Math.abs(mk.pos.z - z0), mh = hy.reduce((a, b) => a + b, 0) / hy.length;
      r[nm] = { distM: +dist.toFixed(2), steps, strideM: +(dist / Math.max(1, steps)).toFixed(2), stanceSlideCm: +(slide * 100).toFixed(1), headRangeCm: +((Math.max(...hy) - Math.min(...hy)) * 100).toFixed(1), nan };
    }
    // 躱し：押してから着地までの時間と高さ
    g.mode = 'explore'; mk.place(0, 6, Math.PI); mk.vel.set(0, 0, 0); g.ps = 'free';
    for (let i = 0; i < 30; i++) { g.mode = 'explore'; g.update(1 / 60, inp()); }
    let maxLift = 0, t = 0, end = null;
    for (let i = 0; i < 2 * fps; i++) { g.mode = 'explore'; g.update(dt, inp(0, { dodge: i === 0 })); t += dt; maxLift = Math.max(maxLift, mk.lift); if (end === null && i > 0 && g.ps === 'free') end = t; }
    r.dodge = { maxLiftCm: +(maxLift * 100).toFixed(1), durS: end && +end.toFixed(2) };
    R[fps] = r;
  }
  return R;
});
writeFileSync(out, JSON.stringify({ errs, res }, null, 1));
for (const [f, r] of Object.entries(res)) console.log(f, JSON.stringify(r));
console.log('errs', errs.length);
await browser.close();
