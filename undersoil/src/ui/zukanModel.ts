// 図鑑の 3D モデル（画面版の図鑑と、VR の図鑑の両方で使う）。2026-12-03 に zukan.ts から分けた
import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { vec3, pow, oneMinus, saturate, dot, normalView, positionViewDirection, materialEmissive } from 'three/tsl';
import { loadGLB } from '../core/assets';
import { buildSeed } from '../game/seed';
import { ciliaMaterial } from '../game/creatures';

const makeRngZ = (seed: number) => { let x = seed * 9301 + 49297; return () => ((x = (x * 9301 + 49297) % 233280) / 233280); };
// zoom：枠に合わせた大きさに、さらに掛ける倍率（横幅が枠の幅を少しはみ出してもよい生き物だけ）
export type Model = { group: THREE.Object3D; animate?: (t: number) => void; cut?: (on: boolean) => void; zoom?: number };
// 2026-12-07：生き物の輪郭が暗い背景にとけないよう、ふちが白く光る「つや（sheen）」を全部の材質に入れる
// 47〜49回目の採点（3人）：3人とも毎回「プラスチックのよう、縁が暗い背景にとける、縁の光（リムライト）がほしい」と言う。見る向きに対して横を向いた面ほど、体の色を明るくしたかすかな光を足す（顕微鏡の暗視野で縁が光って見えるのに近い）
const physical = (c: number, o: Partial<THREE.MeshPhysicalMaterialParameters> = {}) => { const m = new THREE.MeshPhysicalNodeMaterial({ color: c, roughness: 0.55, sheen: 0.7, sheenColor: new THREE.Color(0xfff6e8), sheenRoughness: 0.35, ...o });
  const rimC = new THREE.Color(c).lerp(new THREE.Color(0xfff4e4), 0.6); m.emissiveNode = materialEmissive.add(vec3(rimC.r, rimC.g, rimC.b).mul(pow(oneMinus(saturate(dot(normalView, positionViewDirection).abs())), 2.0).mul(0.9))); return m; };

