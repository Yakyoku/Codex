// 動き⑱（2026-12-11）：右手を握ったとき（指・人さし指・親指を FG_GRIP=0.5 だけ曲げる）に、手の模型の辺がどれだけ伸びるかを測る。
//   長さは身長 2µm＝1.7m として mm に直す（伸び mm＝伸びた長さ）。伸びが大きい辺（1.5倍超）が「握った手の小さなとがり」の元。どの骨の重みを持つ頂点どうしの辺かも出す。使い方: node scripts/measure-grip.mjs
import { launch, ORIGIN, waitReady } from './lib-browser.mjs';
const { browser, page } = await launch({ width: 320, height: 180, initScripts: [`try{localStorage.setItem('ir.tts','off');localStorage.setItem('ir.tut','9');localStorage.setItem('ir.intro','off')}catch{}`] });
await page.goto(ORIGIN + `/?zone=photo&noentry&post=off&sim=0`); await waitReady(page);
console.log(JSON.stringify(await page.evaluate(() => { const D = window.__diver, V = window.__pos.constructor;
  window.__begin(); window.__force = { x: 0, y: 0 }; window.__advance(30, 1/30);
  let sm = null; D.root.traverse((o) => { if (o.isSkinnedMesh && (!sm || o.geometry.attributes.position.count > sm.geometry.attributes.position.count)) sm = o; });
  const g = sm.geometry, n = g.attributes.position.count, idx = g.index.array;
  const bones = sm.skeleton.bones.map((b) => b.name); const fi = bones.findIndex((b) => /fingersR/.test(b)), hi = bones.findIndex((b) => /handR/.test(b)), fx = new Set(bones.map((b, i) => (/(ringR|littleR)$/.test(b) ? i : -1)).filter((i) => i >= 0));   // 2026-12-12：薬指・小指の骨（読み込むときに足す）も、ゲームと同じ倍率で曲げて測る window.__dbgB = bones;
  const sk = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const sel = []; for (let i = 0; i < n; i++) { let w = 0; for (let k = 0; k < 4; k++) { const b = sk.getComponent(i, k); if (b === fi || b === hi || fx.has(b)) w += sw.getComponent(i, k); } if (w > 0.01) sel.push(i); }
  const selS = new Set(sel); const edges = new Set(); for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = idx[t + e], b = idx[t + (e + 1) % 3]; if (selS.has(a) || selS.has(b)) edges.add(a < b ? a + ',' + b : b + ',' + a); }
  const C = D.constructor; const pos = (f) => { for (const [nm, ax, k] of [['fingersR', C.FG_AX_R, 1], ['indexR', C.IX_AX_R, 1], ['thumbR', C.TH_AX_R, C.TH_K], ['ringR', C.FG_AX_R, 1.08], ['littleR', C.FG_AX_R, 1.18]]) { const r = D.b[nm]; if (!r) continue; r.bone.quaternion.copy(r.rest).multiply(new r.rest.constructor().setFromAxisAngle(ax, f * k)); } D.b.handR.bone.updateMatrixWorld(true); sm.skeleton.update(); const m = new Map(); for (const i of selS) { const v = new V(); sm.getVertexPosition(i, v); m.set(i, v); } for (const e of edges) { const [a, b] = e.split(',').map(Number); if (!m.has(a)) { const v = new V(); sm.getVertexPosition(a, v); m.set(a, v); } if (!m.has(b)) { const v = new V(); sm.getVertexPosition(b, v); m.set(b, v); } } return m; };
  const p0 = pos(0), p1 = pos(D.constructor.FG_GRIP);
  const st = [], wst = [], dl = []; for (const e of edges) { const [a, b] = e.split(',').map(Number); const l0 = p0.get(a).distanceTo(p0.get(b)), l1 = p1.get(a).distanceTo(p1.get(b)); st.push(l1 / Math.max(1e-6, l0)); wst.push([+(l1 / Math.max(1e-6, l0)).toFixed(2), a, b, +(l0 * 850).toFixed(1), +(l1 * 850).toFixed(1)]); dl.push((l1 - l0) * 850); }
  st.sort((a, b) => b - a);
  return { bones: [bones[fi], bones[hi]], verts: sel.length, edges: edges.size, over15: st.filter((x) => x > 1.5).length, over13: st.filter((x) => x > 1.3).length, worst: wst.sort((x, y) => y[0] - x[0]).slice(0, 6).map(([r, a, b, l0, l1]) => [r, l0 + '→' + l1 + 'mm', ...[a, b].map((i) => [0, 1, 2, 3].map((k) => bones[sk.getComponent(i, k)]?.replace(/^.*?(\w+)$/, '$1') + ':' + sw.getComponent(i, k).toFixed(2)).filter((x) => !x.endsWith(':0.00')).join(' '))]), growMmTop: dl.sort((x, y) => y - x).slice(0, 6).map((x) => +x.toFixed(1)), top: st.slice(0, 8).map((x) => +x.toFixed(2)) }; })));
await browser.close();
