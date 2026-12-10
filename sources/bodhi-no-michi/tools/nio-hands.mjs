// 尊格の指の形：仁王（阿形・吽形）の手を正面から撮る（ふだん・振り下ろしの握り込み・掌打で開く・受けで握る） → .shots/nh_<像>_<k>.png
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
await page.waitForTimeout(2000);
await page.setViewportSize({ width: 180, height: 180 }); await page.addStyleTag({ content: 'body > *:not(canvas) { display: none !important; }' });
for (const who of [0, 1]) for (const side of ['L', 'R']) for (const [k, hand] of [['idle', [0, 0, 0]], ['smash', [0, 0.3, 1]], ['palm', [1, 0, 0.5]], ['recv', [0, 1, 0.6]]]) {
  await page.evaluate(([who, hand, side]) => { const g = window.__game.game, h = g.nio[who].h, cam = g.stage.camera; window.__up ??= g.update.bind(g); g.update = () => {}; g.updateCamera = () => {};
    g.monk.root.visible = false; for (const d of g.nio) d.h.root.visible = d.h === h;
    h.hand = hand; for (let i = 0; i < 60; i++) { h.update(1 / 60); h.face?.(1 / 60); } h.root.updateMatrixWorld(true);
    const a = h.boneWorld('handL', new cam.position.constructor()), b = h.boneWorld('handR', new cam.position.constructor()), c = (side === 'L' ? a : b).clone();
    const fw = new cam.position.constructor(Math.sin(h.yaw), 0, Math.cos(h.yaw)); cam.position.copy(c).addScaledVector(fw, 0.75); cam.position.y += 0.15; cam.lookAt(c); cam.fov = 40; cam.updateProjectionMatrix(); }, [who, hand, side]);
  await page.waitForTimeout(500); writeFileSync(`.shots/nh_${who}${side}_${k}.png`, await page.screenshot());
}
await browser.close();
