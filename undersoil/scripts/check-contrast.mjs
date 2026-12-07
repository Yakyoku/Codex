// 文字の読みやすさ（コントラスト比）を自動で測る（2026-12-07、「色とデザイン」の手法の見直し：目で見る代わりに数で測る）
//   紹介カード・図鑑・ズームの旅を開き、見えている文字ごとに、文字の色と、後ろの板の色（半透明は重ねて計算。いちばん下は暗い土の色）の
//   コントラスト比を WCAG 2 の式で出す。目安：ふつうの文字 4.5 以上、大きな文字（24px 以上、または太字 18.7px 以上）3 以上。押せない状態のボタンは WCAG でも対象外なので数えない
//   node scripts/check-contrast.mjs
import { launch, openPage, waitReady, ORIGIN } from './lib/browser.mjs';
const browser = await launch('webgl2'); const { page, logs } = await openPage(browser, { viewport: { width: 1280, height: 800 } });
await page.addInitScript(() => { try { localStorage.setItem('undersoil.zukan', JSON.stringify(['paramacrobiotus-metropolitanus', 'bacillus-subtilis', 'water-film', 'aggregate', 'colpoda'])); } catch { /* noop */ } });
await page.goto(ORIGIN + '/?nopost&manual&card=bacillus-subtilis'); await waitReady(page, 'ready', 400000); await page.waitForTimeout(6000);
const scan = (where) => page.evaluate((where) => {
  const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; };
  const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const over = (top, bot) => { const a = top[3]; return [top[0] * a + bot[0] * (1 - a), top[1] * a + bot[1] * (1 - a), top[2] * a + bot[2] * (1 - a), 1]; };
  const bgOf = (el) => { const layers = []; for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e), c = parse(s.backgroundColor); if (c && c[3] > 0) layers.push(c); if (c && c[3] >= 1) break; } let b = [26, 20, 14, 1]; for (let i = layers.length - 1; i >= 0; i--) b = over(layers[i], b); return b; };
  const out = []; const seen = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walker.nextNode());) {
    const t = n.data.trim(); if (!t) continue; const el = n.parentElement; if (!el || seen.has(el)) continue; seen.add(el);
    const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight) continue;
    const s = getComputedStyle(el); if (s.visibility === 'hidden' || +s.opacity === 0) continue;
    if (el.closest('button:disabled, [aria-disabled="true"]')) continue;
    let op = 1; for (let e = el; e; e = e.parentElement) op *= +getComputedStyle(e).opacity; if (op < 0.2) continue;
    const bg = bgOf(el), fc = parse(s.color); if (!fc) continue; const f = over([fc[0], fc[1], fc[2], fc[3] * op], bg);
    const L1 = lum(f), L2 = lum(bg), cr = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const px = parseFloat(s.fontSize), bold = +s.fontWeight >= 700, big = px >= 24 || (bold && px >= 18.66), need = big ? 3 : 4.5;
    if (el.closest('rt')) continue;
    out.push({ where, text: t.slice(0, 18), cls: (el.className || el.tagName).toString().slice(0, 30), cr: +cr.toFixed(2), need, px });
  }
  return out;
}, where);
const all = [];
all.push(...await scan('紹介カード'));
await page.evaluate(() => document.querySelector('.card .skip')?.click()); await page.waitForTimeout(600);
await page.evaluate(() => document.getElementById('zukan').click()); await page.waitForTimeout(1500);
await page.evaluate(() => document.querySelector('.zk-item[data-id="bacillus-subtilis"]')?.click()); await page.waitForTimeout(2000);
all.push(...await scan('図鑑'));
await page.evaluate(() => document.querySelector('[data-zoom]')?.click()); await page.waitForTimeout(4000);
all.push(...await scan('ズームの旅'));
const bad = all.filter((o) => o.cr < o.need);
console.log(`文字 ${all.length} か所を測った。目安に届かないもの ${bad.length} か所`);
for (const o of bad.sort((a, b) => a.cr - b.cr).slice(0, 40)) console.log(`NG ${o.where}　${o.cr} / ${o.need}　${o.px}px　${o.cls}　「${o.text}」`);
console.log('[check-contrast]', bad.length ? 'NG' : 'ok', 'errors=', JSON.stringify(logs.errors.slice(0, 3)));
await browser.close(); process.exit(bad.length ? 1 : 0);
