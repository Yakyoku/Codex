// 第2章「四天王 ― 持戒」。序章の受け・返し・輪・判定・手引きを受け継ぎ、四方の門の四人の師を順に巡る。
// 各段のはじめに天王が「戒」を授け、破るたびに戒の珠が欠ける（docs/ch2-design.md）。
import * as THREE from 'three';
import { blotMaterial } from '../engine/watercolor';
import { Prologue, N_CALM, N_RECEIVE_U, N_SMASH, N_PALM, N_SWEEP, N_STOMP } from './prologue';
import { buildShitenno, shitennoGroundY } from '../scenes/shitenno';
import { createMonk, createTenno, TENNO_STAND, TENNO_ARM, TENNO_INFO, MONK_IDLE, type Tenno, type TennoKind } from './actors';
import type { Pose } from '../engine/humanoid';
import type { PrologueScene } from '../scenes/prologue';
import type { InputState, HudState } from './contracts';

type Deity = Prologue['nio'][number];
const KINDS: TennoKind[] = ['jikoku', 'zocho', 'komoku', 'tamon'];
const BEADS = 3;
type Sign = '' | '受' | '躱' | '待';

export class ShitennoChapter extends Prologue {
  protected override ougiPhase(): number { return 0; }   // 奥義は置かない（この章の教えと最終段の作りに合わないため）
  private started = false;
  private D: Deity[] = [];
  /** 戒の珠（残り）と、破った記録 */
  beads = BEADS; preceptLog = { broken: 0, retries: 0, kept: 0 };
  private prevPs = 'free'; private brokeThis = false;
  /** 広目天の字（受・躱・待） */
  sign: Sign = ''; private signEl: THREE.Mesh | null = null; private signTex: THREE.CanvasTexture | null = null; private signCtx: CanvasRenderingContext2D | null = null; private signShown: Sign = '';
  /** 多聞天の鈴：打ち込みの数だけ鳴り、打つ間合いは「ち・ちん・（打つ）」の拍で知らせる */
  private bellQ: number[] = []; private tick = 0; bellsHeard = 0;

  private get cur(): Deity { return this.D[Math.max(0, this.phase - 1)] ?? this.D[0]; }
  private get kind(): TennoKind { return KINDS[Math.max(0, this.phase - 1)]; }

  /** 戒を破った */
  private breakPrecept(why: string): void {
    if (this.mode !== 'trial' || this.busy || this.brokeThis) return;
    this.brokeThis = true; this.beads--; this.preceptLog.broken++;
    this.audio.sfx('guard', { gain: 0.9, pitch: 0.55 });
    this.shake = 0.25;
    if (this.beads > 0) { this.judge('戒を破る', why + `（珠 残り ${this.beads}）`, 'bad'); return; }
    // 珠が尽きた：この段の初めからやり直す（傷つきはしない）
    this.judge('珠が尽きた', '戒を結び直して、もう一度', 'bad');
    this.preceptLog.retries++; this.beads = BEADS; this.inka = 0;
    this.setHint(`戒「${TENNO_INFO[this.kind].precept}」を、もう一度`, 6);
  }

