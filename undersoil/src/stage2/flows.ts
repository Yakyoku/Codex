// ステージ2：スキャン中だけ見える「養分の流れ」（スーツの画面の表示。本物の養分に色はない）。
// 事実の骨組み（GDD 10.2）：シュードモナスなどの細菌はグルコン酸でリンを溶かす → リン酸が水に出る。
// スーツの画面の表示なので、粒の向こうの流れも透けて見える（depthTest なし）。
// アメーバと線虫が細菌を食べると、余った窒素がアンモニウムとして水に出る。どちらも根毛が吸う。
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';

export interface Flows { mesh: THREE.InstancedMesh; group: THREE.Group; /** 糖のしずくを置く。そこの細菌が糖からグルコン酸を作り、リンを溶かすので、しばらくリン酸の流れが強まる */ sugar(p: THREE.Vector3): void; readonly sugars: number; /** 糖のそばで食べている（アンモニウムを多く出している）アメーバ・線虫の数 */ readonly fed: number; update(dt: number): void; set(on: boolean): void; readonly level: number; /** 流れの出どころの中心（カメラを向けるため） */ center(): THREE.Vector3 | null; counts: { phosphate: number; ammonium: number }; /** 根毛にとどいた養分（0〜1）。両方が 1 になると、根が伸びる養分がそろう */ readonly got: { phosphate: number; ammonium: number } }

/** 確認用：?fastscan で養分のたまる速さを 60 倍に */
const FAST = typeof location !== 'undefined' && location.search.includes('fastscan') ? 60 : 1;

