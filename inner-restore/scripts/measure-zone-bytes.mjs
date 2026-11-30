// 区域ごとに、初めて開いたときに読み込む量を数える（予算表の「ステージごとの追加 30MB 以内」と比べる）。
//   npm run build のあと node scripts/measure-zone-bytes.mjs　→ 区域ごとの合計と、内訳（プログラム・模型・音・画像・声・フォント）
import { launch, ORIGIN, waitReady } from './lib-browser.mjs';
const zones = ['retina', 'lens', 'photo', 'cilia', 'mucus', 'olfactory', 'bronchiole', 'alveolus', 'alvwall', 'villi', 'colon', 'crypt', 'valve', 'plaque', 'clot', 'endo', 'myo', 'scar', 'bbb', 'cortex', 'amyloid'];
const kind = (u) => /\/voice\//.test(u) ? 'voice' : /\.(js|css|html)$/.test(u) ? 'program' : /\.glb$/.test(u) ? 'mesh' : /\.(m4a|mp3)$/.test(u) ? 'audio' : /\.(webp|png|jpe?g)$/.test(u) ? 'image' : /\.woff2$/.test(u) ? 'font' : 'other';
const rows = [];
for (const z of zones) {
  const { browser, page } = await launch({ width: 480, height: 270 });
  const sum = {}; page.on('response', async (r) => { try { const b = await r.body(); const k = kind(new URL(r.url()).pathname); sum[k] = (sum[k] ?? 0) + b.length; } catch { /* 読めない応答 */ } });
  await page.goto(ORIGIN + `/?zone=${z}&noentry&post=off`); await waitReady(page);
  await page.evaluate(() => window.__begin()); await page.waitForTimeout(1500);
  const total = Object.values(sum).reduce((a, b) => a + b, 0);
  rows.push({ zone: z, MB: Number((total / 1e6).toFixed(2)), ...Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, Number((v / 1e6).toFixed(2))])) });
  console.log(JSON.stringify(rows.at(-1))); await browser.close();
}
const max = rows.reduce((a, b) => (b.MB > a.MB ? b : a));
console.log(`いちばん多い区域：${max.zone} ${max.MB}MB（予算 30MB）`);
