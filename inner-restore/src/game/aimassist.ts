// 照準の補助（操作の第2ラウンド③）：狙った点の近くでいちばん病んでいる所へ、光の当たる点を寄せる。
//   強さは設定で選べる（市販ゲームの「エイムアシスト」の強さ設定にあたる）。画面版と VR 版で共用
//   0 切：寄せない／1 弱：半径 2µm・3割／2 標準：半径 3µm・5割（コントローラー・タッチだけ）／3 強：半径 4.5µm・8割（マウスも）
export type AimLevel = 0 | 1 | 2 | 3;
const R = [0, 2, 3, 4.5], PULL = [0, 0.3, 0.5, 0.8];
export const aimLevel = (v: string | null | undefined): AimLevel => { const n = Number(v ?? 2); return (n >= 0 && n <= 3 ? Math.round(n) : 2) as AimLevel; };
/** hit を寄せる（その場で書き換える）。mouse：マウス・キーボードで狙っているとき（標準以下では補助しない） */
export function assistAim(hit: { x: number; y: number; z: number }, level: AimLevel, mouse: boolean, sample: (x: number, z: number) => number, floor: (x: number, z: number) => number) {
  if (!level || (mouse && level < 3)) return;
  const r = R[level], n = level === 3 ? 12 : 8; let bh = sample(hit.x, hit.z), bx = hit.x, bz = hit.z;
  for (const rr of level === 3 ? [r * 0.5, r] : [r]) for (let k = 0; k < n; k++) { const a = k * Math.PI * 2 / n, x = hit.x + Math.cos(a) * rr, z = hit.z + Math.sin(a) * rr, h = sample(x, z); if (h < bh - 0.08) { bh = h; bx = x; bz = z; } }
  const p = PULL[level]; hit.x += (bx - hit.x) * p; hit.z += (bz - hit.z) * p; hit.y = floor(hit.x, hit.z);
}
