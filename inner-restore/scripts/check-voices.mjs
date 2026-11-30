// 語りの文と、録ってある AI の声がそろっているかを確かめる（字幕と声が食い違わないように）。
//   npm run build のあと node scripts/check-voices.mjs　→ ゲームの台本の全行が、4つの声すべてに録られているか
import { launch, ORIGIN, waitReady } from './lib-browser.mjs';
import fs from 'node:fs';
const man = new Set(JSON.parse(fs.readFileSync('public/static/voice/manifest.json', 'utf8')).keys);
const { browser, page } = await launch({ width: 400, height: 300 });
await page.goto(ORIGIN + '/?zone=retina&noentry&post=off&narration'); await waitReady(page, '__irReady', 300000);
await page.waitForFunction(() => !!window.__narration, null, { timeout: 120000 });
const lines = await page.evaluate(() => window.__narration); await browser.close();
const miss = lines.filter((l) => !man.has(l.key) || !['marin', 'shimmer', 'coral', 'sage'].every((v) => fs.existsSync(`public/static/voice/${v}/${l.key}.m4a`)));
for (const m of miss) console.log('✗ 録られていない：', m.text.slice(0, 50));
console.log(`語り ${lines.length} 行のうち、4つの声がそろっている ${lines.length - miss.length} 行`); if (miss.length) process.exitCode = 1;
