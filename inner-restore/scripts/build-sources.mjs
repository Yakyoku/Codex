// 図鑑の各項目の「出典」を、調べた資料（Docs/REFERENCE）から集めて src/data/sources.json に書く。
//   node scripts/build-sources.mjs
//   1. 項目ごとの形の仕様書 Docs/REFERENCE/atlas/<id>.md にある URL
//   2. なければ、器官の資料（eye.md など）のうち、その項目の名前が出てくる行にある URL
//   3. それでもなければ、器官の資料の最初の URL
import fs from 'node:fs';
const atlas = JSON.parse(fs.readFileSync('src/data/atlas.json', 'utf8')).entries;
const STAGE = { 目: 'eye', 鼻: 'nose', 肺: 'lung', 腸: 'gut', 血管: 'vessel', 心臓: 'heart', 脳: 'brain' };
const RE = /https?:\/\/[A-Za-z0-9._~:/?#@!$&+,;=%-]+/g;
const clean = (u) => u.replace(/[.,;:]+$/, '');
const img = (u) => /wikimedia\.org\/wiki\/File|upload\.wikimedia|\.(jpg|png|svg)$/i.test(u);
const read = (p) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '');
const out = {}; const kind = {};
// 項目ごとに確かめた資料（2026-12-01 の調査。Docs/REFERENCE/sources_extra.json）があれば、それを優先する
const extra = fs.existsSync('Docs/REFERENCE/sources_extra.json') ? JSON.parse(fs.readFileSync('Docs/REFERENCE/sources_extra.json', 'utf8')) : {};
for (const e of atlas) {
  if (extra[e.id]?.length) { out[e.id] = extra[e.id].map((x) => x.url).slice(0, 3); kind[e.id] = extra[e.id].every((x) => /wikipedia\.org/.test(x.url)) ? 'wiki' : 'entry'; continue; }
  let urls = [...read(`Docs/REFERENCE/atlas/${e.id}.md`).matchAll(RE)].map((m) => clean(m[0]));
  const stageMd = read(`Docs/REFERENCE/${STAGE[e.stage] ?? 'eye'}.md`);
  if (urls.length < 2) {
    const keys = [e.ja, e.en, e.ja.replace(/（.*?）/g, '')].filter((k) => k && k.length > 1);
    for (const line of stageMd.split('\n')) if (keys.some((k) => line.includes(k))) urls.push(...[...line.matchAll(RE)].map((m) => clean(m[0])));
  }
  urls = urls.filter((u) => !img(u)); kind[e.id] = urls.length && fs.existsSync(`Docs/REFERENCE/atlas/${e.id}.md`) && [...read(`Docs/REFERENCE/atlas/${e.id}.md`).matchAll(RE)].length ? 'entry' : urls.length ? 'line' : 'stage';
  if (!urls.length) urls = [...stageMd.matchAll(RE)].map((m) => clean(m[0])).filter((u) => !img(u)).slice(0, 2);
  urls = [...new Set(urls)].slice(0, 3);
  out[e.id] = urls;
}
fs.writeFileSync('src/data/sources.json', JSON.stringify(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, { kind: kind[k], urls: v }])), null, 1));
const n = Object.values(out).filter((u) => u.length).length, c = (k) => Object.values(kind).filter((x) => x === k).length;
console.log(`出典のある項目 ${n} / ${atlas.length}（項目ごとの資料 ${c('entry')}・百科事典だけ ${c('wiki')}・器官の資料の該当箇所から ${c('line')}・器官の資料全体から ${c('stage')}）`);
