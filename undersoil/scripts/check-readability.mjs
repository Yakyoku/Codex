// 文の分かりやすさを自動で数える（2026-12-07、「分かりやすさ」の手法の見直し：読んで確かめる代わりに数える。ブラウザは使わない）
//   紹介文・考えてみよう・写真の説明・豆知識・会いに行く方法（src/data の species / asks / photos / facts / meet）の全文を集めて数える。
//   (1) 1 文の長さ：60 字（読みのかっこを除く）をこえる文
//   (2) 小学校で習わない漢字（scripts/data/kyoiku-kanji.txt にない字）をふくむ言葉が、その文章の中で一度も読みつきで出てこない所
//   目安：(2) は 0。(1) は全体の 1 割以下
//   node scripts/check-readability.mjs
import { readFileSync, readdirSync } from 'node:fs';
const root = new URL('../src/data/', import.meta.url);
const EDU = new Set([...readFileSync(new URL('./data/kyoiku-kanji.txt', import.meta.url), 'utf8').split('\n')[1]]);
const isK = (c) => /[一-鿿々]/.test(c);
const SKIP = new Set(['sci', 'id', 'model', 'sound', 'spect', 'photo', 'src', 'credit', 'url', 'file', 'license', 'by', 'where', 'refs', 'ref', 'source', 'sources', 'nameJa', 'title', 'pick', '_note', 'taxon', 'name', 'label', 'stage', 'video']);
const texts = [];
const walk = (where, o) => { if (Array.isArray(o)) o.forEach((v) => walk(where, v)); else if (o && typeof o === 'object') { for (const [k, v] of Object.entries(o)) if (!SKIP.has(k)) walk(`${where}.${k}`, v); } else if (typeof o === 'string') texts.push([where, o]); };
for (const f of readdirSync(new URL('species/', root))) if (f.endsWith('.json')) walk(f.replace('.json', ''), JSON.parse(readFileSync(new URL('species/' + f, root), 'utf8')));
walk('asks', JSON.parse(readFileSync(new URL('asks.json', root), 'utf8')));
walk('photos', JSON.parse(readFileSync(new URL('photos.json', root), 'utf8')));
// 2026-12-07：豆知識（facts）と、本物に会いに行く方法（meet）も数える
for (const f of ['facts', 'meet']) walk(f, JSON.parse(readFileSync(new URL(f + '.json', root), 'utf8')));
let sentences = 0; const long = [], noRead = [];
for (const [where, t] of texts) {
  const plain = t.replace(/（[ぁ-ゖー]+）/g, '');
  for (const s of plain.split(/(?<=[。！？])/)) { if (!s.trim()) continue; sentences++; if ([...s].length > 60) long.push([where, s]); }
  const read = new Set(); let i = 0;
  while (i < t.length) {
    if (!isK(t[i])) { i++; continue; } let j = i; while (j < t.length && isK(t[j])) j++;
    const w = t.slice(i, j); if (t[j] === '（') read.add(w);
    else if ([...w].some((c) => !EDU.has(c) && c !== '々') && !read.has(w)) { noRead.push([where, w]); read.add(w); }
    i = j;
  }
}
console.log(`文 ${sentences}（${texts.length} か所）`);
console.log(`(1) 60 字をこえる文：${long.length}（${(long.length / sentences * 100).toFixed(1)}%）`);
for (const [w, s] of long.slice(0, 8)) console.log(`   ${w}：${[...s].length} 字「${s.slice(0, 30)}…」`);
console.log(`(2) 読みのない、小学校で習わない漢字の言葉：${noRead.length}`);
for (const [w, k] of noRead.slice(0, 30)) console.log(`   ${w}：${k}`);
const bad = noRead.length > 0 || long.length / sentences > 0.1;
console.log('[check-readability]', bad ? 'NG' : 'ok');
process.exit(bad ? 1 : 0);
