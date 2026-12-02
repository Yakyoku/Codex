// ゲームの音を実際に鳴らして録音し、音量の大きさ（ラウドネス、LUFS）と最大の山（dBTP）を測る。耳で聞けない環境で、音の釣り合いを数値で確かめるため。
//   npm run build のあと node scripts/audio-check.mjs [区域 …]（省略時 retina villi myo cortex）
//   それぞれの区域で 約16秒：立つ → 歩く → 走る → スキャン → 浄化 を自動で行い、「全体」「音楽だけ」「効果音だけ」の3通りを録る
import { launch, ORIGIN, waitReady } from './lib-browser.mjs';
import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
const zones = process.argv.slice(2).length ? process.argv.slice(2) : ['retina', 'villi', 'myo', 'cortex'];
const tmp = '/tmp/ir-audio'; fs.mkdirSync(tmp, { recursive: true });
const loud = (f) => { const o = execFileSync('ffmpeg', ['-hide_banner', '-nostats', '-i', f, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).toString();
  return o; };
const parse = (f) => { let out = ''; try { execFileSync('ffmpeg', ['-hide_banner', '-nostats', '-i', f, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { stdio: ['ignore', 'ignore', 'pipe'] }); } catch (e) { out = String(e.stderr); }
  const r = execFileSync('bash', ['-c', `ffmpeg -hide_banner -nostats -i ${f} -af ebur128=peak=true -f null - 2>&1 | tail -14`]).toString();
  const I = Number(r.match(/I:\s+(-?[\d.]+) LUFS/)?.[1]), P = Number(r.match(/Peak:\s+(-?[\d.]+) dBFS/)?.[1]); return { LUFS: I, peak_dBTP: P }; };
const res = {};
for (const z of zones) {
  res[z] = {};
  for (const mode of (process.env.MODES ?? 'all,music,sfx').split(',')) {
    const { browser, page } = await launch({ width: 480, height: 270 });
    await page.goto(ORIGIN + `/?zone=${z}&noentry&post=off&audiotap${process.env.HEAL ? '&h=' + process.env.HEAL : ''}${process.env.NOMEL ? '&nomel' : ''}`); await waitReady(page);
    const b64 = await page.evaluate(async (mode) => {
      localStorage.setItem('ir.intro', 'off'); localStorage.setItem('ir.tut', '9'); window.__begin(); const a = window.__audio; a.start();
      if (mode === 'music') a.sfxVol = 0; if (mode === 'sfx') a.musicVol = 0;
      await new Promise((r) => setTimeout(r, 500));
      const rec = new MediaRecorder(window.__audioTap, { mimeType: 'audio/webm' }); const chunks = []; rec.ondataavailable = (e) => chunks.push(e.data); rec.start();
      const plan = [[2, { x: 0, y: 0 }], [4, { x: 0, y: 0.5 }], [3, { x: 0, y: 1 }], [3, { x: 0, y: 0, scan: true }], [4, { x: 0, y: 0, fire: true, pitch: 0.35 }]];
      for (const [sec, f] of plan) { window.__force = { pitch: 0.2, ...f }; const t0 = performance.now(); while (performance.now() - t0 < sec * 1000) { window.__advance(1); await new Promise((r) => setTimeout(r, 30)); } }
      rec.stop(); await new Promise((r) => (rec.onstop = r));
      const buf = await new Blob(chunks).arrayBuffer(); let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s);
    }, mode);
    const f = `${tmp}/${z}-${mode}.webm`; fs.writeFileSync(f, Buffer.from(b64, 'base64'));
    res[z][mode] = parse(f); console.log(z, mode, JSON.stringify(res[z][mode]));
    await browser.close();
  }
}
// 声（AI の声）の大きさ：数本の平均
const vs = fs.readdirSync('public/static/voice/marin').filter((x) => x.endsWith('.m4a')).slice(0, 12).map((x) => parse(`public/static/voice/marin/${x}`).LUFS).filter((x) => isFinite(x));
const voice = vs.reduce((a, b) => a + b, 0) / vs.length;
console.log('声（マリン）の平均', voice.toFixed(1), 'LUFS');
fs.writeFileSync('Docs/build-sizes/audio-levels.json', JSON.stringify({ at: new Date().toISOString(), zones: res, voiceLUFS: Number(voice.toFixed(1)) }, null, 1));
