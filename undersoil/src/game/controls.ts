// 移動（M2）：見回しはドラッグ／右スティック、移動は WASD／左スティック／タッチの仮想スティック。粒にはめり込まない。
// ・歩く（乾いた所）：足もとの粒へ引かれ（弱い重力）、きびきび止まる。上下の入力は、登る・下りる。進む先の粒に当たると、自然によじ登る
// ・泳ぐ（水のある所）：全方向に進み、止めてもしばらく滑る（水の抵抗でゆっくり止まる）。少し速い
// ・道具：スキャン（E キー／ゲームパッド X）、糖のしずく（Q キー／ゲームパッド Y）、水をくむ・まく（F キー／ゲームパッド RB）。画面のボタンでも使える
import * as THREE from 'three/webgpu';
import type { Collider } from './world';
import type { Hypha } from './hypha';

export interface FreeControls { update(dt: number): void; enabled: boolean; yaw: number; pitch: number; moving: boolean; /** その場所の水の量（0〜1）。0.45 以上で泳ぐ */ water: number; swimming: boolean; /** 歩くときの、視点のわずかな上下（設定で切れる） */ bob: boolean; /** 設定：動く速さ・見回す速さの倍率 */ speedK: number; lookK: number; /** 設定：見回しの上下を反転する */ invertY: boolean; /** 泳ぎ方：glide＝コルポダのようになめらかに滑る、dart＝細菌のようにすぐ進みすぐ止まる */ swimStyle: 'glide' | 'dart'; onAction?: (a: 'scan' | 'sugar' | 'water' | 'ride') => void; /** 菌糸：近くで乗り、表面に沿って滑る */ hypha?: Hypha; riding: boolean; rideSpeed: number; canRide(): boolean; toggleRide(): boolean; onRide?: (on: boolean) => void; /** 粒にぶつかったとき（強さ 0〜1）。振動に使う */ onBump?: (k: number) => void; }

/** scale：当たりの球を何倍に見るか。当たりの球は見た目の粒の 9 割なので、カメラは 1.12 倍（見た目の表面）で押し戻す */
export function pushOut(p: THREE.Vector3, colliders: Collider[], radius: number, scale = 1) {
  for (let it = 0; it < 2; it++) for (const c of colliders) {
    const dx = p.x - c.x, dy = p.y - c.y, dz = p.z - c.z, rr = c.r * scale + radius, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < rr * rr && d2 > 1e-6) { const d = Math.sqrt(d2), k = (rr - d) / d; p.x += dx * k; p.y += dy * k; p.z += dz * k; }
  }
}

