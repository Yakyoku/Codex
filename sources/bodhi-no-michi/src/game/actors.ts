// 登場する者たち：蓮（主人公）と金剛力士（阿形・吽形）。
import * as THREE from 'three';
import { Humanoid } from '../engine/humanoid';
import { wcMaterial } from '../engine/watercolor';
import { loadMesh } from '../engine/model';
import { MONK_J } from '../models/monk.def';
import { NIO_J } from '../models/nio.def';
import type { Joints } from '../models/skeleton';

export const NIO_SCALE = 2.5; // 2m の造形 × 2.5 ＝ 像高 約5m

/**
 * 指を曲げる：造形に指の骨はないので、手の骨に付いた頂点のうち、指の付け根より先を、手のひら側へ円弧に曲げる（基本姿勢＝T字、手は ±x 向き、手のひらは下）。
 * angle は指先までに曲がる角度の合計。親指（手の前側の付け根近く）は半分だけ曲げる
 */
function curlFingers(g: THREE.BufferGeometry, J: Joints, side: 'L' | 'R', angle: number): void {
  if (Math.abs(angle) < 1e-4) return;   // 曲げない（0 で割らない）
  const P = g.getAttribute('position') as THREE.BufferAttribute, N = g.getAttribute('normal') as THREE.BufferAttribute | undefined;
  const SI = g.getAttribute('skinIndex') as THREE.BufferAttribute, SW = g.getAttribute('skinWeight') as THREE.BufferAttribute;
  const bi = side === 'R' ? 12 : 8, sx = side === 'R' ? -1 : 1, wx = J[side === 'R' ? 'handR' : 'handL'][0];
  let tip = 0, yLo = 9, yHi = -9;
  for (let i = 0; i < P.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (SI.getComponent(i, k) === bi) w += SW.getComponent(i, k); if (w > 0.5) { tip = Math.max(tip, (P.getX(i) - wx) * sx); yLo = Math.min(yLo, P.getY(i)); yHi = Math.max(yHi, P.getY(i)); } }
  const knuckle = tip * 0.5, L = tip - knuckle, yc = (yLo + yHi) / 2;
  for (let i = 0; i < P.count; i++) {
    let w = 0; for (let k = 0; k < 4; k++) if (SI.getComponent(i, k) === bi) w += SW.getComponent(i, k);
    if (w < 0.5) continue;
    const s0 = (P.getX(i) - wx) * sx - knuckle; if (s0 <= 0) continue;
    const thumb = P.getZ(i) > 0.04 && s0 < L * 0.6;
    const kk = (thumb ? angle * 0.5 : angle) / L, a = kk * s0, dy = P.getY(i) - yc;
    const u = knuckle + Math.sin(a) / kk + dy * Math.sin(a), v = yc - (1 - Math.cos(a)) / kk + dy * Math.cos(a);
    P.setXY(i, wx + u * sx, v);
    if (N) { const nx = N.getX(i) * sx, ny = N.getY(i); N.setXY(i, (nx * Math.cos(a) + ny * Math.sin(a)) * sx, -nx * Math.sin(a) + ny * Math.cos(a)); }
  }
  P.needsUpdate = true; if (N) N.needsUpdate = true;
}
/**
 * 形から指を選んで曲げる（阿修羅・千手）：手の骨は手首の近くにしか付いておらず、指は前腕の骨に付いている造形向け。
 * 手首の先の頂点（前腕・手の骨のもの）を集め、指の向き＝手首→頂点の重心、掌の向き＝頂点の広がりがいちばん薄い軸（体の中心側）として円弧に曲げる
 */
function curlFingersGeo(g: THREE.BufferGeometry, J: Joints, side: 'L' | 'R', angle: number): void {
  if (Math.abs(angle) < 1e-4) return;
  const P = g.getAttribute('position') as THREE.BufferAttribute, N = g.getAttribute('normal') as THREE.BufferAttribute | undefined;
  const SI = g.getAttribute('skinIndex') as THREE.BufferAttribute, SW = g.getAttribute('skinWeight') as THREE.BufferAttribute;
  const sx = side === 'R' ? -1 : 1, fb = side === 'R' ? 11 : 7, hb = side === 'R' ? 12 : 8;
  const W = new THREE.Vector3(...J[side === 'R' ? 'handR' : 'handL']), E = new THREE.Vector3(...J[side === 'R' ? 'foreR' : 'foreL']);
  const df = W.clone().sub(E).normalize(), r = new THREE.Vector3(), sel: number[] = [], cen = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    let wf = 0; for (let k = 0; k < 4; k++) { const b = SI.getComponent(i, k); if (b === fb || b === hb) wf += SW.getComponent(i, k); }
    if (wf < 0.6 || P.getX(i) * sx < 0.004) continue;
    r.set(P.getX(i), P.getY(i), P.getZ(i)).sub(W); if (r.length() > 0.17 || r.dot(df) < 0) continue;
    sel.push(i); cen.add(r);
  }
  if (sel.length < 20) return;
  cen.multiplyScalar(1 / sel.length); const d = cen.clone().normalize();
  // 掌の向き：d に直交する面で、頂点の広がりのいちばん薄い軸
  const u0 = new THREE.Vector3(1, 0, 0).addScaledVector(d, -d.x).normalize(), v0 = d.clone().cross(u0);
  let cuu = 0, cvv = 0, cuv = 0, mu = 0, mv = 0;
  for (const i of sel) { r.set(P.getX(i), P.getY(i), P.getZ(i)).sub(W); mu += r.dot(u0); mv += r.dot(v0); }
  mu /= sel.length; mv /= sel.length;
  for (const i of sel) { r.set(P.getX(i), P.getY(i), P.getZ(i)).sub(W); const a = r.dot(u0) - mu, b = r.dot(v0) - mv; cuu += a * a; cvv += b * b; cuv += a * b; }
  const th = 0.5 * Math.atan2(2 * cuv, cuu - cvv) + Math.PI / 2;   // 小さい方の固有軸
  const n = u0.clone().multiplyScalar(Math.cos(th)).addScaledVector(v0, Math.sin(th));
  if (n.x * sx > 0) n.negate();   // 掌は体の中心側
  let tip = 0, tLo = 9, tHi = -9;
  for (const i of sel) { r.set(P.getX(i), P.getY(i), P.getZ(i)).sub(W); tip = Math.max(tip, r.dot(d)); const t = r.dot(n); tLo = Math.min(tLo, t); tHi = Math.max(tHi, t); }
  const knuckle = tip * 0.45, L = tip - knuckle, tc = (tLo + tHi) / 2; if (L <= 1e-3) return;
  const kk = angle / L, nn = new THREE.Vector3();
  for (const i of sel) {
    r.set(P.getX(i), P.getY(i), P.getZ(i)).sub(W); const sd = r.dot(d), t = r.dot(n), s0 = sd - knuckle; if (s0 <= 0) continue;
    const a = kk * s0, o = r.clone().addScaledVector(d, -sd).addScaledVector(n, -t);
    const uu = knuckle + Math.sin(a) / kk - (t - tc) * Math.sin(a), tn = tc + (1 - Math.cos(a)) / kk + (t - tc) * Math.cos(a);
    P.setXYZ(i, W.x + d.x * uu + n.x * tn + o.x, W.y + d.y * uu + n.y * tn + o.y, W.z + d.z * uu + n.z * tn + o.z);
    if (N) { nn.set(N.getX(i), N.getY(i), N.getZ(i)); const nd = nn.dot(d), nt = nn.dot(n); nn.addScaledVector(d, -nd).addScaledVector(n, -nt).addScaledVector(d, nd * Math.cos(a) - nt * Math.sin(a)).addScaledVector(n, nd * Math.sin(a) + nt * Math.cos(a)); N.setXYZ(i, nn.x, nn.y, nn.z); }
  }
  P.needsUpdate = true; if (N) N.needsUpdate = true;
}
/**
 * 指の形の切り替えを持たせる（僧と同じ仕組み）：基本の形に曲げ、別の形 A・B を基本との差として持たせ、影の計算の段階で h.hand へ寄せる。
 * A＝右手を強く握り込む・左手を開く、B＝左手を握りこぶしに。h.hand = [左を開く, 左を握る, 右を握り込む]
 */
function fingerRig(h: Humanoid, body: THREE.BufferGeometry, mat: THREE.ShaderMaterial, J: Joints, base: [number, number], a: [number, number], b: [number, number], geo = false): void {
  const orig = body.clone(), curl = geo ? curlFingersGeo : curlFingers;
  curl(body, J, 'R', base[0]); curl(body, J, 'L', base[1]);
  const shape = (r: number, l: number): THREE.BufferAttribute => {
    const g = orig.clone(); curl(g, J, 'R', r); curl(g, J, 'L', l);
    const x = g.getAttribute('position').array as ArrayLike<number>, y = body.getAttribute('position').array as ArrayLike<number>;
    const d = new Float32Array(y.length); for (let i = 0; i < y.length; i++) d[i] = x[i] - y[i];
    g.dispose(); return new THREE.BufferAttribute(d, 3);
  };
  body.setAttribute('aHandA', shape(a[0], a[1])); body.setAttribute('aHandB', shape(b[0], b[1])); orig.dispose();
  mat.defines = { ...(mat.defines ?? {}), USE_HAND: '' }; mat.needsUpdate = true;
  const U = mat.uniforms.uHand.value as THREE.Vector4, face = h.face;
  h.face = (dt: number): void => {
    face?.(dt);
    const t = h.hand, f = (c: number, g: number) => c + (g - c) * (1 - Math.exp(-dt * (g > c ? 18 : 5)));
    U.set(f(U.x, t[0]), f(U.y, t[1]), f(U.z, t[2]), Math.sign(J.handL[0]) || 1);
  };
}
/**
 * 造形に描かれた顔を動かす：まばたき（2〜6秒ごと）、瞑想・祈りでは目を閉じる、表情で眉を上げ下げ・寄せる。
 * eye・brow は基本姿勢での左右の中心（x は絶対値）と半径
 */
