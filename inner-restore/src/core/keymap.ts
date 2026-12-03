// キーの割り当て（操作の第2ラウンド⑦）。設定の「キーの割り当て」で、行動ごとにキーを選び直せる。
//   保存はこのブラウザの中（ir.keys）。矢印キーでの移動は、割り当てとは別にいつでも使える
export const ACTS = ['fwd', 'back', 'left', 'right', 'fire', 'scan', 'dash', 'up', 'down', 'skip', 'replay', 'view', 'pause'] as const;
export type Act = (typeof ACTS)[number];
export const ACT_JA: Record<Act, string> = { fwd: '前へ', back: '後ろへ', left: '左へ', right: '右へ', fire: '浄化の光', scan: 'スキャン', dash: '走る', up: '上へ泳ぐ', down: '下へ泳ぐ', skip: '声を飛ばす', replay: '声をもう一度', view: '視点の切り替え', pause: '一時停止' };
export const DEFAULT_KEYS: Record<Act, string> = { fwd: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', fire: 'KeyF', scan: 'KeyQ', dash: 'ShiftLeft', up: 'Space', down: 'KeyC', skip: 'KeyE', replay: 'KeyR', view: 'KeyV', pause: 'KeyP' };
/** 割り当てに使えないキー（メニューの操作・ブラウザの操作に使うもの） */
export const RESERVED = new Set(['Escape', 'Tab', 'Enter', 'F5', 'F11', 'F12', 'MetaLeft', 'MetaRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
export function loadKeys(raw: string | null): Record<Act, string> {
  const k = { ...DEFAULT_KEYS };
  try { const o = raw ? JSON.parse(raw) : null; if (o && typeof o === 'object') for (const a of ACTS) if (typeof o[a] === 'string' && o[a] && !RESERVED.has(o[a])) k[a] = o[a]; } catch { /* 壊れていたら初期値 */ }
  return k;
}
/** a に code を割り当てる。ほかの行動が同じキーを使っていたら、その行動に a の元のキーを渡す（入れ替え）。入れ替えた行動を返す */
export function assign(keys: Record<Act, string>, a: Act, code: string): Act | null {
  const other = ACTS.find((b) => b !== a && keys[b] === code) ?? null;
  if (other) keys[other] = keys[a]; keys[a] = code; return other;
}
const NAMED: Record<string, string> = { Space: 'スペース', ShiftLeft: '左Shift', ShiftRight: '右Shift', ControlLeft: '左Ctrl', ControlRight: '右Ctrl', AltLeft: '左Alt', AltRight: '右Alt', Backspace: 'BackSpace', CapsLock: 'CapsLock', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', IntlRo: 'ろ', IntlYen: '¥' };
export const keyLabel = (code: string) => NAMED[code] ?? (code.startsWith('Key') ? code.slice(3) : code.startsWith('Digit') ? code.slice(5) : code.startsWith('Numpad') ? 'テンキー' + code.slice(6) : code);
