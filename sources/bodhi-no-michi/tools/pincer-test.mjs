// 第三段の挟み撃ちを繰り返し起こし、「二尊の隙」が出るかを確かめる
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
const PW = '/opt/node-tools/node_modules/playwright/index.js';
const { chromium } = createRequire(import.meta.url)(PW);
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.bin': 'application/octet-stream', '.woff2': 'font/woff2', '.woff': 'font/woff' };
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await b.newPage({ viewport: { width: 960, height: 540 } });
await page.route('http://game.local/**', r => { let p = new URL(r.request().url()).pathname; if (p.endsWith('/')) p += 'index.html'; const f = join(root, p); if (!existsSync(f)) return r.fulfill({ status: 404, body: '' }); r.fulfill({ status: 200, contentType: types[extname(f)] || 'application/octet-stream', body: readFileSync(f) }); });
await page.goto('http://game.local/?auto=court&bot=1&speed=2');
await page.waitForFunction('window.__game && window.__game.game.mode === "trial"', null, { timeout: 180000 });
await page.evaluate('(() => { const g = window.__game.game; g.tutParry = g.tutCounter = true; g.beginPhase(3); })()');
let shot = false;
for (let i = 0; i < 260; i++) {
  await page.waitForTimeout(100);
  const r = await page.evaluate('(() => { const g = window.__game.game; g.pincerN = 1; if (g.inka > 0.4) g.inka = 0.1; return { j: g.judgeLog.slice(-1)[0], a: g.nio[0].st, u: g.nio[1].st }; })()');
  if (!shot && r.a === 'open' && r.u === 'open') { await page.screenshot({ path: '.shots/twin.png' }); shot = true; console.log('TWIN', JSON.stringify(r)); }
  if (shot && (r.j || '').startsWith('返し')) { console.log('AFTER', r.j); break; }
}
console.log('LOG', JSON.stringify(await page.evaluate('window.__game.game.judgeLog.slice(-8)')));
await b.close();
