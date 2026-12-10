// 第3章「不動明王 ― 精進」。序章の受け・返し・輪・判定・手引きを受け継ぎ、滝の岩屋で一人の師と向き合う。
// 受ける・躱す・返すたびに「精進の灯」が育ち、崩されても消えずに一段だけ下がる（docs/ch3-design.md）。
import * as THREE from 'three';
import { blotMaterial, wcMaterial } from '../engine/watercolor';
import { Prologue, N_CALM, N_RECEIVE_U, N_SMASH, N_PALM, N_SWEEP, N_STOMP } from './prologue';
import { buildFudo, fudoGroundY } from '../scenes/fudo';
import { createMonk, createNio, createFudo, FUDO_STAND, TENNO_ARM, MONK_IDLE, type Fudo } from './actors';
import type { Pose } from '../engine/humanoid';
import type { PrologueScene } from '../scenes/prologue';
import type { InputState, HudState } from './contracts';

type Deity = Prologue['nio'][number];
const LAMP_MAX = 5, LAMP_MIN = 0.5;
/** 羂索をほどく息の拍（秒）と、拍に合ったとみなす幅（秒） */
const BEAT = 0.9, BEAT_WIN = 0.2;

export class FudoChapter extends Prologue {
  private started = false;
  private fudo!: Fudo;
  private sc!: Awaited<ReturnType<typeof buildFudo>>;
  /** 精進の灯（0.5..5）。受ける・躱す・返すと育ち、崩されると一段下がる */
  lamp = 1; lampLog = { peak: 1, dimmed: 0, bound: 0, freed: 0, beatMiss: 0, lampCounter: 0 };
  private seen = { perfect: 0, guard: 0, evade: 0, counter: 0 }; private idleT = 0;
  /** 羂索：捕らわれているあいだの残りの息（0 なら自由） */
  bound = 0; private boundT = 0; private beatN = -1; private beatUsed = -1;
  private rope: THREE.Mesh | null = null; private ropeMat!: THREE.Material; private coil: THREE.Mesh | null = null;
  private flameK = 0.45;

  private get d(): Deity { return this.nio[0]; }

  private grow(v: number): void {
    const before = Math.floor(this.lamp);
    this.lamp = Math.min(LAMP_MAX, this.lamp + v); this.lampLog.peak = Math.max(this.lampLog.peak, this.lamp);
    if (Math.floor(this.lamp) > before && this.mode === 'trial') this.audio.sfx('rin', { gain: 0.35, pitch: 1 + Math.floor(this.lamp) * 0.08 });
  }

