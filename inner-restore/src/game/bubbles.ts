// 泳ぐときの泡（動き㉜、2026-12-09）：体液の中を泳いでも、水の中らしいしるしが無かった。
//   潜行士の背中の生命維持の装置（頭の後ろ）から、かく速さに合わせて小さな泡が出て、ゆらゆら揺れながら上り、少しずつ大きくなって消える。
//   床をけって泳ぎ出す瞬間は、足もとから泡がまとめて出る。泡は輪の形（縁が明るく、中は透ける）。
//   消えた泡は大きさ 0 にして描かない（色の薄さを 1 つずつ変えられないため）。最大 64 個を使い回す
import * as THREE from 'three/webgpu';
import { float, saturate, color, mix } from 'three/tsl';
import { dotR } from '../core/points';

const N = 64;
export class Bubbles {
  mesh: THREE.InstancedMesh;
  private p = new Float32Array(N * 3); private v = new Float32Array(N * 3);
  private age = new Float32Array(N).fill(9); private life = new Float32Array(N); private size = new Float32Array(N); private ph = new Float32Array(N);
  private next = 0; private acc = 0; private mx = new THREE.Matrix4(); private tmp = new THREE.Vector3();
  /** 試験用：いま見えている泡の数と、これまでに出した数 */
  stats = { alive: 0, spawned: 0 };
  constructor(private scale = 1) {
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    const rim = saturate(dotR).pow(3);
    m.colorNode = mix(color(0x9fe9ff), color(0xffffff), rim);
    m.opacityNode = rim.mul(0.75).add(0.06).mul(float(1));
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 1), m, N);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 55; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < N; i++) { this.mx.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, this.mx); }
  }
  private spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, s: number, life: number) {
    const i = this.next; this.next = (this.next + 1) % N;
    this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.p[i * 3 + 2] = z; this.v[i * 3] = vx; this.v[i * 3 + 1] = vy; this.v[i * 3 + 2] = vz;
    this.age[i] = 0; this.life[i] = life; this.size[i] = s * this.scale; this.ph[i] = Math.random() * 6.28; this.stats.spawned++;
  }
  /** 床をけって泳ぎ出す瞬間：足もとから泡をまとめて出す */
  burst(at: THREE.Vector3) {
    for (let k = 0; k < 10; k++) { const a = Math.random() * 6.28, r = 0.15 + Math.random() * 0.35;
      this.spawn(at.x + Math.cos(a) * r, at.y + 0.1 + Math.random() * 0.2, at.z + Math.sin(a) * r, Math.cos(a) * 0.6, 0.9 + Math.random() * 0.8, Math.sin(a) * 0.6, 0.07 + Math.random() * 0.09, 1.4 + Math.random() * 0.8); }
  }
  /** swim：泳いでいる重み（0〜1）、stroke：かく速さ（µm/秒）、from：泡の出る所（頭の後ろ）、back：体の後ろ向き */
  update(dt: number, swim: number, stroke: number, from: THREE.Vector3 | null, back: THREE.Vector3 | null) {
    if (swim > 0.5 && from && back) {
      this.acc += dt * (1.5 + Math.min(5, stroke * 2.2));   // 1秒あたり 1.5〜6.5 個
      while (this.acc >= 1) { this.acc -= 1;
        this.tmp.copy(from).addScaledVector(back, 0.18).add(new THREE.Vector3((Math.random() - 0.5) * 0.1, (Math.random() - 0.5) * 0.1, (Math.random() - 0.5) * 0.1));
        this.spawn(this.tmp.x, this.tmp.y, this.tmp.z, back.x * 0.3, 0.5 + Math.random() * 0.4, back.z * 0.3, 0.05 + Math.random() * 0.07, 1.8 + Math.random() * 1.2); }
    } else this.acc = 0;
    let alive = 0; const drag = Math.exp(-dt * 1.5);
    for (let i = 0; i < N; i++) {
      if (this.age[i] >= this.life[i]) { if (this.age[i] < 9) { this.age[i] = 9; this.mx.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, this.mx); } continue; }
      this.age[i] += dt; alive++;
      const k = this.age[i] / this.life[i], w = Math.sin(this.ph[i] + this.age[i] * 7) * 0.25;   // ゆらゆら（左右に揺れながら上る）
      this.v[i * 3] *= drag; this.v[i * 3 + 2] *= drag; this.v[i * 3 + 1] += (0.75 - this.v[i * 3 + 1]) * Math.min(1, dt * 2);   // 浮く力で上へ一定の速さに近づく
      this.p[i * 3] += (this.v[i * 3] + w) * dt; this.p[i * 3 + 1] += this.v[i * 3 + 1] * dt; this.p[i * 3 + 2] += (this.v[i * 3 + 2] + w * 0.6) * dt;
      const s = this.size[i] * (1 + 0.6 * k) * Math.min(1, this.age[i] * 10) * (k > 0.88 ? (1 - k) / 0.12 : 1);   // 出てすぐふくらみ、上るほど大きく、最後はしぼんで消える
      this.mx.makeScale(s, s, s).setPosition(this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2]); this.mesh.setMatrixAt(i, this.mx);
    }
    this.stats.alive = alive; this.mesh.instanceMatrix.needsUpdate = true;
  }
}
