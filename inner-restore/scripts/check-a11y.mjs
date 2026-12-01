// 見やすさ・読み上げ機能・キーボード操作への配慮を、axe-core で点検する（タイトル・設定・一時停止・図鑑）。
//   npm install --no-save axe-core@4.10.2 のあと、npm run build → node scripts/check-a11y.mjs
import { launch, ORIGIN, waitReady } from './lib-browser.mjs';
import fs from 'node:fs';
const axe = fs.readFileSync('node_modules/axe-core/axe.min.js', 'utf8');
const { browser, page } = await launch({ width: 1100, height: 800 });
await page.goto(ORIGIN + '/?zone=villi&noentry&post=off'); await waitReady(page);
const run = async (label, prep) => {
  await page.evaluate(prep); await page.waitForTimeout(600); await page.addScriptTag({ content: axe });
  const r = await page.evaluate(async () => { const res = await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'], resultTypes: ['violations'] }); return res.violations.map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, help: v.help, eg: v.nodes.slice(0, 2).map((x) => x.target.join(' ')) })); });
  console.log(`== ${label}：違反 ${r.length} 種`); for (const v of r) console.log(JSON.stringify(v)); return r.length;
};
let total = 0;
total += await run('タイトル', () => {});
total += await run('設定', () => document.getElementById('b-settings').click());
total += await run('遊ぶ画面＋一時停止', () => { document.getElementById('s-close').click(); window.__begin(); document.getElementById('b-pause').click(); });
total += await run('図鑑', () => { document.getElementById('p-atlas').click(); });
console.log(total ? `違反あり（${total}）` : '違反なし'); await browser.close();
