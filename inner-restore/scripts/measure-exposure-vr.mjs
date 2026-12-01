// VR 版の区域ごとの画面の明るさを測り、そろえる露出（toneMappingExposure）を求める。VR 版は後処理がないので、画面版の係数とは別に測る。
//   npm run build のあと node scripts/measure-exposure-vr.mjs　→ Docs/build-sizes/zone-exposure-vr.json（目標の明るさ 0.42、0.7〜1.8 に制限）
import { launch, ORIGIN, waitReady } from './lib-browser.mjs';
import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
const zones = ['retina', 'lens', 'photo', 'cilia', 'mucus', 'olfactory', 'bronchiole', 'alveolus', 'alvwall', 'villi', 'colon', 'crypt', 'valve', 'plaque', 'clot', 'endo', 'myo', 'scar', 'bbb', 'cortex', 'amyloid'];
const res = {}, tmp = '/tmp/ir-expvr'; fs.mkdirSync(tmp, { recursive: true });
for (const z of zones) {
  const { browser, page } = await launch({ width: 640, height: 360 });
  await page.goto(ORIGIN + `/vr/?zone=${z}&expo=1`); await waitReady(page, '__irReady', 240000); await page.waitForTimeout(3500);
  await page.addStyleTag({ content: 'body > *:not(canvas){visibility:hidden!important}' });
  const png = `${tmp}/${z}.png`; await page.screenshot({ path: png });
  const L = execFileSync('ffmpeg', ['-v', 'error', '-i', png, '-vf', 'crop=iw*0.7:ih*0.7,scale=1:1,format=gray', '-f', 'rawvideo', '-'])[0] / 255;
  res[z] = { lum: Number(L.toFixed(3)), gain: Number(Math.min(1.8, Math.max(0.7, 0.42 / Math.max(0.05, L))).toFixed(2)) };
  console.log(z, JSON.stringify(res[z])); await browser.close();
}
fs.writeFileSync('Docs/build-sizes/zone-exposure-vr.json', JSON.stringify(res, null, 1));
