// 言語の切り替え（日本語／English）。
// 画面の文字はコードの中に日本語で書いてあるので、英語のときは「表示された文字」を辞書で置きかえる。
// 辞書（src/data/en.json）は日本語の文をそのまま鍵にする。辞書にない文は日本語のまま残す（少しずつ訳を足せる）。
// 文の中に数字などが入るものは PATTERNS（正規表現）で訳す。
// 辞書（約240KB）は英語を選んだときだけ読みこむ（日本語で遊ぶときは読まない。startI18n の中で読む）
export type Lang = 'ja' | 'en';
type Dict = { text: Record<string, string>; patterns: [string, string][] };
let DICT: Dict = { text: {}, patterns: [] };
let PATTERNS: (readonly [RegExp, string])[] = [];
/** 辞書を入れる（テスト用にも使う） */
export function setDict(d: Dict) { DICT = d; PATTERNS = d.patterns.map(([re, to]) => [new RegExp(`^${re}$`, 'u'), to] as const); }
const JP = /[぀-ヿ一-鿿]/u;

export function detectLang(saved: string | null, nav: string | undefined): Lang {
  if (saved === 'ja' || saved === 'en') return saved;
  // 端末が英語でも、選ぶまでは日本語（遊ぶ子の家の PC が英語設定のことがあるため。英語は設定で選ぶ）
  void nav; return 'ja';
}
let lang: Lang = 'ja';
try { lang = detectLang(localStorage.getItem('ir.lang'), navigator.language); } catch { /* 保存が使えなければ日本語 */ }
export const getLang = () => lang;

/** 1つの文を訳す（前後の空白は保つ）。訳がなければそのまま返す */
export function tr(s: string): string {
  if (lang !== 'en' || !JP.test(s)) return s;
  return translate(s);
}
export function translate(s: string): string {
  const m = /^(\s*)([\s\S]*?)(\s*)$/u.exec(s)!;
  const core = m[2];
  const hit = DICT.text[core];
  if (hit !== undefined) return m[1] + hit + m[3];
  for (const [re, to] of PATTERNS) {
    const r = re.exec(core);
    // $1 はそのまま、{1} はその部分も辞書で訳して差しこむ
    if (r) return m[1] + to.replace(/\$(\d)|\{(\d)\}/g, (_, a, b) => (a ? r[+a] : translate(r[+b]))) + m[3];
  }
  return s;
}

const ATTRS = ['aria-label', 'alt', 'placeholder', 'title'];
const done = new WeakMap<Node, string>();
function fixText(n: Text) {
  const v = n.data; if (done.get(n) === v || !JP.test(v)) return;
  const t = translate(v); done.set(n, t); if (t !== v) n.data = t;
}
function fixEl(el: Element) {
  for (const a of ATTRS) { const v = el.getAttribute(a); if (v && JP.test(v)) { const t = translate(v); if (t !== v) el.setAttribute(a, t); } }
}
export function translateTree(root: Node) {
  if (root.nodeType === 3) return fixText(root as Text);
  if (root.nodeType !== 1) return;
  const el = root as Element; if (el.closest('[data-noi18n]')) return;
  fixEl(el);
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = w.nextNode(); n; n = w.nextNode()) { if (n.nodeType === 3) fixText(n as Text); else fixEl(n as Element); }
}

/** 英語のとき：ページ全体を訳し、あとから出る文字（字幕・知らせ・図鑑など）も見張って訳す */
export async function startI18n() {
  document.documentElement.lang = lang;
  if (lang !== 'en') return;
  try { setDict((await import('../data/en.json')).default as unknown as Dict); } catch { /* 読めなければ日本語のまま */ }
  document.title = 'INNER RESTORE';
  translateTree(document.body);
  new MutationObserver((ms) => {
    for (const m of ms) {
      if (m.type === 'characterData') translateTree(m.target);
      else if (m.type === 'attributes') fixEl(m.target as Element);
      else m.addedNodes.forEach((n) => translateTree(n));
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}

/** 日本語のまま残っている、見えている文字を集める（訳し漏れの点検用） */
export function untranslated(root: Element = document.body): string[] {
  const out = new Set<string>();
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const p = n.parentElement; if (!p || !JP.test(n.textContent!)) continue;
    if (p.closest('.hide,[data-noi18n],script,style')) continue;
    const r = p.getBoundingClientRect(); if (!r.width || !r.height || getComputedStyle(p).visibility === 'hidden') continue;
    out.add(n.textContent!.trim());
  }
  return [...out];
}
