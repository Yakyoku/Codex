// 曼荼羅の諸尊の光背：近くから1.5秒ごとに4枚撮り、光背の明るさが像ごとにずれて明滅するかを見る（光背の画素の明るさを出す）
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright/index.js');
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.bin': 'application/octet-stream', '.woff2': 'font/woff2' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: process.env.SHOT ? { width: 300, height: 260 } : { width: 480, height: 270 } });
const errs = [];
page.on('pageerror', e => errs.push(e.message));
await page.route('http://game.local/**', route => {
  let p = new URL(route.request().url()).pathname; if (p.endsWith('/')) p += 'index.html';
  const f = join(root, p);
  if (!existsSync(f)) return route.fulfill({ status: 404, body: 'nf' });
  route.fulfill({ status: 200, contentType: types[extname(f)] || 'application/octet-stream', body: readFileSync(f) });
});
await page.goto('http://game.local/?ch=8&auto=begin&ui=0');
await page.waitForFunction(() => window.__game && window.__game.game.nio && window.__game.game.nio.length > 0, null, { timeout: 120000 });
await page.waitForTimeout(3000);
await page.addStyleTag({ content: 'body > *:not(canvas) { display: none !important; }' });
const shot = async n => { await page.evaluate(() => { const g = window.__game.game, cam = g.stage.camera; g.updateCamera = () => {}; g.cine = null; if (g.ds) g.ds.update = () => {}; cam.position.set(0, 3, 28); cam.lookAt(0, 2.5, 60); cam.fov = 16; cam.updateProjectionMatrix(); }); await page.waitForTimeout(200); writeFileSync(`.shots/_h${n}.png`, await page.screenshot()); };
for (let k = 0; k < 4; k++) { await shot(k); await page.waitForTimeout(1500); }
if (errs.length) console.log('ERR', errs);
await browser.close();