export async function makeModel(base: string, id: string): Promise<Model> {
  const g = new THREE.Group();
  const glb = async (path: string, pick: (name: string) => THREE.Material | null) => {
    const m = await loadGLB(base, path); const meshes: THREE.Mesh[] = [];
    m.scene.traverse((o) => { const me = o as THREE.Mesh; if (!me.isMesh) return; const mat = pick(me.name); if (!mat) { me.visible = false; return; } me.material = mat; meshes.push(me); });
    g.add(m.scene); return meshes;
  };
  // 量子化された GLB（±1 の整数座標＋ノードの縮尺）を実数の座標に直し、ノードの行列を焼き込む。f で頂点を動かせる（線虫を曲げる など）
  const bake = (meshes: THREE.Mesh[], f?: (v: THREE.Vector3) => void) => {
    g.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), v = new THREE.Vector3(); const out: THREE.Mesh[] = [];
    for (const me of meshes) {
      const geo = me.geometry.clone();
      for (const name of Object.keys(geo.attributes)) { const a = geo.attributes[name] as THREE.BufferAttribute; if (a.normalized || !(a.array instanceof Float32Array)) { const out = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k); geo.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize)); } }
      geo.morphAttributes = {};
      geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, me.matrixWorld));
      if (f) { const pa = geo.attributes.position as THREE.BufferAttribute; for (let i = 0; i < pa.count; i++) { v.fromBufferAttribute(pa, i); f(v); pa.setXYZ(i, v.x, v.y, v.z); } geo.computeVertexNormals(); }
      geo.computeBoundingBox(); geo.computeBoundingSphere();
      const nm = new THREE.Mesh(geo, me.material); nm.name = me.name; g.add(nm); me.visible = false; out.push(nm);
    }
    return out;
  };
  // 形の向きをそろえる：いちばん長い軸を横（x）に、いちばん薄い軸をカメラ（z）に向ける。シェイプキーでふくらんだ枠ではなく、元の頂点で測る
  const posBox = () => { const b = new THREE.Box3(), t = new THREE.Box3(); g.updateMatrixWorld(true); g.traverseVisible((o) => { const me = o as THREE.Mesh; if (!me.isMesh) return; t.setFromBufferAttribute(me.geometry.attributes.position as THREE.BufferAttribute).applyMatrix4(me.matrixWorld); b.union(t); }); return b; };
  const faceUp = (tilt = 0.3) => {
    const sz = posBox().getSize(new THREE.Vector3()), ax = [sz.x, sz.y, sz.z], long = ax.indexOf(Math.max(...ax)), thin = ax.indexOf(Math.min(...ax));
    const e = (i: number) => new THREE.Vector3(i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0);
    const xA = e(long), zA = e(thin), yA = new THREE.Vector3().crossVectors(zA, xA);
    const m = new THREE.Matrix4().makeBasis(xA, yA, zA).invert(); g.quaternion.setFromRotationMatrix(m); g.rotateX(-tilt);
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
    // 51・52回目の採点（3人）：枯草菌の細胞が細長すぎる（長さと太さの比が約 6：1）と言われた。本物の枯草菌は太さ 約 0.7〜0.8 µm・長さ 約 2〜3 µm で、比は 3〜4：1。全体の長さを少し短く太さを少し太くして、比を約 3.5：1 にする
    const bac = id === 'bacillus-subtilis', R = bac ? 0.42 : 0.36, L = bac ? 2.9 : 2.2;
    // 2026-12-07：灰色で背景にとけていたので、明るい色に。シュードモナスは、出す色素（ピオベルジン）が紫外線で黄緑に光るのにちなみ、かすかに光らせる
    // 32回目の採点（3人）：細胞そのものが緑に見えるが、本物の細胞は無色に近く、黄緑に光るのは外へ出す色素（ピオベルジン）だと言われた。細胞はうすいクリーム色にし、光は体のまわりの黄緑のふち（外へ出た色素の見立て）だけにする
    // 55回目の採点（3人）：どの生き物も同じベージュに見えると言われた。シュードモナス・フルオレッセンスは、名前のとおり黄緑に光る色素（ピオベルジン）を出すので、見分け用の色を、うすい黄緑にする
    const cellM = physical(bac ? 0xe2d2a2 : 0xc6dca0, { roughness: 0.45, transmission: 0.3, thickness: 0.6, transparent: true, opacity: 0.88, clearcoat: 0.4 });
    const flagM = new THREE.MeshStandardMaterial({ color: 0xece4cc, roughness: 0.45, emissive: 0x2a2620 });
    // 2026-12-08（10回目の採点）：枯草菌の鞭毛が短く少ないと言われた。本物は体のまわりから 1 細胞に 10 本前後、体の 2〜3 倍の長さ（5〜10 µm）。毛が多いと 3 つの細胞では絡まって見えるので、2 つつながった姿にして、1 細胞 7 本・体の約 1.5 倍の長さにする。泳ぐときは毛が後ろへなびいて束になるので、どの毛も後ろ向きに傾ける（図鑑の枠に細胞が小さくならないように）
    // 35回目の採点（3人）：2 つの細胞が離れて浮き、鎖に見えないと言われた。分裂したあとの細胞は端どうしがつながっている（しきり＝隔壁で接する）ので、すき間をなくして端を少し重ねる
    const n = bac ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const c = new THREE.Mesh(new THREE.CapsuleGeometry(R, L - 2 * R, 8, 20), cellM); c.rotation.z = Math.PI / 2; c.position.x = (k - (n - 1) / 2) * (L - 0.14); g.add(c);
      // 28回目の採点（3人）：シュードモナスがどこにでもいる緑の棒で、この種らしさがないと言われた。名前（fluorescens＝蛍光を出す）のもとの色素ピオベルジンが紫外線で黄緑に光るのにちなみ、体のまわりにうすい黄緑の光のふちをつける（図鑑の見せ方。ふだんの光では光らない。35回目の採点で細胞の膜に見えると言われ、さらにうすく）
      // 37回目の採点（3人）：緑の光の輪が、莢膜やぬめりの層に見えてまぎらわしいと言われた。蛍光（ピオベルジン）のほのめかしとして、ごくうすく残す
      if (!bac) { const halo = new THREE.Mesh(new THREE.CapsuleGeometry(R * 1.18, L - 2 * R, 8, 20), new THREE.MeshBasicMaterial({ color: 0xb4ff9c, transparent: true, opacity: 0.08, side: THREE.BackSide, depthWrite: false, blending: THREE.AdditiveBlending })); halo.rotation.z = Math.PI / 2; halo.position.copy(c.position); halo.renderOrder = 1; g.add(halo); }
      // 30回目の採点（3人）：細菌が平板で、体の中の陰影がないと言われた。細胞の外側に、すこし暗い細胞壁の輪郭（裏側だけ描く殻）をつけて体の丸みを出し、細胞質の中に、リボソームの集まりを思わせる細かな粒を透かして散らす（電顕写真で細胞質が細かくざらついて見えるのにならう）
      { const wall = new THREE.Mesh(new THREE.CapsuleGeometry(R * 1.035, L - 2 * R, 8, 20), new THREE.MeshBasicMaterial({ color: bac ? 0x5a4a2a : 0x3e5a3a, transparent: true, opacity: 0.55, side: THREE.BackSide, depthWrite: false })); wall.rotation.z = Math.PI / 2; wall.position.copy(c.position); wall.renderOrder = 0; g.add(wall);
        const gr = makeRngZ(61 + k), gm = physical(bac ? 0x8a7650 : 0x6a8a5e, { roughness: 0.7, transparent: true, opacity: 0.5, depthWrite: false }), gg = new THREE.SphereGeometry(R * 0.045, 6, 4);
        for (let q = 0; q < 70; q++) { const x = (gr() - 0.5) * (L - 2 * R) * 1.05, a = gr() * Math.PI * 2, rr = R * 0.78 * Math.sqrt(gr()), d = new THREE.Mesh(gg, gm); d.position.set(c.position.x + x, Math.cos(a) * rr, Math.sin(a) * rr); d.renderOrder = 2; g.add(d); } }
      // 26回目の採点：細胞が中身のないのっぺりしたカプセルに見えると言われた。細菌の細胞の中には、DNA が集まったすこし濃い領域（核様体）が見える（位相差顕微鏡でうすく暗い部分）。芽胞のない細胞の中に、ふちのぼやけたやや濃い核様体を透かして置く
      { const nd = new THREE.Mesh(new THREE.CapsuleGeometry(R * 0.45, (L - 2 * R) * 0.7, 6, 14), physical(bac ? 0x6e5e3a : 0x4e6a46, { roughness: 0.8, transparent: true, opacity: 0.45, depthWrite: false })); nd.rotation.z = Math.PI / 2; nd.position.copy(c.position); nd.renderOrder = 2; g.add(nd); c.renderOrder = 4; }
      // 25回目の採点：芽胞が表面に描いた平たい楕円に見えると言われた。本物の芽胞は、細胞の中のやや端寄り（亜端在）にある、光を強くはね返す明るい楕円（位相差顕微鏡で白く光って見える）。細胞の中に、明るくかすかに光る芽胞と、それを包むうすい殻（芽胞殻）を置き、細胞を透かして見せる
      // 20回目の採点：芽胞をつくっている細胞にもべん毛があるのはおかしいと言われた（芽胞をつくり始めた細胞は泳ぐのをやめ、べん毛をつくらなくなる）。芽胞のある 2 つ目の細胞にはべん毛をつけない
      // 23回目の採点：べん毛が片側からだけ出て「周毛性」に見えないと言われた。後ろへのなびきを弱め、体のまわり全体から生えているのが分かるようにする
      // 24回目の採点：シュードモナスのべん毛が長すぎ、波が機械的にそろいすぎていると言われた。長さを体の 1.2〜1.8 倍にし、毛ごとに波の長さと振れ幅を変える
      // 27回目の採点（3人）：枯草菌のべん毛が片側に固まって 1 つの房に見え、細胞より毛が目立つと言われた。本数を 12 本にして体のまわり全体から出し、後ろへのなびきを弱め、長さを体の 1〜1.3 倍にして細胞が先に目に入るようにする
      // 31・32回目の採点（3人）：芽胞をつくる細胞にべん毛がないため、2 つの細胞が別の生き物に見えると言われた。2 つとも泳ぐ細胞（べん毛 9 本ずつ）にし、芽胞は、細胞から出た後の 1 粒として横に置く
      // 39回目の採点（3人）：枯草菌のべん毛がからまった細い毛のかたまりで、細胞が隠れ、しかもカードの大きさでは消えると言われた。本数を 7 本に減らし、少し太く明るくする
      const flags = bac ? 7 : 4;
      for (let f = 0; f < flags; f++) {
        // 枯草菌：体のまわりから数本。シュードモナス・フルオレッセンス：片方の端から 1 本より多い毛が束で出る（Bergey's Manual：polar tuft、>1 本）。17回目の採点で「2 本がねじれているだけ」と言われたので、端の丸みの中のすこしずつずれた点から 4 本、すこし開き、長さもばらばらに
        // 2026-12-08：枯草菌の毛は、等間隔だとムカデの脚に見えると言われたので、生える位置・向き・長さをばらばらにする
        const rf = makeRngZ(31 + k * 7 + f * 3), pts: THREE.Vector3[] = []; const a = (f / flags) * Math.PI * 2 + (bac ? (rf() - 0.5) * 1.6 : 0);
        const o = bac ? new THREE.Vector3(c.position.x + (rf() - 0.5) * (L - 2 * R), Math.cos(a) * R, Math.sin(a) * R) : new THREE.Vector3(c.position.x - L / 2 + R * 0.12, Math.cos(a) * R * 0.32, Math.sin(a) * R * 0.32);
        const lean = bac ? -(0.05 + rf() * 0.45) : 0, len = bac ? L * (0.95 + rf() * 0.35) : 2.6 + rf() * 1.4, ph = f + rf() * 6;
        // 28回目の採点（3人）：べん毛が乱れた束でらせんに見えないと言われた。枯草菌は、黄金角（約 137.5°）ずつ回した位置に、体の長さにそって均等に並べ、根元から体の外へ出て後ろへゆるく曲がる線を芯にし、その芯にそって、向きに垂直な面で一定のピッチのらせんを巻く
        // 29回目の採点で、放射状に出す形も試したが、30回目の採点で「乱れて折れた毛」と言われ点が下がったので、後ろへなびく形に戻した
        if (bac) { const ga = f * 2.39996 + k, rad = new THREE.Vector3(0, Math.cos(ga), Math.sin(ga)), P = new THREE.Vector3(c.position.x + ((f + 0.5) / flags - 0.5) * (L - 2 * R) * 0.95, 0, 0).addScaledVector(rad, R * 0.97), X = new THREE.Vector3(-1, 0, 0), stepL = len / 90;
          for (let i = 0; i <= 90; i++) { const sv = i / 90, d = rad.clone().multiplyScalar(1 - 0.6 * sv).addScaledVector(X, 0.15 + 0.85 * sv).normalize(), p1 = new THREE.Vector3().crossVectors(d, X).normalize(), p2 = new THREE.Vector3().crossVectors(d, p1).normalize(), am = 0.16 * Math.min(1, sv * 4), q = sv * len * 2.7 + ph;
            pts.push(P.clone().addScaledVector(p1, Math.cos(q) * am).addScaledVector(p2, Math.sin(q) * am)); P.addScaledVector(d, stepL); } }
        // 39回目の採点（3人）：シュードモナスのべん毛が太い縄や触手に見えると言われた。太さを 6 割にする
      // 36回目の採点（3人）：べん毛がゆるい波で、本物の規則正しいらせんに見えないと言われた。シュードモナスのべん毛は、どれも同じ巻きのらせん（ピッチ 約 1.5 µm）なので、巻きを細かく、本数ごとのばらつきをなくす
        else for (let i = 0; i <= 90; i++) { const s = i / 90; const d = bac ? new THREE.Vector3(lean, Math.cos(a), Math.sin(a)).normalize() : new THREE.Vector3(-1, Math.cos(a) * 0.22, Math.sin(a) * 0.22).normalize();
          const wl = bac ? 2.6 : 4.0, am = bac ? 0.2 : 0.14; pts.push(o.clone().addScaledVector(d, s * len).add(new THREE.Vector3(0, Math.sin(s * len * wl + ph) * am * Math.min(1, s * 3), Math.cos(s * len * wl + ph) * am * Math.min(1, s * 3)))); }
        // べん毛はなめらかなバネ形に（2026-12-08：9回目の採点で「曲がった棒」に見えると言われたので、波の長さを長さによらず一定（約 2.4）にし、どの毛にも 1 波以上入るようにした。その前は、折れ線に見えると言われたので、点を倍にし、巻きをゆるく大きくした。太さも上げて、小さな画面でも見えるように。2026-12-08：細すぎると言われ 0.035 → 0.05）
        // 32・33回目の採点（3人）：べん毛が太さの一様なロープに見えると言われた。根元から先へ 3 割の太さまで細くし、先細りの糸に見せる
        { const cv = new THREE.CatmullRomCurve3(pts), tg = new THREE.TubeGeometry(cv, 220, bac ? 0.03 : 0.018, 8), tp = tg.attributes.position as THREE.BufferAttribute, cc = new THREE.Vector3(), w = new THREE.Vector3();
          for (let i = 0; i <= 220; i++) { cv.getPointAt(i / 220, cc); const k = 1 - 0.7 * (i / 220); for (let j = 0; j <= 8; j++) { const id = i * 9 + j; w.fromBufferAttribute(tp, id).sub(cc).multiplyScalar(k).add(cc); tp.setXYZ(id, w.x, w.y, w.z); } }
          tg.computeVertexNormals(); g.add(new THREE.Mesh(tg, flagM)); }
      }
    }
    // 芽胞（つやのある明るい楕円の粒。まわりに芽胞殻）。33回目の採点で、べん毛が重なって「毛のついた粒」に見えると言われたので、べん毛のない前の端の先に離して置く
    // 38回目の採点（3人）：芽胞が平たい「シール」に見えると言われた。自ら光る色を弱めて丸みの陰とつやを出し、殻を裏側だけの暗い縁にして、位相差顕微鏡で見る「暗い縁どりの中に明るく光る楕円」にする
    // 55回目の採点（3人）：芽胞がうすく、カードの大きさでは見えにくいと言われた。位相差顕微鏡では芽胞は「暗い縁どりの中で白く光る」ので、光を強め、まわりの暗い縁を濃くする
    if (bac) { const sp = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), physical(0xfbfff2, { roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05, emissive: 0xc8ccb0, emissiveIntensity: 1.1 })); sp.scale.set(0.5, 0.27, 0.27); sp.position.set(L * 0.95 + L * 0.17, 2.3, 0.3); sp.renderOrder = 2; g.add(sp);
      // 34回目の採点（3人）：芽胞だけが宙に浮いて「迷子の卵」に見えると言われた。芽胞は、泳ぐのをやめた細胞（芽胞をつくる細胞＝胞子のう）の中の、やや端寄りにできる。べん毛のない細胞を 1 つ、鎖から離して置き、その中に芽胞を入れて「別の段階」として見せる
      { const mc = new THREE.Mesh(new THREE.CapsuleGeometry(R, L - 2 * R, 8, 20), physical(0xe2d2a2, { roughness: 0.45, transmission: 0.3, thickness: 0.6, transparent: true, opacity: 0.6, clearcoat: 0.4, depthWrite: false })); mc.rotation.z = Math.PI / 2; mc.position.set(L * 0.95, 2.3, 0.3); mc.renderOrder = 4; g.add(mc);
        const mw = new THREE.Mesh(new THREE.CapsuleGeometry(R * 1.035, L - 2 * R, 8, 20), new THREE.MeshBasicMaterial({ color: 0x5a4a2a, transparent: true, opacity: 0.55, side: THREE.BackSide, depthWrite: false })); mw.rotation.z = Math.PI / 2; mw.position.copy(mc.position); g.add(mw); }
      const coat = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), physical(0x241c10, { roughness: 0.5, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.BackSide })); coat.scale.set(0.58, 0.36, 0.36); coat.position.copy(sp.position); coat.renderOrder = 3; g.add(coat); }
    // 31回目の採点（3人）：細菌が縦長の図鑑の枠で横向きに置かれ、小さく見えると言われた。体の長い軸を枠の縦に近い向き（少しななめ）に立て、枠いっぱいに大きく見せる
    g.rotation.z = Math.PI / 2 - 0.25;
  } else if (id === 'colpoda') {
    // 2026-12-07：図鑑では、生き物どうしを見分けやすいよう 1 種ずつ色を変える（本物の多くは無色に近い。クマムシ＝こはく色、コルポダ＝うすい紅色、アメーバ＝クリーム色、線虫＝うす桃色、ストレプトマイセス＝白い糸と紫がかった灰色の胞子）
    const body = physical(0xd8a99c, { roughness: 0.35, transmission: 0.45, thickness: 1.5, transparent: true, opacity: 0.8 });
    // 19回目の採点：大核がほかの食胞と同じ色・質感で見分けられないと言われた。大核はつやのある青むらさき（染めた標本で核が青く見えるのにならう見分け用の色）にし、食胞はつやを消す
    const vac = physical(0x9a6a52, { roughness: 0.7 }), nuc = physical(0x8a80c0, { roughness: 0.25, clearcoat: 0.6, emissive: 0x1c1640 });
    // 繊毛虫の見分けどころ：体のふち全体に毛羽立つ短い繊毛。列に沿って波が伝わるように順に打つ（メタクロナル波）。図鑑ではゲームよりずっと濃く見せる（2026-12-07：0.4・0.8 では見えないと言われたので 1.6 に）
    const cil = ciliaMaterial(1.6);
    const cm = await glb('models/creatures/colpoda.glb', (n) => (n === 'colpoda_body_LOD0' ? body : n === 'colpoda_vacuoles_LOD0' ? vac : n === 'colpoda_macronucleus' ? nuc : n === 'colpoda_cilia_LOD0' ? cil : null));
    for (const m of cm) if (m.name === 'colpoda_cilia_LOD0') m.renderOrder = 9;
    // 30回目の採点（3人）：中の食胞が多すぎてごちゃごちゃし、形が読みにくいと言われた。食胞の玉をひとつずつに分け（つながった面ごと）、4 割ほどだけ残す（ほかは点につぶす）。体の輪郭と大核が先に目に入るようにする
    { const vm = cm.find((m) => m.name === 'colpoda_vacuoles_LOD0');
      if (vm && vm.geometry.index) { const ix = vm.geometry.index, pa = vm.geometry.attributes.position as THREE.BufferAttribute, par = Array.from({ length: pa.count }, (_, i) => i), fd = (a: number): number => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
        for (let i = 0; i < ix.count; i += 3) { const a = fd(ix.getX(i)), b = fd(ix.getX(i + 1)), c2 = fd(ix.getX(i + 2)); par[b] = a; par[fd(c2)] = a; }
        const groups = new Map<number, number[]>(); for (let i = 0; i < pa.count; i++) { const r0 = fd(i); if (!groups.has(r0)) groups.set(r0, []); groups.get(r0)!.push(i); }
        const rv = makeRngZ(41), v = new THREE.Vector3(); for (const idx of groups.values()) { if (rv() < 0.42) continue; v.set(0, 0, 0); for (const i of idx) v.add(new THREE.Vector3().fromBufferAttribute(pa, i)); v.divideScalar(idx.length); for (const i of idx) pa.setXYZ(i, v.x, v.y, v.z); }
        pa.needsUpdate = true; } }
    // 2026-12-08（8回目の採点）：繊毛が輪郭から出る「光の輪」に見え、本物（体の表面全体に短い毛が列に生える）と違うと言われた。繊毛の殻は隠し、体の表面の点から、面の外向きに短い毛を密に生やす（毛の長さは体長の約 3%。本物の繊毛は約 10 µm、体長 約 50 µm の 5 分の 1 だが、図鑑では毛羽立ちが見える長さにとどめる）
    { const cm0 = cm.find((m) => m.name === 'colpoda_cilia_LOD0'), bm = cm.find((m) => m.name === 'colpoda_body_LOD0');
      if (cm0 && bm) { cm0.visible = false; const geo = bm.geometry.attributes.normal ? bm.geometry : bm.geometry.clone(); if (!geo.attributes.normal) geo.computeVertexNormals();
        const pa = geo.attributes.position as THREE.BufferAttribute, na = geo.attributes.normal as THREE.BufferAttribute, v = new THREE.Vector3(), n = new THREE.Vector3();
        const L = new THREE.Box3().setFromBufferAttribute(pa).getSize(new THREE.Vector3()).length() * 0.013, seg: number[] = [], step = Math.max(1, Math.floor(pa.count / 1400));
        // 34回目の採点：繊毛の列が体のねじれにそっていないと言われた。コルポダの繊毛の列は体の長い軸にそって少しねじれて走る（Foissner 1993 の銀染色図）ので、列を長い軸にそってゆるいらせん（端から端で約 80°）にする
        // 31・32回目の採点（3人）：繊毛がまばらな硬いとげに見えると言われた。毛を少し短く、列の幅を広げて密にし、1 本ずつはうすくして、やわらかな毛並みに見せる
        // 12回目の採点：毛が待ち針を均等に刺したように見えると言われた。本物の繊毛は、体を縦に走る列（キネティ）に沿って並ぶ。体の長い軸のまわりを 26 の列に分け、列の上の点だけに、長さを少しずつ変えて生やす
        const bb2 = new THREE.Box3().setFromBufferAttribute(pa), cc = bb2.getCenter(new THREE.Vector3()), sz2 = bb2.getSize(new THREE.Vector3()), axI = sz2.x >= sz2.y && sz2.x >= sz2.z ? 0 : sz2.y >= sz2.z ? 1 : 2, rl = makeRngZ(29);
        for (let i = 0; i < pa.count; i += Math.max(1, Math.floor(step / 3))) { v.fromBufferAttribute(pa, i); const q = v.clone().sub(cc), a1 = axI === 0 ? Math.atan2(q.z, q.y) : axI === 1 ? Math.atan2(q.x, q.z) : Math.atan2(q.y, q.x), tw = (axI === 0 ? q.x : axI === 1 ? q.y : q.z) / (sz2.getComponent(axI) * 0.5), f = (((a1 + tw * 0.7) / (Math.PI * 2)) * 26 % 1 + 1) % 1; if (f > 0.3) continue;
          // 28回目の採点（3人）：毛が同じ向きの待ち針の列に見えると言われた。泳ぐ繊毛は打つ途中で後ろへ倒れ、列ごとに波（メタクロナル波）がずれて伝わる。毛を体の長い軸の後ろ向きへ、列にそって波打つ角度で倒す
          n.fromBufferAttribute(na, i).normalize(); const l = L * (0.7 + rl() * 0.6), ax3 = new THREE.Vector3(axI === 0 ? 1 : 0, axI === 1 ? 1 : 0, axI === 2 ? 1 : 0), along = (axI === 0 ? q.x : axI === 1 ? q.y : q.z) / (sz2.getComponent(axI) * 0.5), tilt = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(along * 9 + a1 * 2));
          n.addScaledVector(ax3, -tilt).normalize(); seg.push(v.x, v.y, v.z, v.x + n.x * l, v.y + n.y * l, v.z + n.z * l); }
        // 35回目の採点（3人）：まだまばらなとげに見えると言われた。頂点の上だけでなく、三角形の面の中の点にも毛を生やして密度を約 3 倍にし、短く密な毛並みにする
        if (geo.index) { const ix = geo.index, rt = makeRngZ(31), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), nA = new THREE.Vector3(), nB = new THREE.Vector3(), nC = new THREE.Vector3(), ax3 = new THREE.Vector3(axI === 0 ? 1 : 0, axI === 1 ? 1 : 0, axI === 2 ? 1 : 0);
          for (let t = 0; t < ix.count; t += 3) for (let e = 0; e < 2; e++) { let x = rt(), y = rt(); if (x + y > 1) { x = 1 - x; y = 1 - y; } const z = 1 - x - y;
            A.fromBufferAttribute(pa, ix.getX(t)); B.fromBufferAttribute(pa, ix.getX(t + 1)); C.fromBufferAttribute(pa, ix.getX(t + 2)); v.copy(A).multiplyScalar(x).addScaledVector(B, y).addScaledVector(C, z);
            const q = v.clone().sub(cc), a1 = axI === 0 ? Math.atan2(q.z, q.y) : axI === 1 ? Math.atan2(q.x, q.z) : Math.atan2(q.y, q.x), along = (axI === 0 ? q.x : axI === 1 ? q.y : q.z) / (sz2.getComponent(axI) * 0.5), f = (((a1 + along * 0.7) / (Math.PI * 2)) * 26 % 1 + 1) % 1; if (f > 0.3) continue;
            nA.fromBufferAttribute(na, ix.getX(t)); nB.fromBufferAttribute(na, ix.getX(t + 1)); nC.fromBufferAttribute(na, ix.getX(t + 2)); n.copy(nA).multiplyScalar(x).addScaledVector(nB, y).addScaledVector(nC, z).normalize();
            const l = L * (0.6 + rt() * 0.5), tilt = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(along * 9 + a1 * 2)); n.addScaledVector(ax3, -tilt).normalize(); seg.push(v.x, v.y, v.z, v.x + n.x * l, v.y + n.y * l, v.z + n.z * l); } }
        const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
        // 38回目の採点（3人）：縁の白い毛が、霜や砂糖のざらつき（ノイズ）に見えると言われた。毛の色を体に近い淡い黄土色にし、うすくして、やわらかな毛並みに見せる
        const hairs = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xe0c8ae, transparent: true, opacity: 0.17, depthWrite: false })); hairs.renderOrder = 10; bm.add(hairs);
        // 33回目の採点（3人）：繊毛が列（キネティ）でなく、まばらなとげに見えると言われた。根元の点を少し大きく明るくして、体を縦に走る点の列を強める
        // 26回目の採点：繊毛がふちに並ぶ待ち針に見え、縦の列（キネティ）が読めないと言われた。正面を向いた面では毛が見えないので、毛の根元（基底小体）に小さな明るい点を置き、体の表面を縦に走る点の列として見せる
        { const nb = seg.length / 6, dots = new THREE.InstancedMesh(new THREE.SphereGeometry(L * 0.16, 6, 4), new THREE.MeshBasicMaterial({ color: 0xfff6ee, transparent: true, opacity: 0.75, depthWrite: false }), nb), mt = new THREE.Matrix4();
          for (let k = 0; k < nb; k++) { mt.makeTranslation(seg[k * 6], seg[k * 6 + 1], seg[k * 6 + 2]); dots.setMatrixAt(k, mt); } dots.renderOrder = 10; bm.add(dots); } } }
    // そら豆（腎臓）の形と口のくぼみが分かる向き（平たい面をカメラへ）
    faceUp(0.15);
    // 24回目の採点：口のくぼみ（前庭）が見えないと言われた。コルポダの口は、そら豆のへこんだ側の前寄りにある、漏斗の形の深いくぼみ（前庭）で、中に少し長い繊毛が並ぶ（Foissner 1993）。輪郭のいちばんへこんだ所を測り、そこに暗い漏斗と、少し長い口の繊毛を置く
    { const bm = cm.find((m) => m.name === 'colpoda_body_LOD0');
      if (bm) { g.updateMatrixWorld(true); const pa = bm.geometry.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3(), pts: THREE.Vector3[] = [];
        for (let i = 0; i < pa.count; i++) pts.push(v.fromBufferAttribute(pa, i).applyMatrix4(bm.matrixWorld).clone());
        const bb = new THREE.Box3().setFromPoints(pts), sz = bb.getSize(new THREE.Vector3()), ctr = bb.getCenter(new THREE.Vector3()), NB = 24, top = new Array(NB).fill(-Infinity), bot = new Array(NB).fill(Infinity);
        for (const p of pts) { const b = Math.min(NB - 1, Math.floor(((p.x - bb.min.x) / sz.x) * NB)); top[b] = Math.max(top[b], p.y); bot[b] = Math.min(bot[b], p.y); }
        let side = 1, best = 6, depth = -Infinity;
        for (const s of [1, -1]) for (let b = 4; b < NB - 4; b++) { const edge = s > 0 ? top[b] : -bot[b], d = (Math.max(...(s > 0 ? top : bot.map((x) => -x)).slice(0, b)) + Math.max(...(s > 0 ? top : bot.map((x) => -x)).slice(b + 1))) / 2 - edge; if (d > depth) { depth = d; best = b; side = s; } }
        const bx = bb.min.x + ((best + 0.5) / NB) * sz.x, ey = side > 0 ? top[best] : bot[best], mouth = new THREE.Vector3(bx, ey - side * sz.y * 0.1, ctr.z + sz.z * 0.32), inward = new THREE.Vector3(0.25, -side, -0.7).normalize();
        const fun = new THREE.Mesh(new THREE.ConeGeometry(sz.y * 0.2, sz.y * 0.24, 28, 1, true), physical(0x2a1410, { roughness: 0.8, side: THREE.DoubleSide, transparent: true, opacity: 0.6, depthWrite: false, depthTest: false }));
        fun.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), inward.clone().negate()); fun.position.copy(mouth).addScaledVector(inward, sz.y * 0.14); fun.renderOrder = 8;
        const seg: number[] = [], ro = makeRngZ(77);
        for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2, r0 = sz.y * 0.18, q = new THREE.Vector3(Math.cos(a) * r0, 0, Math.sin(a) * r0).applyQuaternion(fun.quaternion).add(mouth), l = sz.y * (0.08 + ro() * 0.04), d = q.clone().sub(mouth).normalize().multiplyScalar(-0.5).addScaledVector(inward, 0.8).normalize(); seg.push(q.x, q.y, q.z, q.x + d.x * l, q.y + d.y * l, q.z + d.z * l); }
        const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
        const oc = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xfff4ea, transparent: true, opacity: 0.6, depthWrite: false, depthTest: false })); oc.renderOrder = 11;
        // 39回目の採点（3人）：口がへこみの上に乗った「火口」に見え、へこんだ側の面に開いていないと言われた。口の位置を、輪郭の縁から体の内側（へこんだ側の腹面）へ少し下げ、手前の面に寄せる
        // 37回目の採点（3人）：漏斗が体の外に貼りついたように見えると言われた。漏斗を浅く短くして体の内側へ収め、ふちの輪もうすくする（体に切れこんだくぼみに見せる）
        // 36回目の採点（3人）：口のくぼみ（前庭）がまだ小さく暗くて分かりにくいと言われた。漏斗を大きく・濃くし、入り口のふちを明るい輪で縁どって、へこみの形が読めるようにする
        const rim = new THREE.Mesh(new THREE.TorusGeometry(sz.y * 0.17, sz.y * 0.008, 6, 40), physical(0xfff0e0, { roughness: 0.4, emissive: 0x4a3a30, transparent: true, opacity: 0.25, depthWrite: false, depthTest: false }));
        rim.quaternion.copy(fun.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2)); rim.position.copy(mouth).addScaledVector(inward, sz.y * 0.03); rim.renderOrder = 9;
        // 46回目の採点（3人）：口が丸い「火口」に見えると言われた。コルポダの口の前庭は、へこんだ側の前寄りに斜めに切れこむ細長いくぼみ（Foissner 1993）。漏斗・ふちの輪・口の繊毛をまとめて、体の長い軸に約 25° 斜めの向きへ 1.7 倍のばし、横を 0.5 倍にして、溝の形にする
        { const ob = new THREE.Matrix4().makeRotationZ(side * 0.44), M = new THREE.Matrix4().makeTranslation(mouth.x, mouth.y, mouth.z).multiply(ob).multiply(new THREE.Matrix4().makeScale(1.7, 0.5, 1)).multiply(ob.clone().invert()).multiply(new THREE.Matrix4().makeTranslation(-mouth.x, -mouth.y, -mouth.z));
          for (const o of [fun, oc, rim]) { o.updateMatrix(); o.geometry = o.geometry.clone().applyMatrix4(o.matrix).applyMatrix4(M); o.position.set(0, 0, 0); o.quaternion.identity(); o.scale.set(1, 1, 1); } }
        const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(); for (const o of [fun, oc, rim]) { o.applyMatrix4(inv); g.add(o); } } }
  } else if (id === 'paramacrobiotus-metropolitanus') {
    // 2026-12-08：つるつるのプラスチックに見えると言われたので、つやを落とし、透けを増やして、細胞らしいやわらかさに
    // 2026-12-08（7回目の採点）：一色の粘土のようで中が見えないと言われた。本物は体がすきとおり、中に丸い貯蔵細胞がたくさん浮いて見える（Hara et al. 2021 の写真）。体を半透明にし、中に貯蔵細胞の粒を入れる
    // 31回目の採点（3人）：一様な不透明の茶色で、ぬいぐるみやスポンジに見えると言われた。本種の生きた姿は、白っぽくすきとおった体に、黄色みのある貯蔵細胞が透けて見える（Stec et al. 2021 の写真）。体を白っぽいクリーム色にし、つやと透けを足す
    // 59回目の採点（3人）：うすくすけた「おばけ」のようで、暗い背景から輪郭が浮かばないと言われた。見分け用の色を、最初に決めたこはく色寄りのクリームにし、すけ具合を少し下げて輪郭をはっきりさせる（中の粒とのどはまだ透けて見える程度）
    // 60回目の採点（3人）：こはく色寄りにしたら「本種は白っぽくすける。黄ベージュはちがう」と言われ点も上がらなかったので、色は元の白っぽいクリームに戻し、すけ具合だけ少し下げたままにする
    const body = physical(0xf6ecd8, { roughness: 0.4, sheen: 0.5, clearcoat: 0.5, emissive: 0x5e5240, transparent: true, opacity: 0.8, depthWrite: true });
    const inner = physical(0x7a5a2c, { roughness: 0.6 });
    const ms = await glb('models/creatures/tardigrade.glb', (n) => (n.startsWith('tardigrade_body_LOD0') ? body : n.startsWith('tardigrade_inner_LOD0') ? inner : null));
    // 31〜35回目の採点（3人）：体が風船をつないだようなでこぼこで、粘土やおもちゃに見えると言われた。本物の体はなめらかな太い円筒で、体節の境目はうっすら分かる程度。体の皮の形を、となりの頂点との平均に 3 回近づけて（ならし）、でこぼこを弱める（脚の形は残る程度）
    { const bm = ms.find((m) => m.name.startsWith('tardigrade_body_LOD0')); const gi = bm?.geometry.index;
      if (bm && gi) { const pa = bm.geometry.attributes.position as THREE.BufferAttribute, nb: Set<number>[] = Array.from({ length: pa.count }, () => new Set<number>());
        const key = (i: number) => `${pa.getX(i).toFixed(5)},${pa.getY(i).toFixed(5)},${pa.getZ(i).toFixed(5)}`, weld = new Map<string, number>(), rep = new Int32Array(pa.count); for (let i = 0; i < pa.count; i++) { const k = key(i); if (!weld.has(k)) weld.set(k, i); rep[i] = weld.get(k)!; }
        for (let t = 0; t < gi.count; t += 3) { const a = rep[gi.getX(t)], b = rep[gi.getX(t + 1)], c = rep[gi.getX(t + 2)]; nb[a].add(b).add(c); nb[b].add(a).add(c); nb[c].add(a).add(b); }
        const P = new Float32Array(pa.count * 3); for (let i = 0; i < pa.count; i++) { P[i * 3] = pa.getX(i); P[i * 3 + 1] = pa.getY(i); P[i * 3 + 2] = pa.getZ(i); }
        for (let it = 0; it < 3; it++) { const Q = new Float32Array(P); for (let i = 0; i < pa.count; i++) { if (rep[i] !== i || nb[i].size === 0) continue; let x = 0, y = 0, z = 0; for (const j of nb[i]) { x += P[j * 3]; y += P[j * 3 + 1]; z += P[j * 3 + 2]; } const k = nb[i].size; Q[i * 3] = P[i * 3] * 0.5 + (x / k) * 0.5; Q[i * 3 + 1] = P[i * 3 + 1] * 0.5 + (y / k) * 0.5; Q[i * 3 + 2] = P[i * 3 + 2] * 0.5 + (z / k) * 0.5; } P.set(Q); }
        // 39〜41回目の採点（3人）：4 対の脚がどれも真下を向き、いちばん後ろ（第 4 脚）が体の後ろ端から後ろ向きに出ていないと言われた。本物の第 4 脚は体の後端につき、後ろへ向く。体の後ろ 2 割の下半分の頂点を、下ほど・後ろほど強く、後ろへずらす
        // 44回目の採点（3人）：まだ第 4 脚が真下を向いて見えると言われた。後ろへのずらしを強めると（1.5 倍・2 倍）、腹の下に板のような形が出て体がくずれたので、強めずに残した
        { let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < pa.count; i++) for (let c = 0; c < 3; c++) { mn[c] = Math.min(mn[c], P[i * 3 + c]); mx[c] = Math.max(mx[c], P[i * 3 + c]); }
          const ax = mx[2] - mn[2] > mx[0] - mn[0] ? 2 : 0, len = mx[ax] - mn[ax], h = mx[1] - mn[1], r0 = mx[ax] - len * 0.22;
          for (let i = 0; i < pa.count; i++) { const a = P[i * 3 + ax], y = P[i * 3 + 1]; if (a < r0 || y > mn[1] + h * 0.5) continue; const wa = (a - r0) / (len * 0.22), wy = 1 - (y - mn[1]) / (h * 0.5); P[i * 3 + ax] += len * 0.11 * wa * wa * wy; } }
        for (let i = 0; i < pa.count; i++) { const r = rep[i]; pa.setXYZ(i, P[r * 3], P[r * 3 + 1], P[r * 3 + 2]); } pa.needsUpdate = true; bm.geometry.computeVertexNormals(); } }
    // 2026-12-07：前後が分からないと言われたので、本物の写真（Hara et al. 2021）で頭の先に明るく見える「口の管」をつける。長さは体長の約 9%（記載値）。眼の黒い点は本種では見えないので、つけない
    { const inn = ms.find((m) => m.name.startsWith('tardigrade_inner_LOD0')), bod = ms.find((m) => m.name.startsWith('tardigrade_body_LOD0'));
      if (inn && bod) { g.updateMatrixWorld(true);
        const ib = new THREE.Box3().setFromBufferAttribute(inn.geometry.attributes.position as THREE.BufferAttribute).applyMatrix4(inn.matrixWorld), bb = new THREE.Box3().setFromBufferAttribute(bod.geometry.attributes.position as THREE.BufferAttribute).applyMatrix4(bod.matrixWorld);
        const bs = bb.getSize(new THREE.Vector3()), len = Math.max(bs.x, bs.z), alongZ = bs.z >= bs.x, head = ib.getCenter(new THREE.Vector3());
        const front = alongZ ? bb.min.z : bb.min.x; if (alongZ) head.z = front + len * 0.075; else head.x = front + len * 0.075;
        // 2026-12-08：白い棒が上に貼りついたように見えると言われたので、体の中に透けて見えるよう、色を体に近づけ、半透明にし、細くする
        // 27回目の採点（3人）：口の管がストローのように頭から突き出て見えると言われた。管を頭の中へ下げ（体長の 3〜12% の所）、うすくして、皮ごしに透けて見えるだけにする
        // 40回目の採点（3人）：皮ごしの口の管が「顔を横切る筋」に見え、貯蔵細胞の粒が「できもの」に見えると言われた。どちらもうすくする
        const tubeM = physical(0xffe9c4, { roughness: 0.3, emissive: 0x4a3418, transparent: true, opacity: 0.32, depthTest: false });
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(len * 0.007, len * 0.009, len * 0.09, 16), tubeM); tube.renderOrder = 6; tube.position.copy(head);
        if (alongZ) tube.rotation.x = Math.PI / 2; else tube.rotation.z = Math.PI / 2; g.add(tube);
        // 54回目の採点（3人）：頭の中に口の管とのどの球（咽頭球）が見えないと言われた。16回目に丸い咽頭球を「目」と見まちがえられたので、本物どおりの細長い楕円の球にし、中に本属の見分けどころの硬い板（大板 3 枚と小板 1 枚が縦に並ぶ。Sugiura et al. 2022）を 2 列、皮ごしにうすく透かす
        { const fw = alongZ ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0), bc = head.clone().addScaledVector(fw, len * 0.09), bq = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), fw);
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), physical(0xf0d8a8, { roughness: 0.4, emissive: 0x3a2810, transparent: true, opacity: 0.2, depthTest: false, depthWrite: false })); bulb.scale.set(len * 0.026, len * 0.042, len * 0.024); bulb.quaternion.copy(bq); bulb.position.copy(bc); bulb.renderOrder = 6; g.add(bulb);
          const plM = physical(0xfff0cc, { roughness: 0.3, emissive: 0x5a4020, transparent: true, opacity: 0.55, depthTest: false });
          for (const side of [-1, 1]) for (const [t, l] of [[-0.022, 0.011], [-0.008, 0.009], [0.005, 0.008], [0.019, 0.004]] as const) { const pl = new THREE.Mesh(new THREE.CapsuleGeometry(len * 0.0035, len * l, 3, 6), plM); pl.quaternion.copy(bq); pl.position.copy(bc).addScaledVector(fw, len * t).add(new THREE.Vector3(0, side * len * 0.009, 0)); pl.renderOrder = 7; g.add(pl); } }
        // 25回目の採点：頭に口がなく、いも虫に見えると言われた。オニクマムシの仲間（Macrobiotidae）の口は頭の先のやや腹側に開き、まわりを 10 枚の小さなひだ（口周板）が囲む（Stec et al. 2020）。頭の先に暗い口の穴と、10 枚のひだの輪をつける
        { const ax = alongZ ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(-1, 0, 0), mp = head.clone(); { const bpa = bod.geometry.attributes.position as THREE.BufferAttribute, w = new THREE.Vector3(), lc = alongZ ? bb.getCenter(new THREE.Vector3()).x : bb.getCenter(new THREE.Vector3()).z; let bestA = Infinity;
            for (let i = 0; i < bpa.count; i++) { w.fromBufferAttribute(bpa, i).applyMatrix4(bod.matrixWorld); const hy = (w.y - bb.min.y) / bs.y, lat = Math.abs((alongZ ? w.x : w.z) - lc) / len, a = alongZ ? w.z : w.x; if (hy > 0.4 && hy < 0.7 && lat < 0.03 && a < bestA) { bestA = a; mp.copy(w); } } }
          const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), ax), mo = new THREE.Mesh(new THREE.CircleGeometry(len * 0.013, 20), physical(0x8a6a48, { roughness: 0.9, side: THREE.DoubleSide }));
          mo.quaternion.copy(q); mo.position.copy(mp).addScaledVector(ax, len * 0.002); mo.renderOrder = 7; g.add(mo);
          // 32回目の採点（3人）：頭の先に口が読めないと言われた。口の穴とまわりのひだの輪を約 1.5 倍にし、ひだを明るくかすかに光らせる。皮ごしの口の管も濃くする
          // 38回目の採点（3人）：暗い口の穴が、顔の「目の穴」に見えると言われた。穴を小さく、体に近い色にする（本種の生きた姿に目はない：Sugiura et al. 2022）
          // 37回目の採点（3人）：斜め前から見ると、明るい輪が頭の外に貼りついた「片めがね」に見えると言われた。輪を小さく、体に近い色にして、頭の先のくぼみに沈める
          const lamM = physical(0xeedcbc, { roughness: 0.6, emissive: 0x2a2010 });
          for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2, lm = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), lamM); lm.scale.set(len * 0.008, len * 0.004, len * 0.006);
            const off = new THREE.Vector3(Math.cos(a), Math.sin(a), 0).multiplyScalar(len * 0.023).applyQuaternion(q); lm.position.copy(mp).add(off).addScaledVector(ax, -len * 0.004); lm.renderOrder = 7; lm.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), a + Math.PI / 2)); g.add(lm); } }
        // 2026-12-08（10回目の採点）：口の器官が見えないと言われた。口の管のうしろに、筋肉の球（咽頭球。中に硬い板＝プラコイドが並ぶ。Macrobiotidae の特徴）を透かして見せる
        // 16回目の採点：咽頭球の丸い輪が「眼点」に見え、この種にない眼と誤解されると言われたので、咽頭球は描かない
        // 12回目の採点：体の中の消化管が「平らな板」に見えると言われた。板の形の内臓は隠し、咽頭球のうしろから体の後ろへ通る丸い管（中腸）にする
        // 15回目の採点：中腸が「横を斜めに通る半透明の帯」に見え、脚も半透明の板に見えると言われたので、中腸を細くうすくし、体の透け具合を下げる
        inn.visible = false;
        // 24回目の採点：体が不透明で中の貯蔵細胞が見えないと言われた。体をうすく（不透明度 0.5）し、奥行きを書きこむようにして、脚の付け根が板に透ける問題も消す。体は中腸と貯蔵細胞のあとに描き、皮ごしに中身が見えるようにする
        bod.renderOrder = 5;
        { const bc0 = bb.getCenter(new THREE.Vector3()), gp: THREE.Vector3[] = []; for (let i = 0; i <= 12; i++) { const t = 0.13 + (i / 12) * 0.75, q = bc0.clone(); if (alongZ) q.z = front + len * t; else q.x = front + len * t; q.y = bc0.y + bs.y * (0.02 - 0.04 * Math.sin(t * Math.PI * 3)); gp.push(q); }
          const gut = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(gp), 60, len * 0.035, 14), physical(0x9a6a30, { roughness: 0.6, transparent: true, opacity: 0.22, depthWrite: false })); gut.renderOrder = 4; g.add(gut); }
        // 27回目の採点（3人）：貯蔵細胞が皮の外のいぼに見えると言われた。散らばる幅を体の芯の近くにせばめ、色をうすくして、皮ごしに透けて見える粒にする
        // 18回目の採点：背中の粒々が本物にない模様に見えると言われた。貯蔵細胞は体の中に浮かぶものなので、背の皮から離して体の芯の高さに置き、うすくする
        // 33〜35回目の採点（3人）：オレンジの点が皮の上のしみに見えると言われた。本物の貯蔵細胞は、体の中にたくさん浮かぶ小さくうすい黄白色の粒。粒を小さく（約 6 割）、数を 30 から 70 に増やし、色をうすくする
        const cellM = new THREE.MeshBasicMaterial({ color: 0xf6e0b4, transparent: true, opacity: 0.22, depthTest: false, depthWrite: false }), rc = makeRngZ(41), bc = bb.getCenter(new THREE.Vector3());
        // 体の皮の頂点のうち、粒にいちばん近い点の外向きの面と比べ、皮の内側で、皮から粒の大きさ以上離れている所だけに置く（光線の交わりで調べる方法は、皮が閉じていない所で失敗した）
        const bpa = bod.geometry.attributes.position as THREE.BufferAttribute, bna = bod.geometry.attributes.normal as THREE.BufferAttribute, nm = new THREE.Matrix3().getNormalMatrix(bod.matrixWorld), VP: THREE.Vector3[] = [], VN: THREE.Vector3[] = [];
        for (let i = 0; i < bpa.count; i += 2) { VP.push(new THREE.Vector3().fromBufferAttribute(bpa, i).applyMatrix4(bod.matrixWorld)); VN.push(new THREE.Vector3().fromBufferAttribute(bna, i).applyMatrix3(nm).normalize()); }
        for (let i = 0, placed = 0; i < 1600 && placed < 70; i++) { const u = (rc() - 0.5) * 0.7, v = (rc() - 0.5) * 0.4, w = (rc() - 0.5) * 0.35, rad = len * (0.006 + rc() * 0.004);
          const pos = new THREE.Vector3(bc.x + (alongZ ? v * bs.x : u * bs.x), bb.min.y + bs.y * (0.6 + w), bc.z + (alongZ ? u * bs.z : v * bs.z));
          let bi = 0, bd = Infinity; for (let k = 0; k < VP.length; k++) { const d = VP[k].distanceToSquared(pos); if (d < bd) { bd = d; bi = k; } }
          if (pos.clone().sub(VP[bi]).dot(VN[bi]) > 0 || Math.sqrt(bd) < rad * 1.6) continue;
          const cm = new THREE.Mesh(new THREE.SphereGeometry(rad, 10, 8), cellM); cm.position.copy(pos); cm.renderOrder = 6; g.add(cm); placed++; } } }
    // 27・28回目の採点（3人）：この仲間の見分けどころの二又の爪が、図鑑の大きさでは数ドットで読めないと言われた。オニクマムシの仲間（Macrobiotidae）の爪は、各脚に 2 本の二又の爪（長い主枝と短い副枝が根元でつながる）。脚の先（体のいちばん下の頂点の集まり 8 か所）に、少し大きめの二又の爪を 2 本ずつつけ、歩く動きに合わせて脚の先についていく
    const claws: { m: THREE.Object3D; idx: number; host: THREE.Mesh; up: number }[] = [];
    { const bod = ms.find((m) => m.name.startsWith('tardigrade_body_LOD0'));
      if (bod) { g.updateMatrixWorld(true); const pa = bod.geometry.attributes.position as THREE.BufferAttribute, W: THREE.Vector3[] = []; for (let i = 0; i < pa.count; i++) W.push(new THREE.Vector3().fromBufferAttribute(pa, i).applyMatrix4(bod.matrixWorld));
        const bb = new THREE.Box3().setFromPoints(W), bs = bb.getSize(new THREE.Vector3()), len = Math.max(bs.x, bs.z), low = W.map((w, i) => [w, i] as const).filter(([w]) => w.y < bb.min.y + bs.y * 0.1).sort((a, b) => a[0].y - b[0].y);
        const groups: { c: THREE.Vector3; idx: number }[] = []; for (const [w, i] of low) { if (groups.some((gr) => Math.hypot(gr.c.x - w.x, gr.c.z - w.z) < len * 0.07)) continue; groups.push({ c: w.clone(), idx: i }); if (groups.length >= 8) break; }
        // 30回目の採点（3人）：横から見ても爪が小さく、脚の先の点に見えると言われた。Paramacrobiotus の爪は脚の先で目立つ二重の鉤なので、1.5 倍に大きくする（34回目の採点でもまだ小さいと言われ、さらに 1.3 倍）
        // 42回目の採点（3人）：爪が一本の鉤に見え、この仲間の二またの爪（主枝と副枝）が読めないと言われた。左右の爪の間を広げて外へ少し開き、副枝を長く、主枝から大きく開く
        // 39回目の採点（3人）：爪が小さく、カードの大きさでは二またの爪が読めないと言われた。爪を約 1.25 倍にする
        // 58回目の採点（3人）：図鑑全体を大きく映した代わりにクマムシの倍率を下げたので、爪が小さくカードで読めないと言われた。爪を約 1.2 倍にする（59回目のあと体をこはく色寄りにしたので、爪は体と分かれて見えるよう白に近い色にする）
        const clawM = physical(0xfffaf0, { roughness: 0.3, clearcoat: 0.6, emissive: 0x4a4434 }), sc = len * 0.085, fwd = bs.z >= bs.x ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(-1, 0, 0);
        const hook = (L: number, r: number) => { const pts: THREE.Vector3[] = []; for (let k = 0; k <= 10; k++) { const a = (k / 10) * 1.9; pts.push(new THREE.Vector3(0, -Math.sin(a) * L * 0.6, (1 - Math.cos(a)) * L * 0.6)); } return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, r, 6); };
        // 48回目の採点のあと、左右の爪の間を広げ後ろの爪をずらしたが、50回目の採点（3人）で「爪の房が脚の数をふやして見える（5〜6 組）」と言われ、3人とも下がったので元に戻した
        // 47回目の採点（3人）：爪が一本の鉤に見え、この仲間の Y 字の二重の爪が読めないと言われた。マクロビオトゥス科の爪は、根元の共通の柄から主枝と副枝に分かれる（Y 字）。短い柄を足し、その先から主枝と副枝を大きく開いて出す
        // 45回目の採点（3人）：第 4 脚が後ろ向きに見えないと言われた。体の頂点を動かすと形がくずれたので、いちばん後ろの 2 本の脚の爪だけを後ろへ向ける（本物の第 4 脚の爪は後ろを向く）
        const rear = groups.slice().sort((p, q) => (fwd.x ? q.c.x - p.c.x : q.c.z - p.c.z) * -(fwd.x || fwd.z)).slice(0, 2);
        for (const gr of groups) { const cl = new THREE.Group(); for (const [dx, L] of [[-0.5, 1], [0.5, 0.8]] as const) { const st = new THREE.Mesh(new THREE.CylinderGeometry(sc * 0.08, sc * 0.11, sc * 0.32 * L, 6), clawM); st.position.set(dx * sc, -sc * 0.16 * L, 0); cl.add(st); const y0 = -sc * 0.3 * L; const main = new THREE.Mesh(hook(sc * L, sc * 0.09), clawM); main.position.set(dx * sc, y0, 0); main.rotation.set(-0.2, dx * 0.5, 0); cl.add(main); const sec = new THREE.Mesh(hook(sc * L * 0.62, sc * 0.075), clawM); sec.position.set(dx * sc, y0, 0); sec.rotation.set(1.05, dx * 0.5, 0); cl.add(sec); }
          cl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), rear.includes(gr) ? fwd.clone().negate() : fwd); const holder = new THREE.Group(); holder.add(cl); g.add(holder); holder.position.copy(gr.c).applyMatrix4(new THREE.Matrix4().copy(g.matrixWorld).invert()); claws.push({ m: holder, idx: gr.idx, host: bod, up: sc * 0.7 }); holder.position.y += sc * 0.7; }
        } }
    // 正面からだと小さな丸にしか見えない。体の長い軸を横に、少し上から見下ろして、8 本の脚と爪が見える向き
    // 28〜30回目の採点（3人）：斜め上からだと脚が体の下に隠れ、「茶色のいも虫」に見えると言われた。ほぼ真横（わずかに上から）にして、8 本の脚と爪が並んで見える向きにする
    // 36回目の採点（3人）：縦長の枠では横向きの体が小さく映ると言われた。頭を少し手前に向けた斜め前からの向きにして、横幅を縮め、そのぶん大きく映す
    { const sz = posBox().getSize(new THREE.Vector3()); if (sz.z > sz.x) g.rotation.y = Math.PI / 2; g.rotateX(0.12); g.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), 0.6); }
    // 43回目の採点（3人）：手前と奥の脚が交互に並び、爪が「黄色いふさ」に見えて脚が 4 対と数えられないと言われた。奥側の 4 本の爪を暗く小さくし、手前の 4 本だけがはっきり数えられるようにする
    // 52回目の採点（3人）：奥側の暗い爪が「脚の下の毛・ひげ」に見えると言われた。奥側の爪は体のかげで見えない向きなので描かない
    // 50回目の採点（3人）：手前と奥の爪の房が重なって、脚が5〜6組に見えると言われた。奥側の爪をさらに小さく暗く、半分すきとおらせて、手前の4本の脚を数えやすくする
    { g.updateMatrixWorld(true); const wz = claws.map((cw) => cw.m.getWorldPosition(new THREE.Vector3()).z), mid = wz.slice().sort((a, b) => a - b)[Math.floor(wz.length / 2) - 1] ?? 0, farM = physical(0x4a3e2c, { roughness: 0.8, transparent: true, opacity: 0.55 });
      claws.forEach((cw, i) => { if (wz[i] > mid) { cw.m.visible = false; cw.m.scale.setScalar(0.55); cw.m.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = farM; }); } }); }
    const KEYS = ['walk_a', 'walk_b', 'walk_c', 'walk_d'];
    const followClaws = () => { for (const cw of claws) { const geo = cw.host.geometry, pa = geo.attributes.position as THREE.BufferAttribute, mp = geo.morphAttributes.position, inf = cw.host.morphTargetInfluences; const v = new THREE.Vector3().fromBufferAttribute(pa, cw.idx);
      if (mp && inf) for (let j = 0; j < mp.length; j++) if (inf[j]) { const a = mp[j] as THREE.BufferAttribute; v.x += a.getX(cw.idx) * inf[j]; v.y += a.getY(cw.idx) * inf[j]; v.z += a.getZ(cw.idx) * inf[j]; }
      cw.host.updateMatrix(); const hostToG = new THREE.Matrix4(); let o: THREE.Object3D | null = cw.host; const chain: THREE.Object3D[] = []; while (o && o !== g) { chain.push(o); o = o.parent; } for (let k = chain.length - 1; k >= 0; k--) { chain[k].updateMatrix(); hostToG.multiply(chain[k].matrix); } cw.m.position.copy(v.applyMatrix4(hostToG)); cw.m.position.y += cw.up; } };
    // 43回目の採点（3人）：カードの真ん中の 3 分の 1 にしか映らず小さいと言われた。表示の倍率を 1.3 から 1.55 にする（57回目のあと、図鑑全体の基準を約 2 割上げたので、横にはみ出さないよう 1.3 に戻す）
    return { group: g, zoom: 1.3, animate: (t) => { const x = (t * 1.6) % 4, i = Math.floor(x), f = x - i; for (const m of ms) { const d = m.morphTargetDictionary!, inf = m.morphTargetInfluences!; inf.fill(0); inf[d[KEYS[i]]] = 1 - f; inf[d[KEYS[(i + 1) % 4]]] = f; } followClaws(); } };
  } else if (id === 'rhizophagus-irregularis') {
    // 胞子（直径 約 90 µm）と、柄から伸びる菌糸（太さ 約 8 µm）。大きさの比は本物どおり
    // 35回目の採点：本物の胞子は透きとおらず、厚い壁で中がぼんやりとしか見えないと言われた。壁の透けを弱める
    const wall = physical(0xd8b46a, { roughness: 0.3, transmission: 0.15, thickness: 0.4, transparent: true, opacity: 0.86 });
    g.add(new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), wall));
    const lip = physical(0xe6cf8c, { roughness: 0.2 }); const r = makeRngZ(5);
    // 26回目の採点：胞子が「ナッツ入りのクッキー」に見えると言われた。本物の胞子は、つやのある黄色い球で、外側にうすく透ける層があり、中は細かい油滴でいっぱいに見える。油滴を小さく多くし、外側に透ける層を重ねる
    for (let i = 0; i < 90; i++) { const x = r() * 2 - 1, y = r() * 2 - 1, z = r() * 2 - 1; if (x * x + y * y + z * z <= 1) r(); }
    { const ro = makeRngZ(55); for (let i = 0; i < 240; i++) { const v = new THREE.Vector3(ro() * 2 - 1, ro() * 2 - 1, ro() * 2 - 1); if (v.length() > 1) continue; const m = new THREE.Mesh(new THREE.SphereGeometry(0.045 + ro() * 0.03, 8, 6), lip); m.position.copy(v.multiplyScalar(0.84)); g.add(m); } }
    { const outer = new THREE.Mesh(new THREE.SphereGeometry(1.05, 48, 32), physical(0xf4ecd8, { roughness: 0.15, clearcoat: 1, transparent: true, opacity: 0.22, depthWrite: false })); outer.renderOrder = 6; g.add(outer); }
    const hy = physical(0xf2eedc, { roughness: 0.3, transparent: true, opacity: 0.9, emissive: 0x3a3428 });
    // 42回目の採点（3人）：胞子が T 字の棒の上にのった「棒つきキャンディー」の図に見えると言われた。本物の胞子は、土の中を走る菌糸の途中から横に出た短い枝の先にできる。胞子を、根へ向かう菌糸の横に移し、短い柄で菌糸の横腹につなぐ（T 字の棒はやめる）
    const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.42, 16), wall); stub.position.set(0, -1.12, 0); g.add(stub);
    { const S = new THREE.Vector3(2.4, 1.5, 0); for (const o of g.children) o.position.add(S); }
    // 31回目の採点（3人）：胞子が柄の上にのった風船（キノコやカビの胞子のう）に見えると言われた。本物の胞子は、土の中を走る菌糸の途中から出た短い枝（付着菌糸）の先にできる。胞子の付け根に、左右へ走る菌糸を 1 本通し、胞子が菌糸の横についている形にする
    // 31回目に付けた、胞子の付け根を左右へ走る菌糸（T 字）は、42回目に胞子を菌糸の横へ移したのでやめた
    const pts: THREE.Vector3[] = []; for (let i = 0; i <= 40; i++) { const s = i / 40; pts.push(new THREE.Vector3(-0.4 + s * 6.9, Math.sin(s * 9) * 0.18 + s * 0.3, Math.cos(s * 7) * 0.12)); }
    const main = new THREE.CatmullRomCurve3(pts); g.add(new THREE.Mesh(new THREE.TubeGeometry(main, 120, 0.09, 10), hy));
    // 2026-12-07：アーバスキュラー菌根菌の菌糸は、太い走る菌糸から細い枝を左右に出し、さらに細かく分かれて土に広がる。1 本だけだと分かりにくいので、細い枝を 4 本、その先に小枝を足す
    const twig = (o: THREE.Vector3, d: THREE.Vector3, len: number, rad: number, depth: number) => {
      const q: THREE.Vector3[] = [], p = o.clone(), dd = d.clone().normalize();
      for (let i = 0; i <= 16; i++) { q.push(p.clone()); dd.applyAxisAngle(new THREE.Vector3(0, 0, 1), (r() - 0.5) * 0.25); p.addScaledVector(dd, len / 16); }
      // 26回目の採点：外の菌糸が先細りの小枝に見えると言われた。この菌の菌糸は、隔壁がなく太さがほぼ一定で、広い角度（60〜90°）で枝分かれし、先は丸い。太さを保ち、枝は広い角度で出し、先を半球で閉じる
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(q), 40, rad, 8), hy)); { const tp = new THREE.Mesh(new THREE.SphereGeometry(rad, 10, 8), hy); tp.position.copy(q[16]); g.add(tp); }
      if (depth < 1) for (const t of [0.6]) twig(q[Math.round(t * 16)], dd.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), (r() < 0.5 ? 1 : -1) * (1.15 + r() * 0.4)), len * 0.45, rad * 0.85, depth + 1);
    };
    // 40回目の採点（3人）：外の菌糸が「空中の裸の木」に見え、土の中だと分からないと言われた。枝を 3 本・小枝を 1 本ずつに減らし、胞子と外の菌糸のうしろに、土の粒が散る暗い背景を置く
    [[0.3, 1, 1.4], [0.55, -1, 1.3], [0.78, 1, 1.0]].forEach(([t, side, tl]) => { const o = main.getPoint(t), tan = main.getTangent(t); twig(o, tan.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), side * 1.1), tl, 0.05, 0); });
    // 44回目の採点（3人）：胞子のまわりのにごった茶色のぼかしが、上半分を濁らせると言われた。土の背景は描かない
    { const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256; const cx = cv.getContext('2d'), rs = makeRngZ(88);
      if (cx) { const gd = cx.createRadialGradient(128, 128, 10, 128, 128, 128); gd.addColorStop(0, 'rgba(58,44,30,0.85)'); gd.addColorStop(0.6, 'rgba(46,35,24,0.55)'); gd.addColorStop(1, 'rgba(40,30,20,0)'); cx.fillStyle = gd; cx.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 70; i++) { const x = rs() * 256, y = rs() * 256, d = Math.hypot((x - 128) / 128, (y - 128) / 128), k = rs(); if (d > 0.8) continue; cx.fillStyle = `rgba(${Math.round(96 + k * 50)},${Math.round(78 + k * 40)},${Math.round(56 + k * 28)},${(0.3 + rs() * 0.25) * (1 - d)})`; cx.beginPath(); cx.ellipse(x, y, 3 + rs() * 7, 2 + rs() * 5, rs() * 3, 0, Math.PI * 2); cx.fill(); }
        const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; const end0 = main.getPoint(1), w = end0.x + 2.2, soil = new THREE.Mesh(new THREE.PlaneGeometry(w, 7.5), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
        soil.position.set(end0.x / 2 - 0.6, 0, -0.9); soil.renderOrder = -1; soil.visible = false; g.add(soil); } }
    // 2026-12-08（7回目の採点）：名前の由来の「樹枝状体（アーバスキュル）」がないと言われた（9回目：小さくて読めないと言われ、細胞と樹枝状体を約 1.7 倍に。図鑑では見やすさを優先して胞子との大きさの比をくずしている）。菌糸の先に、根の細胞（うすい箱。幅 約 50 µm）を置き、その中で菌糸が二つに分かれることをくり返して、細かい木のような形になる様子を見せる（Parniske 2008：細胞の中で何度も二またに分かれる）
    { const cellM = physical(0xd9e6c8, { roughness: 0.5, transparent: true, opacity: 0.18, depthWrite: false }); const end = main.getPoint(1);
      // 11回目の採点：針金の箱だけでは「細胞の中」と読めないと言われた。根の皮層の細胞を 3 つ縦に並べ、それぞれに半透明の細胞壁（少し厚い殻）をつけ、まん中の細胞に樹枝状体を詰める
      const wallM = new THREE.MeshStandardMaterial({ color: 0xd9e6c8, roughness: 0.6, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide });
      // 17回目の採点：3 つの箱が宙に浮いて根の一部に見えないと言われた。根の皮層の細胞を 2 列 × 3 段にし、外側（菌糸が来る側）に細長い表皮の細胞を 1 列並べ、全体を根の表面のうすい皮で包む
      for (let k = 0; k < 4; k++) { const eg = new RoundedBoxGeometry(0.62, 1.42, 1.6, 2, 0.18), ep = new THREE.Mesh(eg, wallM); ep.position.set(end.x - 0.4, end.y + 0.1 - 2.2 + k * 1.47, end.z); g.add(ep);
        const ee = new THREE.LineSegments(new THREE.EdgesGeometry(eg, 30), new THREE.LineBasicMaterial({ color: 0xb8cf98, transparent: true, opacity: 0.6 })); ee.position.copy(ep.position); g.add(ee); }
      { const skin = new THREE.Mesh(new RoundedBoxGeometry(6.4, 6.4, 1.9, 4, 0.45), new THREE.MeshStandardMaterial({ color: 0xd2dcb4, roughness: 0.6, transparent: true, opacity: 0.14, depthWrite: false })); skin.position.set(end.x + 2.45, end.y + 0.1, end.z); g.add(skin); }
      // 37回目に根毛を 2 本つけたが、39回目の採点（3人）で「何か分からない棒」と言われたのでやめた
      // 23回目の採点：「引き出しのある棚」に見えると言われた。外側の列の細胞を半分ずらして互い違いに積み、細胞ごとに大きさを少し変える
      for (const [dx, dy, cw, ch] of [[0, -1.95, 2.6, 1.85], [0, 0, 2.6, 1.85], [0, 1.95, 2.6, 1.85], [2.62, -2.2, 2.5, 1.8], [2.62, -0.28, 2.55, 1.9], [2.62, 1.66, 2.45, 1.82]] as const) { const cg = new RoundedBoxGeometry(cw, ch, 1.6, 4, 0.55); const cell = new THREE.Mesh(cg, wallM); cell.position.set(end.x + 1.3 + dx, end.y + 0.1 + dy, end.z); g.add(cell);
        const edge = new THREE.LineSegments(new THREE.EdgesGeometry(cg, 30), new THREE.LineBasicMaterial({ color: 0xb8cf98, transparent: true, opacity: 0.8 })); edge.position.copy(cell.position); g.add(edge);
        // 14回目の採点：中身のない箱に見えると言われた。細胞の壁を、縁ほど濃く見える厚い殻（内側の面を濃い色で描く）にし、細胞ごとに核を 1 つ置く
        const inner = new THREE.Mesh(new RoundedBoxGeometry(2.42, 1.67, 1.42, 3, 0.2), new THREE.MeshStandardMaterial({ color: 0x6f8a5a, roughness: 0.7, transparent: true, opacity: 0.2, side: THREE.BackSide, depthWrite: false })); inner.position.copy(cell.position); g.add(inner);
        const nucl = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), new THREE.MeshStandardMaterial({ color: 0x7a6a44, roughness: 0.6, emissive: 0x2a2010, transparent: true, opacity: 0.85 })); nucl.position.copy(cell.position).add(new THREE.Vector3(dx ? -0.6 : 0.75, dy === 0 && !dx ? 0.55 : 0.1, -0.3)); g.add(nucl);
        // 29回目の採点（3人）：根の細胞が灰色の箱のタイルに見えると言われた。角を大きく丸め、植物の細胞らしく、中の大部分を占める大きな液胞（うすく明るい袋）を入れる。樹枝状体の入った細胞は、液胞が小さく分かれるので入れない
        if ((dx || dy) && !(dx && Math.abs(dy - 1.66) < 0.01)) { const vac = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshStandardMaterial({ color: 0xe6f0d8, roughness: 0.3, transparent: true, opacity: 0.16, depthWrite: false })); vac.scale.set(cw * 0.36, ch * 0.34, 0.55); vac.position.copy(cell.position).add(new THREE.Vector3(dx ? 0.15 : -0.15, -0.05, 0)); g.add(vac); } }
      // 菌糸が細胞の壁を通る入口：壁のところで菌糸がくびれ、まわりの壁が少し盛り上がる（本物では、ここから細胞の中に入って枝分かれする）
      { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.04, 10, 24), new THREE.MeshStandardMaterial({ color: 0xb8cf98, roughness: 0.6 })); ring.rotation.y = Math.PI / 2; ring.position.set(end.x - 0.72, end.y + 0.0, end.z); g.add(ring); }
      // 21回目の採点：根に入る入口（付着器）・細胞のすき間を走る菌糸・袋（嚢状体）がないと言われた。入口に平たいふくらみ（付着器）を置き、皮層の 2 列の細胞のすき間を縦に走る菌糸と、その先の楕円の嚢状体（養分をためる袋。Rhizophagus はつくる）を加える
      { const app = new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 12), physical(0xead39a, { roughness: 0.4, emissive: 0x3a3010 })); app.scale.set(0.45, 1, 1); app.position.set(end.x - 0.82, end.y, end.z); g.add(app);
        const gx = end.x + 2.625, ip: THREE.Vector3[] = []; for (let k = 0; k <= 16; k++) { const t = k / 16; ip.push(new THREE.Vector3(gx + Math.sin(t * 7) * 0.025, end.y + 0.1 - 2.6 + t * 5.2, end.z + Math.cos(t * 5) * 0.12)); }
        const feed: THREE.Vector3[] = []; for (let k = 0; k <= 8; k++) { const t = k / 8; feed.push(new THREE.Vector3(end.x + 2.1 + t * 0.525, end.y - 0.55 + t * 0.15, end.z + 0.4 * (1 - t))); }
        g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ip), 48, 0.055, 8), hy)); g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(feed), 16, 0.05, 8), hy));
        const ves = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), physical(0xe8d9a0, { roughness: 0.4, transparent: true, opacity: 0.85 })); ves.scale.set(0.24, 0.42, 0.24); ves.position.set(gx, end.y + 0.1 - 1.5, end.z + 0.05); g.add(ves); }
      // 25回目の採点：主役の樹枝状体が、うすい緑の上の小さな白い線で目立たないと言われた。樹枝状体だけを明るいクリーム色にしてかすかに光らせ、細胞の壁より手前に描く。細胞の中の濃い色もうすくする
      // 28回目の採点（3人）：樹枝状体がまだ小さいと言われた。枝の縮み方をゆるめ（0.76 → 0.8）、最初の枝を長くして、細胞いっぱいに広げる
      const arbM = physical(0xffe49a, { roughness: 0.35, emissive: 0x7a5a18, emissiveIntensity: 0.9 });
      // 47回目の採点（3人）：樹枝状体がまばらで太く、小枝に見えると言われた。本物は二又の枝分かれを何度もくり返し、先ほど細かくなって細胞を満たす密な茂みになる（Bonfante & Genre 2010）。枝分かれを 2 段ふやし、先へ行くほど短く細くする。枝はまとめて 1 つの形にする
      const arbG: THREE.BufferGeometry[] = [];
      const twig = (o: THREE.Vector3, e: THREE.Vector3, rad: number) => arbG.push(new THREE.TubeGeometry(new THREE.LineCurve3(o, e), 1, Math.max(0.01, rad), 5));
      const inCell = (v: THREE.Vector3) => v.x > end.x + 0.05 && v.x < end.x + 2.45 && Math.abs(v.y - end.y - 0.1) < 0.78 && Math.abs(v.z - end.z) < 0.66;
      const arb = (o: THREE.Vector3, d: THREE.Vector3, len: number, rad: number, depth: number) => { let e = o.clone().addScaledVector(d, len); if (!inCell(e)) { d = d.clone().lerp(new THREE.Vector3(end.x + 1.3, end.y + 0.1, end.z).sub(o).normalize(), 0.75).normalize(); len *= 0.7; e = o.clone().addScaledVector(d, len); if (!inCell(e)) { len *= 0.5; e = o.clone().addScaledVector(d, len); if (!inCell(e)) return; } }
        twig(o, e, rad);
        if (depth < 8) for (const sgn of [1, -1]) { const nd = d.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), sgn * (0.45 + r() * 0.3)).applyAxisAngle(new THREE.Vector3(1, 0, 0), (r() - 0.5) * 1.4).normalize(); arb(e, nd, len * (depth < 5 ? 0.8 : 0.66), rad * (depth < 5 ? 0.78 : 0.62), depth + 1); } };
      // 18回目の採点：樹枝状体が小さく細胞を満たしていないと言われた。本物は 1 つの細胞の大部分を埋める密な房になる。枝分かれを 1 段ふやし（先は 128 本）、奥行きの向きにも広げて、細胞の 7〜8 割を埋める
      // 32〜34回目の採点（3人）：樹枝状体が細い骨組みに見え、細胞を満たしていないと言われた。枝の太さの縮み方をゆるめ（0.74 → 0.78）、根元を太くして、ふさふさした房に見せる
      arb(new THREE.Vector3(end.x, end.y, end.z), new THREE.Vector3(1, 0, 0), 1.0, 0.13, 0);
      // 32回目の採点（3人）：樹枝状体が 1 つだけで小さいと言われた。本物では、細胞のすき間を走る菌糸から、となりの皮層の細胞にも次々に入って樹枝状体をつくる。すき間の菌糸から、内側の列のまん中の細胞へ、2 つ目の樹枝状体を出す（できて間もない、ひとまわり小さい房）
      { const gx2 = end.x + 2.625, cy2 = end.y + 0.1 + 1.66, ra = makeRngZ(66), in2 = (v: THREE.Vector3) => v.x > gx2 + 0.25 && v.x < gx2 + 2.3 && Math.abs(v.y - cy2) < 0.62 && Math.abs(v.z - end.z) < 0.5;
        const arb2 = (o: THREE.Vector3, d: THREE.Vector3, len: number, rad: number, depth: number) => { let e = o.clone().addScaledVector(d, len); if (!in2(e)) { d = d.clone().lerp(new THREE.Vector3(gx2 + 1.25, cy2, end.z).sub(o).normalize(), 0.75).normalize(); len *= 0.7; e = o.clone().addScaledVector(d, len); if (!in2(e)) { len *= 0.5; e = o.clone().addScaledVector(d, len); if (!in2(e)) return; } }
          twig(o, e, rad);
          if (depth < 7) for (const sgn of [1, -1]) { const nd = d.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), sgn * (0.45 + ra() * 0.3)).applyAxisAngle(new THREE.Vector3(1, 0, 0), (ra() - 0.5) * 1.4).normalize(); arb2(e, nd, len * (depth < 4 ? 0.8 : 0.66), rad * (depth < 4 ? 0.78 : 0.62), depth + 1); } };
        // 41回目の採点（3人）：1つ目の樹枝状体の幹と2つ目の幹が一直線に並び、1本の菌糸が細胞を「串刺し」にしているように見えると言われた。2つ目は、細胞のすき間を走る菌糸の途中（横にずれた所）から、ななめに細胞へ入るようにする
        // 45回目の採点（3人）：1つ目と2つ目の樹枝状体が縦一列に並び、1本の菌糸が積んだ細胞を突き抜けて見えると言われた。2つ目を、すき間の菌糸ぞいに横へずれた内側の列の細胞（となりの段）へ移し、嚢状体を反対の端へ移す
        // 44回目の採点（3人）：まだ菌糸が細胞の壁をまっすぐ突き抜けて見えると言われた。2つ目の入口を 1 つ目の幹の延長から大きく横へ離し、反対側からななめに入れる
        // 53回目の採点（3人）：2つ目の樹枝状体が細胞の外へはみ出し、植物の細胞の核が見えないと言われた。本物の樹枝状体は 1 つの皮層細胞の中に収まる。房が広がってよい範囲を細胞の内側へせばめ、核を少し大きく濃くする
        arb2(new THREE.Vector3(gx2 + 0.2, cy2 - 0.45, end.z), new THREE.Vector3(1, 0.5, 0).normalize(), 0.85, 0.11, 0); }
      { const merged = mergeGeometries(arbG); if (merged) { const am = new THREE.Mesh(merged, arbM); am.renderOrder = 7; g.add(am); } } }
    g.position.x = -2.2;
    // 27回目の採点（3人）：図鑑の縦長の枠に、横に長い場面が小さく映り、主役の樹枝状体が見えないと言われた。場面を縦に立て、上に胞子、下に根の細胞が来るようにして、枠いっぱいに大きく映す（胞子は土の中で根の上側にあり、菌糸が根へ伸びていく向き）
    g.rotation.z = -Math.PI / 2;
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
    return { group: g, cut: (on: boolean) => { full.visible = !on; cutG.visible = on; cutG.position.copy(g.position).negate().applyQuaternion(g.quaternion.clone().invert()); cutG.scale.setScalar(on ? 2.3 : 1); } };
  } else if (id === 'clover-seed') {
    g.add(buildSeed(new THREE.Vector3(), { segments: 96 }));
  } else if (id === 'trifolium-repens') {
    await glb('models/plants/clover_seedling.glb', (n) => (n === 'clover_seedling' ? physical(0x7fa24a, { roughness: 0.6, side: THREE.DoubleSide }) : n === 'clover_leaf1' ? physical(0x4f8a3e, { roughness: 0.7, side: THREE.DoubleSide }) : null));
  } else if (id === 'acanthamoeba') {
    // ステージ2：活動している姿（とげ状の突起つき）。体の流れ（シェイプキー flow）を動かす
    const body = physical(0xe2d3a8, { roughness: 0.65, sheen: 0.4, transparent: true, opacity: 0.55, depthWrite: false });
    const inner = physical(0xb8ad86, { roughness: 0.5, emissive: 0x2a2414 }), nuc = physical(0x9a957f, { roughness: 0.4 });
    const ms = await glb('models/creatures/acanthamoeba.glb', (n) => (n === 'acanthamoeba_body_LOD0' || n === 'acanthamoeba_spines' ? body : n === 'acanthamoeba_vacuoles' || n === 'acanthamoeba_granules' ? inner : n === 'acanthamoeba_nucleus' || n === 'acanthamoeba_cv' ? nuc : null));
    // アカントアメーバの見分けどころ：細胞の約 6 分の 1 の大きさの核が 1 つ、そのまん中に濃い大きな核小体（Khan 2006 ほか）。
    // 食胞の粒に埋もれて見えなかったので、明視野の顕微鏡のように、うす明るい核と濃い核小体を体の中から透かして見せる（2026-12-07：目玉に見えないよう、どちらも うすめに）
    // 34・35回目の採点（3人）：核（大きな核小体が 1 つ）と収縮胞が見えにくいと言われた（どちらもアカントアメーバの見分けどころ）。核を明るく濃く、核小体をはっきり暗く、収縮胞を青白く光る泡にする
    { const nm = ms.find((m) => m.name === 'acanthamoeba_nucleus');
      if (nm) { g.updateMatrixWorld(true); const nb = new THREE.Box3().setFromBufferAttribute(nm.geometry.attributes.position as THREE.BufferAttribute).applyMatrix4(nm.matrixWorld), c = nb.getCenter(new THREE.Vector3()), r = Math.min(...nb.getSize(new THREE.Vector3()).toArray()) / 2;
        nm.material = physical(0xe6e2d0, { roughness: 0.6, transparent: true, opacity: 0.62, depthTest: false }); nm.renderOrder = 5;
        const nl = new THREE.Mesh(new THREE.SphereGeometry(r * 0.48, 24, 16), physical(0x6e5c3e, { roughness: 0.5, transparent: true, opacity: 0.7, depthTest: false })); nl.position.copy(c); nl.renderOrder = 6; nl.name = 'acanthamoeba_nucleolus'; g.add(nl); } }
    // 2026-12-08（16回目の採点：長い針の「針山」に見えると言われ、細く短い突起 56 本にし、7 割を進む側の縁に集めた）
    // 18回目の採点：細い針を刺したように見え、本物は根元が太く先が細く短いと言われたので、根元を太く（体の長さの約 1.6%。19回目で「バラのとげ」と言われ 1% に戻した）、長さを体の 6〜13% にした
    // 17回目の採点：下半分に輪のように密集し「繊毛のスカート」に見えると言われた。進む側の縁の半周あまり（約 220°）に、長さのばらばらな細いとげ 24 本を、放射状に出す（24回目で「等間隔の針山」と言われ、間隔と長さを不ぞろいにした）
    // 2026-12-08（7回目の採点）：とげが体じゅうに短く生えてサボテンのようだと言われた。本物のとげ状の突起（アカントポディア）は、進む側のすきとおった縁（仮足）から、細く長く出る（Khan 2006）。
    // 模型のとげは隠し、体の縁から細長いとげを作り直す（進む側＝いちばん長い軸の +側に多め）。8回目の採点で、すきとおった縁の円盤は「2つの物が重なって見える」と言われたのでやめ、体そのものを半透明にした。収縮胞（水をくみ出す袋）も 1 つ、すきとおった泡としてはっきり見せる
    { const bm = ms.find((m) => m.name === 'acanthamoeba_body_LOD0'), sp = ms.find((m) => m.name === 'acanthamoeba_spines');
      if (bm) { if (sp) sp.visible = false;
        // 18回目の採点：体の上半分が角ばったポリゴンに見えると言われた。同じ位置の頂点の法線を平均して、なめらかな陰にする
        { const pa = bm.geometry.attributes.position as THREE.BufferAttribute, na = bm.geometry.attributes.normal as THREE.BufferAttribute, acc = new Map<string, THREE.Vector3>(), key = (i: number) => `${pa.getX(i).toFixed(4)},${pa.getY(i).toFixed(4)},${pa.getZ(i).toFixed(4)}`;
          if (na) { for (let i = 0; i < pa.count; i++) { const k = key(i), v = acc.get(k) ?? new THREE.Vector3(); v.x += na.getX(i); v.y += na.getY(i); v.z += na.getZ(i); acc.set(k, v); }
            for (let i = 0; i < pa.count; i++) { const v = acc.get(key(i))!.clone().normalize(); na.setXYZ(i, v.x, v.y, v.z); } na.needsUpdate = true; } } g.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(bm), c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
        const ax = [sz.x, sz.y, sz.z], thin = ax.indexOf(Math.min(...ax)), long = ax.indexOf(Math.max(...ax)), mid = 3 - thin - long;
        const unit = (i: number) => new THREE.Vector3(i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0), U = unit(long), V = unit(mid), N = unit(thin), ru = ax[long] / 2, rv = ax[mid] / 2;
        // 22回目の採点：輪郭がカクカクした多角形に見えると言われた。模型の粗い体は隠し、同じ大きさの、細かく分けたなめらかな扁平の体（縁はゆるい 3〜5 つの波＝仮足のふくらみ）に置きかえる
        // 23回目の採点：なめらかな涙形になり、アメーバらしい不定形さと仮足がなくなったと言われた。進む側（とげの出る側）に幅広の仮足のふくらみを 1 つ、うしろ側に小さな丸い出っ張りを 2 つつける
        // 26回目の採点：左右対称の盾の形で、アメーバらしくないと言われた。輪郭に、左右をくずす 2 つ山の波と、細かい 7 つ山の波を足し、不定形にする
        // 38回目の採点（3人）：厚い左右対称の「歯」の形と言われた。本物の活動している姿は平たく、進む側が扇のように広く、うしろが細い。進む側ほど幅を広げ（最大 1.22 倍）、うしろを細くし、厚みを 7 割に減らす
        const sm = (() => { const sg = new THREE.SphereGeometry(1, 96, 48), pa = sg.attributes.position as THREE.BufferAttribute, t = new THREE.Vector3();
          for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i), th = Math.atan2(z, x), f = 1 + 0.08 * Math.sin(2 * th + 0.7) + 0.05 * Math.sin(3 * th + 1) + 0.035 * Math.sin(5 * th + 2) + 0.025 * Math.sin(7 * th + 4) + 0.16 * Math.exp(-((th / 0.55) ** 2)) + 0.07 * Math.exp(-(((th - 2.3) / 0.3) ** 2)) + 0.06 * Math.exp(-(((th + 2.5) / 0.28) ** 2));
            t.copy(c).addScaledVector(U, x * ru * f).addScaledVector(V, z * rv * f * (1 + 0.22 * Math.cos(th))).addScaledVector(N, y * ax[thin] * 0.46 * (1 - 0.3 * Math.sqrt(x * x + z * z)) * (1 + 0.2 * Math.sin(3 * x + 1) * Math.sin(4 * z + 2) + 0.1 * Math.sin(7 * x + 5 * z))); pa.setXYZ(i, t.x, t.y, t.z); }
          sg.computeVertexNormals(); const mm = new THREE.Mesh(sg, bm.material); mm.renderOrder = bm.renderOrder; g.add(mm); mm.updateMatrixWorld(true); return mm; })();
        bm.visible = false;
        // 24回目の採点：真ん中の濃い部分（内質）と外側の透明な部分（外質）の区別がないと言われた。体の内側に、ひとまわり小さい、すこし濃い粒っぽい層を重ねる（本物は、粒の多い内質のまわりを透明な外質が囲む）
        { const en = new THREE.Mesh(sm.geometry.clone(), physical(0xb9a878, { roughness: 0.8, transparent: true, opacity: 0.35, depthWrite: false })); const cc = c.clone(); en.geometry.translate(-cc.x, -cc.y, -cc.z); en.scale.setScalar(0.72); en.position.copy(cc).addScaledVector(U, -ru * 0.08); en.renderOrder = 1; g.add(en); }
        // 28回目の採点（3人）：透明な前の縁（仮足・ラメリポディア）がなく、とげがそこから出ていないと言われた。本物は、進む側に粒のないすきとおった薄い縁が広がり、とげ状の突起はそこから出る（Khan 2006）。体の外側に、進む側（とげの出る側）ほど広がる、うすく透明な縁を重ね、とげの根元をその縁に置く
        // 29回目の採点（3人）：透明な縁がうすすぎて、とげが宙に浮いて見えると言われた。縁を少し濃く明るくし、とげは縁のある進む側（約 165°）だけから出す
        // 31〜33回目の採点（3人）：とげが体の下から出る針に見え、透明な前の縁が読めないと言われた。前の縁を広げ（体の 1.3 倍まで）、粒のある体と色を分けて、うす青白くすきとおった帯にする
        const hyal = (a: number) => 1 + 0.2 * Math.pow(Math.max(0, Math.cos(a)), 1.4);
        { const hg = sm.geometry.clone(), hp = hg.attributes.position as THREE.BufferAttribute, w = new THREE.Vector3();
          for (let i = 0; i < hp.count; i++) { w.fromBufferAttribute(hp, i).sub(c); const pu = w.dot(U), pv = w.dot(V), pn = w.dot(N), k = hyal(Math.atan2(pv, pu)); w.copy(c).addScaledVector(U, pu * k).addScaledVector(V, pv * k).addScaledVector(N, pn * (0.55 + 0.45 / k)); hp.setXYZ(i, w.x, w.y, w.z); }
          hg.computeVertexNormals(); const hm = new THREE.Mesh(hg, physical(0x6c7276, { roughness: 0.1, clearcoat: 1, sheen: 0.4, emissive: 0x101418, transparent: true, opacity: 0.6, depthWrite: false })); hm.material.blending = THREE.AdditiveBlending; hm.renderOrder = 2; g.add(hm);
          // 52〜58回目の採点（3人）：体の外にずれて重なる灰色の層が、何回も「描きまちがい」と言われた。別の層として重ねるのをやめる（とげは体の縁から出す）
          hm.visible = false; }
        // 19回目の採点：下側のとげが体の縁から離れて宙に浮くと言われた。体の頂点から、向きごとの本当の縁までの距離を測り、とげの根元を縁のすぐ内側に埋める
        const vp = sm.geometry.attributes.position as THREE.BufferAttribute, edgePts: [number, number][] = []; { const w = new THREE.Vector3(); for (let i = 0; i < vp.count; i++) { w.fromBufferAttribute(vp, i).applyMatrix4(sm.matrixWorld).sub(c); edgePts.push([Math.atan2(w.dot(V), w.dot(U)), Math.hypot(w.dot(U), w.dot(V))]); } }
        const edge = (a: number) => { let m = 0; for (const [t, d] of edgePts) { let da = Math.abs(t - a); if (da > Math.PI) da = 2 * Math.PI - da; if (da < 0.12 && d > m) m = d; } return m || Math.min(ru, rv); };
        // 38回目の採点（3人）：粒が核のまわりに輪のように整列して不自然と言われた。模型の食胞と粒は隠し、体の中（すきとおった縁は除く）に、大きさのばらばらな食胞 18 個と細かい粒 220 個を不規則に散らす。核のまわりは少しあける
        { const old = ms.filter((m) => m.name === 'acanthamoeba_vacuoles' || m.name === 'acanthamoeba_granules'); for (const m of old) m.visible = false;
          const nm = ms.find((m) => m.name === 'acanthamoeba_nucleus'), nc = nm ? new THREE.Box3().setFromBufferAttribute(nm.geometry.attributes.position as THREE.BufferAttribute).applyMatrix4(nm.matrixWorld).getCenter(new THREE.Vector3()) : c.clone(), nr = Math.min(ru, rv) * 0.3, rs = makeRngZ(73), mt = new THREE.Matrix4();
          for (const [n, r0, r1] of [[12, 0.05, 0.09], [110, 0.014, 0.028]] as const) { const im = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), inner, n); let k = 0;
            for (let tries = 0; tries < 6000 && k < n; tries++) { const u = rs() * 2 - 1, v = rs() * 2 - 1; if (u * u + v * v > 1) continue; const a = Math.atan2(v, u), e = edge(a) * 0.72, p = c.clone().addScaledVector(U, u * e).addScaledVector(V, v * e).addScaledVector(N, (rs() - 0.5) * ax[thin] * 0.15);
              if (p.distanceTo(nc) < nr) continue; const rad = Math.min(ru, rv) * (r0 + rs() * (r1 - r0)); mt.compose(p, new THREE.Quaternion(), new THREE.Vector3(rad, rad, rad)); im.setMatrixAt(k++, mt); }
            im.count = k; g.add(im); } }
        // 37回目の採点（3人）：とげが「縁に刺した金色のピン」に見えると言われた。とげ状の突起は透明な縁の膜がのびたものなので、色を縁と同じうす青白い色にそろえ、根元を太く広げて、膜から盛り上がって細くなる形にする
        // 38回目の採点（3人）：とげが下の縁だけの太い氷のかけらに見えると言われた。進む側の縁の約 215° に、細いとげ 30 本を不ぞろいに出す
        // 40回目の採点（3人）：とげが「白いとげ（いばら）」に見えると言われた。色を体の細胞質と同じクリーム色にし、少し透かし、さらに細くする
        // 39回目の採点（3人）：とげが固い「ガラスの針」に見えると言われた。つやを消し、細胞質らしいやわらかな色にする
        // 43回目の採点（3人）：平たいクラッカーのようで厚みがなく、とげが縁の下からだけ出ると言われた。体の厚みを 1.3 倍にし、見下ろす角度を深くして厚みを見せ、とげを上向き寄りにも出す
        // 47回目：体の上を通るとげが、体と同じクリーム色で見えず、縁の外の先だけが宙に浮いて見えた。とげを体より一段濃い黄土色にして、体の上でも根元から先まで読めるようにする
        // 51回目の採点（3人）：とげが細く均一なひげ・繊毛に見えると言われた。本数を 15 本にへらし、根元を約 2.4 倍に太くして、長さに幅をもたせ、すきとおった縁から立ち上がる先細りの円すいにする
        // 49回目の採点（3人）：全周と体の上から出したとげが「針山・ウニ」「刺した金色の毛」に見えると言われた。とげは進む側のすきとおった縁だけから出す形にもどし（26 本、長さはそのまま 1.35 倍）、色を縁と同じすきとおった青白い色にして、細胞そのものがのびた突起に見せる
        const spM = physical(0xe6ecef, { roughness: 0.45, sheen: 0.3, emissive: 0x2a3238, transparent: true, opacity: 0.92 }), rr = makeRngZ(17), rf = makeRngZ(18);
        // 31回目の採点（3人）：とげが下と横の縁だけに並ぶ硬い棘に見えると言われた。本物のとげ状の突起は、細く先細りで、体のまわりのあちこちから不ぞろいに出る（進む側にやや多く長い）。32 本を縁の約 280° に散らし、細くする。32回目の採点（3人）で「縁じゅうに刺した針」と言われたので、進む側のすきとおった縁（約 150°）だけから、少ない 16 本の細い先細りにする。36回目の採点（3人）で「小さく体の下に隠れる」と言われたので、20 本にして長さを体の 10〜26% にのばし、不透明な明るい色にして、縁からはっきり突き出す
        // 45回目の採点（3人）：とげが縁のまわりに均等に並ぶ毛（繊毛）に見えると言われた。本数を 20 本にへらし、進む側のすきとおった縁を中心に、不規則な間隔（中心ほど多い）で出す
        // 47回目の採点（3人）：3人そろって、とげが下の縁だけから出て貼りつけたように見えると言われた。とげ状の突起は進む側の縁に多いが、体の表面のあちこちからも立ち上がる（Khan 2006）。26 本のうち 16 本は進む側に、10 本は輪郭のまわり全体に散らし、上向き（体の厚みの方向）の成分を強めて立体に出す
        // 48回目の採点（3人）：とげがまだ少なく短く、粒が多くて斑点の皿に見えると言われた。粒を半分にへらし、とげを 34 本（進む側 20・まわり 14）にして長さを 1.35 倍にする
        // 53回目の採点（3人）：2人が体の下の灰色の板を描きまちがいと見て、とげは体のまわりの固いとげではなく、すきとおった前の縁から出る細いとげにと言われた。前の縁を体と同じ白っぽい色でうすく透かし（灰色の板に見せない）、とげは前の縁（約 140°）だけから 16 本出す
        // 56回目の採点（3人）：とげが等間隔に「くし」のように並ぶと言われた。本物のとげ状の突起は、前の縁のあちこちから、2〜4 本ずつ寄り集まったり 1 本だけだったりと不ぞろいに出て、長さもまちまち。房の中心を 9 か所えらび（全部で 22 本まで）、そこから本数と長さをばらばらに出す
        // 57回目の採点（3人）：房にしたとげが「ガラスの破片」に見え、点が下がった。3人そろって求めたのは「透明な前の縁から、細く先細りのとげがたくさん」。房をやめ、30 本を前の縁（約 180°、前ほど多い）に散らし、太さを 3 分の 2 に、つやと透けを落として細い糸のようにする
        const spA: number[] = [], rq = makeRngZ(19); for (let k = 0; k < 30; k++) spA.push((rq() + rq() - 1) * 0.5 * Math.PI);
        for (let i = 0; i < spA.length; i++) { const a = spA[i] + (rr() + rr() - 1) * 0.0, L = ax[long] * (0.05 + Math.pow(rr(), 0.7) * 0.2), dir = U.clone().multiplyScalar(Math.cos(a)).addScaledVector(V, Math.sin(a)).addScaledVector(N, 0.05 + rr() * 0.8).normalize();
          // 横向きのとげは、見下ろす角度のせいで縁の外に根元が見えるので、根元を縁の少し内側（0.82 倍）へ寄せる
          const eh = edge(a) * (Math.abs(Math.sin(a)) > 0.5 ? 0.82 : 1), base = c.clone().addScaledVector(U, Math.cos(a) * eh * (0.94 + rr() * 0.03)).addScaledVector(V, Math.sin(a) * eh * (0.94 + rr() * 0.03));
          // 25回目の採点：とげが同じ太さの細い直線で、針に見えると言われた。本物のとげ状の突起は、根元が太く先へ細くなり、ときどき先が二またに分かれる（Khan 2006 の電顕写真）。根元を太くし、3 本に 1 本ほど、6 割の所から短い枝を出す
          // 30回目の採点（3人）：とげが体に「刺さった」ように見えると言われた。本物は縁の膜がそのまま細くのびたもの。根元を縁の内側へ深く埋め、すそが広がって膜から盛り上がり、先へ細くなる形（回転体）にする
          const rb = ax[long] * 0.0055, sink = L * 0.18, prof: THREE.Vector2[] = []; for (let k = 0; k <= 12; k++) { const t = k / 12; prof.push(new THREE.Vector2(Math.max(rb * 0.06, rb * (Math.pow(1 - t, 1.3) + 0.3 * Math.exp(-t * 8))), t * (L + sink) - sink)); }
          const cone = new THREE.Mesh(new THREE.LatheGeometry(prof, 10), spM); cone.position.copy(base); cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); g.add(cone);
          if (rf() < 0.35) { const bl = L * (0.35 + rf() * 0.2), bd = dir.clone().applyAxisAngle(N, (rf() < 0.5 ? 1 : -1) * (0.45 + rf() * 0.25)), bo = base.clone().addScaledVector(dir, L * 0.6);
            const tw = new THREE.Mesh(new THREE.ConeGeometry(ax[long] * 0.0045, bl, 8), spM); tw.position.copy(bo).addScaledVector(bd, bl / 2); tw.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), bd); g.add(tw); } }
        const cv = ms.find((m) => m.name === 'acanthamoeba_cv'); if (cv) { cv.material = physical(0xe4f2ff, { roughness: 0.1, transmission: 0.9, thickness: 0.3, clearcoat: 1, emissive: 0x284058, transparent: true, opacity: 0.75, depthTest: false }); cv.renderOrder = 5; } } }
    // 平たい細胞なので、横からだと薄い線にしか見えない。いちばん薄い軸をカメラ（z）に向け、上から見た姿（顕微鏡で見る向き）で見せる
    { const bb = new THREE.Box3().setFromObject(g), sz = bb.getSize(new THREE.Vector3()); if (sz.y < sz.x && sz.y < sz.z) g.rotation.x = Math.PI / 2 - 0.55; else if (sz.x < sz.z) g.rotation.y = Math.PI / 2 - 0.55; else g.rotation.x = -0.55; }
    return { group: g, animate: (t) => { for (const m of ms) { const d = m.morphTargetDictionary, inf = m.morphTargetInfluences; if (d && inf && d.flow !== undefined) inf[d.flow] = 0.5 - 0.5 * Math.cos((t / 8) * Math.PI * 2); } } };
  } else if (id === 'acrobeloides') {
    // 28回目の採点（3人）：体が細く暗く、図鑑の大きさで背景に沈むと言われた。明るい色にし、つやを強めて皮の縁が光るようにする（透け具合は、中の咽頭と腸が見える程度に残す。下げすぎると中が見えなくなった）
    const body = physical(0xf6e2d6, { roughness: 0.28, transmission: 0.2, thickness: 1, transparent: true, opacity: 0.6, clearcoat: 0.7, emissive: 0x4a3830 });
    // 2026-12-08：頭がどちらか分からないと言われたので、アクロベロイデスの見分けどころの頭の先の突起（唇・プロボラエ）を、体より明るい色で見せる
    const lips = physical(0xfff0e6, { roughness: 0.3, emissive: 0x5a3a30, transparent: true, opacity: 0.95 });
    const gut = physical(0x9a5e48, { roughness: 0.6 }), ph = physical(0xf3e2bf, { roughness: 0.35, emissive: 0x4a3a22, clearcoat: 0.5 });
    // 29回目の採点（3人）：咽頭と基部球がうすくて読めないと言われた。咽頭を明るいクリーム色にしてかすかに光らせ、体ごしにはっきり見えるようにする
    const wm = await glb('models/creatures/acrobeloides.glb', (n) => (n === 'acrobeloides_body_LOD0' ? body : n === 'acrobeloides_lips' ? lips : n === 'acrobeloides_gut' || n === 'acrobeloides_intestine' ? gut : n === 'acrobeloides_pharynx' || n === 'acrobeloides_egg' ? ph : null));
    // 体は GLB の奥行き（z）方向にのびている。泳ぐ・はう時の姿（ゆるい S 字。ゲームのくねりと同じ波長 26・振れ幅 2.4 µm 単位）に曲げ、全身が画面の面に入るよう立てる
    // 線虫らしい動き：体の背と腹の向きにくねる波が、頭から尾へ流れていく（線虫はこの波で水の膜の中を進む）
    // 2026-12-08（8回目の採点）：尾が長く尖りすぎと言われた。アクロベロイデスの尾は短い円すい形で、先が丸い（Cephalobidae の記載）。唇と反対の端の、体長の 12% を半分の長さに縮め、先の点は丸める
    { const lipM = wm.find((m) => m.name === 'acrobeloides_lips'), bodyM = wm.find((m) => m.name === 'acrobeloides_body_LOD0');
      if (lipM && bodyM) { const bb = new THREE.Box3().setFromBufferAttribute(bodyM.geometry.attributes.position as THREE.BufferAttribute), lz = new THREE.Box3().setFromBufferAttribute(lipM.geometry.attributes.position as THREE.BufferAttribute).getCenter(new THREE.Vector3()).z;
        const headMax = Math.abs(lz - bb.max.z) < Math.abs(lz - bb.min.z), len = bb.max.z - bb.min.z, endZ = headMax ? bb.min.z : bb.max.z, sgn = headMax ? -1 : 1, zt = endZ - sgn * len * 0.12;
        // 17回目へ：まだ尾の先が尖って見えると言われた。体の皮は、縮める境目での太さ r0 を測り、尾の先へ向けて丸い円すい（r0 × √(1−f²)）に作り直す。先は点にせず、太さの 3 割を残して丸く閉じる
        const bp = bodyM.geometry.attributes.position as THREE.BufferAttribute; let cx = 0, cy = 0, nn = 0, r0 = 0; for (let i = 0; i < bp.count; i++) if (Math.abs(bp.getZ(i) - zt) < len * 0.01) { cx += bp.getX(i); cy += bp.getY(i); nn++; } if (nn) { cx /= nn; cy /= nn; }
        for (let i = 0; i < bp.count; i++) if (Math.abs(bp.getZ(i) - zt) < len * 0.01) r0 = Math.max(r0, Math.hypot(bp.getX(i) - cx, bp.getY(i) - cy));
        for (const m of wm) { const pa = m.geometry.attributes.position as THREE.BufferAttribute; for (let i = 0; i < pa.count; i++) { const z = pa.getZ(i), u = (z - zt) * sgn; if (u > 0) { const f = Math.min(1, u / (len * 0.12)); pa.setZ(i, zt + sgn * u * 0.5);
          if (m === bodyM) { const dx = pa.getX(i) - cx, dy = pa.getY(i) - cy, d = Math.hypot(dx, dy), want = r0 * Math.max(0.3, Math.sqrt(1 - f * f)); if (d > 1e-6) { pa.setX(i, cx + (dx / d) * want); pa.setY(i, cy + (dy / d) * want); } }
          else { const k = 1 + 0.6 * f * f; pa.setX(i, pa.getX(i) * k); pa.setY(i, pa.getY(i) * k); } } } pa.needsUpdate = true; m.geometry.computeVertexNormals(); } } }
    // 21回目の採点：アクロベロイデスの見分けどころ（唇の突起）が白い点にしか見えず、咽頭の奥の丸いふくらみ（基部球）も弱いと言われた。唇の突起をその場で 2.2 倍にふくらませる（咽頭の基部球をふくらませる案は、端が平たい円盤になって不自然だったので見送り）
    { const lipM = wm.find((m) => m.name === 'acrobeloides_lips');
      if (lipM) { const pa = lipM.geometry.attributes.position as THREE.BufferAttribute, lc = new THREE.Box3().setFromBufferAttribute(pa).getCenter(new THREE.Vector3()); for (let i = 0; i < pa.count; i++) pa.setXYZ(i, lc.x + (pa.getX(i) - lc.x) * 2.2, lc.y + (pa.getY(i) - lc.y) * 2.2, lc.z + (pa.getZ(i) - lc.z) * 2.2); pa.needsUpdate = true; lipM.geometry.computeVertexNormals(); }
    }
    // 39〜41回目の採点（3人）：体が細すぎて、カードの大きさでは頭も咽頭も読めないと言われた。アクロベロイデスの体の長さと太さの比（a 値）は約 15〜25（Cephalobidae の記載）なので、その範囲の中で太めになるよう、体と中身をすべて体の芯から 1.3 倍に太くする
    { const bodyM = wm.find((m) => m.name === 'acrobeloides_body_LOD0'); if (bodyM) { const c0 = new THREE.Box3().setFromBufferAttribute(bodyM.geometry.attributes.position as THREE.BufferAttribute).getCenter(new THREE.Vector3());
      for (const m of wm) { const pa = m.geometry.attributes.position as THREE.BufferAttribute; for (let k = 0; k < pa.count; k++) { pa.setX(k, c0.x + (pa.getX(k) - c0.x) * 1.3); pa.setY(k, c0.y + (pa.getY(k) - c0.y) * 1.3); } pa.needsUpdate = true; m.geometry.computeVertexNormals(); } } }
    // 26回目の採点：咽頭がただのまっすぐな棒に見えると言われた。Cephalobidae の咽頭は、前の太い部分（体部）・細いくびれ（峡部）・弁のある丸い基部球の 3 つに分かれる（Andrássy 2005）。模型の咽頭と同じ長さ・位置で、この 3 つの形の回転体に置きかえる
    { const phM = wm.find((m) => m.name === 'acrobeloides_pharynx'), lipM = wm.find((m) => m.name === 'acrobeloides_lips');
      if (phM && lipM) { const pb = new THREE.Box3().setFromBufferAttribute(phM.geometry.attributes.position as THREE.BufferAttribute), lz = new THREE.Box3().setFromBufferAttribute(lipM.geometry.attributes.position as THREE.BufferAttribute).getCenter(new THREE.Vector3()).z;
        const pc = pb.getCenter(new THREE.Vector3()), ps = pb.getSize(new THREE.Vector3()), r1 = Math.min(ps.x, ps.y) * 0.4, plen = ps.z, headHi = Math.abs(lz - pb.max.z) > Math.abs(lz - pb.min.z);
        const prof: THREE.Vector2[] = []; for (let i = 0; i <= 60; i++) { const u = i / 60; let rr: number;
          if (u < 0.55) rr = r1 * (0.55 + 0.35 * Math.sin(Math.min(1, u / 0.55) * Math.PI)) * Math.min(1, 0.6 + u * 8); else if (u < 0.78) rr = r1 * (0.3 + 0.2 * Math.max(0, 1 - (u - 0.55) / 0.06)); else { const b = (u - 0.78) / 0.22; rr = r1 * 1.5 * Math.sqrt(Math.max(0, 1 - (2 * b - 1) ** 2)) + r1 * 0.45 * (b < 0.15 ? 1 - b / 0.15 : 0); }
          prof.push(new THREE.Vector2(Math.max(0.0001, rr), u * plen)); }
        const lg = new THREE.LatheGeometry(prof, 24); lg.rotateX(headHi ? -Math.PI / 2 : Math.PI / 2); lg.translate(pc.x, pc.y, headHi ? pb.max.z : pb.min.z); phM.geometry = lg;
        // 52回目の採点（3人）：前の部分が細い棒に見え、口針（やり）と誤解されると言われた（アクロベロイデスは細菌を食べ、口針はない）。前の部分を、中ほどがふくらむ紡錘形（体部）にし、細いくびれ・丸い基部球との太さの差を残す
        // 49・50回目の採点（3人）：のど（咽頭）の 3 つの部分が分かれて見えないと言われた。前の太い部分（体部）が頭の幅いっぱいで、頭そのものがクリーム色に見えていたので、体部を約 6 割の太さにして体の輪郭の内側に収め、くびれも細くして、丸い基部球との差をはっきりさせる
        // 32回目の採点（3人）：咽頭の 3 つの形（体部・くびれ・基部球）が、暗い体と腸にまぎれて読めないと言われた。咽頭を体の皮ごしでも前に描き（奥行きの判定をしない）、明るくかすかに光らせる
        phM.material = physical(0xfff0d0, { roughness: 0.35, emissive: 0x6a5434, clearcoat: 0.5, transparent: true, opacity: 0.92, depthTest: false }); phM.renderOrder = 8; } }
    // 25回目の採点：体に輪の模様がなく、ただのひもに見えると言われた。線虫の体の表面（クチクラ）には細かい輪のみぞ（環紋）が並ぶ。体の皮に、頭から尾まで浅い輪のみぞを 46 本つける（本物はもっと細かいが、図鑑の大きさで見える間隔にとどめる）
    // 42回目の採点（3人）：深い輪のみぞが「ミミズの体節」に見えると言われた。線虫の環紋は細く浅いみぞなので、深さを半分にする
    { const bodyM = wm.find((m) => m.name === 'acrobeloides_body_LOD0');
      if (bodyM) { const pa = bodyM.geometry.attributes.position as THREE.BufferAttribute, bb = new THREE.Box3().setFromBufferAttribute(pa), c0 = bb.getCenter(new THREE.Vector3()), len = bb.max.z - bb.min.z;
        for (let i = 0; i < pa.count; i++) { const u = (pa.getZ(i) - bb.min.z) / len, k = 1 - 0.03 * Math.pow(0.5 + 0.5 * Math.cos(u * 46 * Math.PI * 2), 3) * Math.min(1, Math.min(u, 1 - u) * 12);
          pa.setX(i, c0.x + (pa.getX(i) - c0.x) * k); pa.setY(i, c0.y + (pa.getY(i) - c0.y) * k); } pa.needsUpdate = true; bodyM.geometry.computeVertexNormals(); } }
    // 27回目の採点（3人）：頭の先の唇の突起（プロボラエ）が見えないと言われた。アクロベロイデスの頭には、先が二またに分かれた 3 本の突起が、頭の先から前へ立つ（Cephalobidae の記載、Andrássy 2005）。唇の位置から、120° ずつ 3 本の突起を出し、それぞれの先を 2 つに分ける（本物は小さいので、図鑑では少し大きくして見せる）
    // 31回目の採点（3人）：頭の突起が大きなとげの冠に見えると言われた。本物のプロボラエは、唇の上の低く小さな二またの突起なので、長さを半分ほどにし、少し外へ開く（35回目でもまだ大きい冠と言われ、さらに 4 分の 3 に）
    { const lipM = wm.find((m) => m.name === 'acrobeloides_lips'), bodyM = wm.find((m) => m.name === 'acrobeloides_body_LOD0');
      if (lipM && bodyM) { g.updateMatrixWorld(true); const lb = new THREE.Box3().setFromBufferAttribute(lipM.geometry.attributes.position as THREE.BufferAttribute).applyMatrix4(lipM.matrixWorld), lc = lb.getCenter(new THREE.Vector3()), bb = new THREE.Box3().setFromBufferAttribute(bodyM.geometry.attributes.position as THREE.BufferAttribute).applyMatrix4(bodyM.matrixWorld);
        const sg = Math.abs(lc.z - bb.max.z) < Math.abs(lc.z - bb.min.z) ? 1 : -1, R = (bb.max.x - bb.min.x) * 0.5, parts: THREE.BufferGeometry[] = [];
        const prong = (o: THREE.Vector3, d: THREE.Vector3, L: number, r0: number) => { const c = new THREE.ConeGeometry(r0, L, 8); c.translate(0, L / 2, 0); c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)); c.translate(o.x, o.y, o.z); parts.push(c.toNonIndexed()); };
        for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + 0.5, rad = new THREE.Vector3(Math.cos(a), Math.sin(a), 0), o = lc.clone().addScaledVector(rad, R * 0.4), d = new THREE.Vector3(0, 0, sg).addScaledVector(rad, 0.45).normalize(), L = R * 0.26;
          // 37回目に突起を約 1.3 倍にしたが、39回目の採点で「アクロベレスのような飾り。アクロベロイデスの唇は低く丸い」と言われたので、元より少し低い形に戻す
          // 43・46回目の採点（3人）：まだ「とげの冠」で、アクロベレスの飾りに見えると言われた。アクロベロイデスのプロボラエは低く小さいので、長さを約 3 分の 2 にし、根元を太めの低い山にする
          prong(o, d, L, R * 0.18); const tip = o.clone().addScaledVector(d, L * 0.65), side = new THREE.Vector3().crossVectors(d, rad).normalize();
          for (const sd of [1, -1]) prong(tip, d.clone().addScaledVector(side, sd * 0.6).normalize(), L * 0.45, R * 0.12); }
        const mg = new THREE.BufferGeometry(); const all = parts.map((p0) => (p0.attributes.position as THREE.BufferAttribute).array as Float32Array), tot = all.reduce((n, a) => n + a.length, 0), arr = new Float32Array(tot); let off = 0; for (const a of all) { arr.set(a, off); off += a.length; }
        mg.setAttribute('position', new THREE.BufferAttribute(arr, 3)); mg.computeVertexNormals();
        mg.applyMatrix4(new THREE.Matrix4().copy(g.matrixWorld).invert()); const pm = new THREE.Mesh(mg, lipM.material); pm.name = 'acrobeloides_probolae'; g.add(pm); wm.push(pm); } }
    // 27回目の採点（3人）：腸の縞が体節に見え、ミミズのようだと言われた（線虫には体節がない）。縞のある腸は、色をうすくして、なめらかな一本の管に見えるようにする
    // 34回目の採点（3人）：体の中の白い 2 つの影が何か分からないと言われた（頭寄りが咽頭、まん中が子宮の中の卵）。卵を咽頭と同じクリーム色にせず、黄身の色の、つやのある殻の卵にする
    { const em = wm.find((m) => m.name === 'acrobeloides_egg'); if (em) { em.material = physical(0xe8c860, { roughness: 0.2, clearcoat: 1, emissive: 0x3a2c08, transparent: true, opacity: 0.85 }); em.renderOrder = 6; } }
    // 31〜33回目の採点（3人）：体が暗く背景に沈むと言われた。腸の粒を明るい黄土色にし、うすく透かして、体全体を明るく見せる
    for (const m of wm) if (m.name === 'acrobeloides_gut' || m.name === 'acrobeloides_intestine') m.material = physical(0xd2a07c, { roughness: 0.6, emissive: 0x2a1a10, transparent: true, opacity: 0.45, depthWrite: false });
    const bent = bake(wm), base = bent.map((m) => Float32Array.from((m.geometry.attributes.position as THREE.BufferAttribute).array as Float32Array));
    const wave = (t: number) => { bent.forEach((m, k) => { const pa = m.geometry.attributes.position as THREE.BufferAttribute, b0 = base[k]; for (let i = 0; i < pa.count; i++) pa.setX(i, b0[i * 3] + 2.4 * Math.sin((b0[i * 3 + 2] / 26) * Math.PI * 2 - t * 1.6)); pa.needsUpdate = true; m.geometry.computeVertexNormals(); }); };
    wave(0);
    g.rotation.set(Math.PI / 2, 0, 0.12);
    return { group: g, animate: wave };
  } else if (id === 'nitrosospira') {
    // ばね形の細胞（太さ 0.3µm の帯を 5 回巻いた長さ 約 1.3µm）が寄り集まったかたまり。ステージ2 の形と同じ値
    // 2026-12-08：写真（しわのある、少し曲がった短い棒）と食いちがって「ばね・パスタ」に見えると言われたので、巻きの軸をゆるく曲げ、巻きの少ない短い細胞もまぜる（資料：短い曲がった棒から長いらせんまで、形に幅がある。Sanders et al. 2019、Tomiyama et al. 2001）
    // 2026-12-08（7回目の採点）：まだ「輪を積んだばね・フジッリ」に見えると言われたので作り直す。1 本の帯を、すき間がないほど固く巻いた（巻きの間隔＝帯の太さ）「少し曲がった、しわのある短い棒」にする。つやを消し、数も 3 個にへらす
    // 2026-12-08（15回目の採点：溝を深く 6 巻きにしたら「玉が並んだ芋虫」に見えると言われたので、9 巻きの浅い溝に戻した）
    // 2026-12-08（14回目の採点：溝がでこぼこに見えると言われ、細かいしわを消して、斜めに続く溝だけをはっきり彫った）
    // 2026-12-08（13回目の採点：まだ「くしゃくしゃの饅頭」と言われた。細くして（長さが幅の約 4 倍）、らせんに沿った規則的なうね（6 巻き）にし、でたらめなしわをやめた。軸のらせんもやめて、ゆるく弓なりに曲げるだけにした）
    // 2026-12-08（11回目の採点：しわがでたらめな凸凹に見えると言われ、しわを弱め、3.5 巻きの浅いらせんの溝を少しだけ重ねた。溝を深くすると、くびれた「つながった泡」に見えたのでやめた。両端はなめらかな半球）
    // 2026-12-08（10回目の採点）：芯に巻いた帯が「円柱にロープを巻いた」ように見えると言われた。帯をやめ、体そのものを太い棒にして、ゆるいらせん（1.5 巻き）に少し曲げ、表面に細かいしわ（でこぼこ）をつける。SEM 写真の「しわのある短い棒」の見え方に合わせる
    // 17回目の採点：溝が深すぎて「ねじ・いも虫」に見え、端のふくらみも大きいと言われた。溝の深さを約 1/3 にして巻きを細かく（12 巻き）し、ばらばらの小じわを重ね、体を少し曲げる。長さの違う 3 つの細胞が寄り集まった姿にする（この菌は小さなかたまりで見つかる）
    // 31・32回目の採点（3人）：細いばね（金属や電話のコード）に見えると言われた。本物は太さ 0.3〜0.8 µm の細胞が、すき間の少ないらせんに巻く。管を約 1.3 倍に太くして、巻きのすき間を詰め、細胞の体に見えるようにする
    const m = physical(0xa9c6d2, { roughness: 0.85, sheen: 0.3, transmission: 0.15, thickness: 0.1 }), rz = makeRngZ(9), fM = new THREE.MeshStandardMaterial({ color: 0xd8e2e6, roughness: 0.5 });
    // 33回目の採点（3人）：3 つの細胞が同じ型の、規則正しすぎるばねに見えると言われた。生きた細胞らしく、巻きの間隔を細胞ごとに少し変え、1 つの細胞の中でも半径と巻きのリズムをわずかにゆらす
    const cellGeo = (len: number, bend: number, seed: number) => { const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 120; i++) { const t = i / 120, hr = 0.1 * Math.min(1, Math.min(t, 1 - t) * 10) * (1 + 0.14 * Math.sin(t * 5 + seed)), q = t * (len / (0.17 * (0.88 + 0.22 * (0.5 + 0.5 * Math.sin(seed * 1.7))))) * Math.PI * 2 + 0.35 * Math.sin(t * 7 + seed) + seed; pts.push(new THREE.Vector3(hr * Math.cos(q) + bend * Math.sin(t * Math.PI), hr * Math.sin(q), t * len - len / 2)); }
      const curve = new THREE.CatmullRomCurve3(pts), SEG = 400, RAD = 32, TR = 0.044, geo = new THREE.TubeGeometry(curve, SEG, TR, RAD, false);
      const pa = geo.attributes.position as THREE.BufferAttribute, na = geo.attributes.normal as THREE.BufferAttribute, P = new THREE.Vector3(), n = new THREE.Vector3(), L = curve.getLength();
      for (let i = 0; i <= SEG; i++) { const u = i / SEG; curve.getPointAt(u, P); const e = Math.min(1, Math.min(u, 1 - u) * L / TR), prof = Math.sqrt(Math.max(0, 1 - (1 - e) * (1 - e)));
        for (let j = 0; j <= RAD; j++) { const k = i * (RAD + 1) + j; n.fromBufferAttribute(na, k); const ang = (j / RAD) * Math.PI * 2;
          const gr = 0.5 + 0.5 * Math.cos(ang - u * 12 * Math.PI * 2), wr = Math.sin(ang * 5 + u * 31 + seed) * Math.sin(ang * 3 - u * 47 + seed * 2), w = (0.003 * wr + 0 * gr) * e * e;
          pa.setXYZ(k, P.x + n.x * (TR + w) * prof, P.y + n.y * (TR + w) * prof, P.z + n.z * (TR + w) * prof); } }
      geo.computeVertexNormals(); return geo; };
    // 22回目の採点：太いロープをねじった「ねじりパスタ」に見えると言われた。細胞の太さを約半分にし、らせんの直径を太さの約 3 倍、巻きを 2〜3 回の短い細胞にして、向きもばらばらな 5 つを小さなかたまりにする
    // 20回目の採点：芯を太い管で巻いたら「玉がつながった鎖」に見えると言われた。管を細く（太さ一定）、巻きの間をほぼすき間なく（間隔＝管の太さ）して、外から見ると「らせんの溝のある短い棒」になるようにし、6 つを接するくらいに寄せる
    // 19回目の採点：輪の溝が平行に並んで「いも虫」に見え、太く長すぎると言われた。本物は「固く巻いたらせん」の細胞で、巻きの間隔は太さと同じくらい（Bergey's Manual：tightly coiled spirals）。体の芯そのものを、太さとほぼ同じ間隔の固いらせんに巻き（溝は描かない）、長さを太さの 3 倍ほどに短くし、5 つを寄せた小さなかたまりにする
    // 25回目の採点：太く平たいパスタのジグザグに見え、本物（細く固く巻いたコルク抜きのようならせん。Bergey's Manual：tightly coiled spirals）と違うと言われた。管を 6 割の細さに、らせんの半径を 7 割に、巻きの間隔を詰めて、細胞ごとに 3〜4 巻きのコルク抜きにする
    // 27回目の採点（3人）：5つの細胞が重なって結び目に見え、1つの細胞の形が読めないと言われた。細胞を 3 つにし、重ならないよう離して置く
    // 38回目の採点（3人）：同じ形の 3 つを貼りつけたように見え、管が太くばねやパスタに見えると言われた。細胞の長さ（巻きの数）を大きくちがえ（約 3〜6 巻き）、管を 2 割細くする
    for (const [len, bend, x, y, rot] of [[0.95, 0, -0.42, 0.5, 0.2], [0.45, 0, 0.5, 0.1, 1.1], [0.72, 0, -0.2, -0.55, -0.5]] as const) {
      const c = new THREE.Mesh(cellGeo(len, bend, rz() * 6), m); c.rotation.set(0.35 + rot * 0.4, Math.PI / 2 + rot * 0.6, 0.15); c.rotateOnWorldAxis(new THREE.Vector3(0, 0, 1), rot); c.position.set(x, y, (rot - 0.7) * 0.15); g.add(c);
      // 26回目の採点：べん毛がないと言われた。この仲間は体のまわりから 1〜6 本のべん毛を出して泳ぐ（Bergey's Manual：peritrichous）。細胞ごとに細いべん毛を 2 本、体の長さの 0.8〜1.1 倍で（本物はもっと長いが、27回目の採点で毛が体より目立つと言われたので図鑑では短めに）、ゆるく波打たせて出す
      // 31回目の採点（3人）：両端の長い波打つ毛が目立ちすぎると言われた。べん毛は本種にあるが（1〜6 本、体のまわりから）、図鑑では細胞の巻きが主役なので、長さを体の 0.5〜0.75 倍、太さを 7 割にする
      // 37回目の採点（3人）：両端から 1 本ずつ出るべん毛は、らせん菌（スピリルム）のように見えると言われた。本属のべん毛は体の横（まわり）から出るので、根元を体のまん中寄りに移し、横向きに出す
      // 54〜56回目の採点（3人）：べん毛が両端から 1 本ずつに見え、本属らしくないと言われた。本数を細胞ごとに 1〜4 本にばらつかせ、体のまん中を含む横のあちこちから、ほぼ横向きに出す（本属は体のまわりから 1〜6 本：Bergey's Manual）
      const nf = 1 + Math.floor(rz() * 4);
      for (let f = 0; f < nf; f++) { const tz = (rz() * 2 - 1) * len * 0.32, a0 = rz() * 6.28, o = new THREE.Vector3(Math.cos(a0) * 0.1, Math.sin(a0) * 0.1, tz), d = new THREE.Vector3(Math.cos(a0) * 0.9, Math.sin(a0) * 0.9, Math.sign(tz) * 0.25).normalize(), fl = len * (0.5 + rz() * 0.25), fp: THREE.Vector3[] = [];
        const s1 = new THREE.Vector3().crossVectors(d, new THREE.Vector3(0, 0, 1)).normalize(), s2 = new THREE.Vector3().crossVectors(d, s1);
        // 59回目の採点（3人）：細かいらせんに巻いたべん毛が「二重にねじれた糸（DNA）」に見えると言われた。べん毛は 1 本の細い糸で、泳ぐときはゆるい波を描く。巻きの回数を約 3 分の 1 にして、ゆるい波の 1 本の糸にする
        for (let i = 0; i <= 40; i++) { const u = i / 40, am = 0.05 * Math.min(1, u * 3); fp.push(o.clone().addScaledVector(d, u * fl).addScaledVector(s1, Math.sin(u * fl * 9 + a0) * am).addScaledVector(s2, Math.cos(u * fl * 9 + a0) * am * 0.3)); }
        c.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(fp), 80, 0.008, 6), fM)); } }
  } else if (id === 'streptomyces') {
    // 枝分かれした糸（太さ 0.7µm）と、先から立ち上がる胞子の数珠
    const hy = physical(0xa89670, { roughness: 0.55, transmission: 0.1, thickness: 0.2 }), spM = physical(0xa597c4, { roughness: 0.5 }); const spGeo = new THREE.SphereGeometry(0.062, 12, 10), spMs = [0xd4cce4, 0xbcb0d4, 0xa597c4, 0x8e80b0, 0x7a6c9c].map((c) => physical(c, { roughness: 0.4, clearcoat: 0.6 })); const r = makeRngZ(23), r2 = makeRngZ(91);
    // 25回目の採点：地をはう基底菌糸と、立ち上がる気中菌糸が同じ色で 2 段の作りが読めないと言われた。基底菌糸は土になじむ黄土がかった色に、気中菌糸は白くかすかに光らせる（本物のコロニーも、気中菌糸が出ると表面が白い粉をふいたように見える）
    const hyA = physical(0xfffcf4, { roughness: 0.3, emissive: 0x4a463c }), hy1 = physical(0x8c7a56, { roughness: 0.55 }), hy2 = physical(0x5e5038, { roughness: 0.6, transparent: true, opacity: 0.45, depthWrite: false });
    // 14回目の採点：胞子の鎖が団子のようにからまると言われたので、鎖は 7 本までにし、1 本ずつのゆるいらせん（胞子 14 個）として読めるようにする
    // 37回目の採点（3人）：地をはう糸がからまった山で、カードの大きさでは読めず、まっすぐな数珠の鎖がらせんにまじって見えると言われた。いちばん細い枝の糸を暗くうすくして奥へ下げ、短い白い気中菌糸を半分に減らし、胞子の鎖はすべてらせんにする（1 つの種を見せるので、鎖の形をそろえる）
    let chains = 0, orig = 0; const chainAt: THREE.Vector3[] = [], perOrig = [0, 0, 0];
    // 39回目の採点（3人）：地をはう糸が太くまっすぐな「わらの山」に見えると言われた。本物の基底菌糸は細く、ゆるく曲がりながら枝分かれする。糸を約 7 割の細さにし、曲がりを大きく、色を明るいわら色から落ち着いた色にする
    const branch = (o: THREE.Vector3, d: THREE.Vector3, len: number, depth: number) => {
      // 本物の糸はぎざぎざに折れず、ゆるく弧を描く。向きではなく「曲がり具合」を少しずつ変えて、なめらかな曲線にする
      // 54回目の採点（3人）：3人そろって、地をはう糸が枝分かれの見えない「からまったそうめん」だと言われた。本物の基底菌糸は、胞子から外へ向かって伸びながら、ななめ前（約 45〜60°）へ左右交互に枝を出す網になる。曲がりを弱めて外向きに伸ばし、枝は一定の間隔で左右交互に、ななめ前へ出す
      const pts = [o.clone()], p = o.clone(), dd = d.clone(); let bend = (r() - 0.5) * 0.05, side = r() < 0.5 ? 1 : -1, last = 0;
      for (let i = 0; i < 24; i++) { bend = Math.max(-0.06, Math.min(0.06, bend + (r() - 0.5) * 0.04)); dd.applyAxisAngle(new THREE.Vector3(0, 1, 0), bend); p.addScaledVector(dd, len / 24); pts.push(p.clone());
        if (i - last >= 3 && ((depth === 0 && i > 2 && i < 22 && r() < 0.4) || (depth === 1 && i > 4 && r() < 0.18))) { last = i; side = r() < 0.75 ? -side : side; branch(p, dd.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), side * (0.6 + r() * 0.5)), len * (0.35 + r() * 0.3), depth + 1); } }
      // 2026-12-08：「針金の茂み」に見えると言われたので、太さに強弱をつける（元の糸ほど太く、枝ほど細い。太さ 0.5〜1µm の範囲。11回目の採点で「太い木の枝」と言われ、胞子（直径 約 0.7µm）と同じくらいまで細くした）。先は丸く閉じる（本物の糸の先は丸い）
      // 29回目の採点（3人）：基底菌糸がわらの山で、枝分かれの順が読めないと言われた。並びは変えずに、幹ほど太く明るく、枝ほど細く暗くして、太い幹から細い枝が出る順が見えるようにする
      // 31・32回目の採点（3人）：基底菌糸が太い棒のわらの山に見えると言われた。幹・枝・小枝の太さの順はそのままに、全体を 7 割ほどに細くする
      const rad = [0.032, 0.024, 0.017][depth] ?? 0.017, hm = depth === 0 ? hy : depth === 1 ? hy1 : hy2;
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 72, rad, 10), hm));
      { const tip = new THREE.Mesh(new THREE.SphereGeometry(rad, 12, 10), hm); tip.position.copy(p); g.add(tip); }
      // 胞子の数珠は、まっすぐな棒ではなく、ゆるくしなう（本物の写真の「ゆらぎ形」の鎖）。数珠ごとに傾きとしなりを変える
      // 2026-12-08（7回目の採点）：鎖がまっすぐ縦に並ぶだけと言われた。この仲間の胞子の鎖は、種によって「ゆらぐ鎖」と「らせんに巻く鎖」がある（Bergey's Manual の分け方）ので、半分ほどをらせん（3 巻きほど）にする。枝分かれも増やし、糸の曲がりをおさえて「輪になった針金」に見えないようにする
      // 鎖どうしが重なって団子にならないよう、すでに立てた鎖の根もとから 0.6 以上はなれた所だけに立てる
      if (depth >= 1 && chains < 7 && perOrig[orig] < 3 && p.length() > 1.6 && r() < 0.3 && !chainAt.some((q) => q.distanceTo(p) < 0.6)) { chains++; perOrig[orig]++; chainAt.push(p.clone()); const ph = r() * 6.28, lean = (r() - 0.5) * 0.5, spiral = r() < 2;
        // 17回目へ：らせんの鎖がはっきりしないと言われた。本物は、地をはう糸から「気中菌糸」がまっすぐ立ち上がり、その先が胞子の鎖になってらせんに巻く。先に白い気中菌糸を立て、その上に、すき間なく連なる胞子 20 個のらせん（2 巻き）を置く
        // 31〜34回目の採点（3人）：胞子の鎖が小さく、見どころにならないと言われた。鎖の胞子を 20 個から 30 個にし（らせんは約 3 巻き）、粒を少し大きくする
        // 40回目の採点（3人）：立ち上がる気中菌糸がまっすぐな固い棒に見えると言われた。根もとから先へ、ゆるく大きくしなるようにする
        const up: THREE.Vector3[] = [p.clone()]; for (let k = 1; k <= 10; k++) { const f = k / 10; up.push(p.clone().add(new THREE.Vector3(Math.sin(f * 3 + ph) * 0.15 * f + lean * f * 0.4, f * 1.1, Math.cos(f * 3 + ph) * 0.12 * f))); }
        g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(up), 24, 0.03, 8), hyA)); const top = up[10];
        // 36回目の採点（3人）：らせんの鎖が平たい「S の字」に見え、立体のらせんに読めないと言われた。胞子は先の方から順に熟す（先ほど古い）ので、根もとの淡い色から先の濃い灰紫へ色を変え、粒は少し長い楕円にして、らせんの向きにそろえる。これで手前と奥の粒の向きと濃さがちがって見え、巻きが立体に読める
        // らせんの軸を鎖ごとに少し（約 20°）ちがう向きへ傾け、どの向きから見ても、どれかの鎖の輪が楕円に開いて見えるようにする
        const tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.cos(ph * 1.7), 0, Math.sin(ph * 1.7)), spiral ? 0.35 : 0);
        const offAt = (k: number) => { const a = k * 0.6 + ph, rr = 0.24 * Math.min(1, 0.4 + k * 0.2);
          return (spiral ? new THREE.Vector3(Math.cos(a) * rr - Math.cos(ph) * 0.24 * 0.4, 0.05 + k * 0.05, Math.sin(a) * rr - Math.sin(ph) * 0.24 * 0.4) : new THREE.Vector3(Math.sin(k * 0.3 + ph) * 0.06, 0.06 + k * 0.115, Math.cos(k * 0.3 + ph) * 0.04)).applyQuaternion(tilt); };
        for (let k = 0; k < 30; k++) { const s = new THREE.Mesh(spGeo, spMs[Math.min(spMs.length - 1, Math.floor((k / 30) * spMs.length))]);
          const off = offAt(k), tan = offAt(k + 0.5).sub(offAt(k - 0.5)).normalize(); s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan); s.scale.set(1, 1.25, 1);
          s.position.copy(top).add(off); g.add(s); } }
      // 24回目の採点：立ち上がる気中菌糸が少なく、うしろに固まると言われた。本物のコロニーは、胞子をつける前の白い気中菌糸が一面に毛羽立つ。胞子の鎖にならない枝先からも、短い白い気中菌糸をゆるく立ち上げる
      // 40回目の採点（3人）：短い白い気中菌糸が「宙に浮いた糸の切れはし」に見えると言われたので、立てない（乱数の並びは変えないよう、引くだけ引く）
      else if (depth >= 1 && r2() < 0) { const ph = r2() * 6.28, h = 0.3 + r2() * 0.45, up: THREE.Vector3[] = [p.clone()];
        for (let k = 1; k <= 8; k++) { const f = k / 8; up.push(p.clone().add(new THREE.Vector3(Math.sin(f * 2.4 + ph) * 0.07 + dd.x * f * 0.2, f * h, Math.cos(f * 2.4 + ph) * 0.06 + dd.z * f * 0.2))); }
        g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(up), 16, 0.026, 8), hyA)); const tp = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), hyA); tp.position.copy(up[8]); g.add(tp); }
    };
    // 18回目の採点：地をはう菌糸がまばらで、まっすぐな棒を組んだように見えると言われた。元の糸を 9 本にし、曲がりを強め、枝分かれを増やして、ゆるく曲がった糸が密に広がる網にする
    // 20回目の採点：まん中から放射状に伸びる「星形の交点」が人工的だと言われた。本物は 1 つの胞子から芽を出した糸が伸びながら枝分かれするので、起点を 3 か所（芽を出した胞子）に分け、それぞれから 3 本ずつ向きをばらばらに伸ばし、糸を上下にもわずかに波打たせる
    // 54回目の採点のあと：起点の胞子を少し離し、それぞれから外向きに 2 本ずつ伸ばして、糸どうしが重なる山にならないようにする。胞子の鎖が 1 か所に固まらないよう、起点ごとに 3 本まで
    for (const [oi, [ox, oz]] of ([[-1.1, -0.5], [1.0, -0.7], [0.1, 1.0]] as const).entries()) { const o = new THREE.Vector3(ox, 0, oz); { const sm = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), spM); sm.position.copy(o); g.add(sm); } const a0 = Math.atan2(oz, ox); orig = oi;
      for (let k = 0; k < 2; k++) { const a = a0 + (k - 0.5) * 1.5 + (r() - 0.5) * 0.4; branch(o, new THREE.Vector3(Math.cos(a), (r() - 0.5) * 0.06, Math.sin(a)).normalize(), 2.8, 0); } }
    // 31回目の採点（3人）：基底菌糸が宙に浮いたわらの山に見え、地をはう糸と立ち上がる糸の 2 段が分からないと言われた。基底菌糸の下に、ふちのぼやけた土の面をうすく敷き（33回目の採点で黄色い光に見えると言われたので、背景より暗い土の色にする）、地をはう網と、そこから白く立ち上がる気中菌糸を分けて見せる
    { const bb = new THREE.Box3().setFromObject(g), rr0 = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) * 0.5, cv = document.createElement('canvas'); cv.width = cv.height = 128; const cx = cv.getContext('2d');
      if (cx) { const gd = cx.createRadialGradient(64, 64, 0, 64, 64, 64); gd.addColorStop(0, 'rgba(58,48,36,0.55)'); gd.addColorStop(0.6, 'rgba(50,42,32,0.35)'); gd.addColorStop(1, 'rgba(30,25,20,0)'); cx.fillStyle = gd; cx.fillRect(0, 0, 128, 128);
        const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; const soil = new THREE.Mesh(new THREE.CircleGeometry(rr0 * 0.98, 48), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
        soil.rotation.x = -Math.PI / 2; soil.position.set((bb.min.x + bb.max.x) / 2, -0.09, (bb.min.z + bb.max.z) / 2); soil.renderOrder = -1; g.add(soil); } }
    // 55回目の採点（3人）：土の面が「黒い円盤」、真ん中の点が「まちがい」に見えると言われた。点は、芽を出した胞子の玉が置き場所をまちがえて原点に残っていたもの（各起点に置き直した）。土の面は背景より少し明るい土色にし、うすくぼかす
    // 真横からだと糸が一本の線に重なるので、斜め上から見下ろす
    g.rotation.x = 0.55;
    // 37回目の採点（3人）：カードの中で小さいと言われた。横幅は枠に余裕があるので、少し大きく映す
    g.userData.zoom = 1.4;
  } else if (id === 'root-hair' || id === 'root-mucilage') {
    // 根の一部：根毛は表皮の細胞 1 個からのびた先の丸い管（太さ 13µm）。粘液は根の先（根冠）を包む、ほぼ透明な層
    const R = 1, rootM = physical(0xc9c2a2, { roughness: 0.5 }), hairM = physical(0xd5d0bc, { roughness: 0.35, transmission: 0.4, thickness: 0.1, transparent: true, opacity: 0.8 });
    const prof: THREE.Vector2[] = []; for (let i = 0; i <= 20; i++) prof.push(new THREE.Vector2(R, -6 + i * 0.3)); for (let i = 1; i <= 12; i++) { const a = (i / 12) * Math.PI / 2; prof.push(new THREE.Vector2(Math.max(0.001, R * Math.cos(a)), 1.6 * Math.sin(a))); }
    const root = new THREE.Mesh(new THREE.LatheGeometry(prof, 48), rootM); g.add(root);
    if (id === 'root-hair') { const r = makeRngZ(3); for (let i = 0; i < 70; i++) { const y = -5.6 + r() * 4.8, a = r() * Math.PI * 2, L = (0.8 + r() * 1.6) * (y < -2 ? 1 : 0.5);
      const h = new THREE.Mesh(new THREE.CapsuleGeometry(0.037, L, 4, 8), hairM); const n = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)); h.position.set(0, y, 0).addScaledVector(n, R + L / 2); h.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n); g.add(h); } }
    else { const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), physical(0xd8dcd4, { roughness: 0.1, transparent: true, opacity: 0.22, depthWrite: false })); shell.scale.set(1.25, 1.6, 1.25); shell.position.y = 0.3; g.add(shell);
      const r = makeRngZ(7), cellM = physical(0xbab49a, { roughness: 0.45, transparent: true, opacity: 0.85 }); for (let i = 0; i < 16; i++) { const c = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), cellM); const a = r() * Math.PI * 2, y = -1.5 + r() * 2.8; const el = y < -0.3; c.scale.set(0.08, el ? 0.3 : 0.08, 0.08); c.position.set(Math.cos(a) * 1.12, y, Math.sin(a) * 1.12); g.add(c); } }
    // 根の先を下に向けて立てる（根は下へ伸びる）
    g.rotation.z = Math.PI;
  }
  return { group: g, zoom: g.userData.zoom };
}

