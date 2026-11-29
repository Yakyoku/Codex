// 菌糸の提案 5 つ（第 2 弾）の確認：(1) 道くらべ (2) 細菌を押すと速さ (3) 図鑑の早回し (4) 胞子の断面 (5) ステージ4の予告
import { launch, openPage, waitReady, ORIGIN } from './lib/browser.mjs';
const browser = await launch('webgl2'); const { page, logs } = await openPage(browser, { viewport: { width: 640, height: 360 } });
await page.addInitScript(() => localStorage.setItem('undersoil.zukan', JSON.stringify(['rhizophagus-irregularis'])));
await page.goto(ORIGIN + '/?nopost&renderer=webgl2&tier=compat&scene=soil&fast=10'); await waitReady(page, 'ready', 400000);
const ev = (f, a) => page.evaluate(f, a); const steps = []; const ok = (n, v) => { steps.push(`${v ? 'OK ' : 'NG '} ${n}`); return v; };
const until = async (f, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(f)) return true; await page.waitForTimeout(1000); } return false; };
await ev(() => { const t = document.getElementById('tour'); if (t.textContent.includes('自分で動く')) t.click(); const g = window.__game; g.hypha.grow = 1; g.setWetAll(1); });
await page.waitForTimeout(800);
// (5) 予告：根が出て、菌糸が伸びきっている
ok('(5) ステージ4の予告', await until(() => document.querySelector('.nazo.yokoku')?.classList.contains('on'), 60000));
await ev(() => document.querySelector('.nazo.yokoku [data-a="x"]')?.click());
// (1) 道くらべ
await ev(() => { const g = window.__game; g.camera.position.copy(g.hypha.curve.getPointAt(0.35)).add({ x: 0, y: 1.2, z: 0 }); }); await page.waitForTimeout(800);
await ev(() => document.getElementById('sugarBtn').click());
ok('(1) 道くらべの知らせ', await until(() => typeof window.__race === 'number' || document.querySelector('.tool-toast')?.textContent.includes('道くらべ'), 300000));
console.log('race:', await ev(() => document.querySelector('.tool-toast').textContent));
// (2) 菌糸の上の細菌を押す：細菌の位置へ向いて、画面の真ん中を押す
const picked = await ev(() => { const g = window.__game, c = window.__controls, h = g.hypha; const r = new (g.camera.position.constructor)(); for (let k = 0; k < 40; k++) { const p = h.curve.getPointAt(0.3 + k * 0.015); g.camera.position.copy(p).add({ x: 0, y: 1.0, z: 1.0 }); g.camera.lookAt(p); g.camera.updateMatrixWorld(); const hit = h.pick({ origin: g.camera.position.clone(), direction: p.clone().sub(g.camera.position).normalize(), distanceToPoint: function (q) { const v = q.clone().sub(this.origin); const t = Math.max(0, v.dot(this.direction)); return v.sub(this.direction.clone().multiplyScalar(t)).length(); } }); if (hit) return hit; } return null; });
ok('(2) 菌糸の上の細菌の速さ（2 µm か 24 µm 前後）', !!picked && (picked.speed <= 3 || (picked.speed >= 18 && picked.speed <= 30)));
console.log('picked', JSON.stringify(picked));
// (3)(4) 図鑑
await ev(() => document.getElementById('zukan').click()); await page.waitForTimeout(1500);
await ev(() => { const b = [...document.querySelectorAll('dialog.zukan .zk-item')].find((x) => x.dataset.id === 'rhizophagus-irregularis'); b?.click(); }); await page.waitForTimeout(3000);
ok('(4) 胞子を半分に切る', await ev(() => { const b = document.querySelector('dialog.zukan [data-cut]'); if (!b) return false; b.click(); return b.textContent.includes('もどす') && document.querySelectorAll('.zk-cutkey li').length === 4; }));
ok('(3) 菌糸が伸びる早回し（12 時間）', await ev(() => { const t = document.querySelector('dialog.zukan [data-tl]'); if (!t) return false; t.value = '2'; t.dispatchEvent(new Event('input')); return document.querySelector('.zk-tlv').textContent === '12 時間'; }));
console.log(steps.join('\n')); console.log('errors=', JSON.stringify(logs.errors.slice(0, 3)));
await browser.close(); process.exit(steps.some((s) => s.startsWith('NG')) || logs.errors.length ? 1 : 0);