  override update(rdt: number, inp: InputState): void {
    super.update(rdt, inp);
    const d = this.cur;
    if (this.mode === 'trial' && !this.busy && !this.tut) {
      const ps = this.ps as string, enter = ps !== this.prevPs;
      const attacking = (d.st === 'windup' || d.st === 'strike') && !d.struck;
      // 南・増長天：「退かず」― 躱すと破る
      if (this.phase === 2 && enter && ps === 'dodge') this.breakPrecept('退かず ― 躱さずに、受けで止める');
      // 西・広目天：「見てから動く」― 字のとおりに動く
      if (this.phase === 3 && attacking && enter) {
        if (this.sign === '待' && (ps === 'guard' || ps === 'dodge' || ps === 'light' || ps === 'heavy')) this.breakPrecept('「待」の字 ― 動かずに見送る');
        else if (this.sign === '受' && ps === 'dodge') this.breakPrecept('「受」の字 ― 躱さずに受ける');
        else if (this.sign === '躱' && ps === 'guard') this.breakPrecept('「躱」の字 ― 受けずに躱す');
      }
      // 「待」は偽りの打ち込み：届く寸前に引く
      if (this.phase === 3 && this.sign === '待' && d.st === 'windup' && d.impactIn <= 0.2) {
        d.st = 'recover'; d.t = 0; d.cool = 1.1;
        if (!this.brokeThis) { this.inka = Math.min(1, this.inka + 0.13); this.preceptLog.kept++; this.judge('見送り', '「待」の字 ― 動かずに見届けた', 'great'); this.audio.sfx('bell', { gain: 0.5, pitch: 1.2 }); }
        this.sign = '';
      }
      // 北・多聞天：鈴の数と拍
      if (this.phase === 4) {
        while (this.bellQ.length && this.time >= this.bellQ[0]) { this.bellQ.shift(); this.bellsHeard++; this.audio.sfx('bell', { gain: 0.75, pitch: 1.35, pos: this.p3(d.h.pos) }); }
        if (attacking && d.st === 'windup') {
          const beat = 0.3;
          for (const at of [beat * 2, beat]) if (d.impactIn <= at && d.impactIn + rdt > at) { this.tick++; this.audio.sfx('bell', { gain: 0.45, pitch: 2.1, pos: this.p3(d.h.pos) }); }
        }
      }
    }
    this.prevPs = this.ps;
    // 控えの天王：門の前で構えて立つ
    for (const x of this.D) if (!this.nio.includes(x)) { x.h.target = this.mode === 'done' || this.virtue ? { ...N_CALM, head: [0.3, 0, 0] } : TENNO_STAND((x.h as unknown as Tenno).kind, this.time + KINDS.indexOf((x.h as unknown as Tenno).kind)); x.h.update(rdt); }
    this.updateSign();
  }

  protected override startAttack(d: Deity, rebuke = false, force?: Deity['move']): void {
    super.startAttack(d, rebuke, force);
    this.brokeThis = false; this.tick = 0;
    if (this.phase === 3) {
      this.sign = d.move === 'sweep' ? '躱' : !rebuke && !d.big && d.combo === 1 && Math.random() < 0.34 ? '待' : '受';
      if (this.sign === '待') d.feint = 0;
      this.audio.sfx('page', { gain: 0.8 });
    } else this.sign = '';
    if (this.phase === 4) { this.bellsHeard = 0; this.bellQ = Array.from({ length: d.combo }, (_, i) => this.time + 0.05 + i * 0.26); }
  }

  /** 東・持国天：「みだりに打たず」― 返し（隙への一手）だけが許される */
  protected override tryHit(heavy: boolean): void {
    const d = this.nearestActive();
    if (d && this.mode === 'trial' && this.phase === 1 && d.st !== 'open' && d.h.pos.distanceTo(this.monk.pos) < 5.2) {
      super.tryHit(heavy); this.brokeThis = false;
      this.breakPrecept('みだりに打たず ― 打つのは、受けて生まれた隙だけ');
      return;
    }
    const before = this.inka;
    super.tryHit(heavy);
    // 戒を守ったまま返した一手は深く届く
    if (d && d.st === 'receive' && this.inka > before + 0.1 && this.beads === BEADS) { this.inka = Math.min(1, this.inka + 0.06); this.preceptLog.kept++; }
  }

  /** 北・多聞天：「よく聞く」― 聞き逃して崩されると破る */
  protected override struckBy(d: Deity): void {
    super.struckBy(d);
    if (this.phase === 4) { this.brokeThis = false; this.breakPrecept('よく聞く ― 鈴の数だけ打ち込みが来る。「ち・ちん」の次が打つ間'); }
  }

  /** 多聞天の段は輪を出さない（音で聞く） */
  override telegraph(): ReturnType<Prologue['telegraph']> { return this.phase === 4 ? null : super.telegraph(); }

