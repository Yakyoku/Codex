// 群衆と個性の測定：章の尊格たちを待つ状態で60秒動かし、胸の上下（呼吸）と腰の横の動き（重心移し）を記録して、
// 尊格どうしの動きがどれだけそろっているか（相関）と、呼吸の周期を出す。使い方: node tools/crowd.mjs [ch] [out.json]
import { createRequire } from 'node:module';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright/index.js');
const ch = process.argv[2] ?? '2', out = process.argv[3] ?? `.shots/crowd-${ch}.json`;
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.bin': 'application/octet-stream', '.woff2': 'font/woff2' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.route('http://game.local/**', route => {
  let p = new URL(route.request().url()).pathname; if (p.endsWith('/')) p += 'index.html';
  const f = join(root, p);
  if (!existsSync(f)) return route.fulfill({ status: 404, body: 'nf' });
  route.fulfill({ status: 200, contentType: types[extname(f)] || 'application/octet-stream', body: readFileSync(f) });
});
await page.goto(`http://game.local/${ch === '0' ? '?auto=court' : `?ch=${ch}&auto=begin`}&ui=0`);
await page.waitForFunction(() => window.__game && window.__game.game.nio && window.__game.game.nio.length > 0, null, { timeout: 120000 });
await page.waitForTimeout(2000);
const res = await page.evaluate(() => {
  const g = window.__game.game, hs = g.nio.map(d => d.h), V = hs[0].pos.constructor, v = new V(), r = new V();
  const rows = hs.map(() => []);
  for (let i = 0; i < 3600; i++) hs.forEach((h, k) => {
    h.fidget = 1; h.vel.set(0, 0, 0); h.update(1 / 60); h.root.updateMatrixWorld(true);
    h.boneWorld('head', v); h.boneWorld('hips', r);
    const c = Math.cos(h.yaw), s = Math.sin(h.yaw), dx = r.x - h.pos.x, dz = r.z - h.pos.z;
    rows[k].push([(v.y - r.y) / h.scale, (dx * c - dz * s) / h.scale]);
  });
  return { n: hs.length, kinds: hs.map(h => h.kind ?? '?'), rows };
});
writeFileSync(out, JSON.stringify({ errs, ...res }));
console.log('errs', errs.length, res.n, res.kinds.join(','));
await browser.close();
