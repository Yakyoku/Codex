// 条件を満たした瞬間に時間を止めて撮る。 使い方: node tools/when-shot.mjs '<query>' <out.png> '<条件の式（c=章の実体）>' [w] [h]
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright/index.js');
const [query, out, cond, w = '1280', h = '720'] = process.argv.slice(2);
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.bin': 'application/octet-stream', '.woff2': 'font/woff2' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
const errs = new Set(); page.on('pageerror', e => errs.add(e.message));
await page.route('http://game.local/**', r => { let p = new URL(r.request().url()).pathname; if (p.endsWith('/')) p += 'index.html'; const f = join(root, p); if (!existsSync(f)) return r.fulfill({ status: 404, body: 'nf' }); r.fulfill({ status: 200, contentType: types[extname(f)] || 'application/octet-stream', body: readFileSync(f) }); });
await page.goto('http://game.local/' + query);
await page.waitForFunction(new Function('const c = window.__ch7 || window.__ch6 || window.__ch5 || window.__ch4 || window.__ch3 || window.__ch2 || window.__ch1; if (!c) return false; if (' + cond + ') { c.hitstop = 999; return true; } return false;'), null, { timeout: 600000, polling: 30 });
if (process.env.EVAL) console.log(await page.evaluate(new Function('const c = window.__ch7 || window.__ch6 || window.__ch5 || window.__ch4 || window.__ch3 || window.__ch2 || window.__ch1; return JSON.stringify(' + process.env.EVAL + ')')));
await page.waitForTimeout(1500);
await page.screenshot({ path: out });
if (errs.size) console.log('ERRORS', [...errs].join('\n'));
await browser.close();
