// 入力の共通化：キーボード＋マウス、ゲームパッド、タッチ。（Quest のコントローラーは VR 側で扱う）
/** 視点のスティック：少し倒すとゆっくり（細かく狙える）、大きく倒すと速く回る */
export const lookCurve = (v: number) => Math.sign(v) * (0.35 * Math.abs(v) + 0.65 * v * v);
/** 移動のスティック（タッチ）：中心の近くは細かく、端へ倒すほど大きく */
export const stickCurve = (x: number, y: number): [number, number] => { const l = Math.hypot(x, y); if (l <= 0) return [0, 0]; const c = Math.pow(Math.min(1, l), 1.5) / l; return [x * c, y * c]; };
import { DEFAULT_KEYS, DEFAULT_PAD, type Act, type PadAct } from './keymap';
const PAD_EDGE = { skip: 0, atlas: 1, pause: 2, view: 3 } as const;   // 押した瞬間を見分けるための、前のコマの状態の置き場所
export type InputKind = 'kbm' | 'pad' | 'touch';
const KEY_SLOW = 0.32, KEY_WALK = 0.45, KEY_WALK_T = 0.35, KEY_RAMP_T = 0.45;   // キーボードの「押し始めは歩き」の強さ・長さ・走りまで上がる時間
export class Input {
  private keyT = 0;   // 移動キーを押し続けている時間
  moveX = 0; moveY = 0; lookDX = 0; lookDY = 0; fire = false; scan = false; dash = false; swimUp = false; swimDown = false;
  kind: InputKind = 'kbm'; locked = false; blocked = false; quietUnlock = false;   // quietUnlock：マウスの固定をゲームの都合で外すとき（数あてクイズ）は、一時停止を開かない
    // blocked：図鑑の3Dビューアなどで、画面の操作をゲームに渡さない
  onAction: (a: 'skip' | 'replay' | 'atlas' | 'pause' | 'view' | 'escape') => void = () => {};
  onKind: (k: InputKind) => void = () => {};
  private keys = new Set<string>(); private mouseFire = false; private mouseScan = false;
  private stick = { id: -1, ox: 0, oy: 0, x: 0, y: 0 }; private stickFull = false; private fullT = 0; private look = { id: -1, x: 0, y: 0 };
  lockFailed = false;
  touchFire = false; touchDash = false; scanToggle = false; private scanLatched = false; private scanPrev = false; touchScan = false; touchUp = false; touchDown = false; private padPrev: boolean[] = [];
  sens = { mouse: 0.0022, pad: 2.2, touch: 0.005 };
  /** 設定：視点の感度の倍率・上下の反転・浄化の押し方（長押し／1回押すと切り替え） */
  /** キーの割り当て（設定で変えられる） */
  binds: Record<Act, string> = { ...DEFAULT_KEYS };
  /** コントローラーのボタンの割り当て（設定で変えられる） */
  padBinds: Record<PadAct, number[]> = { ...DEFAULT_PAD };
  /** ボタンの割り当てを選んでいる間は、押したボタンをゲームに使わない */
  padCapturing = false;
  private on(a: Act) { return this.keys.has(this.binds[a]); }
  /** キーの割り当てを選んでいる間は、押したキーをゲームの操作に使わない */
  capturing = false;
  lookMul = 1; invertY = false; fireToggle = false; private fireLatched = false; private firePrev = false;
  /** 直前の視点の操作からの時間（秒）。カメラを自動で後ろへ回すかどうかに使う */
  lookIdle = 0;
  /** 遊んでいる最中か（タイトル・一時停止・図鑑などのメニューが開いていないか）。main.ts が決める */
  gameActive: () => boolean = () => true;
  private drag = { on: false, x: 0, y: 0 };
  /** 入力の先行受付：押した瞬間から HOLD 秒は「押している」とみなす。
   *  コマ数が少ない端末で、次のコマまでに離した短い押しが消えないように（スキャンの1回押し・浄化の短い1発・泳ぎ始め） */
  static HOLD = 0.12;
  private hold = { fire: 0, scan: 0, up: 0, down: 0, dash: 0 };
  /** 動き①（2026-12-11）：ゆっくり歩く（キーボード）。切りかえ式。オンの間は、押しっぱなしでも走りに上がらず歩きのまま（走るキーを押せば走る） */
  slowWalk = false;
  onWalk?: (on: boolean) => void;
  bump(a: 'fire' | 'scan' | 'up' | 'down' | 'dash') { if (!this.blocked) this.hold[a] = Input.HOLD; }
  constructor(private el: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (e.code === 'Space' && !this.capturing) e.preventDefault();
      if (e.repeat || this.capturing) return; this.setKind('kbm'); this.keys.add(e.code); const B = this.binds;
      for (const a of ['fire', 'scan', 'up', 'down', 'dash'] as const) if (e.code === B[a]) this.bump(a);
      if (e.code === B.walk && this.gameActive()) { this.slowWalk = !this.slowWalk; this.onWalk?.(this.slowWalk); }
      if (e.code === B.skip) this.onAction('skip'); if (e.code === B.replay) this.onAction('replay');
      // Tab で図鑑を開くのは、遊んでいる最中（メニューもボタンも選んでいないとき）だけ。タイトルやメニューでは、Tab はボタンを順に選ぶキーとして使う
      if (e.code === 'Tab' && this.gameActive() && (document.activeElement === document.body || document.activeElement === this.el)) { e.preventDefault(); this.onAction('atlas'); }
      if (e.code === B.view) this.onAction('view'); if (e.code === B.pause) this.onAction('pause');
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.mouseFire = this.mouseScan = false; this.hold = { fire: 0, scan: 0, up: 0, down: 0, dash: 0 }; });
    el.addEventListener('mousedown', (e) => {
      if (this.blocked) return;
      this.setKind('kbm');
      // マウスを固定できない環境（固定を断られた・対応していない）では、押したままドラッグで視点を動かす
      if (!this.locked) { this.drag = { on: true, x: e.clientX, y: e.clientY }; try { const r = el.requestPointerLock?.() as unknown as Promise<void> | undefined; r?.catch?.(() => {}); } catch { /* 固定できない */ } if (e.button === 0 && this.lockFailed) this.mouseFire = true; return; }
      if (e.button === 0) { this.mouseFire = true; this.bump('fire'); } if (e.button === 2) { this.mouseScan = true; this.bump('scan'); }
    });
    addEventListener('mouseup', (e) => { this.drag.on = false; if (e.button === 0) this.mouseFire = false; if (e.button === 2) this.mouseScan = false; });
    document.addEventListener('pointerlockerror', () => { this.lockFailed = true; });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => {
      if (this.locked) { this.lookDX += e.movementX * this.sens.mouse; this.lookDY += e.movementY * this.sens.mouse; }
      else if (this.drag.on && !this.blocked) { this.lookDX += (e.clientX - this.drag.x) * this.sens.mouse * 1.6; this.lookDY += (e.clientY - this.drag.y) * this.sens.mouse * 1.6; this.drag.x = e.clientX; this.drag.y = e.clientY; }
    });
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked; this.locked = document.pointerLockElement === el;
      if (was && !this.locked) { this.mouseFire = this.mouseScan = false; if (this.quietUnlock) this.quietUnlock = false; else this.onAction('escape'); }   // 固定が外れたら一時停止を「開く」だけ（切り替えると、P キーで開いた直後に閉じてしまう）   // Esc で解除されたら一時停止
    });
    // タッチ：画面の左半分が移動スティック、右半分のドラッグが視点
    el.addEventListener('touchstart', (e) => {
      this.setKind('touch'); e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        if (t.clientX < innerWidth * 0.45 && this.stick.id < 0) this.stick = { id: t.identifier, ox: t.clientX, oy: t.clientY, x: 0, y: 0 };
        else if (this.look.id < 0) this.look = { id: t.identifier, x: t.clientX, y: t.clientY };
      }
      this.onStick?.(this.stick.id >= 0, this.stick.ox, this.stick.oy, 0, 0);
    }, { passive: false });
    el.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.stick.id) {
          const R = 56; let dx = (t.clientX - this.stick.ox) / R, dy = (t.clientY - this.stick.oy) / R; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
          this.stick.x = dx; this.stick.y = dy; this.onStick?.(true, this.stick.ox, this.stick.oy, dx * R, dy * R);
          this.stickFull = Math.hypot(dx, dy) > 0.97;
        } else if (t.identifier === this.look.id) {
          this.lookDX += (t.clientX - this.look.x) * this.sens.touch; this.lookDY += (t.clientY - this.look.y) * this.sens.touch; this.look.x = t.clientX; this.look.y = t.clientY;
        }
      }
    }, { passive: false });
    const end = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.stick.id) { this.stick.id = -1; this.stick.x = this.stick.y = 0; this.stickFull = false; this.onStick?.(false, 0, 0, 0, 0); }
        if (t.identifier === this.look.id) this.look.id = -1;
      }
    };
    el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
  }
  onStick?: (on: boolean, ox: number, oy: number, dx: number, dy: number) => void;
  private setKind(k: InputKind) { if (this.kind !== k) { this.kind = k; this.onKind(k); } }
  /** 毎フレーム呼ぶ。move/look/fire/scan をまとめる。look は読んだら消える */
  poll(dt: number) {
    const k = this.keys; let mx = 0, my = 0;
    if (this.on('fwd') || k.has('ArrowUp')) my += 1; if (this.on('back') || k.has('ArrowDown')) my -= 1;
    if (this.on('right') || k.has('ArrowRight')) mx += 1; if (this.on('left') || k.has('ArrowLeft')) mx -= 1;
    // キーボード（動き⑰）：押し始めは歩き（0.45＝身長の0.7倍/秒ほど）、押し続けると 0.35〜0.8 秒で走りまで上がる。
    //   短く押せば、少しずつ歩いて位置を合わせられる（スティックを少し倒すのと同じ。押しっぱなしならこれまでどおり走る）
    if (mx || my) { this.keyT += dt; const kk = this.on('dash') ? 1 : this.slowWalk ? KEY_SLOW : this.keyT < KEY_WALK_T ? KEY_WALK : Math.min(1, KEY_WALK + (1 - KEY_WALK) * (this.keyT - KEY_WALK_T) / KEY_RAMP_T), l0 = Math.hypot(mx, my); mx *= kk / l0; my *= kk / l0; } else this.keyT = 0;   // 斜めでも同じ速さ。走るキーを押していれば最初から走る
    let fire = this.mouseFire || this.on('fire'), scan = this.mouseScan || this.on('scan'), dash = this.on('dash');
    let up = this.on('up') || this.touchUp, down = this.on('down') || (this.binds.down === DEFAULT_KEYS.down && k.has('ControlLeft')) || this.touchDown;
    if (this.stick.id >= 0) {
      // 中心の近くは細かく、端へ倒すほど大きく（狙いを付けながら少しずつ歩ける）。端まで倒し続けると走る
      const [sx, sy] = stickCurve(this.stick.x, this.stick.y); mx += sx; my -= sy;
      this.fullT = this.stickFull ? this.fullT + dt : 0; if (this.fullT > 0.35) dash = true;
    }
    fire ||= this.touchFire; scan ||= this.touchScan; dash ||= this.touchDash;
    // 先行受付：このコマまでに押されていれば、もう離していても「押した」に数える
    const H = this.hold; fire ||= H.fire > 0; scan ||= H.scan > 0; up ||= H.up > 0; down ||= H.down > 0; dash ||= H.dash > 0;
    for (const a of ['fire', 'scan', 'up', 'down', 'dash'] as const) H[a] = Math.max(0, H[a] - dt);
    const pad = Array.from(navigator.getGamepads?.() ?? []).find((p) => p && p.connected);
    if (pad) {
      const dz = (v: number) => (Math.abs(v) < 0.15 ? 0 : (v - Math.sign(v) * 0.15) / 0.85);
      const ax = dz(pad.axes[0] ?? 0), ay = dz(pad.axes[1] ?? 0), rx = dz(pad.axes[2] ?? 0), ry = dz(pad.axes[3] ?? 0);
      const b = (i: number) => !!pad.buttons[i]?.pressed || (pad.buttons[i]?.value ?? 0) > 0.4;
      if (ax || ay || rx || ry || pad.buttons.some((x) => x.pressed)) this.setKind('pad');
      // 視点のスティックは、少し倒すとゆっくり（細かく狙える）、大きく倒すと速く回る
      mx += ax; my -= ay; this.lookDX += lookCurve(rx) * this.sens.pad * dt; this.lookDY += lookCurve(ry) * this.sens.pad * dt;
      const P = this.padBinds, any = (a: PadAct) => !this.padCapturing && P[a].some(b);
      fire ||= any('fire'); scan ||= any('scan'); dash ||= any('dash'); up ||= any('up'); down ||= any('down');
      // 押した瞬間だけ働く行動。割り当てを選んでいる間は、押したボタンを行動に使わない
      const edge = (a: 'skip' | 'atlas' | 'pause' | 'view') => { const p = P[a].some(b); const k = a; if (p && !this.padPrev[PAD_EDGE[k]] && !this.padCapturing) this.onAction(a); this.padPrev[PAD_EDGE[k]] = p; };
      edge('skip'); edge('atlas'); edge('pause'); edge('view');
    }
    const l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l; }
    // 浄化を「1回押すと切り替え」にした場合（長く押し続けるのがつらい人向け）
    if (this.scanToggle) { if (scan && !this.scanPrev) this.scanLatched = !this.scanLatched; this.scanPrev = scan; scan = this.scanLatched; }
    if (this.fireToggle) { if (fire && !this.firePrev) this.fireLatched = !this.fireLatched; this.firePrev = fire; fire = this.fireLatched; }
    this.moveX = mx; this.moveY = my; this.fire = fire; this.scan = scan; this.dash = dash; this.swimUp = up; this.swimDown = down;
    const out = { dx: this.lookDX * this.lookMul, dy: this.lookDY * this.lookMul * (this.invertY ? -1 : 1) }; this.lookDX = this.lookDY = 0;
    this.lookIdle = Math.abs(out.dx) + Math.abs(out.dy) > 1e-4 ? 0 : this.lookIdle + dt;
    return out;
  }
}
