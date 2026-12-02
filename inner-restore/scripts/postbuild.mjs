// ビルド後の仕上げ：配信設定、進捗ページ、容量の内訳の記録
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
const root = path.resolve(import.meta.dirname, '..'); const dist = path.join(root, 'dist');
// Netlify の配信設定（_headers）。圧縮は Netlify が自動で行う（brotli/gzip）。
fs.writeFileSync(path.join(dist, '_headers'), `/assets/*
  Cache-Control: public, max-age=31536000, immutable
/static/*
  Cache-Control: public, max-age=0, must-revalidate
/static/models/*
  Content-Encoding: br
  Content-Type: model/gltf-binary
/*.html
  Cache-Control: no-cache
/
  Cache-Control: no-cache
/vr/
  Cache-Control: no-cache
/diag/
  Cache-Control: no-cache
/progress/*
  Cache-Control: no-cache
/sw.js
  Cache-Control: no-cache
/manifest.webmanifest
  Content-Type: application/manifest+json
/*
  X-Content-Type-Options: nosniff
  Cross-Origin-Opener-Policy: same-origin
`);
// 模型（.glb）を、前もって brotli で圧縮して置く（配信のときに圧縮されない種類のため。meshopt の模型は、さらに 30〜60% 小さくなる）。
//   _headers で Content-Encoding: br を付け、ブラウザが自動で戻す。確認用の自動操作（lib-browser.mjs）は戻してから渡す
{ const md = path.join(dist, 'static', 'models'); let a = 0, b = 0;
  for (const f of fs.readdirSync(md).filter((x) => x.endsWith('.glb'))) { const p = path.join(md, f), raw = fs.readFileSync(p); if (raw.subarray(0, 4).toString() !== 'glTF') continue;
    const br = zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length } }); fs.writeFileSync(p, br); a += raw.length; b += br.length; }
  console.log(`模型を前もって圧縮：${(a / 1e6).toFixed(2)}MB → ${(b / 1e6).toFixed(2)}MB`); }
// 使われなくなった声の素材（語りの文を直す前の古い録音）は、公開物に入れない
{ const vd = path.join(dist, 'static', 'voice'); const mf = path.join(vd, 'manifest.json');
  if (fs.existsSync(mf)) { const keep = new Set(JSON.parse(fs.readFileSync(mf, 'utf8')).keys); let n = 0;
    for (const v of fs.readdirSync(vd, { withFileTypes: true })) if (v.isDirectory()) for (const f of fs.readdirSync(path.join(vd, v.name))) if (f.endsWith('.m4a') && !keep.has(f.slice(0, -4))) { fs.rmSync(path.join(vd, v.name, f)); n++; }
    console.log('使われない声の素材を除いた：', n); } }
// 写真（患者の窓・図鑑・締めくくり）を、同じ見た目でより軽い WebP にも書き出す（ゲームは WebP を読む。元の JPEG も残す）
{ const sharp = (await import('sharp')).default; const imgs = []; const w0 = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) w0(p); else if (/\.jpe?g$/i.test(f.name)) imgs.push(p); } };
  w0(path.join(dist, 'static', 'img')); let a = 0, b = 0;
  for (const p of imgs) { const out = p.replace(/\.jpe?g$/i, '.webp'); await sharp(p).webp({ quality: 80, effort: 5 }).toFile(out); a += fs.statSync(p).size; b += fs.statSync(out).size; }
  console.log(`WebP ${imgs.length} 枚：${(a / 1024).toFixed(0)}KB → ${(b / 1024).toFixed(0)}KB`); }
// 2回目からの読み込みを速くする仕組み（Service Worker）。公開する中身から作った版の印を埋めこみ、中身が変わったら古い控えを捨てる
{ const crypto = await import('node:crypto'); const h = crypto.createHash('sha1');
  const walk0 = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) { const p = path.join(d, f.name); if (f.isDirectory()) { if (f.name !== 'progress') walk0(p); } else if (!/sw\.js$/.test(f.name)) { h.update(path.relative(dist, p)); h.update(fs.readFileSync(p)); } } };
  walk0(dist); const ver = h.digest('hex').slice(0, 12);
  fs.writeFileSync(path.join(dist, 'sw.js'), fs.readFileSync(path.join(root, 'src', 'sw.js'), 'utf8').replace('__VERSION__', ver)); console.log('sw version', ver); }
// ビルドなしで公開するための netlify.toml（公開物の中に置く）
fs.writeFileSync(path.join(dist, 'netlify.toml'), `[build]\n  publish = "."\n  command = ""\n`);
if (fs.existsSync(path.join(root, 'progress'))) fs.cpSync(path.join(root, 'progress'), path.join(dist, 'progress'), { recursive: true });
// 容量の内訳
const kinds = { program: /\.(js|css|html)$/, texture: /\.(webp|png|jpg|jpeg|ktx2)$/, mesh: /\.(glb|bin)$/, audio: /\.(m4a|mp3|ogg|opus|wav)$/, font: /\.(woff2?|ttf|otf)$/, video: /\.(mp4|webm)$/ };
const sum = {}; const files = [];
const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else files.push(p); } };
walk(dist);
for (const f of files) {
  const rel = path.relative(dist, f); if (rel.startsWith('progress')) continue;
  const buf = fs.readFileSync(f);
  const comp = /\.(js|css|html|glb|json|svg|txt)$/.test(f) ? zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }).length : buf.length;
  const k = Object.keys(kinds).find((k) => kinds[k].test(f)) ?? 'other';
  sum[k] = sum[k] || { raw: 0, comp: 0, n: 0 }; sum[k].raw += buf.length; sum[k].comp += comp; sum[k].n++;
}
const total = Object.values(sum).reduce((a, b) => ({ raw: a.raw + b.raw, comp: a.comp + b.comp }), { raw: 0, comp: 0 });
const rec = { at: new Date().toISOString(), total, sum };
fs.mkdirSync(path.join(root, 'Docs', 'build-sizes'), { recursive: true });
fs.appendFileSync(path.join(root, 'Docs', 'build-sizes', 'history.jsonl'), JSON.stringify(rec) + '\n');
console.log('容量（圧縮後の目安 / 元）:');
for (const [k, v] of Object.entries(sum)) console.log(`  ${k.padEnd(8)} ${(v.comp / 1024).toFixed(0).padStart(7)} KB / ${(v.raw / 1024).toFixed(0).padStart(7)} KB  (${v.n} files)`);
console.log(`  合計     ${(total.comp / 1024).toFixed(0).padStart(7)} KB / ${(total.raw / 1024).toFixed(0).padStart(7)} KB`);