  override update(rdt: number, inp: InputState): void {
    // 羂索に捕らわれているあいだは動けない。拍に合わせた「息」だけが届く
    let breath = false;
    if (this.bound > 0 && this.mode === 'trial' && !this.busy) {
      breath = this.bot ? this.botBeat() : inp.pressed.breathe;
      const none = { light: false, heavy: false, guard: false, dodge: false, breathe: false, pause: inp.pressed.pause, interact: false, touchEarth: false };
      inp = { ...inp, moveX: 0, moveY: 0, held: { ...none, pause: inp.held.pause }, pressed: none };
    }
    super.update(rdt, inp);
    const d = this.d;
    if (this.mode === 'trial' && !this.busy && !this.tut) {
      // 灯を育てる：見事・受け・見切り・返し（序章の記録の増え方で知る）
      const s = this.stats;
      if (s.perfect > this.seen.perfect) this.grow(0.5 * (s.perfect - this.seen.perfect));
      if (s.guard > this.seen.guard) this.grow(0.2 * (s.guard - this.seen.guard));
      if (s.evade > this.seen.evade) this.grow(0.45 * (s.evade - this.seen.evade));
      if (s.counter > this.seen.counter) this.grow(0.35 * (s.counter - this.seen.counter));
      // 灯が細る：師から離れて、何もせずに立ち尽くす
      const far = d.h.pos.distanceTo(this.monk.pos) > 7.5, still = this.ps === 'free' && this.monk.vel.length() < 0.3 && this.bound <= 0;
      this.idleT = far && still ? this.idleT + rdt : 0;
      if (this.idleT > 3) { this.lamp = Math.max(LAMP_MIN, this.lamp - rdt * 0.12); if (this.idleT < 3 + rdt * 1.5) this.setHint('灯が細る ― 立ち止まらずに、師へ向かう', 4); }
      if (this.bound > 0) this.updateBound(rdt, breath);
      // 初めての縄の手引きは、羂索の言葉で
      if (this.tut === 'dodge' && this.phase === 2) this.tutWhy = '地を這う縄は受けでは止まらない';
    }
    for (const k of Object.keys(this.seen) as (keyof typeof this.seen)[]) this.seen[k] = this.stats[k];
    // 火焔：第三段で燃え上がり、大技の溜めでさらに高くなる
    const charge = d.big && d.st === 'windup' ? 1 - d.impactIn / Math.max(0.01, d.wind) : 0;
    const want = this.virtue ? 0.25 : this.phase === 3 && this.mode === 'trial' ? 0.85 + charge * 0.6 : this.phase === 0 ? 0.55 : 0.5;
    this.flameK += (want - this.flameK) * Math.min(1, rdt * 2.5); this.sc.flame(this.flameK);
    this.updateRope();
  }

  /** 捕らわれているあいだの拍：鈴が拍ごとに鳴り、拍に合った「息」で縄が一つ緩む */
  private updateBound(dt: number, breath: boolean): void {
    this.boundT += dt;
    const n = Math.floor(this.boundT / BEAT), ph = this.boundT - n * BEAT;
    if (n !== this.beatN) { this.beatN = n; this.audio.sfx('bell', { gain: 0.5, pitch: 1.6, pos: this.p3(this.monk.pos) }); }
    // 師は、縄を解くまで打ち込まない
    if (this.d.st === 'approach') this.d.cool = Math.max(this.d.cool, 1.3);
    this.ps = 'breathe';
    if (!breath) return;
    const near = Math.min(ph, BEAT - ph) <= BEAT_WIN, beat = ph < BEAT / 2 ? n : n + 1;
    if (near && beat !== this.beatUsed) {
      this.beatUsed = beat; this.bound--;
      this.audio.sfx('breathOut', { gain: 0.8, pos: this.p3(this.monk.pos) });
      if (this.bound <= 0) {
        this.bound = 0; this.lampLog.freed++; this.grow(0.5); this.mind = Math.min(1, this.mind + 0.15);
        this.ps = 'free'; this.pt = 0;
        this.audio.sfx('perfectGuard', { gain: 0.7, pitch: 1.25, pos: this.p3(this.monk.pos) });
        this.judge('ほどけた', '拍に合わせた息で、縄が解けた', 'great');
      } else this.judge('息', `拍に合った ― あと ${this.bound}`, 'good');
    } else {
      this.lampLog.beatMiss++;
      this.judge('乱れ', '急がずに ― 鈴の拍に合わせて「息」', 'bad');
    }
  }
  /** 自動操作：拍の頭で「息」を押す */
  private botBeat(): boolean {
    const ph = (this.boundT % BEAT), n = Math.floor(this.boundT / BEAT);
    return ph < 0.05 && n !== this.beatUsed && n > 0;
  }

