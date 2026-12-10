// VR のズームの旅（2026-12-07）：画面版と同じ段（1 mm → 100 µm → 10 µm → 1 µm → 1 mm）を、体が縮んでいく旅として見せる。
//   ・目の前（約 1.6 m 先、目の高さの少し上）に、生き物を本当の大きさの比のまま並べ、横はば 1.2 m がその段の広さになるように大きくしていく
//   ・旅の間は土の場面を隠して暗い幕でおおい、重ならないようにする（閉じるともとにもどす）。大きさの変化はゆっくり（約 3 秒）、自分は動かない（酔いにくく）
//   ・問いと予想は、いつもの板（右手で指して引き金で選ぶ）。板の上に「あなたの背は 約 ○○」を出す（人の背 1.6 m を同じ比で縮めた長さ）
import * as THREE from 'three/webgpu';
import { makeModel } from '../ui/zukanModel';
import { HAIR_Y, PUT, STEPS, fmtLen, shuffle } from '../ui/zoomTrip';
import type { PanelContent } from './panel';

type Panel = { show: (c: PanelContent, sec?: number, done?: () => void) => void; refresh: (c: PanelContent, sec?: number) => void; hide: () => void; content: PanelContent | null };
const SPAN = 1.2;

export function makeZoomVR(rig: THREE.Object3D, camera: THREE.Camera, panel: Panel, fx: (ok: boolean) => void, say: (t: string[]) => void) {
  const root = new THREE.Group(); root.visible = false; rig.add(root);
  const shade = new THREE.Mesh(new THREE.SphereGeometry(4, 32, 16), new THREE.MeshBasicMaterial({ color: 0x15110c, side: THREE.BackSide, fog: false })); root.add(shade);
  let hidden: THREE.Object3D[] = [], fog0: THREE.Scene['fog'] = null;
  const holder = new THREE.Group(), content = new THREE.Group(); holder.add(content); root.add(holder);
  root.add(new THREE.HemisphereLight(0xfff4e6, 0x2a2018, 1.3)); const key = new THREE.DirectionalLight(0xffffff, 2.0); key.position.set(1, 2, 2); root.add(key);
  // 画面版は正射影なので前後のずれ（z）は見た目に出ないが、VR では前後が本当の距離になる。z は 0 にそろえ、自分が物の中に入りこむときは、その物を隠す
  const sized: { o: THREE.Object3D; um: number }[] = [];
  const anims: ((t: number) => void)[] = []; let built = false, active = false, step = 0, solved = false, predicted = -1, wrong = new Set<number>(), cur: PanelContent | null = null;
  let w = STEPS[0].w * 4, f = new THREE.Vector3(...STEPS[0].at, 0), fromW = w, toW = w, fromF = f.clone(), toF = f.clone(), t = 1, opts: string[] = [];
  const noFog = (o: THREE.Object3D) => o.traverse((x) => { const m = (x as THREE.Mesh).material as THREE.Material | undefined; if (m) (m as THREE.Material & { fog?: boolean }).fog = false; x.frustumCulled = false; });

  const build = async () => {
    built = true;
    const hair = new THREE.Mesh(new THREE.CylinderGeometry(40, 40, 4000, 24), new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.45 })); hair.rotation.z = Math.PI / 2; hair.position.set(0, HAIR_Y, -200); content.add(hair); sized.push({ o: hair, um: 80 });
    const hero = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), new THREE.MeshStandardMaterial({ color: 0x6fd6cf, roughness: 0.4, emissive: 0x1a4a46 })); hero.position.set(386, -45, 0); content.add(hero); sized.push({ o: hero, um: 20 });
    for (const o of PUT) {
      const m = await makeModel('../', o.id);
      const box = new THREE.Box3(), tb = new THREE.Box3(); m.group.updateMatrixWorld(true);
      m.group.traverseVisible((x) => { const me = x as THREE.Mesh; if (me.isMesh) { tb.setFromBufferAttribute(me.geometry.attributes.position as THREE.BufferAttribute).applyMatrix4(me.matrixWorld); box.union(tb); } });
      const sz = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3()), h = new THREE.Group(); h.add(m.group);
      if (o.um) { m.group.position.sub(c); h.scale.setScalar(o.um / Math.max(sz.x, sz.y, sz.z)); h.rotation.x = 0.25; }
      else if (o.id === 'bacillus-subtilis') m.group.traverse((x) => { const me = x as THREE.Mesh; if (!me.isMesh) return; tb.setFromBufferAttribute(me.geometry.attributes.position as THREE.BufferAttribute).applyMatrix4(me.matrix); if (Math.abs(tb.getCenter(new THREE.Vector3()).x) > 1.6) me.visible = false; });
      h.position.set(o.at[0], o.at[1], 0); content.add(h); sized.push({ o: h, um: o.len }); if (m.animate) anims.push(m.animate);
    }
    noFog(content);
  };
  // 段の内容を板に出す。mode：ask＝問い、next＝正解のあと進む、pred＝次の段の予想
  const tall = (ww: number) => fmtLen(+(1.6 * ww / SPAN).toPrecision(2));
  const show = (mode: 'ask' | 'next' | 'pred', extra = '') => {
    const s = STEPS[step];
    const tag = `ズームの旅　${step + 1} / ${STEPS.length}　横はば ${fmtLen(s.w)}　あなたの背は 約 ${tall(s.w)}`;
    let ask = s.q, picks: { t: string; no?: boolean }[] = [];
    if (mode === 'ask') { if (!opts.length) opts = shuffle(s.pick); picks = opts.map((x) => ({ t: x, no: wrong.has(s.pick.indexOf(x)) })); }
    else if (mode === 'pred') { ask = s.pred!.q.replace('予想しよう。', ''); if (!opts.length) opts = shuffle(s.pred!.pick); picks = opts.map((x) => ({ t: x })); }
    else { ask = '次へ進もう'; picks = [{ t: step === STEPS.length - 1 ? 'もう一度はじめから ▶' : step === STEPS.length - 2 ? 'もとの広さへもどる ▶' : 'もっと小さく ▶' }, { t: '旅をおわる' }]; }
    cur = { tag, title: s.title, body: extra || s.text, ask, picks, foot: 'B：旅をおわる', accent: 'rgba(111,214,207,.8)' };
    panel.show(cur); mode0 = mode;
  };
  let mode0: 'ask' | 'next' | 'pred' = 'ask';
  const fly = (i: number) => { const s = STEPS[i]; fromW = w; toW = s.w; fromF.copy(f); toF.set(s.at[0], s.at[1], 0); t = 0; step = i; solved = false; wrong = new Set(); opts = []; };
  const guessLine = (i: number) => (predicted >= 0 && STEPS[i - 1]?.pred ? `予想は「${STEPS[i - 1].pred!.pick[predicted]}」。${predicted === 0 ? '当たり！' : 'さて、本当は？'}　` : '');
  const goNext = () => {
    const s = STEPS[step];
    if (step === STEPS.length - 1) { predicted = -1; fly(0); show('ask'); say([STEPS[0].title + '。']); return; }
    if (s.pred && mode0 !== 'pred') { opts = []; show('pred'); say([s.pred.q]); return; }
    fly(step + 1); const g = guessLine(step); predicted = -1; show('ask', g + STEPS[step].text); say([STEPS[step].title + '。', STEPS[step].text]);
  };
  return {
    get active() { return active; },
    get step() { return step; },
    get content() { return cur; },
    async open() {
      if (active) return; active = true; root.visible = true;
      const sc = rig.parent as THREE.Scene | null; if (sc) { hidden = sc.children.filter((c) => c !== rig && c.visible && !(c as THREE.Light).isLight); for (const c of hidden) c.visible = false; fog0 = sc.fog; sc.fog = null; }
      // 頭の正面に置く（体の向きだけ。上下の向きは使わない）
      const head = camera.getWorldPosition(new THREE.Vector3()), q = camera.getWorldQuaternion(new THREE.Quaternion()), fw = new THREE.Vector3(0, 0, -1).applyQuaternion(q); fw.y = 0; fw.normalize();
      rig.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(rig.matrixWorld).invert(), hl = head.clone().applyMatrix4(inv), s = rig.getWorldScale(new THREE.Vector3()).x;
      const aw = head.clone().addScaledVector(fw, 1.6 * s); aw.y += 0.2 * s;
      shade.position.copy(hl); holder.position.copy(aw.clone().applyMatrix4(inv)); holder.lookAt(head.x, aw.y, head.z);
      step = 0; w = STEPS[0].w * 4; f.set(...STEPS[0].at, 0); fly(0); show('ask'); say(['ズームの旅。', STEPS[0].title + '。', STEPS[0].text]);
      if (!built) await build();
    },
    close() { if (!active) return; active = false; root.visible = false; for (const c of hidden) c.visible = true; hidden = []; const sc = rig.parent as THREE.Scene | null; if (sc) sc.fog = fog0; if (panel.content === cur) panel.hide(); cur = null; },
    /** 板の上の選択肢を選んだ（idx は板の並び順） */
    tap(idx: number) {
      if (!cur || idx < 0) return; const s = STEPS[step];
      if (mode0 === 'pred') { predicted = s.pred!.pick.indexOf(opts[idx]); goNext(); return; }
      if (mode0 === 'next') { if (idx === 1) { this.close(); return; } goNext(); return; }
      const k = s.pick.indexOf(opts[idx]); if (k < 0 || wrong.has(k)) return;
      fx(k === 0);
      if (k !== 0) { wrong.add(k); show('ask'); return; }
      solved = true; opts = []; show('next', `○ そのとおり！　${s.a}`); say(['そのとおり。', s.a]);
    },
    update(dt: number, now: number) {
      if (!active) return;
      if (t < 1) { t = Math.min(1, t + dt / (2.4 + 0.4 * Math.abs(Math.log10(fromW / toW)))); const k = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
        w = Math.exp(Math.log(fromW) + (Math.log(toW) - Math.log(fromW)) * k); f.lerpVectors(fromF, toF, Math.min(1, k * 1.25)); }
      const sc = SPAN / w; content.scale.setScalar(sc); content.position.copy(f).multiplyScalar(-sc);
      // 自分（板の 1.6 m 手前）が物の中に入ってしまうときだけ隠す。物の太さは長さの 3 割とみる（細長い体が多い）。主人公の玉は球
      const eye = f.clone().setZ(1.6 / sc);
      for (const z of sized) { const r = (z.o === sized[1].o ? z.um / 2 : z.um * 0.3) + 0.3 / sc; z.o.visible = z.o.position.distanceTo(eye) > r; }
      for (const a of anims) a(now / 1000);
    },
    get solved() { return solved; },
    get width() { return w; },
  };
}
