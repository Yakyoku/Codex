// ステージ2「根のまわり」の場面（区域 1：根毛の森）。ステージ1と同じ基盤（土の粒・水の橋・細菌・光）を使い、根と根毛を足す。
import * as THREE from 'three/webgpu';
import quality from '../data/quality.json';
import type { QualityTier } from '../core/platform';
import { buildWorld, type Layout } from '../game/world';
import { buildBridges } from '../game/water';
import { buildSwarm } from '../game/swarm';
import { addLights, makeEnvironment } from '../game/env';
import { buildFibres } from '../game/fibres';
import { buildRoot } from './root';
import { buildDwellers } from './dwellers';
import { buildMicrobes2 } from './microbes2';
import { buildFlows } from './flows';
import zone1 from '../data/stage2.zone1.layout.json';
import zone2 from '../data/stage2.zone2.layout.json';

export async function createStage2(renderer: THREE.WebGPURenderer, base: string, tier: QualityTier, zone: 1 | 2 = 1) {
  // 区域ごとの配置（区域 2 は GDD 10.3.1。乾いた区画 dryCells は、豊かな状態でも水が少ないまま）
  const L = (zone === 2 ? zone2 : zone1) as unknown as Layout & { root: { a: number[]; b: number[]; radius: number }; dryCells?: number[] };
  const dry = new Set(L.dryCells ?? []);
  const q = (quality as Record<string, (typeof quality)['pc-high']>)[tier];
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0d0a08); scene.fog = new THREE.FogExp2(0x0d0a08, 0.02);
  const camera = new THREE.PerspectiveCamera(58, 1, 0.08, 400);
  const lite = tier === 'vr' || tier === 'compat';
  const world = await buildWorld(base, { grainLod: q.grainLod as 0 | 1, density: q.grainCount, cheap: tier === 'vr', lite, far3: tier === 'mobile-high', layout: L });
  scene.add(world.group);
  const bridges = buildBridges(world.colliders, world.samples, world.cellAt, { refraction: 'env', max: tier === 'vr' ? 60 : 220 }); scene.add(bridges.mesh);
  const nSw = q.swarmGpu ? Math.min(q.swarm, 12000) : q.swarm;
  const swarm = buildSwarm(world.colliders, world.cellAt, world.distToPath, Math.round(nSw * 0.4), 'bacillus');
  const swarm2 = buildSwarm(world.colliders, world.cellAt, world.distToPath, Math.round(nSw * 0.6), 'pseudomonas');   // 根のまわりは、シュードモナスが多い
  scene.add(swarm.mesh, swarm2.mesh);
  const fibres = buildFibres(world.colliders, world.distToPath, lite ? 40 : 90); scene.add(fibres);
  const root = buildRoot(L.root, world.colliders, { hairs: lite ? 500 : 1500 }); scene.add(root.group);
  const dwellers = await buildDwellers(base, world, { lod: q.grainLod === 0 && !lite ? 0 : 1, amoebae: lite ? 4 : 8, nematodes: lite ? 1 : 2 }); scene.add(dwellers.group);
  const microbes2 = buildMicrobes2(world, { colonies: lite ? 6 : 12, nets: lite ? 2 : 4 }); scene.add(microbes2.group);
  // スキャン中だけ見える養分の流れ。リン酸はシュードモナスの集まりから、アンモニウムはアメーバと線虫から、根毛へ
  const rootPts = root.curve.getSpacedPoints(60), nearRoot = (p: THREE.Vector3) => rootPts.reduce((m, r) => Math.min(m, r.distanceTo(p)), 1e9);
  const pSrc: THREE.Vector3[] = []; { const v = new THREE.Vector3(), step = Math.max(1, Math.floor(swarm2.count / 400));
    for (let i = 0; i < swarm2.count && pSrc.length < 24; i += step) { swarm2.posAt(i, v); if (v.lengthSq() > 0 && nearRoot(v) < root.radius + 22) pSrc.push(v.clone()); } }
  const flows = buildFlows({ hairs: root.hairSegs(), phosphate: pSrc, ammonium: () => dwellers.spots().map((s) => new THREE.Vector3(s[0], s[1], s[2])), count: lite ? 160 : 320 }); scene.add(flows.group);
  // 2026-12-08：まわりの映り込みで半透明の土粒が明るい灰色にかすみ、生き物がとけていたので、映り込みを弱めて背景を一段暗くする（生き物は自分の光の輪で浮く）
  scene.environment = makeEnvironment(renderer); scene.environmentIntensity = 0.32;
  const lights = addLights(scene, camera, { shadows: q.shadows });
  // 区域 2：線虫の行き先＝根のまわりのシュードモナスの集まりに、道がいちばん近づく所（GDD 10.3.1 の 2）
  if (zone === 2 && pSrc.length) { const c = pSrc.reduce((a, v) => a.add(v), new THREE.Vector3()).divideScalar(pSrc.length), q = new THREE.Vector3(); let bu = 0.5, bd = 1e9;
    for (let k = 0; k <= 200; k++) { const d = world.path.getPointAt(k / 200, q).distanceTo(c); if (d < bd) { bd = d; bu = k / 200; } } dwellers.goal = Math.min(0.95, Math.max(0.05, bu)); }
  const syncAll = () => { world.syncWetness(); bridges.sync((c) => world.grid.cells[c].water); swarm.sync((c) => world.grid.cells[c].microbes); swarm2.sync((c) => world.grid.cells[c].microbes); };
  let acc = 0, syncT = 0, grow = 0, clock = 0;
  return { zone, get dryCells() { return [...dry]; },
    /** 区域 2：p の区画が乾いた所なら水をまく（水の膜がつながる）。まいた区画の番号、乾いた所でなければ -1 */
    wetAt(p: THREE.Vector3) { const c = world.cellAt(p); if (!dry.has(c)) return -1; dry.delete(c); const cc = world.grid.cells[c]; cc.water = Math.max(cc.water, grow); cc.structure = 0.15 + 0.85 * grow; for (let i = 0; i < 6; i++) syncAll(); return c; }, fibres, bridges, flows, /** 糖のしずくを置く（流れが強まり、シュードモナスが寄ってくる） */ sugarAt(p: THREE.Vector3) { flows.sugar(p); swarm2.attract(p, 1); },
    scene, camera, world, root, dwellers, microbes2, lights, q, tier,
    update(dt: number) {
      acc += Math.min(dt, 0.1); while (acc >= 0.1) { world.grid.step(0.1); acc -= 0.1; }
      syncT += dt; if (syncT > 0.1) { syncT = 0; syncAll(); }
      clock += dt; dwellers.update(dt, clock); flows.update(dt); microbes2.update(dt, flows.level);
      grow += (world.grid.mean() - grow) * (1 - Math.exp(-dt * 0.4)); root.setGrow(grow);   // 土の活力が上がると、根毛が伸び、根がしっとりする
    },
    setWetAll(v: number) { for (const [i, c] of world.grid.cells.entries()) { c.water = dry.has(i) ? v * 0.12 : v; c.structure = 0.15 + 0.85 * v; c.microbes = v; c.carbon = v; } for (let i = 0; i < 6; i++) syncAll(); grow = v; root.setGrow(v); },
  };
}
