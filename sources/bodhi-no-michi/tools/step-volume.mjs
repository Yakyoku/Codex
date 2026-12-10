// 足音の強さ：歩き（入力0.3/0.5）と走り（1）で、足音の音量と高さがどう変わるかを数える（錫杖の石突きの音は除く）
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
const res = await page.evaluate(() => {
  const g = window.__game.game, mk = g.monk, keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'];
  const inp = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) };
  const log = []; const orig = g.audio.sfx.bind(g.audio); g.audio.sfx = (n, o) => { if (n === 'step' && o.pitch < 1.5) log.push(o); return orig(n, o); };
  g.cine = null; g.mode = 'explore'; g.ps = 'free'; const out = {};
  for (const m of [0.3, 0.5, 1]) {
    mk.place(-6, -13, 0); mk.vel.set(0, 0, 0); g.camYaw = Math.PI; g.vrYaw = Math.PI;
    for (let i = 0; i < 30; i++) { g.mode = 'explore'; g.update(1 / 60, inp); }
    log.length = 0; const run = { ...inp, moveY: m };
    for (let i = 0; i < 150; i++) { g.mode = 'explore'; g.update(1 / 60, run); }
    const st = log.slice(2), avg = k => +(st.reduce((s, o) => s + o[k], 0) / (st.length || 1)).toFixed(2);
    out[m] = { steps: st.length, gain: avg('gain'), pitch: avg('pitch') };
  }
  return out;
});
console.log(JSON.stringify(res));
if (errs.length) console.log('ERR', errs);
await browser.close();
