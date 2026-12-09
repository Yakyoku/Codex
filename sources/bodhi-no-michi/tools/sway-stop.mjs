// 揺れもの（衣）の測定：走っている間の振れの大きさと揺らぎ（上限に張り付いていないか）、急に止まってから揺れが収まるまでの時間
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
  g.cine = null; g.mode = 'explore'; g.ps = 'free';
  let best = null;
  for (let x = -6; x <= 6; x += 1) for (let z = -40; z < 30; z += 1) { let lo = 9, hi = -9; for (let dz = 0; dz <= 12; dz += 0.5) { const y = mk.groundY(x, z + dz); lo = Math.min(lo, y); hi = Math.max(hi, y); } if (!best || hi - lo < best[0]) best = [hi - lo, x, z]; }
  const out = {};
  for (const m of [0.5, 1]) {
    mk.place(best[1], best[2], 0); mk.vel.set(0, 0, 0); g.camYaw = Math.PI; g.vrYaw = Math.PI;
    for (let i = 0; i < 60; i++) { g.mode = 'explore'; g.update(1 / 60, inp); }
    const run = { ...inp, moveY: m }, L = [], LAT = [], U = mk.mats[0].uniforms.uSwayVec.value;
    for (let i = 0; i < 120; i++) { g.mode = 'explore'; g.update(1 / 60, run); if (i > 60) { L.push(U.length()); LAT.push(U.x * Math.cos(mk.yaw) - U.z * Math.sin(mk.yaw)); } }
    const mean = L.reduce((a, b) => a + b, 0) / L.length, sd = Math.sqrt(L.reduce((a, b) => a + (b - mean) ** 2, 0) / L.length);
    const pinned = L.filter(x => x > 0.35 * 0.98).length / L.length;
    const S = []; for (let i = 0; i < 180; i++) { g.mode = 'explore'; g.update(1 / 60, inp); S.push(U.length()); }
    const peak = Math.max(...S); let settle = S.length; for (let i = S.length - 1; i >= 0; i--) if (S[i] > 0.06) { settle = i + 1; break; }
    out[m] = { speed: +Math.hypot(mk.vel.x, mk.vel.z).toFixed(2), runSway: +mean.toFixed(3), runSwaySd: +sd.toFixed(3), pinnedPct: Math.round(pinned * 100), latSwingCm: +((Math.max(...LAT) - Math.min(...LAT)) * 100).toFixed(1), stopPeak: +peak.toFixed(3), settleS: +(settle / 60).toFixed(2) };
  }
  return out;
}, 0);
console.log(JSON.stringify(res));
if (errs.length) console.log('ERR', errs);
await browser.close();