export function makeFreeControls(camera: THREE.Camera, dom: HTMLElement, colliders: Collider[], stick: HTMLElement | null): FreeControls {
  const keys = new Set<string>(); const vel = new THREE.Vector3(); const move = new THREE.Vector2();
  const c: FreeControls = { enabled: true, yaw: 0, pitch: 0, moving: false, water: 0, swimming: false, bob: true, speedK: 1, lookK: 1, invertY: false, swimStyle: 'glide', update, riding: false, rideSpeed: 0, canRide, toggleRide };
  // 手触り（2026-12-02、自己評価「操作」）：タッチの仮想スティックは、小さな動きを無視する遊び（12%）と、ゆるい曲線（1.6 乗）で、少しだけ押すとゆっくり歩ける。
  // 見回しのドラッグは、動いた分を 1/18 秒ほどでなめらかに追いかける（指のぶれでガタつかない）
  let bobPh = 0, bobPrev = 0, bumpT = 0, pendYaw = 0, pendPitch = 0, shakeT = 0, shakeK = 0; const raw = new THREE.Vector2();
  let swimK = 0; const padPrev = [false, false, false, false];
  const e = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ'); c.yaw = e.y; c.pitch = e.x;
  addEventListener('keydown', (ev) => { keys.add(ev.code); if (c.enabled && !ev.repeat) { if (ev.code === 'KeyE') c.onAction?.('scan'); if (ev.code === 'KeyQ') c.onAction?.('sugar'); if (ev.code === 'KeyF') c.onAction?.('water'); if (ev.code === 'KeyG') c.onAction?.('ride'); } }); addEventListener('keyup', (ev) => keys.delete(ev.code)); addEventListener('blur', () => keys.clear());
  let lookId = -1, lx = 0, ly = 0, stickId = -1, sx = 0, sy = 0;
  dom.addEventListener('pointerdown', (ev) => {
    if (stick && ev.pointerType === 'touch' && ev.clientX < innerWidth * 0.4 && ev.clientY > innerHeight * 0.4) { stickId = ev.pointerId; sx = ev.clientX; sy = ev.clientY; stick.style.left = sx + 'px'; stick.style.top = sy + 'px'; stick.classList.add('on'); }
    else { lookId = ev.pointerId; lx = ev.clientX; ly = ev.clientY; }
    dom.setPointerCapture(ev.pointerId);
  });
  dom.addEventListener('pointermove', (ev) => {
    if (ev.pointerId === lookId) { const k = (ev.pointerType === 'touch' ? 0.0045 : 0.003) * c.lookK; pendYaw -= (ev.clientX - lx) * k; pendPitch -= (ev.clientY - ly) * k * (c.invertY ? -1 : 1); lx = ev.clientX; ly = ev.clientY; }
    if (ev.pointerId === stickId) { raw.set((ev.clientX - sx) / 60, (ev.clientY - sy) / 60); if (raw.length() > 1) raw.normalize(); { const m0 = raw.length(), m1 = m0 < 0.12 ? 0 : Math.pow((m0 - 0.12) / 0.88, 1.6); move.copy(raw).multiplyScalar(m0 > 0 ? m1 / m0 : 0); } const knob = stick!.firstElementChild as HTMLElement; knob.style.transform = `translate(${raw.x * 40}px, ${raw.y * 40}px)`; }
  });
  const end = (ev: PointerEvent) => { if (ev.pointerId === lookId) lookId = -1; if (ev.pointerId === stickId) { stickId = -1; move.set(0, 0); stick!.classList.remove('on'); (stick!.firstElementChild as HTMLElement).style.transform = ''; } };
  dom.addEventListener('pointerup', end); dom.addEventListener('pointercancel', end);
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), want = new THREE.Vector3();
  // 菌糸の滑走：表面の上を、管に沿って進む。速さは歩きの約 4 倍まで（設定の速さを掛ける）。止めても少し滑る
  let rideU = 0, rideV = 0; const tanV = new THREE.Vector3(), upV = new THREE.Vector3(0, 1, 0), rideP = new THREE.Vector3();
  function canRide() { if (!c.hypha || c.riding) return !!c.hypha; const n = c.hypha.near(camera.position); return n.d < 2.2; }
  function toggleRide() {
    if (!c.hypha) return false;
    if (c.riding) { c.riding = false; vel.copy(tanV).multiplyScalar(rideV * 0.5); c.onRide?.(false); return true; }
    const n = c.hypha.near(camera.position); if (n.d > 2.2) return false;
    c.riding = true; rideU = n.u; rideV = 0; c.onRide?.(true); return true;
  }
  function update(dt: number) {
    if (!c.enabled) { pendYaw = 0; pendPitch = 0; return; }
    { const k = 1 - Math.exp(-dt * 18), dy = pendYaw * k, dp = pendPitch * k; c.yaw += dy; c.pitch = Math.max(-1.45, Math.min(1.45, c.pitch + dp)); pendYaw -= dy; pendPitch -= dp; }
    let mx = move.x, mz = move.y, my = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) mz -= 1; if (keys.has('KeyS') || keys.has('ArrowDown')) mz += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1; if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
    if (keys.has('Space')) my += 1; if (keys.has('KeyC') || keys.has('ShiftLeft')) my -= 1;
    const gp = navigator.getGamepads?.()[0];
    if (gp) { const dz = (v: number) => (Math.abs(v) < 0.15 ? 0 : v); mx += dz(gp.axes[0] ?? 0); mz += dz(gp.axes[1] ?? 0); c.yaw -= dz(gp.axes[2] ?? 0) * 2.2 * c.lookK * dt; c.pitch = Math.max(-1.45, Math.min(1.45, c.pitch - dz(gp.axes[3] ?? 0) * 1.6 * c.lookK * (c.invertY ? -1 : 1) * dt)); if (gp.buttons[0]?.pressed) my += 1; if (gp.buttons[1]?.pressed) my -= 1; }
    camera.quaternion.setFromEuler(e.set(c.pitch, c.yaw, 0, 'YXZ'));
    fwd.set(0, 0, -1).applyQuaternion(camera.quaternion); right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    want.set(0, 0, 0).addScaledVector(fwd, -mz).addScaledVector(right, mx); want.y += my; if (want.lengthSq() > 1) want.normalize();
    c.moving = want.lengthSq() > 0.01;
    if (gp) { const b = [!!gp.buttons[2]?.pressed, !!gp.buttons[3]?.pressed]; if (b[0] && !padPrev[0]) c.onAction?.('scan'); if (b[1] && !padPrev[1]) c.onAction?.('sugar'); padPrev[0] = b[0]; padPrev[1] = b[1]; { const w = !!gp.buttons[5]?.pressed; if (w && !padPrev[2]) c.onAction?.('water'); padPrev[2] = w; } { const r = !!gp.buttons[4]?.pressed; if (r && !padPrev[3]) c.onAction?.('ride'); padPrev[3] = r; }
      my += (gp.buttons[0]?.pressed ? 1 : 0) - (gp.buttons[1]?.pressed ? 1 : 0); want.y += (gp.buttons[0]?.pressed ? 1 : 0) - (gp.buttons[1]?.pressed ? 1 : 0); }
    if (c.riding && c.hypha) {
      const h = c.hypha; h.tangentAt(rideU, tanV);
      const dirIn = -mz * Math.sign(fwd.dot(tanV) || 1) + mx * 0;   // 前を押すと、顔の向いている側へ
      // 180 µm/秒（歩きの約 4 倍）。急な曲がりの手前では、進む向きが 1 秒に 2 ラジアン（約 115°）より速く変わらないよう落とす
      const max = Math.min(18 * c.speedK, h.bendSpeed(rideU, dirIn || rideV, 2.0));
      rideV += (dirIn * max - rideV) * (1 - Math.exp(-dt * (dirIn ? 2.2 : 1.1)));
      rideU += rideV * dt / h.length;
      if (rideU <= 0 || rideU >= h.grow) { rideU = Math.max(0, Math.min(h.grow, rideU)); rideV = 0; }
      h.rideAt(rideU, upV, rideP); camera.position.lerp(rideP, 1 - Math.exp(-dt * 10));
      // 管の中をのぞくとき：少し先の菌糸を、斜め上から見下ろす向きへ、ゆっくり向ける
      h.focusU = rideU;
      if (h.peek > 0.05) { const ahead = h.curve.getPointAt(Math.min(h.grow, rideU + 0.02)).sub(camera.position);
        const wy = Math.atan2(-ahead.x, -ahead.z), wp = Math.atan2(ahead.y, Math.hypot(ahead.x, ahead.z)); let dy = wy - c.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        const k = 1 - Math.exp(-dt * 2.5 * h.peek); c.yaw += dy * k; c.pitch += (wp - c.pitch) * k; }
      c.rideSpeed = Math.abs(rideV); c.moving = Math.abs(rideV) > 0.5; bobPrev = 0;
      return;
    }
    c.rideSpeed = 0;
    // 歩く ⇄ 泳ぐ：水の量でなめらかに切り替える
    c.swimming = c.water > 0.45; swimK += ((c.swimming ? 1 : 0) - swimK) * (1 - Math.exp(-dt * 2.5));
    const speed = (4.6 + 2.4 * swimK) * c.speedK;                                   // 歩き 46µm/秒、泳ぎ 70µm/秒
    // 2026-12-07：歩きの動き出しと止まり方を数で測って詰めた（scripts/check-feel.mjs）。90% の速さまで 0.33 → 0.22 秒、止まるまで 0.40 → 0.23 秒。泳ぎ（swimK＝1）の値は前のまま
    const dart = c.swimStyle === 'dart' ? 1 : 0;   // 細菌は体が小さく、水のねばりが勝つので、止めるとすぐ止まる（慣性がほとんどない）
    const accel = c.moving ? (10.5 - 3.5 * swimK) - 3.5 * swimK * (1 - dart) + 5 * dart * swimK : (10 - 4 * swimK) - 4.8 * swimK * (1 - dart) + 8 * dart * swimK;        // 泳ぎは動き出しがゆるく、止めても滑る
    vel.lerp(want.multiplyScalar(speed), 1 - Math.exp(-dt * accel));
    camera.position.addScaledVector(vel, dt);
    camera.position.y -= (1 - swimK) * 1.6 * dt * (my > 0 ? 0 : 1);     // 歩きのときは、足もとの粒へ引かれる（登っている間は効かせない）
    // 2026-12-05：当たりの球（見た目の 9 割）で押し戻していたので、大きな粒ではカメラが見た目の表面の内側まで入り、画面の大半がぼけた粒になった（PLAYTEST 1 回目の 5）。
    // 見た目の表面（形のゆがみ ±12% を含めて約 1.12 倍）から 0.9 離す
    { const bx = camera.position.x, by = camera.position.y, bz = camera.position.z; pushOut(camera.position, colliders, 0.9, 1.12);
      const hit = Math.hypot(camera.position.x - bx, camera.position.y - by, camera.position.z - bz) / Math.max(1e-3, dt);   // 押し戻された速さ
      bumpT -= dt; if (hit > 2.2 && c.moving && bumpT <= 0) { bumpT = 0.35; c.onBump?.(Math.min(1, hit / 6)); if (c.bob) { shakeT = 0.25; shakeK = Math.min(1, hit / 6); } }
      if (hit > 1.8 && c.moving && swimK < 0.5) camera.position.y += Math.min(hit, 5) * 0.6 * dt * (1 - swimK * 2); }   // 歩きで粒に当たったら、よじ登る（押し戻しが強いほど、上へ）
    // 歩行感：歩いて進んでいる間だけ、視点が上下に 0.6µm ほど動く（1 歩 約 0.45 秒）。泳ぎでは使わない。酔いやすいので小さく、設定で切れる
    const sp = Math.hypot(vel.x, vel.z); bobPh += dt * sp * 3.0;
    const bob = c.bob ? Math.sin(bobPh) * 0.06 * Math.min(1, sp / 3) * (1 - swimK) : 0;
    camera.position.y += bob - bobPrev; bobPrev = bob;
    // ぶつかった手応え：0.25 秒だけ、視点がごく小さく揺れる（約 0.4°。視点のゆれの設定が「なし」なら出さない）
    if (shakeT > 0) { shakeT -= dt; const a = Math.sin(shakeT * 60) * 0.007 * shakeK * Math.max(0, shakeT / 0.25); camera.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(a, 0, a * 0.6))); }
  }
  return c;
}
