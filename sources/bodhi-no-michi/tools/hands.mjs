// 指の形の切り替えを撮る：時間を止め、手の形の値だけを変えて同じ構図で撮り比べる。 node tools/hands.mjs <out.png>
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright/index.js');
const out = process.argv[2] ?? '.shots/hands.png';
const root = new URL('../../../games/bodhi-no-michi/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 300, height: 300 }, deviceScaleFactor: 1 });
await page.route('http://game.local/**', route => { let p = new URL(route.request().url()).pathname; if (p.endsWith('/')) p += 'index.html'; const f = join(root, p); if (!existsSync(f)) return route.fulfill({ status: 404, body: 'nf' }); route.fulfill({ status: 200, contentType: types[extname(f)] || 'application/octet-stream', body: readFileSync(f) }); });
await page.goto('http://game.local/?auto=court&ui=0');
await page.waitForFunction(() => window.__game && window.__game.game.monk, null, { timeout: 120000 });
await page.waitForTimeout(4000);
const shots = [];
for (const [bone, view, vals] of [['handL', 'side', [0, 0, 0]], ['handL', 'side', [1, 0, 0]], ['handL', 'side', [0, 1, 0]], ['handR', 'front', [0, 0, 0]], ['handR', 'front', [0, 0, 1]]]) {
  await page.evaluate(([bone, view, vals]) => {
    const g = window.__game.game, h = g.monk, cam = g.stage.camera; let sk; h.root.traverse(o => { if (o.isSkinnedMesh) sk = o; });
    g.update = () => {}; h.face = () => {};
    const U = sk.material.uniforms.uHand.value; U.set(vals[0], vals[1], vals[2], U.w || 1);
    const p = h.rig.b(bone).getWorldPosition(new cam.position.constructor()), a = h.yaw + (view === 'side' ? Math.PI / 2 : 0), d = 0.3;
    cam.position.set(p.x + Math.sin(a) * d, p.y + 0.05, p.z + Math.cos(a) * d); cam.lookAt(p); cam.fov = 40; cam.updateProjectionMatrix();
  }, [bone, view, vals]);
  await page.waitForTimeout(700);
  shots.push(await page.screenshot());
}
await browser.close();
const { execFileSync } = await import('node:child_process');
const { writeFileSync } = await import('node:fs');
shots.forEach((b, i) => writeFileSync(`.shots/_h${i}.png`, b));
execFileSync('python3', ['-c', `from PIL import Image\nims=[Image.open(f'.shots/_h{i}.png') for i in range(${shots.length})]\nW,H=ims[0].size\no=Image.new('RGB',(W*len(ims),H))\nfor i,im in enumerate(ims): o.paste(im,(i*W,0))\no.save('${out}')`]);
