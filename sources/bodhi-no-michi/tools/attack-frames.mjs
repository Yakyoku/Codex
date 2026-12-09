// 一撃のコマ数：構え・振り・当たり・戻りの各段階のコマ数と、錫杖の先の速さを1/60秒ごとに記録する
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright/index.js');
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
await page.goto('http://game.local/?auto=jizo&ui=0');
await page.waitForFunction(() => window.__game && window.__game.game.monk && window.__game.game.mode, null, { timeout: 120000 });
await page.waitForTimeout(2000);
const res = await page.evaluate(() => {
  const g = window.__game.game, mk = g.monk, V = mk.pos.constructor, v = new V(), keys = ['light', 'heavy', 'guard', 'dodge', 'breathe', 'pause', 'interact'];
  const inp = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, false])) };
  g.cine = null; const out = {};
  for (const kind of ['light', 'heavy']) {
    g.mode = 'explore'; g.ps = 'free'; for (let i = 0; i < 60; i++) { g.mode = 'explore'; g.update(1 / 60, inp); }
    g.ps = kind; g.pt = 0; g.hitDone = false; const rows = []; let prev = null, hitF = -1;
    const st = mk.staff; st.geometry.computeBoundingBox(); const top = st.geometry.boundingBox.max.y;
    let after = 0; const tail = [];
    for (let i = 0; i < 110 && after < 30; i++) { if (g.ps !== kind) after++;
      g.mode = 'explore'; g.update(1 / 60, inp); mk.root.updateMatrixWorld(true);
      v.set(0, top, 0).applyMatrix4(st.matrixWorld); const p = [v.x - mk.pos.x, v.y - mk.pos.y, v.z - mk.pos.z];
      const sp = prev ? Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]) * 60 : 0; prev = p;
      if (hitF < 0 && g.hitDone) hitF = i;
      (after ? tail : rows).push(+sp.toFixed(2));
    }
    // 段階：溜め＝先が後ろへ引かれて速さが落ちるまで、振り＝速さが山の30%を超えている間、戻り＝その後
    const peak = Math.max(...rows), pf = rows.indexOf(peak), th = peak * 0.3;
    let s0 = pf; while (s0 > 0 && rows[s0 - 1] > th) s0--; let s1 = pf; while (s1 < rows.length - 1 && rows[s1 + 1] > th) s1++;
    out[kind] = { totalF: rows.length, windupF: s0, swingF: s1 - s0 + 1, hitF, peakF: pf, recoverF: rows.length - s1 - 1, tailPeakMs: Math.max(...tail), tailMovingF: tail.filter(x => x > 0.6).length, tipPeakMs: +peak.toFixed(1), speeds: rows, tail };
  }
  return out;
});
for (const [k, r] of Object.entries(res)) console.log(k, JSON.stringify({ ...r, speeds: undefined }));
writeFileSync('.shots/attack-frames.json', JSON.stringify(res));
if (errs.length) console.log('ERR', errs);
await browser.close();
