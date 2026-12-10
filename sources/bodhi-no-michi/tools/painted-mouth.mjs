// 顔を描いた造形の口：字幕を出して、蓮と仁王（吽形）の口を正面から撮る（閉じる・あ・い） → .shots/pm_<像>_<母音>.png
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright/index.js');
const [q = '?auto=court&ui=0', actor = 'nio0'] = process.argv.slice(2);
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 200, height: 150 } });
await page.route('http://game.local/**', route => { let p = new URL(route.request().url()).pathname; if (p.endsWith('/')) p += 'index.html'; const f = join(root, p); if (!existsSync(f)) return route.fulfill({ status: 404, body: 'nf' }); route.fulfill({ status: 200, contentType: types[extname(f)] || 'application/octet-stream', body: readFileSync(f) }); });
await page.goto('http://game.local/' + q);
await page.waitForFunction(() => window.__game && window.__game.game.monk && window.__game.game.nio?.length, null, { timeout: 120000 });
await page.waitForTimeout(2000);
await page.setViewportSize({ width: 200, height: 200 }); await page.addStyleTag({ content: 'body > *:not(canvas) { display: none !important; }' });
const vals = {};
for (const who of ['monk', 'nio1']) for (const [k, txt] of [['n', ''], ['a', 'ああああああああああああああああああああ'], ['i', 'いいいいいいいいいいいいいいいいいいいい']]) {
  await page.evaluate(([who, txt]) => { const g = window.__game.game, h = who === 'monk' ? g.monk : g.nio[1].h, cam = g.stage.camera; g.updateCamera = () => {}; g.cine = null;
    const head = h.rig.b('head').getWorldPosition(new cam.position.constructor()), fw = new cam.position.constructor(Math.sin(h.yaw), 0, Math.cos(h.yaw)), s = h.scale;
    head.y -= 0.03 * s; cam.position.copy(head).addScaledVector(fw, 0.5 * s); cam.lookAt(head); cam.fov = 30; cam.updateProjectionMatrix();
    const name = who === 'monk' ? '蓮' : '吽形'; if (txt) g.ui.subtitle(txt, name, 99999); else { delete document.body.dataset.speaker; window.__speech = undefined; } window.__h = h; }, [who, txt]);
  await page.waitForTimeout(900); writeFileSync(`.shots/pm_${who}_${k}.png`, await page.screenshot());
  vals[`${who}_${k}`] = await page.evaluate(() => [+window.__h.faceState.mouth.toFixed(2), +(window.__h.faceState.width ?? 0).toFixed(2)]);
}
console.log(JSON.stringify(vals));
await browser.close();
