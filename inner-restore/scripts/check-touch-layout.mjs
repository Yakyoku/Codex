// スマホ・タブレットの画面で、押すボタンの大きさと重なりを自動で確かめる（操作の定期実行㉓）
//   npm run build のあと node scripts/check-touch-layout.mjs
//   見ること：①押すボタンが 44px（指の腹の大きさの目安。Apple の指針）以上か ②ボタン同士が重ならないか
//             ③ボタンが字幕・案内・患者の窓・進み具合に重ならないか ④画面からはみ出さないか
//   画面写真は out/touch-layout/ に保存
import { mkdirSync } from 'node:fs';
import { launch, ORIGIN, waitReady } from './lib-browser.mjs';
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const PAD = 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const AND = 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const devices = [
  ['iPhone SE 横', 667, 375, IOS], ['iPhone 16 横', 852, 393, IOS], ['iPhone Safari バーあり 横', 750, 290, IOS],
  ['iPhone Pro Max 横', 932, 430, IOS], ['Pixel 8 横', 915, 412, AND], ['iPad 横', 1180, 820, PAD], ['iPad mini 縦', 744, 1133, PAD],
];
mkdirSync('out/touch-layout', { recursive: true });
let bad = 0;
for (const [name, w, h, ua] of devices) {
  const { browser, page, logs } = await launch({ width: w, height: h, ctxOpts: { hasTouch: true, isMobile: true, userAgent: ua } });
  await page.goto(ORIGIN + '/?zone=villi&noentry&post=off'); await waitReady(page);
  await page.evaluate(() => { localStorage.setItem('ir.intro', 'off'); window.__begin(); window.__advance?.(30); });
  await page.waitForTimeout(800);
  const r = await page.evaluate(() => {
    const vis = (el) => { if (!el) return null; const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0 || el.closest('.hide')) return null; const b = el.getBoundingClientRect(); return b.width && b.height ? b : null; };
    const btns = [...document.querySelectorAll('#touch .tb, #topbtns button')].map((el) => ({ id: el.id || el.textContent.trim(), b: vis(el) })).filter((x) => x.b);
    const others = ['#subs', '#guide', '#tut', '#patient', '#hud', '#hint'].map((s) => ({ id: s, b: vis(document.querySelector(s)) })).filter((x) => x.b && x.b.width > 4);
    const ov = (a, c) => Math.max(0, Math.min(a.right, c.right) - Math.max(a.left, c.left)) * Math.max(0, Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top));
    const small = btns.filter((x) => Math.min(x.b.width, x.b.height) < 44).map((x) => `${x.id} ${Math.round(x.b.width)}×${Math.round(x.b.height)}`);
    const clash = [];
    for (let i = 0; i < btns.length; i++) for (let j = i + 1; j < btns.length; j++) if (ov(btns[i].b, btns[j].b) > 1) clash.push(`${btns[i].id}×${btns[j].id}`);
    for (const x of btns) for (const o of others) if (ov(x.b, o.b) > 4) clash.push(`${x.id}×${o.id}`);
    const out = btns.filter((x) => x.b.left < 0 || x.b.top < 0 || x.b.right > innerWidth + 0.5 || x.b.bottom > innerHeight + 0.5).map((x) => x.id);
    return { kind: window.__input?.kind, buttons: btns.map((x) => `${x.id} ${Math.round(x.b.width)}`).join(', '), small, clash, out };
  });
  await page.screenshot({ path: `out/touch-layout/${name.replace(/\s+/g, '_')}.png` });
  const ok = !r.small.length && !r.clash.length && !r.out.length && !logs.errors.length; if (!ok) bad++;
  console.log(JSON.stringify({ device: name, ok, ...r, errors: logs.errors.slice(0, 3) }));
  await browser.close();
}
console.log(bad ? `NG ${bad} 台` : 'すべて合格'); process.exit(bad ? 1 : 0);
