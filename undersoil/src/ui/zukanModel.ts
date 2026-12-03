// 図鑑の 3D モデル（画面版の図鑑と、VR の図鑑の両方で使う）。2026-12-03 に zukan.ts から分けた
import * as THREE from 'three/webgpu';
import { loadGLB } from '../core/assets';
import { buildSeed } from '../game/seed';

const makeRngZ = (seed: number) => { let x = seed * 9301 + 49297; return () => ((x = (x * 9301 + 49297) % 233280) / 233280); };
export type Model = { group: THREE.Object3D; animate?: (t: number) => void; cut?: (on: boolean) => void };
const physical = (c: number, o: Partial<THREE.MeshPhysicalMaterialParameters> = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.55, ...o });

export async function makeModel(base: string, id: string): Promise<Model> {
  const g = new THREE.Group();
  const glb = async (path: string, pick: (name: string) => THREE.Material | null) => {
    const m = await loadGLB(base, path); const meshes: THREE.Mesh[] = [];
    m.scene.traverse((o) => { const me = o as THREE.Mesh; if (!me.isMesh) return; const mat = pick(me.name); if (!mat) { me.visible = false; return; } me.material = mat; meshes.push(me); });
    g.add(m.scene); return meshes;
  };
  const grain = (file: string, mat: THREE.Material) => glb(`models/grains/${file}.glb`, (n) => (n.endsWith('_LOD0') ? mat : null));
  if (id === 'sand') await grain('quartz_a', physical(0x9aa3b4, { roughness: 0.25, transmission: 0.35, thickness: 1.5, ior: 1.54, clearcoat: 0.6 }));
  else if (id === 'aggregate') await grain('aggregate_a', physical(0x5b4330, { roughness: 0.95 }));
  else if (id === 'humus') await grain('humus_a', physical(0x231a14, { roughness: 0.95 }));
  else if (id === 'clay') await grain('clay_a', physical(0x8a6a2c, { roughness: 0.8 }));
  else if (id === 'water-film') {
    // 2 つの粒の接点にかかる水の橋（鼓の形）
    const q = physical(0x8d96a8, { roughness: 0.3, clearcoat: 0.8 });
    for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), q); b.position.x = s * 1.02; g.add(b); }
    const pts: THREE.Vector2[] = []; for (let i = 0; i <= 18; i++) { const t = i / 18 * 2 - 1; pts.push(new THREE.Vector2(0.28 + 0.42 * Math.abs(t) ** 2.4, t * 0.35)); }
    const w = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), physical(0xbfd8e6, { roughness: 0.02, transmission: 0.9, thickness: 0.4, ior: 1.33, transparent: true, opacity: 0.85 })); w.rotation.z = Math.PI / 2; g.add(w);
  } else if (id === 'bacillus-subtilis' || id === 'pseudomonas-fluorescens') {
    const bac = id === 'bacillus-subtilis', R = bac ? 0.4 : 0.36, L = bac ? 3.2 : 2.2;
    const cellM = physical(bac ? 0x8f8c84 : 0x8e8f74, { roughness: 0.4, transmission: 0.35, thickness: 0.6, transparent: true, opacity: 0.9 });
    const flagM = new THREE.MeshStandardMaterial({ color: 0x9a988e, roughness: 0.6 });
    const n = bac ? 3 : 1;
    for (let k = 0; k < n; k++) {
      const c = new THREE.Mesh(new THREE.CapsuleGeometry(R, L - 2 * R, 8, 20), cellM); c.rotation.z = Math.PI / 2; c.position.x = (k - (n - 1) / 2) * (L + 0.05); g.add(c);
      if (bac && k === 1) { const sp = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), physical(0xe8e4d2, { roughness: 0.2 })); sp.scale.set(0.5, 0.26, 0.26); sp.position.copy(c.position); g.add(sp); }
      const flags = bac ? 4 : 2;
      for (let f = 0; f < flags; f++) {   // 枯草菌：体のまわりから数本　シュードモナス：片方の端から 1〜2 本
        const pts: THREE.Vector3[] = []; const a = (f / flags) * Math.PI * 2;
        const o = bac ? new THREE.Vector3(c.position.x + (f - 1.5) * 0.5, Math.cos(a) * R, Math.sin(a) * R) : new THREE.Vector3(c.position.x - L / 2, 0, 0);
        for (let i = 0; i <= 30; i++) { const s = i / 30; const d = bac ? new THREE.Vector3(-0.6, Math.cos(a), Math.sin(a)).normalize() : new THREE.Vector3(-1, 0, 0);
          pts.push(o.clone().addScaledVector(d, s * (bac ? 3 : 5)).add(new THREE.Vector3(0, Math.sin(s * 14 + f) * 0.18 * s, Math.cos(s * 14 + f) * 0.18 * s))); }
        g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.025, 5), flagM));
      }
    }
  } else if (id === 'colpoda') {
    const body = physical(0x9a9264, { roughness: 0.35, transmission: 0.45, thickness: 1.5, transparent: true, opacity: 0.8 });
    const vac = physical(0x6f6440, { roughness: 0.5 }), nuc = physical(0x8a8676, { roughness: 0.5 });
    await glb('models/creatures/colpoda.glb', (n) => (n === 'colpoda_body_LOD0' ? body : n === 'colpoda_vacuoles_LOD0' ? vac : n === 'colpoda_macronucleus' ? nuc : null));
  } else if (id === 'paramacrobiotus-metropolitanus') {
    const body = physical(0xa5926c, { roughness: 0.45, transmission: 0.3, thickness: 3, transparent: true, opacity: 0.9 });
    const inner = physical(0x4d3f1c, { roughness: 0.6 });
    const ms = await glb('models/creatures/tardigrade.glb', (n) => (n.startsWith('tardigrade_body_LOD0') ? body : n.startsWith('tardigrade_inner_LOD0') ? inner : null));
    const KEYS = ['walk_a', 'walk_b', 'walk_c', 'walk_d'];
    return { group: g, animate: (t) => { const x = (t * 1.6) % 4, i = Math.floor(x), f = x - i; for (const m of ms) { const d = m.morphTargetDictionary!, inf = m.morphTargetInfluences!; inf.fill(0); inf[d[KEYS[i]]] = 1 - f; inf[d[KEYS[(i + 1) % 4]]] = f; } } };
  } else if (id === 'rhizophagus-irregularis') {
    // 胞子（直径 約 90 µm）と、柄から伸びる菌糸（太さ 約 8 µm）。大きさの比は本物どおり
    const wall = physical(0xd8b46a, { roughness: 0.3, transmission: 0.35, thickness: 0.4, transparent: true, opacity: 0.7 });
    g.add(new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), wall));
    const lip = physical(0xe6cf8c, { roughness: 0.2 }); const r = makeRngZ(5);
    for (let i = 0; i < 90; i++) { const v = new THREE.Vector3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1); if (v.length() > 1) continue; const m = new THREE.Mesh(new THREE.SphereGeometry(0.08 + r() * 0.04, 10, 8), lip); m.position.copy(v.multiplyScalar(0.8)); g.add(m); }
    const hy = physical(0xe0dccb, { roughness: 0.2, transmission: 0.7, thickness: 0.1, transparent: true, opacity: 0.55 });
    const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.6, 16), wall); stub.rotation.z = Math.PI / 2; stub.position.x = 1.25; g.add(stub);
    const pts: THREE.Vector3[] = []; for (let i = 0; i <= 40; i++) { const s = i / 40; pts.push(new THREE.Vector3(1.5 + s * 5, Math.sin(s * 9) * 0.18 + s * 0.3, Math.cos(s * 7) * 0.12)); }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.09, 10), hy));
    g.position.x = -2.2;
    // 半分に切った胞子（壁の厚さは本物の比のまま。半径 45 µm に対して L1 約 1 µm、L2 約 3 µm、L3 約 4 µm）
    const full = new THREE.Group(); while (g.children.length) full.add(g.children[0]); g.add(full);
    const cutG = new THREE.Group(); cutG.visible = false; g.add(cutG);
    const layers: [number, number, number, number][] = [[0.82, 0.907, 0xc8a050, 1], [0.907, 0.978, 0xe9ddb9, 0.85], [0.978, 1.0, 0xf3efe4, 0.6]];
    for (const [r0, r1, col, op] of layers) {
      cutG.add(new THREE.Mesh(new THREE.SphereGeometry(r1, 64, 40, Math.PI, Math.PI), physical(col, { roughness: 0.4, transparent: op < 1, opacity: op, side: THREE.DoubleSide })));
      cutG.add(new THREE.Mesh(new THREE.RingGeometry(r0, r1, 96), physical(col, { roughness: 0.5, side: THREE.DoubleSide })));
    }
    const r2 = makeRngZ(9);
    for (let i = 0; i < 520; i++) { const v = new THREE.Vector3(r2() * 2 - 1, r2() * 2 - 1, r2() * 0.9); if (v.length() > 0.95) continue; const m = new THREE.Mesh(new THREE.SphereGeometry(0.05 + r2() * 0.03, 10, 8), lip); m.position.copy(v.multiplyScalar(0.8)); m.position.z = -Math.max(0.02, m.position.z); cutG.add(m); }
    { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.6, 16), wall); st.rotation.z = Math.PI / 2; st.position.x = 1.25; cutG.add(st); }
    return { group: g, cut: (on: boolean) => { full.visible = !on; cutG.visible = on; cutG.position.set(-g.position.x, -g.position.y, -g.position.z).multiplyScalar(1); cutG.scale.setScalar(on ? 2.3 : 1); } };
  } else if (id === 'clover-seed') {
    g.add(buildSeed(new THREE.Vector3(), { segments: 96 }));
  } else if (id === 'trifolium-repens') {
    await glb('models/plants/clover_seedling.glb', (n) => (n === 'clover_seedling' ? physical(0x7fa24a, { roughness: 0.6, side: THREE.DoubleSide }) : n === 'clover_leaf1' ? physical(0x4f8a3e, { roughness: 0.7, side: THREE.DoubleSide }) : null));
  }
  return { group: g };
}

