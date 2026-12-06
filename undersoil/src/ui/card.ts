// 初登場時の紹介カード（画面版は HTML）。字幕と、ブラウザの読み上げ機能による仮のナレーションを付ける。
import './card.css';
import type { Species } from '../game/species';
import ASKS from '../data/asks.json';
import VOICES from '../data/voices.json';
/** 紹介のあとの問いかけ（答えは図鑑で見つかる） */
export const askOf = (id: string) => (ASKS as unknown as Record<string, { q: string; a: string; pick?: string[]; more?: { q: string; a: string; key?: string }[] } | undefined>)[id];
/** 寄り道の謎で見つけたもの（見つけると、図鑑の問いかけが増える） */
export const foundSet = () => { try { const a = new Set<string>(JSON.parse(localStorage.getItem('undersoil.found') ?? '[]')); if (localStorage.getItem('undersoil.nazoEmpty') === '1') a.add('empty-hypha'); return a; } catch { return new Set<string>(); } };
export const markFound = (k: string) => { const a = foundSet(); a.add(k); try { localStorage.setItem('undersoil.found', JSON.stringify([...a])); } catch { /* noop */ } };

export type IntroMode = 'all' | 'name' | 'off';
export function introMode(): IntroMode { try { const v = localStorage.getItem('undersoil.intro'); if (v === 'name' || v === 'off') return v; } catch { /* noop */ } return 'all'; }

