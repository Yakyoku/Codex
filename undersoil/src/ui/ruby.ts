// ふりがな（2026-12-07、自己評価「分かりやすさ」）：文の中の「漢字（よみ）」を、漢字の上に小さく読みをのせるルビにして見せる。
//   ・かっこの中がひらがなだけのときだけ変える（「団粒（だんりゅう。…）」のような説明つきや、カタカナの言いかえは、そのまま）
//   ・読みが前のことばの送りがなや「の」まで含むとき（水の膜（みずのまく））は、ひらがなの所で読みを分けて、漢字ごとにのせる
//   ・文の元のデータ（読み上げや VR の板）は変えない。画面に出た文字（テキストノード）だけを、出たときに置きかえる
const PAT = /([一-鿿々ぁ-ゖ]*[一-鿿々])（([ぁ-ゖー]+)）/g;
const isK = (c: string) => /[一-鿿々]/.test(c);

/** 読みの前の文字列 pre（漢字で終わる）と読み r から、[漢字, 読み] と [かな] の並びを返す。合わなければ null */
function split(pre: string, r: string): { k: string; r?: string }[] | null {
  // 漢字で始まる、いちばん長い末尾の部分で、ひらがなの所が読みとそろうものを探す
  for (let s = 0; s < pre.length; s++) {
    if (!isK(pre[s])) continue;
    const seg = pre.slice(s), parts = seg.match(/[一-鿿々]+|[ぁ-ゖ]+/g)!;
    const re = new RegExp('^' + parts.map((p) => (isK(p[0]) ? '(.+?)' : p)).join('') + '$');
    const m = r.match(re); if (!m) continue;
    let gi = 1; const out: { k: string; r?: string }[] = s ? [{ k: pre.slice(0, s) }] : [];
    for (const p of parts) out.push(isK(p[0]) ? { k: p, r: m[gi++] } : { k: p });
    return out;
  }
  return null;
}

function convert(node: Text) {
  const t = node.data; if (!t.includes('（')) return;
  PAT.lastIndex = 0; let m: RegExpExecArray | null, last = 0; const frag = document.createDocumentFragment(); let changed = false;
  while ((m = PAT.exec(t))) {
    const sp = split(m[1], m[2]); if (!sp) continue;
    frag.append(t.slice(last, m.index));
    for (const p of sp) { if (!p.r) { frag.append(p.k); continue; } const rb = document.createElement('ruby'); rb.append(p.k); const rt = document.createElement('rt'); rt.textContent = p.r; rb.append(rt); frag.append(rb); }
    last = m.index + m[0].length; changed = true;
  }
  if (!changed) return;
  frag.append(t.slice(last)); node.replaceWith(frag);
}

/** 文を [文字, 読み] の並びに分ける（読みのない所は r なし）。VR の板のように DOM を使わずに描く所で使う */
export function rubyParts(t: string): { k: string; r?: string }[] {
  const out: { k: string; r?: string }[] = []; PAT.lastIndex = 0; let m: RegExpExecArray | null, last = 0;
  while ((m = PAT.exec(t))) { const sp = split(m[1], m[2]); if (!sp) continue; if (m.index > last) out.push({ k: t.slice(last, m.index) }); out.push(...sp); last = m.index + m[0].length; }
  if (last < t.length) out.push({ k: t.slice(last) });
  return out;
}

function walk(root: Node) {
  if (root.nodeType === 3) { const p = root.parentElement; if (p && !p.closest('ruby, script, style, textarea, [data-noruby]')) convert(root as Text); return; }
  if (root.nodeType !== 1) return;
  const el = root as Element; if (el.closest('ruby, script, style, textarea, [data-noruby]')) return;
  const it = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); const list: Text[] = []; let n: Node | null;
  while ((n = it.nextNode())) if ((n as Text).data.includes('（')) list.push(n as Text);
  for (const x of list) walk(x);
}

/** 画面に出る文字のふりがなを、ルビにし続ける（一度呼べばよい） */
export function startRuby() {
  try { if (localStorage.getItem('undersoil.ruby') === 'off') return; } catch { /* noop */ }
  walk(document.body);
  new MutationObserver((ms) => { for (const m of ms) { if (m.type === 'characterData') walk(m.target); else m.addedNodes.forEach((n) => walk(n)); } }).observe(document.body, { childList: true, subtree: true, characterData: true });
}
