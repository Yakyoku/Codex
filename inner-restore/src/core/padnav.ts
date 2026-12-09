// 操作（2026-12-09）：コントローラーでメニューを操作する
//   これまでコントローラーで押せたのは「開始」と「一時停止」だけで、一時停止の中・区域を治しきった画面・全身マップ・設定・図鑑のボタンは、
//   マウスかキーボードが無いと選べなかった。
//   十字キー（または左スティック）で、いちばん手前に開いている画面のボタンを選び、A で押し、B で閉じる・戻る。
//   選んでいるボタンには、はっきりした枠を付ける（body.padnav）。選択肢（select）は左右で値を変える。遊んでいる最中は何もしない
const ROOTS = ['#rotate', '#credits', '#settings', '#viewer', '#atlas', '#pause', '#done', '#hubui', '#title'];   // 手前にあるものから
const BACK = ['#c-close', '#s-close', '#v-close', '#a-close', '#p-resume', '#h-close'];
const ITEMS = 'button, select, input[type=range], input[type=checkbox], a[href]';

const shown = (el: Element) => {
  const h = el as HTMLElement; if (h.closest('.hide')) return false;
  const r = h.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return false;
  const cs = getComputedStyle(h); return cs.display !== 'none' && cs.visibility !== 'hidden';
};

export function startPadNav(o: { active: () => boolean; capturing: () => boolean }) {
  let prev: boolean[] = [], held = '', heldT = 0;
  const root = () => { for (const s of ROOTS) { const e = document.querySelector(s); if (e && shown(e)) return e as HTMLElement; } return null; };
  const items = (r: HTMLElement) => [...r.querySelectorAll<HTMLElement>(ITEMS)].filter((el) => !(el as HTMLButtonElement).disabled && shown(el));
  const focus = (el: HTMLElement) => { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); };
  const move = (list: HTMLElement[], d: string) => {
    const cur = document.activeElement as HTMLElement | null;
    if (!cur || !list.includes(cur)) { focus(list[0]); return; }
    if (cur instanceof HTMLSelectElement && (d === 'l' || d === 'r')) {
      const i = Math.max(0, Math.min(cur.options.length - 1, cur.selectedIndex + (d === 'r' ? 1 : -1)));
      if (i !== cur.selectedIndex) { cur.selectedIndex = i; cur.dispatchEvent(new Event('change', { bubbles: true })); cur.dispatchEvent(new Event('input', { bubbles: true })); }
      return;
    }
    if (cur instanceof HTMLInputElement && cur.type === 'range' && (d === 'l' || d === 'r')) { if (d === 'r') cur.stepUp(); else cur.stepDown(); cur.dispatchEvent(new Event('input', { bubbles: true })); cur.dispatchEvent(new Event('change', { bubbles: true })); return; }
    const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    const [dx, dy] = d === 'u' ? [0, -1] : d === 'd' ? [0, 1] : d === 'l' ? [-1, 0] : [1, 0];
    let best: HTMLElement | null = null, bs = Infinity;
    for (const el of list) {
      if (el === cur) continue; const b = el.getBoundingClientRect(), vx = b.left + b.width / 2 - ax, vy = b.top + b.height / 2 - ay;
      const along = vx * dx + vy * dy; if (along < 4) continue;   // その向きにあるものだけ
      const s = along + Math.abs(vx * dy - vy * dx) * 2.5; if (s < bs) { bs = s; best = el; }
    }
    if (best) focus(best);
  };
  setInterval(() => {
    const pad = Array.from(navigator.getGamepads?.() ?? []).find((p) => p && p.connected); if (!pad) return;
    const now = pad.buttons.map((x) => x.pressed || x.value > 0.5); const edge = (i: number) => !!now[i] && !prev[i];
    const r = o.active() || o.capturing() ? null : root();
    if (r) {
      const list = items(r);
      const ax = pad.axes[0] ?? 0, ay = pad.axes[1] ?? 0;
      const d = now[12] || ay < -0.6 ? 'u' : now[13] || ay > 0.6 ? 'd' : now[14] || ax < -0.6 ? 'l' : now[15] || ax > 0.6 ? 'r' : '';
      const t = performance.now();
      if (d && list.length) { document.body.classList.add('padnav'); if (d !== held) { move(list, d); held = d; heldT = t + 380; } else if (t > heldT) { move(list, d); heldT = t + 150; } } else if (!d) held = '';
      const cur = document.activeElement as HTMLElement | null;
      if (edge(0) && cur && list.includes(cur)) { document.body.classList.add('padnav'); if (cur instanceof HTMLInputElement && cur.type === 'checkbox') cur.click(); else if (!(cur instanceof HTMLSelectElement)) cur.click(); }
      else if (edge(0) && list.length && r.id !== 'title') { document.body.classList.add('padnav'); focus(list[0]); }   // まだ何も選んでいなければ、最初のボタンを選ぶ（タイトルでは A で開始）
      if (edge(1)) { const b = BACK.map((s) => r.querySelector<HTMLElement>(s)).find((e) => e && shown(e)); b?.click(); }
    }
    prev = now;
  }, 50);
  // マウス・キーボード・タッチを使ったら、コントローラー用の枠を消す
  for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => document.body.classList.remove('padnav'), true);
}
