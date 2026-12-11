// 動き⑩（2026-12-11）：形どおりの当たり。物の三角形を xz の格子（既定 0.5µm 目）へ書き、場所ごとに「床からの高さの上下」を持つ。
//   潜行士の体（足もと〜頭）がその高さの範囲にかかり、物の上端が床から 1µm を超える所に体（半径 rad）が入ると、
//   近くの塞がった格子の重心と反対の向きへ押し戻す（壁に沿って横へ滑っていかないように）。上へ泳いで物より高くなれば越えられる。
//   持ち主（owner）ごとに当たりを切れる（治って消える細胞など）
import * as THREE from 'three/webgpu';

export class ObstacleGrid {
  private nx: number; private nz: number; private top: Float32Array; private bot: Float32Array; private own: Int16Array;
  enabled: (owner: number) => boolean = () => true;
  constructor(private w: number, private d: number, private floorAt: (x: number, z: number) => number, private cell = 0.5, private head = 1.9) {
    this.nx = Math.ceil(w / cell); this.nz = Math.ceil(d / cell);
    this.top = new Float32Array(this.nx * this.nz).fill(-99); this.bot = new Float32Array(this.nx * this.nz).fill(99); this.own = new Int16Array(this.nx * this.nz).fill(-1);
  }
  /** インスタンス i の形を書く（matrix はワールドへの行列。InstancedMesh なら getMatrixAt に matrixWorld を掛けたもの） */
  addGeometry(geo: THREE.BufferGeometry, matrix: THREE.Matrix4, owner = 0) {
    const pa = geo.attributes.position, ix = geo.index, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), C = this.cell;
    const n = ix ? ix.count : pa.count;
    for (let t = 0; t < n; t += 3) {
      const i0 = ix ? ix.getX(t) : t, i1 = ix ? ix.getX(t + 1) : t + 1, i2 = ix ? ix.getX(t + 2) : t + 2;
      a.fromBufferAttribute(pa, i0).applyMatrix4(matrix); b.fromBufferAttribute(pa, i1).applyMatrix4(matrix); c.fromBufferAttribute(pa, i2).applyMatrix4(matrix);
      const hi = Math.max(a.y, b.y, c.y), lo = Math.min(a.y, b.y, c.y);
      const x0 = Math.floor((Math.min(a.x, b.x, c.x) + this.w / 2) / C), x1 = Math.floor((Math.max(a.x, b.x, c.x) + this.w / 2) / C);
      const z0 = Math.floor((Math.min(a.z, b.z, c.z) + this.d / 2) / C), z1 = Math.floor((Math.max(a.z, b.z, c.z) + this.d / 2) / C);
      for (let gx = Math.max(0, x0); gx <= Math.min(this.nx - 1, x1); gx++) for (let gz = Math.max(0, z0); gz <= Math.min(this.nz - 1, z1); gz++) {
        const o = gz * this.nx + gx, f = this.floorAt(gx * C - this.w / 2, gz * C - this.d / 2);
        this.top[o] = Math.max(this.top[o], hi - f); this.bot[o] = Math.min(this.bot[o], lo - f); this.own[o] = owner;
      }
    }
  }
  private at(x: number, z: number) { const gx = Math.floor((x + this.w / 2) / this.cell), gz = Math.floor((z + this.d / 2) / this.cell); return gx < 0 || gz < 0 || gx >= this.nx || gz >= this.nz ? -1 : gz * this.nx + gx; }
  /** 足もとの床からの高さ feet の体が、(x, z) の半径 r の中で物にかかるか */
  private hitCell(o: number, feet: number) { return o >= 0 && this.top[o] > 1 && this.top[o] > feet && this.bot[o] < feet + this.head && (this.own[o] < 0 || this.enabled(this.own[o])); }
  blocked(x: number, z: number, feet: number, r: number) {
    for (let dx = -r; dx <= r + 1e-6; dx += this.cell) for (let dz = -r; dz <= r + 1e-6; dz += this.cell) { if (dx * dx + dz * dz > r * r) continue; if (this.hitCell(this.at(x + dx, z + dz), feet)) return true; }
    return false;
  }
  /** 体が物にかかっていたら、近くの空いた所へ押し戻す */
  push(p: THREE.Vector3, rad: number) {
    const feet = p.y - this.floorAt(p.x, p.z); if (!this.blocked(p.x, p.z, feet, rad)) return false;
    let cx = 0, cz = 0, cn = 0; const R = rad + 1.5;
    for (let dx = -R; dx <= R + 1e-6; dx += this.cell) for (let dz = -R; dz <= R + 1e-6; dz += this.cell) { if (dx * dx + dz * dz > R * R) continue; if (this.hitCell(this.at(p.x + dx, p.z + dz), feet)) { cx += dx; cz += dz; cn++; } }
    const cl = Math.hypot(cx, cz);
    if (cn && cl > 1e-6) for (let d = 0.1; d <= 8; d += 0.1) { const x = p.x - cx / cl * d, z = p.z - cz / cl * d; if (!this.blocked(x, z, feet, rad)) { p.x = x; p.z = z; return true; } }
    for (let d = 0.25; d <= 8; d += 0.25) for (let a = 0; a < 16; a++) { const x = p.x + Math.cos(a / 16 * Math.PI * 2) * d, z = p.z + Math.sin(a / 16 * Math.PI * 2) * d; if (!this.blocked(x, z, feet, rad)) { p.x = x; p.z = z; return true; } }
    return false;
  }
}
