// 持ち主の確認待ちの一覧のうち、自分で確かめられるものをまとめて確かめる（2026-12-01）
import { readFileSync, writeFileSync } from 'node:fs';
import { launch, openPage, waitReady, ORIGIN } from './lib/browser.mjs';
const browser = await launch('webgl2'); const steps = []; const ok = (n, v) => { steps.push(`${v ? 'OK ' : 'NG '} ${n}`); return v; }; const errs = [];
const prep = () => { localStorage.setItem('undersoil.met', JSON.stringify(['colpoda', 'paramacrobiotus-metropolitanus', 'bacillus-subtilis'])); };
const { page, logs } = await openPage(browser, { viewport: { width: 800, height: 450 }, initScript: `(${prep})()` });
await page.goto(ORIGIN + '/?nopost&renderer=webgl2&tier=compat&scene=soil&fast=8'); await waitReady(page, 'ready', 400000);
const ev = (f, a) => page.evaluate(f, a); const until = async (f, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(f)) return true; await page.waitForTimeout(1000); } return false; };
await ev(() => { const t = document.getElementById('tour'); if (t.textContent.includes('自分で動く')) t.click(); }); await page.waitForTimeout(1500);
// 地図を押すと、その場所へ向かう：地図の右端（種の側）を押す
const x0 = await ev(() => window.__game.camera.position.x);
await ev(() => { const svg = document.querySelector('.minimap svg'), r = svg.getBoundingClientRect(); document.querySelector('.minimap').dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.right - 30, clientY: r.top + r.height * 0.6 })); });
ok('地図を押すと、その場所へ向かう', await until(() => window.__game.camera.position.x > 0 && Math.abs(window.__game.camera.position.x - 0) > 10, 120000));
console.log('map x', x0, '→', await ev(() => window.__game.camera.position.x.toFixed(1)));
// 観察ノート：部分の名前クイズを最後まで（まちがえた問題はもう一度出る）→ スタンプ
await ev(() => { const t = document.getElementById('tour'); if (t.textContent.includes('自分で動く')) t.click(); });
await ev(() => document.getElementById('notebook').click()); await page.waitForTimeout(800);
await ev(() => document.querySelector('dialog.notebook[open] [data-quiz]').click());
for (let i = 0; i < 80; i++) { const done = await ev(() => { const d = document.querySelector('dialog.notebook[open]'); if (d?.querySelector('h2')?.textContent.includes('全問正解')) return true; const b = [...(d?.querySelectorAll('.nb-choice:not([disabled])') ?? [])]; if (b.length) b[Math.floor(Math.random() * b.length)].click(); return false; }); if (done) break; await page.waitForTimeout(2500); }
ok('クイズを最後まで解くと、スタンプ', await ev(() => Number(localStorage.getItem('undersoil.stamps') ?? 0) >= 1));
// 自分の観察を書く
await ev(() => document.querySelector('dialog.notebook[open] [data-back]')?.click()); await page.waitForTimeout(500);
await ev(() => document.querySelector('dialog.notebook[open] [data-notes]')?.click()); await page.waitForTimeout(500);
await ev(() => { const ta = document.querySelector('dialog.notebook[open] textarea'); ta.value = '殻にこもったコルポダを見た'; document.querySelector('dialog.notebook[open] [data-save]').click(); });
ok('自分の観察を書いて残す', await ev(() => (localStorage.getItem('undersoil.notes') ?? '').includes('コルポダ')));
await ev(() => [...document.querySelectorAll('dialog')].forEach((d) => d.open && d.close()));
// 本物の姿：乾眠から戻るクマムシの動画（2 本目）
await ev(() => window.__scopeShow?.('paramacrobiotus-metropolitanus'));
// 設定：進み具合の書き出し・読みこみ
await ev(() => document.getElementById('settings').click());
const dl = page.waitForEvent('download', { timeout: 30000 }).catch(() => null);
await ev(() => document.querySelector('dialog.settings[open] [data-exp]').click());
const d = await dl; let saved = null; if (d) { const p = await d.path(); saved = JSON.parse(readFileSync(p, 'utf8')); }
ok('進み具合を書き出す（ファイル）', !!saved && saved.app === 'undersoil' && !!saved.data['undersoil.notes']);
if (saved) { saved.data['undersoil.stamps'] = '5'; const f = '/tmp/claude-0/-home-user-Codex/2bf1ed82-0b59-595d-8173-e0a4244bab37/scratchpad/save-test.json'; writeFileSync(f, JSON.stringify(saved));
  await page.setInputFiles('dialog.settings[open] input[data-imp]', f).catch((e) => console.log('imp', e.message));
  ok('進み具合を読みこむ（別の端末へ運ぶ）', await until(() => localStorage.getItem('undersoil.stamps') === '5', 20000)); }
console.log(steps.join('\n')); console.log('errors=', JSON.stringify([...errs, ...logs.errors].slice(0, 3)));
await browser.close(); process.exit(steps.some((s) => s.startsWith('NG')) ? 1 : 0);