/** 字幕の話し手がこの像なら、台本に合わせた口の開きと横の広がりを返す（台本がなければ音節ほどの速さで開け閉め） */
function speakMouth(name: string, talkT: number): [number, number] {
  if (!name || document.body.dataset.speaker !== name) return [0, 0];
  const sp = (window as unknown as { __speech?: { t0: number; seq: [number, number][] } }).__speech;
  if (!sp) return [Math.max(0, Math.sin(talkT * 13) * 0.6 + Math.sin(talkT * 7.3) * 0.4), 0];
  let t = (performance.now() - sp.t0) / 1000;
  for (const [v, d] of sp.seq) { if (t < d) return [v * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, t / d))), MOUTH_W[v] ?? 0]; t -= d; }
  return [0, 0];
}
export function paintedFace(h: Humanoid, mat: THREE.ShaderMaterial, eye: [number, number, number, number], brow: [number, number, number, number], amp = 1, name = ''): void {
  (mat.uniforms.uFaceEye.value as THREE.Vector4).set(...eye); (mat.uniforms.uFaceBrow.value as THREE.Vector4).set(...brow);
  const F = mat.uniforms.uFace.value as THREE.Vector4;
  // 口：描かれた目の位置から（目の大きさの3.9倍下、0.021前）。顔を描いた造形はどれも同じ割合だった（唇の色とくぼみから測った）
  const M = mat.uniforms.uFaceMouth.value as THREE.Vector4, mY = eye[1] - 3.9 * eye[3], mZ = eye[2] + 0.021, mW = 0.9 * eye[3];
  let blinkIn = 1 + Math.random() * 3, blinkT = -1, shut = 0, smile = 0, stern = 0, talkT = 0, mouth = 0, mouthW = 0, surp = 0, pain = 0, sad = 0;
  h.face = (dt: number): void => {
    if (dt > 0.5) return;
    blinkIn -= dt;
    if (h.blinkReq) { h.blinkReq = false; if (blinkT < 0 && blinkIn < 1.6 + Math.random() * 2) blinkIn = 0; }   // 目を移すときのまばたき（直前に瞬いていなければ）
    if (blinkIn <= 0 && blinkT < 0) { blinkT = 0; blinkIn = Math.random() < 0.18 ? 0.35 : 2 + Math.random() * 4; }
    let close = 0;
    if (blinkT >= 0) { blinkT += dt; const u = blinkT / 0.16; close = u < 0.45 ? u / 0.45 : Math.max(0, 1 - (u - 0.45) / 0.55); if (u >= 1) blinkT = -1; }
    shut += ((h.eyesShut ? 1 : 0) - shut) * (1 - Math.exp(-dt * 3));
    smile += ((h.mood === 'smile' ? 1 : 0) - smile) * (1 - Math.exp(-dt * 4));
    stern += ((h.mood === 'stern' ? 1 : 0) - stern) * (1 - Math.exp(-dt * 8));
    surp += ((h.mood === 'surprise' ? 1 : 0) - surp) * (1 - Math.exp(-dt * (h.mood === 'surprise' ? 18 : 5)));   // 驚き：すばやく目を見開き眉を上げ、口を丸く開ける。ゆっくり戻る
    pain += ((h.mood === 'pain' ? 1 : 0) - pain) * (1 - Math.exp(-dt * (h.mood === 'pain' ? 25 : 4)));   // 痛み：目をぎゅっとつぶり、眉の内側を上げて寄せ、口角を下げて歯をくいしばるように横へ開く
    sad += ((h.mood === 'sad' ? 1 : 0) - sad) * (1 - Math.exp(-dt * 3));   // 悲しみ：眉の内側を上げて眉尻を下げ、まぶたを少し伏せ、口角を下げる（ゆっくり来てゆっくり去る）
    F.set(Math.max(close * (1 - surp), shut, smile * 0.4, stern * 0.35, pain * 0.8, sad * 0.3) * (1 - surp * 0.8), (smile * 0.005 - stern * 0.004 + surp * 0.009 - pain * 0.003 + sad * 0.002) * amp, (stern * 0.008 * (1 - surp) - pain * 0.009 - sad * 0.007) * amp, (smile - stern * 0.9) * (1 - surp) - pain * 1.1 - sad * 0.7);   // w：口角（ほほえみで上げ、厳しいと下げる）   // amp は顔の大きさ（眉の動く量）   // ほほえむと目が細くなる
    talkT += dt; const [mo, mw] = speakMouth(name, talkT);
    mouth += (mo - mouth) * (1 - Math.exp(-dt * 22)); mouthW += (mw - mouthW) * (1 - Math.exp(-dt * 18));
    const mo2 = Math.max(mouth, surp * 0.6, pain * 0.22), mw2 = mouthW - surp * 0.5 + pain * 0.6;   // 驚きの口は縦に丸く
    M.set(mY, mZ, mW * (1 + mw2 * 0.35), mo2);
    if (mat.uniforms.uFaceSnarl) mat.uniforms.uFaceSnarl.value = pain;   // 痛みで歯をむく（上唇が上がり、口角が横へ引ける）
    h.faceState = { close: Math.max(close, shut, pain * 0.8), mouth: mo2, smile, stern, width: mw2, surprise: surp, pain };
    { const G = mat.uniforms.uFaceGaze?.value as THREE.Vector2 | undefined, k = 1 - Math.exp(-dt * 30); if (G) G.set(G.x + (h.gazeX - G.x) * k, G.y + (h.gazeY - G.y) * k); }   // 目は頭より先に、すばやく見る先へ
  };
}
export async function createMonk(): Promise<Humanoid & { staff: THREE.Mesh }> {
  // 体・顔・衣は Blender で作った一つの造形（tools/blender/build_monk.py）。関節の位置も造形から読む
  const [body, staff] = await Promise.all([loadMesh('monk-bl'), loadMesh('shakujo')]);
  const J = (body.userData.joints as Joints | undefined) ?? MONK_J;
  const orig = body.clone();
  curlFingers(body, J, 'R', 2.9);   // 右手は錫杖を握る
  curlFingers(body, J, 'L', 0.7);   // 左手は力を抜いて、指が軽く曲がる
  // 指の別の形（基本の形との差）：A＝左手を開いて伸ばす（合掌）・右手を強く握り込む（打つ瞬間）、B＝左手を握りこぶしに
  const shape = (r: number, l: number): THREE.BufferAttribute => {
    const g = orig.clone(); curlFingers(g, J, 'R', r); curlFingers(g, J, 'L', l);
    const a = g.getAttribute('position').array as ArrayLike<number>, b = body.getAttribute('position').array as ArrayLike<number>;
    const d = new Float32Array(b.length); for (let i = 0; i < b.length; i++) d[i] = a[i] - b[i];
    g.dispose(); return new THREE.BufferAttribute(d, 3);
  };
  body.setAttribute('aHandA', shape(3.7, 0.02)); body.setAttribute('aHandB', shape(2.9, 3.9)); orig.dispose();
  const h = new Humanoid(J, 1) as Humanoid & { staff: THREE.Mesh };
  const monkMat = wcMaterial({ vertexColors: true, bands: [0.36, 0.66], soft: 0.08, dens: [1.3, 0.92, 0.45], mottle: 0.22, grain: 0.08, dry: 0.05, rim: 0.6, noiseScale: 1.4, sway: 1, wind: 0.05, emph: 0.6 });
  h.add(body, monkMat);
  paintedFace(h, monkMat, [0.033, 1.588, 0.133, 0.017], [0.031, 1.614, 0.135, 0.03], 1, '蓮');   // 目と眉の位置は造形の色から測った
  monkMat.defines = { ...(monkMat.defines ?? {}), USE_HAND: '' }; monkMat.needsUpdate = true;
  { // 手の形は h.hand（目標）へなめらかに寄せる。握る・開くは素早く、ゆるめるのはゆっくり
    const U = monkMat.uniforms.uHand.value as THREE.Vector4, face = h.face;
    h.face = (dt: number): void => {
      face?.(dt);
      const t = h.hand, f = (c: number, g: number) => c + (g - c) * (1 - Math.exp(-dt * (g > c ? 18 : 5)));
      U.set(f(U.x, t[0]), f(U.y, t[1]), f(U.z, t[2]), Math.sign(J.handL[0]) || 1);
    };
  }
  h.staff = new THREE.Mesh(staff, wcMaterial({ vertexColors: true, noiseScale: 1.5, bands: [0.36, 0.66], soft: 0.06, dens: [1.5, 1.0, 0.45], mottle: 0.25, grain: 0.1, dry: 0.08, emph: 1 }));
  h.rig.b('handR').add(h.staff);
  h.stride = 0.5; h.stepTime = 0.24;
  h.walkStyle(0.03, 0.18, 0.08, 0);   // 僧：腰を胸と逆へひねり、踏み出す側へ腰を少し傾ける。腕振りは姿勢（左手）が受け持つ
  return h;
}

export type NioKind = 'a' | 'un';
export async function createNio(kind: NioKind): Promise<Humanoid & { vajra?: THREE.Mesh; kind: NioKind }> {
  // 体と顔は Blender で作った一つの造形（tools/blender/build_nio.py）。関節の位置も造形から読む
  const [body, vj] = await Promise.all([loadMesh(kind === 'a' ? 'nio-bl-a' : 'nio-bl-un'), loadMesh('vajra')]);
  const J = (body.userData.joints as Joints | undefined) ?? NIO_J;
  const h = new Humanoid(J, NIO_SCALE) as Humanoid & { vajra?: THREE.Mesh; kind: NioKind };
  h.persona(kind === 'a' ? 0.85 : 0.72, 1.6, 0.6, 1.4, kind === 'a' ? 0.65 : 1.5);   // 門を守る像：深くゆっくり息をし、あまり身じろぎしない
  h.walkStyle(kind === 'a' ? 0.03 : 0.02, kind === 'a' ? 0.12 : 0.06, kind === 'a' ? 0.06 : 0.04, kind === 'a' ? 0.16 : 0.07).voice(kind === 'a' ? 0.42 : 0.3, kind === 'a' ? 0.72 : 0.82, true);   // 阿形は肩を揺すって踏みしめ、吽形は抑えて歩く（足音も阿形は重く低く、吽形は控えめ）
  h.kind = kind;
  const nioMat = wcMaterial({ vertexColors: true, noiseScale: 0.7, lightLow: 0.6, bands: [0.36, 0.66], soft: 0.06, dens: [1.6, 1.05, 0.5], mottle: 0.25, grain: 0.1, dry: 0.06, rim: 0.8, sway: 1, wind: 0.22, emph: 1 });
  h.add(body, nioMat);
  // 描かれた瞳（tools/eye-find.mjs で色から測った：y 1.870・z 0.163）と、彫られた眉の盛り上がり。まばたき・打つ前に目をすがめて眉を寄せる・受け止めたあと眉が開く
  paintedFace(h, nioMat, [0.038, 1.870, 0.163, 0.022], [0.042, 1.905, 0.168, 0.034], 2.2, kind === 'a' ? '阿形' : '吽形');
  // 指：阿形は右手に金剛杵を握り、吽形は右手も軽く曲げる。打つ瞬間は右手を握り込み、掌打では左手を開き、受けでは左手も握る
  fingerRig(h, body, nioMat, J, [kind === 'a' ? 2.6 : 0.8, 0.7], [3.6, 0.02], [kind === 'a' ? 2.6 : 0.8, 3.8]);
  if (kind === 'a') {
    h.vajra = new THREE.Mesh(vj, wcMaterial({ vertexColors: true, noiseScale: 4, dens: [1.7, 1.0, 0.3], mottle: 0.5, grain: 0.4, dry: 0.2, emph: 1 }));
    h.vajra.scale.set(1.35, 0.72, 1.35); h.vajra.position.set(-0.08, -0.02, 0); h.vajra.rotation.set(Math.PI / 2, 0, 0);
    h.rig.b('handR').add(h.vajra);
  }
  h.stride = 0.5; h.stepTime = 0.5; h.wide = 0.55; h.hipDrop = 0.1;
  return h;
}

// ───────── 姿勢（オイラー角・ラジアン）。+x が本人の左。腕は基本姿勢でT字 ─────────
import type { Pose } from '../engine/humanoid';
/** 蓮：自然に立つ。右手に錫杖を立てて持つ */
/** 蓮の立ち姿：右手に錫杖を立て、左手は胸の前で片手合掌（静かな修行僧の所作） */
export const MONK_IDLE: Pose = { armL: [0.05, -0.8, -1.05], foreL: [0, -1.75, 0], handL: [0, 0, 0.55], armR: [0.1, 0.25, 1.05], foreR: [0, 1.25, 0], handR: [0, 0, 0], chest: [0.05, 0, 0], head: [0.08, 0, 0] };
/** 金剛力士の構え（阿形：右手の金剛杵を高く振り上げ、左手は開いて下へ張る。腰をひねる） */
export const NIO_A_STAND: Pose = { hips: [0, 0.3, 0.07], spine: [0.03, -0.12, -0.1], chest: [-0.1, -0.22, -0.05], head: [0.16, 0.2, 0.05],
  armR: [0, 0.3, -0.75], foreR: [0, 0, -1.35], handR: [0, 0, -0.1], armL: [0.3, 0.0, -0.95], foreL: [0, -0.3, 0], handL: [0, 0, 0.9] };
/** 吽形：左の掌を開いて前へ向け、右の拳を腰の脇に押し下げる */
export const NIO_UN_STAND: Pose = { hips: [0, -0.3, -0.07], spine: [0.03, 0.12, 0.1], chest: [-0.08, 0.22, 0.05], head: [0.16, -0.2, -0.05],
  armR: [0.15, -0.15, 1.1], foreR: [0, 0.55, 0], handR: [0, 0, 0.2], armL: [0, -0.5, -0.5], foreL: [0, 0, 1.9], handL: [0, 0, 0.9] };