// 2026-12-05：凡例（src/ui/base.css の --phosphate・--ammonium）と同じ sRGB の値から作る。
// 前は数をそのまま入れていたので、線形の色として扱われ、画面では凡例より白っぽい薄だいだいに見えていた
export const FLOW_COLORS = { phosphate: new THREE.Color('#ffad40'), ammonium: new THREE.Color('#59f2bf') };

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
  const group = new THREE.Group(); group.name = 'nutrientFlows'; group.add(mesh);
  const MAXS = 6, boosts: { p: THREE.Vector3; age: number }[] = [];
  const dropMat = new THREE.MeshBasicNodeMaterial({ color: new THREE.Color(1.0, 0.95, 0.8), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
  const drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.6, 1), dropMat, MAXS); drops.count = 0; drops.frustumCulled = false; drops.renderOrder = 9; group.add(drops);
  const bw = (age: number) => Math.min(1, age / 4) * (age < 40 ? 1 : Math.max(0, 1 - (age - 40) / 10));
  const pa: { a: THREE.Vector3; b: THREE.Vector3; c: THREE.Vector3; t: number; sp: number; kind: Src['kind'] }[] = [];
  let srcs: Src[] = [], ammT = 1e9;
  const refresh = () => {
    srcs = [...opts.phosphate.map((p) => ({ p, kind: 'phosphate' as const })), ...opts.ammonium().map((p) => ({ p: p.clone(), kind: 'ammonium' as const }))];
  };
  const FEED_R = 25;
  const feedOf = () => { const list: { s: Src; w: number }[] = []; let tot = 0; for (const x of srcs) { if (x.kind !== 'ammonium') continue; let w = 0; for (const b of boosts) if (b.p.distanceTo(x.p) < FEED_R) w += bw(b.age); if (w > 0) { list.push({ s: x, w }); tot += w; } } return { list, tot }; };
  const spawn = (i: number, t0: number) => {
    if (!srcs.length) return;
    let s = srcs[(i * 7 + Math.floor(Math.random() * srcs.length)) % srcs.length];
    const tot = boosts.reduce((m, b) => m + bw(b.age), 0);
    if (tot > 0 && Math.random() < Math.min(0.7, tot * 0.35)) { let r = Math.random() * tot; for (const b of boosts) { r -= bw(b.age); if (r <= 0) { s = { p: b.p, kind: 'phosphate' }; break; } } }
    // 糖のそばで増えた細菌を、近くのアメーバや線虫が食べる → 余った窒素がアンモニウムとして出る（土の微生物のループ）
    const fedW = feedOf(); if (fedW.tot > 0 && Math.random() < Math.min(0.5, fedW.tot * 0.25)) { let r = Math.random() * fedW.tot; for (const f of fedW.list) { r -= f.w; if (r <= 0) { s = f.s; break; } } }
    const ends = nearest(s.p, 4); const b = (ends[Math.floor(Math.random() * ends.length)] ?? s.p).clone();
    const a = s.p.clone().add(new THREE.Vector3().randomDirection().multiplyScalar(1.2));
    const c = a.clone().lerp(b, 0.5).add(new THREE.Vector3().randomDirection().multiplyScalar(a.distanceTo(b) * 0.25));
    const sp = 1 / Math.max(2.5, a.distanceTo(b) / 6);
    pa[i] = { a, b, c, t: t0, sp, kind: s.kind };
    mesh.setColorAt(i, FLOW_COLORS[s.kind]);
  };
  const m4 = new THREE.Matrix4(), q = new THREE.Vector3(), one = new THREE.Quaternion();
  let level = 0, want = 0; const got = { phosphate: 0, ammonium: 0 };
  return {
    mesh, group, get level() { return level; }, get got() { return { ...got }; }, get sugars() { return boosts.length; }, get fed() { return feedOf().list.length; },
    sugar(p) { boosts.push({ p: p.clone(), age: 0 }); if (boosts.length > MAXS) boosts.shift(); },
    center() { if (!srcs.length) refresh(); if (!srcs.length) return null; const c = new THREE.Vector3(); for (const x of srcs) c.add(x.p); return c.divideScalar(srcs.length); },
    get counts() { let p = 0, a = 0; for (const x of pa) if (x) { if (x.kind === 'phosphate') p++; else a++; } return { phosphate: p, ammonium: a }; },
    set(on) { want = on ? 1 : 0; if (on && !pa.length) { refresh(); ammT = 0; for (let i = 0; i < N; i++) spawn(i, Math.random()); if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; } },
    update(dt) {
      level += Math.sign(want - level) * Math.min(Math.abs(want - level), dt * 1.5);
      op.value = level * 0.9; mesh.visible = level > 0.001;
      for (const b of boosts) b.age += dt;
      for (let k = boosts.length - 1; k >= 0; k--) if (boosts[k].age > 50) boosts.splice(k, 1);
      drops.count = boosts.length; drops.visible = mesh.visible;
      boosts.forEach((b, k) => { const sc = (b.age < 50 ? 1 - b.age / 60 : 0) * level; drops.setMatrixAt(k, m4.compose(b.p, one, new THREE.Vector3(sc, sc, sc))); }); drops.instanceMatrix.needsUpdate = true;
      if (!mesh.visible || !pa.length) return;
      ammT += dt; if (ammT > 1) { ammT = 0; refresh(); }
      let recolor = false;
      for (let i = 0; i < N; i++) {
        const f = pa[i]; if (!f) continue;
        f.t += dt * f.sp; if (f.t >= 1) { if (want > 0) got[f.kind] = Math.min(1, got[f.kind] + FAST / (N * (f.kind === 'phosphate' ? 10 : 1.8))); spawn(i, 0); recolor = true; continue; }
        const u = f.t, w = 1 - u;
        q.set(0, 0, 0).addScaledVector(f.a, w * w).addScaledVector(f.c, 2 * w * u).addScaledVector(f.b, u * u);
        const s = Math.sin(Math.PI * u) * 0.8 + 0.2;
        mesh.setMatrixAt(i, m4.compose(q, one, new THREE.Vector3(s, s, s)));
      }
      mesh.instanceMatrix.needsUpdate = true; if (recolor && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
  };
}
