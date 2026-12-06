// 焼き込んだメッシュの読み込みと、骨組み（リグ）。
import * as THREE from 'three';
import { BONES, PARENT, type BoneName, type Joints } from '../models/skeleton';

const cache = new Map<string, Promise<THREE.BufferGeometry>>();
export function loadMesh(name: string): Promise<THREE.BufferGeometry> {
  let p = cache.get(name);
  if (!p) {
    // 公開物は圧縮形式（.binz）。開発中（vite の dev）は元の .bin を読む
    p = import.meta.env.DEV
      ? fetch(`./models/${name}.bin`).then(r => { if (!r.ok) throw new Error(`造形データ ${name} を読み込めません（${r.status}）`); return r.arrayBuffer(); }).then(parse)
      : fetch(`./models/${name}.binz`).then(r => { if (!r.ok || !r.body) throw new Error(`造形データ ${name} を読み込めません（${r.status}）`); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }).then(parseZ);
    cache.set(name, p);
  }
  return p;
}
export function parse(buf: ArrayBuffer): THREE.BufferGeometry {
  const dv = new DataView(buf);
  const hl = dv.getUint32(0, true);
  const h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
  const pad = (n: number) => (n + 3) & ~3;
  let o = 4 + pad(hl);
  const nv: number = h.nv;
  const q = new Uint16Array(buf, o, nv * 3); o += pad(nv * 6);
  const n8 = new Int8Array(buf, o, nv * 3); o += pad(nv * 3);
  const col = new Uint8Array(buf, o, nv * 4); o += pad(nv * 4);
  const si = new Uint8Array(buf, o, nv * 4); o += pad(nv * 4);
  const sw = new Uint8Array(buf, o, nv * 4); o += pad(nv * 4);
  const idx = h.use16 ? new Uint16Array(buf, o, h.ni) : new Uint32Array(buf, o, h.ni);
  const pos = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) for (let a = 0; a < 3; a++) pos[i * 3 + a] = h.min[a] + (q[i * 3 + a] / 65535) * (h.max[a] - h.min[a]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(n8, 3, true));
  g.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(si), 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere(); g.computeBoundingBox();
  if (h.joints) g.userData.joints = h.joints;   // Blender で作った造形は関節の位置も持つ
  return g;
}

// 圧縮形式（tools/pack-model.mjs の逆）：座標は軸ごとの差分を 2 面のバイトに、各値は成分ごとの面に、添字は差分のジグザグ
export function parseZ(buf: ArrayBuffer): THREE.BufferGeometry {
  const u = new Uint8Array(buf);
  const hl = new DataView(buf).getUint32(0, true);
  const h = JSON.parse(new TextDecoder().decode(u.subarray(4, 4 + hl)));
  const nv: number = h.nv, ni: number = h.ni;
  let r = 4 + hl;
  const pos = new Float32Array(nv * 3);
  for (let a = 0; a < 3; a++) {
    const lo = h.min[a], sc = (h.max[a] - h.min[a]) / 65535;
    let v = 0;
    for (let i = 0; i < nv; i++) { v = (v + (u[r + i] | (u[r + nv + i] << 8))) & 0xffff; pos[i * 3 + a] = lo + v * sc; }
    r += nv * 2;
  }
  const planes = (s: number, out: Uint8Array | Int8Array) => { const o8 = new Uint8Array(out.buffer); for (let c = 0; c < s; c++) for (let i = 0; i < nv; i++) o8[i * s + c] = u[r++]; return out; };
  const n8 = planes(3, new Int8Array(nv * 3)) as Int8Array;
  const col = planes(4, new Uint8Array(nv * 4)) as Uint8Array;
  const si = planes(4, new Uint8Array(nv * 4)) as Uint8Array;
  const sw = planes(4, new Uint8Array(nv * 4)) as Uint8Array;
  const unzig = (n: number) => {
    const out = h.use16 ? new Uint16Array(n) : new Uint32Array(n);
    let prev = 0;
    for (let i = 0; i < n; i++) {
      const z = (u[r + i] | (u[r + n + i] << 8) | (u[r + 2 * n + i] << 16) | (u[r + 3 * n + i] << 24)) >>> 0;
      prev += (z >>> 1) ^ -(z & 1); out[i] = prev;
    }
    r += n * 4; return out;
  };
  const idx = unzig(ni);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(n8, 3, true));
  g.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(si), 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere(); g.computeBoundingBox();
  if (h.joints) g.userData.joints = h.joints;
  if (h.nl) {   // 遠くで使う軽い造形：頂点は共有し、添字だけ別
    const lg = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'color', 'skinIndex', 'skinWeight']) lg.setAttribute(k, g.getAttribute(k));
    lg.setIndex(new THREE.BufferAttribute(unzig(h.nl), 1));
    lg.boundingSphere = g.boundingSphere; lg.boundingBox = g.boundingBox; lg.userData = g.userData;
    g.userData.lod = lg;
  }
  return g;
}

// 遠くの人物は軽い造形に切り替える（カメラからの距離で。毎フレーム Rig.updateLods を呼ぶ）
const LOD_FAR = 11, LOD_NEAR = 9.5;
const rigs = new Set<Rig>();

export class Rig {
  root = new THREE.Group();
  bones = {} as Record<BoneName, THREE.Bone>;
  skeleton: THREE.Skeleton;
  rest: Joints;
  meshes: THREE.SkinnedMesh[] = [];
  constructor(J: Joints) {
    this.rest = J;
    const list: THREE.Bone[] = [];
    for (const n of BONES) {
      const b = new THREE.Bone(); b.name = n; this.bones[n] = b; list.push(b);
      const p = PARENT[n];
      if (p) { this.bones[p].add(b); b.position.set(J[n][0] - J[p][0], J[n][1] - J[p][1], J[n][2] - J[p][2]); }
      else { this.root.add(b); b.position.set(...J[n]); }
    }
    this.root.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(list);
  }
  add(geo: THREE.BufferGeometry, mat: THREE.Material): THREE.SkinnedMesh {
    const m = new THREE.SkinnedMesh(geo, mat);
    m.frustumCulled = false;
    this.root.add(m);
    m.bind(this.skeleton, new THREE.Matrix4());
    this.meshes.push(m);
    const lg = geo.userData.lod as THREE.BufferGeometry | undefined;
    if (lg) { this.lods.push([m, geo, lg]); rigs.add(this); }
    return m;
  }
  lods: [THREE.SkinnedMesh, THREE.BufferGeometry, THREE.BufferGeometry][] = [];
  private far = false;
  private static cp = new THREE.Vector3();
  private static hp = new THREE.Vector3();
  /** 遠くの人物は軽い造形に（頂点と骨は共有、添字だけ差し替え） */
  static updateLods(cam: THREE.Camera): void {
    cam.getWorldPosition(Rig.cp);
    for (const r of rigs) {
      const d = r.bones.hips.getWorldPosition(Rig.hp).distanceTo(Rig.cp);
      const far = r.far ? d > LOD_NEAR : d > LOD_FAR;
      if (far === r.far) continue;
      r.far = far;
      for (const [m, hi, lo] of r.lods) m.geometry = far ? lo : hi;
    }
  }
  b(n: BoneName): THREE.Bone { return this.bones[n]; }
  /** 全身を基本姿勢へ */
  reset(): void { for (const n of BONES) { this.bones[n].quaternion.identity(); } const h = this.rest.hips; this.bones.hips.position.set(h[0], h[1], h[2]); }
}
