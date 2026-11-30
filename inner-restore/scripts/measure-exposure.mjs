// 区域ごとの画面の明るさを測る（映像の仕上げあり・互換画質）。明るさのばらつきをそろえる係数を求め、全区域の一覧画像も作る。
//   npm run build のあと node scripts/measure-exposure.mjs [出力の一覧画像]
//   結果：区域ごとの平均の明るさ（0〜1、画面の中央部、HUD を除く）と、そろえる係数（目標 0.42、0.8〜1.25 に制限）
import { launch, ORIGIN, waitReady } from './lib-browser.mjs';
import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
const zones = ['retina', 'lens', 'photo', 'cilia', 'mucus', 'olfactory', 'bronchiole', 'alveolus', 'alvwall', 'villi', 'colon', 'crypt', 'valve', 'plaque', 'clot', 'endo', 'myo', 'scar', 'bbb', 'cortex', 'amyloid'];
const out = process.argv[2] ?? 'progress-src/zones-sheet.jpg', tmp = '/tmp/ir-exp'; fs.mkdirSync(tmp, { recursive: true });
const res = {};
for (const z of zones) {
  const { browser, page } = await launch({ width: 640, height: 360 });
  await page.goto(ORIGIN + `/?zone=${z}&noentry&still&expo=1`); await waitReady(page);
  await page.evaluate(() => { localStorage.setItem('ir.intro', 'off'); window.__begin(); const st = document.createElement('style'); st.textContent = '#ui > *:not(#nothing){visibility:hidden!important}'; document.head.appendChild(st); window.__force = { x: 0, y: 0, pitch: 0.2 }; window.__advance(30); });
  await page.waitForTimeout(2500);
  const png = `${tmp}/${z}.png`; await page.screenshot({ path: png });
  // 中央部の平均の明るさ（ffmpeg で 1×1 に縮める）
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', png, '-vf', 'crop=iw*0.7:ih*0.7,scale=1:1,format=gray', '-f', 'rawvideo', '-']);
  const L = raw[0] / 255; res[z] = { lum: Number(L.toFixed(3)), gain: Number(Math.min(1.25, Math.max(0.8, 0.42 / Math.max(0.05, L))).toFixed(2)) };
  console.log(z, JSON.stringify(res[z])); await browser.close();
}
fs.writeFileSync('Docs/build-sizes/zone-exposure.json', JSON.stringify(res, null, 1));
execFileSync('ffmpeg', ['-v', 'error', '-y', ...zones.flatMap((z) => ['-i', `${tmp}/${z}.png`]), '-filter_complex', `${zones.map((_, i) => `[${i}]scale=320:-1[v${i}]`).join(';')};${zones.map((_, i) => `[v${i}]`).join('')}xstack=inputs=${zones.length}:layout=${zones.map((_, i) => `${(i % 7) * 320}_${Math.floor(i / 7) * 180}`).join('|')}`, out]);
console.log('一覧', out);