let el: HTMLElement | null = null; let timer = 0; let onDone: (() => void) | null = null;
function root() {
  if (el) return el;
  el = document.createElement('div'); el.className = 'card'; el.setAttribute('role', 'status');
  el.innerHTML = '<div class="card-tag">はじめての出会い</div><div class="card-where">✦ 画面で金色に光っているもの</div><h2></h2><div class="sci"></div><div class="size"><b></b><span></span></div><p></p><div class="card-ask"></div><div class="card-foot"><button class="btn skip">次へ</button><i class="life"></i></div>';
  document.body.append(el);
  el.querySelector('.skip')!.addEventListener('click', () => hideCard());
  addEventListener('keydown', (e) => { if (e.code === 'Enter' && el!.classList.contains('show')) hideCard(); });
  return el;
}
/** ナレーションの声：既定は、やさしい女性の声（端末にある日本語の声から、女性の声を名前で選ぶ）。設定で、声と速さを選べる */
const FEMALE = /kyoko|o-ren|nanami|haruka|ayumi|sayaka|mizuki|female|女性|google 日本語/i, MALE = /otoya|hattori|ichiro|keita|daichi|\bmale\b|男性/i;
export function jaVoices() { try { return (window.speechSynthesis?.getVoices() ?? []).filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith('ja')); } catch { return []; } }
export function pickVoice(): SpeechSynthesisVoice | null {
  const all = jaVoices(); let want = 'auto'; try { want = localStorage.getItem('undersoil.voice') ?? 'auto'; } catch { /* noop */ }
  if (want !== 'auto') { const v = all.find((x) => x.name === want); if (v) return v; }
  return all.find((x) => FEMALE.test(x.name) && !MALE.test(x.name)) ?? all.find((x) => !MALE.test(x.name)) ?? all[0] ?? null;
}
export function voiceRate() { let r = 'normal'; try { r = localStorage.getItem('undersoil.rate') ?? 'normal'; } catch { /* noop */ } return r === 'slow' ? 0.78 : r === 'fast' ? 1.15 : 0.95; }
let lastText = '';
/** 読み上げの始まりと終わりを知らせる（音楽を下げて、声を聞き取りやすくするため） */
const speaking = (on: boolean) => { try { window.dispatchEvent(new CustomEvent('undersoil:speak', { detail: on })); } catch { /* noop */ } };
let recAudio: HTMLAudioElement | null = null;
/** 読み上げ用に、読み仮名の（　）を外す：「石英（せきえい）」→「石英」、「芽胞（がほう。殻に…）」→「芽胞、殻に…、」 */
export function forSpeech(t: string) {
  return t.replace(/（([ぁ-ゖァ-ヺー・]+)）/g, '').replace(/（[ぁ-ゖァ-ヺー・]+。([^）]*)）/g, '、$1、').replace(/、、/g, '、').replace(/、。/g, '。');
}
/** 録音があれば録音を、なければブラウザの読み上げを使う（id＝生き物の id。台本は Docs/NARRATION.md） */
export function narrate(text: string, id?: string) {
  const rec = id ? (VOICES as Record<string, string>)[id] : undefined;
  if (rec) { try { window.speechSynthesis?.cancel(); recAudio?.pause(); recAudio = new Audio('/voice/' + rec); recAudio.onplay = () => speaking(true); recAudio.onended = () => speaking(false); void recAudio.play().catch(() => speaking(false)); return; } catch { /* 読み上げへ */ } }
  try {
    const synth = window.speechSynthesis; if (!synth) return; lastText = text;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(forSpeech(text)); u.lang = 'ja-JP'; u.rate = voiceRate(); u.pitch = 1.08; u.volume = 0.95;   // やさしく、少しゆっくり
    const v = pickVoice(); if (v) u.voice = v;
    u.onstart = () => speaking(true); u.onend = () => speaking(false); u.onerror = () => speaking(false);
    synth.speak(u);
  } catch { /* 読み上げが使えない機器では字幕だけ */ }
}
// 端末の声の一覧は、あとから届くことがある
try { window.speechSynthesis?.addEventListener?.('voiceschanged', () => { /* 次の読み上げで選び直す */ }); } catch { /* noop */ }
/** はじめの予想でまちがえた問い（図鑑で「もう一度」の印をつけ、そこで答え直せる）。1 回目で正解すると消える */
const KMISS = 'undersoil.askMiss';
const sayOn = () => { try { return localStorage.getItem('undersoil.say') !== 'off'; } catch { return true; } };
export const missSet = () => { try { return new Set<string>(JSON.parse(localStorage.getItem(KMISS) ?? '[]')); } catch { return new Set<string>(); } };
/** 1 回目の予想で正解した問い（結果の画面に数を出す） */
const KOK = 'undersoil.askOk';
export const okSet = () => { try { return new Set<string>(JSON.parse(localStorage.getItem(KOK) ?? '[]')); } catch { return new Set<string>(); } };
export const addOk = (id: string) => { const a = okSet(); a.add(id); try { localStorage.setItem(KOK, JSON.stringify([...a])); } catch { /* noop */ } };
export const setMiss = (id: string, on: boolean) => { const a = missSet(); if (on) a.add(id); else a.delete(id); try { localStorage.setItem(KMISS, JSON.stringify([...a])); } catch { /* noop */ } };
/** 予想を選ぶボタン（紹介カードと図鑑で共通）。並びは毎回入れかえ、まちがえた選択肢には ✕。正解するまで続ける */
export function mountPick(host: Element, id: string, ask: { a: string; pick?: string[] }, onTap: () => void, onOk: (first: boolean) => void): string[] {
  if (!ask.pick) return [];
  const box = document.createElement('span'); box.className = 'ask-pick';
  const msg = document.createElement('small'); msg.textContent = '予想してタップ';
  let wrong = false;
  const order = ask.pick.map((t, i) => ({ t, ok: i === 0 })).sort(() => Math.random() - 0.5);
  for (const o of order) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ask-opt'; b.textContent = o.t;
    b.addEventListener('click', () => {
      onTap();
      window.dispatchEvent(new CustomEvent('undersoil:ask', { detail: { ok: o.ok } }));
      if (!o.ok) { b.disabled = true; b.classList.add('no'); msg.textContent = 'ちがうみたい。もう一度考えてみよう'; if (!wrong) setMiss(id, true); wrong = true; return; }
      if (!wrong) { setMiss(id, false); addOk(id); }
      box.remove(); msg.innerHTML = `<span class="ask-ok">○ そのとおり！</span>${ask.a}`; onOk(!wrong);
      // 字を読むのがまだ苦手な子のために、答えの説明も読み上げる（読み上げを切っていなければ）
      if (sayOn()) narrate(`そのとおり。${ask.a}`);
    });
    box.append(b);
  }
  host.append(box, msg);
  return order.map((o) => o.t);
}
export function showCard(s: Species, opts: { narration?: boolean; done?: () => void; holdMs?: number; pointing?: boolean } = {}) {
  const mode = introMode(); if (mode === 'off') { opts.done?.(); return; }
  const r = root(); onDone = opts.done ?? null;
  r.querySelector('.card-tag')!.textContent = s.kind === 'organism' ? 'はじめての出会い' : '土のしくみ';
  r.querySelector('h2')!.textContent = s.title ?? s.nameJa;
  r.classList.toggle('pointing', !!opts.pointing);
  r.querySelector('.sci')!.textContent = s.sci ?? '';
  r.querySelector('.size b')!.textContent = s.size; r.querySelector('.size span')!.textContent = s.sizeCompare;
  r.querySelector('p')!.textContent = mode === 'name' ? '' : s.intro;
  r.classList.toggle('name-only', mode === 'name');
  const ask = mode === 'all' ? askOf(s.id) : undefined;
  r.querySelector('.card-ask')!.innerHTML = ask ? `<b>考えてみよう</b>${ask.q}${ask.pick ? '' : '<small>答えは図鑑（ずかん）に</small>'}` : '';
  // 2026-12-05（自己評価「遊びごたえ」）：問いに pick（2〜3 の予想、はじめが正解）があれば、タップで選べる。並びは毎回入れかえる。
  // まちがえたら、その選択肢に ✕ をつけて「もう一度」。正解すると、答えの説明を出す。選んでいる間は、カードを閉じる時計を止める
  const picks = ask?.pick ? mountPick(r.querySelector('.card-ask')!, s.id, ask, () => { const life = r.querySelector('.life') as HTMLElement; clearTimeout(timer); life.style.transition = 'none'; life.style.width = '100%'; }, () => {
    const life = r.querySelector('.life') as HTMLElement; const ms2 = Math.max(opts.holdMs && opts.holdMs > 60000 ? opts.holdMs : 0, 5000, 2500 + ask.a.length * 90); requestAnimationFrame(() => { life.style.transition = `width ${ms2}ms linear`; life.style.width = '0%'; }); timer = window.setTimeout(hideCard, ms2);
  }) : [];
  // 表示は 5〜8 秒（文の長さに合わせる）
  const ms = opts.holdMs ?? (mode === 'name' ? 3500 : Math.max(5000, Math.min(ask ? (picks.length ? 13000 : 11000) : 8000, 2500 + (s.intro.length + (ask ? ask.q.length : 0) + picks.join('').length) * 90)));
  const life = r.querySelector('.life') as HTMLElement; life.style.transition = 'none'; life.style.width = '100%';
  requestAnimationFrame(() => { r.classList.add('show'); life.style.transition = `width ${ms}ms linear`; life.style.width = '0%'; });
  let say = true; try { say = localStorage.getItem('undersoil.say') !== 'off'; } catch { /* noop */ }
  if (opts.narration !== false && mode === 'all' && say) narrate(`${s.nameJa}。${s.intro}${ask ? '　考えてみよう。' + ask.q : ''}${picks.length ? `　えらんでね。${picks.join('、')}。` : ''}`, s.id);
  clearTimeout(timer); timer = window.setTimeout(hideCard, ms);
}
export function hideCard() { if (!el) return; clearTimeout(timer); el.classList.remove('show'); try { window.speechSynthesis?.cancel(); recAudio?.pause(); speaking(false); } catch { /* noop */ } const d = onDone; onDone = null; d?.(); }