// ───────── 第1章：阿修羅 ─────────
export const ASHURA_SCALE = 1.6; // 2m の造形 × 1.6 ＝ 像高 約3.2m（少年の姿。仁王より小さく、蓮より大きい）
/** 阿修羅：三面六臂。正面の合掌の一対だけが腕の骨に結ばれ、中・上の二対は胸に固定（tools/blender/build_ashura.py） */
export async function createAshura(): Promise<Humanoid> {
  const body = await loadMesh('ashura-bl');
  const J = (body.userData.joints as Joints | undefined) ?? NIO_J;
  const h = new Humanoid(J, ASHURA_SCALE);
  h.persona(1.25, 1.2, 1.3, 0.65, 1.7);   // 阿修羅：息が速く、落ち着きなく重心を移す
  h.walkStyle(0.035, 0.18, 0.03, 0.26).voice(0.32, 1.2, false);   // 阿修羅（足音は軽く高い）：弾むように軽く、腕を大きく振る
  h.add(body, wcMaterial({ vertexColors: true, noiseScale: 0.7, lightLow: 0.6, bands: [0.36, 0.66], soft: 0.07, dens: [1.45, 1.0, 0.5], mottle: 0.25, grain: 0.1, dry: 0.06, rim: 0.7, sway: 1, wind: 0.12, emph: 1 }));
  paintedFace(h, h.mats[h.mats.length - 1], [0.039, 1.870, 0.158, 0.022], [0.042, 1.905, 0.163, 0.034], 1.4, '阿修羅');   // 阿修羅：描かれた瞳を色から測った（tools/eye-find.mjs）。まばたき・技の前にすがめて眉を寄せる
  fingerRig(h, body, h.mats[h.mats.length - 1], J, [0.01, 0.01], [1.5, -0.3], [0.01, 1.5], true);   // 指：合掌の手を形から選んで曲げる。打つ瞬間に右手を握り、掌打で左手を開き、受けで左手を握る
  h.stride = 0.45; h.stepTime = 0.32; h.wide = 0.3; h.hipDrop = 0.02;
  return h;
}
/** 阿修羅の構え：合掌のまま静かに立つ（安静形がすでに合掌なので、ほぼ骨を回さない）。息で胸だけがわずかに動く */
export const ASHURA_STAND = (s: number): Pose => ({ spine: [Math.sin(s * 1.1) * 0.012, 0, 0], chest: [-Math.sin(s * 1.1) * 0.022, 0, 0],
  head: [0.04 + Math.sin(s * 0.5) * 0.015, Math.sin(s * 0.23) * 0.18, 0], foreL: [Math.sin(s * 1.1 + 0.6) * 0.03, 0, 0], foreR: [Math.sin(s * 1.1 + 0.6) * 0.03, 0, 0] });
/** 憤り（怒りに傾いた相）：合掌がほどけ、胸を張り、顔を上げる。w=0..1 */
export const ASHURA_WRATH = (w: number): Pose => ({ spine: [-0.08 * w, 0, 0], chest: [-0.15 * w, 0, 0], head: [-0.12 * w, 0, 0],
  armL: [0, 0.2 * w, 0.5 * w], foreL: [0, 0.6 * w, 0], armR: [0, -0.2 * w, -0.5 * w], foreR: [0, -0.6 * w, 0] });

// ───────── 第2章：四天王 ─────────
export type TennoKind = 'jikoku' | 'zocho' | 'komoku' | 'tamon';
export const TENNO_SCALE = 1.9; // 2m の造形 × 1.9 ＝ 像高 約3.8m
export const TENNO_INFO: Record<TennoKind, { name: string; kana: string; dir: string; precept: string; preceptKana?: string }> = {
  jikoku: { name: '持国天', kana: 'じこくてん', dir: '東', precept: 'みだりに打たず' },
  zocho: { name: '増長天', kana: 'ぞうちょうてん', dir: '南', precept: '退かず' },
  komoku: { name: '広目天', kana: 'こうもくてん', dir: '西', precept: '見てから動く' },
  tamon: { name: '多聞天', kana: 'たもんてん', dir: '北', precept: 'よく聞く' },
};
/** 持物（もちもの）：剣・戟・筆と巻物・宝塔と槍。手の骨の座標（造形の寸法）で作る */
function tennoProps(kind: TennoKind): { r?: THREE.Object3D; l?: THREE.Object3D } {
  const metal = wcMaterial({ tint: 0xb9b2a0, noiseScale: 3, dens: [1.6, 1.0, 0.35], mottle: 0.4, grain: 0.3, dry: 0.15, rim: 0.9, emph: 1 });
  const gold = wcMaterial({ tint: 0xd2a650, noiseScale: 3, dens: [1.6, 1.0, 0.35], mottle: 0.4, grain: 0.3, dry: 0.15, rim: 0.7, emph: 1 });
  const wood = wcMaterial({ tint: 0x5a4436, noiseScale: 3, dens: [1.6, 1.0, 0.4], mottle: 0.4, grain: 0.2, dry: 0.1, rim: 0.5, emph: 1 });
  const paper = wcMaterial({ tint: 0xefe6d2, noiseScale: 3, dens: [1.3, 0.95, 0.5], mottle: 0.3, grain: 0.2, dry: 0.1, rim: 0.4, emph: 1 });
  const M = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };
  const pole = (len: number, top: THREE.Object3D[]): THREE.Group => { const g = new THREE.Group(); g.add(M(new THREE.CylinderGeometry(0.026, 0.028, len, 8), wood, 0, len * 0.25, 0)); for (const t of top) g.add(t); return g; };
  if (kind === 'jikoku') {
    const s = new THREE.Group();
    // 遠目でも剣と分かるように：幅広の両刃、金の鍔と柄頭、刃の中央に鎬（しのぎ）の筋
    s.add(M(new THREE.BoxGeometry(0.085, 1.05, 0.02), metal, 0, 0.66, 0), M(new THREE.ConeGeometry(0.06, 0.14, 4).scale(1, 1, 0.33), metal, 0, 1.25, 0));
    s.add(M(new THREE.BoxGeometry(0.018, 1.0, 0.026), gold, 0, 0.66, 0));
    s.add(M(new THREE.BoxGeometry(0.24, 0.04, 0.07), gold, 0, 0.13, 0), M(new THREE.CylinderGeometry(0.024, 0.024, 0.2, 8), wood, 0, 0.02, 0), M(new THREE.SphereGeometry(0.035, 8, 6), gold, 0, -0.1, 0));
    return { r: s };
  }
  if (kind === 'zocho') {
    const blade = M(new THREE.ConeGeometry(0.065, 0.46, 4).scale(1, 1, 0.3), metal, 0, 1.38, 0);
    const side = M(new THREE.BoxGeometry(0.24, 0.05, 0.016), metal, 0.1, 1.12, 0);
    return { r: pole(2.1, [blade, side, M(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 8), gold, 0, 1.13, 0)]) };
  }
  if (kind === 'komoku') {
    const brush = new THREE.Group(); brush.add(M(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 8), wood, 0, 0.08, 0), M(new THREE.ConeGeometry(0.02, 0.07, 8).rotateX(Math.PI), wcMaterial({ tint: 0x2b2a30, dens: [1.6, 1, 0.4] }), 0, -0.1, 0));
    const scroll = new THREE.Group(); scroll.add(M(new THREE.CylinderGeometry(0.035, 0.035, 0.26, 12), paper), M(new THREE.CylinderGeometry(0.012, 0.012, 0.32, 8), wood));
    return { r: brush, l: scroll };
  }
  // 多聞天：左手に宝塔、右手に槍
  const pagoda = new THREE.Group();
  for (let k = 0; k < 3; k++) { pagoda.add(M(new THREE.CylinderGeometry(0.05 - k * 0.01, 0.05 - k * 0.01, 0.045, 8), gold, 0, 0.06 + k * 0.065, 0), M(new THREE.ConeGeometry(0.085 - k * 0.015, 0.03, 4).rotateY(Math.PI / 4), gold, 0, 0.095 + k * 0.065, 0)); }
  pagoda.add(M(new THREE.CylinderGeometry(0.006, 0.006, 0.08, 6), gold, 0, 0.3, 0)); pagoda.scale.setScalar(1.6);
  const spear = pole(2.1, [M(new THREE.ConeGeometry(0.035, 0.3, 4).scale(1, 1, 0.35), metal, 0, 1.3, 0), M(new THREE.CylinderGeometry(0.028, 0.028, 0.05, 8), gold, 0, 1.13, 0)]);
  return { r: spear, l: pagoda };
}
export type Tenno = Humanoid & { kind: TennoKind; propR?: THREE.Object3D; propL?: THREE.Object3D; aimProps(stand: Pose): void };
export async function createTenno(kind: TennoKind): Promise<Tenno> {
  const body = await loadMesh('tenno-' + kind);
  const J = (body.userData.joints as Joints | undefined) ?? NIO_J;
  const h = new Humanoid(J, TENNO_SCALE) as Tenno;
  { const i = (['jikoku', 'zocho', 'komoku', 'tamon'] as const).indexOf(kind); h.persona(0.85 + ((i + 4) % 4) * 0.1, 1.1 + ((i + 4) % 4) * 0.12, [0.9, 1.2, 0.6, 0.8][(i + 4) % 4], [1, 0.8, 1.3, 1.1][(i + 4) % 4], [0.8, 1.35, 0.65, 1.1][(i + 4) % 4]); h.walkStyle(0.022, [0.1, 0.14, 0.06, 0.09][(i + 4) % 4], 0.045, [0.12, 0.16, 0.06, 0.1][(i + 4) % 4]).voice([0.3, 0.36, 0.24, 0.32][(i + 4) % 4], [0.92, 0.84, 1.0, 0.88][(i + 4) % 4], true); }   // 四天王：四体で息と仕草をずらす
  h.kind = kind;
  h.add(body, wcMaterial({ vertexColors: true, noiseScale: 0.7, lightLow: 0.6, bands: [0.36, 0.66], soft: 0.06, dens: [1.55, 1.03, 0.5], mottle: 0.25, grain: 0.1, dry: 0.06, rim: 0.8, sway: 1, wind: 0.15, emph: 1 }));
  paintedFace(h, h.mats[h.mats.length - 1], [0.039, 1.870, 0.163, 0.022], [0.042, 1.905, 0.168, 0.034], 2.2, TENNO_INFO[kind].name);   // 四天王：描かれた瞳を色から測った（tools/eye-find.mjs）。まばたき・技の前にすがめて眉を寄せる
  fingerRig(h, body, h.mats[h.mats.length - 1], J, [0.01, 0.01], [1.4, -0.3], [0.01, 2.2]);   // 指：造形の手の形を基本に、打つ瞬間は右手を握り込み、掌打で左手を反らして開き、受けで左手を握る
  const p = tennoProps(kind);
  if (p.r) { h.propR = p.r; h.rig.b('handR').add(p.r); }
  if (p.l) { h.propL = p.l; h.rig.b('handL').add(p.l); }
  h.stride = 0.5; h.stepTime = 0.42; h.wide = 0.4; h.hipDrop = 0.06;
  // 持物を、構えたときに立って見える向きで手に固定する（以後は手と一緒に動く）
  const want: Record<'r' | 'l', THREE.Euler> = { r: new THREE.Euler(kind === 'jikoku' ? -0.35 : -0.08, 0, kind === 'komoku' ? 0.4 : 0.05), l: new THREE.Euler(0, 0, kind === 'komoku' ? Math.PI / 2 : 0) };
  h.aimProps = (stand: Pose): void => {
    h.target = stand; h.update(3); h.root.updateMatrixWorld(true);
    const rq = h.root.getWorldQuaternion(new THREE.Quaternion());
    for (const [k, o, b] of [['r', h.propR, 'handR'], ['l', h.propL, 'handL']] as const) {
      if (!o) continue;
      const hq = h.rig.b(b).getWorldQuaternion(new THREE.Quaternion());
      o.quaternion.copy(hq.invert().multiply(rq).multiply(new THREE.Quaternion().setFromEuler(want[k])));
    }
  };
  return h;
}
/** 四天王の構え：右手の持物を立て、左手は腰に。w は息 */
export const TENNO_STAND = (kind: TennoKind, s: number): Pose => {
  const b = Math.sin(s * 1.1);
  const base: Pose = { spine: [b * 0.012, 0, 0], chest: [-0.06 - b * 0.02, 0, 0], head: [0.1, 0, 0],
    armR: [0.1, 0.35, 1.05], foreR: [0, 1.35, 0], handR: [0, 0, 0], armL: [0.1, -0.2, -1.15], foreL: [0, -1.2, 0], handL: [0, 0, 0] };
  if (kind === 'komoku') Object.assign(base, { armL: [0.2, -0.6, -1.0], foreL: [0, -1.6, 0], armR: [0.1, 0.5, 1.0], foreR: [0, 1.7, 0] });   // 巻物を胸の前に、筆を構える
  if (kind === 'tamon') Object.assign(base, { armL: [0.1, -0.4, -0.5], foreL: [0, 0, 1.5], handL: [0, 0, 0] });                              // 宝塔を高く掲げる
  return base;
};

