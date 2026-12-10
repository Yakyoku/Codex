// 痛みの顔：蓮と仁王の顔を、ふだん・怒り（打つとき）・痛み（打たれた直後）で撮り比べる → .shots/pn_<像>_<表情>.png
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright/index.js');
const qs = ['?auto=court&ui=0'];
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 200, height: 150 } });
await page.route('http://game.local/**', route => { let p = new URL(route.request().url()).pathname; if (p.endsWith('/')) p += 'index.html'; const f = join(root, p); if (!existsSync(f)) return route.fulfill({ status: 404, body: 'nf' }); route.fulfill({ status: 200, contentType: types[extname(f)] || 'application/octet-stream', body: readFileSync(f) }); });
const vals = {};
for (const [qi, q] of qs.entries()) {
  await page.goto('http://game.local/' + q);
  await page.waitForFunction(() => window.__game && window.__game.game.monk && window.__game.game.nio?.length, null, { timeout: 120000 });
  await page.waitForTimeout(2000);
  await page.setViewportSize({ width: 200, height: 200 }); await page.addStyleTag({ content: 'body > *:not(canvas) { display: none !important; }' });
  for (const who of (process.env.WHO ? [process.env.WHO] : ['nio', 'monk'])) for (const k of (process.env.MOODS ? process.env.MOODS.split(',') : ['calm', 'stern', 'pain'])) {
    await page.evaluate(([who, k]) => { const g = window.__game.game, h = who === 'monk' ? g.monk : g.nio[0].h, cam = g.stage.camera; g.updateCamera = () => {}; g.cine = null; if (g.nio[0]) g.nio[0].st = 'rest';
      window.__md = k; if (!h.__md) { h.__md = 1; Object.defineProperty(h, 'mood', { get: () => window.__md, set() {} }); Object.defineProperty(h, 'gazeX', { get: () => 0, set() {} }); Object.defineProperty(h, 'gazeY', { get: () => 0, set() {} }); }
      h.eyesShut = false; h.blinkReq = false;
      const head = h.rig.b('head').getWorldPosition(new cam.position.constructor()), hb = h.rig.b('head'), q = hb.getWorldQuaternion(cam.quaternion.clone()), fw = new cam.position.constructor(0, 0, 1).applyQuaternion(q), up = new cam.position.constructor(0, 1, 0).applyQuaternion(q), s = h.scale;
      head.addScaledVector(up, (who === 'monk' ? 0.05 : 0.04) * s); cam.position.copy(head).addScaledVector(fw, (who === 'monk' ? 0.32 : 0.3) * s); cam.up.copy(up); cam.lookAt(head); cam.fov = 34; cam.updateProjectionMatrix(); }, [who, k]);
    await page.waitForTimeout(1200); writeFileSync(`.shots/pn_${who}_${k}.png`, await page.screenshot());
  }
}

await browser.close();
