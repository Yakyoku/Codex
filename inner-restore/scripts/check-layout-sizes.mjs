// 画面の大きさごとに、情報の表示（左上の表示・字幕・患者の窓・上のボタン・お知らせ・診断の枠）が重ならないか・はみ出さないかを確かめる
//   字幕は、ふわっと出る途中（不透明度 0 付近）でも出ているものとして測る（この環境は描画が遅く、出る動きが進まないため）
//   英語表示：node scripts/check-layout-sizes.mjs all en（その他⑥、2026-12-09）
//   （その他④、2026-12-08）npm run build のあと node scripts/check-layout-sizes.mjs　画面写真は out/layout-sizes/
import { mkdirSync } from 'node:fs';
import { launch, ORIGIN, waitReady } from './lib-browser.mjs';
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const ONLY = process.argv[2] === 'all' ? '' : process.argv[2]; const EN = process.argv.includes('en'); const sizes0 = [['小さい横', 640, 360], ['スマホ縦（タッチ）', 390, 844, true], ['スマホ縦', 390, 844], ['スマホ横', 667, 375], ['タブレット', 1024, 768], ['ノート', 1280, 657], ['フルHD', 1920, 1080], ['4K', 3840, 2160]];
const sizes = ONLY ? sizes0.filter((s) => s[0].includes(ONLY)) : sizes0;
mkdirSync('out/layout-sizes', { recursive: true });
let bad = 0;
for (const [name, w, h, touch] of sizes) {
  const { browser, page, logs } = await launch({ width: w, height: h, ...(touch ? { ctxOpts: { hasTouch: true, isMobile: true, userAgent: IOS } } : {}), initScripts: ["try{localStorage.setItem('ir.tts','off');localStorage.setItem('ir.tut','9');localStorage.setItem('ir.intro','off')" + (EN ? ";localStorage.setItem('ir.lang','en')" : '') + "}catch{}"] });
  await page.goto(ORIGIN + '/?zone=photo&noentry&post=off'); await waitReady(page);
  await page.evaluate(() => { window.__begin(); window.__force = { x: 0, y: 0 }; window.__advance(30); for (let i = 0; i < 20 && !document.querySelector('#subs.on'); i++) window.__advance(15); });   // 字幕が出ている間を測る
  await page.waitForTimeout(600);
  const r = await page.evaluate(() => {
    const vis = (el) => { if (!el) return null; const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05 || el.closest('.hide')) return null; const b = el.getBoundingClientRect(); return b.width > 4 && b.height > 4 ? b : null; };
    // 字幕は文字の部分だけ（枠は画面の幅いっぱいの透明な帯）
    const pick = (s) => { const el = document.querySelector(s); if (!el) return null; if (s === '#subs') { const t = el.querySelector('.stx'); if (!el.classList.contains('on') || getComputedStyle(el).display === 'none') return null; const b = t.getBoundingClientRect(); return b.width > 4 ? b : null; } if (s === '#hud') { const kids = [...el.children].map(vis).filter(Boolean); if (!kids.length) return null; return { left: Math.min(...kids.map((b) => b.left)), top: Math.min(...kids.map((b) => b.top)), right: Math.max(...kids.map((b) => b.right)), bottom: Math.max(...kids.map((b) => b.bottom)) }; } return vis(el); };
    const ids = ['#hud', '#subs', '#patient', '#topbtns', '#toast', '#hint', '#dx', '#goal', '#touch .tb-s'];
    const els = ids.map((s) => ({ id: s, b: pick(s) })).filter((x) => x.b);
    const hudKids = [...document.querySelector('#hud').children].filter((k) => k.id !== 'goal').map(vis).filter(Boolean);   // 左上の表示は、行ごとに重なりを調べる（全体の四角だと、隙間まで重なりに数える）
    const ov = (a, c) => Math.max(0, Math.min(a.right, c.right) - Math.max(a.left, c.left)) * Math.max(0, Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top));
    const clash = [];
    for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) { if ((els[i].id === '#goal' && els[j].id === '#hud') || (els[i].id === '#hud' && els[j].id === '#goal')) continue; const hi = els[i].id === '#hud' ? i : els[j].id === '#hud' ? j : -1; if (hi >= 0) { const o = els[hi === i ? j : i]; if (hudKids.some((k) => ov(k, o.b) > 16)) clash.push(`${els[i].id}×${els[j].id}`); continue; } if (ov(els[i].b, els[j].b) > 16) clash.push(`${els[i].id}×${els[j].id}`); }
    const out = els.filter((x) => x.b.left < -0.5 || x.b.top < -0.5 || x.b.right > innerWidth + 0.5 || x.b.bottom > innerHeight + 0.5).map((x) => x.id);
    const fs = Math.round(parseFloat(getComputedStyle(document.querySelector('#subs .stx') ?? document.body).fontSize));
    return { shown: els.map((x) => `${x.id} ${Math.round(x.b.left)},${Math.round(x.b.top)}-${Math.round(x.b.right)},${Math.round(x.b.bottom)}`), clash, out, subFont: fs };
  });
  await page.screenshot({ path: `out/layout-sizes/${name}${EN ? '-en' : ''}.jpg`, quality: 60, timeout: 300000 });
  const ok = !r.clash.length && !r.out.length && !logs.errors.length; if (!ok) bad++;
  console.log(JSON.stringify({ size: `${name} ${w}×${h}`, ok, ...r, errors: logs.errors.slice(0, 3) }));
  await browser.close();
}
console.log(bad ? `NG ${bad} 件` : 'すべて合格'); process.exit(bad ? 1 : 0);