/** 持物を使う技の腕（右腕だけ。胴の溜めと振り抜きは仁王の技の姿勢を使う）。w=溜め 0..1、s=振り抜き 0..1 */
export const TENNO_ARM = (kind: TennoKind, move: string, w: number, s: number): Pose => {
  const L = (a: number[], b: number[], c: number[]): [number, number, number] => [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * w + (c[i] - b[i]) * s) as [number, number, number];
  const rest = { armR: [0.1, 0.35, 1.05], foreR: [0, 1.35, 0] };
  if (move === 'smash') {
    // 振りかぶって、斜めに斬りおろす（剣・戟・槍・筆とも同じ骨の動き。持物の長さで見え方が変わる）
    return { armR: L(rest.armR, [0.2, 0.2, -0.75], [0.1, 1.2, 1.0]), foreR: L(rest.foreR, [0, 1.6, 0], [0, 0.15, 0]), handR: L([0, 0, 0], [0, 0, -0.5], [0, 0, 0.6]) };
  }
  if (move === 'palm') {
    // 突き：腕を引き絞り、まっすぐ前へ突き出す（増長天の戟・多聞天の槍は長く届く）
    return { armR: L(rest.armR, [0.1, -0.5, 0.75], [0.0, 1.45, 0.15]), foreR: L(rest.foreR, [0, 2.1, 0], [0, 0.05, 0]), handR: L([0, 0, 0], [0, 0, 0], [0, 0, kind === 'komoku' ? 0.9 : 1.4]) };
  }
  if (move === 'sweep') {
    // 薙ぎ：腕を横へ大きく開いてから、水平に払い抜く
    return { armR: L(rest.armR, [0.1, -0.9, 0.2], [0.1, 1.5, 0.25]), foreR: L(rest.foreR, [0, 0.4, 0], [0, 0.1, 0]), handR: L([0, 0, 0], [0, 0, 1.2], [0, 0, 1.2]) };
  }
  return {};
};

// ───────── 第3章：不動明王 ─────────
export const FUDO_SCALE = 2.05; // 2m の造形 × 2.05 ＝ 像高 約4.1m
/** 倶利伽羅剣（剣に巻きつく龍は金の螺旋で表す）と羂索（五色の縄を輪にして提げる） */
function fudoProps(): { r: THREE.Object3D; l: THREE.Object3D; coil: THREE.Mesh } {
  const metal = wcMaterial({ tint: 0xc4c0b4, noiseScale: 3, dens: [1.6, 1.0, 0.35], mottle: 0.4, grain: 0.3, dry: 0.15, rim: 1.0, emph: 1 });
  const gold = wcMaterial({ tint: 0xd8a848, noiseScale: 3, dens: [1.6, 1.0, 0.35], mottle: 0.4, grain: 0.3, dry: 0.15, rim: 0.8, emph: 1 });
  const rope = wcMaterial({ tint: 0xc9a24f, noiseScale: 4, dens: [1.5, 1.0, 0.4], mottle: 0.5, grain: 0.3, dry: 0.15, rim: 0.6, emph: 1 });
  const M = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };
  const s = new THREE.Group();
  // 三鈷（さんこ）の柄と、まっすぐな両刃
  s.add(M(new THREE.BoxGeometry(0.1, 1.15, 0.022), metal, 0, 0.74, 0), M(new THREE.ConeGeometry(0.07, 0.16, 4).scale(1, 1, 0.3), metal, 0, 1.39, 0));
  s.add(M(new THREE.BoxGeometry(0.02, 1.1, 0.03), gold, 0, 0.74, 0));
  s.add(M(new THREE.CylinderGeometry(0.03, 0.03, 0.22, 8), gold, 0, 0.03, 0));
  for (const a of [-1, 0, 1]) s.add(M(new THREE.ConeGeometry(0.022, 0.13, 6), gold, a * 0.045, 0.2, 0));
  s.add(M(new THREE.SphereGeometry(0.04, 8, 6), gold, 0, -0.1, 0));
  // 龍の螺旋：刃に沿って三巻き
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 60; i++) { const t = i / 60, a = t * Math.PI * 6; pts.push(new THREE.Vector3(Math.cos(a) * 0.075, 0.22 + t * 1.05, Math.sin(a) * 0.05)); }
  const coil = M(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.016 + 0.0, 6), gold);
  s.add(coil);
  // 羂索：手から下がる縄と、先の輪。端に金の環（かん）
  const l = new THREE.Group();
  const rp: THREE.Vector3[] = [new THREE.Vector3(0, 0.02, 0), new THREE.Vector3(0.02, -0.18, 0.02), new THREE.Vector3(-0.01, -0.36, 0)];
  for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI * 2; rp.push(new THREE.Vector3(Math.sin(a) * 0.14, -0.5 - (1 - Math.cos(a)) * 0.14, Math.sin(a * 2) * 0.02)); }
  rp.push(new THREE.Vector3(0.03, -0.42, 0.03), new THREE.Vector3(0.06, -0.62, 0.02));
  l.add(M(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rp), 120, 0.016, 6), rope));
  l.add(M(new THREE.TorusGeometry(0.035, 0.009, 6, 16), gold, 0.06, -0.65, 0.02));
  return { r: s, l, coil };
}
export type Fudo = Humanoid & { propR: THREE.Object3D; propL: THREE.Object3D; aimProps(stand: Pose): void };
export async function createFudo(): Promise<Fudo> {
  const body = await loadMesh('fudo-bl');
  const J = (body.userData.joints as Joints | undefined) ?? NIO_J;
  const h = new Humanoid(J, FUDO_SCALE) as Fudo;
  h.persona(0.65, 1.8, 0.35, 2, 0.55);   // 不動：その名のとおりほとんど動かず、深く重い息
  h.walkStyle(0.015, 0.035, 0.07, 0.03).voice(0.48, 0.62, true);   // 不動（足音は最も重く低い）：上体を揺らさず、腰で重く踏む
  h.add(body, wcMaterial({ vertexColors: true, noiseScale: 0.7, lightLow: 0.6, bands: [0.36, 0.66], soft: 0.06, dens: [1.55, 1.03, 0.5], mottle: 0.25, grain: 0.1, dry: 0.06, rim: 0.85, sway: 1, wind: 0.2, emph: 1 }));
  paintedFace(h, h.mats[h.mats.length - 1], [0.039, 1.870, 0.163, 0.022], [0.042, 1.905, 0.168, 0.034], 2.2, '不動明王');   // 不動：描かれた瞳を色から測った（tools/eye-find.mjs）。まばたき・技の前にすがめて眉を寄せる
  fingerRig(h, body, h.mats[h.mats.length - 1], J, [0.01, 0.01], [1.4, -0.3], [0.01, 1.2]);   // 指：造形の手の形（剣と羂索）を基本に、打つ瞬間は右手を握り込み、掌打で左手を開き、受けで左手を握る
  const p = fudoProps();
  h.propR = p.r; h.rig.b('handR').add(p.r);
  h.propL = p.l; h.rig.b('handL').add(p.l);
  h.stride = 0.5; h.stepTime = 0.45; h.wide = 0.42; h.hipDrop = 0.06;
  const want = { r: new THREE.Euler(-0.05, 0, 0.02), l: new THREE.Euler(0, 0, 0) };
  h.aimProps = (stand: Pose): void => {
    h.target = stand; h.update(3); h.root.updateMatrixWorld(true);
    const rq = h.root.getWorldQuaternion(new THREE.Quaternion());
    for (const [k, o, b] of [['r', h.propR, 'handR'], ['l', h.propL, 'handL']] as const) {
      const hq = h.rig.b(b).getWorldQuaternion(new THREE.Quaternion());
      o.quaternion.copy(hq.invert().multiply(rq).multiply(new THREE.Quaternion().setFromEuler(want[k])));
    }
  };
  return h;
}
/** 不動明王の構え：右手の剣を胸の前に立て、左手の羂索は腰の脇に提げる。足を踏みしめて揺らがない */
export const FUDO_STAND = (s: number): Pose => {
  const b = Math.sin(s * 0.9);
  return { spine: [b * 0.008, 0, 0], chest: [-0.04 - b * 0.012, 0, 0], head: [0.14, 0, 0],
    armR: [0.15, 0.55, 1.0], foreR: [0, 1.75, 0], handR: [0, 0, 0],
    armL: [0.05, -0.1, -1.3], foreL: [0, -0.5, 0], handL: [0, 0, 0] };
};

// ───────── 第4章：千手観音 ─────────
export const SENJU_SCALE = 2.1; // 2m の造形 × 2.1 ＝ 像高 約4.2m
/** 千手観音：正面の合掌の一対だけが腕の骨に結ばれ、脇手の五対と背の千手は胸に固定（tools/blender/build_senju.py） */
export async function createSenju(): Promise<Humanoid> {
  const body = await loadMesh('senju-bl');
  const J = (body.userData.joints as Joints | undefined) ?? NIO_J;
  const h = new Humanoid(J, SENJU_SCALE);
  h.persona(0.8, 0.9, 0.7, 1.2, 1.15);
  h.walkStyle(0.008, 0.03, 0.012, 0.04).voice(0.1, 1.05, false);   // 千手（足音はほとんどしない）：すべるように進む
  h.add(body, wcMaterial({ vertexColors: true, noiseScale: 0.7, lightLow: 0.6, bands: [0.36, 0.66], soft: 0.08, dens: [1.4, 1.0, 0.5], mottle: 0.25, grain: 0.1, dry: 0.06, rim: 0.85, sway: 1, wind: 0.14, emph: 1 }));
  paintedFace(h, h.mats[h.mats.length - 1], [0.039, 1.870, 0.158, 0.022], [0.042, 1.905, 0.163, 0.034], 1.4, '千手観音');   // 千手：描かれた瞳を色から測った（tools/eye-find.mjs）。まばたき・技の前にすがめて眉を寄せる
  fingerRig(h, body, h.mats[h.mats.length - 1], J, [0.01, 0.01], [1.1, -0.35], [0.01, 1.0], true);   // 指：千手は静かに。打つ瞬間に右手を握り、受けで左手を軽く握る
  h.stride = 0.45; h.stepTime = 0.4; h.wide = 0.3; h.hipDrop = 0.02;
  return h;
}
/** 千手観音の構え：合掌のまま、ゆっくり息をする。千手は胸と一緒にわずかに揺れる */
export const SENJU_STAND = (s: number): Pose => ({ spine: [Math.sin(s * 0.8) * 0.01, 0, 0], chest: [-Math.sin(s * 0.8) * 0.018, Math.sin(s * 0.31) * 0.03, 0],
  head: [0.08 + Math.sin(s * 0.4) * 0.012, 0, 0], foreL: [Math.sin(s * 0.8 + 0.6) * 0.03, 0, 0], foreR: [Math.sin(s * 0.8 + 0.6) * 0.03, 0, 0] });

