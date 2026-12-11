// 二尊の目のやりとり：相方が溜めに入る／返しを受けると、もう一方が相方の顔を見るかを測って撮る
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
await page.setViewportSize({ width: 360, height: 240 }); await page.addStyleTag({ content: 'body > *:not(canvas) { display: none !important; }' });
const res = await page.evaluate(async () => {
  const g = window.__game.game, mk = g.monk, keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'], up = g.update.bind(g);
  const inp = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) };
  g.updateCamera = () => {}; g.cine = null; g.mode = 'trial'; g.phase = 3;
  const [a, u] = g.nio; for (const x of g.nio) { x.active = true; x.st = 'approach'; x.cool = 99; x.t = 0; }
  a.h.pos.set(-2.6, 0, -4); u.h.pos.set(2.6, 0, -4); a.h.yaw = 0; u.h.yaw = 0; mk.place(0, 2, Math.PI);
  const V = g.monk.pos.constructor, hu = new V(), ha = new V(), hm = new V(), f = new V();
  const aim = () => { u.h.boneWorld('head', hu); a.h.boneWorld('head', ha); mk.boneWorld('head', hm); f.set(0, 0, 1).applyQuaternion(u.h.rig.bones.head.getWorldQuaternion(new hu.constructor().constructor === V ? new (window.THREE_Q || u.h.rig.bones.head.quaternion.constructor)() : null));
    const ang = t => Math.round(Math.acos(Math.max(-1, Math.min(1, f.dot(t.clone().sub(hu).setY(0).normalize().setY(0)) / Math.hypot(f.x, f.z)))) * 57.3);
    return [ang(ha), ang(hm)]; };
  const step = (n, fn) => { for (let i = 0; i < n; i++) { g.cine = null; g.mode = 'trial'; for (const x of g.nio) { x.cool = 99; x.h.vel?.set?.(0, 0, 0); } if (fn) fn(); up(1 / 30, inp); } };
  const out = {};
  step(60, () => { a.st = 'approach'; u.st = 'approach'; }); out.before = [aim(), window.__peer];
  a.st = 'windup'; a.t = 0; a.move = 'smash';
  const tl = []; for (let k = 0; k < 8; k++) { step(4, () => { a.st = 'windup'; a.t = 0.1; u.st = 'approach'; }); tl.push([+(k * 4 / 30).toFixed(2), aim(), window.__peer[1]]); }
  out.windup = tl;
  step(30, () => { a.st = 'approach'; u.st = 'approach'; }); out.after = [aim(), window.__peer];
  window.__snap0 = 1; a.st = 'receive'; a.t = -1; const tl2 = []; for (let k = 0; k < 10; k++) { step(4, () => { a.st = 'receive'; a.t = -1; u.st = 'approach'; }); tl2.push([+(k * 4 / 30).toFixed(2), aim(), window.__peer[1]]); }
  out.receive = tl2;
  window.__snap = (n) => { u.peerT = n > 1 ? 1.1 : 0; step(n, () => { a.st = 'receive'; a.t = -1; u.st = 'approach'; }); const c = g.stage.camera; c.position.set(0.3, 3.2, 4.5); c.lookAt(0, 2.6, -4); c.fov = 55; c.updateProjectionMatrix(); };
  return out;
});
console.log(JSON.stringify(res));
if (process.env.SHOT) { const { writeFileSync: wf } = await import('node:fs'); for (const [k, n] of [[0, 1], [1, 24]]) { await page.evaluate(n => window.__snap(n), n); await page.waitForTimeout(400); wf(`.shots/_peer${k}.png`, await page.screenshot()); } }
if (errs.length) console.log('ERR', errs);
await browser.close();
