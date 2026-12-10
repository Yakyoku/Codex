// 走りの弾み：全速で走らせ、両足が浮いているコマと着いているコマで腰の高さを比べる（走りは着いた足の上で沈み、浮いている間に高い）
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
const res = await page.evaluate(() => {
  const g = window.__game.game, mk = g.monk, V = mk.pos.constructor, v = new V(), keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'];
  const inp = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) };
  const out = {};
  for (const my of [0.4, 1]) {
    g.cine = null; g.mode = 'explore'; g.ps = 'free'; mk.place(-4, -12, 0); g.camYaw = Math.PI; g.vrYaw = Math.PI;
    for (let i = 0; i < 30; i++) { g.mode = 'explore'; g.cine = null; g.update(1 / 60, inp); }
    const fl = [], st = [], all = []; window.__fl = []; let mid = [];
    for (let i = 0; i < 200; i++) { g.mode = 'explore'; g.cine = null; g.update(1 / 60, { ...inp, moveY: my }); mk.root.updateMatrixWorld(true);
      if (i < 70) continue; mk.boneWorld('hips', v); const y = v.y - mk.pos.y; all.push(y);
      const flight = mk.feet[0].stepping && mk.feet[1].stepping; (flight ? fl : st).push(y); (window.__fl ??= []).push(flight ? 1 : 0);
      // 着いた足が体の真下に来たとき（踏みしめの中ほど）
      const sf = mk.feet.find(f => !f.stepping); if (sf) { const d = (sf.pos.x - mk.pos.x) * Math.sin(mk.yaw) + (sf.pos.z - mk.pos.z) * Math.cos(mk.yaw); if (Math.abs(d) < 0.06) mid.push(y); } }
    const m = a => a.length ? +(a.reduce((x, y) => x + y, 0) / a.length * 100).toFixed(1) : null;
    out[my] = { trace: my === 1 ? all.slice(0, 90).map((y, i) => [+(y * 100).toFixed(2), window.__fl[i]]) : undefined, speed: +Math.hypot(mk.vel.x, mk.vel.z).toFixed(2), flightPct: +(fl.length / all.length * 100).toFixed(0), hipFlightCm: m(fl), hipStanceCm: m(st), hipMidStanceCm: m(mid), rangeCm: +((Math.max(...all) - Math.min(...all)) * 100).toFixed(1) };
  }
  return out;
});
if (process.env.TRACE) (await import('node:fs')).writeFileSync(process.env.TRACE, JSON.stringify(res[1].trace)); for (const k in res) delete res[k].trace; console.log(JSON.stringify(res));
if (errs.length) console.log('ERR', errs);
await browser.close();
