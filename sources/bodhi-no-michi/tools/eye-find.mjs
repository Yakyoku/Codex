// 造形に描かれた目・眉の位置を色から探す：頭の前面の暗い頂点を高さごとに数える。 node tools/eye-find.mjs <query> <actor: monk|nio0|...>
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
await page.goto('http://game.local/' + q); await page.evaluate(l => { window.__L = l; }, process.env.L ?? '');
await page.waitForFunction(() => window.__game && window.__game.game.monk && window.__game.game.nio?.length, null, { timeout: 120000 });
await page.waitForTimeout(2000);
console.log(await page.evaluate((actor) => {
  const g = window.__game.game, h = actor === 'monk' ? g.monk : g.nio[+actor.slice(3)].h; let sk; h.root.traverse(o => { if (o.isSkinnedMesh) sk = o; });
  const G = sk.geometry, P = G.attributes.position, C = G.attributes.color, SI = G.attributes.skinIndex, SW = G.attributes.skinWeight;
  // 頭の骨（4）に乗った頂点
  let ymin = 9, ymax = -9, zmax = -9; const ids = [];
  for (let i = 0; i < P.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (SI.getComponent(i, k) === 4) w += SW.getComponent(i, k); if (w > 0.5) { ids.push(i); ymin = Math.min(ymin, P.getY(i)); ymax = Math.max(ymax, P.getY(i)); zmax = Math.max(zmax, P.getZ(i)); } }
  const rows = {};
  for (const i of ids) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i); if (x < 0.005 || z < zmax - 0.08) continue;
    const r = C.getX(i), gg = C.getY(i), b = C.getZ(i), L = 0.3 * r + 0.59 * gg + 0.11 * b;
    const key = (Math.round(y * 200) / 200).toFixed(3);
    const R = rows[key] ??= { n: 0, dark: 0, xs: [], zs: [], col: [0, 0, 0] };
    R.n++; if (L < (+window.__L || 0.22)) { R.dark++; R.xs.push(x); R.zs.push(z); R.col[0] += r; R.col[1] += gg; R.col[2] += b; }
  }
  const out = Object.entries(rows).filter(([, R]) => R.dark > 0).sort((a, b) => +b[0] - +a[0]).map(([y, R]) => `${y} dark ${R.dark}/${R.n} x ${Math.min(...R.xs).toFixed(3)}..${Math.max(...R.xs).toFixed(3)} z ${Math.max(...R.zs).toFixed(3)} col ${R.col.map(c => (c / R.dark).toFixed(2))}`);
  return `kind ${h.kind} n ${g.nio.length} head y ${ymin.toFixed(3)}..${ymax.toFixed(3)} zmax ${zmax.toFixed(3)} verts ${ids.length}\n` + out.join('\n');
}, actor));
await browser.close();
