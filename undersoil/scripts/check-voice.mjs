// 読み上げの確認：部品を順番に流す・速さ・設定の声・切ったときは鳴らない・音声が無いときは端末の読み上げ
// voice-buddy の /api/tts は Playwright の経路差し替えで、短い音（scripts/fixtures/beep.mp3）か 502 を返す（本物は呼ばない）
process.env.ORIGIN_URL = 'https://undersoil-web-20261122.netlify.app';
const { launch, openPage, waitReady, ORIGIN } = await import('./lib/browser.mjs');
import { readFileSync } from 'node:fs';
const BEEP = readFileSync(new URL('./fixtures/beep.mp3', import.meta.url));
const browser = await launch('webgl2'); let bad = 0;
const ok = (c, m) => { console.log((c ? 'OK  ' : 'NG  ') + m); if (!c) bad++; };
async function run(apiOk, init) {
  const { page, ctx, logs } = await openPage(browser, { viewport: { width: 900, height: 600 }, initScript: init });
  const reqs = [];
  await ctx.route('https://voice-buddy-yk.netlify.app/**', (r) => { const b = r.request().postDataJSON?.() ?? null; reqs.push(b); return apiOk ? r.fulfill({ status: 200, body: BEEP, headers: { 'content-type': 'audio/mpeg', 'access-control-allow-origin': ORIGIN } }) : r.fulfill({ status: 502, body: '{}', headers: { 'content-type': 'application/json', 'access-control-allow-origin': ORIGIN } }); });
  await page.addInitScript(() => {
    window.__log = { play: [], synth: [], speak: [] };
    const p0 = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { if (!this.src.startsWith('data:')) window.__log.play.push({ src: this.src.slice(0, 30), rate: this.playbackRate, pitch: this.preservesPitch }); return p0.call(this); };
    if (window.speechSynthesis) { window.speechSynthesis.speak = (u) => { window.__log.synth.push(u.text); setTimeout(() => u.onend?.(), 30); }; }
    addEventListener('undersoil:speak', (e) => window.__log.speak.push(e.detail));
  });
  await page.goto(ORIGIN + '/?nopost&renderer=webgl2&scene=soil&tier=compat'); await waitReady(page, 'ready', 400000);
  return { page, reqs, logs };
}
// 1. 音声が届く：部品ごとに順番に流れ、読み上げ用の文（ふりがなの読み）を送る。速さ「はやい」は 1.15、声は設定のもの
{
  const { page, reqs, logs } = await run(true, () => { localStorage.setItem('undersoil.rate', 'fast'); localStorage.setItem('undersoil.voice', 'coral'); });
  await page.waitForTimeout(2500); await page.evaluate(() => { window.__log.play = []; window.__log.speak = []; });
  await page.evaluate(() => window.__narrate(['枯草菌（こそうきん）。', '考えてみよう。', 'えらんでね。']));
  await page.waitForFunction(() => window.__log.speak.at(-1) === false && window.__log.speak.length >= 2, null, { timeout: 20000 }).catch(() => {});
  const L = await page.evaluate(() => window.__log);
  console.log(JSON.stringify(reqs.map((r) => r && r.text)), JSON.stringify(L.play));
  ok(L.play.length === 3, '3 つの部品を順番に流す（' + L.play.length + '）');
  ok(L.play.every((p) => p.rate === 1.15 && p.pitch === true), '速さ はやい＝1.15、声の高さを保つ');
  ok(reqs.some((r) => r && r.text === 'こそうきん。' && r.voice === 'coral' && r.style === 'narrator' && r.speed === 'normal'), '読み上げ用の文（こそうきん。）を、選んだ声（coral）で頼む');
  ok(JSON.stringify(L.speak) === '[true,false]', '読み上げの始まりと終わりを知らせる（' + JSON.stringify(L.speak) + '）');
  ok(L.synth.length === 0, '端末の読み上げは使わない');
  // 新しく読むと前の音は止まる
  await page.evaluate(() => { window.__log.play = []; window.__narrate(['考えてみよう。', 'えらんでね。']); window.__narrate(['そのとおり。']); });
  await page.waitForTimeout(2500);
  const L2 = await page.evaluate(() => window.__log.play.length);
  ok(L2 === 1, '新しく読むと前の読み上げは止まる（' + L2 + '）');
  ok(!logs.errors.length, 'エラーなし ' + JSON.stringify(logs.errors.slice(0, 2)));
  await page.context().close();
}
// 2. 音声サーバーが失敗：端末の読み上げで、読み上げ用の文を読む（遊べる）
{
  const { page, logs } = await run(false);
  await page.evaluate(() => { window.__log.synth = []; window.__narrate(['枯草菌（こそうきん）。', '約 0.5 mm。']); });
  await page.waitForTimeout(6000);
  const S = await page.evaluate(() => window.__log.synth);
  console.log(JSON.stringify(S));
  ok(S[0] === 'こそうきん。', '端末の読み上げに切りかえる（' + S[0] + '）');
  ok(S.length === 2, '一覧に無い文も端末の読み上げで読む');
  ok(logs.errors.filter((e) => !/502|Failed to load resource/.test(e)).length === 0, 'エラーなし（502 のほか）');
  await page.context().close();
}
// 3. 字幕だけ・音：切 のときは鳴らさない
{
  const { page } = await run(true, () => localStorage.setItem('undersoil.say', 'off'));
  await page.evaluate(() => { window.__log.play = []; window.__log.synth = []; window.__narrate(['考えてみよう。']); });
  await page.waitForTimeout(1500);
  const n = await page.evaluate(() => window.__log.play.length + window.__log.synth.length);
  ok(n === 0, '字幕だけのときは鳴らない');
  await page.context().close();
}
await browser.close(); console.log(bad ? `NG ${bad}` : 'ALL OK'); process.exit(bad ? 1 : 0);
