// 足首の確かめ：(1) 石段を上り下りして、着いた足のつま先とかかとの下の高さの差（段の縁にかかっていないか）を数える (2) 仁王を歩かせ、着地の足の傾き（かかと着地）と離れる瞬間の傾き（つま先の蹴り）を測る
// SHOT=1：石段を上る僧と、歩く仁王を横から撮る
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
await page.waitForFunction(() => window.__game && window.__game.game.nio && window.__game.game.nio.length > 0, null, { timeout: 120000 }); await page.waitForTimeout(1500);
const res = await page.evaluate(mv => {
  const pathXz = z => (z > 17 ? Math.sin((z - 17) * 0.07) * 3.2 : 0);
  const g = window.__game.game, mk = g.monk, V = mk.pos.constructor, v = new V(), keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'];
  const inp = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) };
  g.cine = null; g.mode = 'explore'; g.ps = 'free';
  const Q = mk.root.quaternion.constructor, wq = new Q(), fw = new V();
  const sole = (h, k) => { h.rig.b(k ? 'footR' : 'footL').getWorldQuaternion(wq); fw.set(0, 0, 1).applyQuaternion(wq); return Math.atan2(fw.y, Math.hypot(fw.x, fw.z)) * 57.3; };
  const out = {};
  // (1) 石段：遊びの中と同じ操作で上り（+z）、下り（-z）
  for (const [nm, z0, cy] of [['up', 16, Math.PI], ['down', 34, 0]]) {
    mk.place(pathXz(z0), z0, cy === Math.PI ? 0 : Math.PI); mk.vel.set(0, 0, 0); g.camYaw = cy; g.vrYaw = cy;
    for (let i = 0; i < 30; i++) { g.mode = 'explore'; g.update(1 / 60, inp); }
    let n = 0, over = 0, maxD = 0, steps = 0, lean = [], va = new V(), vb = new V(); const prevS = mk.onStep; mk.onStep = s => { steps++; prevS?.(s); };
    for (let i = 0; i < 480; i++) { g.mode = 'explore'; g.update(1 / 60, { ...inp, moveY: 0.6 }); if (i === 300) window.__spd = Math.hypot(mk.vel.x, mk.vel.z); mk.root.updateMatrixWorld(true);
      if (i > 90 && i < 400) { mk.boneWorld('hips', va); mk.boneWorld('head', vb); const sp = Math.hypot(mk.vel.x, mk.vel.z) || 1; lean.push(Math.atan2(((vb.x - va.x) * mk.vel.x + (vb.z - va.z) * mk.vel.z) / sp, vb.y - va.y) * 57.3); }
      mk.feet.forEach(f => { if (f.stepping || f.planted < 0.05) return; const s = Math.sin(f.yw), c = Math.cos(f.yw);
        const d = Math.abs(mk.groundY(f.pos.x + s * 0.14, f.pos.z + c * 0.14) - mk.groundY(f.pos.x - s * 0.08, f.pos.z - c * 0.08)); n++; if (d > 0.05) over++; maxD = Math.max(maxD, d); }); }
    mk.onStep = prevS;
    out[nm] = { speedMs: +window.__spd.toFixed(2), steps, rise: +(mk.pos.y).toFixed(2), plantedFrames: n, overEdgePct: +(over / n * 100).toFixed(1), maxDiffCm: +(maxD * 100).toFixed(1), trunkLeanDeg: +(lean.reduce((a, b) => a + b, 0) / lean.length).toFixed(1) };
  }
  // (2) 仁王の足の転がり（骨組みを直に歩かせる）
  const d = g.nio?.[0]?.h;
  if (d) { const st = [[], []]; let lastSt = [true, true], strike = [], off = [];
    for (let i = 0; i < 300; i++) { d.vel.set(0, 0, 3.2); d.yaw = 0; d.pos.addScaledVector(d.vel, 1 / 60); d.update(1 / 60); d.root.updateMatrixWorld(true);
      if (i > 60) d.feet.forEach((f, k) => { if (!f.stepping && f.planted < 0.02) st[k].push(1); const a = sole(d, k); if (lastSt[k] && !f.stepping && f.planted < 0.02) strike.push(a); if (!lastSt[k] && f.stepping && f.t < 0.08) off.push(a); lastSt[k] = f.stepping; }); }
    const m = a => a.length ? +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : null;
    out.nio = { scale: d.scale, strikeDeg: m(strike), toeOffDeg: m(off), n: [strike.length, off.length] }; }
  return out;
}, 0);
console.log(JSON.stringify(res));
if (process.env.SHOT) { const TAG = process.env.SHOT;
  await page.setViewportSize({ width: 300, height: 260 }); await page.addStyleTag({ content: 'body > *:not(canvas) { display: none !important; }' });
  const shot = async (fn, name) => { await page.evaluate(fn); await page.waitForTimeout(700); writeFileSync(`.shots/${name}.png`, await page.screenshot()); };
  const inpS = `{ moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: {}, pressed: {} }`;
  for (const k of [0, 1]) await shot(`(() => { const g = window.__game.game, mk = g.monk, c = g.stage.camera; window.__up ??= g.update.bind(g); g.update = () => {}; g.updateCamera = () => {}; for (const d of g.nio) d.h.root.visible = false; mk.root.visible = true;
    const inp = ${inpS}; const z0 = ${k} ? 32 : 22; mk.place(Math.sin((z0 - 17) * 0.07) * 3.2, z0, ${k} ? Math.PI : 0); g.camYaw = ${k} ? 0 : Math.PI; g.vrYaw = g.camYaw; for (let i = 0; i < 30; i++) { g.mode = 'explore'; window.__up(1 / 60, inp); }
    for (let i = 0; i < 75; i++) { g.mode = 'explore'; window.__up(1 / 60, { ...inp, moveY: 0.6 }); }
    const b = mk.pos; c.position.set(b.x + 2.6, b.y + 0.7, b.z); c.lookAt(b.x, b.y + 0.45, b.z); c.fov = 38; c.updateProjectionMatrix(); })()`, `stairs_${k}_${TAG}`);
  if (TAG === '1') for (const k of [0, 1, 2]) await shot(`(() => { const g = window.__game.game, mk = g.monk, c = g.stage.camera, d = g.nio[0].h; mk.root.visible = false; for (const e of g.nio) e.h.root.visible = e.h === d;
    d.place?.(-4, -6, 0); for (let i = 0; i < 100 + ${k} * 8; i++) { d.vel.set(0, 0, 3.2); d.yaw = 0; d.pos.addScaledVector(d.vel, 1 / 60); d.update(1 / 60); }
    const b = d.pos, H = 1.2 * d.scale; c.position.set(b.x + H * 2.2, b.y + H * 0.35, b.z); c.lookAt(b.x, b.y + H * 0.25, b.z); c.fov = 38; c.updateProjectionMatrix(); })()`, `nio_${k}`);
}
if (errs.length) console.log('ERR', errs);
await browser.close();
