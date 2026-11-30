// 提案 5 つ（寄り道の謎・観察の課題・ちがう条件・記録カード・VR を家族で）のうち、画面版で確かめられるもの
import { launch, openPage, waitReady, ORIGIN } from './lib/browser.mjs';
const browser = await launch('webgl2'); const steps = []; const ok = (n, v) => { steps.push(`${v ? 'OK ' : 'NG '} ${n}`); return v; }; const errs = [];
{ const { page, logs } = await openPage(browser, { viewport: { width: 640, height: 360 } });
  await page.goto(ORIGIN + '/?nopost&renderer=webgl2&tier=compat&scene=soil&fast=8'); await waitReady(page, 'ready', 400000);
  const ev = (f) => page.evaluate(f); const until = async (f, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(f)) return true; await page.waitForTimeout(1000); } return false; };
  await ev(() => { const t = document.getElementById('tour'); if (t.textContent.includes('自分で動く')) t.click(); }); await page.waitForTimeout(1500);
  // 謎：眠っている芽胞（区画 3 番目＝2）
  await ev(() => { const g = window.__game; g.camera.position.copy(g.world.cellCenter(2)); });
  ok('寄り道の謎：眠っている芽胞', await until(() => document.querySelector('.nazo.on')?.textContent.includes('芽胞'), 60000));
  await ev(() => document.querySelector('.nazo.on [data-a="zk"]').click()); await page.waitForTimeout(1500);
  ok('見つけると、図鑑の問いかけが増える', await ev(() => [...document.querySelectorAll('dialog.zukan .zk-ask')].length >= 2));
  await ev(() => document.querySelector('dialog.zukan [data-close]')?.click());
  // 謎：乾眠したクマムシのたる
  await ev(() => { const g = window.__game; g.camera.position.copy(g.tardigrade.group.getWorldPosition(g.camera.position.clone())).add({ x: 0, y: 4, z: 6 }); });
  ok('寄り道の謎：クマムシのたる', await until(() => document.querySelector('.nazo.on')?.textContent.includes('樽'), 60000));
  await ev(() => document.querySelector('.nazo.on [data-a="x"]').click());
  // 観察の課題：コルポダを近くで見つづける
  await ev(() => window.__game.setWetAll(1)); await page.waitForTimeout(1500);
  await ev(() => { window.__keepC = setInterval(() => { const g = window.__game, p = g.creatures.nearest(g.camera.position); if (p) g.camera.position.copy(p).add({ x: 0, y: 2, z: 6 }); }, 300); });
  ok('観察の課題：コルポダを 10 秒', await until(() => JSON.parse(localStorage.getItem('undersoil.tasks') ?? '[]').includes('colpoda'), 180000));
  await ev(() => clearInterval(window.__keepC));
  await ev(() => document.getElementById('notebook').click()); await page.waitForTimeout(800);
  ok('観察ノートに課題とスタンプ', await ev(() => !!document.querySelector('dialog.notebook[open] .nb-tasks .ok')));
  errs.push(...logs.errors); await page.close(); }
{ const { page, logs } = await openPage(browser, { viewport: { width: 640, height: 360 } });
  await page.goto(ORIGIN + '/?nopost&renderer=webgl2&tier=compat&scene=soil&cond=summer'); await waitReady(page, 'ready', 400000);
  await page.waitForTimeout(3000);
  ok('ちがう条件：夏の乾き（乾きが強い）', await page.evaluate(() => window.__game.world.grid.cells.every((c) => Math.abs(c.dryness - 1.8) < 1e-6)));
  errs.push(...logs.errors); await page.close(); }
console.log(steps.join('\n')); console.log('errors=', JSON.stringify(errs.slice(0, 3)));
await browser.close(); process.exit(steps.some((s) => s.startsWith('NG')) || errs.length ? 1 : 0);
