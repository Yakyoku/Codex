// 端末（OS）の見やすさの設定に合わせて始まるかを確かめる（定期実行㉖）
//   npm run build のあと node scripts/check-os-prefs.mjs
//   ①「動きを減らす」「コントラストを上げる」の端末 → おだやか表示・高コントラストが最初からオン
//   ② 何も選んでいない端末 → どちらもオフ  ③ 自分で選んだ設定は、端末の設定より優先
import { launch, ORIGIN, waitReady } from './lib-browser.mjs';
const cases = [
  ['端末で両方オン', { reducedMotion: 'reduce', contrast: 'more' }, null, { calm: true, hc: true }],
  ['端末で何もなし', { reducedMotion: 'no-preference', contrast: 'no-preference' }, null, { calm: false, hc: false }],
  ['端末で両方オン・自分でオフを選んだ', { reducedMotion: 'reduce', contrast: 'more' }, { 'ir.calm': '0', 'ir.hc': '0' }, { calm: false, hc: false }],
];
let bad = 0;
for (const [name, ctxOpts, saved, want] of cases) {
  const { browser, page, logs } = await launch({ width: 640, height: 360, ctxOpts });
  await page.goto(ORIGIN + '/?post=off'); await waitReady(page);
  await page.evaluate((saved) => { localStorage.clear(); for (const [k, v] of Object.entries(saved ?? {})) localStorage.setItem(k, v); }, saved);
  await page.reload(); await waitReady(page);
  const got = await page.evaluate(() => ({ calm: document.body.classList.contains('calm'), hc: document.body.classList.contains('hc'), calmSel: document.getElementById('o-calm').value, hcSel: document.getElementById('o-hc').value }));
  const ok = got.calm === want.calm && got.hc === want.hc && got.calmSel === (want.calm ? '1' : '0') && got.hcSel === (want.hc ? '1' : '0') && !logs.errors.length; if (!ok) bad++;
  console.log(JSON.stringify({ case: name, ok, got, errors: logs.errors.slice(0, 2) }));
  await browser.close();
}
console.log(bad ? `NG ${bad}` : 'すべて合格'); process.exit(bad ? 1 : 0);
