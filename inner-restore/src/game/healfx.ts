// 治った瞬間の効果（第2ラウンド②）：病巣がほぐれた所・一区切り回復した所から、
//   ①地面をなでて広がる光の帯（低い円筒の壁。でこぼこの床でも埋もれない）
//   ②ふわっと舞い上がって、ゆっくり降りてくる光の粒（生き返る色＝淡い青緑から白へ）
//   を出す。画面版と VR 版で共用。同時に3つまで（古いものから使い回す）
import * as THREE from 'three/webgpu';
import { tsl } from '../core/tsl';
const { uniform, uv, float, color, mix, smoothstep, sin, length, pointUV, saturate } = tsl;

interface Slot { band: THREE.Mesh; pts: THREE.Points; uP: ReturnType<typeof uniform>; uA: ReturnType<typeof uniform>; t: number; life: number; at: THREE.Vector3; radius: number; pos: Float32Array; vel: Float32Array }

export class HealFX {
  group = new THREE.Group();
  private slots: Slot[] = []; private next = 0;
  constructor(private scale = 1) {
    const N = 110;
    for (let s = 0; s < 3; s++) {
      const uP = uniform(0), uA = uniform(0);
      // 光の帯：下ほど明るく、上は消える。広がるにつれて薄くなる
      const bm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      const v = uv().y, ripple = sin(uv().x.mul(6.283 * 18).add(uP.mul(20))).mul(0.15).add(0.85);
      bm.colorNode = mix(color(0x7fe8d0), color(0xf6fff9), smoothstep(0.5, 0.0, v)).mul(smoothstep(1.0, 0.0, v).pow(2.2)).mul(ripple).mul(uA).mul(1.6);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 64, 1, true).translate(0, 0.5, 0), bm);
      band.frustumCulled = false; band.renderOrder = 56; band.visible = false;
      // 光の粒
      const pos = new Float32Array(N * 3), vel = new Float32Array(N * 3);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const pm = new THREE.PointsNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
      const pr = length(pointUV.sub(0.5)).mul(2);
      pm.colorNode = mix(color(0x9ff5e0), color(0xffffff), saturate(float(1).sub(pr))).mul(saturate(float(1).sub(pr)).pow(2)).mul(uA.mul(0.9).add(0.1).mul(uA));
      pm.sizeNode = float(0.16 * scale);
      const pts = new THREE.Points(g, pm); pts.frustumCulled = false; pts.renderOrder = 57; pts.visible = false;
      this.group.add(band, pts);
      this.slots.push({ band, pts, uP, uA, t: 0, life: 0, at: new THREE.Vector3(), radius: 0, pos, vel });
    }
  }
  /** at：治った所（床の上の点）。big：病巣がほぐれたとき（大きく）／false：一区切りの回復（小さく） */
  play(at: THREE.Vector3, big = true) {
    const s = this.slots[this.next]; this.next = (this.next + 1) % this.slots.length;
    s.t = 0; s.life = big ? 2.2 : 1.5; s.radius = (big ? 9 : 4.5) * this.scale; s.at.copy(at);
    s.band.visible = true; s.pts.visible = true; s.band.position.copy(at);
    const n = s.pos.length / 3, sp = big ? 1 : 0.6;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * 0.8 * this.scale;
      s.pos[i * 3] = at.x + Math.cos(a) * r; s.pos[i * 3 + 1] = at.y + 0.2; s.pos[i * 3 + 2] = at.z + Math.sin(a) * r;
      const out = (0.8 + Math.random() * 2.6) * sp * this.scale, up = (1.6 + Math.random() * 3.2) * sp * this.scale;
      s.vel[i * 3] = Math.cos(a) * out; s.vel[i * 3 + 1] = up; s.vel[i * 3 + 2] = Math.sin(a) * out;
    }
  }
  update(dt: number) {
    for (const s of this.slots) {
      if (!s.band.visible) continue;
      s.t += dt; const k = Math.min(1, s.t / s.life);
      if (k >= 1) { s.band.visible = false; s.pts.visible = false; s.uA.value = 0; continue; }
      const ease = 1 - (1 - k) ** 3;                           // 速く広がって、ゆるやかに止まる
      const r = 0.3 + s.radius * ease;
      s.band.scale.set(r, (0.5 + 1.1 * (1 - k)) * this.scale, r);
      s.uP.value = k; s.uA.value = (1 - k) ** 1.6 * Math.min(1, s.t * 12);
      const n = s.pos.length / 3, drag = Math.exp(-dt * 1.8);
      for (let i = 0; i < n; i++) {                          // 舞い上がって、空気の抵抗でゆっくりになり、少し降りる
        s.vel[i * 3] *= drag; s.vel[i * 3 + 2] *= drag; s.vel[i * 3 + 1] = s.vel[i * 3 + 1] * drag - 0.5 * this.scale * dt;
        s.pos[i * 3] += s.vel[i * 3] * dt; s.pos[i * 3 + 1] += s.vel[i * 3 + 1] * dt; s.pos[i * 3 + 2] += s.vel[i * 3 + 2] * dt;
      }
      (s.pts.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  }
}