  /** 四天王の型 */
  protected override attackPattern(): [Deity['move'], number, number][] {
    if (this.phase === 2) return [['palm', 1, 0], ['smash', 2, 0], ['palm', 2, 0], ['smash', 3, 0], ['palm', 1, 0.7]];
    if (this.phase === 3) return [['smash', 1, 0], ['sweep', 1, 0], ['palm', 1, 0], ['smash', 1, 0], ['palm', 1, 0], ['sweep', 1, 0]];
    if (this.phase === 4) return [['smash', 1, 0], ['palm', 2, 0], ['smash', 3, 0], ['palm', 1, 0], ['smash', 2, 0]];
    return [['smash', 1, 0], ['palm', 1, 0], ['smash', 2, 0], ['sweep', 1, 0], ['palm', 1, 0], ['stomp', 1, 0]];
  }
  /** 四天王の骨組みは仁王と同じなので、仁王の技の姿勢を使い、構えだけ持物に合わせる */
  protected override deityPoses(d: Deity): ReturnType<Prologue['deityPoses']> {
    const k = (d.h as unknown as Tenno).kind;
    const stand = TENNO_STAND(k, this.time);
    const body = (w: number, s: number): Pose => d.move === 'smash' ? N_SMASH(w, s) : d.move === 'palm' ? N_PALM(w, s) : d.move === 'sweep' ? N_SWEEP(w, s) : N_STOMP(w, s);
    // 胴は仁王の技、右腕は持物の技。左腕は構えのまま（宝塔・巻物を持ち続ける）
    const attack = (w: number, s: number): Pose => {
      const b = body(w, s), arm = TENNO_ARM(k, d.move, w, s);
      return { ...b, armL: stand.armL, foreL: stand.foreL, handL: stand.handL, ...arm };
    };
    return { stand, calm: N_CALM, receive: N_RECEIVE_U, attack };
  }

