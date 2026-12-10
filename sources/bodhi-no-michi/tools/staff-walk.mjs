// 歩くときの錫杖：石突きの地面からの高さを毎コマ測り、地を突いた回数・一歩あたりの回数・突いている間の石突きのすべりを出す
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
if (process.env.TRACE) await page.evaluate(() => { window.__TR = 1; });
if (process.env.STAIRS) await page.evaluate(() => { window.__STAIRS = 1; });
const res = await page.evaluate(mv => {
  const g = window.__game.game, mk = g.monk, V = mk.pos.constructor, v = new V(), keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'];
  const inp = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) };
  g.cine = null; g.mode = 'explore'; g.ps = 'free';
  // 長い平らな道を探す（z 方向に 12m）
  g.cine = null; g.mode = 'explore'; g.ps = 'free';
  let best = null;
  for (let x = -6; x <= 6; x += 1) for (let z = -40; z < 30; z += 1) { let lo = 9, hi = -9; for (let dz = 0; dz <= 12; dz += 0.5) { const y = mk.groundY(x, z + dz); lo = Math.min(lo, y); hi = Math.max(hi, y); } if (!best || hi - lo < best[0]) best = [hi - lo, x, z]; }
  if (window.__STAIRS) { mk.place(Math.sin(27 * 0.07) * 3.2, 46, Math.PI); mk.vel.set(0, 0, 0); g.camYaw = 0; g.vrYaw = 0; }   // STAIRS=1：参道の石段を上る（z が減る向き）
  else { mk.place(best[1], best[2], 0); mk.vel.set(0, 0, 0); g.camYaw = Math.PI; g.vrYaw = Math.PI; }
  for (let i = 0; i < 60; i++) { g.mode = 'explore'; g.update(1 / 60, inp); }
  const st = mk.staff; st.geometry.computeBoundingBox(); const ty = st.geometry.boundingBox.min.y;
  const run = { ...inp, moveY: 0.5 }; const TL = []; let taps = 0, down = false, steps = 0, slide = 0, last = null, jump = 0, prevTip = null, prevBody = null; const H = []; const was = [false, false];
  for (let i = 0; i < 240; i++) { g.mode = 'explore'; g.update(1 / 60, run); mk.root.updateMatrixWorld(true);
    if (i < 60) continue;
    mk.feet.forEach((f, k) => { if (!f.stepping && was[k]) steps++; was[k] = f.stepping; });
    v.set(0, ty, 0).applyMatrix4(st.matrixWorld); const h = v.y - mk.groundY(v.x, v.z); H.push(h);
    if (prevTip) { const jj = Math.hypot(v.x - prevTip[0] - (mk.pos.x - prevBody[0]), v.y - prevTip[1], v.z - prevTip[2] - (mk.pos.z - prevBody[1])); TL.push([i, +(jj * 100).toFixed(1), +g.staffTap.toFixed(2), !!g.staffPin, +(h * 100).toFixed(1), +((g.staffExt ?? 0) * 100).toFixed(1), +(g.staffSlide * 100).toFixed(1)]); } if (prevTip) jump = Math.max(jump, Math.hypot(v.x - prevTip[0] - (mk.pos.x - prevBody[0]), v.y - prevTip[1], v.z - prevTip[2] - (mk.pos.z - prevBody[1]))); prevTip = [v.x, v.y, v.z]; prevBody = [mk.pos.x, mk.pos.z];   // 体の進みを除いた杖先の1コマの動き（離すときの飛び）
    if (h < 0.025) { if (!down) taps++; down = true; if (last) slide = Math.max(slide, Math.hypot(v.x - last[0], v.z - last[1])); last = [v.x, v.z]; } else if (h > 0.04) { down = false; last = null; }
  }
  return { taps, steps, tapsPerStep: +(taps / steps).toFixed(2), minHcm: +(Math.min(...H) * 100).toFixed(1), maxHcm: +(Math.max(...H) * 100).toFixed(1), groundPct: Math.round(H.filter(h => h < 0.025).length / H.length * 100), tapSlideCmPerFrame: +(slide * 100).toFixed(1), tipMoveMaxCmPerFrame: +(jump * 100).toFixed(1), ...(window.__TR ? { trace: TL.slice(0, 60) } : {}) };
}, 0);
console.log(JSON.stringify(res));
if (process.env.SHOT) {   // SHOT=1：横から、突く前・突いた瞬間・持ち上げたところを撮る
  await page.setViewportSize({ width: 240, height: 300 });
  await page.evaluate(() => { const g = window.__game.game, mk = g.monk; window.__up = g.update.bind(g); g.update = () => {}; g.updateCamera = () => {};
    window.__run = { moveX: 0, moveY: 0.5, lookX: 0, lookY: 0, usingTouch: false, held: {}, pressed: {} };
    window.__step = (n, until) => { for (let i = 0; i < n; i++) { g.mode = 'explore'; window.__up(1 / 60, window.__run); if (until && until()) break; } const b = mk.pos, c = g.stage.camera; c.position.set(b.x + (window.__STAIRS ? 3.4 : -3.4), b.y + 1.1, b.z + 0.4); c.lookAt(b.x, b.y + 0.8, b.z + 0.4); c.fov = 40; c.updateProjectionMatrix(); };
    window.__step(200, () => g.staffTap > 0.95); window.__step(0); });
  let k = 0; for (const n of (process.env.STAIRS ? [0, 4, 4, 4, 4, 4, 4] : [0, 8, 8])) { await page.evaluate(n => window.__step(n), n); await page.waitForTimeout(350); writeFileSync(`.shots/_s${k++}.png`, await page.screenshot()); }
}
if (errs.length) console.log('ERR', errs);
await browser.close();
