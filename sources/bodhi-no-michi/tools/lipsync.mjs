// 顔の動きの測定と撮影：第5章の尊格の顔に寄って、静か・まばたき・話す・ほほえみ・厳しいを撮り、30秒ぶんの値を記録する。
// サーバーは立てない（通信の横取りでビルド結果を配る）。使い方: node tools/face.mjs [ch] [outdir]
import { createRequire } from 'node:module';
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright/index.js');
const ch = process.argv[2] ?? '5', out = process.argv[3] ?? '.shots/face';
mkdirSync(out, { recursive: true });
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.bin': 'application/octet-stream', '.woff2': 'font/woff2' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 480, height: 360 } });
const errs = [];
page.on('pageerror', e => errs.push(e.message));
await page.route('http://game.local/**', route => {
  let p = new URL(route.request().url()).pathname; if (p.endsWith('/')) p += 'index.html';
  const f = join(root, p);
  if (!existsSync(f)) return route.fulfill({ status: 404, body: 'nf' });
  route.fulfill({ status: 200, contentType: types[extname(f)] || 'application/octet-stream', body: readFileSync(f) });
});
await page.addInitScript(([d, y]) => { window.__camD = d; window.__camY = y; }, [+(process.env.CAMD ?? 0.75), +(process.env.CAMY ?? 0.02)]);
if (process.env.FACEOFF) await page.addInitScript(o => { window.__faceOff = o; }, process.env.FACEOFF.split(',').map(Number));
await page.goto(`http://game.local/?ch=${ch}&ui=0&auto=begin`);
await page.waitForFunction(() => window.__game && window.__game.game.nio && window.__game.game.nio.some(d => d.h.face), null, { timeout: 120000 });
await page.waitForTimeout(+(process.env.WAIT ?? 2000));
// 口の動きと字幕の一致：字幕を出し、時計を 1/60 秒ずつ進めて口の開きを記録する → .shots/lipsync.json
const res = await page.evaluate(async () => {
  const g = window.__game.game, d = g.nio.find(d => d.h.face), h = d.h;
  const name = h.kind === 'monju' ? '文殊菩薩' : h.kind === 'fugen' ? '普賢菩薩' : '?';
  const text = 'よく来た。<ruby>智慧<rt>ちえ</rt></ruby>は、見ることから始まる。';
  let fake = performance.now(); const real = performance.now.bind(performance); performance.now = () => fake;
  g.ui.subtitle(text, name, 99999);
  const sp = window.__speech, rows = [];
  for (let i = 0; i < 300; i++) { fake += 1000 / 60; h.face(1 / 60); rows.push(+h.faceState.mouth.toFixed(3)); (window.__w ??= []).push(+(h.faceState.width ?? 0).toFixed(3)); }
  performance.now = real;
  return { name, seq: sp?.seq, rows, wrows: window.__w };
});
writeFileSync('.shots/lipsync.json', JSON.stringify(res));
const S = res.seq || []; let t = 0; const want = [];
for (let i = 0; i < 300; i++) { const tt = (i + 1) / 60; let acc = 0, v = 0; for (const [a, d] of S) { if (tt < acc + d) { v = a; break; } acc += d; } want.push(v); }
const n = res.rows.length, mx = res.rows.reduce((a, b) => a + b) / n, my = want.reduce((a, b) => a + b) / n;
let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < n; i++) { sxy += (res.rows[i] - mx) * (want[i] - my); sxx += (res.rows[i] - mx) ** 2; syy += (want[i] - my) ** 2; }
const total = S.reduce((a, [, d]) => a + d, 0);
const MW = { 1: 0.1, 0.8: -0.35, 0.6: 0.35, 0.35: -0.5, 0.3: 0.6 }, wantW = want.map(v => MW[v] ?? 0), W = res.wrows, cor = (A, B) => { const ma = A.reduce((a, b) => a + b) / A.length, mb = B.reduce((a, b) => a + b) / B.length; let x = 0, y = 0, z = 0; A.forEach((a, i) => { x += (a - ma) * (B[i] - mb); y += (a - ma) ** 2; z += (B[i] - mb) ** 2; }); return +(x / Math.sqrt(y * z || 1)).toFixed(2); };
console.log(JSON.stringify({ widthCorr: cor(W, wantW), widthMin: Math.min(...W), widthMax: Math.max(...W) }));
console.log(JSON.stringify({ name: res.name, syllables: S.length, speechSec: +total.toFixed(2), corr: +(sxy / Math.sqrt(sxx * syy)).toFixed(2), afterEndMax: Math.max(...res.rows.slice(Math.ceil(total * 60) + 12)) }));
if (process.env.SHOT) {   // SHOT=1：「い」「あ」「う」を言っている口を正面から撮る → .shots/mouth_<母音>.png
  await page.setViewportSize({ width: 220, height: 220 }); await page.addStyleTag({ content: 'body > *:not(canvas) { display: none !important; }' });
  for (const [k, txt] of [['i', 'いいいいいいいいいいいいいいいい'], ['a', 'ああああああああああああああああ'], ['u', 'うううううううううううううううう']]) {
    await page.evaluate(txt => { const g = window.__game.game, d = g.nio.find(d => d.h.face), h = d.h, cam = g.stage.camera; g.updateCamera = () => {};
      const head = h.rig.b('head').getWorldPosition(new cam.position.constructor()), fw = new cam.position.constructor(Math.sin(h.yaw), 0, Math.cos(h.yaw)), s = h.scale;
      head.y -= 0.03 * s; cam.position.copy(head).addScaledVector(fw, 0.42 * s); cam.lookAt(head); cam.fov = 30; cam.updateProjectionMatrix();
      g.ui.subtitle(txt, h.kind === 'monju' ? '文殊菩薩' : '普賢菩薩', 99999); }, txt);
    await page.waitForTimeout(700); writeFileSync(`.shots/mouth_${k}.png`, await page.screenshot());
  }
}
if (errs.length) console.log('ERR', errs);
await browser.close();
