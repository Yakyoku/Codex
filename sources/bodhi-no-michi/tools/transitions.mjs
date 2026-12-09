import { createRequire } from 'node:module';
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright/index.js');
const out = process.argv[2] ?? '.shots/objects.json';
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.bin': 'application/octet-stream', '.woff2': 'font/woff2' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
const errs = [];
page.on('pageerror', e => errs.push(e.message));
await page.route('http://game.local/**', route => {
  let p = new URL(route.request().url()).pathname; if (p.endsWith('/')) p += 'index.html';
  const f = join(root, p);
  if (!existsSync(f)) return route.fulfill({ status: 404, body: 'nf' });
  route.fulfill({ status: 200, contentType: types[extname(f)] || 'application/octet-stream', body: readFileSync(f) });
});
if (process.env.STAIRS) await page.addInitScript(() => { window.__stairs = 1; });   // STAIRS=1：地蔵の前の石段で測る
await page.goto('http://game.local/?auto=jizo&ui=0');
await page.waitForFunction(() => window.__game && window.__game.game.monk && window.__game.game.mode, null, { timeout: 120000 });
await page.waitForTimeout(2000);
await page.waitForTimeout(2000);
// 動きのつなぎ：すべての動き（歩く・走る・止まる・打つ・大技・受け・躱し・息・祈り・坐る・やられ）を順に切り替え、
// 体の中心から見た手・頭・足の骨が 1/60 秒で動いた量を毎フレーム記録し、急な飛び（前後のコマの3倍以上かつ6cm以上）を数える
const res = await page.evaluate(() => {
  const g = window.__game.game, mk = g.monk, V = mk.pos.constructor, v = new V();
  const keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'];
  const inp = (mx = 0, my = 0, pr = {}, hd = {}) => ({ moveX: mx, moveY: my, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, !!hd[k]])), pressed: Object.fromEntries(keys.map(k => [k, !!pr[k]])) });
  g.cine = null; g.mode = 'explore'; g.ps = 'free';
  // 段差の影響を除くため、前へ 12m ほど平らな所で測る（段の上り下りは tools/stairs.mjs で別に測る）
  let best = null;
  for (let z = mk.pos.z - 25; z < mk.pos.z + 25; z += 0.5) { let lo = 9, hi = -9; for (let dz = -12; dz <= 1; dz += 0.25) for (let dx = -1.5; dx <= 1.5; dx += 0.5) { const y = mk.groundY(mk.pos.x + dx, z + dz); lo = Math.min(lo, y); hi = Math.max(hi, y); } if (!best || hi - lo < best[0]) best = [hi - lo, z]; }
  if (!window.__stairs) mk.place(mk.pos.x, best[1], Math.PI); for (let i = 0; i < 30; i++) { g.mode = 'explore'; g.update(1 / 60, inp()); }
  const B = ['handL', 'handR', 'head', 'footL', 'footR', 'chest'];
  const local = () => { mk.root.updateMatrixWorld(true); return B.map(n => { mk.boneWorld(n, v); return [v.x - mk.pos.x, v.y - mk.pos.y, v.z - mk.pos.z]; }); };
  const plan = [];
  const add = (label, n, f) => plan.push([label, n, f]);
  add('立つ', 60, () => inp()); add('歩く', 60, () => inp(0, 0.4)); add('走る', 60, () => inp(0, 1)); add('急に止まる', 40, () => inp());
  add('打つ', 50, i => inp(0, 0, { light: i === 0 })); add('大技', 80, i => inp(0, 0, { heavy: i === 0 })); add('受け', 40, i => inp(0, 0, { guard: i === 0 }, { guard: i < 25 }));
  add('躱す', 50, i => inp(0, 0, { dodge: i === 0 })); add('走りながら打つ', 50, i => inp(0, 1, { light: i === 10 })); add('息', 90, i => inp(0, 0, { breathe: i === 0 }, { breathe: i < 80 }));
  add('歩きながら躱す', 50, i => inp(0.4, 0.4, { dodge: i === 10 }));
  const rows = []; let prev = local(), label = '';
  for (const [lb, n, f] of plan) {
    for (let i = 0; i < n; i++) {
      g.mode = 'explore'; g.update(1 / 60, f(i)); const cur = local();
      rows.push([lb, i, ...cur.map((c, k) => Math.hypot(c[0] - prev[k][0], c[1] - prev[k][1], c[2] - prev[k][2]))]); prev = cur;
    }
  }
  // 祈り・坐る・やられは状態を直に入れる
  for (const [lb, set, n] of [['祈り', () => { g.ps = 'pray'; g.pt = 0; }, 90], ['祈りから立つ', () => { g.ps = 'free'; }, 60], ['やられ', () => { const d = g.nio[0]; d.h.pos.set(mk.pos.x, mk.pos.y, mk.pos.z - 4); d.move = 'smash'; d.big = true; g.struckBy(d); }, 70]]) {
    set(); for (let i = 0; i < n; i++) { g.mode = 'explore'; if (lb === '祈り') g.ps = 'pray'; g.update(1 / 60, inp()); const cur = local(); rows.push([lb, i, ...cur.map((c, k) => Math.hypot(c[0] - prev[k][0], c[1] - prev[k][1], c[2] - prev[k][2]))]); prev = cur; }
  }
  return { B, rows, flat: best };
});
const jumps = []; const R = res.rows;
for (let i = 2; i < R.length - 2; i++) for (let k = 0; k < res.B.length; k++) {
  const d = R[i][k + 2], around = Math.max(R[i - 2][k + 2], R[i - 1][k + 2], R[i + 1][k + 2], R[i + 2][k + 2]);
  if (d > 0.06 && d > 3 * around) jumps.push({ at: R[i][0], f: R[i][1], bone: res.B[k], cm: +(d * 100).toFixed(1), aroundCm: +(around * 100).toFixed(1) });
}
const maxBy = {}; for (const r of R) for (let k = 0; k < res.B.length; k++) maxBy[res.B[k]] = Math.max(maxBy[res.B[k]] ?? 0, r[k + 2]);
console.log(JSON.stringify({ flat: res.flat, frames: R.length, jumps, maxCmPerFrame: Object.fromEntries(Object.entries(maxBy).map(([k, v]) => [k, +(v * 100).toFixed(1)])) }));
writeFileSync('.shots/transitions.json', JSON.stringify(res));
if (errs.length) console.log('ERR', errs);
await browser.close();
