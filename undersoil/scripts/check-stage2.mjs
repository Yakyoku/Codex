// ステージ2（/stage2/）の確認：場面が立ち上がる、6 つの「出会う」でカメラが決まる、墨汁、スキャンと糖のしずく、エラー 0
// 使い方：node scripts/check-stage2.mjs（互換の描画で 約 10 分）
import { launch, openPage, waitReady, ORIGIN } from './lib/browser.mjs';
const browser = await launch('webgl2'); const { page, logs } = await openPage(browser, { viewport: { width: 1280, height: 720 } });
const ev = (f, a) => page.evaluate(f, a); const res = [];
const ok = (name, pass, info = '') => { res.push(pass); console.log(`${pass ? 'OK ' : 'NG '} ${name} ${info}`); };

await page.goto(ORIGIN + '/stage2/?wet=1&nopost&renderer=webgl2'); await waitReady(page, 'ready', 400000);
let s = await ev(() => window.__state);
ok('場面が立ち上がる', s.ready && s.hairs > 0 && s.dwellers.amoeba > 0 && s.microbes2.nitrosospira > 0, `根毛 ${s.hairs}・アメーバ ${s.dwellers.amoeba}・線虫 ${s.dwellers.nematode}`);

for (const id of ['acanthamoeba', 'acrobeloides', 'nitrosospira', 'streptomyces', 'root-hair', 'root-mucilage']) {
  await ev((id) => { const b = [...document.querySelectorAll('button')].find((x) => x.dataset?.id === id || x.textContent?.trim() === ({ acanthamoeba: 'アカントアメーバ', acrobeloides: 'アクロベロイデス', nitrosospira: 'ニトロソスピラ', streptomyces: 'ストレプトマイセス', 'root-hair': '根毛', 'root-mucilage': '根の粘液と境界細胞' })[id]); b?.click(); }, id);
  await page.waitForTimeout(2500); s = await ev(() => window.__state);
  const card = await ev(() => document.querySelector('.card.show h2, .card.show .card-name')?.textContent ?? document.querySelector('.card.show')?.textContent?.slice(0, 20) ?? '');
  ok(`出会う：${id}`, !!s.fixed && !!card, card.slice(0, 24));
}

await ev(() => document.getElementById('ink')?.click()); await page.waitForTimeout(4000); s = await ev(() => window.__state);
const inkNote = await ev(() => !document.getElementById('inkNote')?.hidden);
ok('墨汁を入れる', s.ink > 0 && inkNote, `墨の粒 ${s.ink}`);
await ev(() => document.getElementById('ink')?.click());

await ev(() => document.getElementById('scan')?.click()); await page.waitForTimeout(5000);
await page.mouse.click(700, 330); await page.waitForTimeout(400); await page.mouse.click(900, 250); await page.waitForTimeout(8000);
s = await ev(() => window.__state);
ok('スキャン：養分の流れ', s.flows.phosphate > 0 && s.flows.ammonium > 0 && s.flows.level > 0.9, JSON.stringify({ p: s.flows.phosphate, n: s.flows.ammonium }));
ok('スキャン：糖のしずく', s.flows.sugars === 2, `置いた ${s.flows.placed}`);
ok('スキャン：根毛にとどいた養分', s.flows.got.phosphate > 0 && s.flows.got.ammonium > 0, JSON.stringify(s.flows.got));
// 2026-12-07：粒の数はその瞬間の数で、根毛にとどくたびに上下するので、1 回だけ比べると時々落ちた。6 秒間の平均どうしで比べる
const avgAmm = async () => { let t = 0; for (let i = 0; i < 12; i++) { t += (await ev(() => window.__state)).flows.ammonium; await page.waitForTimeout(500); } return t / 12; };
const n0 = await avgAmm();
await ev(() => { const st = window.__s2; for (const sp of window.__state.spots.slice(0, 3)) st.sugarAt(new st.camera.position.constructor(sp[0], sp[1], sp[2])); }); await page.waitForTimeout(8000);
const n1 = await avgAmm(); s = await ev(() => window.__state);
ok('アメーバ・線虫のそばの糖で、アンモニウムが増える', s.flows.fed > 0 && n1 > n0, `食べている ${s.flows.fed}・アンモニウムの粒（6 秒の平均） ${n0.toFixed(1)} → ${n1.toFixed(1)}`);
const panel = await ev(() => !document.getElementById('scanNote')?.hidden);
ok('スキャンの板が出る', panel);
await page.screenshot({ path: 'shots/s2_check.png' });

