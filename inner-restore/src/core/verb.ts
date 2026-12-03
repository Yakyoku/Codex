// 器官ごとの響き（音の第2ラウンド④）。長さだけでなく、響きの「性格」を作り分ける：
//   pre   ：直接の音から響きが始まるまでの間（広い所ほど長い）
//   damp  ：響きが時間とともにこもっていく強さ（濡れた柔らかい壁ほど高い音を吸う）
//   bright：響きの始まりの明るさ（硬く澄んだ所ほど明るい）
//   er    ：初期の反射（壁からのはね返り）の時刻 ms と強さ。近い壁ほど早い
//   tube  ：管の中の、規則正しいはね返り（血管・気道）。周期 ms と強さ
//   pulse ：響きの尾が脈打つ速さ Hz（心臓）
//   width ：左右の広がり（0＝真ん中だけ、1＝左右ばらばら）
//   wet   ：響きの量
export interface VerbProfile { rt: number; pre: number; damp: number; bright: number; er: [number, number][]; tube?: [number, number]; pulse?: number; width: number; wet: number }
export const VERB: Record<string, VerbProfile> = {
  eye:    { rt: 0.9, pre: 0.012, damp: 0.25, bright: 0.95, er: [[7, 0.5], [13, 0.35], [21, 0.25]], width: 0.9, wet: 0.24 },            // ガラス体：澄んで、きらめく短い響き
  nose:   { rt: 1.1, pre: 0.008, damp: 0.55, bright: 0.7, er: [[5, 0.45], [9, 0.4], [16, 0.3], [24, 0.2]], tube: [6.5, 0.18], width: 0.7, wet: 0.2 },   // 細い鼻の通り道：息っぽく、細い管のはね返り
  lung:   { rt: 1.9, pre: 0.035, damp: 0.35, bright: 0.85, er: [[22, 0.4], [41, 0.3], [63, 0.22]], width: 1.0, wet: 0.28 },            // 肺胞の広がり：間があいて、広く明るい
  gut:    { rt: 1.4, pre: 0.01, damp: 0.85, bright: 0.45, er: [[6, 0.55], [11, 0.5], [17, 0.4], [26, 0.3]], width: 0.6, wet: 0.24 },   // 腸：濡れて柔らかく、こもった密な響き
  vessel: { rt: 1.3, pre: 0.006, damp: 0.6, bright: 0.6, er: [[4, 0.5], [8, 0.4]], tube: [9, 0.32], width: 0.5, wet: 0.22 },            // 血管：管の中の規則正しいはね返り
  heart:  { rt: 2.0, pre: 0.02, damp: 0.75, bright: 0.5, er: [[15, 0.45], [29, 0.35], [47, 0.25]], pulse: 1.15, width: 0.8, wet: 0.24 },  // 心臓：暗く深く、尾が鼓動の速さでわずかに脈打つ
  brain:  { rt: 1.0, pre: 0.004, damp: 0.4, bright: 0.8, er: [[3, 0.35], [5, 0.3], [11, 0.3], [19, 0.25], [31, 0.2]], width: 0.95, wet: 0.2 },  // 脳：細かい枝に散らばる、速くまばらな反射
};
export const verbOf = (theme: string): VerbProfile => VERB[theme] ?? VERB.eye;

/** 響きの応答（左右）を作る。rand は確認用に差し替えられる */
export function makeImpulse(p: VerbProfile, sr: number, rand: () => number = Math.random): Float32Array[] {
  const pre = Math.floor(p.pre * sr), n = pre + Math.floor(sr * p.rt), out = [new Float32Array(n), new Float32Array(n)];
  const common = new Float32Array(n); for (let i = 0; i < n; i++) common[i] = rand() * 2 - 1;   // 左右で共有する成分（広がりの調整用）
  for (let ch = 0; ch < 2; ch++) {
    const d = out[ch]; let lp = 0;
    for (let i = pre; i < n; i++) {
      const u = (i - pre) / (n - pre);
      const own = rand() * 2 - 1, x = own * p.width + common[i] * (1 - p.width);
      // こもり：時間とともに一極の低域通過を強める（はじめは bright、終わりほど暗い）
      const a = Math.min(0.995, (1 - p.bright) * 0.6 + p.damp * 0.9 * u);
      lp = lp * a + x * (1 - a);
      let env = Math.pow(1 - u, 3.2) * (u < 0.01 ? u / 0.01 : 1);
      if (p.pulse) env *= 1 + 0.35 * Math.sin(2 * Math.PI * p.pulse * (i - pre) / sr) * Math.min(1, u * 4);
      d[i] = lp * env * (1 + (1 - a) * 0.5);
    }
    // 初期の反射：鋭い1点ではなく、壁で角の取れた短いかたまり（約2ms）として足す（点だと足音などのはね返りが「プツッ」と聞こえる）。左右で少しずらす
    const blob = (j: number, g: number) => { const w = Math.floor(sr * 0.002); for (let m = 0; m < w; m++) { const q = j + m; if (q >= n) break; d[q] += g * 0.35 * Math.sin(Math.PI * m / w) ** 2 * (rand() * 2 - 1); } };
    for (const [ms, g] of p.er) blob(pre + Math.floor((ms + (ch ? 0.7 : 0)) * sr / 1000), g * (ch ? 0.9 : 1));
    // 管のはね返り：周期ごとに弱まりながら続く
    if (p.tube) { const [ms, g] = p.tube, step = Math.max(1, Math.floor(ms * sr / 1000)); for (let k = 1, j = pre + step; j < n && k < 40; k++, j += step) blob(j, g * Math.pow(0.82, k)); }
  }
  // 大きさをそろえる（響きの量は wet で決める）
  let e = 0; for (const d of out) for (let i = 0; i < n; i++) e += d[i] * d[i];
  const s = 1 / Math.sqrt(e / 2 / (sr * 0.25) + 1e-12) * 0.06; for (const d of out) for (let i = 0; i < n; i++) d[i] *= s;
  return out;
}
