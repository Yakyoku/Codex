// 閉塞点の「弱いところ」（手ごたえ・面白さ①、2026-12-08）：
//   光を当てつづけるだけの場面が長かった。閉塞点に光を当てている間、塊のまわりに光る弱いところが1つ現れ、
//   そこを狙うと速くほぐれる（2.6倍）。2.4秒ごと、または狙い当てて少したつと、別の場所へ移る（照準で追いかける遊び）。
//   画面版と VR 版で共用できるよう、見た目（group）と判定（update）だけを持つ。
// 手ごたえ・面白さ②（2026-12-08）：区域ごとに遊びを変える。
//   move ：ときどき場所を移る（目・腸・脳。照準で追いかける）
//   beat ：心臓・血管。輪は拍に合わせて光り、光っている間に当てたときだけ効く（リズムに合わせる）
//   sway ：鼻・肺。輪は息のように、ゆっくり左右にゆれ続ける（なめらかに追いつづける）
import * as THREE from 'three/webgpu';
import { tsl } from '../core/tsl';
import type { Plug } from '../stages/zone';
const { uniform, uv, float, color, sin, length, saturate, time } = tsl;

export type WeakMode = 'move' | 'beat' | 'sway';
export const weakModeFor = (stage: string): WeakMode => (stage === 'heart' || stage === 'vessel' ? 'beat' : stage === 'nose' || stage === 'lung' ? 'sway' : 'move');

export class WeakSpot {
  readonly group = new THREE.Group();
  readonly pos = new THREE.Vector3();
  private uOn = uniform(0); private uHit = uniform(0); private uBeat = uniform(1); private ring!: THREE.Mesh;
  private t = 0; private swayD = 2.4;
  /** beat：いま輪が光っている（当てると効く）か */
  open = true;
  private on = 0; private moveT = 0; private hitT = 0; private plug: Plug | null = null; private placed = false;
  /** 今の弱いところに当て始めた瞬間か（音・振動の合図に使う） */
  justHit = false;
  constructor(private scale = 1, readonly mode: WeakMode = 'move') {
    const rg = new THREE.RingGeometry(0.75 * scale, 1.25 * scale, 40); rg.rotateX(-Math.PI / 2);
    const rm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
    rm.colorNode = color(0xffd27a).mul(sin(time.mul(7)).mul(0.25).add(0.75)).mul(this.uOn).mul(this.uHit.mul(0.8).add(0.9)).mul(this.uBeat);
    const ring = new THREE.Mesh(rg, rm); ring.renderOrder = 58; this.ring = ring;
    const gm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
    const r = length(uv().sub(0.5)).mul(2);
    gm.colorNode = color(0xffe6a8).mul(saturate(float(1).sub(r)).pow(2.2)).mul(this.uOn).mul(this.uHit.mul(1.2).add(0.8)).mul(this.uBeat);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.2 * scale, 2.2 * scale), gm); glow.position.y = 0.7 * scale; glow.renderOrder = 59; glow.name = 'glow';
    this.group.add(ring, glow); this.group.visible = false;
  }
  private toward = 0;   // 閉塞点から潜行士の方向（弱いところは手前側の半分に出す。向こう側だと塊に隠れて見えない）
  private place(floorHeight: (x: number, z: number) => number) {
    const p = this.plug!.p, a = this.toward + (Math.random() - 0.5) * 2.4, d = (1.6 + Math.random() * 1.6) * this.scale;
    this.pos.set(p.x + Math.cos(a) * d, 0, p.z + Math.sin(a) * d); this.pos.y = floorHeight(this.pos.x, this.pos.z) + 0.08 * this.scale;
    this.moveT = 2.4; this.hitT = 0; this.placed = true; this.swayD = d;
  }
  private swayTo(floorHeight: (x: number, z: number) => number) {
    const p = this.plug!.p, a = this.toward + Math.sin(this.t * 0.75) * 1.15;
    this.pos.set(p.x + Math.cos(a) * this.swayD, 0, p.z + Math.sin(a) * this.swayD); this.pos.y = floorHeight(this.pos.x, this.pos.z) + 0.08 * this.scale;
  }
  /** 毎コマ呼ぶ。弱いところに光が当たっていれば true（呼ぶ側で治す力を足す） */
  update(dt: number, plugs: Plug[], firing: boolean, hit: THREE.Vector3, floorHeight: (x: number, z: number) => number, camera: THREE.Camera): boolean {
    this.justHit = false; this.t += dt;
    // beat：1.5 秒ごとに 0.55 秒だけ光る（光り始めに輪がふくらむ）
    if (this.mode === 'beat') { const ph = (this.t % 1.5) / 1.5; this.open = ph < 0.37; const pop = this.open ? 1 + 0.45 * Math.exp(-ph * 14) : 1; this.ring.scale.setScalar(pop); this.uBeat.value = this.open ? 1.25 : 0.22; }
    // 光が当たっている閉塞点（7µm 以内）を探す
    let target: Plug | null = null;
    if (firing) { let bd = 7;   // 閉塞点がほぐれる範囲（各区域の heal と同じ 7µm。VR の縮尺 scale には合わせない）
      for (const pl of plugs) { if (pl.cleared) continue; const d = Math.hypot(pl.p.x - hit.x, pl.p.z - hit.z); if (d < bd) { bd = d; target = pl; } } }
    if (target) this.toward = Math.atan2(camera.position.z - target.p.z, camera.position.x - target.p.x);
    if (target !== this.plug) { this.plug = target; this.placed = false; }
    if (this.plug && !this.placed) this.place(floorHeight);
    const want = this.plug ? 1 : 0; this.on += (want - this.on) * Math.min(1, dt * (want ? 8 : 4)); this.uOn.value = this.on;
    this.group.visible = this.on > 0.02; if (!this.plug) { this.uHit.value = 0; return false; }
    if (this.mode === 'sway') this.swayTo(floorHeight);
    this.group.position.copy(this.pos); (this.group.getObjectByName('glow') as THREE.Object3D).quaternion.copy(camera.quaternion);
    const on = Math.hypot(hit.x - this.pos.x, hit.z - this.pos.z) < 1.8 * this.scale && this.open;
    if (on) { if (this.hitT === 0) this.justHit = true; this.hitT += dt; } 
    this.uHit.value = (this.uHit.value as number) + ((on ? 1 : 0) - (this.uHit.value as number)) * Math.min(1, dt * 10);
    if (!on) this.hitT = 0;
    if (this.mode === 'move') { this.moveT -= dt; if (this.moveT <= 0 || this.hitT > 1.1) this.place(floorHeight); }
    else if (this.mode === 'beat' && this.hitT > 3.5) this.place(floorHeight);   // 同じ所でリズムを取りつづけたら、ときどき移る
    return on;
  }
}