// ───────── 第5章：文殊・普賢 ─────────
/** 母音ごとの口の横の広がり（字幕の台本の開きの値から引く）：い・えは横へ広げ、う・おはすぼめる */
const MOUTH_W: Record<number, number> = { 1: 0.1, 0.8: -0.35, 0.6: 0.35, 0.35: -0.5, 0.3: 0.6 };
export type BodhiKind = 'monju' | 'fugen' | 'miroku' | 'amida' | 'dainichi';
export const BODHI_SCALE = 1.95; // 2m の造形 × 1.95 ＝ 像高 約3.9m
/** 文殊：右手に智慧の剣、左手に経巻。普賢：左手に蓮華（茎の長い一輪） */
function bodhiProps(kind: BodhiKind): { r?: THREE.Object3D; l?: THREE.Object3D } {
  const metal = wcMaterial({ tint: 0xd0ccc0, noiseScale: 3, dens: [1.6, 1.0, 0.35], mottle: 0.4, grain: 0.3, dry: 0.15, rim: 1.0, emph: 1 });
  const gold = wcMaterial({ tint: 0xd8a848, noiseScale: 3, dens: [1.6, 1.0, 0.35], mottle: 0.4, grain: 0.3, dry: 0.15, rim: 0.8, emph: 1 });
  const paper = wcMaterial({ tint: 0xefe6d2, noiseScale: 3, dens: [1.3, 0.95, 0.5], mottle: 0.3, grain: 0.2, dry: 0.1, rim: 0.4, emph: 1 });
  const M = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };
  if (kind === 'miroku' || kind === 'amida' || kind === 'dainichi') return {};   // 弥勒：持物なし（右手を頬に寄せる思惟の手）
  if (kind === 'monju') {
    const s = new THREE.Group();
    s.add(M(new THREE.BoxGeometry(0.075, 1.0, 0.018), metal, 0, 0.66, 0), M(new THREE.ConeGeometry(0.053, 0.13, 4).scale(1, 1, 0.3), metal, 0, 1.22, 0));
    s.add(M(new THREE.BoxGeometry(0.016, 0.96, 0.024), gold, 0, 0.66, 0), M(new THREE.CylinderGeometry(0.026, 0.026, 0.2, 8), gold, 0, 0.04, 0), M(new THREE.TorusGeometry(0.06, 0.012, 6, 16).rotateX(Math.PI / 2), gold, 0, 0.15, 0));
    const scroll = new THREE.Group(); scroll.add(M(new THREE.CylinderGeometry(0.04, 0.04, 0.28, 12), paper), M(new THREE.CylinderGeometry(0.013, 0.013, 0.34, 8), gold));
    return { r: s, l: scroll };
  }
  const lotus = new THREE.Group();
  const stem = wcMaterial({ tint: 0x6a8a5a, noiseScale: 3, dens: [1.4, 1.0, 0.4], mottle: 0.4, grain: 0.2, dry: 0.1, rim: 0.4, emph: 1 });
  const petal = wcMaterial({ tint: 0xeab6b0, noiseScale: 3, dens: [1.3, 0.95, 0.4], mottle: 0.4, grain: 0.2, dry: 0.1, rim: 0.7, emph: 1, side: THREE.DoubleSide });
  lotus.add(M(new THREE.CylinderGeometry(0.012, 0.014, 0.9, 6), stem, 0, 0.42, 0));
  for (let k = 0; k < 8; k++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(0.7, 1.6, 0.35), petal); const a = (k / 8) * Math.PI * 2; p.position.set(Math.cos(a) * 0.05, 0.92, Math.sin(a) * 0.05); p.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); lotus.add(p); }
  lotus.add(M(new THREE.SphereGeometry(0.04, 8, 6), gold, 0, 0.93, 0));
  return { l: lotus };
}
/**
 * 仏の顔：墨の細い線で、眉・瞼・唇と、眉間の白毫（白い巻き毛）を描き入れる。造形の顔はどの像も同じ高さにある（数値で測った）。
 * 文殊は智慧の仏として目をひらき（上の瞼の弧と瞳）、ほかは伏せた半眼で静かに下を観る
 */
const BODHI_NAME: Record<BodhiKind, string> = { monju: '文殊菩薩', fugen: '普賢菩薩', miroku: '弥勒菩薩', amida: '阿弥陀如来', dainichi: '大日如来' };
function bodhiFace(h: Humanoid, kind: BodhiKind, bodyMat?: THREE.ShaderMaterial): void {
  const root = h.rig.root; root.updateMatrixWorld(true);
  const ink = wcMaterial({ tint: 0x4a3a2c, noiseScale: 3, dens: [1.6, 1.2, 0.8], mottle: 0.2, grain: 0.2, dry: 0.1, rim: 0, emph: 1 });
  const pearl = wcMaterial({ tint: 0xf4ecd8, noiseScale: 3, dens: [1.2, 0.9, 0.4], mottle: 0.2, grain: 0.2, dry: 0.1, rim: 0.8, emph: 1 });
  const vermil = wcMaterial({ tint: kind === 'fugen' ? 0xd06a62 : 0xc0503c, noiseScale: 3, dens: [1.4, 1.0, 0.5], mottle: 0.3, grain: 0.2, dry: 0.1, rim: 0.3, emph: 1 });
  const face = new THREE.Group();
  /** 弧を、その位置を中心に動かせるよう一つの組にして返す */
  const arc = (r: number, t: number, a: number, m: THREE.Material, x: number, y: number, z: number, down: boolean): THREE.Group => {
    const g = new THREE.TorusGeometry(r, t, 4, 16, a).rotateZ(down ? Math.PI + (Math.PI - a) / 2 : (Math.PI - a) / 2).scale(1, 0.45, 0.5);
    const o = new THREE.Group(); o.position.set(x, y, z); o.add(new THREE.Mesh(g, m)); face.add(o); return o;
  };
  const open = kind === 'monju';
  const lids: THREE.Group[] = [], brows: THREE.Group[] = [];
  for (const sx of [-1, 1]) {
    if (open) {
      const lid = arc(0.02, 0.0035, Math.PI * 0.8, ink, sx * 0.04, 1.846, 0.158, false);   // ひらいた目：上の瞼の弧
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 8, 6).scale(1, 1, 0.4), ink); eye.position.set(0, 0.003, 0); lid.add(eye);
      lids.push(lid);
    } else lids.push(arc(0.022, 0.0035, Math.PI * 0.8, ink, sx * 0.04, 1.85, 0.158, true));   // 伏せた瞼（下向きの弧）
    const b = arc(0.028, 0.0028, Math.PI * 0.7, ink, sx * 0.042, 1.863, 0.163, false); b.userData.sx = sx; brows.push(b);   // 眉
  }
  const urna = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 8), pearl); urna.position.set(0, 1.876, 0.168); face.add(urna);
  const lip = arc(0.014, 0.0035, Math.PI * 0.6, vermil, 0, 1.797, 0.183, true);
  // 口の中：話すときだけ、唇の下にのぞく暗い楕円
  const mouthIn = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 6).scale(1, 0.5, 0.3), ink); mouthIn.position.set(0, 1.791, 0.181); mouthIn.scale.y = 0.01; face.add(mouthIn);
  if (bodyMat) { (bodyMat.uniforms.uFaceEye.value as THREE.Vector4).set(0.04, 1.85 + 0.023, 0.158 + 0.006 - 0.02, 0.02); (bodyMat.uniforms.uFaceBrow.value as THREE.Vector4).set(0, 9, 0, 0.01); }
  const name = BODHI_NAME[kind];
  let LIP_Y = 1.797;
  let blinkIn = 1.5 + Math.random() * 3, blinkT = -1, talkT = 0, mouth = 0, mouthW = 0, smile = 0, stern = 0, surp = 0, sad = 0;
  h.face = (dt: number): void => {
    if (dt > 0.5) return;
    // まばたき：2〜6 秒ごと、0.16 秒で閉じて開く（ときどき二度続ける）
    blinkIn -= dt;
    if (blinkIn <= 0 && blinkT < 0) { blinkT = 0; blinkIn = Math.random() < 0.18 ? 0.35 : 2 + Math.random() * 4; }
    let close = 0;
    if (blinkT >= 0) { blinkT += dt; const u = blinkT / 0.16; close = u < 0.45 ? u / 0.45 : Math.max(0, 1 - (u - 0.45) / 0.55); if (u >= 1) blinkT = -1; }
    const cl = Math.max(close, stern * 0.45, sad * 0.35);   // 悲しみはまぶたを少し伏せる
      // 技の溜めでは目を細めて相手を見据える
    if (bodyMat) (bodyMat.uniforms.uFace.value as THREE.Vector4).set(cl, 0, 0, 0);   // 造形に描かれた目も、墨の瞼と一緒に閉じる
    for (const l of lids) { l.scale.y = open ? 1 - cl * 0.9 : 1 - cl * 0.55; l.position.y = (open ? 1.846 : 1.85) - cl * (open ? 0.004 : 0.003); }
    // 口：自分の名で字幕が出ている間、音節ほどの速さで開け閉め
    const talking = document.body.dataset.speaker === name;
    talkT += dt;
    // 字幕の台本があれば、一音ずつ母音の開きに合わせる（音の変わり目で一度すぼめる）。台本を言い終えたら閉じる
    let want = 0, wantW = 0;
    const sp = (window as unknown as { __speech?: { t0: number; seq: [number, number][] } }).__speech;
    if (talking && sp) {
      let t = (performance.now() - sp.t0) / 1000;
      for (const [v, d] of sp.seq) { if (t < d) { want = v * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, t / d))); wantW = MOUTH_W[v] ?? 0; break; } t -= d; }
    } else if (talking) want = Math.max(0, Math.sin(talkT * 13) * 0.6 + Math.sin(talkT * 7.3) * 0.4);
    mouth += (want - mouth) * (1 - Math.exp(-dt * 22));
    mouthW += (wantW - mouthW) * (1 - Math.exp(-dt * 18));
    mouthIn.scale.set(1 + mouthW * 0.6, 0.01 + mouth, 1); lip.position.y = LIP_Y - mouth * 0.005;
    // 表情：ほほえみ（眉が上がり唇の弧が広がる）／厳しい（眉が寄って下がる）
    smile += ((h.mood === 'smile' ? 1 : 0) - smile) * (1 - Math.exp(-dt * 4));
    stern += ((h.mood === 'stern' ? 1 : 0) - stern) * (1 - Math.exp(-dt * 6));
    surp += ((h.mood === 'surprise' ? 1 : 0) - surp) * (1 - Math.exp(-dt * (h.mood === 'surprise' ? 18 : 5)));
    sad += ((h.mood === 'sad' ? 1 : 0) - sad) * (1 - Math.exp(-dt * 3));
    for (const b of brows) {
      const sx = b.userData.sx as number;
      b.position.set(sx * (0.042 - stern * 0.008), 1.863 + smile * 0.006 - stern * 0.006 + surp * 0.01 + sad * 0.003, 0.163);
      b.rotation.z = sx * (smile * 0.06 - stern * 0.45 - surp * 0.12 + sad * 0.35);   // 悲しみは眉の内側が上がり、眉尻が下がる   // 驚きは眉の外が少し下がった弧になる
    }
    { const so = surp * 0.55; mouthIn.scale.set((1 + mouthW * 0.6) * (1 - surp * 0.35), 0.01 + Math.max(mouth, so), 1); }   // 驚きは口を縦に丸く
    lip.scale.set((1 + smile * 0.5 - stern * 0.25) * (1 + mouthW * 0.4) * (1 - surp * 0.25), (1 + smile * 0.9 - stern * 0.5 - sad * 1.3) * (1 - Math.max(0, mouthW) * 0.3) * (1 + surp * 0.6), 1);   // 悲しみは唇の弧が裏返って口角が下がる
    h.faceState = { close, mouth: Math.max(mouth, surp * 0.55), smile, stern, width: mouthW, surprise: surp };
  };
  // 目・眉・白毫は造形の目の高さへ、唇は造形の口へ合わせる（顔に寄って撮った写真で合わせた）
  const off = (globalThis as { __faceOff?: number[] }).__faceOff ?? [0.023, 0.006, -0.005];
  const upper = new THREE.Group(); upper.position.set(0, off[0], off[1]); face.add(upper);
  for (const o of [...lids, ...brows, urna]) upper.add(o);
  lip.position.y += off[2]; mouthIn.position.y += off[2]; LIP_Y += off[2];
  root.add(face); face.updateMatrixWorld(true); h.rig.b('head').attach(face);
}
/**
 * 大日の装い：菩薩の姿の如来として、五智宝冠（冠の正面に五つの飾り）・瓔珞（胸飾り）・条帛（左肩から斜めにかける布）・腕釧（腕輪）を着ける。
 * 造形の座標（基本姿勢＝T字、正面 +z）で作り、それぞれの骨に付ける
 */
