// 気持ちを体で見せる：仁王の表情ごとに、肩の高さ・頭の傾きを測り、遊ぶときのカメラの距離で全身を撮る（SHOT=1）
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
await page.setViewportSize({ width: 640, height: 360 }); await page.addStyleTag({ content: 'body > *:not(canvas) { display: none !important; }' });
await page.evaluate(() => {
  const g = window.__game.game, mk = g.monk, keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'], up = g.update.bind(g);
  const inp = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) };
  const d = g.nio[0], h = d.h, V = mk.pos.constructor; let force = 'calm', m = 'calm';
  Object.defineProperty(h, 'mood', { get: () => force || m, set: v => { m = v; } });
  window.__mood = (k) => { force = k; for (let i = 0; i < 60; i++) { g.cine = null; g.mode = 'trial'; for (const x of g.nio) { x.active = x === d; x.st = 'approach'; x.cool = 99; } h.pos.set(mk.pos.x, 0, mk.pos.z - 5); h.vel.set(0, 0, 0); up(1 / 30, inp); }
    const a = new V(), b = new V(), hd = new V(), ch = new V(); h.boneWorld('armL', a); h.boneWorld('armR', b); h.boneWorld('head', hd); h.boneWorld('chest', ch);
    return { k, shL: +(a.y * 100).toFixed(1), shR: +(b.y * 100).toFixed(1), headFwd: +((hd.z - ch.z) * 100).toFixed(1), headY: +(hd.y * 100).toFixed(1), sg: h.clavSgn, eff: (() => { const c = h.rig.bones.clavR, ar = h.rig.bones.armR; h.root.updateMatrixWorld(true); const y0 = new V().setFromMatrixPosition(ar.matrixWorld).y; c.rotateZ(0.2); h.root.updateMatrixWorld(true); const y1 = new V().setFromMatrixPosition(ar.matrixWorld).y; c.rotateZ(-0.2); const cl = h.rig.bones.clavL, al = h.rig.bones.armL; const z0 = new V().setFromMatrixPosition(al.matrixWorld).y; cl.rotateZ(0.2); h.root.updateMatrixWorld(true); const z1 = new V().setFromMatrixPosition(al.matrixWorld).y; cl.rotateZ(-0.2); h.root.updateMatrixWorld(true); return [+((y1 - y0) * 100).toFixed(2), +((z1 - z0) * 100).toFixed(2)]; })() }; };
  mk.place(0, 4, Math.PI);
});
for (const k of (process.env.MOODS || 'calm,sad,surprise,stern,smile').split(',')) { console.log(JSON.stringify(await page.evaluate(k => window.__mood(k), k))); if (process.env.SHOT) { await page.waitForTimeout(400); writeFileSync(`.shots/_mb_${k}.png`, await page.screenshot()); } }
if (errs.length) console.log('ERR', errs);
await browser.close();
