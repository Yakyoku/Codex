// 石段の測定：蓮を参道の石段に沿って上り下りさせ、接地中の足裏と段の高さの差、振り出し中に段の角へ足がめり込む量、
// 足を段の縁にかけてしまう割合、腰の沈み（立ち姿からの下がり：平均・最大）を出す。使い方: node tools/stairs.mjs [速さ m/秒] [out.json]
import { createRequire } from 'node:module';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright/index.js');
const spd = +(process.argv[2] ?? 1.76), out = process.argv[3] ?? '.shots/stairs.json';
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
page.on('console', m => process.env.LOG && console.log(m.text()));
await page.route('http://game.local/**', route => { let p = new URL(route.request().url()).pathname; if (p.endsWith('/')) p += 'index.html'; const f = join(root, p); if (!existsSync(f)) return route.fulfill({ status: 404, body: 'nf' }); route.fulfill({ status: 200, contentType: types[extname(f)] || 'application/octet-stream', body: readFileSync(f) }); });
await page.goto('http://game.local/?auto=court&ui=0');
await page.waitForFunction(() => window.__game && window.__game.game.monk, null, { timeout: 120000 });
await page.waitForTimeout(2000);
const res = await page.evaluate((spd) => {
  const g = window.__game.game, mk = g.monk, gy = mk.groundY, V = mk.pos.constructor, v = new V();
  const pathX = z => (z > 17 ? Math.sin((z - 17) * 0.07) * 3.2 : 0);
  const R = {};
  for (const [nm, z0, z1] of [['up', 44, 20], ['down', 20, 44], ['flat', 12, -4]]) {   // flat：段の手前の平らな参道（比べるため）
    mk.place(pathX(z0), z0, z1 < z0 ? Math.PI : 0);
    let pen = 0, float = 0, edge = 0, planted = 0, minClr = 9; const dir = Math.sign(z1 - z0); let hd = 0, hdMax = 0, hdN = 0; const hr = mk.rig.rest.hips[1];
    const was = [false, false];
    for (let i = 0; i < 60 * 40 && (mk.pos.z - z1) * dir < 0; i++) {
      const dt = 1 / 60, nz = mk.pos.z + dir * 0.5, nx = pathX(nz);
      const dx = nx - mk.pos.x, dz = nz - mk.pos.z, l = Math.hypot(dx, dz);
      mk.vel.set(dx / l * spd, 0, dz / l * spd); mk.yaw = Math.atan2(dx, dz);
      mk.pos.addScaledVector(mk.vel, dt); mk.update(dt); mk.root.updateMatrixWorld(true);
      if (i < 60) continue;
      { const dd = hr - mk.rig.bones.hips.position.y; hd += dd; hdN++; hdMax = Math.max(hdMax, dd); (globalThis.__hb ??= {})[nm] ??= [0,0,0,0]; mk.dbgHip.forEach((v, i) => globalThis.__hb[nm][i] += v / 100); }   // 腰の沈み（立ち姿からの下がり）
      if (nm === 'up' && i % 6 === 0 && i > 600 && i < 760) console.log(i, mk.feet.map(f => (f.stepping ? 'S' : 'P') + ((f.pos.y - mk.pos.y) * 100).toFixed(0) + '/' + (2 * Math.acos(Math.min(1, Math.abs(mk.rig.bones[f.side > 0 ? 'shinL' : 'shinR'].quaternion.w))) * 57.3).toFixed(0)).join(' '), 'reach', (mk.reach * 100).toFixed(1), 'over', (mk.overLast * 100).toFixed(1), 'hipY', ((mk.rig.bones.hips.position.y - hr) * 100).toFixed(1));
      { (globalThis.__kn ??= {})[nm] ??= { s: 0, n: 0, mx: 0, sw: 0, swn: 0 }; const K = globalThis.__kn[nm];   // 膝の曲がり（見た目のかがみ方）：着いた脚と振り出し中の脚を分けて
        mk.feet.forEach(f => { const b = mk.rig.bones[f.side > 0 ? 'shinL' : 'shinR'], a = 2 * Math.acos(Math.min(1, Math.abs(b.quaternion.w))) * 57.3; if (f.stepping) { K.sw += a; K.swn++; } else { K.s += a; K.n++; K.mx = Math.max(K.mx, a); if (f.planted > 0.12) K.mx2 = Math.max(K.mx2 ?? 0, a); } }); }
      mk.feet.forEach((f, k) => {
        const ground = gy(f.pos.x, f.pos.z);
        if (f.stepping && f.t > 0.02) {
          // つま先と かかと（足首から前後 12cm）の下の段
          const fx = Math.sin(mk.yaw), fz = Math.cos(mk.yaw);
          const gT = gy(f.pos.x + fx * 0.14, f.pos.z + fz * 0.14), gH = gy(f.pos.x - fx * 0.08, f.pos.z - fz * 0.08);
          const clr = f.pos.y - Math.max(gT, gH, ground); if (clr < minClr) { minClr = clr; R.worst = { nm, t: f.t, y: f.pos.y, gT, gH, ground, z: f.pos.z, toY: f.to.y, fromY: f.from.y }; }
        } else if (!f.stepping) {
          if (!was[k] || f.planted === 0) { planted++; const fx = Math.sin(mk.yaw), fz = Math.cos(mk.yaw); if (Math.abs(gy(f.pos.x + fx * 0.14, f.pos.z + fz * 0.14) - gy(f.pos.x - fx * 0.08, f.pos.z - fz * 0.08)) > 0.03) edge++; }
          pen = Math.max(pen, ground - f.pos.y); float = Math.max(float, f.pos.y - ground);
        }
        was[k] = !f.stepping;
      });
    }
    R[nm] = { kneeStanceAvgDeg: +(globalThis.__kn[nm].s / Math.max(1, globalThis.__kn[nm].n)).toFixed(1), kneeStanceMaxDeg: +globalThis.__kn[nm].mx.toFixed(1), kneeStanceMaxAfterLandDeg: +(globalThis.__kn[nm].mx2 ?? 0).toFixed(1), kneeSwingAvgDeg: +(globalThis.__kn[nm].sw / Math.max(1, globalThis.__kn[nm].swn)).toFixed(1), parts: (globalThis.__hb?.[nm] ?? []).map(v => +(v * 100 * 100 / Math.max(1, hdN)).toFixed(1)), plantedSteps: planted, onEdgeRate: +(edge / Math.max(1, planted)).toFixed(2), stancePenCm: +(pen * 100).toFixed(1), stanceFloatCm: +(float * 100).toFixed(1), minSwingClearanceCm: +(minClr * 100).toFixed(1), hipDropAvgCm: +(hd / Math.max(1, hdN) * 100).toFixed(1), hipDropMaxCm: +(hdMax * 100).toFixed(1) };
  }
  return R;
}, spd);
writeFileSync(out, JSON.stringify(res));
console.log(spd, JSON.stringify(res));
await browser.close();