function dainichiAttire(h: Humanoid): void {
  const gold = wcMaterial({ tint: 0xf0c868, noiseScale: 3, dens: [1.6, 1.0, 0.35], mottle: 0.4, grain: 0.3, dry: 0.15, rim: 1.0, emph: 1 });
  const jade = wcMaterial({ tint: 0x5a9a90, noiseScale: 3, dens: [1.5, 1.0, 0.4], mottle: 0.4, grain: 0.3, dry: 0.15, rim: 0.8, emph: 1 });
  const cloth = wcMaterial({ tint: 0x3e5f86, noiseScale: 1.6, bands: [0.4, 0.72], dens: [1.45, 1.0, 0.5], mottle: 0.5, grain: 0.3, dry: 0.15, rim: 0.6, emph: 1, side: THREE.DoubleSide });
  const root = h.rig.root; root.updateMatrixWorld(true);
  const put = (o: THREE.Object3D, bone: Parameters<typeof h.rig.b>[0]): void => { root.add(o); o.updateMatrixWorld(true); h.rig.b(bone).attach(o); };
  // 五智宝冠：額の上の弧に、五つの円い飾り（中央が大きい）と玉
  const crown = new THREE.Group();
  for (let k = -2; k <= 2; k++) {
    const a = k * 0.48, r = 0.118, big = k === 0 ? 1.3 : 1;
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.03 * big, 0.03 * big, 0.008, 16).rotateX(Math.PI / 2), gold);
    disc.position.set(Math.sin(a) * r, 1.995 + (k === 0 ? 0.012 : 0) - Math.abs(k) * 0.006, 0.03 + Math.cos(a) * r); disc.rotation.y = a; crown.add(disc);
    const gem = new THREE.Mesh(new THREE.SphereGeometry(0.011 * big, 8, 6), jade); gem.position.copy(disc.position).add(new THREE.Vector3(Math.sin(a) * 0.006, 0, Math.cos(a) * 0.006)); crown.add(gem);
  }
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.007, 6, 40, Math.PI * 1.2).rotateX(Math.PI / 2).rotateY(-Math.PI * 0.1 + Math.PI / 2 - Math.PI * 0.5), gold);
  band.scale.setScalar(1.15); band.position.set(0, 1.975, 0.03); crown.add(band);
  put(crown, 'head');
  // 瓔珞：首まわりの輪と、胸に下がる飾り
  const neck = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.011, 6, 40).rotateX(Math.PI / 2 - 0.6), gold); ring.position.set(0, 1.585, 0.06); neck.add(ring);
  const drop = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), jade); drop.position.set(0, 1.49, 0.175); neck.add(drop);
  for (const sx of [-1, 1]) { const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.11, 5), gold); ch.position.set(sx * 0.05, 1.53, 0.16); ch.rotation.set(0.5, 0, sx * 0.7); neck.add(ch); }
  put(neck, 'chest');
  // 条帛：左肩から胸を斜めに横切って右の腰へ。平たい帯
  const path = new THREE.CatmullRomCurve3([[0.17, 1.66, -0.06], [0.14, 1.64, 0.08], [0.03, 1.47, 0.155], [-0.08, 1.3, 0.15], [-0.15, 1.16, 0.115]].map(v => new THREE.Vector3(...(v as [number, number, number]))));
  const tube = new THREE.TubeGeometry(path, 24, 0.03, 6, false); tube.scale(1, 1, 1);
  const sash = new THREE.Mesh(tube, cloth); put(sash, 'chest');
  // 腕釧：二の腕の金の輪
  for (const [sx, b] of [[1, 'armL'], [-1, 'armR']] as const) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.01, 6, 24).rotateY(Math.PI / 2), gold); t.position.set(sx * 0.36, 1.63, 0.01); put(t, b);
  }
}
/** 揺れやすさ（頂点色のα）を高さで付ける：yTop より上は 0、yBot で 1。色は白（材質の色をそのまま使う） */
function loose(g: THREE.BufferGeometry, yTop: number, yBot: number, max = 1): THREE.BufferGeometry {
  const p = g.getAttribute('position'), c = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) { const k = Math.min(1, Math.max(0, (yTop - p.getY(i)) / (yTop - yBot))); c.set([1, 1, 1, Math.sqrt(k) * max], i * 4); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 4));
  return g;
}
/**
 * 阿弥陀の衲衣（のうえ）：両肩を覆って胸から腰までを包む衣（通肩）と、二の腕・前腕の袖。
 * 造形の体の幅と厚みを測った値に少し余裕を足した楕円の輪を重ねて作り、胸・腕の骨に付ける
 */
function amidaRobe(h: Humanoid): void {
  const robe = wcMaterial({ tint: 0xb4643e, vertexColors: true, sway: 1, wind: 0.1, noiseScale: 1.4, bands: [0.38, 0.7], dens: [1.45, 1.0, 0.5], mottle: 0.38, grain: 0.35, dry: 0.2, line: 0.9, rim: 0.6, emph: 1, side: THREE.DoubleSide }) as THREE.ShaderMaterial;
  h.mats.push(robe);   // 裾と袂を、体の揺れもの（ばね）に乗せる
  const root = h.rig.root; root.updateMatrixWorld(true);
  const put = (o: THREE.Object3D, bone: Parameters<typeof h.rig.b>[0]): void => { root.add(o); o.updateMatrixWorld(true); h.rig.b(bone).attach(o); };
  // 胴：[高さ, 横の半幅, 前, 後ろ]（体の寸法 + 余裕 0.03）。首まわりは丸く、裾は腰の下まで
  const prof: [number, number, number, number][] = [[1.7, 0.11, 0.1, -0.08], [1.67, 0.19, 0.15, -0.12], [1.635, 0.25, 0.16, -0.135], [1.58, 0.28, 0.18, -0.145], [1.5, 0.285, 0.21, -0.155], [1.4, 0.275, 0.22, -0.14], [1.3, 0.235, 0.215, -0.125], [1.2, 0.225, 0.225, -0.13], [1.1, 0.255, 0.225, -0.165], [0.95, 0.28, 0.24, -0.185], [0.8, 0.3, 0.26, -0.2]];
  // 輪の段を細かく補間し（襞を彫れるように）、通肩の衲衣らしい襞を付ける：
  // 胸から腹へ、両肩から垂れ下がる同心の U 字の襞（下ほど深く間隔も広い）と、裾の縦の波。襞の谷は色も少し沈める
  const rows: [number, number, number, number][] = [];
  for (let r = 0; r < prof.length - 1; r++) for (let k = 0; k < 4; k++) { const t = k / 4, A = prof[r], B = prof[r + 1]; rows.push(A.map((v, j) => v + (B[j] - v) * t) as [number, number, number, number]); }
  rows.push(prof[prof.length - 1]);
  const N = 56, pos: number[] = [], col: number[] = [], idx: number[] = [];
  rows.forEach(([y, rx, zf, zb], r) => {
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a), z = sn > 0 ? zf * sn : -zb * sn;
      const x = c * rx, front = Math.max(0, sn);
      // U 字の襞：中心ほど低く垂れる弧。肩の近く（上）は浅く、腹へ下るほど深い
      const drop = 1.58 - y - 3.2 * x * x, depth = Math.min(1, Math.max(0, (1.6 - y) / 0.5));
      const u = Math.sin(drop * 44) * 0.016 * depth * front * front;
      const hem = (y < 1.05 ? (1.05 - y) / 0.25 : 0) * 0.012 * Math.sin(a * 11 + 0.5);
      const f = u + hem;
      pos.push(c * (rx + Math.abs(c) * f), y, 0.035 + z + (sn > 0 ? f * sn : 0));
      const shade = 1 + 0.1 * Math.max(0, Math.sin(drop * 44 + 0.9)) * depth * front - 0.32 * Math.pow(Math.max(0, -Math.sin(drop * 44 + 0.9)), 2) * depth * front - (hem < 0 ? 0.12 * -hem / 0.012 : 0);
      col.push(shade, shade * 0.98, shade * 0.97);
      if (r > 0 && i < N) { const p0 = (r - 1) * (N + 1) + i, p1 = p0 + N + 1; idx.push(p0, p1, p0 + 1, p0 + 1, p1, p1 + 1); }
    }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); loose(g, 1.25, 0.8);
  { const ca = g.getAttribute('color') as THREE.BufferAttribute; for (let i = 0; i < ca.count; i++) ca.setXYZ(i, col[i * 3], col[i * 3 + 1], col[i * 3 + 2]); }
  put(new THREE.Mesh(g, robe), 'chest');
  // 袖：二の腕は細く、前腕は手首へ向けて広がり、下へ垂れる（袂）
  for (const sx of [1, -1] as const) {
    const up = new THREE.CylinderGeometry(0.08, 0.095, 0.4, 20, 1, true).rotateZ(Math.PI / 2); up.scale(1, 1.05, 1.1); up.translate(sx * 0.39, 1.603, -0.04); loose(up, 9, 8, 0);
    put(new THREE.Mesh(up, robe), sx > 0 ? 'armL' : 'armR');
    const lo = new THREE.CylinderGeometry(sx > 0 ? 0.13 : 0.09, sx > 0 ? 0.09 : 0.13, 0.26, 20, 1, true).rotateZ(Math.PI / 2); lo.scale(1, 1.35, 1.05); lo.translate(sx * 0.71, 1.585, -0.045); loose(lo, 1.6, 1.45, 0.6);
    put(new THREE.Mesh(lo, robe), sx > 0 ? 'foreL' : 'foreR');
  }
}
/**
 * 菩薩の天衣（てんね）：両肩にかけて体の前で U 字に垂れる薄い布と、肩の後ろから足もとへ流れ落ちる二本の端。
 * 曲線にそって平たい帯を作り（幅は端ほど細く）、胸の骨に付ける
 */
