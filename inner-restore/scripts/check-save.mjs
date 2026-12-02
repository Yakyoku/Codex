// セーブの自動確認：①書き出し → 消す → 読み込み で元に戻る ②壊れたセーブは1つ前の控えから戻る ③知らない区域名は取り除かれる
//   npm run build のあと node scripts/check-save.mjs
import { launch, ORIGIN, waitReady } from './lib-browser.mjs';
const { browser, page, logs } = await launch({ width: 960, height: 600, ctxOpts: { permissions: ['clipboard-read', 'clipboard-write'] } });
const res = {};
await page.goto(ORIGIN + '/?zone=villi&noentry&post=off'); await waitReady(page);
// ① 進み具合を作って書き出す
await page.evaluate(() => { localStorage.setItem('ir.save', JSON.stringify({ v: 2, zone: 'colon', done: ['retina', 'lens', 'villi'], arrived: true })); localStorage.setItem('ir.known', 'rbc,villus'); localStorage.setItem('ir.ts', 'l'); localStorage.setItem('ir.look', '1.4'); });
await page.reload(); await waitReady(page);
const code = await page.evaluate(() => { document.getElementById('o-export').click(); return document.getElementById('o-code').value; });
res.exported = code.startsWith('IR1.');
await page.evaluate(() => { localStorage.clear(); }); await page.reload(); await waitReady(page);
res.clearedTitle = await page.evaluate(() => document.getElementById('start').textContent);
page.once('dialog', (d) => d.accept());
await page.evaluate((c) => { document.getElementById('o-code').value = c; document.getElementById('o-import').click(); }, code);
await page.waitForTimeout(1500); await waitReady(page);
res.restored = await page.evaluate(() => ({ save: JSON.parse(localStorage.getItem('ir.save') || '{}'), known: localStorage.getItem('ir.known'), prefs: [localStorage.getItem('ir.ts'), localStorage.getItem('ir.look')], title: document.getElementById('start').textContent }));
// ② 壊れたセーブ → 控えから戻る
await page.evaluate(() => { localStorage.setItem('ir.save.bak', JSON.stringify({ v: 2, zone: 'crypt', done: ['retina'] })); localStorage.setItem('ir.save', '{壊れた文字列'); });
await page.reload(); await waitReady(page);
res.recovered = await page.evaluate(() => ({ title: document.getElementById('start').textContent, save: localStorage.getItem('ir.save') }));
// ③ 知らない区域名
await page.evaluate(() => localStorage.setItem('ir.save', JSON.stringify({ zone: 'nowhere', done: ['retina', 'zzz', 'retina'] })));
await page.reload(); await waitReady(page);
res.sanitized = await page.evaluate(() => document.getElementById('start').textContent);
const ok = res.exported && res.restored.save.zone === 'colon' && res.restored.save.done?.length === 3 && res.restored.known === 'rbc,villus' && res.restored.prefs[0] === 'l' && res.restored.prefs[1] === '1.4' && /陰窩|crypt/.test(res.recovered.title + res.recovered.save) && !/nowhere/.test(res.sanitized);
console.log(JSON.stringify({ ok, ...res, errors: logs.errors.filter((e) => !/404/.test(e)).slice(0, 3) }, null, 1)); await browser.close();
