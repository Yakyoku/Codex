// 提案 5 つ（第 2 弾）：ヒントの地図、図鑑完成の「土の一年」、これまでの記録、雨のあとの特別な出会い、2人で交代クイズ
import { launch, openPage, waitReady, ORIGIN } from './lib/browser.mjs';
const browser = await launch('webgl2'); const steps = []; const ok = (n, v) => { steps.push(`${v ? 'OK ' : 'NG '} ${n}`); return v; }; const errs = [];
const prep = () => { localStorage.setItem('undersoil.met', JSON.stringify(['colpoda', 'paramacrobiotus-metropolitanus'])); localStorage.setItem('undersoil.records', JSON.stringify([{ d: '2026-11-30T10:00:00Z', min: 12.5, links: 14, awakened: 9, carried: 6, met: 12, tasks: 3, found: 2 }, { d: '2026-11-29T10:00:00Z', min: 10.1, links: 11, awakened: 7, carried: 0, met: 9, tasks: 1, found: 1 }])); };
{ const { page, logs } = await openPage(browser, { viewport: { width: 640, height: 360 }, initScript: `(${prep})()` });
  await page.goto(ORIGIN + '/?nopost&renderer=webgl2&tier=compat&scene=soil&fast=8'); await waitReady(page, 'ready', 400000);
  const ev = (f) => page.evaluate(f); const until = async (f, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(f)) return true; await page.waitForTimeout(1000); } return false; };
  await ev(() => { const t = document.getElementById('tour'); if (t.textContent.includes('自分で動く')) t.click(); }); await page.waitForTimeout(1500);
  ok('ヒントの地図：まだの区域に「？」', await until(() => document.querySelectorAll('.minimap .mm-hint').length >= 2, 30000));
  await ev(() => window.dispatchEvent(new CustomEvent('undersoil:year')));
  ok('土の一年：夏から始まる', await until(() => document.querySelector('.year-cap.on')?.textContent.includes('夏'), 20000));
  ok('土の一年：春まで進んで、元の土に戻る', await until(() => document.querySelector('.tool-toast')?.textContent.includes('ひとめぐり'), 240000));
  await ev(() => document.getElementById('notebook').click()); await page.waitForTimeout(800);
  ok('これまでの記録と、前の回とのちがい（▲）', await ev(() => !!document.querySelector('dialog.notebook[open] .nb-recs .up')));
  await ev(() => document.querySelector('dialog.notebook[open] [data-quiz2]')?.click()); await page.waitForTimeout(500);
  const t1 = await ev(() => document.querySelector('.nb-turn b')?.textContent);
  const r0 = await ev(() => { const b = document.querySelector('dialog.notebook[open] .nb-choice'); b?.click(); return [document.querySelectorAll('.nb-choice').length, b?.textContent, document.querySelector('dialog.notebook[open] .nb-res')?.textContent]; }); console.log('click', JSON.stringify(r0)); await page.waitForTimeout(6000);
  await until(() => document.querySelector('.nb-turn b')?.textContent === '2ばんの人', 30000);
  const t2 = await ev(() => document.querySelector('.nb-turn b')?.textContent);
  console.log('quiz', JSON.stringify({ t1, t2, dis: await ev(() => document.querySelector('[data-quiz2]')?.disabled ?? 'none'), h: await ev(() => document.querySelector('dialog.notebook[open] h2')?.textContent) }));
  ok('2人で交代クイズ：答える人が入れかわる', t1 === '1ばんの人' && t2 === '2ばんの人');
  errs.push(...logs.errors); await page.close(); }
{ const { page, logs } = await openPage(browser, { viewport: { width: 640, height: 360 } });
  await page.goto(ORIGIN + '/?nopost&renderer=webgl2&tier=compat&scene=soil&cond=rain&fast=8'); await waitReady(page, 'ready', 400000);
  const ev = (f) => page.evaluate(f); const until = async (f, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(f)) return true; await page.waitForTimeout(1000); } return false; };
  await ev(() => { const t = document.getElementById('tour'); if (t.textContent.includes('自分で動く')) t.click(); }); await page.waitForTimeout(1500);
  await ev(() => { const g = window.__game, o = g.scene.getObjectByName('divcyst'); g.camera.position.copy(o.position).add({ x: 0, y: 2, z: 7 }); });
  ok('雨のあとの特別な出会い：殻の中で分かれるコルポダ', await until(() => document.querySelector('.nazo.on')?.textContent.includes('雨のあとの特別'), 60000));
  errs.push(...logs.errors); }
console.log(steps.join('\n')); console.log('errors=', JSON.stringify(errs.slice(0, 3)));
await browser.close(); process.exit(steps.some((s) => s.startsWith('NG')) || errs.length ? 1 : 0);
