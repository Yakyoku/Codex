// 第1章の技の連続写真。 使い方: node tools/ch1-strip.mjs <out.png> [枚数] [間隔ms]
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright/index.js');
const [out = '.shots/ch1-strip.png', n = '8', gap = '220'] = process.argv.slice(2);
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.bin': 'application/octet-stream', '.woff2': 'font/woff2' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
await page.route('http://game.local/**', r => { let p = new URL(r.request().url()).pathname; if (p.endsWith('/')) p += 'index.html'; const f = join(root, p); if (!existsSync(f)) return r.fulfill({ status: 404, body: 'nf' }); r.fulfill({ status: 200, contentType: types[extname(f)] || 'application/octet-stream', body: readFileSync(f) }); });
await page.goto('http://game.local/?ch=' + (process.env.CH || 1) + '&auto=begin&bot=1&speed=' + (process.env.SPEED || 3) + (process.env.UI ? '' : '&ui=0'));
// 構えに入るまで待つ
await page.waitForFunction(() => window.__game && window.__game.state().mode === 'trial', null, { timeout: 120000, polling: 200 });
if (process.env.WAIT) await page.waitForFunction(new Function('const c = window.__ch2 || window.__ch1; return !!c && (' + process.env.WAIT + ');'), null, { timeout: 600000, polling: 30 });
if (process.env.INKA) await page.waitForFunction(() => { const c = window.__ch1; return c && c.phase === 3 && c.mode === 'cutscene'; }, null, { timeout: 300000, polling: 50 });
if (process.env.FACE) await page.waitForFunction(() => { const c = window.__ch1; return c && c.phase === 3 && c.faceSide !== 0 && c.nio[0].st === 'windup' && c.nio[0].impactIn < c.nio[0].wind * 0.6; }, null, { timeout: 300000, polling: 30 });
const bufs = [];
for (let i = 0; i < +n; i++) { bufs.push((await page.screenshot()).toString('base64')); await page.waitForTimeout(+gap); }
const html = '<body style="margin:0;display:grid;grid-template-columns:repeat(4,640px)">' + bufs.map(b => `<img src="data:image/png;base64,${b}">`).join('') + '</body>';
const p2 = await browser.newPage({ viewport: { width: 2560, height: 360 * Math.ceil(+n / 4) } });
await p2.setContent(html); await p2.screenshot({ path: out });
await browser.close();
