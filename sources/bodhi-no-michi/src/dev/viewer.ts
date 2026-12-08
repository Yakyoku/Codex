// 造形の確認用（?view=nio など）。公開物にも含め、見本帳の「回して見る」に使う。
import * as THREE from 'three';
import type { Humanoid } from '../engine/humanoid';
import { Stage, type ArtMode } from '../engine/stage';
import { G, wcMaterial, makeSky } from '../engine/watercolor';
import { loadMesh, Rig } from '../engine/model';
import { NIO_J } from '../models/nio.def';
import { MONK_J } from '../models/monk.def';
import type { Joints } from '../models/skeleton';
import type { Pose } from '../engine/humanoid';
import { buildPrologue, groundY } from '../scenes/prologue';
import { createMonk, createNio, MONK_IDLE, NIO_A_STAND, NIO_UN_STAND } from '../game/actors';

/** 序章の見せ場（山門の前の金剛力士と蓮）を静止構図で見る。?cam=x,y,z,tx,ty,tz */
async function sceneView(st: Stage, q: URLSearchParams): Promise<void> {
  st.scene.children.length = 0;
  const sc = await buildPrologue(); st.scene.add(sc.group);
  const monk = await createMonk(), a = await createNio('a'), un = await createNio('un');
  for (const h of [monk, a, un]) { h.groundY = groundY; st.scene.add(h.root); }
  monk.place(0.6, 7.5, Math.PI); a.place(sc.nioHome[0].x, sc.nioHome[0].z, -0.25); un.place(sc.nioHome[1].x, sc.nioHome[1].z, 0.25);
  monk.target = MONK_IDLE; a.target = NIO_A_STAND; un.target = NIO_UN_STAND;
  const c = (q.get('cam') || '4.5,2.6,15,0,4.4,-8').split(',').map(Number);
  st.camera.fov = +(q.get('fov') ?? 46); st.camera.updateProjectionMatrix();
  G.uFocus.value.set(0, 3, -6, 13);
  let last = 0;
  st.renderer.setAnimationLoop(t => {
    const dt = Math.min(0.05, (t - last) / 1000) || 0.016; last = t;
    G.uTime.value = t / 1000;
    for (const h of [monk, a, un]) h.update(dt);
    sc.update(dt, t / 1000, st.camera);
    const sw = q.get('orbit') === '1' ? Math.sin(t / 1500) * 3 : 0;
    st.camera.position.set(c[0] + sw, c[1], c[2]); st.camera.lookAt(c[3], c[4], c[5]);
    st.render();
    (window as unknown as { __ready: boolean; __info: unknown }).__info = st.info();
  });
}

