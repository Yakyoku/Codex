// M3 の見直し用：ステージ1の場面を、はじめから終わりまで順に撮る（1 回の読み込みで、状態を変えながら）。
//   node scripts/shot-tour.mjs <名前の頭> [tier=mobile-high] [幅 高さ]
import { launch, openPage, waitReady, ORIGIN } from './lib/browser.mjs';
const [pre = 'tour', tier = 'mobile-high', w = '960', h = '540'] = process.argv.slice(2);
const browser = await launch('webgl2'); const { page, logs } = await openPage(browser, { viewport: { width: +w, height: +h } });
const out = (n) => new URL(`../shots/${pre}_${n}.png`, import.meta.url).pathname;
const ev = (f, a) => page.evaluate(f, a); const snap = async (n, wait = 3500) => { await page.waitForTimeout(wait); await page.screenshot({ path: out(n), timeout: 180000 }).catch((e) => console.log('shot', n, e.message)); console.log('shot', n); };
await page.goto(ORIGIN + `/?renderer=webgl2&tier=${tier}`); await waitReady(page, 'ready', 400000);
await snap('01_start', 1500);
await ev(() => document.querySelector('#start,#begin,.start button,[data-start]')?.click()); await snap('02_entrance');
// 自分で動く（道しるべとボタンが出る）
await ev(() => { const t = document.getElementById('tour'); if (t.textContent.includes('自分で動く')) t.click(); }); await snap('03_free');
await ev(() => document.getElementById('scanBtn').click()); await snap('04_scan');
// 区域 A：水をまいて、細菌が目覚める
await ev(() => { const g = window.__game; for (let c = 0; c < 5; c++) { g.world.grid.addWater(c, 1); if (c) g.world.grid.link(c - 1, c); } g.camera.position.copy(g.world.cellCenter(3)); }); await snap('05_zoneA', 6000);
// 区域 B：泳ぐ道とコルポダ
await ev(() => { const g = window.__game; g.setWetAll(0.8); g.camera.position.copy(g.world.cellCenter(6)); }); await snap('06_zoneB', 6000);
// 菌糸
await ev(() => { const g = window.__game, h = g.hypha; h.grow = 1; const p = h.curve.getPointAt(0.5); g.camera.position.copy(p).add({ x: 2, y: 2, z: 4 }); const c = window.__controls, d = p.clone().sub(g.camera.position); c.yaw = Math.atan2(-d.x, -d.z); c.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); }); await snap('07_hypha', 5000);
// 区域 C：種の岸
await ev(() => { const g = window.__game, c = window.__controls; g.camera.position.copy(g.seed.position).add({ x: -60, y: 4, z: 6 }); const d = g.seed.position.clone().sub(g.camera.position); c.yaw = Math.atan2(-d.x, -d.z); c.pitch = 0; }); await snap('08_seed', 6000);
// 山場：乾きの風
await ev(() => { window.__game.camera.position.copy(window.__game.world.cellCenter(8)); window.__tools?.startWind?.(); }); await snap('09_wind', 4000);
// 地上：芽生え
await ev(() => document.getElementById('sprout')?.click()); await snap('09b_surface', 9000);
await ev(() => document.getElementById('sprout')?.click());
// 図鑑・観察ノート・設定
await ev(() => document.getElementById('zukan').click()); await snap('10_zukan', 4000); await ev(() => document.querySelector('dialog.zukan [data-close]')?.click());
await ev(() => document.getElementById('notebook').click()); await snap('11_notebook', 1500); await ev(() => [...document.querySelectorAll('dialog.notebook')].find((d) => d.open)?.close());
await ev(() => document.getElementById('settings').click()); await snap('12_settings', 1500); await ev(() => document.querySelector('dialog.settings[open]')?.close());
console.log('errors=', JSON.stringify(logs.errors.slice(0, 3)));
await browser.close();
