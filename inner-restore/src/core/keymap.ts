// キーの割り当て（操作の第2ラウンド⑦）。設定の「キーの割り当て」で、行動ごとにキーを選び直せる。
//   保存はこのブラウザの中（ir.keys）。矢印キーでの移動は、割り当てとは別にいつでも使える
export const ACTS = ['fwd', 'back', 'left', 'right', 'fire', 'scan', 'dash', 'walk', 'up', 'down', 'skip', 'replay', 'view', 'pause'] as const;
export type Act = (typeof ACTS)[number];
export const ACT_JA: Record<Act, string> = { fwd: '前へ', back: '後ろへ', left: '左へ', right: '右へ', fire: '浄化の光', scan: 'スキャン', dash: '走る', walk: 'ゆっくり歩く（切りかえ）', up: '上へ泳ぐ', down: '下へ泳ぐ', skip: '声を飛ばす', replay: '声をもう一度', view: '視点の切り替え', pause: '一時停止' };
export const DEFAULT_KEYS: Record<Act, string> = { fwd: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', fire: 'KeyF', scan: 'KeyQ', dash: 'ShiftLeft', walk: 'KeyZ', up: 'Space', down: 'KeyC', skip: 'KeyE', replay: 'KeyR', view: 'KeyV', pause: 'KeyP' };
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

// ---- コントローラーのボタンの割り当て（操作の第2ラウンド㉒）。標準の並び（Standard Gamepad）のボタン番号。保存は ir.pad ----
export const PAD_ACTS = ['fire', 'scan', 'dash', 'up', 'down', 'skip', 'atlas', 'pause', 'view'] as const;
export type PadAct = (typeof PAD_ACTS)[number];
export const PAD_ACT_JA: Record<PadAct, string> = { fire: '浄化の光', scan: 'スキャン', dash: '速く', up: '上へ泳ぐ', down: '下へ泳ぐ', skip: '声を飛ばす', atlas: '図鑑', pause: '一時停止', view: '視点の切り替え' };
/** 初期値。浄化とスキャンは、もとから2つのボタンで使える（RT と RB、LT と X） */
export const DEFAULT_PAD: Record<PadAct, number[]> = { fire: [7, 5], scan: [6, 2], dash: [10], up: [0], down: [1], skip: [3], atlas: [8], pause: [9], view: [11] };
const PAD_NAME = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Select', 'Start', 'L3', 'R3', '十字↑', '十字↓', '十字←', '十字→', 'ホーム'];
export const padLabel = (b: number) => PAD_NAME[b] ?? `ボタン${b}`;
export const padLabels = (bs: number[]) => bs.map(padLabel).join('／');
export function loadPad(raw: string | null): Record<PadAct, number[]> {
  const k: Record<PadAct, number[]> = Object.fromEntries(PAD_ACTS.map((a) => [a, [...DEFAULT_PAD[a]]])) as Record<PadAct, number[]>;
  try { const o = raw ? JSON.parse(raw) : null; if (o && typeof o === 'object') for (const a of PAD_ACTS) if (Array.isArray(o[a]) && o[a].length && o[a].every((n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < 32)) k[a] = o[a]; } catch { /* 壊れていたら初期値 */ }
  return k;
}
/** a をボタン b だけにする。ほかの行動が b を使っていたら、その行動に a の元のボタンを渡す（入れ替え）。入れ替えた行動を返す */
export function assignPad(pad: Record<PadAct, number[]>, a: PadAct, b: number): PadAct | null {
  const other = PAD_ACTS.find((x) => x !== a && pad[x].includes(b)) ?? null;
  if (other) { const rest = pad[other].filter((n) => n !== b); pad[other] = rest.length ? rest : pad[a].filter((n) => n !== b); if (!pad[other].length) pad[other] = [...DEFAULT_PAD[other]].filter((n) => n !== b); }
  pad[a] = [b]; return other;
}
