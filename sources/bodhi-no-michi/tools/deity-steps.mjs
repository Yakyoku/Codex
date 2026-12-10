// 尊格の足音：各章の尊格を歩かせ（近づく）、鳴った足音の種類・強さ・高さ・一歩あたりの数を数える
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright/index.js');
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.bin': 'application/octet-stream', '.woff2': 'font/woff2' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: process.env.SHOT ? { width: 300, height: 260 } : { width: 320, height: 180 } });
const errs = [];
page.on('pageerror', e => errs.push(e.message));
await page.route('http://game.local/**', route => {
  let p = new URL(route.request().url()).pathname; if (p.endsWith('/')) p += 'index.html';
  const f = join(root, p);
  if (!existsSync(f)) return route.fulfill({ status: 404, body: 'nf' });
  route.fulfill({ status: 200, contentType: types[extname(f)] || 'application/octet-stream', body: readFileSync(f) });
});
const out = {};
for (const ch of ['', '1', '2', '3', '4', '5', '6', '7', '8']) {
  await page.goto(`http://game.local/?${ch ? 'ch=' + ch + '&' : ''}auto=${ch ? 'begin' : 'court'}&ui=0`);
  try { await page.waitForFunction(() => window.__game && window.__game.game.nio && window.__game.game.nio.length > 0, null, { timeout: 120000 }); } catch { out[ch || '0'] = 'load-fail'; continue; }
  await page.waitForTimeout(1500);
  out[ch || '0'] = await page.evaluate(() => {
    const g = window.__game.game, d = g.nio[0], h = d.h, mk = g.monk, log = [];
    g.update = () => {}; const orig = g.audio.sfx.bind(g.audio); g.audio.sfx = (n, o) => { if (n === 'step' || n === 'stomp') log.push([n, +(o.gain ?? 1).toFixed(2), +(o.pitch ?? 1).toFixed(2)]); };
    d.active = true; d.st = 'approach'; d.cool = 99; d.spam = 0; h.vel.set(0, 0, 0); g.busy = true;
    mk.pos.set(h.pos.x, mk.pos.y, h.pos.z + 16); let steps = 0; const was = h.feet.map(f => f.stepping);
    for (let i = 0; i < 180; i++) { g.updateDeity(d, 1 / 60); h.update(1 / 60); h.feet.forEach((f, k) => { if (was[k] && !f.stepping) steps++; was[k] = f.stepping; }); }
    const a = log.length ? log : [['-', 0, 0]], m = k => +(a.reduce((s, x) => s + x[k], 0) / a.length).toFixed(2);
    return { who: h.constructor?.name, scale: h.scale, kind: a[0][0], n: log.length, steps, gain: m(1), pitch: m(2) };
  });
}
console.log(JSON.stringify(out));
if (errs.length) console.log('ERR', [...new Set(errs)].slice(0, 3));
await browser.close();
