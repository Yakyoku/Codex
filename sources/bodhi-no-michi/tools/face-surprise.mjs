// 驚きの顔：尊格の顔を正面から、ふだん（calm）と驚き（見事に受けられた直後）で撮り比べる → .shots/sp_<章>_<calm|surprise>.png
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright/index.js');
const qs = process.argv.slice(2).length ? process.argv.slice(2) : ['?auto=court&ui=0', '?ch=5&auto=begin&ui=0'];
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 200, height: 150 } });
await page.route('http://game.local/**', route => { let p = new URL(route.request().url()).pathname; if (p.endsWith('/')) p += 'index.html'; const f = join(root, p); if (!existsSync(f)) return route.fulfill({ status: 404, body: 'nf' }); route.fulfill({ status: 200, contentType: types[extname(f)] || 'application/octet-stream', body: readFileSync(f) }); });
const vals = {};
for (const [qi, q] of qs.entries()) {
  await page.goto('http://game.local/' + q); await page.evaluate(dy => { window.__dy = dy; }, process.env.DY ?? '-0.02');
  await page.waitForFunction(() => window.__game && window.__game.game.monk && window.__game.game.nio?.length, null, { timeout: 120000 });
  await page.waitForTimeout(2000);
  await page.setViewportSize({ width: 200, height: 200 }); await page.addStyleTag({ content: 'body > *:not(canvas) { display: none !important; }' });
  for (const k of (process.env.MOODS ? process.env.MOODS.split(',') : ['calm', 'surprise'])) {
    await page.evaluate(k => { const g = window.__game.game, d = g.nio[0], h = d.h, cam = g.stage.camera; g.updateCamera = () => {}; g.cine = null; d.st = 'rest';
      clearInterval(window.__iv); d.surpT = -9; d.sadT = -9; d.missT = -9; if (k === 'surprise') window.__iv = setInterval(() => { d.surpT = g.time; }, 50); if (k === 'sad') window.__iv = setInterval(() => { d.sadT = g.time - 1; }, 50); if (k === 'miss') window.__iv = setInterval(() => { d.missT = g.time - 1; }, 50); if (!window.__m0) { window.__m0 = 1; let m = 'calm'; Object.defineProperty(h, 'mood', { get: () => window.__force || m, set: v => { m = v; } }); } window.__force = k === 'stern' || k === 'smile' || k === 'pain' ? k : '';   // stern/smile/pain：表情を固定して撮る   // sad：蓮を崩した1秒後の顔
      const head = h.rig.b('head').getWorldPosition(new cam.position.constructor()), fw = new cam.position.constructor(Math.sin(h.yaw), 0, Math.cos(h.yaw)), s = h.scale;
      head.y += (+(window.__dy ?? -0.02)) * s; cam.position.copy(head).addScaledVector(fw, 0.55 * s); cam.lookAt(head); cam.fov = 30; cam.updateProjectionMatrix(); window.__h = h; }, k);
    await page.waitForTimeout(1500); writeFileSync(`.shots/sp_${qi}_${k}.png`, await page.screenshot());
    vals[`${qi}_${k}`] = await page.evaluate(() => { const f = window.__h.faceState; return f ? [+f.mouth.toFixed(2), +(f.surprise ?? 0).toFixed(2), +f.smile.toFixed(2), window.__h.mood, window.__h.kind] : null; });
  }
}
console.log(JSON.stringify(vals));
await browser.close();
