// 録った声の大きさの変化（口の動き用、動き㉑）を前もって測る。
// 各声のファイルを ffmpeg で 8kHz・1チャンネルにして、1/20 秒ごとの大きさ（RMS）を 0〜9 の1文字にし、
// public/static/voice/<声>/env.json に { "<言葉のキー>": "0137...", ... } として書く。声を録り直したら実行し直す。
// 口の横への広がり（動き㉑ 2026-12-10）：同じ 1/20 秒ごとに、高い帯（1.7〜3kHz、い・えで強い）と低い帯（250〜1150Hz）の大きさの比を測り、
//   文ごとに中央値と散らばりでそろえて 0（う・お：すぼめる）〜9（い・え：横に広い）の1文字にして "wid" に書く。小さい音のところは 5
import { execFileSync } from 'node:child_process';
import { readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const ROOT = new URL('../public/static/voice/', import.meta.url).pathname, HZ = 20, SR = 8000, N = SR / HZ;
// 帯の大きさ（50Hz ごとの Goertzel の和、ハン窓）
function bandE(s, i, f0, f1) { let e = 0; for (let f = f0; f <= f1; f += 50) { const c = 2 * Math.cos(2 * Math.PI * f / SR); let a = 0, b = 0; for (let j = 0; j < N; j++) { const t = s[i + j] * (0.5 - 0.5 * Math.cos(2 * Math.PI * j / N)) + c * a - b; b = a; a = t; } e += a * a + b * b - c * a * b; } return e; }
for (const v of readdirSync(ROOT, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)) {
  const out = {}, hiOut = {}; const files = readdirSync(join(ROOT, v)).filter((f) => f.endsWith('.m4a'));
  const all = [];
  for (const f of files) {
    const pcm = execFileSync('ffmpeg', ['-v', 'error', '-i', join(ROOT, v, f), '-ac', '1', '-ar', String(SR), '-f', 's16le', '-'], { maxBuffer: 64 << 20 });
    const s = new Int16Array(pcm.buffer, pcm.byteOffset, pcm.length >> 1), n = N, r = [], h = [];
    for (let i = 0; i + n <= s.length; i += n) { let a = 0; for (let j = i; j < i + n; j++) a += s[j] * s[j]; r.push(Math.sqrt(a / n) / 32768);
      h.push(Math.log10((bandE(s, i, 1700, 3000) + 1) / (bandE(s, i, 250, 1150) + 1))); }
    out[f.slice(0, -4)] = r; hiOut[f.slice(0, -4)] = h; all.push(...r);
  }
  // 声ごとに、話している所の大きさの 95% 点を「口がいちばん開く」大きさにそろえる（声によって録音の大きさが違うため）
  const loud = all.filter((x) => x > 0.01).sort((a, b) => a - b), top = loud[Math.floor(loud.length * 0.95)] || 0.1;
  const enc = {}; for (const [k, r] of Object.entries(out)) enc[k] = r.map((x) => String(Math.min(9, Math.round(Math.sqrt(Math.min(1, x / top)) * 9)))).join('');
  const wid = {}; for (const [k, r] of Object.entries(out)) { const h = hiOut[k], on = h.filter((_, i) => r[i] > 0.02).sort((a, b) => a - b);
    if (on.length < 3) { wid[k] = r.map(() => '5').join(''); continue; }
    const med = on[on.length >> 1], sp = Math.max(0.3, on[Math.floor(on.length * 0.9)] - on[Math.floor(on.length * 0.1)]);
    wid[k] = h.map((x, i) => r[i] > 0.02 ? String(Math.max(0, Math.min(9, Math.round(4.5 + (x - med) / sp * 9)))) : '5').join(''); }
  writeFileSync(join(ROOT, v, 'env.json'), JSON.stringify({ hz: HZ, env: enc, wid }));
  console.log(v, files.length, '本', 'top', top.toFixed(3), Math.round(JSON.stringify(enc).length / 1024), 'KB');
}