  /** 広目天の字：天王の頭上に墨で書いた字を浮かべる */
  private updateSign(): void {
    if (!this.signEl) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 256;
      this.signCtx = cv.getContext('2d')!; this.signTex = new THREE.CanvasTexture(cv);
      // 水彩の後処理は二枚目の出力（gBuf）を読むので、組み込みの材質ではなく両方を書く材質で描く（いつもカメラを向く）
      const mat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, transparent: true, depthTest: false, depthWrite: false,
        uniforms: { tMap: { value: this.signTex }, uOpacity: { value: 1 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; vec3 c = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; float s = length(modelMatrix[0].xyz);
          vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          gl_Position = projectionMatrix * viewMatrix * vec4(c + (right * position.x + up * position.y) * s, 1.0); }`,
        fragmentShader: `precision highp float; layout(location = 0) out highp vec4 oCol; layout(location = 1) out highp vec4 gBuf;
          uniform sampler2D tMap; uniform float uOpacity; varying vec2 vUv;
          void main(){ vec4 t = texture(tMap, vUv); if (t.a < 0.01) discard; oCol = vec4(t.rgb, t.a * uOpacity); gBuf = vec4(0.0); }`,
      });
      this.signEl = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      this.signEl.frustumCulled = false; this.signEl.renderOrder = 30; this.signEl.scale.setScalar(1.8); this.stage.scene.add(this.signEl);
    }
    const d = this.cur, show = this.phase === 3 && this.mode === 'trial' && this.sign !== '' && (d.st === 'windup' || d.st === 'strike');
    this.signEl.visible = show;
    if (!show) return;
    if (this.signShown !== this.sign) {
      this.signShown = this.sign; const c = this.signCtx!;
      c.clearRect(0, 0, 256, 256);
      c.fillStyle = 'rgba(244,239,228,0.92)'; c.beginPath(); c.arc(128, 128, 112, 0, 7); c.fill();
      c.fillStyle = this.sign === '待' ? '#b5432e' : '#2b3350'; c.font = '600 168px "Shippori Mincho", serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(this.sign, 128, 136); this.signTex!.needsUpdate = true;
    }
    d.h.rig.b('head').getWorldPosition(this.signEl.position); this.signEl.position.y += 1.45;
  }

  override cue(): ReturnType<Prologue['cue']> {
    const d = this.cur;
    if (!this.tut && this.mode === 'trial' && !this.busy && (d.st === 'windup' || d.st === 'strike') && !d.struck) {
      if (this.phase === 3 && this.sign) {
        if (this.sign === '待') return { text: '待', sub: '偽りの打ち込み ― 何も押さずに見送る', action: null, urgent: false };
        if (this.sign === '躱') return d.impactIn <= 0.3 ? { text: '躱す！', sub: '「躱」の字 ― 今', action: 'dodge', urgent: true } : { text: '躱', sub: '字のとおりに ―「躱」の用意', action: 'dodge', urgent: false };
        return d.impactIn <= 0.18 ? { text: '受ける！', sub: '「受」の字 ― 今', action: 'guard', urgent: true } : { text: '受', sub: '字のとおりに ―「受」の用意', action: 'guard', urgent: false };
      }
      if (this.phase === 4) {
        // 輪は出さない。鈴の数（打ち込みの数）と拍を、点でも示す（音が聞こえなくても遊べるように）
        const n = Math.max(1, d.combo), dots = '●'.repeat(Math.min(this.tick, 2)) + '○'.repeat(Math.max(0, 2 - this.tick));
        return { text: dots + '　打', sub: `鈴が ${this.bellsHeard || n} つ ― ${n} 打来る。「ち・ちん」の次に「受」`, action: 'guard', urgent: this.tick >= 2 };
      }
    }
    return super.cue();
  }

  override takeJudges(): ReturnType<Prologue['takeJudges']> { const j = super.takeJudges(); return this.mode === 'cutscene' || this.mode === 'done' ? [] : j; }

  override hud(): HudState {
    const h = super.hud();
    if (this.mode !== 'trial' || !this.phase) return h;
    const info = TENNO_INFO[this.kind];
    return { ...h, precept: { text: info.precept, beads: this.beads, max: BEADS } };
  }

  /** 自動操作：戒を守る手本 */
  protected override botInput(inp: InputState): InputState {
    const o = super.botInput(inp);
    if (this.mode !== 'trial' || this.busy) return o;
    const d = this.cur, open = d.st === 'open';
    if (this.phase === 1 && (o.pressed.light || o.pressed.heavy) && !open) o.pressed.light = o.pressed.heavy = false;
    if (this.phase === 2) o.pressed.dodge = false;
    if (this.phase === 3 && this.sign === '待' && (d.st === 'windup' || d.st === 'strike')) { for (const k of Object.keys(o.pressed) as (keyof typeof o.pressed)[]) o.pressed[k] = false; o.held.guard = false; }
    return o;
  }

  override async load(progress: (p: number, label: string) => void): Promise<void> {
    progress(0.1, '紙を湿らせています');
    const sc = await buildShitenno();
    const far = new THREE.Vector3(0, 0, 999);
    this.scene = { group: sc.group, update: (dt, t) => sc.update(dt, t), jizoPos: far, nioHome: [sc.gates[0].home.clone(), sc.gates[1].home.clone()], setPhaseLook: () => {}, dispose: () => {} } satisfies PrologueScene;
    progress(0.35, '人の形を起こしています');
    this.monk = await createMonk();
    progress(0.5, '四天王を彫っています');
    const ts = await Promise.all(KINDS.map(k => createTenno(k)));
    const root = this.stage.scene; root.add(this.scene.group, this.flash);
    this.monk.groundY = shitennoGroundY; root.add(this.monk.root, this.monk.shadow);
    this.monk.onStep = () => this.audio.sfx('step', { pos: [this.monk.pos.x, this.monk.pos.y + 1, this.monk.pos.z], surface: 'stone', ...this.monk.stepSound(), gain: 0.6 * this.monk.stepSound().gain });
    this.D = ts.map((h, i) => {
      const g = sc.gates[i], at = g.home.clone();
      h.groundY = shitennoGroundY;
      const ringMat = blotMaterial({ color: 0x3f4a66, opacity: 0, soft: 0.25, edge: 0.9 });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2), ringMat); ring.renderOrder = 3; ring.visible = false;
      root.add(h.root, h.shadow, ring);
      const yaw = Math.atan2(-at.x, -at.z);
      const d: Deity = { h: h as unknown as Deity['h'], st: 'rest', t: 0, active: false, home: at, homeYaw: yaw, move: 'smash', impactIn: 0, struck: false, ring, ringMat, lastCycle: -1, big: false, bigOpen: false, chargeT: 0, pincer: false, wind: 1, cool: 2, combo: 1, feint: 0, grace: 0, waveR: 0, waveHit: false, pat: 0, spam: 0, push: 0 };
      h.place(at.x, at.z, yaw); h.aimProps(TENNO_STAND(h.kind, 0)); h.rate = 5;
      return d;
    });
    this.nio = [this.D[0], this.D[1]];
    (this as unknown as { burst: unknown }).burst = [0x2b3350, 0xb5432e, 0xd9a441].map(col => {
      const n = 36, mat = blotMaterial({ color: col, opacity: 0.9, soft: 0.45, edge: 0.6, billboard: true });
      const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), mat, n);
      const seed = new Float32Array(n * 4); for (let i = 0; i < n; i++) seed.set([Math.random(), Math.random(), Math.random(), 0], i * 4);
      mesh.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
      mesh.frustumCulled = false; mesh.renderOrder = 21; root.add(mesh);
      return { mesh, mat, p: new Float32Array(n * 8), seed, n };
    });
    this.monk.place(0, 6, Math.PI); this.monk.target = MONK_IDLE;
    (globalThis as unknown as { __ch2: unknown }).__ch2 = this;
    progress(1, '筆を執ります');
  }

  override start(): void {
    this.mode = 'explore'; this.phase = 0; this.mind = 1; this.body = 1; this.inka = 0; this.ps = 'free'; this.camInit = false; this.started = false; this.virtue = false;
    this.monk.place(0, 7, Math.PI); this.camYaw = 0; this.camPitch = 0.16; this.checkpointDone = true;
    this.audio.playChapter('shitenno'); this.audio.setPhase(0);
    this.setHint('雲海の上の壇。中央の蓮の円へ');
  }

  protected override updateExplore(): void {
    const m = this.monk.pos;
    if (!this.started && !this.busy && Math.hypot(m.x, m.z) < 3.8) { this.started = true; void this.introCutscene(); }
  }

  protected override async introCutscene(): Promise<void> {
    this.busy = true; this.mode = 'cutscene'; this.setHint('');
    this.audio.sfx('bell');
    // 壇の中央から、四方の門をぐるりと見渡す
    void this.cineTo([0, 2.4, 3], [0.5, 3.4, -1], [8, 3.5, 0], [-8, 3.5, -2], 9);
    await this.hooks.onZukan('shitenno');
    await this.ui.subtitle('四方の門に、四人の師。<br>東・南・西・北 ― それぞれが一つの戒を授けるという。', '', 5200);
    await this.ui.subtitle('戒は縛る縄か。<br>それとも ―。', '蓮', 3600);
    this.cine = null;
    await this.beginPhase(1);
    this.busy = false;
  }

  /** 見せ場のあいだ、蓮を次の門の方へ歩かせる */
  private async walkTo(x: number, z: number, speed = 2.6): Promise<void> {
    const mk = this.monk; this.cineWalk = true;
    for (let guard = 0; guard < 600; guard++) {
      const dx = x - mk.pos.x, dz = z - mk.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.25) break;
      const t0 = this.time; await this.wait(0.016); const dt = Math.min(0.1, this.time - t0);
      const k = Math.min(1, d / 1.2) * speed;
      mk.vel.set((dx / d) * k, 0, (dz / d) * k); mk.pos.x += mk.vel.x * dt; mk.pos.z += mk.vel.z * dt;
      mk.yaw += Math.atan2(Math.sin(Math.atan2(dx, dz) - mk.yaw), Math.cos(Math.atan2(dx, dz) - mk.yaw)) * Math.min(1, dt * 6);
    }
    mk.vel.set(0, 0, 0); this.cineWalk = false;
  }

  protected override async beginPhase(n: number): Promise<void> {
    this.phase = n; this.mode = 'cutscene'; this.inka = 0; this.beads = BEADS; this.sign = ''; this.bellQ = [];
    const i = n - 1, d = this.D[i], k = KINDS[i], info = TENNO_INFO[k];
    for (const x of this.D) { x.active = false; if (x !== d) { x.st = 'rest'; x.t = 0; } }
    this.nio = [d, this.D[(i + 1) % 4]];
    this.audio.setPhase(n);
    this.phaseName = `第${'一二三四'[i]}段　${info.dir}・${info.name} ―「${info.precept}」`;
    // 蓮が壇の上を、次の門の方へ歩く（二段目からは、前の門から時計回りに巡る）
    const gp = d.home, dir = Math.atan2(gp.z, gp.x);
    if (n > 1) {
      const mk0 = this.monk.pos;
      void this.cineTo([mk0.x * 0.4 + Math.cos(dir + 0.9) * 6, 4.2, mk0.z * 0.4 + Math.sin(dir + 0.9) * 6], [Math.cos(dir + 0.5) * 6, 3.4, Math.sin(dir + 0.5) * 6], [mk0.x, 1.4, mk0.z], [Math.cos(dir) * 3, 1.6, Math.sin(dir) * 3], 3.2);
      await this.walkTo(Math.cos(dir) * 3.2, Math.sin(dir) * 3.2);
    }
    // 天王が門から歩み出て、戒を授ける
    const h = d.h.pos, mk = this.monk.pos;
    const to = new THREE.Vector3(mk.x - h.x, 0, mk.z - h.z).normalize();
    void this.cineTo([mk.x - to.x * 2 + to.z * 1.5, 1.9, mk.z - to.z * 2 - to.x * 1.5], [mk.x - to.x * 1.2 + to.z, 1.7, mk.z - to.z * 1.2 - to.x], [h.x, 3.6, h.z], [h.x, 3.9, h.z], 6);
    await this.ui.subtitle(`${info.dir}の門 ― <ruby>${info.name}<rt>${info.kana}</rt></ruby>。`, '', 2600);
    await this.ui.subtitle(PRECEPT_WORDS[k], info.name, 5200);
    this.cine = null;
    this.mode = 'trial';
    d.active = true; d.st = 'approach'; d.t = 0; d.cool = 1.6; d.pat = 0; d.spam = 0;
    this.setHint(PRECEPT_HINT[k], 9);
  }

  protected override async phaseCleared(): Promise<void> {
    this.busy = true; this.tut = null; this.sign = '';
    const d = this.cur;
    for (const x of this.nio) { if (x.st === 'windup' || x.st === 'strike' || x.st === 'wave' || x.st === 'open') x.st = 'recover'; x.t = 0; x.grace = 0; }
    this.audio.sfx('bell');
    d.active = false; d.st = 'acknowledge'; d.t = 0;
    await this.ui.subtitle(CLEAR_WORDS[this.kind], TENNO_INFO[this.kind].name, 4400);
    d.st = 'calm';
    if (this.phase < 4) await this.beginPhase(this.phase + 1);
    else { await this.inkaScene(); return; }
    this.busy = false;
  }

  protected override async inkaScene(): Promise<void> {
    this.mode = 'cutscene'; this.ps = 'free'; this.phaseName = ''; this.sign = ''; this.judgeQ.length = 0;
    this.audio.setPhase(0);
    for (const d of this.D) { d.active = false; d.st = 'calm'; d.t = 0; }
    this.mind = 1; this.virtue = true;
    const mk = this.monk.pos.clone();
    // ① 四天王が門へ戻り、壇の中心の蓮を向いて並ぶ
    void this.cineTo([mk.x + 2, 1.4, mk.z + 3], [mk.x + 1, 1.2, mk.z + 2], [0, 3.5, -9], [0, 3.8, -9], 5);
    this.monk.yaw = Math.PI; this.ps = 'pray';
    await this.wait(2.6);
    // ② 高く引いて、四方の門と雲海、朝日の差す壇を一枚の絵に
    void this.cineTo([0, 6, 12], [0, 22, 20], [0, 1, 0], [0, 0, -2], 10);
    await this.ui.subtitle('戒は、縛る縄ではなかった。', '持国天', 3600);
    await this.ui.subtitle('迷いの中で、どちらへ一歩を出すかを照らす ― 灯だ。', '多聞天', 4600);
    this.audio.sfx('inka');
    await this.hooks.onInka();
    await this.ui.subtitle('守ると決めたから、迷わずに受けられた。', '蓮', 4400);
    await this.ui.subtitle('雲の下へ、道は続く。<br>次に待つのは、炎を背負う師 ― <ruby>不動明王<rt>ふどうみょうおう</rt></ruby>。', '', 5200);
    this.cine = null; this.mode = 'done'; this.busy = false;
    this.hooks.onDone();
  }
}

const PRECEPT_WORDS: Record<TennoKind, string> = {
  jikoku: '戒を授ける ―「みだりに打たず」。<br>受けて生まれた隙のほかは、打ってはならぬ。',
  zocho: '戒を授ける ―「退かず」。<br>躱してはならぬ。来るものは、すべて受けで止めよ。',
  komoku: '戒を授ける ―「見てから動く」。<br>わが筆が書く字のとおりに動け。「待」の字には、動くな。',
  tamon: '戒を授ける ―「よく聞く」。<br>輪は見せぬ。鈴の数だけ打つ。「ち・ちん」の次が、受ける間だ。',
};
const PRECEPT_HINT: Record<TennoKind, string> = {
  jikoku: '打つのは「返す！」のときだけ。何もない所で打つと、戒の珠が欠ける',
  zocho: '「躱」は使わない。重い突きも、輪が重なる瞬間に「受」',
  komoku: '頭上の字を観る ―「受」は受ける、「躱」は躱す、「待」は何もしない',
  tamon: '輪は出ない。鈴の数＝打ち込みの数。「ち・ちん」の拍の次に「受」',
};
const CLEAR_WORDS: Record<TennoKind, string> = {
  jikoku: '打たぬと決めた手は、迷わぬ手だ。',
  zocho: '退かぬ足が、いちばん軽かったろう。',
  komoku: '見てから動く者は、遅れぬ。',
  tamon: '耳を澄ませば、目に見えぬものも届く。',
};
