// 山場の前の準備（3 つから 1 つ選ぶ）：選ぶと効果が出て、乾きの風が始まる
import { launch, openPage, waitReady, ORIGIN } from './lib/browser.mjs';
const browser = await launch('webgl2'); const steps = []; const ok = (n, v) => { steps.push(`${v ? 'OK ' : 'NG '} ${n}`); return v; };
const { page, logs } = await openPage(browser, { viewport: { width: 800, height: 450 } });
await page.goto(ORIGIN + '/?nopost&renderer=webgl2&tier=compat&scene=soil&fast=8'); await waitReady(page, 'ready', 400000);
const ev = (f) => page.evaluate(f); const until = async (f, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(f)) return true; await page.waitForTimeout(1000); } return false; };
await ev(() => window.__askPrep());
ok('準備の選択が 3 つ出る', await ev(() => document.querySelectorAll('.nazo.prep.on [data-k]').length === 3));
await page.screenshot({ path: new URL('../shots/m3_prep.png', import.meta.url).pathname, timeout: 120000 }).catch(() => {});
await ev(() => document.querySelector('.nazo.prep [data-k="carry"]').click());
ok('選ぶと、乾きの風が始まる', await until(() => window.__tools.wind === 'on', 60000));
ok('「水を多めに」：一度に 5 回分くめる', await ev(() => { const g = window.__game, T = window.__tools; g.camera.position.copy(g.world.cellCenter(0)); T.water(); return T.tank === 5; }));
console.log(steps.join('\n')); console.log('errors=', JSON.stringify(logs.errors.slice(0, 3)));
await browser.close(); process.exit(steps.some((s) => s.startsWith('NG')) || logs.errors.length ? 1 : 0);
