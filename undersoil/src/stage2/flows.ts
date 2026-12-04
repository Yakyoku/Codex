// ステージ2：スキャン中だけ見える「養分の流れ」（スーツの画面の表示。本物の養分に色はない）。
// 事実の骨組み（GDD 10.2）：シュードモナスなどの細菌はグルコン酸でリンを溶かす → リン酸が水に出る。
// スーツの画面の表示なので、粒の向こうの流れも透けて見える（depthTest なし）。
// アメーバと線虫が細菌を食べると、余った窒素がアンモニウムとして水に出る。どちらも根毛が吸う。
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';

export interface Flows { mesh: THREE.InstancedMesh; update(dt: number): void; set(on: boolean): void; readonly level: number; /** 流れの出どころの中心（カメラを向けるため） */ center(): THREE.Vector3 | null; counts: { phosphate: number; ammonium: number } }

export const FLOW_COLORS = { phosphate: new THREE.Color(1.0, 0.68, 0.25), ammonium: new THREE.Color(0.35, 0.95, 0.75) };

type Src = { p: THREE.Vector3; kind: 'phosphate' | 'ammonium' };

export function buildFlows(opts: {
  /** 根毛 [根元 x,y,z, 向き x,y,z, 長さ] */ hairs: number[][];
  /** リン酸の出どころ（細菌の集まり。動きは小さいので最初の位置） */ phosphate: THREE.Vector3[];
  /** アンモニウムの出どころ（アメーバ・線虫。毎秒とり直す） */ ammonium: () => THREE.Vector3[];
  count: number;
}): Flows {
  const tips = opts.hairs.map((h) => { const t = 0.35 + 0.6 * ((h[0] * 7.13 + h[2] * 3.7) % 1 + 1) % 1; return new THREE.Vector3(h[0] + h[3] * h[6] * t, h[1] + h[4] * h[6] * t, h[2] + h[5] * h[6] * t); });
  const nearest = (p: THREE.Vector3, k: number) => tips.map((t, i) => ({ i, d: t.distanceToSquared(p) })).sort((a, b) => a.d - b.d).slice(0, k).map((x) => tips[x.i]);
  const N = opts.count;
  const geo = new THREE.SphereGeometry(1.1, 8, 6);
  const op = uniform(0);
  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
  mat.opacityNode = op;
  const mesh = new THREE.InstancedMesh(geo, mat, N); mesh.name = 'nutrientFlows'; mesh.frustumCulled = false; mesh.renderOrder = 8; mesh.visible = false;
  const pa: { a: THREE.Vector3; b: THREE.Vector3; c: THREE.Vector3; t: number; sp: number; kind: Src['kind'] }[] = [];
  let srcs: Src[] = [], ammT = 1e9;
  const refresh = () => {
    srcs = [...opts.phosphate.map((p) => ({ p, kind: 'phosphate' as const })), ...opts.ammonium().map((p) => ({ p: p.clone(), kind: 'ammonium' as const }))];
  };
  const spawn = (i: number, t0: number) => {
    if (!srcs.length) return;
    const s = srcs[(i * 7 + Math.floor(Math.random() * srcs.length)) % srcs.length];
    const ends = nearest(s.p, 4); const b = (ends[Math.floor(Math.random() * ends.length)] ?? s.p).clone();
    const a = s.p.clone().add(new THREE.Vector3().randomDirection().multiplyScalar(1.2));
    const c = a.clone().lerp(b, 0.5).add(new THREE.Vector3().randomDirection().multiplyScalar(a.distanceTo(b) * 0.25));
    const sp = 1 / Math.max(2.5, a.distanceTo(b) / 6);
    pa[i] = { a, b, c, t: t0, sp, kind: s.kind };
    mesh.setColorAt(i, FLOW_COLORS[s.kind]);
  };
  const m4 = new THREE.Matrix4(), q = new THREE.Vector3(), one = new THREE.Quaternion();
  let level = 0, want = 0;
  return {
    mesh, get level() { return level; },
    center() { if (!srcs.length) refresh(); if (!srcs.length) return null; const c = new THREE.Vector3(); for (const x of srcs) c.add(x.p); return c.divideScalar(srcs.length); },
    get counts() { let p = 0, a = 0; for (const x of pa) if (x) { if (x.kind === 'phosphate') p++; else a++; } return { phosphate: p, ammonium: a }; },
    set(on) { want = on ? 1 : 0; if (on && !pa.length) { refresh(); ammT = 0; for (let i = 0; i < N; i++) spawn(i, Math.random()); if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; } },
    update(dt) {
      level += Math.sign(want - level) * Math.min(Math.abs(want - level), dt * 1.5);
      op.value = level * 0.9; mesh.visible = level > 0.001;
      if (!mesh.visible || !pa.length) return;
      ammT += dt; if (ammT > 1) { ammT = 0; refresh(); }
      let recolor = false;
      for (let i = 0; i < N; i++) {
        const f = pa[i]; if (!f) continue;
        f.t += dt * f.sp; if (f.t >= 1) { spawn(i, 0); recolor = true; continue; }
        const u = f.t, w = 1 - u;
        q.set(0, 0, 0).addScaledVector(f.a, w * w).addScaledVector(f.c, 2 * w * u).addScaledVector(f.b, u * u);
        const s = Math.sin(Math.PI * u) * 0.8 + 0.2;
        mesh.setMatrixAt(i, m4.compose(q, one, new THREE.Vector3(s, s, s)));
      }
      mesh.instanceMatrix.needsUpdate = true; if (recolor && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
  };
}
