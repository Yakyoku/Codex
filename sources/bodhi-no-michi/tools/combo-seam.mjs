// 連打のつなぎ目：一撃目が終わった最初のコマで二撃目を押し、つなぎ目の前後の錫杖の先と右手の1コマの移動（cm）を測る（弱→弱・弱→強・強→弱）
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
  const mkInp = pr => ({ moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: Object.fromEntries(keys.map(k => [k, false])), pressed: Object.fromEntries(keys.map(k => [k, k === pr])) });
  g.cine = null; const out = {};
  const st = mk.staff; st.geometry.computeBoundingBox(); const top = st.geometry.boundingBox.max.y;
  const pts = () => { mk.root.updateMatrixWorld(true); v.set(0, top, 0).applyMatrix4(st.matrixWorld); const a = [v.x - mk.pos.x, v.y - mk.pos.y, v.z - mk.pos.z]; mk.boneWorld('handR', v); return [a, [v.x - mk.pos.x, v.y - mk.pos.y, v.z - mk.pos.z]]; };
  for (const [name, a, b] of [['light-light', 'light', 'light'], ['light-heavy', 'light', 'heavy'], ['heavy-light', 'heavy', 'light']]) {
    g.mode = 'explore'; g.ps = 'free'; for (let i = 0; i < 60; i++) { g.mode = 'explore'; g.update(1 / 60, mkInp()); }
    const rows = []; let prev = pts(), phase = 0, pressAt = -1, endAt = -1;
    g.update(1 / 60, mkInp(a));
    for (let i = 0; i < 160; i++) {
      let pr = null; if (phase === 0 && g.ps === 'free') { phase = 1; endAt = i; pr = b; pressAt = i; }   // 一撃目が終わった最初のコマで二撃目を押す（いちばん速い連打）
      g.mode = 'explore'; g.update(1 / 60, mkInp(pr)); const c = pts();
      rows.push([g.ps, +g.pt.toFixed(3), +(Math.hypot(c[0][0] - prev[0][0], c[0][1] - prev[0][1], c[0][2] - prev[0][2]) * 100).toFixed(2), +(Math.hypot(c[1][0] - prev[1][0], c[1][1] - prev[1][1], c[1][2] - prev[1][2]) * 100).toFixed(2)]); prev = c;
    }
    // つなぎ目の前後10コマの、杖の先と右手の1コマの移動（cm）。前後のコマの3倍以上かつ3cm以上を「飛び」と数える
    const seam = rows.slice(Math.max(0, pressAt - 10), pressAt + 12), jumps = [];
    for (let i = 2; i < rows.length - 2; i++) for (const k of [2, 3]) { const d = rows[i][k], ar = Math.max(rows[i - 2][k], rows[i - 1][k], rows[i + 1][k], rows[i + 2][k]); if (d > 3 && d > 3 * ar) jumps.push([i, k === 2 ? 'tip' : 'hand', d, ar]); }
    out[name] = { endAt, pressAt, seam, jumps };
  }
  return out;
});
for (const [k, r] of Object.entries(res)) console.log(k, JSON.stringify({ pressAt: r.pressAt, jumps: r.jumps, seamTip: r.seam.map(x => x[2]), seamHand: r.seam.map(x => x[3]) }));
writeFileSync('.shots/combo-seam.json', JSON.stringify(res));
if (errs.length) console.log('ERR', errs);
await browser.close();