export async function runViewer(canvas: HTMLCanvasElement, q: URLSearchParams): Promise<void> {
  const st = new Stage(canvas);
  st.setArt((q.get('mode') as ArtMode) || 'C');
  st.scene.add(makeSky({ top: 0xb9c9cf, mid: 0xdfe6e0, low: 0xf1ede2 }));
  const what = q.get('view') || 'nio';
  if (what === 'scene') { await sceneView(st, q); return; }
  if (what === 'bodhipose') {
    // 菩薩・如来の打ち込みの見本：?move=palm|sweep|smash&w=1&s=0（構え）／s=1（打ち込み）
    st.scene.children.length = 0;
    const { buildMonju } = await import('../scenes/monju');
    const sc = await buildMonju(); st.scene.add(sc.group);
    const { createBodhi, BODHI_STAND, BODHI_ARM } = await import('../game/actors');
    const { N_PALM, N_SWEEP, N_SMASH } = await import('../game/prologue');
    const kinds = (q.get('kinds') || 'fugen,miroku,amida').split(',') as ('monju' | 'fugen' | 'miroku' | 'amida' | 'dainichi')[];
    // ?arms=[{...},{...}]：並べた像ごとに、立ち姿の腕を試しに上書きする（印相の調整用）
    const arms = JSON.parse(q.get('arms') || '[]') as Record<string, number[]>[];
    // ?seat=[{"seatY":0.6,"legs":{...}}, ...]：並べた像ごとに、腰かける脚を試す
    const seats = JSON.parse(q.get('seat') || '[]') as (Humanoid['seat'])[];
    const mv = q.get('move') || 'palm', w = +(q.get('w') ?? 1), sv = +(q.get('s') ?? 0);
    const bs = await Promise.all(kinds.map(async (k, i) => { const b = await createBodhi(k); b.place((i - (kinds.length - 1) / 2) * 3.6, -4, 0.5); st.scene.add(b.root, b.shadow); b.aimProps(BODHI_STAND(k, 0)); b.seat = seats[i] ?? null; if (b.seat) { b.seatBody?.(true); const { mirokuStool, lotusSeat } = await import('../game/actors'); const st0 = k === 'dainichi' ? lotusSeat() : mirokuStool(); st0.position.set(b.pos.x, 0, b.pos.z - 0.12 * 1.95); if (!b.seatBody) st.scene.add(st0); } return b; }));
    const c = (q.get('cam') || '0,3,7,0,2.8,-4').split(',').map(Number);
    st.camera.fov = 55; st.camera.updateProjectionMatrix(); G.uFocus.value.set(0, 2, -4, 18);
    let last = 0;
    st.renderer.setAnimationLoop(t => {
      const dt = Math.min(0.05, (t - last) / 1000) || 0.016; last = t; G.uTime.value = t / 1000; sc.update(dt, t / 1000);
      for (const [bi, b] of bs.entries()) { const stand = { ...BODHI_STAND(b.kind, 0), ...(arms[bi] ?? {}) } as ReturnType<typeof BODHI_STAND>, body = mv === 'palm' ? N_PALM(w, sv) : mv === 'sweep' ? N_SWEEP(w, sv) : N_SMASH(w, sv); b.target = { ...body, armL: stand.armL, foreL: stand.foreL, handL: stand.handL, armR: stand.armR, foreR: stand.foreR, handR: stand.handR, ...BODHI_ARM(b.kind, mv, w, sv, stand), ...(q.get('pose') ? JSON.parse(q.get('pose')!) : {}) }; b.update(dt); }
      st.camera.position.set(c[0], c[1], c[2]); st.camera.lookAt(c[3], c[4], c[5]); st.render();
    });
    return;
  }
  if (what === 'monkpose') {
    // 蓮の姿勢の見本：?pose=idle|run|guard|breathe|pray または JSON、&staff=x,y,z（体の空間での錫杖の向き）
    st.scene.children.length = 0;
    const { buildMonju } = await import('../scenes/monju');
    const sc = await buildMonju(); st.scene.add(sc.group);
    const { createMonk, MONK_IDLE } = await import('../game/actors');
    const { MONK_POSES } = await import('../game/prologue');
    const mk = await createMonk(); mk.place(0, 0, 0); st.scene.add(mk.root, mk.shadow);
    const names = (q.get('pose') || 'idle').split('|');
    const pick = (n: string, t: number): Pose => n.startsWith('{') ? JSON.parse(n) : n === 'idle' ? MONK_IDLE : MONK_POSES[n as keyof typeof MONK_POSES](t);
    const se = (q.get('staff') || '0.06,0,0').split(',').map(Number);
    const c = (q.get('cam') || '2.2,1.5,3.2,0,1.1,0').split(',').map(Number);
    st.camera.fov = 45; st.camera.updateProjectionMatrix(); G.uFocus.value.set(0, 1, 0, 8);
    let last = 0;
    st.renderer.setAnimationLoop(t => {
      const dt = Math.min(0.05, (t - last) / 1000) || 0.016; last = t; G.uTime.value = t / 1000; sc.update(dt, t / 1000);
      mk.target = pick(names[0], t / 1000 * 6); mk.update(dt);
      const hand = mk.rig.b('handR'), qa = hand.getWorldQuaternion(new THREE.Quaternion()).invert(), qb = mk.root.getWorldQuaternion(new THREE.Quaternion());
      mk.staff.quaternion.copy(qa).multiply(qb).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(se[0], se[1], se[2])));
      st.camera.position.set(c[0], c[1], c[2]); st.camera.lookAt(c[3], c[4], c[5]); st.render();
    });
    return;
  }
  if (what === 'amida') {
    st.scene.children.length = 0;
    const { buildAmida, amidaGroundY } = await import('../scenes/amida');
    const sc = await buildAmida(); st.scene.add(sc.group);
    const { createBodhi, BODHI_STAND } = await import('../game/actors');
    const b = await createBodhi('amida'); b.groundY = amidaGroundY; b.place(sc.home.x, sc.home.z, 0); st.scene.add(b.root, b.shadow); b.aimProps(BODHI_STAND('amida', 0));
    const c = (q.get('cam') || '0,3,9,0,3.5,-6').split(',').map(Number);
    st.camera.fov = 55; st.camera.updateProjectionMatrix(); G.uFocus.value.set(0, 2, -6, 18);
    let last = 0;
    st.renderer.setAnimationLoop(t => { const dt = Math.min(0.05, (t - last) / 1000) || 0.016; last = t; G.uTime.value = t / 1000; sc.update(dt, t / 1000); b.target = { ...BODHI_STAND('amida', t / 1000), ...(q.get('pose') ? JSON.parse(q.get('pose')!) : {}) }; b.update(dt); st.camera.position.set(c[0], c[1], c[2]); st.camera.lookAt(c[3], c[4], c[5]); st.render(); });
    return;
  }
  if (what === 'miroku') {
    st.scene.children.length = 0;
    const { buildMiroku, mirokuGroundY } = await import('../scenes/miroku');
    const sc = await buildMiroku(); st.scene.add(sc.group);
    const { createBodhi, BODHI_STAND } = await import('../game/actors');
    const b = await createBodhi('miroku'); b.groundY = mirokuGroundY; b.place(sc.home.x, sc.home.z, 0); st.scene.add(b.root, b.shadow);
    const c = (q.get('cam') || '0,3,9,0,3.5,-6').split(',').map(Number);
    st.camera.fov = 55; st.camera.updateProjectionMatrix(); G.uFocus.value.set(0, 2, -6, 18);
    let last = 0;
    st.renderer.setAnimationLoop(t => { const dt = Math.min(0.05, (t - last) / 1000) || 0.016; last = t; G.uTime.value = t / 1000; sc.update(dt, t / 1000); b.target = { ...BODHI_STAND('miroku', t / 1000), ...(q.get('pose') ? JSON.parse(q.get('pose')!) : {}) }; b.update(dt); st.camera.position.set(c[0], c[1], c[2]); st.camera.lookAt(c[3], c[4], c[5]); st.render(); });
    return;
  }
  if (what === 'monju') {
    st.scene.children.length = 0;
    const { buildMonju } = await import('../scenes/monju');
    const sc = await buildMonju(); st.scene.add(sc.group);
    const { createBodhi, BODHI_STAND } = await import('../game/actors');
    const { monjuGroundY } = await import('../scenes/monju');
    const bs = await Promise.all((['monju', 'fugen'] as const).map(async (k, i) => { const b = await createBodhi(k); b.groundY = monjuGroundY; b.place(sc.homes[i].x, sc.homes[i].z, 0); st.scene.add(b.root, b.shadow); b.aimProps(BODHI_STAND(k, 0)); return b; }));
    const c = (q.get('cam') || '0,3,9,0,3.5,-6').split(',').map(Number);
    st.camera.fov = 55; st.camera.updateProjectionMatrix(); G.uFocus.value.set(0, 2, -6, 18);
    let last = 0;
    st.renderer.setAnimationLoop(t => { const dt = Math.min(0.05, (t - last) / 1000) || 0.016; last = t; G.uTime.value = t / 1000; sc.update(dt, t / 1000); for (const b of bs) { b.target = BODHI_STAND(b.kind, t / 1000); b.update(dt); } st.camera.position.set(c[0], c[1], c[2]); st.camera.lookAt(c[3], c[4], c[5]); st.render(); });
    return;
  }
  if (what === 'senju') {
    st.scene.children.length = 0;
    const { buildSenju } = await import('../scenes/senju');
    const sc = await buildSenju(); st.scene.add(sc.group);
    const lit = +(q.get('lit') ?? 5); for (let i = 0; i < lit; i++) sc.light(i, true);
    const { createSenju, SENJU_STAND } = await import('../game/actors');
    const { senjuGroundY } = await import('../scenes/senju');
    const sj = await createSenju(); sj.groundY = senjuGroundY; sj.place(sc.deityHome.x, sc.deityHome.z, 0); st.scene.add(sj.root, sj.shadow); sj.target = SENJU_STAND(0);
    const c = (q.get('cam') || '3,3.2,12,0,3,-8').split(',').map(Number);
    st.camera.fov = 55; st.camera.updateProjectionMatrix(); G.uFocus.value.set(0, 2, -6, 18);
    let last = 0;
    st.renderer.setAnimationLoop(t => { const dt = Math.min(0.05, (t - last) / 1000) || 0.016; last = t; G.uTime.value = t / 1000; sc.update(dt, t / 1000); sj.target = { ...SENJU_STAND(t / 1000), ...(q.get('pose') ? JSON.parse(q.get('pose')!) : {}) }; sj.update(dt); st.camera.position.set(c[0], c[1], c[2]); st.camera.lookAt(c[3], c[4], c[5]); st.render(); (window as unknown as { __info: unknown }).__info = st.info(); });
    return;
  }
  if (what === 'fudo') {
    st.scene.children.length = 0;
    const { buildFudo } = await import('../scenes/fudo');
    const sc = await buildFudo(); st.scene.add(sc.group); sc.flame(+(q.get('flame') ?? 0.8));
    const { createFudo, FUDO_STAND } = await import('../game/actors');
    const { fudoGroundY } = await import('../scenes/fudo');
    const fd = await createFudo(); fd.groundY = fudoGroundY; fd.place(sc.deityHome.x, sc.deityHome.z, 0); st.scene.add(fd.root, fd.shadow); fd.aimProps(FUDO_STAND(0));
    const c = (q.get('cam') || '2,3,10,0,6,-14').split(',').map(Number);
    st.camera.fov = 55; st.camera.updateProjectionMatrix(); G.uFocus.value.set(0, 2, -6, 16);
    let last = 0;
    st.renderer.setAnimationLoop(t => { const dt = Math.min(0.05, (t - last) / 1000) || 0.016; last = t; G.uTime.value = t / 1000; sc.update(dt, t / 1000); fd.target = FUDO_STAND(t / 1000); fd.update(dt); st.camera.position.set(c[0], c[1], c[2]); st.camera.lookAt(c[3], c[4], c[5]); st.render(); (window as unknown as { __info: unknown }).__info = st.info(); });
    return;
  }
  if (what === 'shitenno') {
    st.scene.children.length = 0;
    const { buildShitenno } = await import('../scenes/shitenno');
    const sc = await buildShitenno(); st.scene.add(sc.group);
    // 四天王を四方の門の前に立たせる（中心を向く）。?only=jikoku などで一体だけ
    const { createTenno, TENNO_STAND } = await import('../game/actors');
    const { shitennoGroundY } = await import('../scenes/shitenno');
    const kinds = ['jikoku', 'zocho', 'komoku', 'tamon'] as const, only = q.get('only');
    const ts = await Promise.all(kinds.map(async (k, i) => { const t = await createTenno(k); t.groundY = shitennoGroundY; const g = sc.gates[i]; t.place(g.home.x, g.home.z, Math.atan2(-g.home.x, -g.home.z)); t.root.visible = !only || only === k; st.scene.add(t.root, t.shadow); t.aimProps(TENNO_STAND(k, 0)); return t; }));
    const pose = (s: number): void => { for (const t of ts) { t.target = TENNO_STAND(t.kind, s); t.update(0.016); } };
    const c = (q.get('cam') || '0,3.2,10,0,3,-14').split(',').map(Number);
    st.camera.fov = 55; st.camera.updateProjectionMatrix(); G.uFocus.value.set(0, 2, 0, 18);
    let last = 0;
    st.renderer.setAnimationLoop(t => { const dt = Math.min(0.05, (t - last) / 1000) || 0.016; last = t; G.uTime.value = t / 1000; sc.update(dt, t / 1000); pose(t / 1000); st.camera.position.set(c[0], c[1], c[2]); st.camera.lookAt(c[3], c[4], c[5]); st.render(); (window as unknown as { __info: unknown }).__info = st.info(); });
    return;
  }
  if (what === 'ashura') {
    st.scene.children.length = 0;
    const { buildAshura } = await import('../scenes/ashura');
    const sc = await buildAshura(); st.scene.add(sc.group);
    // ゲームと同じ作り（createAshura：Humanoid）で立たせる。?wrath=0..1 で憤りの相
    const { createAshura, ASHURA_STAND, ASHURA_WRATH } = await import('../game/actors');
    const { ashuraGroundY } = await import('../scenes/ashura');
    const ash = await createAshura(); ash.groundY = ashuraGroundY; ash.place(sc.deityHome.x, sc.deityHome.z, 0); st.scene.add(ash.root, ash.shadow);
    const wrath = +(q.get('wrath') ?? 0);
    const breathe = (s: number): void => {
      const a = ASHURA_STAND(s), w = ASHURA_WRATH(wrath), o: Record<string, [number, number, number]> = {};
      for (const k of new Set([...Object.keys(a), ...Object.keys(w)])) { const x = (a as Record<string, number[]>)[k] ?? [0, 0, 0], y = (w as Record<string, number[]>)[k] ?? [0, 0, 0]; o[k] = [x[0] + y[0], x[1] + y[1], x[2] + y[2]]; }
      ash.target = o; ash.update(0.016);
    };
    const c = (q.get('cam') || '0,2.4,16,0,4,-10').split(',').map(Number);
    st.camera.fov = 50; st.camera.updateProjectionMatrix(); G.uFocus.value.set(0, 2, -4, 14);
    let last = 0;
    st.renderer.setAnimationLoop(t => { const dt = Math.min(0.05, (t - last) / 1000) || 0.016; last = t; G.uTime.value = t / 1000; sc.update(dt, t / 1000); breathe(t / 1000); st.camera.position.set(c[0], c[1], c[2]); st.camera.lookAt(c[3], c[4], c[5]); st.render(); (window as unknown as { __info: unknown }).__info = st.info(); });
    return;
  }
  const monk = what === 'monk', un = what === 'un';
  const mat = wcMaterial({ vertexColors: true, skinned: true, noiseScale: 2.2, emph: 1, grain: 0.35, dry: 0.12, mottle: 0.4 });
  let rig: Rig;
  if (monk) {
    const body = await loadMesh('monk-bl');
    rig = new Rig((body.userData.joints as Joints) ?? MONK_J);
    rig.add(body, wcMaterial({ vertexColors: true, skinned: true, bands: [0.36, 0.66], soft: 0.08, dens: [1.3, 0.92, 0.45], mottle: 0.22, grain: 0.08, dry: 0.05, rim: 0.6, noiseScale: 1.4, emph: 1 }));
  } else {
    const body = await loadMesh(un ? 'nio-bl-un' : 'nio-bl-a');
    rig = new Rig((body.userData.joints as Joints) ?? NIO_J);
    rig.add(body, wcMaterial({ vertexColors: true, skinned: true, noiseScale: +(q.get('ns') ?? 0.7), bands: [0.36, 0.66], soft: 0.06, dens: [1.6, 1.05, 0.5], mottle: +(q.get('mot') ?? 0.25), grain: +(q.get('gr') ?? 0.1), dry: +(q.get('dry') ?? 0.06), rim: 0.8, emph: 1 }));   // 試合と同じ値（ns・mot・gr・dry で試せる）
  }
  st.scene.add(rig.root);
  // 腕を下ろした仮の構え
  if (!q.get('tpose')) { rig.b('armL').rotation.z = -1.0; rig.b('armR').rotation.z = 1.0; rig.b('foreR').rotation.z = 0.6; }
  const ground = new THREE.Mesh(new THREE.CircleGeometry(6, 48).rotateX(-Math.PI / 2), wcMaterial({ tint: 0xb8c0b4, worldAnchor: true, flat: 1, dens: [1, 1, 1], line: 0, noiseScale: 0.4 }));
  st.scene.add(ground);
  const tgt = new THREE.Vector3(0, +(q.get('ty') ?? 1.1), 0);
  let yaw = +(q.get('yaw') ?? 0.5), pitch = +(q.get('pitch') ?? 0.05), dist = +(q.get('dist') ?? 5);
  let drag = false, px = 0, py = 0;
  canvas.addEventListener('pointerdown', e => { drag = true; px = e.clientX; py = e.clientY; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (!drag) return; yaw -= (e.clientX - px) * 0.008; pitch = Math.max(-0.3, Math.min(1.2, pitch + (e.clientY - py) * 0.006)); px = e.clientX; py = e.clientY; });
  canvas.addEventListener('pointerup', () => { drag = false; });
  canvas.addEventListener('wheel', e => { dist = Math.max(0.6, Math.min(12, dist * (1 + e.deltaY * 0.001))); });
  const auto = q.get('spin') === '1';
  st.renderer.setAnimationLoop(t => {
    G.uTime.value = t / 1000;
    if (auto && !drag) yaw += 0.004;
    st.camera.position.set(tgt.x + Math.sin(yaw) * Math.cos(pitch) * dist, tgt.y + Math.sin(pitch) * dist, tgt.z + Math.cos(yaw) * Math.cos(pitch) * dist);
    st.camera.lookAt(tgt);
    st.render();
    (window as unknown as { __ready: boolean }).__ready = true;
  });
}
