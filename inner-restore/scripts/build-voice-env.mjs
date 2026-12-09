// 録った声の大きさの変化（口の動き用、動き㉑）を前もって測る。
// 各声のファイルを ffmpeg で 8kHz・1チャンネルにして、1/20 秒ごとの大きさ（RMS）を 0〜9 の1文字にし、
// public/static/voice/<声>/env.json に { "<言葉のキー>": "0137...", ... } として書く。声を録り直したら実行し直す。
import { execFileSync } from 'node:child_process';
import { readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const ROOT = new URL('../public/static/voice/', import.meta.url).pathname, HZ = 20, SR = 8000;
for (const v of readdirSync(ROOT, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)) {
  const out = {}; const files = readdirSync(join(ROOT, v)).filter((f) => f.endsWith('.m4a'));
  const all = [];
  for (const f of files) {
    const pcm = execFileSync('ffmpeg', ['-v', 'error', '-i', join(ROOT, v, f), '-ac', '1', '-ar', String(SR), '-f', 's16le', '-'], { maxBuffer: 64 << 20 });
    const s = new Int16Array(pcm.buffer, pcm.byteOffset, pcm.length >> 1), n = SR / HZ, r = [];
    for (let i = 0; i + n <= s.length; i += n) { let a = 0; for (let j = i; j < i + n; j++) a += s[j] * s[j]; r.push(Math.sqrt(a / n) / 32768); }
    out[f.slice(0, -4)] = r; all.push(...r);
  }
  // 声ごとに、話している所の大きさの 95% 点を「口がいちばん開く」大きさにそろえる（声によって録音の大きさが違うため）
  const loud = all.filter((x) => x > 0.01).sort((a, b) => a - b), top = loud[Math.floor(loud.length * 0.95)] || 0.1;
  const enc = {}; for (const [k, r] of Object.entries(out)) enc[k] = r.map((x) => String(Math.min(9, Math.round(Math.sqrt(Math.min(1, x / top)) * 9)))).join('');
  writeFileSync(join(ROOT, v, 'env.json'), JSON.stringify({ hz: HZ, env: enc }));
  console.log(v, files.length, '本', 'top', top.toFixed(3), Math.round(JSON.stringify(enc).length / 1024), 'KB');
}
