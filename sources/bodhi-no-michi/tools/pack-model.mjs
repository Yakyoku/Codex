// 造形データ（.bin）を、配信用の圧縮形式（.binz）に詰め直す。
// 並べ替え（座標は差分、各値はバイトごとに面で分ける、添字は差分のジグザグ）してから gzip すると、
// そのまま gzip するより 1 割ほど小さくなる。読み込みは src/engine/model.ts の parseZ。
import { gzipSync } from 'node:zlib';
import { MeshoptSimplifier } from 'meshoptimizer';
// 遠くで使う軽い造形（三角形を約 3 割に。色の境目は残す）。頂点はそのままで、添字だけ別に持つ
const LOD_RATIO = 0.3, LOD_MIN_TRIS = 20000;
function lodIndex(h, q, col, idx) {
  if (idx.length / 3 < LOD_MIN_TRIS) return null;
  const nv = h.nv, pos = new Float32Array(nv * 3), at = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) for (let a = 0; a < 3; a++) { pos[i * 3 + a] = h.min[a] + (q[i * 3 + a] / 65535) * (h.max[a] - h.min[a]); at[i * 3 + a] = col[i * 4 + a] / 255; }
  const target = Math.floor(idx.length * LOD_RATIO / 3) * 3;
  const [out] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(idx), pos, 3, at, 3, [0.6, 0.6, 0.6], null, target, 0.02);
  return out;
}
export const packReady = MeshoptSimplifier.ready;
export function packModel(input) {
  const buf = new Uint8Array(input);   // Buffer.slice は写しを作らないので、素の配列に写してから扱う
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const hl = dv.getUint32(0, true);
  const h = JSON.parse(new TextDecoder().decode(buf.subarray(4, 4 + hl)));
  const pad = n => (n + 3) & ~3;
  let o = 4 + pad(hl);
  const nv = h.nv, ni = h.ni;
  const q = new Uint16Array(buf.slice(o, o + nv * 6).buffer); o += pad(nv * 6);
  const n8 = buf.subarray(o, o + nv * 3); o += pad(nv * 3);
  const four = []; for (let k = 0; k < 3; k++) { four.push(buf.subarray(o, o + nv * 4)); o += pad(nv * 4); }
  const idx = h.use16 ? new Uint16Array(buf.slice(o, o + ni * 2).buffer) : new Uint32Array(buf.slice(o, o + ni * 4).buffer);
  const lod = lodIndex(h, q, four[0], idx), nl = lod ? lod.length : 0;
  const hb = new TextEncoder().encode(JSON.stringify({ ...h, z: 1, nl }));
  const out = new Uint8Array(4 + hb.length + nv * 6 + nv * 3 + nv * 12 + ni * 4 + nl * 4);
  new DataView(out.buffer).setUint32(0, hb.length, true); out.set(hb, 4);
  let w = 4 + hb.length;
  for (let a = 0; a < 3; a++) {           // 座標：軸ごとに前との差 → 下位バイトの面・上位バイトの面
    let prev = 0;
    for (let i = 0; i < nv; i++) { const v = q[i * 3 + a], d = (v - prev) & 0xffff; prev = v; out[w + i] = d & 255; out[w + nv + i] = d >> 8; }
    w += nv * 2;
  }
  const planes = (src, s) => { for (let c = 0; c < s; c++) for (let i = 0; i < nv; i++) out[w++] = src[i * s + c]; };
  planes(n8, 3); for (const f of four) planes(f, 4);
  const zig = (arr, n) => { let prev = 0; for (let i = 0; i < n; i++) { const d = arr[i] - prev; prev = arr[i]; const z = ((d << 1) ^ (d >> 31)) >>> 0; for (let b = 0; b < 4; b++) out[w + b * n + i] = (z >>> (b * 8)) & 255; } w += n * 4; };
  zig(idx, ni); if (lod) zig(lod, nl);
  return gzipSync(out, { level: 9 });
}
