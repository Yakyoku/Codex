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
await page.goto('http://game.local/?auto=court&speed=5');
await page.waitForFunction('window.__game', null, { timeout: 120000 });
await page.keyboard.down('KeyW');
for (let i = 0; i < 400; i++) { await page.waitForTimeout(300); const m = await page.evaluate('window.__game.game.mode'); if (m !== 'explore') break; }
await page.keyboard.up('KeyW');
for (let i = 0; i < 400; i++) { await page.waitForTimeout(300); await page.evaluate(`(() => { const go = document.querySelector('.bd-howto.is-on .bd-howto-go'); if (go) go.click(); const cl = [...document.querySelectorAll('#ui button, #ui [role=button]')].find(e => /閉じる/.test(e.textContent) && e.offsetParent); if (cl) cl.click(); })()`); const m = await page.evaluate('window.__game.game.mode'); if (m === 'trial') break; }
await page.evaluate('(() => { const g = window.__game.game; g.tutParry = g.tutCounter = true; g.beginPhase(2); g.phaseCleared = function () { this.inka = 0; }; g.body = 1; })()');
const seen = []; const shots = {};
for (let i = 0; i < 900 && Object.keys(shots).length < 3; i++) { if (i % 150 === 0) console.log('t', i, JSON.stringify(await page.evaluate('[window.__game.game.mode, window.__game.game.phase, window.__game.game.judgeLog.slice(-1)[0]]')));
  await page.waitForTimeout(100);
  const r = await page.evaluate('(() => { const g = window.__game.game; g.body = 1; g.mind = 1; if (g.inka > 0.6) g.inka = 0.1; const c = g.cue(); return { tut: g.tut, why: g.tutWhy, c: c && (c.text + c.sub) }; })()');
  if (r.tut && !shots[r.tut + r.why]) {
    shots[r.tut + r.why] = 1; await page.waitForTimeout(300);
    await page.screenshot({ path: '.shots/tt-' + Object.keys(shots).length + '.png' }); console.log('TUT', JSON.stringify(r));
    const key = r.tut === 'dodge' ? 'Space' : r.tut === 'counter' ? 'KeyJ' : 'KeyL';
    await page.keyboard.down(key); await page.waitForTimeout(500); await page.keyboard.up(key);
    await page.waitForTimeout(1500);
    console.log('AFTER', JSON.stringify(await page.evaluate('window.__game.game.judgeLog.slice(-2)')));
  }
}
await b.close();