function ribbon(points: [number, number, number][], width: number, cz = 0.035): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const n = 48, pos: number[] = [], idx: number[] = [], t = new THREE.Vector3(), out = new THREE.Vector3(), w = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    const u = i / n, p = curve.getPointAt(u); curve.getTangentAt(u, t);
    out.set(p.x, 0, p.z - cz).normalize();          // 体の外向き
    w.crossVectors(t, out).normalize().multiplyScalar(width * (0.65 + 0.35 * Math.sin(Math.PI * u)) / 2);
    pos.push(p.x - w.x, p.y - w.y, p.z - w.z, p.x + w.x, p.y + w.y, p.z + w.z);
    if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return loose(g, 1.55, 0.35);
}
function bodhiTenne(h: Humanoid, tint: number): void {
  const mat = wcMaterial({ tint, vertexColors: true, sway: 1.2, wind: 0.16, noiseScale: 1.6, bands: [0.4, 0.74], dens: [1.3, 0.95, 0.5], mottle: 0.5, grain: 0.3, dry: 0.2, line: 0.7, rim: 0.7, emph: 1, side: THREE.DoubleSide }) as THREE.ShaderMaterial;
  h.mats.push(mat);   // 天衣も揺れもの（動くと遅れて付いてくる、風にそよぐ）
  const root = h.rig.root; root.updateMatrixWorld(true);
  const put = (o: THREE.Object3D): void => { root.add(o); o.updateMatrixWorld(true); h.rig.b('chest').attach(o); };
  // 前の U 字：左肩 → 胸の脇 → 膝の上で体の前を横切る → 右肩
  put(new THREE.Mesh(ribbon([[0.19, 1.67, -0.05], [0.27, 1.56, 0.1], [0.29, 1.28, 0.22], [0.22, 0.98, 0.28], [0, 0.84, 0.3], [-0.22, 0.98, 0.28], [-0.29, 1.28, 0.22], [-0.27, 1.56, 0.1], [-0.19, 1.67, -0.05]], 0.11), mat));
  // 肩の後ろから、腕の外を通って足もとへ流れ落ちる端
  for (const sx of [1, -1]) put(new THREE.Mesh(ribbon([[sx * 0.19, 1.67, -0.07], [sx * 0.32, 1.52, -0.12], [sx * 0.4, 1.15, -0.1], [sx * 0.44, 0.7, -0.05], [sx * 0.47, 0.3, 0.02]], 0.09), mat));
}
/** 造形を金の身色に染め直す（色の濃淡と衣の差は残す）。遠景用の軽い造形も同じ色を使う */
function goldBody(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = src.clone(), c = g.getAttribute('color') as THREE.BufferAttribute, a = c.array as Uint8Array;
  const out = new Uint8Array(a.length);
  // 色ごとに塗り分ける：肌は金の身色、弥勒の薄紫の裳は大日の深い青緑、赤い帯は条帛と同じ藍。髪・冠・縁取りはそのまま
  const near = (i: number, c: number[]): boolean => Math.abs(a[i] - c[0]) + Math.abs(a[i + 1] - c[1]) + Math.abs(a[i + 2] - c[2]) < 24;
  const recolor: [number[], number[]][] = [[[133, 128, 158], [52, 112, 106]], [[199, 102, 77], [62, 95, 134]]];
  for (let i = 0; i < a.length; i += 4) {
    out[i + 3] = a[i + 3];
    const rc = recolor.find(([from]) => near(i, from));
    if (rc) { for (let j = 0; j < 3; j++) out[i + j] = rc[1][j]; continue; }
    const skin = a[i] > 180 && a[i + 1] > 140 && a[i] - a[i + 2] > 60 && a[i + 1] - a[i + 2] > 30;
    const l = (a[i] * 0.3 + a[i + 1] * 0.55 + a[i + 2] * 0.15) / 255, k = skin ? 0.62 : 0.2;
    const gold = [0.93 * (0.55 + l * 0.6), 0.74 * (0.55 + l * 0.6), 0.38 * (0.55 + l * 0.6)];
    for (let j = 0; j < 3; j++) out[i + j] = Math.min(255, Math.round(a[i + j] * (1 - k) + gold[j] * 255 * k));
  }
  const col = new THREE.BufferAttribute(out, 4, true);
  g.setAttribute('color', col);
  // 如来の体つき：胸を厚く、肩を丸く広く（獅子のような上半身）、腰は細いまま。腕（胴の幅より外）は動かさない
  const ps = g.getAttribute('position') as THREE.BufferAttribute, pa = new Float32Array(ps.array as Float32Array);
  const sm = (a: number, b: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < ps.count; i++) {
    const x = pa[i * 3], y = pa[i * 3 + 1], z = pa[i * 3 + 2];
    const w = sm(1.25, 1.45, y) * (1 - sm(1.66, 1.74, y)) * (1 - sm(0.24, 0.34, Math.abs(x)));
    pa[i * 3] = x * (1 + 0.06 * w); pa[i * 3 + 2] = 0.03 + (z - 0.03) * (1 + 0.07 * w);
    // 満月相：頬から顎を横にふくらませ、顎先を少し丸める（首より上・顔の前半分だけ）
    const f = sm(1.71, 1.76, y) * (1 - sm(1.86, 1.9, y)) * sm(0.0, 0.08, z) * (1 - sm(0.12, 0.16, Math.abs(x)));
    if (f > 0) { pa[i * 3] *= 1 + 0.1 * f; if (y < 1.78) pa[i * 3 + 1] += 0.008 * f; }
  }
  g.setAttribute('position', new THREE.BufferAttribute(pa, 3));
  g.userData = { ...src.userData };
  const lo = src.userData.lod as THREE.BufferGeometry | undefined;
  if (lo) { const l2 = lo.clone(); l2.setAttribute('color', col); for (const k of ['position', 'normal', 'skinIndex', 'skinWeight']) l2.setAttribute(k, g.getAttribute(k)); l2.userData = g.userData; g.userData.lod = l2; }
  return g;
}
/**
 * 裳の下の脚：造形の裳は左右の脚に分かれて付いているので、歩いたり踏み込んだりすると合わせ目が開いて脚の肌がのぞく。
 * 裳に隠れる高さ（足首より上・腰帯より下）の肌の頂点を、裳と同じ色に塗っておき、開いても裳の色が見えるだけにする
 */
function clothLegs(g: THREE.BufferGeometry): void {
  const c = g.getAttribute('color') as THREE.BufferAttribute, a = c.array as Uint8Array, p = g.getAttribute('position');
  const count = new Map<string, number>();
  for (let i = 0; i < a.length; i += 4) { const y = p.getY(i / 4); if (y > 0.3 && y < 1.1) { const k = a[i] + ',' + a[i + 1] + ',' + a[i + 2]; count.set(k, (count.get(k) ?? 0) + 1); } }
  // 裳の色：その高さで最も多い、肌でない色
  const isSkin = (r: number, gg: number, b: number): boolean => Math.abs(r - 219) + Math.abs(gg - 178) + Math.abs(b - 133) < 20;
  const skirt = [...count.entries()].filter(([k]) => !isSkin(...(k.split(',').map(Number) as [number, number, number]))).sort((x, y) => y[1] - x[1])[0]?.[0].split(',').map(Number);
  if (!skirt) return;
  const legs: number[] = [];
  for (let i = 0; i < a.length; i += 4) {
    const y = p.getY(i / 4);
    if (y > 0.3 && y < 1.1 && isSkin(a[i], a[i + 1], a[i + 2])) { a[i] = skirt[0]; a[i + 1] = skirt[1]; a[i + 2] = skirt[2]; legs.push(i / 4); }
  }
  c.needsUpdate = true;
  g.userData.clothedLegs = new Set(legs);   // 裳の色に塗った脚（坐り姿の造形で、裳と分けて扱う）
}
/**
 * 弥勒の半跏の座り姿用の造形（裳懸座）：右足を左膝にのせると、脚の骨について動く裳が板や塊になってしまう。
 * 坐るときだけ、裳を腰の骨に付け替え、腰掛けの上から床へ裾を広げて垂らす形（裳懸座）に縮めて置き直した造形に差し替える。
 * 脚は骨のとおりに組まれ、裳に隠れる高さの脚は裳の色なので、布に包まれた脚として見え、組んだ右足だけが左膝の上にのぞく
 */
function hankaGeo(src: THREE.BufferGeometry, seatY: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const p = src.getAttribute('position') as THREE.BufferAttribute, c = src.getAttribute('color') as THREE.BufferAttribute, a = c.array as Uint8Array;
  const pa = new Float32Array(p.array as Float32Array), si = new Uint16Array((src.getAttribute('skinIndex') as THREE.BufferAttribute).array as ArrayLike<number>);
  const swA = src.getAttribute('skinWeight') as THREE.BufferAttribute, sw = new Float32Array(swA.count * 4);
  for (let i = 0; i < swA.count; i++) for (let j = 0; j < 4; j++) sw[i * 4 + j] = swA.getComponent(i, j);
  const hipY = 1.06, drop = hipY - seatY, hem = 0.1, k = (seatY - 0.12) / (hipY - hem);
  const skin = (i: number): boolean => Math.abs(a[i * 4] - 219) + Math.abs(a[i * 4 + 1] - 178) + Math.abs(a[i * 4 + 2] - 133) < 20;
  const legs = (src.userData.clothedLegs as Set<number> | undefined) ?? new Set<number>();
  const sm = (e0: number, e1: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < p.count; i++) {
    const x = pa[i * 3], y = pa[i * 3 + 1], z = pa[i * 3 + 2];
    if (y > 1.08 || skin(i) || legs.has(i) || Math.abs(x) > 0.36) continue;   // 脚（裳の色に塗った所も）は骨のまま
    const t = sm(1.02, 0.9, y);                    // 腰帯のすぐ下は脚との境をなだらかに
    const u = Math.min(1, Math.max(0, (hipY - y) / (hipY - hem)));   // 腰 0 → 裾 1
    // 腰から腰掛けの縁（半径 0.47）まで布が横に広がって座面を覆い、縁から下は縦の襞をつけて落ちる。裾は波打つ
    const cz = -0.06, dx = x, dz = z - cz, r0 = Math.hypot(dx, dz) || 1e-4, ang = Math.atan2(dz, dx);
    const over = sm(0.0, 0.32, u), fall = sm(0.3, 1.0, u);
    const R = r0 + (0.47 - r0) * over + 0.035 * fall + (0.012 + 0.022 * fall) * Math.sin(ang * 13) * over;
    const ys = seatY + (y - hipY) * k + drop - over * 0.05 + 0.035 * u * u * Math.sin(ang * 6 + 0.7);
    const nx = dx / r0 * R, nz = cz + dz / r0 * R;
    pa[i * 3] = x + (nx - x) * t; pa[i * 3 + 2] = z + (nz - z) * t; pa[i * 3 + 1] = y + (ys - y) * t;
    for (let j = 0; j < 4; j++) sw[i * 4 + j] *= 1 - t;
    let m = 0; for (let j = 1; j < 4; j++) if (sw[i * 4 + j] < sw[i * 4 + m]) m = j;
    si[i * 4 + m] = 0; sw[i * 4 + m] += t;          // 骨 0 = 腰
  }
  g.setAttribute('position', new THREE.BufferAttribute(pa, 3));
  g.setAttribute('normal', src.getAttribute('normal'));
  g.setAttribute('color', c);
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setIndex(src.getIndex()); g.computeBoundingSphere();
  return g;
}
export type Bodhi = Humanoid & { kind: BodhiKind; propR?: THREE.Object3D; propL?: THREE.Object3D; aimProps(stand: Pose): void; seatBody?(on: boolean): void };
export async function createBodhi(kind: BodhiKind): Promise<Bodhi> {
  // 大日：宝冠をいただく菩薩の姿の如来。弥勒の造形（高い宝冠）を、金の身色に染め直して使う
  const raw = await loadMesh(kind === 'dainichi' ? 'miroku-bl' : kind + '-bl');
  if (kind !== 'amida') clothLegs(raw);
  const body = kind === 'dainichi' ? goldBody(raw) : raw;
  const J = (body.userData.joints as Joints | undefined) ?? NIO_J;
  const h = new Humanoid(J, BODHI_SCALE) as Bodhi;
  h.persona(kind === 'monju' ? 0.55 : kind === 'fugen' ? 0.72 : 0.62, kind === 'fugen' ? 0.85 : 0.7, kind === 'monju' ? 0.8 : 0.5, kind === 'monju' ? 1.2 : 1.7, kind === 'monju' ? 1.3 : kind === 'fugen' ? 0.7 : 0.9); h.walkStyle(0.006, kind === 'monju' ? 0.05 : 0.035, 0.015, kind === 'monju' ? 0.07 : 0.04).voice(0.14, kind === 'monju' ? 1.1 : 1.0, false);   // 菩薩・如来：ほとんど上下せず、静かに   // 菩薩・如来：浅く静かな息。文殊は智慧の仏として、よく周りを観る
  h.kind = kind;
  const bodyMat = wcMaterial({ vertexColors: true, noiseScale: 0.7, lightLow: 0.6, bands: [0.36, 0.66], soft: 0.08, dens: [1.4, 1.0, 0.5], mottle: 0.25, grain: 0.1, dry: 0.06, rim: 0.85, sway: 1, wind: 0.14, emph: 1 });
  const bodyMesh = h.add(body, bodyMat);
  if (kind === 'miroku') {
    const sat = h.rig.add(hankaGeo(body, MIROKU_SEAT.seatY), bodyMat); sat.visible = false;
    h.seatBody = (on: boolean): void => { sat.visible = on; bodyMesh.visible = !on; };
  }
  const p = bodhiProps(kind);
  if (p.r) { h.propR = p.r; h.rig.b('handR').add(p.r); }
  if (p.l) { h.propL = p.l; h.rig.b('handL').add(p.l); }
  h.stride = 0.45; h.stepTime = 0.42; h.wide = 0.32; h.hipDrop = 0.03;
  const want = { r: new THREE.Euler(-0.2, 0, 0.05), l: new THREE.Euler(0, 0, kind === 'monju' ? Math.PI / 2 : 0) };
  h.aimProps = (stand: Pose): void => {
    h.target = stand; h.update(3); h.root.updateMatrixWorld(true);
    const rq = h.root.getWorldQuaternion(new THREE.Quaternion());
    for (const [k, o, b] of [['r', h.propR, 'handR'], ['l', h.propL, 'handL']] as const) {
      if (!o) continue;
      const hq = h.rig.b(b).getWorldQuaternion(new THREE.Quaternion());
      o.quaternion.copy(hq.invert().multiply(rq).multiply(new THREE.Quaternion().setFromEuler(want[k])));
    }
    if (halo) {
      // 光背：頭の後ろに立てた金の輪。胸の骨に付け、頭の向きには追従させない
      const hp = h.rig.b('head').getWorldPosition(new THREE.Vector3()), back = new THREE.Vector3(0, 0, -1).applyQuaternion(rq);
      halo.removeFromParent(); halo.position.copy(hp).addScaledVector(back, 0.18 * BODHI_SCALE).add(new THREE.Vector3(0, 0.06 * BODHI_SCALE, 0)); halo.quaternion.copy(rq); halo.scale.setScalar(BODHI_SCALE); halo.updateMatrixWorld(true);
      h.rig.b('chest').attach(halo);
    }
  };
  let halo: THREE.Group | null = null;
  if (kind === 'dainichi') dainichiAttire(h);
  bodhiFace(h, kind, bodyMat);
  if (kind === 'amida') amidaRobe(h);
  if (kind === 'monju' || kind === 'fugen' || kind === 'miroku') bodhiTenne(h, kind === 'monju' ? 0xa8c8d8 : kind === 'fugen' ? 0xe8c8d0 : 0xc0d8b8);
  if (kind === 'dainichi') {
    // 大日の光背：頭光（二重の輪）と、全身を包む大きな身光（舟形ではなく円）。光の筋は 32 本
    halo = new THREE.Group();
    const gold = wcMaterial({ tint: 0xe8c060, noiseScale: 3, dens: [1.5, 1.0, 0.35], mottle: 0.4, grain: 0.3, dry: 0.15, rim: 1.0, emph: 1, side: THREE.DoubleSide });
    halo.add(new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.013, 6, 48), gold), new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.01, 6, 64), gold));
    const body = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.016, 6, 80), gold); body.position.y = -0.42; halo.add(body);
    for (let k = 0; k < 32; k++) { const a = (k / 32) * Math.PI * 2, ray = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.13, 0.006), gold); ray.position.set(Math.cos(a) * 0.29, Math.sin(a) * 0.29, 0); ray.rotation.z = a - Math.PI / 2; halo.add(ray); }
    h.rig.b('chest').add(halo);
  }
  if (kind === 'amida') {
    halo = new THREE.Group();
    const gold = wcMaterial({ tint: 0xe0b450, noiseScale: 3, dens: [1.5, 1.0, 0.35], mottle: 0.4, grain: 0.3, dry: 0.15, rim: 1.0, emph: 1, side: THREE.DoubleSide });
    halo.add(new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.012, 6, 48), gold), new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.014, 6, 64), gold));
    for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2, ray = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.2, 0.006), gold); ray.position.set(Math.cos(a) * 0.31, Math.sin(a) * 0.31, 0); ray.rotation.z = a - Math.PI / 2; halo.add(ray); }
    h.rig.b('chest').add(halo);
  }
  return h;
}
/**
 * 菩薩・如来の打ち込みの腕。仁王・四天王の武器の振りではなく、それぞれの持物と印から始まる所作にする。
 * - 文殊：智慧の剣を振りかぶって斬りおろす（四天王の剣と同じ骨の動き）
 * - 普賢・弥勒・阿弥陀の「手のひら」：手首を返して手のひらを前に向け、胸の前からまっすぐ押し出す（突きではなく、押し出す）
 *   弥勒は頬の指先から、阿弥陀は来迎印の右手から始まる
 * - 普賢の払い：左手の蓮華を外から内へ大きく払う／弥勒・阿弥陀の払い：右手を頬・胸から外へ大きく開いて払う
 */
