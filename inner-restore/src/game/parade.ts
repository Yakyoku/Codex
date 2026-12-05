// 体の住人のお祝い（キャラクター⑬）：閉塞点がほぐれると、話しかけた住人（src/data/residents.ts）の仲間が数ひき、
// ほぐれた場所から跳ねるように現れ、くるくる回りながら潜行士のほうへ集まり、輪になって弾んでから、ふっと消える。
// 形は図鑑の3D模型（src/game/viewer.ts と同じもの）を、実際の大きさのまま使う。潜行士（2µm）より大きすぎる住人（9µm 超）は出さない（視界をふさぐため）。
import * as THREE from 'three/webgpu';
import { loadGLB } from '../core/assets';
import { modelSrc } from './viewer';

const geoCache = new Map<string, Promise<THREE.BufferGeometry | null>>();
function geoOf(id: string) {
  const src = modelSrc(id); if (!src || src.scale) return Promise.resolve(null);   // 拡大・縮小して見せる模型は使わない（実寸でない）
  if (!geoCache.has(id)) geoCache.set(id, loadGLB(src.url, false, true).then((g) => {
    let geo: THREE.BufferGeometry | null = null;
    g.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.name === src.mesh) { m.updateWorldMatrix(true, false); geo = m.geometry.clone().applyMatrix4(m.matrixWorld); } });
    if (!geo) return null; const g2 = geo as THREE.BufferGeometry; g2.computeBoundingBox(); const c = g2.boundingBox!.getCenter(new THREE.Vector3()); g2.translate(-c.x, -c.y, -c.z); g2.computeBoundingSphere();
    return g2.boundingSphere!.radius * 2 > 9 ? null : g2;
  }).catch(() => null));
  return geoCache.get(id)!;
}

/** 区域の住人の模型を前もって読む（ほぐした瞬間に間に合うように） */
export const preloadParade = (ids: string[]) => { for (const id of ids) void geoOf(id); };

export class Parade {
  group = new THREE.Group();
  private items: { m: THREE.Mesh; ph: number; a: number }[] = [];
  private mat: THREE.MeshPhysicalNodeMaterial | null = null;
  private t = 0; private life = 0; private size = 1;
  private at = new THREE.Vector3(); private ctr = new THREE.Vector3();
  constructor(private floor: (x: number, z: number) => number) {}
  async play(id: string, at: THREE.Vector3, delay = 0.6) {
    const geo = await geoOf(id); if (!geo) return;
    this.clear();
    const src = modelSrc(id)!; this.size = geo.boundingSphere!.radius;
    // 場面はノードの材質で描く（後処理の出力に合わせる）ので、図鑑と同じ色をノードの材質で
    this.mat = new THREE.MeshPhysicalNodeMaterial({ color: src.col ?? (id === 'rbc' ? 0x9a1c18 : id === 'rpe' ? 0x4a2a1c : id === 'rod' ? 0xd8c0cc : 0xe4e0dc), roughness: 0.35, clearcoat: 0.4, transparent: true, opacity: 0,
      emissive: new THREE.Color(0x141414) });
    const n = this.size < 1.5 ? 6 : this.size < 4 ? 5 : 4;
    for (let i = 0; i < n; i++) { const m = new THREE.Mesh(geo, this.mat); m.frustumCulled = false; m.renderOrder = 7; this.group.add(m); this.items.push({ m, ph: i * 1.7, a: (i / n) * Math.PI * 2 }); }
    this.at.copy(at); this.ctr.copy(at); this.t = -delay; this.life = 7;
  }
  private clear() { for (const it of this.items) this.group.remove(it.m); this.items = []; this.mat?.dispose(); this.mat = null; }
  update(dt: number, diver: THREE.Vector3) {
    if (!this.items.length) return;
    this.t += dt; const t = this.t;
    if (t < 0) { for (const it of this.items) it.m.visible = false; return; }
    if (t > this.life) { this.clear(); return; }
    // 集まる先：潜行士のすぐ前（ほぐれた場所の側）。遠くでほぐしても、潜行士のまわりへ泳いでくる
    const R = this.size * 1.4 + 1.1, s = this.size;
    const dx = this.at.x - diver.x, dz = this.at.z - diver.z, d = Math.hypot(dx, dz) || 1, near = Math.min(d, R * 1.7 + 3.5 + this.size * 1.5);   // 輪がカメラの前をふさがない距離
    const k = THREE.MathUtils.smoothstep(t, 0.6, 3.4);
    this.ctr.set(THREE.MathUtils.lerp(this.at.x, diver.x + (dx / d) * near, k), 0, THREE.MathUtils.lerp(this.at.z, diver.z + (dz / d) * near, k));
    for (const it of this.items) {
      it.m.visible = true;
      const a = it.a + t * 0.9, x = this.ctr.x + Math.cos(a) * R, z = this.ctr.z + Math.sin(a) * R;
      const hop = Math.abs(Math.sin(t * 4.2 + it.ph)) * (0.5 + Math.min(s, 2) * 0.3) * (t < 0.5 ? t / 0.5 : 1);
      const squash = 1 + 0.14 * Math.cos(t * 8.4 + it.ph * 2);   // 跳ねるたびに、つぶれて伸びる
      const rise = THREE.MathUtils.smoothstep(t, 0, 0.6);           // 床から、ぽんと出てくる
      it.m.position.set(x, this.floor(x, z) + s * 0.9 * rise + hop, z);
      it.m.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash)).multiplyScalar(0.35 + 0.65 * rise);
      it.m.rotation.set(Math.sin(t * 1.3 + it.ph) * 0.4, a + t * 1.6, 0);
    }
    this.mat!.opacity = Math.min(1, t / 0.4) * Math.min(1, (this.life - t) / 0.9);
  }
}
