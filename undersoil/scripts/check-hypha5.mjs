// 菌糸の提案 5 つの確認：(1) 糖のしずくで細菌が菌糸を運ばれる (2) 根が出ると枝分かれが増える (3) 管の中を見る (4) 滑走の記録 (5) 空になった管の謎 → 図鑑の答え
import { launch, openPage, waitReady, ORIGIN } from './lib/browser.mjs';
const browser = await launch('webgl2'); const { page, logs } = await openPage(browser, { viewport: { width: 640, height: 360 } });
await page.goto(ORIGIN + '/?nopost&renderer=webgl2&tier=compat&scene=soil&fast=10'); await waitReady(page, 'ready', 400000);
const ev = (f, a) => page.evaluate(f, a); const steps = []; const ok = (n, v) => { steps.push(`${v ? 'OK ' : 'NG '} ${n}`); return v; };
const until = async (f, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(f)) return true; await page.waitForTimeout(1000); } return false; };
await ev(() => { const t = document.getElementById('tour'); if (t.textContent.includes('自分で動く')) t.click(); window.__game.hypha.grow = 1; });
await page.waitForTimeout(800);
// (5) 空の管のそばへ
await ev(() => { const g = window.__game; g.camera.position.copy(g.hypha.emptyAt[0]).add({ x: 0, y: 2, z: 0 }); });
ok('(5) 空の管のそばで「ふしぎ発見」', await until(() => document.querySelector('.nazo')?.classList.contains('on'), 30000));
await ev(() => document.querySelector('.nazo [data-a="zk"]').click()); await page.waitForTimeout(1500);
ok('(5) 図鑑に答え（問いかけ 2 つ）', await ev(() => [...document.querySelectorAll('dialog.zukan .zk-ask')].length >= 2));
await ev(() => document.querySelector('dialog.zukan [data-close]')?.click()); await page.waitForTimeout(500);
// (2) 根が出ると枝分かれが増える
const b0 = await ev(() => window.__game.hypha.branchesShown);
await ev(() => window.__game.setWetAll(1));
ok('(2) 根が出ると枝分かれが増える', await until(() => window.__game.hypha.branchesShown > 3, 120000));
// (1) 菌糸のそばで糖のしずく
await ev(() => { const g = window.__game; g.camera.position.copy(g.hypha.curve.getPointAt(0.35)).add({ x: 0, y: 1.2, z: 0 }); });
await page.waitForTimeout(800);
await ev(() => document.getElementById('sugarBtn').click());
ok('(1) 細菌が菌糸を運ばれ、種の近くに着く', await until(() => window.__game.hypha.arrived >= 1, 300000));
console.log('branches', b0, '→', await ev(() => window.__game.hypha.branchesShown), 'arrived', await ev(() => window.__game.hypha.arrived));
// (4) 滑走の記録：胞子のそばから種の近くまで
await ev(() => { const g = window.__game; g.camera.position.copy(g.hypha.curve.getPointAt(0.08)).add({ x: 0, y: 1.2, z: 0 }); }); await page.waitForTimeout(600);
await page.keyboard.press('KeyG'); await page.waitForTimeout(400);
// (3) 管の中を見る
await page.keyboard.press('KeyV'); await page.waitForTimeout(800);
ok('(3) 管の中を見る（本物の動画と見比べ）', await ev(() => document.getElementById('peekBtn').classList.contains('on') && document.body.classList.contains('compare')));
await page.keyboard.press('KeyV');
await ev(() => { const g = window.__game, c = window.__controls, t = g.hypha.curve.getTangentAt(0.1); c.yaw = Math.atan2(-t.x, -t.z); c.pitch = -0.2; });
await page.keyboard.down('KeyW');
ok('(4) 滑走の記録が残る', await until(() => { try { return Number.isFinite(Number(localStorage.getItem('undersoil.rideBest') ?? NaN)); } catch { return false; } }, 120000));
await page.keyboard.up('KeyW');
console.log('record', await ev(() => localStorage.getItem('undersoil.rideBest')), 'toast', await ev(() => document.querySelector('.tool-toast')?.textContent));
await ev(() => document.getElementById('notebook').click()); await page.waitForTimeout(800);
ok('(4) 観察ノートに滑走の記録', await ev(() => !!document.querySelector('dialog.notebook[open] .nb-ride')));
console.log(steps.join('\n')); console.log('errors=', JSON.stringify(logs.errors.slice(0, 3)));
await browser.close(); process.exit(steps.some((s) => s.startsWith('NG')) || logs.errors.length ? 1 : 0);
