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
// 記録：30 秒ぶんを 1/60 秒刻みで（話すのは 10〜16 秒、ほほえみ 18〜23 秒、厳しい 24〜29 秒）
const rec = await page.evaluate(() => {
  const g = window.__game.game, d = g.nio.find(d => d.h.face), h = d.h, name = document.body.dataset.speaker;
  const rows = [];
  for (let i = 0; i < 1800; i++) {
    const t = i / 60;
    h.mood = t >= 18 && t < 23 ? 'smile' : t >= 24 && t < 29 ? 'stern' : 'calm';
    if (t >= 10 && t < 16) document.body.dataset.speaker = d.h.kind === 'monju' ? '文殊菩薩' : d.h.kind === 'fugen' ? '普賢菩薩' : '?'; else delete document.body.dataset.speaker;
    h.face(1 / 60);
    rows.push({ t, ...h.faceState });
  }
  return { kind: h.kind, rows };
});
// 撮影：カメラを顔の正面へ
async function shot(file, setup) {
  await page.evaluate((setup) => {
    const g = window.__game.game, d = g.nio.find(d => d.h.face), h = d.h, cam = g.stage.camera;
    g.updateCamera = () => {};
    const head = h.rig.b('head').getWorldPosition(new cam.position.constructor());
    const fw = new cam.position.constructor(Math.sin(h.yaw), 0, Math.cos(h.yaw));
    const s = h.scale;
    head.y += +(window.__camY ?? 0.02) * s;
    cam.position.copy(head).addScaledVector(fw, +(window.__camD ?? 0.75) * s); cam.lookAt(head); cam.fov = 30; cam.updateProjectionMatrix();
    Object.defineProperty(h, 'mood', { configurable: true, get: () => setup.mood, set() {} }); if (setup.talk) document.body.dataset.speaker = h.kind === 'monju' ? '文殊菩薩' : '普賢菩薩'; else delete document.body.dataset.speaker;
    window.__faceHold = setup;
  }, setup);
  await page.waitForTimeout(setup.wait ?? 1500);
  await page.screenshot({ path: `${out}/${file}.png` });
}
await shot('calm', { mood: 'calm' });
if (!process.env.QUICK) {
await shot('talk', { mood: 'calm', talk: true, wait: +(process.env.TALKW ?? 1100) });
await shot('smile', { mood: 'smile' });
await shot('stern', { mood: 'stern' });
}
writeFileSync(`${out}/face.json`, JSON.stringify({ errs, ...rec }));
console.log('errs', errs.length, rec.kind);
await browser.close();
