// 公開したサイトの読み込みの速さを測る（初めての訪問と、2回目の訪問）。回線は「速い 4G」相当に絞る。
//   node scripts/measure-load.mjs [URL]（省略時は本番）
//   タイトル画面の「はじめる」が押せるまで（__irReady）の秒数と、受け取った量を出す
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node-tools/node_modules/playwright'); }
const { chromium } = pw;
const URL0 = (process.argv[2] ?? 'https://inner-restore-web-20261122.netlify.app') + '/?zone=retina&sw=1&backend=webgl';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
await cdp.send('Network.enable');
await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 60, downloadThroughput: 9e6 / 8, uploadThroughput: 1.5e6 / 8 });   // 下り 9Mbps・往復 60ms
let bytes = 0; cdp.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; });
const run = async (label) => {
  bytes = 0; const t0 = Date.now();
  await page.goto(URL0, { waitUntil: 'commit' });
  await page.waitForFunction(() => !!window.__irReady, null, { timeout: 600000, polling: 200 });
  const s = (Date.now() - t0) / 1000;
  console.log(JSON.stringify({ label, seconds: Number(s.toFixed(1)), MB: Number((bytes / 1e6).toFixed(2)) }));
};
await run('初めての訪問'); await page.waitForTimeout(4000);   // Service Worker の登録を待つ
await run('2回目の訪問（控えを作りながら）'); await page.waitForTimeout(4000);
await run('3回目の訪問（控えから）');
await browser.close();