export const BODHI_ARM = (kind: BodhiKind, move: string, w: number, s: number, stand: Pose): Pose => {
  if (move === 'stomp') return {};
  if (kind === 'monju') return TENNO_ARM('jikoku', move, w, s);
  const L = (a: readonly number[] | undefined, b: number[], c: number[]): [number, number, number] => { const a0 = a ?? [0, 0, 0]; return [0, 1, 2].map(i => a0[i] + (b[i] - a0[i]) * w + (c[i] - b[i]) * s) as [number, number, number]; };
  if (move === 'palm') return {
    armR: L(stand.armR, [0.25, -0.2, 0.85], [-0.4, 1.3, 0.05]), foreR: L(stand.foreR, [0, 2.2, 0], [0, 0.15, 0]), handR: L(stand.handR, [0, 0, -0.7], [0, 0, -1.15]),
  };
  if (move === 'sweep' && kind === 'fugen') return {
    armL: L(stand.armL, [0.1, 0.9, -0.25], [0.1, -1.4, -0.3]), foreL: L(stand.foreL, [0, -0.5, 0], [0, -0.15, 0]), handL: L(stand.handL, [0, 0, -0.6], [0, 0, -0.9]),
  };
  if (move === 'sweep') return {
    armR: L(stand.armR, [-0.2, 1.2, 0.35], [0.1, -1.0, 0.3]), foreR: L(stand.foreR, [0, 1.8, 0], [0, 0.2, 0]), handR: L(stand.handR, [0, 0, -0.5], [0, 0, -1.0]),
  };
  return {};
};
/** 弥勒の半跏：円い腰掛け（裳懸座）に腰かけ、左足を下ろし、右足首を左膝に乗せる。seat に渡す値と、腰掛けの造形 */
export const MIROKU_SEAT = { seatY: 0.62, legs: { thighL: [-1.5, 0, 0.1], shinL: [1.5, 0, 0], footL: [0, 0, 0], thighR: [-0.6, -2.1, 1.2], shinR: [1.95, 0, 0], footR: [0, 0, 0] } } as NonNullable<Humanoid['seat']>;
export function mirokuStool(): THREE.Group {
  const g = new THREE.Group();
  const wood = wcMaterial({ tint: 0x6a5240, noiseScale: 2, dens: [1.5, 1.0, 0.45], mottle: 0.7, grain: 0.5, dry: 0.3, line: 0.9, rim: 0.4 });
  const cloth = wcMaterial({ tint: 0xb8a8c8, noiseScale: 1.6, bands: [0.4, 0.72], dens: [1.4, 1.0, 0.5], mottle: 0.5, grain: 0.3, dry: 0.15, line: 0.8, rim: 0.5 });
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 0.14, 28), cloth); seat.position.y = 0.47; g.add(seat);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.44, 0.4, 28), wood); drum.position.y = 0.2; g.add(drum);
  // 裳が腰掛けに垂れかかる（裳懸座）：前に垂れる布
  const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.47, 0.3, 28, 1, true, -1.1, 2.2), cloth); drape.position.y = 0.33; g.add(drape);
  g.scale.setScalar(BODHI_SCALE);
  return g;
}
/** 大日の結跏趺坐：両足を組んで蓮台に坐る。腰の高さは低く、膝は左右へ開く */
export const DAINICHI_SEAT = { seatY: 0.42, legs: { thighL: [-1.45, 0, 0.7], shinL: [2.5, 0, 0], footL: [0, 0, 0], thighR: [-1.45, 0, -0.7], shinR: [2.5, 0, 0], footR: [0, 0, 0] } } as NonNullable<Humanoid['seat']>;
/** 蓮台：反り返った花弁を二重に重ねた蓮華座。上面は造形の座標で y≈0.35 */
export function lotusSeat(): THREE.Group {
  const g = new THREE.Group();
  const petal = wcMaterial({ tint: 0xf0d8c0, noiseScale: 1.6, bands: [0.42, 0.76], dens: [1.3, 0.95, 0.5], mottle: 0.5, grain: 0.3, dry: 0.2, line: 0.8, rim: 0.7, emph: 1, side: THREE.DoubleSide });
  const gold = wcMaterial({ tint: 0xe0b860, noiseScale: 2, dens: [1.5, 1.0, 0.4], mottle: 0.5, grain: 0.3, dry: 0.2, line: 0.8, rim: 0.8, emph: 1 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.08, 32), gold); base.position.y = 0.04; g.add(base);
  for (let ring = 0; ring < 2; ring++) for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2 + ring * 0.26, p = new THREE.Mesh(new THREE.SphereGeometry(0.16 - ring * 0.03, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(0.75, 1.3, 0.3), petal);
    p.rotation.set(0.9 - ring * 0.35, -a + Math.PI / 2, 0, 'YXZ'); p.position.set(Math.cos(a) * (0.36 - ring * 0.1), 0.08 + ring * 0.06, Math.sin(a) * (0.36 - ring * 0.1)); g.add(p);
  }
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.06, 32), gold); top.position.y = 0.19; g.add(top);
  g.scale.set(1.6 * BODHI_SCALE, 1.6 * BODHI_SCALE, 1.6 * BODHI_SCALE);   // 膝を組んだ幅より大きく、花弁が膝の外にのぞく（上面 y≈0.35）
  return g;
}
/** 弥勒の思惟の手：右の指先をそっと頬に寄せ、左手は下ろして膝の上のように前へ。首をわずかに傾ける */
export const MIROKU_THINK = (s: number): Pose => {
  const b = Math.sin(s * 0.6);
  return { head: [0.24 + b * 0.02, 0.12, -0.22], chest: [0.04, 0, 0], armR: [-0.9, 0.75, 0.85], foreR: [0, 2.5, 0], handR: [0.4, 0, 0.6], armL: [-0.35, -0.2, -1.25], foreL: [0, -0.7, 0], handL: [0, 0, 0] };
};
/** 文殊は剣を立てて経巻を胸に、普賢は蓮華を胸の前に、右手は施無畏（手のひらを前に） */
export const BODHI_STAND = (kind: BodhiKind, s: number): Pose => {
  const b = Math.sin(s * 0.9);
  const base: Pose = { spine: [b * 0.01, 0, 0], chest: [-0.03 - b * 0.016, 0, 0], head: [0.12, 0, 0],
    armR: [0.1, 0.35, 1.05], foreR: [0, 1.35, 0], handR: [0, 0, 0], armL: [0.2, -0.6, -1.0], foreL: [0, -1.6, 0], handL: [0, 0, 0] };
  if (kind === 'miroku') Object.assign(base, MIROKU_THINK(s));
  // 阿弥陀の来迎印：右手を胸の高さに上げて手のひらを前へ、左手は下げて手のひらを前へ
  if (kind === 'amida') Object.assign(base, { head: [0.16, 0, 0], armR: [-0.3, 0.45, 1.0], foreR: [0, 1.9, 0], handR: [0, 0, -0.3], armL: [0.05, -0.25, -1.2], foreL: [0, -0.5, 0], handL: [0, 0, 0.2] });
  // 大日の智拳印：両手を胸の前に上げ、左の人差し指を右の拳で包む（本作では両手を胸の前で上下に重ねる形で表す）
  if (kind === 'dainichi') Object.assign(base, { head: [0.1, 0, 0], armR: [-0.15, 0.6, 0.95], foreR: [0, 2.0, 0], handR: [0, 0, -0.2], armL: [-0.05, -0.65, -1.0], foreL: [0, -1.9, 0], handL: [0, 0, 0.2] });
  if (kind === 'fugen') Object.assign(base, { armR: [0.1, 0.5, 1.1], foreR: [0, 1.2, 0], handR: [0, 0, -0.4], armL: [0.2, -0.55, -1.05], foreL: [0, -1.5, 0] });
  return base;
};
