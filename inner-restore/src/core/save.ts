// 進み具合の保存（この端末のブラウザの中だけ）。書き出し・読み込みは main.ts
//   壊れにくくする工夫：版の番号を持たせる／書くたびに1つ前の内容を控え（ir.save.bak）に残す／
//   読めない・形がおかしいときは控えから戻す／知らない区域の名前や重複は取り除く
export interface Save { v?: number; zone?: string; done?: string[]; arrived?: boolean; known?: string[]; best?: Record<string, number> }
const KEY = 'ir.save', BAK = 'ir.save.bak', VER = 2;

/** 保存の中身を、いまの形にそろえる（古い版・壊れた値を直す）。テストからも使う */
export function normalizeSave(raw: unknown, validZones?: Set<string>): Save | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>, out: Save = { v: VER };
  const okZone = (z: unknown): z is string => typeof z === 'string' && z.length < 40 && (!validZones || validZones.has(z));
  if (okZone(r.zone)) out.zone = r.zone;
  if (Array.isArray(r.done)) out.done = [...new Set(r.done.filter(okZone))];
  if (typeof r.arrived === 'boolean') out.arrived = r.arrived;
  if (Array.isArray(r.known)) out.known = [...new Set(r.known.filter((x): x is string => typeof x === 'string'))];
  return out;
}
let zones: Set<string> | undefined;
/** 区域の名前の一覧を教える（知らない名前を保存から取り除くため） */
export function setValidZones(ids: string[]) { zones = new Set(ids); }
function read(key: string): Save | null { try { const s = localStorage.getItem(key); return s ? normalizeSave(JSON.parse(s), zones) : null; } catch { return null; } }
export function loadSave(): Save {
  try { if (localStorage.getItem(KEY) === null) return {}; } catch { return {}; }
  const cur = read(KEY); if (cur) return cur;
  const bak = read(BAK); if (bak) { try { localStorage.setItem(KEY, JSON.stringify(bak)); } catch { /* 戻せなくても続ける */ } return bak; }
  return {};
}
export function writeSave(patch: Partial<Save>) {
  try {
    const prev = localStorage.getItem(KEY); if (prev) localStorage.setItem(BAK, prev);
    localStorage.setItem(KEY, JSON.stringify(normalizeSave({ ...loadSave(), ...patch }, zones) ?? {}));
  } catch { /* 保存できなくても続ける */ }
}
export function resetSave() { try { const prev = localStorage.getItem(KEY); if (prev) localStorage.setItem(BAK, prev); localStorage.removeItem(KEY); } catch { /* 何もしない */ } }
