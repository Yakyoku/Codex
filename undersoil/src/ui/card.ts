// 初登場時の紹介カード（画面版は HTML）。字幕と、ナレーション（やさしい女性の声。voice.ts）を付ける。
import './card.css';
import type { Species } from '../game/species';
import ASKS from '../data/asks.json';
import { narrate, stopNarration } from './voice';
export { narrate, stopNarration, forSpeech, jaVoices, pickVoice } from './voice';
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
      if (sayOn()) narrate(['そのとおり。', ask.a]);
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
  if (opts.narration !== false && mode === 'all' && say) narrate([s.nameJa + '。', s.intro, ...(ask ? ['考えてみよう。', ask.q] : []), ...(picks.length ? ['えらんでね。', ...picks] : [])]);
  clearTimeout(timer); timer = window.setTimeout(hideCard, ms);
}
export function hideCard() { if (!el) return; clearTimeout(timer); el.classList.remove('show'); stopNarration(); const d = onDone; onDone = null; d?.(); }
