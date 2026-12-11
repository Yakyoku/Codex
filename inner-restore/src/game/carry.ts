// くすりの泡を運ぶ（手ごたえ・面白さ②、2026-12-11）：
//   区域の進み方が「閉塞点に光を当てる」だけだった。区域ごとに 2 つ、光の柱の立つ所に「くすりの泡」を置く。
//   潜行士が近づくと拾って頭の上に浮かべて運ぶ。閉塞点（6µm 以内）か、濁った暗い所（まわりの健康度が 0.4 未満、拾った所から 4µm 以上）に
//   着くか、運んだまま立ち止まって 1.5 秒たつと、はじけて半径 16µm を一気に治す（光を当てる約 1.3 秒ぶん）。
//   閉塞点のそばではじけると、塊も半分ほぐれる（呼ぶ側で stage.heal）。
//   「どこへ運ぶといちばん効くか」を考える遊び。画面版だけ（VR 版は手で泳ぐ操作のため、今は入れない）。
import * as THREE from 'three/webgpu';
import { tsl } from '../core/tsl';
import type { HealthField } from '../core/health';
import type { Plug } from '../stages/zone';
const { uv, float, color, length, saturate, sin, time } = tsl;

export interface CarryEvent { kind: 'pick' | 'burst'; at: THREE.Vector3; plug?: boolean }
interface Pod { p: THREE.Vector3; g: THREE.Group; pillar: THREE.Mesh; state: 'wait' | 'carry' | 'gone'; from: THREE.Vector3; still: number; fade: number }

export class Carry {
  readonly group = new THREE.Group();
  readonly pods: Pod[] = [];
  /** はじけた数（測定用） */ bursts = 0;
  private r = new THREE.Vector3();
  constructor(health: HealthField, size: [number, number], start: THREE.Vector3, plugs: Plug[], floorHeight: (x: number, z: number) => number,
    collide?: (p: THREE.Vector3, r: number) => void, n = 2, rnd: () => number = Math.random) {
    const sm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const r = length(uv().sub(0.5)).mul(2);
    sm.colorNode = color(0x9dffd8).mul(saturate(float(1).sub(r)).pow(1.6)).mul(sin(time.mul(4)).mul(0.15).add(0.95));
    const core = new THREE.MeshStandardMaterial({ color: 0xc8fff0, emissive: 0x5fe0b8, emissiveIntensity: 1.2, roughness: 0.15, transparent: true, opacity: 0.8 });
    const pm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    pm.colorNode = color(0x7dffcf).mul(float(1).sub(uv().y).pow(1.5)).mul(0.55);   // 光の柱：下が明るく、上へ消える
    const ball = new THREE.SphereGeometry(0.36, 20, 14), glowG = new THREE.PlaneGeometry(1.7, 1.7), pillG = new THREE.CylinderGeometry(0.35, 0.6, 14, 16, 1, true);
    pillG.translate(0, 7, 0);
    for (let k = 0; k < n; k++) {
      const p = new THREE.Vector3(); let best = -1e9;
      for (let i = 0; i < 60; i++) {
        const x = (rnd() - 0.5) * size[0] * 0.8, z = (rnd() - 0.5) * size[1] * 0.8, d = Math.hypot(x - start.x, z - start.z);
        if (d < 8) continue;
        let s = -Math.abs(d - 18) * 0.15 - health.sample(x, z) * 3;   // 入口から 18µm くらい、悪い所ほどよい
        for (const pl of plugs) if (Math.hypot(pl.p.x - x, pl.p.z - z) < 9) s -= 5;   // 拾ったとたんにはじけないよう、閉塞点（はじける 6µm）から離す
        for (const q of this.pods) if (Math.hypot(q.p.x - x, q.p.z - z) < 12) s -= 6;
        if (s > best) { best = s; p.set(x, 0, z); }
      }
      if (best === -1e9) p.set(start.x + 10, 0, start.z);
      collide?.(p, 1); p.y = floorHeight(p.x, p.z) + 1.1;
      const g = new THREE.Group(), b = new THREE.Mesh(ball, core), gl = new THREE.Mesh(glowG, sm); gl.name = 'glow'; gl.renderOrder = 3; g.add(b, gl);
      const pillar = new THREE.Mesh(pillG, pm); pillar.position.set(p.x, p.y - 1.1, p.z); pillar.renderOrder = 2;
      g.position.copy(p); this.group.add(g, pillar);
      this.pods.push({ p, g, pillar, state: 'wait', from: new THREE.Vector3(), still: 0, fade: 1 });
    }
  }
  /** 運んでいるか */
  get carrying() { return this.pods.some((q) => q.state === 'carry'); }
  /** まだ拾っていない泡（いちばん近いもの） */
  nearestWaiting(pos: THREE.Vector3) { let b: Pod | null = null, bd = 1e9; for (const q of this.pods) { if (q.state !== 'wait') continue; const d = q.p.distanceTo(pos); if (d < bd) { bd = d; b = q; } } return b ? { p: b.p, d: bd } : null; }
  /** 毎コマ。pos：潜行士の足もと、speed：速さ。拾った・はじけた出来事を返す */
  update(dt: number, t: number, pos: THREE.Vector3, speed: number, health: HealthField, plugs: Plug[], camera: THREE.Camera, active: boolean): CarryEvent | null {
    let ev: CarryEvent | null = null;
    for (const q of this.pods) {
      (q.g.getObjectByName('glow') as THREE.Object3D).quaternion.copy(camera.quaternion);
      if (q.state === 'wait') {
        q.g.position.set(q.p.x, q.p.y + Math.sin(t * 2 + q.p.x) * 0.18, q.p.z); q.g.rotation.y += dt;
        if (active && Math.hypot(pos.x - q.p.x, pos.z - q.p.z) < 1.9 && Math.abs(pos.y + 1 - q.p.y) < 3) { q.state = 'carry'; q.from.copy(pos); q.still = 0; ev = { kind: 'pick', at: q.p.clone() }; }
      } else if (q.state === 'carry') {
        q.pillar.visible = false;
        // 頭の左ななめ上に浮かべる（真上だと、肩ごしのカメラの視線の先をふさぐ）
        this.r.setFromMatrixColumn(camera.matrixWorld, 0); this.r.y = 0; this.r.normalize();
        const want = new THREE.Vector3(pos.x - this.r.x * 0.9, pos.y + 2.1 + Math.sin(t * 3) * 0.1, pos.z - this.r.z * 0.9);
        q.g.scale.setScalar(0.75);
        q.p.lerp(want, Math.min(1, dt * 7)); q.g.position.copy(q.p);
        let dark = 0; for (const [dx, dz] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]]) dark += health.sample(pos.x + dx, pos.z + dz); dark /= 5;
        q.still = speed < 0.05 ? q.still + dt : 0;
        const far = Math.hypot(pos.x - q.from.x, pos.z - q.from.z) > 4;
        const plug = plugs.some((pl) => !pl.cleared && Math.hypot(pl.p.x - pos.x, pl.p.z - pos.z) < 6);
        if (active && (plug || (far && dark < 0.4) || (q.still > 1.5 && dark < 0.75))) {
          q.state = 'gone'; this.bursts++; ev = { kind: 'burst', at: new THREE.Vector3(pos.x, pos.y, pos.z), plug };
          health.heal(pos.x, pos.z, 16, 1.2);
        }
      } else if (q.fade > 0) {
        q.fade = Math.max(0, q.fade - dt * 4); q.g.scale.setScalar(1 + (1 - q.fade) * 2.5); q.g.visible = q.fade > 0; q.pillar.visible = false;
      }
    }
    return ev;
  }
}
