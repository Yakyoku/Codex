// クレジットと「保護者の方へ」（その他の第2ラウンド⑥）。タイトルの「クレジット・保護者の方へ」から開く。
//   素材・ライブラリ・顕微鏡写真の出典・図鑑の数値の出典（論文）を1か所にまとめる。内容は Docs/LICENSES.md・src/data/*.json と同じものから作る
import sources from '../data/sources.json';
import realphotos from '../data/realphotos.json';
import atlas from '../data/atlas.json';
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const host = (u: string) => { try { const h = new URL(u).hostname.replace(/^www\./, ''); return h.includes('pubmed') ? 'PubMed' : h.includes('pmc.') ? 'PMC' : h; } catch { return u; } };

export function creditsHTML() {
  const names = new Map((atlas as { entries: { id: string; ja: string }[] }).entries.map((e) => [e.id, e.ja]));
  const photos = [...new Set(Object.values(realphotos as Record<string, { credit: string }[]>).flat().map((p) => p.credit))];
  const src = Object.entries(sources as Record<string, { urls: string[] }>).filter(([, v]) => v.urls?.length);
  const nUrl = src.reduce((a, [, v]) => a + v.urls.length, 0);
  const refs = src.map(([id, v]) => `<li><b>${esc(names.get(id) ?? id)}</b>　${v.urls.map((u, i) => `<a href="${esc(u)}" target="_blank" rel="noopener">${host(u)}${v.urls.length > 1 ? ' ' + (i + 1) : ''}</a>`).join('　')}</li>`).join('');
  return `<h2 style="font-weight:300;letter-spacing:.3em">クレジット・保護者の方へ</h2>
<div class="cred">
<section><h3>保護者の方へ</h3>
<p>INNER RESTORE は、ミクロの潜行士になって体の中を旅し、病気で傷ついた組織を光で治していく 3D の冒険ゲームです。目・鼻・肺・腸・血管・心臓・脳の順に進みます。</p>
<ul>
<li><b>学べること</b>：細胞や組織の形と大きさ（µm の物差し・髪の毛や赤血球との比べ）、それぞれの細胞の働き。図鑑の数値には論文の出典を付け、本物の顕微鏡写真と見比べられます。</li>
<li><b>作り事の部分</b>：主人公・道具・「光で治す」治し方は作り事です。医療上の助言ではありません。</li>
<li><b>こわさへの配慮</b>：傷口や出血のような生々しい表現は使っていません。病気の所は、色のくすみ・濁り・増えすぎた菌の群れなどで表し、治ると明るい色に戻ります。</li>
<li><b>遊びやすさ</b>：設定で、字幕・文字の大きさ・読み上げの声と速さ・動きを控えめに（画面の揺れを止める）・文字を見やすく・狙いの補助の強さを選べます。マウス・キーボード・コントローラー・タッチで遊べます。</li>
<li><b>保存と通信</b>：進み具合と図鑑は、このブラウザの中だけに保存されます。名前やメールなどの個人情報は集めません。遊んでいる間に外部へデータを送ることはありません。</li>
<li><b>VR 版</b>：Meta Quest 3 向けです。対象年齢は機器の案内に従ってください（Meta は 10 歳以上としています）。酔いやすいときは、VR の設定で「移動：短い距離を一瞬で」「向きを変える：30° ずつ」を選び、こまめに休んでください。</li>
</ul></section>
<section><h3>制作</h3><p>INNER RESTORE 制作（家庭での自主制作）。プログラム・3D・音・文章は、AI アシスタント（Claude Code）と共同で作りました。</p></section>
<section><h3>素材</h3><ul>
<li>主人公の体の土台：MakeHuman（CC0 1.0）。スーツ・装甲・道具は Blender の手続きで作成</li>
<li>文字：Noto Sans JP（SIL Open Font License 1.1）</li>
<li>音楽・効果音：その場で合成（Web Audio API）。浄化の光の泡の音の一部は、Albert Murillo「Burbujas En La Piscina」（archive.org、CC0 1.0）の録音から切り出した粒。足音は、Red Library「R10-31 Walking in Water」（USC Cinema / Sunset Editorial の効果音集、archive.org、CC0 1.0）の録音から切り出した1歩。光が当たったときの「じゅわっ」は、同じ効果音集の「R13-57 Heavy Water Gurgles」（CC0 1.0）から切り出した粒</li>
<li>ナレーションの声：AI の音声（OpenAI のリアルタイム音声）で前もって録音して同梱。端末の読み上げ機能にも切り替えられます</li>
<li>3D の細胞・組織の模型、患者の視界の絵：このゲームのために作成（実在の場所・人物ではありません）</li>
</ul></section>
<section><h3>ライブラリ</h3><ul><li>three.js 0.187（MIT）、meshoptimizer の復号器（MIT）</li><li>開発に使用（同梱しない）：Vite・TypeScript・vitest・glTF-Transform・Blender・Playwright・iwer</li></ul></section>
<section><h3>本物の顕微鏡写真（図鑑で見比べ）</h3><ul>${photos.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></section>
<section><h3>図鑑の数値の出典（${src.length} 項目・${nUrl} 件）</h3><details><summary>一覧を開く</summary><ul class="refs">${refs}</ul></details></section>
</div>`;
}
