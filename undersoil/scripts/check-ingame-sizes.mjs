// 画面の中の生き物の大きさが、紹介カード（src/data/species/*.json の size）と合っているかを調べる（1 単位 = 10 µm）。
// 2026-12-05 に作った。モデルの寸法（頂点の範囲 × 実際の倍率）の、いちばん長い向きを体長とみなす。±35% 以内なら OK（体の曲がりと、カードの「約」の幅を見込む）
import { readFileSync } from 'node:fs';
import { launch, openPage, waitReady, ORIGIN } from './lib/browser.mjs';
const card = (id) => { const s = JSON.parse(readFileSync(new URL(`../src/data/species/${id}.json`, import.meta.url), 'utf8')).size; const m = s.match(/([\d.]+)\s*(µm|mm)/); return parseFloat(m[1]) * (m[2] === 'mm' ? 1000 : 1); };
const TARGETS = [['colpoda_body_LOD0', 'colpoda'], ['tardigrade_body_LOD0', 'paramacrobiotus-metropolitanus'], ['swarm_bacillus', 'bacillus-subtilis'], ['swarm_pseudomonas', 'pseudomonas-fluorescens']];
// ステージ2（2026-12-05 に追加）：アカントアメーバ、アクロベロイデス、ニトロソスピラ
const TARGETS2 = [['acanthamoeba_body_LOD0', 'acanthamoeba'], ['acrobeloides_body_LOD0', 'acrobeloides'], ['nitrosospira_cells', 'nitrosospira'], ['streptomyces_hyphae', 'streptomyces']];
// ストレプトマイセスは糸の「太さ」がカードの値なので、長さではなく管の半径（userData.radius）× 倍率 × 2 で測る
const b = await launch('webgl2'); const { page, logs } = await openPage(b, { viewport: { width: 640, height: 360 } });
const measure = (names) => page.evaluate((names) => {
  const out = {}; const sc = (window.__game ?? window.__s2).scene; const V = sc.position.constructor;
  sc.traverse((o) => {
    if (!names.includes(o.name) || out[o.name]) return;
    const pa = o.geometry.attributes.position, mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9], v = new V();
    for (let i = 0; i < pa.count; i++) { v.fromBufferAttribute(pa, i); for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], v.getComponent(k)); mx[k] = Math.max(mx[k], v.getComponent(k)); } }
    const ws = new V(); o.getWorldScale(ws);
    if (o.isInstancedMesh) { const m = new o.matrixWorld.constructor(); o.getMatrixAt(0, m); const p = new V(), q = sc.quaternion.clone(), s = new V(); m.decompose(p, q, s); ws.multiply(s); }
    if (o.userData.radius) { out[o.name] = o.userData.radius * 2 * ws.x * 10; return; }
    out[o.name] = Math.max(...mx.map((x, k) => (x - mn[k]) * ws.getComponent(k))) * 10;
  });
  return out;
}, names);
await page.goto(ORIGIN + '/?nopost&wet=1'); await waitReady(page, 'ready', 400000); await page.waitForTimeout(4000);
const got = await measure(TARGETS.map((t) => t[0]));
await page.goto(ORIGIN + '/stage2/?nopost&wet=1'); await waitReady(page, 'ready', 400000); await page.waitForTimeout(2000);
Object.assign(got, await measure(TARGETS2.map((t) => t[0])));
let ng = 0;
for (const [name, id] of [...TARGETS, ...TARGETS2]) {
  const want = card(id), have = got[name];
  const ok = have !== undefined && Math.abs(have - want) / want <= 0.35;
  if (!ok) ng++;
  console.log(`${ok ? 'OK' : 'NG'}  ${id}: 画面の中 ${have === undefined ? 'なし' : have.toFixed(1) + ' µm'} / カード ${want} µm`);
}
console.log(ng ? `NG ${ng} 件` : 'エラー 0', 'errors=', JSON.stringify(logs.errors.slice(0, 3)));
await b.close(); process.exit(ng ? 1 : 0);
