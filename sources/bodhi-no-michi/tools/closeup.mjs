// 骨に寄って撮る：node tools/closeup.mjs <query> <actor:monk|nio0> <bone> <距離> <out.png> [横から=side]
// SET='{"mood":"stern"}' で、その値に固定して撮る。PS=pray で蓮の状態を固定
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright/index.js');
const [q, actor, bone, dist, out, view] = process.argv.slice(2);
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
await page.route('http://game.local/**', route => { let p = new URL(route.request().url()).pathname; if (p.endsWith('/')) p += 'index.html'; const f = join(root, p); if (!existsSync(f)) return route.fulfill({ status: 404, body: 'nf' }); route.fulfill({ status: 200, contentType: types[extname(f)] || 'application/octet-stream', body: readFileSync(f) }); });
if (process.env.PS) await page.addInitScript(v => { window.__ps = v; }, process.env.PS);   // PS=pray などで蓮の状態を固定
await page.goto('http://game.local/' + q);
await page.waitForFunction(() => window.__game && window.__game.game.monk && window.__game.game.nio, null, { timeout: 120000 });
await page.waitForTimeout(+(process.env.WAIT ?? 6000));
await page.evaluate(([actor, bone, dist, view, set, up]) => {
  const g = window.__game.game, h = actor === 'monk' ? g.monk : g.nio[+actor.slice(3)].h, cam = g.stage.camera;
  for (const [k, v] of Object.entries(set)) Object.defineProperty(h, k, { configurable: true, get: () => v, set() {} });
  if (window.__ps) { g.cine = null; g.mode = 'explore'; Object.defineProperty(g, 'ps', { configurable: true, get: () => window.__ps, set() {} }); }
  g.updateCamera = () => {};
  const tick = () => {
    const p = h.rig.b(bone).getWorldPosition(new cam.position.constructor());
    const a = h.yaw + (view === 'side' ? Math.PI / 2 : 0);
    p.y += up * h.scale; cam.position.set(p.x + Math.sin(a) * dist * h.scale, p.y + 0.02 * h.scale, p.z + Math.cos(a) * dist * h.scale); cam.lookAt(p); cam.fov = 35; cam.updateProjectionMatrix();
    requestAnimationFrame(tick);
  }; tick();
}, [actor, bone, +dist, view, JSON.parse(process.env.SET ?? '{}'), +(process.env.UP ?? 0)]);
await page.waitForTimeout(800);
await page.screenshot({ path: out });
await browser.close();
