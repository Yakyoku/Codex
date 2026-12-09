// 「動き」の測定：ゲームの更新を 1/60 秒刻みで直接まわし、足・手・頭・向き・速さを毎フレーム記録して数値にする。
// サーバーは立てない（通信の横取りでビルド結果を配る）。使い方: node tools/motion.mjs [out.json]
import { createRequire } from 'node:module';
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright/index.js');
const out = process.argv[2] ?? '.shots/motion.json';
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
if (process.env.TURNSIGN) await page.addInitScript(v => { window.__turnSign = v; }, +process.env.TURNSIGN);
await page.goto('http://game.local/?auto=court&ui=0');
await page.waitForFunction(() => window.__game && window.__game.game.monk && window.__game.game.mode, null, { timeout: 120000 });
await page.waitForTimeout(3000);

const res = await page.evaluate(() => {
  const g = window.__game.game, mk = g.monk, V = mk.pos.constructor;
  const keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'];
  const inp = (mx = 0, my = 0, press = {}) => ({ moveX: mx, moveY: my, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, !!press[k + 'H']])), pressed: Object.fromEntries(keys.map(k => [k, !!press[k]])) });
  const dt = 1 / 60, v = new V();
  const W = n => { mk.boneWorld(n, v); return [v.x, v.y, v.z]; };
  g.mode = 'explore'; g.ps = 'free'; g.camYaw = 0;
  const rec = (frames, fn) => {
    const L = [];
    for (let i = 0; i < frames; i++) {
      const steps = []; const prev = mk.onStep; mk.onStep = s => { steps.push(s); prev?.(s); };
      g.mode = 'explore'; g.update(dt, fn(i)); mk.root.updateMatrixWorld(true);
      mk.onStep = prev;
      L.push({ i, t: i * dt, pos: [mk.pos.x, mk.pos.y, mk.pos.z], vel: [mk.vel.x, mk.vel.z], yaw: mk.yaw, fL: W('footL'), fR: W('footR'), stepL: mk.feet[0].stepping, stepR: mk.feet[1].stepping, hL: W('handL'), hR: W('handR'), head: W('head'), hips: W('hips'), steps, lift: mk.lift, pL: mk.feet[0].pitch, pR: mk.feet[1].pitch, roll: (() => { const a = W('head'), b = W('hips'), c = Math.cos(mk.yaw), s2 = Math.sin(mk.yaw); return Math.atan2((a[0] - b[0]) * c - (a[2] - b[2]) * s2, a[1] - b[1]); })(), headYaw: (() => { const e = mk.rig.b('head').matrixWorld.elements; return Math.atan2(e[8], e[10]) - mk.yaw; })() });
    }
    return L;
  };
  const place = () => { g.mode = 'explore'; mk.place(0, 6, Math.PI); mk.vel.set(0, 0, 0); g.ps = 'free'; g.pt = 0; g.camYaw = 0; for (let i = 0; i < 60; i++) { g.mode = 'explore'; g.update(dt, inp()); } };
  const out = {};
  place(); out.idle = rec(60 * 20, () => inp());
  place(); out.walk = rec(60 * 5, i => inp(0, i < 240 ? 0.4 : 0));
  place(); out.run = rec(60 * 5, i => inp(0, i < 210 ? 1 : 0));
  place(); out.turn = rec(60 * 4, i => inp(i < 90 ? 0 : i < 150 ? 1 : 0, i < 90 ? 1 : i < 150 ? 0 : -1));
  place(); out.circle = rec(60 * 8, i => { const a = (i < 240 ? 1 : -1) * Math.min(i, 240) / 60 * 1.2 + (i >= 240 ? 2 * 240 / 60 * 1.2 : 0) * 0; const t = i / 60, w = i < 240 ? 1.2 : -1.2, ang = i < 240 ? t * 1.2 : 4.8 - (t - 4) * 1.2; return inp(Math.sin(ang), Math.cos(ang)); });
  place(); out.dodge = rec(60 * 2, i => inp(0, 0, { dodge: i === 10 }));
  // やられ：技ごと・向きごと（尊格を正面または右に置いて、当たったことにする）
  const d0 = g.nio[0], keep = { pos: d0.h.pos.clone(), move: d0.move, big: d0.big };
  const chestAng = () => { const e = mk.rig.b('chest').matrixWorld.elements; const up = [e[4], e[5], e[6]]; const c = Math.cos(mk.yaw), s2 = Math.sin(mk.yaw); return { pitch: Math.atan2(up[0] * s2 + up[2] * c, up[1]), roll: Math.atan2(up[0] * c - up[2] * s2, up[1]) }; };
  out.hurt = {};
  for (const [name, move, big, side] of [['palm', 'palm', false, 0], ['smash', 'smash', true, 0], ['sweepR', 'sweep', false, 1], ['stomp', 'stomp', false, 0], ['palmBack', 'palm', false, 2]]) {
    place();
    const a = mk.yaw + (side === 1 ? Math.PI / 2 : side === 2 ? Math.PI : 0) * -1;
    d0.h.pos.set(mk.pos.x + Math.sin(mk.yaw + (side === 1 ? -Math.PI / 2 : side === 2 ? Math.PI : 0)) * 4, mk.pos.y, mk.pos.z + Math.cos(mk.yaw + (side === 1 ? -Math.PI / 2 : side === 2 ? Math.PI : 0)) * 4);
    d0.move = move; d0.big = big; g.struckBy(d0);
    const L = []; for (let i = 0; i < 70; i++) { g.mode = 'explore'; g.update(dt, inp()); mk.root.updateMatrixWorld(true); const ca = chestAng(); L.push({ hipY: W('hips')[1] - mk.pos.y - mk.lift, lift: mk.lift, pitch: ca.pitch, roll: ca.roll, ps: g.ps }); }
    out.hurt[name] = L; void a;
  }
  d0.h.pos.copy(keep.pos); d0.move = keep.move; d0.big = keep.big;
  out.dbg = { mode: g.mode, ps: g.ps, tut: g.tut, cine: g.cineWalk, botDir: !!g.botDir, bot: g.bot };
  out.heights = { monkHead: W('head')[1] - mk.pos.y, monkScale: mk.scale, stride: mk.stride, stepTime: mk.stepTime };
  return out;
});
mkdirSync('.shots', { recursive: true });
writeFileSync(out, JSON.stringify(res));
console.log('saved', out, errs.length ? 'ERR ' + errs.join(' | ') : '');
await browser.close();
