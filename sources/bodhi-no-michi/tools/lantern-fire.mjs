// 石灯籠の火：参道の灯籠を近くから時間をずらして撮り、火の大きさ（縦）の揺れを灯籠ごとに測る（灯籠ごとに位相がずれているか）
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright/index.js');
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.bin': 'application/octet-stream', '.woff2': 'font/woff2' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 360, height: 300 } });
const errs = [];
page.on('pageerror', e => errs.push(e.message));
await page.route('http://game.local/**', route => {
  let p = new URL(route.request().url()).pathname; if (p.endsWith('/')) p += 'index.html';
  const f = join(root, p);
  if (!existsSync(f)) return route.fulfill({ status: 404, body: 'nf' });
  route.fulfill({ status: 200, contentType: types[extname(f)] || 'application/octet-stream', body: readFileSync(f) });
});
await page.goto('http://game.local/?auto=jizo&ui=0');
await page.waitForFunction(() => window.__game && window.__game.game && window.__game.game.monk, null, { timeout: 120000 }); await page.waitForTimeout(1000);
await page.addStyleTag({ content: 'body > *:not(canvas) { display: none !important; }' });
// 火の行列を時間で追う（scene.update だけを回す）
const res = await page.evaluate(() => {
  const g = window.__game.game, sc = g.scene, L = sc.lanterns;
  const fire = sc.group.children.find(o => o.isInstancedMesh && o.count === L.length && o.renderOrder === 8);
  if (!fire) return { err: 'no fire' };
  const M = fire.instanceMatrix.array, hs = L.map(() => []), N = 300;
  for (let f = 0; f < N; f++) { sc.update(1 / 60, 100 + f / 60, g.stage.camera); for (let i = 0; i < L.length; i++) hs[i].push(Math.hypot(M[i * 16 + 4], M[i * 16 + 5], M[i * 16 + 6])); }
  const st = hs.map(h => { const m = h.reduce((a, b) => a + b) / h.length; return { mean: m, rel: (Math.max(...h) - Math.min(...h)) / m }; });
  // 灯籠どうしの揺れの相関（1に近いと同じ揺れ＝そろって見える）
  const cor = (a, b) => { const ma = a.reduce((x, y) => x + y) / a.length, mb = b.reduce((x, y) => x + y) / b.length; let s = 0, sa = 0, sb = 0; for (let i = 0; i < a.length; i++) { s += (a[i] - ma) * (b[i] - mb); sa += (a[i] - ma) ** 2; sb += (b[i] - mb) ** 2; } return s / Math.sqrt(sa * sb); };
  let cs = []; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) cs.push(Math.abs(cor(hs[i], hs[j])));
  return { n: L.length, heightCm: +(st[0].mean * 100).toFixed(1), flickerRelPct: st.map(s => +(s.rel * 100).toFixed(0)), meanAbsCorr: +(cs.reduce((a, b) => a + b) / cs.length).toFixed(2) };
});
console.log(JSON.stringify(res));
if (process.env.SHOT) {
  mkdirSync('.shots', { recursive: true });
  await page.evaluate(([dx, dz]) => { const g = window.__game.game, c = g.stage.camera; g.updateCamera = () => {}; g.cine = null;
    const px = z => (z > 17 ? Math.sin((z - 17) * 0.07) * 3.2 : 0), x = px(27) + 2.8, z = 27, y = g.monk.groundY(x, z);
    g.monk.place(px(22), 21, 0);
    window.__fix = () => { c.position.set(x + dx, y + 2.5, z + dz); c.lookAt(x, y + 2.0, z); c.fov = 40; c.updateProjectionMatrix(); }; window.__fix(); }, [+(process.env.CX ?? -2.4), +(process.env.CZ ?? -2.2)]);
  for (let k = 0; k < 4; k++) { await page.evaluate(() => window.__fix()); await page.waitForTimeout(170); writeFileSync(`.shots/${process.env.SHOT}-${k}.png`, await page.screenshot()); }
}
if (errs.length) console.log('ERR', errs);
await browser.close();
