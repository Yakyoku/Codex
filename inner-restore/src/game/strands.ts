import * as THREE from 'three/webgpu';

/**
 * 粘液の糸（動き⑪ 2026-12-10）：ねばる床（粘液・絨毛・大腸・血のかたまり）で、足が床から離れるときに、
 * 床と足の指の間に細い糸が伸び、細くなって 0.3 秒ほどで切れる。音の「ぬちゃ」と同じ瞬間に見える。
 * 単位は µm（1µm＝85cm 相当）。足の指の骨の位置を足裏の目安に使う。
 */
export class Strands {
  group = new THREE.Group();
  private items: { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; anchor: THREE.Vector3; t: number; on: boolean; down: boolean }[] = [];
  /** 糸が出た回数（測定用） */ count = 0;
  /** いま見えている糸の長さの最大（測定用） */ maxLen = 0;
  static GROUND = 0.06; static BREAK_LEN = 0.32; static LIFE = 0.32; static R = 0.045;
  private up = new THREE.Vector3(0, 1, 0); private d = new THREE.Vector3();
  constructor(color = 0xdfe8b8) {
    // 両端が太く、真ん中が細い（のびた粘りの糸の形）。高さ 0〜1、半径は端で 1、真ん中で 0.3
    const prof: THREE.Vector2[] = []; for (let j = 0; j <= 10; j++) { const y = j / 10; prof.push(new THREE.Vector2(0.3 + 0.7 * Math.pow(Math.abs(2 * y - 1), 1.6), y)); }
    const geo = new THREE.LatheGeometry(prof, 8);
    for (let i = 0; i < 2; i++) {
      const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.25, metalness: 0, transparent: true, opacity: 0.85, depthWrite: false });
      const mesh = new THREE.Mesh(geo, mat); mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 2; this.group.add(mesh);
      this.items.push({ mesh, mat, anchor: new THREE.Vector3(), t: 9, on: false, down: true });
    }
  }
  /** feet：左右の足の指の位置（ワールド）。floor：その場所の床の高さ。on：ねばる床で歩いているとき */
  update(dt: number, feet: THREE.Vector3[], floor: (x: number, z: number) => number, on: boolean) {
    this.maxLen = 0;
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i], p = feet[i]; if (!p) continue;
      const fy = floor(p.x, p.z), h = p.y - fy, down = h < Strands.GROUND;
      if (on && it.down && !down) { it.on = true; it.t = 0; it.anchor.set(p.x, fy, p.z); this.count++; }   // 足が床から離れた瞬間
      it.down = down; it.t += dt;
      if (it.on) {
        this.d.subVectors(p, it.anchor); const len = this.d.length();
        if (!on || down || it.t > Strands.LIFE || len > Strands.BREAK_LEN) it.on = false;
        else {
          const k = len / Strands.BREAK_LEN, r = Strands.R * (1 - 0.65 * k) * (1 - 0.5 * it.t / Strands.LIFE);   // のびるほど細く
          it.mesh.position.copy(it.anchor); it.mesh.quaternion.setFromUnitVectors(this.up, this.d.normalize()); it.mesh.scale.set(r, Math.max(0.001, len), r);
          it.mat.opacity = 0.85 * (1 - 0.5 * k); this.maxLen = Math.max(this.maxLen, len);
        }
      }
      it.mesh.visible = it.on;
    }
  }
}
