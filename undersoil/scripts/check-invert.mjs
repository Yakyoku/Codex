// 操作：見回しの上下の反転（設定「見回すときの上下」）。マウスで下へドラッグしたとき、ふつうは下を向き、反転では上を向く
//   node scripts/check-invert.mjs
import { launch, openPage, waitReady, ORIGIN } from './lib/browser.mjs';
const browser = await launch('webgl2'); const steps = []; const ok = (n, v) => { steps.push(`${v ? 'OK ' : 'NG '} ${n}`); return v; }; let errs = [];
for (const inv of ['off', 'on']) {
  const { page, logs } = await openPage(browser, { viewport: { width: 960, height: 540 } });
  await page.addInitScript((v) => { if (v === 'on') localStorage.setItem('undersoil.invert', 'on'); }, inv);
  await page.goto(ORIGIN + '/?renderer=webgl2&tier=compat'); await waitReady(page, 'ready', 400000);
  await page.evaluate(() => { document.querySelector('#start,#begin,.start button,[data-start]')?.click(); });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { const t = document.getElementById('tour'); if (t.textContent.includes('自分で動く')) t.click(); document.querySelector('.guide')?.click(); document.querySelector('.card .skip')?.click(); window.__controls.pitch = 0; });
  await page.waitForTimeout(1500);
  const p0 = await page.evaluate(() => window.__controls.pitch);
  await page.mouse.move(600, 200); await page.mouse.down(); for (let k = 1; k <= 10; k++) { await page.mouse.move(600, 200 + k * 12); await page.waitForTimeout(60); } await page.mouse.up(); await page.waitForTimeout(1500);
  const p1 = await page.evaluate(() => window.__controls.pitch);
  ok(inv === 'off' ? 'ふつう：下へドラッグで下を向く' : '反転：下へドラッグで上を向く', inv === 'off' ? p1 < p0 - 0.05 : p1 > p0 + 0.05);
  if (inv === 'on') { await page.evaluate(() => document.getElementById('settings').click()); await page.waitForTimeout(800); const r = await page.evaluate(() => [!!document.querySelector('dialog.settings[open]'), document.querySelector('dialog.settings[open]')?.textContent.includes('見回すときの上下'), document.querySelector('input[name=invert][value=on]')?.checked]); ok('設定に「見回すときの上下」', r[1] && r[2]); }
  errs = errs.concat(logs.errors); await page.close();
}
console.log(steps.join('\n')); console.log('errors=', JSON.stringify(errs.slice(0, 3)));
await browser.close(); process.exit(steps.some((s) => s.startsWith('NG')) || errs.length ? 1 : 0);
