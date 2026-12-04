// 自動操作で通し確認。 使い方: node tools/play.mjs '<query>' <秒> [w] [h] — 5秒ごとに状態を出し、最後に画面写真
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('/opt/node-tools/node_modules/playwright/index.js');
const [query = '?auto=begin&bot=1', secs = '120', w = '480', h = '270', outPrefix = '.shots/play'] = process.argv.slice(2);
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.bin': 'application/octet-stream', '.woff2': 'font/woff2', '.woff': 'font/woff' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, hasTouch: true });
const errs = new Set();
page.on('console', m => { if (m.type() === 'error') errs.add(m.text().slice(0, 300)); });
page.on('pageerror', e => errs.add('pageerror: ' + e.message));
await page.route('http://game.local/**', route => {
  let p = new URL(route.request().url()).pathname; if (p.endsWith('/')) p += 'index.html';
  const f = join(root, p);
  if (!existsSync(f)) return route.fulfill({ status: 404, body: 'nf' });
  route.fulfill({ status: 200, contentType: types[extname(f)] || 'application/octet-stream', body: readFileSync(f) });
});
await page.goto('http://game.local/' + query);
mkdirSync('.shots', { recursive: true });
await page.waitForFunction('window.__game', null, { timeout: 120000 });
let got = 0;
for (let t = 0; t < +secs * 4 && got < 2; t++) { if (got === 1 && t % 4 === 0) { const q = await page.evaluate('(() => { const g = window.__game.game; return [g.nio[0].st, +g.nio[0].t.toFixed(2), g.nio[1].st, g.nio[1].pincer, g.ps, g.judgeLog.slice(-1)[0]]; })()'); console.log('T', JSON.stringify(q)); if (t > 200) break; }
  await page.waitForTimeout(250);
  const r = await page.evaluate(`(() => { const g = window.__game.game; const c = g.cue(); const d = g.nio[0]; return { c: c && c.text, st: d.st, w: g.nio[1].st, imp: +d.impactIn.toFixed(2), stats: g.stats }; })()`);
  if (got === 0 && r.c === '挟み撃ち') { await page.screenshot({ path: outPrefix + '-1.png' }); got = 1; console.log('shot1', JSON.stringify(r)); }
  if (got === 1 && r.w === 'open' && r.st === 'open') { await page.screenshot({ path: outPrefix + '-2.png' }); got = 2; console.log('shot2', JSON.stringify(r)); console.log('J', JSON.stringify(await page.evaluate('window.__game.game.judgeLog.slice(-6)'))); }
}
console.log('END', JSON.stringify(await page.evaluate('({ j: window.__game.game.judgeLog.slice(-12), a: window.__game.game.nio[0].st, u: window.__game.game.nio[1].st })')));
if (errs.size) console.log('ERRORS:\n' + [...errs].join('\n'));
await browser.close();
