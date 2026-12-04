// 音の「プツッ」（クリック音）を探す（音の定期実行㉔）。耳で聞けない環境で、音の切り替わりの雑音を数で確かめるため。
//   npm run build のあと node scripts/check-clicks.mjs [区域 …]（省略時 retina villi myo cortex）
//   それぞれの区域で、光の出し入れ・スキャン・走る⇄止まる・一時停止⇄再開・ボタンの音・回復の音 を素早く繰り返し、
//   最終出力を圧縮せずに録音（PCM）→ 5kHz 以上だけを残し、1ms ごとの大きさが、前後 0.3 秒の中央値より 20dB 以上はね上がった所を「プツッ」とみなす。
//   どの操作の直後かも出す（音の始まり・止まりで、音量が急に変わっていないか）
import { launch, ORIGIN, waitReady } from './lib-browser.mjs';
import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
const zones = process.argv.slice(2).length ? process.argv.slice(2) : ['retina', 'villi', 'myo', 'cortex'];
const tmp = '/tmp/ir-clicks'; fs.mkdirSync(tmp, { recursive: true });
let total = 0;
for (const z of zones) {
  const { browser, page } = await launch({ width: 480, height: 270 });
  await page.goto(ORIGIN + `/?zone=${z}&noentry&post=off&audiotap`); await waitReady(page);
  const { b64, events } = await page.evaluate(async () => {
    localStorage.setItem('ir.intro', 'off'); localStorage.setItem('ir.tut', '9'); window.__begin(); const a = window.__audio; a.start();
    await new Promise((r) => setTimeout(r, 2500));   // 環境音が立ち上がるまで
    const mt = MediaRecorder.isTypeSupported('audio/webm;codecs=pcm') ? 'audio/webm;codecs=pcm' : 'audio/webm';
    await new Promise((r) => setTimeout(r, 0)); const rec = new MediaRecorder(window.__audioTap, { mimeType: mt }); const chunks = []; rec.ondataavailable = (e) => chunks.push(e.data); rec.start();
    const t0 = performance.now(); const events = []; const mark = (n) => events.push([n, (performance.now() - t0) / 1000]);
    const run = async (sec, f, name) => { if (name) mark(name); window.__force = { x: 0, y: 0, pitch: 0.3, ...f }; const s = performance.now(); while (performance.now() - s < sec * 1000) { window.__advance(1); await new Promise((r) => setTimeout(r, 30)); } };
    await run(1.5, { x: 0, y: 0 }, '静か');
    for (let i = 0; i < 6; i++) { await run(0.3, { fire: true, pitch: 0.35 }, '光を出す'); await run(0.3, {}, '光を止める'); }
    for (let i = 0; i < 3; i++) { await run(0.6, { scan: true }, 'スキャン'); await run(0.3, {}); }
    for (let i = 0; i < 3; i++) { await run(0.7, { y: 1 }, '走る'); await run(0.5, {}, '止まる'); }
    for (let i = 0; i < 3; i++) { mark('一時停止'); a.suspend(true); await run(0.5, {}); mark('再開'); a.suspend(false); await run(0.5, {}); }
    for (let i = 0; i < 5; i++) { mark('ボタンの音'); a.click(); await run(0.15, {}); }
    for (let i = 0; i < 5; i++) { mark('当たる音'); a.hit(); await run(0.3, {}); }
    mark('回復の音'); a.restored(1); await run(1, {}); mark('ピン'); a.ping(); await run(1, {});
    rec.stop(); await new Promise((r) => (rec.onstop = r));
    const buf = await new Blob(chunks).arrayBuffer(); let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return { b64: btoa(s), events };
  });
  await browser.close();
  const f = `${tmp}/${z}.webm`, w = `${tmp}/${z}.wav`; fs.writeFileSync(f, Buffer.from(b64, 'base64'));
  execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', f, '-ac', '1', '-ar', '48000', '-af', 'highpass=f=5000,highpass=f=5000', w]);
  const out = execFileSync('python3', ['-I', '-c', `
import sys, wave, numpy as np, json
w = wave.open(sys.argv[1]); x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float64) / 32768
n = 48; fr = len(x) // n; e = np.sqrt((x[:fr*n].reshape(fr, n) ** 2).mean(1)) + 1e-9
db = 20 * np.log10(e); hits = []
for i in range(fr):
  lo, hi = max(0, i - 300), min(fr, i + 300); base = np.median(db[lo:hi])
  if i > 50 and db[i] > base + 20 and db[i] > -70: hits.append(i / 1000)
grp = []
for t in hits:
  if not grp or t - grp[-1][-1] > 0.02: grp.append([t])
  else: grp[-1].append(t)
res = []
for g in grp:
  i = int(round(g[0] * 1000)); seg = db[i:i + 40]; pk = float(seg.max())
  # 山から 10dB 以内にある長さ（ms）。プツッは 1〜3ms、音の立ち上がりはもっと長い
  dur = int((seg > pk - 10).sum()); res.append([round(g[0], 3), round(pk, 1), dur])
print(json.dumps({'clicks': res, 'hf_median_db': round(float(np.median(db)), 1)}))
`, w]).toString();
  const r = JSON.parse(out); r.clicks = r.clicks.filter(([, , dur]) => dur <= 5); total += r.clicks.length;   // 5ms 以内の跳ねだけ（長く続くのは音そのもの）
  const near = r.clicks.map(([t, pk, dur]) => { const ev = events.filter(([, et]) => et <= t + 0.05).pop(); return `${t}s ${pk}dB ${dur}ms（${ev ? ev[0] + ' の ' + Math.round((t - ev[1]) * 1000) + 'ms 後' : '?'}）`; });
  console.log(JSON.stringify({ zone: z, clicks: r.clicks.length, at: near, hfMedianDb: r.hf_median_db }));
}
console.log(total ? `プツッ ${total} か所` : 'プツッ 0 か所'); process.exit(0);