  /** 羂索の縄：投げると地を這って蓮へ伸び、捕らえると腰に巻きつく */
  private updateRope(): void {
    if (!this.rope) {
      this.ropeMat = wcMaterial({ tint: 0xc9a24f, noiseScale: 4, dens: [1.5, 1.0, 0.4], mottle: 0.5, grain: 0.3, dry: 0.15, rim: 0.6, emph: 1 });
      this.rope = new THREE.Mesh(new THREE.BufferGeometry(), this.ropeMat); this.rope.frustumCulled = false; this.rope.visible = false;
      this.coil = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 6, 28).rotateX(Math.PI / 2), this.ropeMat); this.coil.visible = false;
      this.stage.scene.add(this.rope, this.coil);
    }
    const d = this.d, mk = this.monk;
    const throwing = this.phase === 2 && this.mode === 'trial' && d.move === 'sweep' && (d.st === 'windup' || d.st === 'strike') && !d.struck;
    const ext = this.bound > 0 ? 1 : throwing ? Math.max(0, Math.min(1, 1 - (d.impactIn - 0.05) / 0.55)) : 0;
    this.rope.visible = ext > 0.02;
    this.fudo.propL.visible = !this.rope.visible;   // 投げているあいだは、手に提げた縄を隠す
    this.coil!.visible = this.bound > 0;
    if (this.bound > 0) { this.coil!.position.set(mk.pos.x, mk.pos.y + 1.0, mk.pos.z); const k = 0.85 + this.bound * 0.05; this.coil!.scale.set(k, 1 + Math.sin(this.time * 9) * 0.05, k); }
    if (!this.rope.visible) return;
    const hand = d.h.boneWorld('handL', new THREE.Vector3());
    const end = this.bound > 0 ? new THREE.Vector3(mk.pos.x, mk.pos.y + 1.0, mk.pos.z) : new THREE.Vector3(mk.pos.x, 0, mk.pos.z);
    const pts: THREE.Vector3[] = [];
    const len = hand.distanceTo(end), side = new THREE.Vector3(-(end.z - hand.z), 0, end.x - hand.x).normalize();
    for (let i = 0; i <= 28; i++) {
      const u = (i / 28) * ext, p = hand.clone().lerp(end, u);
      const gy = fudoGroundY(p.x, p.z) + 0.08;
      if (this.bound > 0) p.y = Math.max(gy, p.y - Math.sin(u * Math.PI) * 0.6);                               // 張った縄が少したわむ
      else { const lift = Math.max(0, 1 - u * 4); p.y = gy + (hand.y - gy) * lift * lift; p.addScaledVector(side, Math.sin(u * len * 2.2 - this.time * 14) * 0.22 * (1 - lift)); }   // 地を這ってうねる
      pts.push(p);
    }
    this.rope.geometry.dispose();
    this.rope.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 56, 0.05, 5);
  }

  /** 火焔の段：二手目から三手ごとに、炎を燃え上がらせた剣の大技 */
  protected override startAttack(d: Deity, rebuke = false, force?: Deity['move']): void {
    super.startAttack(d, rebuke, force);
    if (this.phase === 3 && !rebuke && !force && !d.big && (d.move === 'smash' || d.move === 'palm') && d.pat % 3 === 2) {
      d.big = true; d.combo = 1; d.feint = 0; d.wind *= 1.9; d.impactIn = d.wind;
      if (!this.tutBig) { this.tutBig = true; this.setHint('炎の大技 ― 朱で受ければ大きな隙', 6); }
    }
  }

  protected override afterStrike(d: Deity): void {
    super.afterStrike(d);
    // 滝行：休みの短い、途切れない打ち込み
    if (this.phase === 1 && d.st === 'recover') d.cool = 0.85;
  }

  /** 羂索に捕らわれる・崩される：灯は消えずに一段だけ下がる */
  protected override struckBy(d: Deity): void {
    super.struckBy(d);
    if (this.mode !== 'trial') return;
    const before = this.lamp; this.lamp = Math.max(LAMP_MIN, this.lamp - 1); if (this.lamp < before) this.lampLog.dimmed++;
    if (this.phase === 2 && d.move === 'sweep' && this.bound <= 0) {
      this.bound = 3; this.boundT = 0.45; this.beatN = -1; this.beatUsed = -1; this.lampLog.bound++;
      this.judgeQ.pop(); this.judgeLog.pop();
      this.judge('捕らわれた', '鈴の拍に合わせて「息」を三度 ― 連打ではほどけない', 'bad');
      this.audio.sfx('guard', { gain: 0.7, pitch: 0.5, pos: this.p3(this.monk.pos) });
    } else this.setHint('崩れても、灯は消えない ― また向かう', 3);
  }

  /** 灯が高いほど、返しが深く届く。第三段の大返しは、灯が三段以上なら大きく届く */
  protected override tryHit(heavy: boolean): void {
    const d = this.nearestActive(), wasBig = !!d && d.st === 'open' && d.bigOpen, before = this.inka;
    super.tryHit(heavy);
    if (!d || this.mode !== 'trial' || this.inka <= before + 0.1) return;
    const lv = Math.floor(this.lamp);
    let add = 0.025 * lv;
    if (this.phase === 3 && wasBig && lv >= 3) {
      add += 0.2; this.lampLog.lampCounter++;
      this.judgeQ.pop(); this.judgeLog.pop();
      this.judge('灯の大返し', `灯 ${lv} 段 ― 歩みを重ねた一手は、炎を越えて届く`, 'counter');
      this.splash(2, this.flash.position.clone(), 26, 8);
    }
    this.inka = Math.min(1, this.inka + add);
  }

  /** この章の奥義の型 */
  protected override ougiStyle(n: number): ReturnType<Prologue['ougiStyle']> {
    void n;
    return { rounds: 1, wind: 2.6, speedUp: 0, stagger: 0.45, feintIdx: -1, allBig: true, text: ['炎を背に、長く深く溜める ― 動きたい心を抑え、朱の一瞬に「受」'] };
  }

  protected override attackPattern(): [Deity['move'], number, number][] {
    if (this.phase === 2) return [['sweep', 1, 0], ['palm', 1, 0], ['sweep', 1, 0], ['smash', 2, 0], ['sweep', 1, 0], ['palm', 2, 0]];
    if (this.phase === 3) return [['smash', 2, 0], ['palm', 1, 0], ['stomp', 1, 0], ['smash', 1, 0], ['palm', 2, 0], ['sweep', 1, 0]];
    // 滝行：一つひとつは軽いが、途切れずに続く連打
    return [['smash', 3, 0], ['palm', 2, 0], ['smash', 4, 0], ['palm', 3, 0]];
  }

  /** 不動明王の骨組みは仁王と同じ。胴は仁王の技、右腕は剣（持国天の剣の振り）、縄は左腕で投げる */
  protected override deityPoses(d: Deity): ReturnType<Prologue['deityPoses']> {
    const stand = FUDO_STAND(this.time);
    const body = (w: number, s: number): Pose => d.move === 'smash' ? N_SMASH(w, s) : d.move === 'palm' ? N_PALM(w, s) : d.move === 'sweep' ? N_SWEEP(w * 0.5, s * 0.5) : N_STOMP(w, s);
    const L = (a: number[], b: number[], c: number[], w: number, s: number): [number, number, number] => [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * w + (c[i] - b[i]) * s) as [number, number, number];
    const attack = (w: number, s: number): Pose => {
      const b = body(w, s);
      if (d.move === 'sweep') {
        // 羂索を投げる：左腕を後ろへ引き、低く前へ放る。剣は胸の前に立てたまま
        return { ...b, armR: stand.armR, foreR: stand.foreR, handR: stand.handR,
          armL: L(stand.armL!, [0.3, 0.7, -0.9], [-0.2, -1.3, -0.5], w, s), foreL: L(stand.foreL!, [0, -1.4, 0], [0, -0.1, 0], w, s), handL: [0, 0, 0] };
      }
      return { ...b, armL: stand.armL, foreL: stand.foreL, handL: stand.handL, ...TENNO_ARM('jikoku', d.move, w, s) };
    };
    return { stand, calm: { ...N_CALM, armR: stand.armR, foreR: stand.foreR }, receive: { ...N_RECEIVE_U, armR: stand.armR, foreR: stand.foreR }, attack };
  }

  override cue(): ReturnType<Prologue['cue']> {
    if (this.bound > 0 && this.mode === 'trial') {
      const ph = this.boundT % BEAT, near = Math.min(ph, BEAT - ph) <= BEAT_WIN;
      return near ? { text: '息', sub: `鈴の拍 ― 今「息」（あと ${this.bound}）`, action: 'breathe', urgent: true } : { text: '捕らわれた', sub: `鈴の拍を聞く ― 鳴った瞬間に「息」（あと ${this.bound}）`, action: 'breathe', urgent: false };
    }
    const d = this.d;
    if (!this.tut && this.mode === 'trial' && !this.busy && this.phase === 2 && d.move === 'sweep' && (d.st === 'windup' || d.st === 'strike') && !d.struck)
      return d.impactIn <= 0.3 ? { text: '躱す！', sub: '地を這う縄 ― 今「躱」', action: 'dodge', urgent: true } : { text: '羂索', sub: '縄が地を這って来る ― 受けずに「躱」の用意', action: 'dodge', urgent: false };
    return super.cue();
  }

  override takeJudges(): ReturnType<Prologue['takeJudges']> { const j = super.takeJudges(); return this.mode === 'cutscene' || this.mode === 'done' ? [] : j; }

  override hud(): HudState {
    const h = super.hud();
    if (this.mode !== 'trial' || !this.phase) return h;
    return { ...h, lamp: { level: this.lamp, max: LAMP_MAX, bound: this.bound > 0 ? this.bound : undefined } };
  }

  /** 確認用：縄を躱さない（捕らわれる流れを見る） */
  noDodge = false;
  /** 自動操作：精進の手本（離れずに向かい、縄は躱す） */
  protected override botInput(inp: InputState): InputState {
    const o = super.botInput(inp);
    if (this.mode !== 'trial' || this.busy) return o;
    const d = this.d;
    if (this.noDodge) { o.pressed.dodge = false; return o; }
    if (this.phase === 2 && d.move === 'sweep' && d.st === 'windup' && d.impactIn <= 0.2 && d.impactIn > 0.08 && this.ps !== 'dodge') o.pressed.dodge = true;
    return o;
  }

  override async load(progress: (p: number, label: string) => void): Promise<void> {
    progress(0.1, '紙を湿らせています');
    this.sc = await buildFudo();
    const far = new THREE.Vector3(0, 0, 999), home = this.sc.deityHome.clone();
    this.scene = { group: this.sc.group, update: (dt, t) => this.sc.update(dt, t), jizoPos: far, nioHome: [home, far.clone()], setPhaseLook: () => {}, dispose: () => {} } satisfies PrologueScene;
    progress(0.4, '人の形を起こしています');
    this.monk = await createMonk();
    progress(0.6, '不動明王を彫っています');
    this.fudo = await createFudo();
    const spare = await createNio('un');   // 序章の仕組みは二尊が前提。二人目は舞台に出さない控え
    const root = this.stage.scene; root.add(this.scene.group, this.flash);
    this.monk.groundY = fudoGroundY; root.add(this.monk.root, this.monk.shadow);
    this.monk.onStep = () => this.audio.sfx('step', { pos: [this.monk.pos.x, this.monk.pos.y + 1, this.monk.pos.z], surface: 'stone', ...this.monk.stepSound(), gain: 0.6 * this.monk.stepSound().gain });
    const mk = (h: Deity['h'], at: THREE.Vector3, show: boolean): Deity => {
      h.groundY = fudoGroundY;
      const ringMat = blotMaterial({ color: 0x3f4a66, opacity: 0, soft: 0.25, edge: 0.9 });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2), ringMat); ring.renderOrder = 3; ring.visible = false;
      if (show) root.add(h.root, h.shadow, ring);
      const d: Deity = { h, st: 'rest', t: 0, active: false, home: at, homeYaw: 0, move: 'smash', impactIn: 0, struck: false, ring, ringMat, lastCycle: -1, big: false, bigOpen: false, chargeT: 0, pincer: false, wind: 1, cool: 2, combo: 1, feint: 0, grace: 0, waveR: 0, waveHit: false, pat: 0, spam: 0, push: 0 };
      h.place(at.x, at.z, 0); h.rate = 5;
      return d;
    };
    const f = this.fudo as unknown as Deity['h']; f.kind = 'a';
    this.nio = [mk(f, home, true), mk(spare, far.clone(), false)];
    this.fudo.aimProps(FUDO_STAND(0));
    (this as unknown as { burst: unknown }).burst = [0x2b3350, 0xc8452e, 0xe0b25a].map(col => {
      const n = 36, mat = blotMaterial({ color: col, opacity: 0.9, soft: 0.45, edge: 0.6, billboard: true });
      const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), mat, n);
      const seed = new Float32Array(n * 4); for (let i = 0; i < n; i++) seed.set([Math.random(), Math.random(), Math.random(), 0], i * 4);
      mesh.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
      mesh.frustumCulled = false; mesh.renderOrder = 21; root.add(mesh);
      return { mesh, mat, p: new Float32Array(n * 8), seed, n };
    });
    this.monk.place(0, 10, Math.PI); this.monk.target = MONK_IDLE;
    (globalThis as unknown as { __ch3: unknown }).__ch3 = this;
    progress(1, '筆を執ります');
  }

  override start(): void {
    this.mode = 'explore'; this.phase = 0; this.mind = 1; this.body = 1; this.inka = 0; this.ps = 'free'; this.camInit = false; this.started = false; this.virtue = false;
    this.lamp = 1; this.bound = 0; this.tutSweep = true;   // 縄の手引きは羂索の言葉で出す（序章の「薙ぎ払い」の言葉は使わない）
    this.monk.place(0, 10.5, Math.PI); this.camYaw = 0; this.camPitch = 0.16; this.checkpointDone = true;
    this.audio.playChapter('fudo'); this.audio.setPhase(0);
    this.setHint('滝の音の方へ。岩屋に師が待つ');
  }

  protected override updateExplore(): void {
    const m = this.monk.pos, h = this.d.h.pos;
    if (!this.started && !this.busy && Math.hypot(m.x - h.x, m.z - h.z) < 10) { this.started = true; void this.introCutscene(); }
  }

  protected override async introCutscene(): Promise<void> {
    this.busy = true; this.mode = 'cutscene'; this.setHint('');
    this.audio.sfx('bell');
    const h = this.d.h.pos;
    // 滝を見上げてから、火焔を背負う師へ降りる
    void this.cineTo([2.5, 1.6, h.z + 10], [1.2, 2.4, h.z + 6.5], [0, 12, h.z - 16], [h.x, 4.0, h.z], 9);
    await this.hooks.onZukan('fudo');
    await this.ui.subtitle('滝の音が、谷じゅうを満たしている。', '', 3400);
    await this.ui.subtitle('来たか。<br>わしは動かぬ。だが、おまえは歩みを止めるな。', '不動明王', 4800);
    await this.ui.subtitle('受けるたび、躱すたびに、胸の<ruby>灯<rt>ともしび</rt></ruby>が育つ。<br>崩れても、灯は消えぬ。また向かえばよい。', '不動明王', 5600);
    this.cine = null;
    await this.beginPhase(1);
    this.busy = false;
  }

  protected override async beginPhase(n: number): Promise<void> {
    this.phase = n; this.mode = 'trial'; this.inka = 0; this.bound = 0;
    this.audio.setPhase(n);
    const [a, b] = this.nio;
    a.active = true; b.active = false; b.st = 'rest';
    a.st = 'approach'; a.t = 0; a.cool = 1.6; a.pat = 0; a.spam = 0;
    this.phaseName = ['', '第一段　滝行 ― 途切れずに受ける', '第二段　羂索 ― 捕らわれても、拍で解く', '第三段　火焔 ― 灯を高く'][n];
    this.setHint(n === 1 ? '休みの短い連打が続く。一つひとつ、輪が重なる瞬間に「受」' : n === 2 ? '地を這う縄は「躱」。捕らわれたら、鈴の拍に合わせて「息」' : '炎が燃え上がると大技。灯が三段あれば、大返しが深く届く', 9);
  }

  protected override async phaseCleared(): Promise<void> {
    this.busy = true; this.tut = null; this.bound = 0;
    for (const d of this.nio) { if (d.st === 'windup' || d.st === 'strike' || d.st === 'wave' || d.st === 'open') d.st = 'recover'; d.t = 0; d.grace = 0; }
    this.audio.sfx('bell');
    this.d.active = false; this.d.st = 'acknowledge'; this.d.t = 0;
    if (this.phase === 1) { await this.ui.subtitle('滝は、一度も止まらずに落ちている。<br>おまえの受けも、そうであった。', '不動明王', 4600); this.d.st = 'calm'; await this.beginPhase(2); }
    else if (this.phase === 2) { await this.ui.subtitle('縄に捕らわれても、息までは奪えぬ。', '不動明王', 4200); this.d.st = 'calm'; await this.beginPhase(3); }
    else { await this.inkaScene(); return; }
    this.busy = false;
  }

  protected override async inkaScene(): Promise<void> {
    this.mode = 'cutscene'; this.ps = 'free'; this.phaseName = ''; this.bound = 0; this.judgeQ.length = 0;
    this.audio.setPhase(0);
    for (const d of this.nio) { d.active = false; d.st = 'acknowledge'; d.t = 0; }
    this.mind = 1; this.virtue = true;
    const h = this.d.h.pos.clone(), mk = this.monk.pos.clone();
    const toM = new THREE.Vector3(mk.x - h.x, 0, mk.z - h.z).normalize(), side = new THREE.Vector3(-toM.z, 0, toM.x);
    const P = (v: THREE.Vector3): [number, number, number] => [v.x, v.y, v.z];
    // ① 火焔が静まり、師は目を閉じる。蓮の肩越しに見上げる
    const a1 = mk.clone().addScaledVector(toM, 2.4).addScaledVector(side, 1.2).setY(1.2), a2 = mk.clone().addScaledVector(toM, 1.8).addScaledVector(side, 0.6).setY(1.1);
    void this.cineTo(P(a1), P(a2), P(h.clone().setY(3.4)), P(h.clone().setY(3.8)), 4.6);
    await this.wait(1.6);
    this.monk.yaw = Math.atan2(h.x - mk.x, h.z - mk.z); this.ps = 'pray';
    await this.wait(2.2);
    await this.ui.subtitle('動かぬことは、止まることではない。<br>揺らがずに、歩み続けることだ。', '不動明王', 5000);
    // ② 滝と岩屋と二人を、高く引いて一枚の絵に
    const c1 = mk.clone().lerp(h, 0.5).addScaledVector(toM, 5).setY(2.4), c2 = mk.clone().lerp(h, 0.5).addScaledVector(toM, 15).addScaledVector(side, 3).setY(8);
    void this.cineTo(P(c1), P(c2), P(mk.clone().lerp(h, 0.5).setY(2.2)), P(new THREE.Vector3(0, 8, h.z - 10)), 10);
    this.audio.sfx('inka');
    await this.hooks.onInka();
    await this.ui.subtitle('崩れても、また向かえばいい。<br>その一歩ずつが、道だった。', '蓮', 4800);
    await this.ui.subtitle('谷を抜けて、道は続く。<br>次に待つのは、千の手で人々を救う師 ― <ruby>千手観音<rt>せんじゅかんのん</rt></ruby>。', '', 5200);
    this.cine = null; this.mode = 'done'; this.busy = false;
    this.hooks.onDone();
  }
}
