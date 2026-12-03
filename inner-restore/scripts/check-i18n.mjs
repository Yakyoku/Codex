// 英語版の訳し漏れを数える。npm run build のあとに node scripts/check-i18n.mjs [--dump 出力.json]
//   英語に切り替えて、タイトル・設定・クレジット・全身マップ・区域の遊び・一時停止・図鑑を開き、
//   見えている画面に日本語が残っている文を数える。--dump は隠れている物も含め、日本語の文をすべて書き出す（辞書づくり用）。
import fs from 'node:fs';
import { launch, ORIGIN, waitReady } from './lib-browser.mjs';
const dumpAt = process.argv.indexOf('--dump');
const zone = process.argv.find((a, i) => i > 1 && !a.startsWith('--') && process.argv[i - 1] !== '--dump') ?? 'retina';
// 図鑑は全部に出会った状態にして、説明文まで点検する
const ids = JSON.parse(fs.readFileSync(new URL('../src/data/atlas.json', import.meta.url))).entries.map((e) => e.id).join(',');
const { browser, page, logs } = await launch({ width: 1280, height: 720, initScripts: [`try{localStorage.setItem('ir.lang','en');localStorage.setItem('ir.tut','done');localStorage.setItem('ir.known','${ids}')}catch{}`] });
const left = new Map(); const all = new Set();
const grab = async (where) => {
  const r = await page.evaluate(() => {
    const JP = /[぀-ヿ一-鿿]/u; const vis = []; const every = [];
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (n.nodeType === 1) { for (const a of ['aria-label', 'alt', 'placeholder', 'title']) { const v = n.getAttribute(a); if (v && JP.test(v)) every.push(v.trim()); } continue; }
      const t = n.textContent.trim(); const p = n.parentElement; if (!t || !JP.test(t) || !p || p.closest('[data-noi18n],script,style')) continue;
      every.push(t);
      if (p.closest('.hide')) continue;
      const b = p.getBoundingClientRect(); if (b.width && b.height && getComputedStyle(p).visibility !== 'hidden' && getComputedStyle(p).opacity !== '0') vis.push(t);
    }
    return { vis, every };
  });
  r.every.forEach((t) => all.add(t)); r.vis.forEach((t) => { if (!left.has(t)) left.set(t, where); });
};
const click = async (id) => { await page.evaluate((i) => document.getElementById(i)?.click(), id); await page.waitForTimeout(600); };
await page.goto(ORIGIN + '/'); await page.waitForSelector('#tmenu:not(.hide)', { timeout: 120000 }); await grab('title');
await click('b-settings'); await grab('settings'); await click('s-close');
await click('l-credits'); await grab('credits'); await click('c-close');
await click('b-hub'); await page.waitForTimeout(1500); await grab('hub'); await click('h-close');
await page.goto(ORIGIN + `/?zone=${zone}&post=off`); await waitReady(page);
await page.evaluate(() => { window.__begin?.(); });
for (let i = 0; i < 6; i++) { await page.evaluate(() => { window.__force = { x: 0, y: 0.7, pitch: 0 }; window.__advance?.(45); }); await page.waitForTimeout(500); await grab('play'); }
await click('b-pause'); await grab('pause'); await click('p-help'); await grab('pause-help'); await click('p-resume');
await click('b-atlas'); await grab('atlas');
if (dumpAt > 0) fs.writeFileSync(process.argv[dumpAt + 1], JSON.stringify([...all], null, 1));
await browser.close();
const errs = logs.errors.filter((t) => !/favicon/.test(t));
for (const [t, w] of left) console.log(`  [${w}] ${t.slice(0, 90)}`);
console.log(JSON.stringify({ visibleUntranslated: left.size, allJapanese: all.size, errors: errs.length }));
