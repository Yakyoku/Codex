// 録音した声（AI の声）1本ずつの大きさ（LUFS）を測り、声ごとのばらつきを Docs/build-sizes/voice-levels.json に書く。
//   node scripts/measure-voices.mjs（そろえるのは scripts/normalize-voices.sh。目標 -20 LUFS）
import fs from 'node:fs'; import { execFile } from 'node:child_process'; import { promisify } from 'node:util';
const run = promisify(execFile); const dir = 'public/static/voice', man = JSON.parse(fs.readFileSync(`${dir}/manifest.json`, 'utf8'));
const voices = fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
const lufs = async (f) => { try { await run('ffmpeg', ['-hide_banner', '-nostats', '-i', f, '-af', 'ebur128', '-f', 'null', '-']); } catch { /* */ }
  const { stderr } = await run('bash', ['-c', `ffmpeg -hide_banner -nostats -i ${f} -af ebur128 -f null - 2>&1 | grep -E "^\\s+I:" | tail -1`]).catch((e) => ({ stderr: String(e.stdout ?? '') }));
  const o = (await run('bash', ['-c', `ffmpeg -hide_banner -nostats -i ${f} -af ebur128 -f null - 2>&1 | grep -E "^\\s+I:" | tail -1`])).stdout; void stderr; return Number(o.match(/(-?[\d.]+)\s+LUFS/)?.[1]); };
const gains = {}, stats = {};
for (const v of voices) {
  const keys = man.keys.filter((k) => fs.existsSync(`${dir}/${v}/${k}.m4a`)); const L = [];
  for (let i = 0; i < keys.length; i += 16) L.push(...(await Promise.all(keys.slice(i, i + 16).map((k) => lufs(`${dir}/${v}/${k}.m4a`)))));
  gains[v] = {}; keys.forEach((k, i) => { if (isFinite(L[i])) gains[v][k] = Number(Math.min(1.6, Math.max(0.5, Math.pow(10, (-20 - L[i]) / 20))).toFixed(2)); });
  const ok = L.filter(isFinite).sort((a, b) => a - b); stats[v] = { n: ok.length, min: ok[0], p10: ok[Math.floor(ok.length * 0.1)], median: ok[Math.floor(ok.length / 2)], p90: ok[Math.floor(ok.length * 0.9)], max: ok.at(-1) };
  console.log(v, JSON.stringify(stats[v]));
}
fs.writeFileSync('Docs/build-sizes/voice-levels.json', JSON.stringify(stats, null, 1));
