// 遊ぶときのカメラで、尊格と蓮の顔が画面上で何ピクセルに写るかを測る（1280x720）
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
await page.goto('http://game.local/?auto=court&ui=0');
await page.waitForFunction(() => window.__game && window.__game.game && window.__game.game.monk, null, { timeout: 120000 }); await page.waitForTimeout(1500);
await page.setViewportSize({ width: 1280, height: 720 });
const res = await page.evaluate(() => {
  const g = window.__game.game, mk = g.monk, keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'], up = g.update.bind(g);
  const inp = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) };
  const V = mk.pos.constructor, c = g.stage.camera, out = {};
  const px = (h, eyeH) => { const a = new V(), b = new V(); h.boneWorld('head', a); b.copy(a); b.y += 0.22 * h.scale; a.project(c); b.project(c); return +(Math.abs(b.y - a.y) * 360).toFixed(1); };
  for (const [name, dist] of [['near', 3.5], ['mid', 6], ['far', 9]]) {
    g.cine = null; g.mode = 'trial'; const d = g.nio[0]; for (const x of g.nio) { x.active = x === d; x.st = 'approach'; x.cool = 99; }
    mk.place(d.h.pos.x, d.h.pos.z + dist, Math.PI);
    for (let i = 0; i < 90; i++) { g.cine = null; g.mode = 'trial'; for (const x of g.nio) x.cool = 99; d.h.pos.z = mk.pos.z - dist; d.h.pos.x = mk.pos.x; up(1 / 30, inp); }
    out[name] = { deityFacePx: px(d.h), monkFacePx: px(mk), camDist: +c.position.distanceTo(d.h.pos).toFixed(1) };
  }
  return out;
});
console.log(JSON.stringify(res));
if (errs.length) console.log('ERR', errs);
await browser.close();