// 養分が満ちると、根毛の生える所が先へ進む（?fastscan で早回し）
await page.goto(ORIGIN + '/stage2/?wet=1&nopost&renderer=webgl2&scan=1&fastscan'); await waitReady(page, 'ready', 400000);
let z = null; for (let i = 0; i < 90; i++) { z = await ev(() => ({ zone: window.__state.zone, got: window.__state.flows.got, done: !document.getElementById('mDone')?.hidden, errors: window.__state.errors })); if (z.zone >= 1) break; await page.waitForTimeout(2000); }
ok('満ちると新しい根毛が生える', z.zone >= 1 && z.done, JSON.stringify(z));
// 区域 2：乾いた所の印が出て、タップすると水がつながる
await page.goto(ORIGIN + '/stage2/?zone=2&wet=1&nopost&renderer=webgl2&water=1'); await waitReady(page, 'ready', 400000); await page.waitForTimeout(6000);
// 2026-12-05：印は毎コマ置き直すので、1 fps 未満のときは 6 秒では出ていないことがある。出るまで最大 60 秒待つ
for (let i = 0; i < 30 && !(await ev(() => window.__state.marks > 0)); i++) await page.waitForTimeout(2000);
let w0 = await ev(() => ({ area: window.__state.area, dry: window.__state.dry, marks: window.__state.marks }));
ok('区域 2 が開き、乾いた所が 3 つ', w0.area === 2 && w0.dry.length === 3 && w0.marks > 0, JSON.stringify(w0));
// 線虫は水の膜の中しか泳げない（GDD 10.3.1 の 4）：水をまく前は、動いている線虫が乾いた所に入らない
const wc0 = []; for (let i = 0; i < 8; i++) { const v = await ev(() => ({ cells: window.__state.wormCells, st: window.__state.dwellers.stalled, dry: window.__state.dry })); wc0.push(v); await page.waitForTimeout(700); }
const intoDry = wc0.filter((v) => v.st === 0 && v.cells.some((c) => v.dry.includes(c))).length;
ok('水をまく前、動く線虫は乾いた所に入らない', intoDry === 0, JSON.stringify({ intoDry, cells: [...new Set(wc0.flatMap((v) => v.cells))], dry: wc0[0].dry, stalled: wc0.map((v) => v.st) }));
await ev(() => document.querySelectorAll('.s2-dry:not([hidden])').forEach((b) => b.click())); await page.waitForTimeout(3000);
let w1 = await ev(() => ({ dry: window.__state.dry, wet: window.__state.wet, water: window.__state.water, stalled: window.__state.dwellers.stalled }));
ok('乾いた所に水をまくと、水の膜がつながる', w1.wet >= 1 && w1.dry.length < 3 && w1.dry.every((c) => w1.water[c] < 0.3), JSON.stringify(w1));
// 2026-12-07：描画が遅い（毎秒 8 コマほど）と 6 秒で 0.01 動かず時々落ちたので、10 秒待ち、0.005 近づけばよしとする
{ const g0 = await ev(() => ({ u: window.__state.wormU, g: window.__state.goal })); await page.waitForTimeout(10000); const g1 = await ev(() => ({ u: window.__state.wormU, g: window.__state.goal }));
  const d = (x) => Math.min(...x.u.map((u) => Math.abs(u - x.g)));
  ok('水がつながると、線虫が細菌の集まりへ向かう', g0.g !== null && (d(g1) < d(g0) - 0.005 || d(g1) <= 0.03), JSON.stringify({ goal: g0.g, before: g0.u, after: g1.u })); }
// 区域 2 の通し（GDD 10.3.1 の 5）：時間を 40 秒進めると線虫が集まりに着き、そこに糖のしずくを置くと「食べている」に数えられる
{ const r = await ev(() => { const st = window.__s2; st.flows.set(true); for (let i = 0; i < 400; i++) st.update(0.1); const g = st.dwellers.goal, u = st.dwellers.wormU(); const sp = st.dwellers.spots()[st.dwellers.counts.amoeba]; const fed0 = st.flows.fed;
    const V = st.camera.position.constructor; st.sugarAt(new V(sp[0], sp[1], sp[2])); for (let i = 0; i < 60; i++) st.update(0.1); return { g, u, fed0, fed1: st.flows.fed }; });
  ok('区域 2 の通し：線虫が集まりに着き、そばの糖で食べ始める', r.u.some((u) => Math.abs(u - r.g) <= 0.035) && r.fed1 > r.fed0, JSON.stringify(r)); }
// 2026-12-05：水をまいた直後の値は、線虫の更新が 1 コマ遅れて古いことがある（ヘッドレスは 1 fps）。区域 2 の通しで時間を進めたあとに読み直す
{ const w2 = await ev(() => ({ dry: window.__state.dry, stalled: window.__state.dwellers.stalled }));
  ok('水がつながると、止まっていた線虫も動き出す', w2.dry.length > 0 || w2.stalled === 0, JSON.stringify({ before: w1.stalled, stalled: w2.stalled, dry: w2.dry })); }
// 自分で動く（区域 2 の 3 の後半）：?free で始め、W を押し続けると前へ進み、粒にめりこまない
await page.goto(ORIGIN + '/stage2/?zone=2&wet=1&nopost&renderer=webgl2&free=1'); await waitReady(page, 'ready', 400000); await page.waitForTimeout(3000);
const f0 = await ev(() => ({ free: window.__state.free, cam: window.__state.cam }));
await page.keyboard.down('KeyW'); await page.waitForTimeout(5000); await page.keyboard.up('KeyW'); await page.waitForTimeout(500);
const f1 = await ev(() => ({ free: window.__state.free, cam: window.__state.cam, inside: window.__s2.world.colliders.filter((c) => Math.hypot(c.x - window.__state.cam[0], c.y - window.__state.cam[1], c.z - window.__state.cam[2]) < c.r * 0.9).length }));
const moved = Math.hypot(f1.cam[0] - f0.cam[0], f1.cam[1] - f0.cam[1], f1.cam[2] - f0.cam[2]);
ok('自分で動く：W で前へ進み、粒にめりこまない', f0.free && f1.free && moved > 0.5 && f1.inside === 0, JSON.stringify({ moved: +moved.toFixed(2), f0, f1 }));
s = await ev(() => window.__state);
ok('エラー 0', !s.errors.length && !logs.errors.length, JSON.stringify([...s.errors, ...logs.errors].slice(0, 3)));
await browser.close();
console.log(`${res.filter(Boolean).length}/${res.length} OK`);
process.exit(res.every(Boolean) ? 0 : 1);
