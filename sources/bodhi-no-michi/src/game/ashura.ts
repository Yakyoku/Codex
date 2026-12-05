// 第1章「阿修羅 ― 忍辱」。序章の受け・返し・輪・判定・手引きをそのまま受け継ぎ、舞台・師・流れを差し替える。
// 怒りの火（瞋）と阿修羅の技（雨・挑発・三面）は docs/ch1-design.md の順に足していく。
import * as THREE from 'three';
import { blotMaterial } from '../engine/watercolor';
import { Prologue } from './prologue';
import { buildAshura, ashuraGroundY } from '../scenes/ashura';
import { createMonk, createNio, createAshura, ASHURA_STAND, MONK_IDLE } from './actors';
import type { PrologueScene } from '../scenes/prologue';

type Deity = Prologue['nio'][number];

export class AshuraChapter extends Prologue {
  private started = false;

  override async load(progress: (p: number, label: string) => void): Promise<void> {
    progress(0.1, '紙を湿らせています');
    const sc = await buildAshura();
    const far = new THREE.Vector3(0, 0, 999), home = sc.deityHome.clone();
    // 序章の舞台と同じ形にそろえる（地蔵はいない。尊格の定位置は阿修羅ひとり）
    this.scene = { group: sc.group, update: (dt, t) => sc.update(dt, t), jizoPos: far, nioHome: [home, far.clone()], setPhaseLook: () => {}, dispose: () => {} } satisfies PrologueScene;
    progress(0.45, '人の形を起こしています');
    this.monk = await createMonk();
    progress(0.65, '阿修羅を彫っています');
    const ash = await createAshura();
    // 序章の仕組みは二尊を前提にしているので、二人目は舞台に出さない控え（常に休み）として置く
    const spare = await createNio('un');
    const root = this.stage.scene; root.add(this.scene.group, this.flash);
    this.monk.groundY = ashuraGroundY; root.add(this.monk.root, this.monk.shadow);
    this.monk.onStep = () => this.audio.sfx('step', { pos: [this.monk.pos.x, this.monk.pos.y + 1, this.monk.pos.z], surface: 'earth', gain: 0.6 });
    const mk = (h: Deity['h'], at: THREE.Vector3, show: boolean): Deity => {
      h.groundY = ashuraGroundY;
      const ringMat = blotMaterial({ color: 0x3f4a66, opacity: 0, soft: 0.25, edge: 0.9 });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2), ringMat); ring.renderOrder = 3; ring.visible = false;
      if (show) root.add(h.root, h.shadow, ring);
      const d: Deity = { h, st: 'rest', t: 0, active: false, home: at, homeYaw: 0, move: 'smash', impactIn: 0, struck: false, ring, ringMat, lastCycle: -1, big: false, bigOpen: false, chargeT: 0, pincer: false, wind: 1, cool: 2, combo: 1, feint: 0, grace: 0, waveR: 0, waveHit: false, pat: 0, spam: 0, push: 0 };
      h.place(at.x, at.z, 0); h.target = ASHURA_STAND(0); h.rate = 5;
      return d;
    };
    const a = ash as Deity['h']; a.kind = 'a';
    this.nio = [mk(a, home, true), mk(spare, far.clone(), false)];
    // 墨しぶき（序章と同じ）
    (this as unknown as { burst: unknown }).burst = [0x2b3350, 0xb5432e, 0xd9a441].map(col => {
      const n = 36, mat = blotMaterial({ color: col, opacity: 0.9, soft: 0.45, edge: 0.6, billboard: true });
      const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), mat, n);
      const seed = new Float32Array(n * 4); for (let i = 0; i < n; i++) seed.set([Math.random(), Math.random(), Math.random(), 0], i * 4);
      mesh.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
      mesh.frustumCulled = false; mesh.renderOrder = 21; root.add(mesh);
      return { mesh, mat, p: new Float32Array(n * 8), seed, n };
    });
    this.monk.place(0, 8, Math.PI); this.monk.target = MONK_IDLE;
    progress(1, '筆を執ります');
  }

  override start(): void {
    this.mode = 'explore'; this.phase = 0; this.mind = 1; this.body = 1; this.inka = 0; this.ps = 'free'; this.camInit = false; this.started = false;
    this.monk.place(0, 9, Math.PI); this.camYaw = 0; this.camPitch = 0.16; this.checkpointDone = true;
    this.audio.playChapter('prologue'); this.audio.setPhase(0);
    this.setHint('荒れた都の奥へ。阿修羅が待っている');
  }

  protected override updateExplore(): void {
    const m = this.monk.pos, h = this.nio[0].h.pos;
    if (!this.started && !this.busy && Math.hypot(m.x - h.x, m.z - h.z) < 9) { this.started = true; void this.introCutscene(); }
  }

  protected override async introCutscene(): Promise<void> {
    this.busy = true; this.mode = 'cutscene'; this.setHint('');
    this.audio.sfx('bell');
    const h = this.nio[0].h.pos;
    void this.cineTo([1.6, 2.0, h.z + 9], [1.0, 2.6, h.z + 6], [h.x, 3.2, h.z], [h.x, 3.6, h.z], 8);
    await this.ui.subtitle('……また、争いの跡に人が来た。', '阿修羅', 3400);
    await this.ui.subtitle('打ってみよ。<br>怒りで打つなら、その一手は届かない。', '阿修羅', 5200);
    this.cine = null;
    await this.beginPhase(1);
    this.busy = false;
  }

  protected override async beginPhase(n: number): Promise<void> {
    this.phase = n; this.mode = 'trial'; this.inka = 0;
    this.audio.setPhase(n);
    const [a, b] = this.nio;
    a.active = true; b.active = false; b.st = 'rest';
    a.st = 'approach'; a.t = 0; a.cool = 1.6; a.pat = 0; a.spam = 0;
    this.phaseName = ['', '第一段　雨 ― 受けとめる', '第二段　挑発 ― 偽りの隙', '第三段　三面 ― 向けられた顔'][n];
    this.setHint(n === 1 ? '輪が重なった瞬間に「受」。返すのは、本当の隙だけ' : n === 2 ? '構えを解いて誘ってくる。急いで打てば、心が乱れる' : '三つの顔のうち、どれが見ているかを観る', 9);
  }

  protected override async phaseCleared(): Promise<void> {
    this.busy = true; this.tut = null;
    for (const d of this.nio) { if (d.st === 'windup' || d.st === 'strike' || d.st === 'wave' || d.st === 'open') d.st = 'recover'; d.t = 0; d.grace = 0; }
    this.audio.sfx('bell');
    if (this.phase === 1) { await this.ui.subtitle('……受けるだけか。<br>それとも、耐えているのか。', '阿修羅', 4600); await this.beginPhase(2); }
    else if (this.phase === 2) { await this.ui.subtitle('誘いに乗らぬ者は、久しぶりだ。', '阿修羅', 4200); await this.beginPhase(3); }
    else { await this.inkaScene(); return; }
    this.busy = false;
  }

  protected override async inkaScene(): Promise<void> {
    this.mode = 'cutscene'; this.ps = 'free'; this.phaseName = '';
    this.audio.setPhase(0);
    for (const d of this.nio) { d.active = false; d.st = 'acknowledge'; d.t = 0; }
    this.mind = 1;
    const h = this.nio[0].h.pos, mk = this.monk.pos;
    this.monk.yaw = Math.atan2(h.x - mk.x, h.z - mk.z); this.ps = 'pray';
    void this.cineTo([mk.x + 2.5, 1.8, mk.z + 3], [mk.x + 3.5, 2.6, mk.z + 1], [h.x, 3.4, h.z], [h.x, 3.6, h.z], 9);
    await this.ui.subtitle('怒りは、己を焼く火だった。', '阿修羅', 4200);
    this.audio.sfx('inka'); this.virtue = true;
    await this.hooks.onInka();
    await this.ui.subtitle('打たずに受けた一手が、いちばん深く届いた。', '蓮', 4800);
    this.cine = null; this.mode = 'done'; this.busy = false;
    this.hooks.onDone();
  }
}
