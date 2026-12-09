// 行き当たりの測定：蓮を前庭の境と尊格へ向けて3秒押し続け、その間に進んだ距離・踏んだ歩数（その場の足踏み）・左手の高さ・体の引き・見上げを出す。
// 使い方: node tools/contact.mjs [out.json]
import { createRequire } from 'node:module';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright/index.js');
const out = process.argv[2] ?? '.shots/contact.json';
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: process.env.SHOT ? { width: 480, height: 360 } : { width: 320, height: 180 }, deviceScaleFactor: process.env.SHOT ? 3 : 1 });
const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.text().startsWith('d ')) console.log(m.text()); });
await page.route('http://game.local/**', route => { let p = new URL(route.request().url()).pathname; if (p.endsWith('/')) p += 'index.html'; const f = join(root, p); if (!existsSync(f)) return route.fulfill({ status: 404, body: 'nf' }); route.fulfill({ status: 200, contentType: types[extname(f)] || 'application/octet-stream', body: readFileSync(f) }); });
await page.goto('http://game.local/?auto=court&ui=0');
await page.waitForFunction(() => window.__game && window.__game.game.monk && window.__game.game.nio, null, { timeout: 120000 });
if (process.env.SHOT) await page.addInitScript(v => { window.__shot = v; }, process.env.SHOT);
await page.waitForTimeout(3000);
const res = await page.evaluate(() => {
  const g = window.__game.game, mk = g.monk, V = mk.pos.constructor, v = new V(), w = new V();
  const keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'];
  const R = {};
  for (const [nm, setup] of [['wall', () => { mk.place(-13.6, 0, -Math.PI / 2); }], ['deity', () => { const d = g.nio[0].h; window.__dp = new V(0, 0, -4); d.pos.copy(window.__dp); mk.place(2.6, -4, -Math.PI / 2); window.__bd = new V(-1, 0, 0); }]]) {
    g.mode = 'explore'; setup(); mk.vel.set(0, 0, 0); g.ps = 'free'; g.landT = 9;
    // 押す向き：蓮の向き（カメラの向きを蓮の向きに合わせ、前へ倒す）
    for (let i = 0; i < 30; i++) { if (window.__dp) g.nio[0].h.pos.copy(window.__dp); g.mode = 'explore'; g.camYaw = window.__cy ?? mk.yaw + Math.PI; g.update(1 / 60, { moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) }); }
    const p0 = mk.pos.clone(); let steps = 0, maxHand = -9, lean = 0, look = 0; const prev = mk.onStep; mk.onStep = s => { steps++; prev?.(s); };
    mk.root.updateMatrixWorld(true); mk.boneWorld('handL', w); const h0 = w.y - mk.pos.y;
    const cy = window.__cy ?? mk.yaw + Math.PI; window.__cy = undefined; const yaw0 = mk.yaw; let moved1 = 0; mk.boneWorld('head', v); mk.boneWorld('hips', w); const lean0 = (v.x - w.x) * Math.sin(mk.yaw) + (v.z - w.z) * Math.cos(mk.yaw);
    for (let i = 0; i < 180; i++) {
      g.mode = 'explore'; g.camYaw = cy; g.botDir = window.__bd ?? null; if (window.__dp) g.nio[0].h.pos.copy(window.__dp);
      g.update(1 / 60, { moveX: 0, moveY: 1, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) });
      mk.root.updateMatrixWorld(true);
      if (nm === 'deity' && i % 30 === 0) console.log('d', i, mk.pos.x.toFixed(2), mk.pos.z.toFixed(2), g.nio.map(o => o.h.pos.x.toFixed(1) + ',' + o.h.pos.z.toFixed(1)).join(' '));
      if (i === 60) { moved1 = mk.pos.distanceTo(p0); steps = 0; }
      mk.boneWorld('handL', w); maxHand = Math.max(maxHand, w.y - mk.pos.y);
      mk.boneWorld('head', v); mk.boneWorld('hips', w);
      if (i > 60) lean = Math.min(lean, ((v.x - w.x) * Math.sin(mk.yaw) + (v.z - w.z) * Math.cos(mk.yaw)) - lean0);
      look = Math.max(look, mk.look ? 1 : 0);
    }
    if (nm === window.__shot) { const cam = g.stage.camera; g.updateCamera = () => {}; g.update = () => {}; const p = mk.pos.clone(), yw = mk.yaw;
      const tick = () => { cam.position.set(p.x + Math.cos(yw) * 3.2 + Math.sin(yw) * 0.8, p.y + 1.6, p.z - Math.sin(yw) * 3.2 + Math.cos(yw) * 0.8); cam.lookAt(p.x + Math.sin(yw) * 0.6, p.y + 1.2, p.z + Math.cos(yw) * 0.6); cam.fov = 45; cam.updateProjectionMatrix(); requestAnimationFrame(tick); }; tick(); return { shot: true, R }; }
    mk.onStep = prev; g.botDir = null; window.__bd = undefined; window.__dp = undefined;
    R[nm] = { movedFirst1s: +moved1.toFixed(2), movedTotal: +mk.pos.distanceTo(p0).toFixed(2), stepsAfterBlocked2s: steps, handRaiseCm: +((maxHand - h0) * 100).toFixed(1), headBehindHipsCm: +(lean * 100).toFixed(1), looksUp: !!look, contact: +(g.contact ?? 0).toFixed(2) };
  }
  return R;
});
if (process.env.SHOT) { await page.waitForTimeout(900); await page.screenshot({ path: `.shots/contact-${process.env.SHOT}.png` }); }
writeFileSync(out, JSON.stringify({ errs, res }));
console.log(JSON.stringify(res), errs.length);
await browser.close();
