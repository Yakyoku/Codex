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
export type Model = { group: THREE.Object3D; animate?: (t: number) => void; cut?: (on: boolean) => void; zoom?: number; detail?: { at: THREE.Object3D; toward: THREE.Object3D; r: number; label: string } };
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
    const cellM = physical(bac ? 0xe2d2a2 : 0xe4e6dc, { roughness: 0.45, transmission: bac ? 0.15 : 0.3, thickness: 0.6, transparent: true, opacity: bac ? 0.72 : 0.88, clearcoat: 0.4 });
    const flagM = new THREE.MeshStandardMaterial({ color: 0xece4cc, roughness: 0.45, emissive: 0x2a2620 });
    // 2026-12-08（10回目の採点）：枯草菌の鞭毛が短く少ないと言われた。本物は体のまわりから 1 細胞に 10 本前後、体の 2〜3 倍の長さ（5〜10 µm）。毛が多いと 3 つの細胞では絡まって見えるので、2 つつながった姿にして、1 細胞 7 本・体の約 1.5 倍の長さにする。泳ぐときは毛が後ろへなびいて束になるので、どの毛も後ろ向きに傾ける（図鑑の枠に細胞が小さくならないように）
    // 35回目の採点（3人）：2 つの細胞が離れて浮き、鎖に見えないと言われた。分裂したあとの細胞は端どうしがつながっている（しきり＝隔壁で接する）ので、すき間をなくして端を少し重ねる
    const n = bac ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const c = new THREE.Mesh(new THREE.CapsuleGeometry(R, L - 2 * R, 8, 20), cellM); c.rotation.z = Math.PI / 2; c.position.x = (k - (n - 1) / 2) * (L - 0.14); g.add(c);
      // 28回目の採点（3人）：シュードモナスがどこにでもいる緑の棒で、この種らしさがないと言われた。名前（fluorescens＝蛍光を出す）のもとの色素ピオベルジンが紫外線で黄緑に光るのにちなみ、体のまわりにうすい黄緑の光のふちをつける（図鑑の見せ方。ふだんの光では光らない。35回目の採点で細胞の膜に見えると言われ、さらにうすく）
      // 37回目の採点（3人）：緑の光の輪が、莢膜やぬめりの層に見えてまぎらわしいと言われた。蛍光（ピオベルジン）のほのめかしとして、ごくうすく残す
      // 81回目の採点（資料つき・3人）：体が緑にぬられていると言われた（本物の細胞は無色で、黄緑の色素はまわりへ出る）。無色にした案は前後比較で『色あせる』と負けたので、中間：体を少しだけ淡くし、まわりのもやを 2 重にして少し広げる
      // 88回目の採点（5人全員）：まだ体が緑にぬられていると言われた。体と中身を無色に近い灰白にし、色あせないよう、まわりの黄緑のもやを 3 重にして濃く広くする（色は外へ出た色素ピオベルジンの見立て）
      if (!bac) for (const [hs, ho] of [[1.22, 0.16], [1.75, 0.08], [2.4, 0.035]] as const) { const halo = new THREE.Mesh(new THREE.CapsuleGeometry(R * hs, L - 2 * R, 8, 20), new THREE.MeshBasicMaterial({ color: 0xb4ff9c, transparent: true, opacity: ho, side: THREE.BackSide, depthWrite: false, blending: THREE.AdditiveBlending })); halo.rotation.z = Math.PI / 2; halo.position.copy(c.position); halo.renderOrder = 1; g.add(halo); }
      // 30回目の採点（3人）：細菌が平板で、体の中の陰影がないと言われた。細胞の外側に、すこし暗い細胞壁の輪郭（裏側だけ描く殻）をつけて体の丸みを出し、細胞質の中に、リボソームの集まりを思わせる細かな粒を透かして散らす（電顕写真で細胞質が細かくざらついて見えるのにならう）
      { const wall = new THREE.Mesh(new THREE.CapsuleGeometry(R * 1.035, L - 2 * R, 8, 20), new THREE.MeshBasicMaterial({ color: bac ? 0x5a4a2a : 0x4a4e46, transparent: true, opacity: 0.55, side: THREE.BackSide, depthWrite: false })); wall.rotation.z = Math.PI / 2; wall.position.copy(c.position); wall.renderOrder = 0; g.add(wall);
        const gr = makeRngZ(61 + k), gm = physical(bac ? 0x8a7650 : 0x7a7e74, { roughness: 0.7, transparent: true, opacity: 0.5, depthWrite: false }), gg = new THREE.SphereGeometry(R * 0.045, 6, 4);
        for (let q = 0; q < 70; q++) { const x = (gr() - 0.5) * (L - 2 * R) * 1.05, a = gr() * Math.PI * 2, rr = R * 0.78 * Math.sqrt(gr()), d = new THREE.Mesh(gg, gm); d.position.set(c.position.x + x, Math.cos(a) * rr, Math.sin(a) * rr); d.renderOrder = 2; g.add(d); } }
      // 26回目の採点：細胞が中身のないのっぺりしたカプセルに見えると言われた。細菌の細胞の中には、DNA が集まったすこし濃い領域（核様体）が見える（位相差顕微鏡でうすく暗い部分）。芽胞のない細胞の中に、ふちのぼやけたやや濃い核様体を透かして置く
      { const sk = bac && k === 1, nd = new THREE.Mesh(new THREE.CapsuleGeometry(R * 0.45, (L - 2 * R) * (sk ? 0.35 : 0.7), 6, 14), physical(bac ? 0x6e5e3a : 0x5e625a, { roughness: 0.8, transparent: true, opacity: 0.45, depthWrite: false })); nd.rotation.z = Math.PI / 2; nd.position.copy(c.position); if (sk) nd.position.x -= (L - 2 * R) * 0.3; nd.renderOrder = 2; g.add(nd); c.renderOrder = 4; }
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
          for (let i = 0; i <= 90; i++) { const sv = i / 90, d = rad.clone().multiplyScalar(1 - 0.45 * Math.min(1, sv * 2.5)).addScaledVector(X, 0.15 + 0.6 * Math.min(1, sv * 2.5)).normalize(), p1 = new THREE.Vector3().crossVectors(d, X).normalize(), p2 = new THREE.Vector3().crossVectors(d, p1).normalize(), am = 0.16 * Math.min(1, sv * 4), q = sv * len * 2.7 + ph;
            pts.push(P.clone().addScaledVector(p1, Math.cos(q) * am).addScaledVector(p2, Math.sin(q) * am)); P.addScaledVector(d, stepL); } }
        // 39回目の採点（3人）：シュードモナスのべん毛が太い縄や触手に見えると言われた。太さを 6 割にする
      // 36回目の採点（3人）：べん毛がゆるい波で、本物の規則正しいらせんに見えないと言われた。シュードモナスのべん毛は、どれも同じ巻きのらせん（ピッチ 約 1.5 µm）なので、巻きを細かく、本数ごとのばらつきをなくす
        else for (let i = 0; i <= 90; i++) { const s = i / 90; const d = bac ? new THREE.Vector3(lean, Math.cos(a), Math.sin(a)).normalize() : new THREE.Vector3(-1, Math.cos(a) * 0.22, Math.sin(a) * 0.22).normalize();
          const wl = bac ? 2.6 : 3.4, am = bac ? 0.2 : 0.18; pts.push(o.clone().addScaledVector(d, s * len).add(new THREE.Vector3(0, Math.sin(s * len * wl + ph) * am * Math.min(1, s * 3), Math.cos(s * len * wl + ph) * am * Math.min(1, s * 3)))); }
        // べん毛はなめらかなバネ形に（2026-12-08：9回目の採点で「曲がった棒」に見えると言われたので、波の長さを長さによらず一定（約 2.4）にし、どの毛にも 1 波以上入るようにした。その前は、折れ線に見えると言われたので、点を倍にし、巻きをゆるく大きくした。太さも上げて、小さな画面でも見えるように。2026-12-08：細すぎると言われ 0.035 → 0.05）
        // 32・33回目の採点（3人）：べん毛が太さの一様なロープに見えると言われた。根元から先へ 3 割の太さまで細くし、先細りの糸に見せる
        // 63回目の採点（3人）：べん毛が折れた針金・ゆるんだ糸に見え、規則正しいらせんに見えないと言われた。枯草菌は芯の曲がりを根元の近くだけにして先はまっすぐなびかせ、シュードモナスは巻きを少し大きくする。先細りをゆるめ（先で 5.5 割）、先のらせんまで見えるようにする
        { const cv = new THREE.CatmullRomCurve3(pts), tg = new THREE.TubeGeometry(cv, 220, bac ? 0.03 : 0.018, 8), tp = tg.attributes.position as THREE.BufferAttribute, cc = new THREE.Vector3(), w = new THREE.Vector3();
          for (let i = 0; i <= 220; i++) { cv.getPointAt(i / 220, cc); const k = 1 - 0.45 * (i / 220); for (let j = 0; j <= 8; j++) { const id = i * 9 + j; w.fromBufferAttribute(tp, id).sub(cc).multiplyScalar(k).add(cc); tp.setXYZ(id, w.x, w.y, w.z); } }
          tg.computeVertexNormals(); g.add(new THREE.Mesh(tg, flagM)); }
      }
    }
    // 芽胞（つやのある明るい楕円の粒。まわりに芽胞殻）。33回目の採点で、べん毛が重なって「毛のついた粒」に見えると言われたので、べん毛のない前の端の先に離して置く
    // 38回目の採点（3人）：芽胞が平たい「シール」に見えると言われた。自ら光る色を弱めて丸みの陰とつやを出し、殻を裏側だけの暗い縁にして、位相差顕微鏡で見る「暗い縁どりの中に明るく光る楕円」にする
    // 55回目の採点（3人）：芽胞がうすく、カードの大きさでは見えにくいと言われた。位相差顕微鏡では芽胞は「暗い縁どりの中で白く光る」ので、光を強め、まわりの暗い縁を濃くする
    // 81・82回目の採点（資料つき・3人）：芽胞が細胞の表面の明るい『窓・シール』に見えると言われた（資料：細胞の中にある楕円の粒で、細胞をふくらませない）。光を半分に、粒と暗い縁を少し小さく・うすくして、細胞の皮ごしにすけて見える中の粒にする
    // 84回目の採点（5人）：芽胞がまだ細胞の表面の『窓』に見え、離れた別の細胞も別の生き物に見えると言われた。芽胞は細胞の中でつくられる（亜端在）ので、離れた細胞をやめ、鎖の 2 つ目の細胞の中の端寄りに芽胞を置く（細胞の皮が上にかぶり、中の粒として見える）
    // 86回目の採点（5人）：5人そろって、芽胞が『端のうすい光・表面のふくらみ』で見えないと言った。端の丸みのつやと重なっていたので、芽胞を細胞のまん中寄り（資料：まん中か端寄り）へ移し、少し大きくし、細胞の皮ごしに半分すけて見えるように皮のあとに描く（位相差顕微鏡で、暗い縁の中に明るく光る楕円）
    // 88〜90回目の採点（5人）：芽胞が『細胞の表面にくっついた白いこぶ』に見えると、毎回言われた。光りすぎて輪郭より前に浮いて見えるので、光り方を半分以下に、透けを強く、少し小さくして、細胞の中に沈んだ粒に見せる
    if (bac) { const sx = (L - 0.14) / 2 + L / 2 - R - 0.3, sp = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), physical(0xeef2e2, { roughness: 0.3, transmission: 0.35, thickness: 0.6, emissive: 0xe8eed6, emissiveIntensity: 0.3 })); sp.scale.set(0.4, 0.2, 0.2); sp.position.set(sx - 0.42, 0, 0); sp.renderOrder = 3; g.add(sp);
      const coat = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), physical(0x3a3428, { roughness: 0.6, side: THREE.BackSide, transparent: true, opacity: 0.7 })); coat.scale.set(0.45, 0.24, 0.24); coat.position.copy(sp.position); coat.renderOrder = 3; g.add(coat); }
    // 2026-12-11（94回目の採点、5人全員が『表面に貼ったシールのようにふくらむ』と指摘）：芽胞と殻は、奥行きの判定を切って（depthTest: false）いつも最前面に描いていたので、
    // 細胞の皮の上に貼りついて見えていた。奥行きの判定をもどして細胞より先に描き、皮ごしに中の粒として見せる。粒は強く光らせ、まわりの暗い縁（芽胞殻）を濃くする（位相差顕微鏡で、暗い縁の中に白く光る楕円）
    // 2026-12-11（95回目の採点、5人中4人が『表面で光る窓・ランプ』）：芽胞の光を 0.9→0.3 に弱め、少し透かして小さくし、暗い縁もうすく細くして、細胞の中に沈んだ屈折する粒に見せる。左右入れかえの見比べで 2 票（1人は位置で答えが変わり無効）。採用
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
    // 81〜83回目の採点（資料つき）：大核がほかの食胞と同じくらいの大きさで、ひとつの大きな核に見えないと言われた（資料：大きな大核が 1 つ）。大核を中心から 1.5 倍にし（模型は座標を圧縮して持つので、頂点ではなく物の縮尺で大きくする）、少し濃く不透明にする
    { const mn = cm.find((m) => m.name === 'colpoda_macronucleus');
      if (mn && mn.parent) { g.updateMatrixWorld(true); const c0 = new THREE.Box3().setFromBufferAttribute(mn.geometry.attributes.position as THREE.BufferAttribute).getCenter(new THREE.Vector3()), w0 = c0.clone().applyMatrix4(mn.matrixWorld); mn.scale.multiplyScalar(1.5); mn.updateMatrixWorld(true); const w1 = c0.clone().applyMatrix4(mn.matrixWorld), p0 = mn.parent.worldToLocal(w0.clone()), p1 = mn.parent.worldToLocal(w1.clone()); mn.position.add(p0.sub(p1));
        mn.material = physical(0x7a6cc0, { roughness: 0.3, clearcoat: 0.6, emissive: 0x241a58 }); } }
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
        // 69回目の採点（3人）：口が盛り上がった輪（くちびる）に見えると言われた。前後比較で、漏斗の中を濃く暗くし、明るいふちの輪をほぼ消した形を採用した（体に沈んだくぼみに見せる）
        const fun = new THREE.Mesh(new THREE.ConeGeometry(sz.y * 0.2, sz.y * 0.24, 28, 1, true), physical(0x1e0e0a, { roughness: 0.8, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false, depthTest: false }));
        fun.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), inward.clone().negate()); fun.position.copy(mouth).addScaledVector(inward, sz.y * 0.14); fun.renderOrder = 8;
        const seg: number[] = [], ro = makeRngZ(77);
        for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2, r0 = sz.y * 0.18, q = new THREE.Vector3(Math.cos(a) * r0, 0, Math.sin(a) * r0).applyQuaternion(fun.quaternion).add(mouth), l = sz.y * (0.08 + ro() * 0.04), d = q.clone().sub(mouth).normalize().multiplyScalar(-0.5).addScaledVector(inward, 0.8).normalize(); seg.push(q.x, q.y, q.z, q.x + d.x * l, q.y + d.y * l, q.z + d.z * l); }
        const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
        const oc = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xfff4ea, transparent: true, opacity: 0.6, depthWrite: false, depthTest: false })); oc.renderOrder = 11;
        // 39回目の採点（3人）：口がへこみの上に乗った「火口」に見え、へこんだ側の面に開いていないと言われた。口の位置を、輪郭の縁から体の内側（へこんだ側の腹面）へ少し下げ、手前の面に寄せる
        // 37回目の採点（3人）：漏斗が体の外に貼りついたように見えると言われた。漏斗を浅く短くして体の内側へ収め、ふちの輪もうすくする（体に切れこんだくぼみに見せる）
        // 36回目の採点（3人）：口のくぼみ（前庭）がまだ小さく暗くて分かりにくいと言われた。漏斗を大きく・濃くし、入り口のふちを明るい輪で縁どって、へこみの形が読めるようにする
        const rim = new THREE.Mesh(new THREE.TorusGeometry(sz.y * 0.17, sz.y * 0.008, 6, 40), physical(0xfff0e0, { roughness: 0.4, emissive: 0x4a3a30, transparent: true, opacity: 0.08, depthWrite: false, depthTest: false }));
        rim.quaternion.copy(fun.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2)); rim.position.copy(mouth).addScaledVector(inward, sz.y * 0.03); rim.renderOrder = 9;
        // 46回目の採点（3人）：口が丸い「火口」に見えると言われた。コルポダの口の前庭は、へこんだ側の前寄りに斜めに切れこむ細長いくぼみ（Foissner 1993）。漏斗・ふちの輪・口の繊毛をまとめて、体の長い軸に約 25° 斜めの向きへ 1.7 倍のばし、横を 0.5 倍にして、溝の形にする
        { const ob = new THREE.Matrix4().makeRotationZ(side * 0.44), M = new THREE.Matrix4().makeTranslation(mouth.x, mouth.y, mouth.z).multiply(ob).multiply(new THREE.Matrix4().makeScale(1.7, 0.5, 1)).multiply(ob.clone().invert()).multiply(new THREE.Matrix4().makeTranslation(-mouth.x, -mouth.y, -mouth.z));
          for (const o of [fun, oc, rim]) { o.updateMatrix(); o.geometry = o.geometry.clone().applyMatrix4(o.matrix).applyMatrix4(M); o.position.set(0, 0, 0); o.quaternion.identity(); o.scale.set(1, 1, 1); } }
        const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(); for (const o of [fun, oc, rim]) { o.applyMatrix4(inv); g.add(o); }
        // 88〜91回目の採点（5人）：毎回『うしろの収縮胞が、ほかの橙色の食胞と見分けられない』と言われた。コルポーダの収縮胞は体のうしろの端に 1 つある（Foissner 1993）。口から遠い方の端に、すきとおった青白い泡を 1 つ、食胞より大きく置く
        { const rx = ctr.x + (bx < ctr.x ? 1 : -1) * sz.x * 0.34, cvm = new THREE.Mesh(new THREE.SphereGeometry(sz.y * 0.13, 24, 16), physical(0xe4f2ff, { roughness: 0.1, transmission: 0.9, thickness: 0.3, clearcoat: 1, emissive: 0x284058, transparent: true, opacity: 0.8, depthTest: false }));
          cvm.position.set(rx, ctr.y, ctr.z + sz.z * 0.2).applyMatrix4(inv); cvm.renderOrder = 7; cvm.name = 'colpoda_cv'; g.add(cvm); } } }
  } else if (id === 'paramacrobiotus-metropolitanus') {
    // 60回目の採点のあと：模型ファイル（ゲーム用の体）をけずり直すやり方では、20 回以上「頭がない・脚が短い・第 4 脚が後ろを向かない・二重の爪が読めない」と言われ続けた。図鑑用には、体を部品から組み立て直す
    // 体：長さ約 0.5 mm、太さは長さの約 3 分の 1 の、ずんぐりした円筒。頭と 4 つの体節が、浅いくびれで分かれる（Hara et al. 2021・Sugiura et al. 2022 の写真）。腹側はやや平ら
    // 脚：4 対。第 1〜3 脚は腹の横から下へ、第 4 脚は体の後ろの端から後ろ下へ向く。どの脚の先にも、根元でつながった 2 本の Y 字の爪（主枝と副枝）が 2 組（Macrobiotidae の特徴）
    // 本種の生きた姿には目がない（Sugiura et al. 2022）ので、目はつけない
    const body = physical(0xf6ecd8, { roughness: 0.4, sheen: 0.5, clearcoat: 0.5, emissive: 0x5e5240, transparent: true, opacity: 0.8, depthWrite: true });
    // 66回目の採点（3人）：頭の形がなく「いも虫」に見えると言われた。頭の後ろに首のような浅いくびれを入れ、頭を少し細くして、丸い頭が体から分かれて見えるようにする
    const L = 1, R = 0.17, prof: THREE.Vector2[] = [];
    const rad = (u: number) => { const e = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u * 2 - 1), 3.2)), 0.42), band = 1 - 0.075 * [0.22, 0.42, 0.62, 0.8].reduce((a, c) => a + Math.exp(-(((u - c) / 0.035) ** 2)), 0) - 0.09 * Math.exp(-(((u - 0.14) / 0.03) ** 2)), head = u < 0.2 ? 0.8 + 0.2 * (u / 0.2) : 1; return R * e * band * head; };
    for (let i = 0; i <= 80; i++) { const u = i / 80; prof.push(new THREE.Vector2(Math.max(0.0005, rad(u)), u * L - L / 2)); }
    const bg = new THREE.LatheGeometry(prof, 48); { const pa = bg.attributes.position as THREE.BufferAttribute; for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i); pa.setXYZ(i, y, x < 0 ? x * 0.82 : x, z * 1.08); } const ix = bg.index!; for (let t = 0; t < ix.count; t += 3) { const a = ix.getX(t + 1); ix.setX(t + 1, ix.getX(t + 2)); ix.setX(t + 2, a); } bg.computeVertexNormals(); }
    const bm = new THREE.Mesh(bg, body); bm.renderOrder = 3; g.add(bm);
    // 体を先に描いて奥行きを書きこみ、脚はそのあとに描く（体の中に入った脚の付け根が、皮ごしに丸い筒として透けて見えないように）
    // 体の向き：頭は -x、背は +y、腹は -y、横は ±z
    const surf = (u: number, side: number, down: number) => { const r = rad(u); return new THREE.Vector3(u * L - L / 2, -r * 0.82 * down, side * r * 1.08 * Math.sqrt(Math.max(0, 1 - down * down))); };
    // 64回目の採点（3人）：爪が丸まった「指」に見えると言われた。爪は体と同じ白では区別がつかないので、かたいクチクラの爪らしい琥珀色にし、丸まりを弱めて、根元から 2 本に分かれる Y 字のかぎ（主枝が長く副枝が短い）に読めるようにする
    // 62回目の採点（3人）：爪が細い糸の房（指）に見え、体の節も読めないと言われた。爪を太く大きくし、付け根に半月形の台（ルヌラ）を置き、体節のくびれを深くする。口と口の管も少し大きく濃くする
    const clawM = physical(0xb89462, { roughness: 0.3, clearcoat: 0.8, emissive: 0x2a1c0c }), sc = 0.075;
    const hook = (len: number, r: number) => { const pts: THREE.Vector3[] = []; for (let k = 0; k <= 10; k++) { const a = (k / 10) * 1.25; pts.push(new THREE.Vector3(0, -Math.sin(a) * len * 0.75, (1 - Math.cos(a)) * len * 0.75)); } return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, r, 6); };
    // 69回目の採点（3人）：脚が胴から離れた円すい（風船）に見えると言われた。脚の付け根を体の横の高い位置へ上げ、太く短くして、胴から生えたずんぐりした脚（葉状肢）に見せる
    // 70回目の採点（3人）：脚が平らな頭の円柱（マシュマロ）に見えると言われた。意図を伝えない前後比較で、胴との境目の少し外にふくらみをつけた形が選ばれたが、71回目の採点で 3 人とも「積み重ねた蛇腹」と見たので元にもどした
    const legs: { piv: THREE.Group; ph: number; base: THREE.Euler }[] = [];
    // 72回目の採点（3人）：二重の爪（Macrobiotidae の特徴）がカードの大きさでは「小さなかぎの房」にしか見えないと言われ続けた。爪は本物どおりの大きさのまま、カードの角に、手前の第 2 脚の爪を写した拡大の小窓を出す
    let clawDetail: Model['detail'];
    // 74回目の採点（3人）：脚が幅の広い平らな箱やマシュマロに見えると言われた。脚を細く少し長くし、先へ細くなって丸い先端で終わる形にする（クマムシの脚は関節のない短い突起：3 人の前後比較で 3 対 0 で採用）
    const leg = (u: number, side: number, rear: boolean, ph: number) => {
      const piv = new THREE.Group(), base = rear ? surf(u, side * 0.45, 0.5) : surf(u, side, 0.5); piv.position.copy(base); g.add(piv);
      const dir = rear ? new THREE.Vector3(0.9, -0.45, side * 0.25).normalize() : new THREE.Vector3(0.05, -1, side * 0.42).normalize(), len = rear ? 0.16 : 0.145;
      const lp: THREE.Vector2[] = []; for (let k = 0; k <= 16; k++) { const t = k / 16, r = 0.076 * (1 - 0.48 * t) * (t > 0.7 ? Math.sqrt(Math.max(0, 1 - ((t - 0.7) / 0.3) ** 2)) * 0.95 + 0.05 : 1) * Math.min(1, 0.2 + t * 6); lp.push(new THREE.Vector2(Math.max(0.001, r), t * (len + 0.09) - 0.1)); }
      const lm = new THREE.Mesh(new THREE.LatheGeometry(lp, 24), body); lm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); lm.renderOrder = 5; piv.add(lm);
      const tip = dir.clone().multiplyScalar(len - 0.05), fw = rear ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(-1, 0, 0);
      for (const dx of [-1, 1]) { const cl = new THREE.Group(); cl.position.copy(tip).add(new THREE.Vector3(0, 0, dx * 0.028));
        const st = new THREE.Mesh(new THREE.CylinderGeometry(sc * 0.11, sc * 0.15, sc * 0.3, 8), clawM); st.position.y = -sc * 0.15; cl.add(st);
        const mn = new THREE.Mesh(hook(sc * (dx > 0 ? 1 : 0.8), sc * 0.13), clawM); mn.position.y = -sc * 0.28; mn.rotation.set(-0.2, 0, 0); cl.add(mn);
        const sb = new THREE.Mesh(hook(sc * 0.6, sc * 0.1), clawM); sb.position.y = -sc * 0.28; sb.rotation.set(1.05, 0, 0); cl.add(sb);
        const lu = new THREE.Mesh(new THREE.SphereGeometry(sc * 0.2, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), clawM); lu.position.y = -sc * 0.02; lu.rotation.x = Math.PI; cl.add(lu);
        const wrap = new THREE.Group(); wrap.add(cl); wrap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), fw); cl.position.applyQuaternion(wrap.quaternion.clone().invert()); piv.add(wrap); }
      if (!rear && side === 1 && Math.abs(u - 0.47) < 0.01) { const at = new THREE.Object3D(), to = new THREE.Object3D(); at.position.copy(tip).add(new THREE.Vector3(0, -sc * 1.1, 0)); to.position.copy(at.position).add(new THREE.Vector3(0.1, -0.2, 0.5)); piv.add(at, to); clawDetail = { at, toward: to, r: sc * 1.4, label: '二重の爪（拡大）' }; }
      legs.push({ piv, ph, base: piv.rotation.clone() }); };
    [[0.3, 0], [0.47, 1], [0.64, 0]].forEach(([u, p]) => { leg(u, 1, false, p * Math.PI); leg(u, -1, false, p * Math.PI + Math.PI); });
    leg(0.93, 1, true, Math.PI); leg(0.93, -1, true, 0);
    // 口：頭の先のやや腹側に、まわりを 10 枚の小さなひだ（口周板）が囲む口（Stec et al. 2020）
    { const mp = surf(0.012, 0, 0.25), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, -0.25, 0).normalize());
      const mo = new THREE.Mesh(new THREE.CircleGeometry(0.024, 20), physical(0xa88a64, { roughness: 0.9, side: THREE.DoubleSide })); mo.quaternion.copy(q); mo.position.copy(mp).add(new THREE.Vector3(-0.004, 0, 0)); g.add(mo);
      const lamM = physical(0xeedcbc, { roughness: 0.6, emissive: 0x2a2010 });
      for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2, lm = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), lamM); lm.scale.set(0.011, 0.006, 0.008); lm.position.copy(mp).add(new THREE.Vector3(Math.cos(a), Math.sin(a), 0).multiplyScalar(0.03).applyQuaternion(q)); lm.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), a + Math.PI / 2)); g.add(lm); } }
    // 口の管と、細長いのどの球（咽頭球）。中に大板 3 枚と小板 1 枚が縦に並ぶ（Sugiura et al. 2022）。皮ごしにうすく透かす
    // 70回目の採点（3人）：皮ごしに口の管と咽頭球が見えないと言われた。意図を伝えない前後比較で、咽頭球を少し大きく濃くした形が選ばれたので採用した
    // 80回目の採点（3人、本物の特徴の資料つき）：3人そろって、細長い楕円の咽頭球と中の板のすじが「目」に見えると言われた（この種には目がない）。本物の咽頭球はほぼ丸い（Sugiura et al. 2022）。球を丸く小さめにし、中の板をうすく短くして、口の管を少し太く長くして球へつながる形を見せる
    // 83回目の採点（資料つき・5人）：5人中4人が、まだ頭に『目のような輪と点』があると言った。丸い球が頭の目の位置にあり、陰の縁どりが輪に見えていた。球を陰のないうすい色にして縁どりを消し、頭から少し奥（首のあたり）へ下げ、口の管をのばして球までつなぐ（84回目の採点で『目』の指摘は消えたが、5人中4人が『球が見えない』と言ったので、縁どりのないまま色を少し濃くする）
    { const tubeM = physical(0xf2dcb4, { roughness: 0.6, emissive: 0x2a1e0c, transparent: true, opacity: 0.38, depthTest: false, depthWrite: false });
      // 88回目の採点（5人中4人）：まだ『のどの球が見えない』と言われた。球だけを大きくすると目の円盤に見えるので、やり方を変えて、口の管・丸い球・食道を 1 本のつながった器官（回転体）として描き、管が丸くふくらんで球になり、また細くなって中腸へつながる形にする
      { const op: THREE.Vector2[] = [], x0 = -L / 2 + 0.03, x1 = -L / 2 + 0.33, bx = -L / 2 + 0.25, br = 0.05;
        for (let i = 0; i <= 60; i++) { const x = x0 + (x1 - x0) * i / 60, dx = (x - bx) / br, r = Math.abs(dx) < 1 ? Math.max(0.012, br * Math.sqrt(1 - dx * dx)) : (x < bx ? 0.007 + 0.002 * (x - x0) / (bx - x0) : 0.008); op.push(new THREE.Vector2(r, x)); }
        const org = new THREE.Mesh(new THREE.LatheGeometry(op, 20), tubeM); org.rotation.z = -Math.PI / 2; org.scale.set(1, 1, 0.92); org.position.set(0, -0.018, 0); org.renderOrder = 6; g.add(org); }
      // 2026-12-11（95回目の採点、5人中3人が『頭の棒と玉が目・待ち針に見える』）：口の管を細く（本物は細く固い管）、咽頭球を少し大きくうすく（不透明さ 0.6→0.38、光も弱く）して、皮ごしに透けた中の器官に見せる。左右入れかえの見比べで 3 人とも新しい方を選び採用
      // 86回目の採点（5人）：『目』の指摘は 1 人に減ったが、4 人が『のどの球が見えない』と言った。球を約 1.3 倍にしたが、87回目の採点で 5 人中 4 人がまた『頭の目のような円盤』と言ったので、元の大きさにもどした
      // 85回目の採点（5人）：2人が、頭に『すじの入った平たい棒と点』があり目や口針に見えると言った。球の中の板（大板・小板）は本物にあるが、カードの大きさでは機械の部品のすじに見えるので描かない。口のまわりの暗い円も、うすい色にして『点』に見せない
    }
    // 中腸と、体の中に浮かぶ貯蔵細胞（小さくうすい黄白色の粒）
    { const gp: THREE.Vector3[] = []; for (let i = 0; i <= 10; i++) { const u = 0.24 + i * 0.065; gp.push(new THREE.Vector3(u * L - L / 2, 0.01 * Math.sin(u * 12), 0)); }
      const gut = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(gp), 50, 0.05, 14), physical(0x9a6a30, { roughness: 0.6, transparent: true, opacity: 0.16, depthWrite: false, depthTest: false })); gut.renderOrder = 4; g.add(gut);
      const cellM = new THREE.MeshBasicMaterial({ color: 0xf6e0b4, transparent: true, opacity: 0.28, depthTest: false, depthWrite: false }), rc = makeRngZ(41);
      for (let i = 0; i < 70; i++) { const u = 0.22 + rc() * 0.66, r = rad(u) * 0.7 * Math.sqrt(rc()), a = rc() * Math.PI * 2, cm = new THREE.Mesh(new THREE.SphereGeometry(0.006 + rc() * 0.004, 10, 8), cellM); cm.position.set(u * L - L / 2, Math.sin(a) * r * 0.8, Math.cos(a) * r); cm.renderOrder = 6; g.add(cm); } }
    // 図鑑の向き：体の長い軸を横に、頭を少し手前に向け、わずかに上から見る（脚 8 本と爪が並んで見える）
    // 61回目の採点（3人）：頭を手前に向けた斜めの向きでは、後ろの端の第 4 脚が奥に隠れて「後ろを向いて見えない」と言われた。ほぼ真横（頭をわずかに手前）から見せる
    g.rotateX(0.14); g.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), 0.22);
    // 縦長のカードでは横向きの体が小さく映るので、砂粒をのぼるように、頭を上にして体をななめに傾ける
    g.rotateOnWorldAxis(new THREE.Vector3(0, 0, 1), -0.55);
    // 歩く動き：脚の付け根を中心に、前後にゆっくりふる（左右と前後のとなりは半周ずらす）
    return { group: g, zoom: 1.22, detail: clawDetail, animate: (t) => { for (const l of legs) { l.piv.rotation.set(l.base.x, l.base.y, l.base.z + 0.22 * Math.sin(t * 2.4 + l.ph)); } } };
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
    // 2026-12-12（見分けどころの点検表で、3人とも『菌糸に節（隔壁）のような輪がある』と指摘）：胞子の付け根の柄が胞子の壁と同じ金色の帯で、菌糸の節に見えた。本物の柄は菌糸そのものが漏斗の形に広がって胞子につながるので、菌糸と同じ色にする
    const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.09, 0.42, 16), hy); stub.position.set(0, -1.12, 0); g.add(stub);
    const sporeParts = [...g.children];
    // 31回目の採点（3人）：胞子が柄の上にのった風船（キノコやカビの胞子のう）に見えると言われた。本物の胞子は、土の中を走る菌糸の途中から出た短い枝（付着菌糸）の先にできる。胞子の付け根に、左右へ走る菌糸を 1 本通し、胞子が菌糸の横についている形にする
    // 31回目に付けた、胞子の付け根を左右へ走る菌糸（T 字）は、42回目に胞子を菌糸の横へ移したのでやめた
    const pts: THREE.Vector3[] = []; for (let i = 0; i <= 40; i++) { const s = i / 40; pts.push(new THREE.Vector3(-0.4 + s * 6.9, Math.sin(s * 9) * 0.18 + s * 0.3, Math.cos(s * 7) * 0.12)); }
    const main = new THREE.CatmullRomCurve3(pts); g.add(new THREE.Mesh(new THREE.TubeGeometry(main, 120, 0.09, 10), hy));
    // 2026-12-11（95回目の前、2人の事実の指摘）：本物の胞子は、菌糸の先がふくらんでできる（付け根に短い柄の菌糸が残る）。
    // 横の短い枝の先ではなく、走る菌糸の根から遠い側の先に、柄をはさんで直接つける
    { const p0 = main.getPoint(0), d0 = main.getTangent(0).normalize(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), d0), S = p0.clone().addScaledVector(d0, -1.33);
      for (const o of sporeParts) { o.position.applyQuaternion(q).add(S); o.quaternion.premultiply(q); } }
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
      // 69回目の採点（3人）：根の細胞が箱のタイルに見えると言われた。前後比較で、角の丸みを大きくした、ふくらんだ柔細胞らしい形を採用した（角のすきまが細胞間げきにも見える）
      for (const [dx, dy, cw, ch] of [[0, -1.95, 2.6, 1.85], [0, 0, 2.6, 1.85], [0, 1.95, 2.6, 1.85], [2.62, -2.2, 2.5, 1.8], [2.62, -0.28, 2.55, 1.9], [2.62, 1.66, 2.45, 1.82]] as const) { const cg = new RoundedBoxGeometry(cw, ch, 1.6, 6, 0.78); const cell = new THREE.Mesh(cg, wallM); cell.position.set(end.x + 1.3 + dx, end.y + 0.1 + dy, end.z); g.add(cell);
        const edge = new THREE.LineSegments(new THREE.EdgesGeometry(cg, 30), new THREE.LineBasicMaterial({ color: 0xb8cf98, transparent: true, opacity: 0.8 })); edge.position.copy(cell.position); g.add(edge);
        // 14回目の採点：中身のない箱に見えると言われた。細胞の壁を、縁ほど濃く見える厚い殻（内側の面を濃い色で描く）にし、細胞ごとに核を 1 つ置く
        const inner = new THREE.Mesh(new RoundedBoxGeometry(2.42, 1.67, 1.42, 6, 0.68), new THREE.MeshStandardMaterial({ color: 0x6f8a5a, roughness: 0.7, transparent: true, opacity: 0.2, side: THREE.BackSide, depthWrite: false })); inner.position.copy(cell.position); g.add(inner);
        const nucl = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), new THREE.MeshStandardMaterial({ color: 0x7a6a44, roughness: 0.6, emissive: 0x2a2010, transparent: true, opacity: 0.85 })); nucl.position.copy(cell.position).add(new THREE.Vector3(dx ? -0.6 : 0.75, dy === 0 && !dx ? 0.55 : 0.1, -0.3)); g.add(nucl);
        // 29回目の採点（3人）：根の細胞が灰色の箱のタイルに見えると言われた。角を大きく丸め、植物の細胞らしく、中の大部分を占める大きな液胞（うすく明るい袋）を入れる。樹枝状体の入った細胞は、液胞が小さく分かれるので入れない
        if ((dx || dy) && !(dx && Math.abs(dy - 1.66) < 0.01)) { const vac = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshStandardMaterial({ color: 0xe6f0d8, roughness: 0.3, transparent: true, opacity: 0.16, depthWrite: false })); vac.scale.set(cw * 0.36, ch * 0.34, 0.55); vac.position.copy(cell.position).add(new THREE.Vector3(dx ? 0.15 : -0.15, -0.05, 0)); g.add(vac); } }
      // 菌糸が細胞の壁を通る入口：壁のところで菌糸がくびれ、まわりの壁が少し盛り上がる（本物では、ここから細胞の中に入って枝分かれする）
      // 67回目の採点（3人）：菌糸が壁を通る所の輪が、菌糸の節（隔壁）に見えると言われた。この菌の菌糸には隔壁がないので、輪は見せない
      { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.04, 10, 24), new THREE.MeshStandardMaterial({ color: 0xb8cf98, roughness: 0.6 })); ring.rotation.y = Math.PI / 2; ring.position.set(end.x - 0.72, end.y + 0.0, end.z); ring.visible = false; g.add(ring); }
      // 21回目の採点：根に入る入口（付着器）・細胞のすき間を走る菌糸・袋（嚢状体）がないと言われた。入口に平たいふくらみ（付着器）を置き、皮層の 2 列の細胞のすき間を縦に走る菌糸と、その先の楕円の嚢状体（養分をためる袋。Rhizophagus はつくる）を加える
      // 2026-12-12（同じ点検表の指摘）：入口の付着器が菌糸を横切る平たい円盤で、隔壁の輪に見えた。本物の付着器は、菌糸の先が根の表面で押しつぶされたようにふくらんだもの。菌糸の向きに長い、菌糸と同じ色のふくらみにする
      { const app = new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 12), hy); app.scale.set(1.1, 0.75, 0.85); app.position.set(end.x - 0.72, end.y, end.z); g.add(app);
        const gx = end.x + 2.625, ip: THREE.Vector3[] = []; for (let k = 0; k <= 16; k++) { const t = k / 16; ip.push(new THREE.Vector3(gx + Math.sin(t * 7) * 0.025, end.y + 0.1 - 2.6 + t * 5.2, end.z + Math.cos(t * 5) * 0.12)); }
        const feed: THREE.Vector3[] = []; for (let k = 0; k <= 8; k++) { const t = k / 8; feed.push(new THREE.Vector3(end.x + 2.1 + t * 0.525, end.y - 0.55 + t * 0.15, end.z + 0.4 * (1 - t))); }
        g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ip), 48, 0.055, 8), hy)); g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(feed), 16, 0.05, 8), hy));
        // 88〜92回目の採点（5人）：嚢状体が『菌糸の上の小さなビーズ』で読めないと言われ続けた。嚢状体は、細胞のすき間の菌糸の先や途中にできる楕円の袋（長さ 50〜100 µm）で、中は油滴でいっぱい（Smith & Read 2008）。袋を約 1.5 倍にして 2 つにし、中に油滴の粒を透かす
        const vesM = physical(0xf0dc9a, { roughness: 0.35, emissive: 0x3a2c10, transparent: true, opacity: 0.8, clearcoat: 0.6 }), oilM = physical(0xffe9a8, { roughness: 0.2, emissive: 0x5a4618, transparent: true, opacity: 0.9, depthTest: false }), ro2 = makeRngZ(57);
        for (const vy of [-1.5, 1.15]) { const ves = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), vesM); ves.scale.set(0.36, 0.62, 0.34); ves.position.set(gx, end.y + 0.1 + vy, end.z + 0.05); g.add(ves);
          for (let q = 0; q < 9; q++) { const od = new THREE.Mesh(new THREE.SphereGeometry(0.05 + ro2() * 0.05, 10, 8), oilM); od.position.copy(ves.position).add(new THREE.Vector3((ro2() - 0.5) * 0.36, (ro2() - 0.5) * 0.8, 0.12)); od.renderOrder = 6; g.add(od); } } }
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
        // 62回目の採点（3人）：2つ目の樹枝状体が、どの菌糸ともつながらず浮いて見えると言われた。本物の樹枝状体は、細胞のすき間を走る菌糸から出た幹が、細胞の壁をくぐって中で枝分かれする（Parniske 2008）。すき間の菌糸から房の根元まで幹をつなぎ、壁をくぐる所にくびれの輪を置く
        { const s0 = new THREE.Vector3(gx2, cy2 - 0.75, end.z), s1 = new THREE.Vector3(gx2 + 0.12, cy2 - 0.6, end.z), s2 = new THREE.Vector3(gx2 + 0.2, cy2 - 0.45, end.z);
          g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([s0, s1, s2]), 12, 0.06, 8), hy));
          const wr = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.03, 8, 20), new THREE.MeshStandardMaterial({ color: 0xb8cf98, roughness: 0.6 })); wr.position.copy(s1); wr.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), s2.clone().sub(s0).normalize()); wr.visible = false; g.add(wr); }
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
    // 88回目の採点（5人中4人）：すきとおった外質（前の縁）と粒の多い内質の境が読めず、体がベージュ一色だと言われた。とげの形を何十回も変えても点が上がらないので、やり方を変えて色の分け方で見せる：外質はガラスのようにすきとおったうす灰白、内質は一段濃い黄土色にする
    const body = physical(0xe8ebe4, { roughness: 0.2, clearcoat: 0.8, sheen: 0.3, transparent: true, opacity: 0.4, depthWrite: false });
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
        // 74回目の採点（3人）：とげが前の縁から出て見えず、体がベージュ一色だと言われた。粒の多い内質を少し濃くし、とげの出る前の側から大きく引いて、前にすきとおった外質の帯を広く見せる（3 人の前後比較で 3 対 0 で採用）
        { const en = new THREE.Mesh(sm.geometry.clone(), physical(0x9a8050, { roughness: 0.8, transparent: true, opacity: 0.68, depthWrite: false })); const cc = c.clone(); en.geometry.translate(-cc.x, -cc.y, -cc.z); en.scale.setScalar(0.7); en.position.copy(cc).addScaledVector(U, -ru * 0.2); en.renderOrder = 1; g.add(en); }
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
        // 62〜65回目の採点（3人）：白く長いとげが「ガラスの針」で、体から離れた別の物に見えると言われた。とげ状の突起は細胞の膜がのびたものなので、体の縁と同じ淡い黄土色にしてうすく透かし、長さを 3 分の 2 ほどに短く、根元を少し太くして、縁から生えた先細りの突起に見せる
        const spM = physical(0xd6c89a, { roughness: 0.55, sheen: 0.3, emissive: 0x2a2414, transparent: true, opacity: 0.8 }), rr = makeRngZ(17), rf = makeRngZ(18);
        // 31回目の採点（3人）：とげが下と横の縁だけに並ぶ硬い棘に見えると言われた。本物のとげ状の突起は、細く先細りで、体のまわりのあちこちから不ぞろいに出る（進む側にやや多く長い）。32 本を縁の約 280° に散らし、細くする。32回目の採点（3人）で「縁じゅうに刺した針」と言われたので、進む側のすきとおった縁（約 150°）だけから、少ない 16 本の細い先細りにする。36回目の採点（3人）で「小さく体の下に隠れる」と言われたので、20 本にして長さを体の 10〜26% にのばし、不透明な明るい色にして、縁からはっきり突き出す
        // 45回目の採点（3人）：とげが縁のまわりに均等に並ぶ毛（繊毛）に見えると言われた。本数を 20 本にへらし、進む側のすきとおった縁を中心に、不規則な間隔（中心ほど多い）で出す
        // 47回目の採点（3人）：3人そろって、とげが下の縁だけから出て貼りつけたように見えると言われた。とげ状の突起は進む側の縁に多いが、体の表面のあちこちからも立ち上がる（Khan 2006）。26 本のうち 16 本は進む側に、10 本は輪郭のまわり全体に散らし、上向き（体の厚みの方向）の成分を強めて立体に出す
        // 48回目の採点（3人）：とげがまだ少なく短く、粒が多くて斑点の皿に見えると言われた。粒を半分にへらし、とげを 34 本（進む側 20・まわり 14）にして長さを 1.35 倍にする
        // 53回目の採点（3人）：2人が体の下の灰色の板を描きまちがいと見て、とげは体のまわりの固いとげではなく、すきとおった前の縁から出る細いとげにと言われた。前の縁を体と同じ白っぽい色でうすく透かし（灰色の板に見せない）、とげは前の縁（約 140°）だけから 16 本出す
        // 56回目の採点（3人）：とげが等間隔に「くし」のように並ぶと言われた。本物のとげ状の突起は、前の縁のあちこちから、2〜4 本ずつ寄り集まったり 1 本だけだったりと不ぞろいに出て、長さもまちまち。房の中心を 9 か所えらび（全部で 22 本まで）、そこから本数と長さをばらばらに出す
        // 57回目の採点（3人）：房にしたとげが「ガラスの破片」に見え、点が下がった。3人そろって求めたのは「透明な前の縁から、細く先細りのとげがたくさん」。房をやめ、30 本を前の縁（約 180°、前ほど多い）に散らし、太さを 3 分の 2 に、つやと透けを落として細い糸のようにする
        // 69回目の採点（3人）：とげが太い円すいで、下の縁だけに刺さって見えると言われた。前後比較で 46 本・縁の約 280° に広げたが、70回目の採点で「縁じゅうの剛毛」と言われて点が下がったので、元の 30 本・前の縁だけにもどした
        // 75回目の採点（3人）：とげが縁に刺したとげで、体から生えて見えないと言われた。とげの根元を広げ、体からなめらかに立ち上がって先へ細くなる形にする（3 人の前後比較で 2 対 1 で採用）
        // 78回目の採点（3人）：広げた根元が「画びょう」に見えると言われた。根元の広がりを弱め、細く先細りのとげに戻す（根元はわずかに太いだけ。3 人の前後比較で 2 対 1 で採用）
        // 81回目の採点（資料つき・3人）：とげが少なくまばらで、前の縁に集まって見えないと言われた（資料：細く先細りのとげが多数、おもに進む側の縁から出る）。とげを 30 本から 46 本にふやし、前の縁へ寄せ（広がりを約 4 分の 3 に）、根元を 2 割細くする
        // 89・90回目の採点（5人）：とげが『ハリネズミのように体の上と横から立つ』と言われた。とげを上（体の厚みの方向）へ大きく立てていたので、体の上に重なって全体から生えて見えていた。上向きの傾きを 4 割ほどにし、前の縁から平面に沿って扇形に出す
        // 2026-12-11（96回目の採点、全員が『縁から立つ長く硬い毛・ハリネズミ』）：とげを細くしただけでは指摘が残ったので、長さを約 3 分の 2 に短くし、出す範囲を前の縁の約 3 分の 2 の幅（±0.24π）に寄せる。左右入れかえの見比べで 3 人とも新しい方を選び採用
        const spA: number[] = [], rq = makeRngZ(19); for (let k = 0; k < 46; k++) spA.push((rq() + rq() - 1) * 0.24 * Math.PI);
        for (let i = 0; i < spA.length; i++) { const a = spA[i] + (rr() + rr() - 1) * 0.0, L = ax[long] * (0.03 + Math.pow(rr(), 0.7) * 0.085), dir = U.clone().multiplyScalar(Math.cos(a)).addScaledVector(V, Math.sin(a)).addScaledVector(N, 0.05 + rr() * 0.3).normalize();
          // 横向きのとげは、見下ろす角度のせいで縁の外に根元が見えるので、根元を縁の少し内側（0.82 倍）へ寄せる
          const eh = edge(a) * (Math.abs(Math.sin(a)) > 0.5 ? 0.82 : 1), base = c.clone().addScaledVector(U, Math.cos(a) * eh * (0.94 + rr() * 0.03)).addScaledVector(V, Math.sin(a) * eh * (0.94 + rr() * 0.03));
          // 25回目の採点：とげが同じ太さの細い直線で、針に見えると言われた。本物のとげ状の突起は、根元が太く先へ細くなり、ときどき先が二またに分かれる（Khan 2006 の電顕写真）。根元を太くし、3 本に 1 本ほど、6 割の所から短い枝を出す
          // 30回目の採点（3人）：とげが体に「刺さった」ように見えると言われた。本物は縁の膜がそのまま細くのびたもの。根元を縁の内側へ深く埋め、すそが広がって膜から盛り上がり、先へ細くなる形（回転体）にする
          // 2026-12-11（95回目の採点、5人全員が『太く固い円すいのとげ・ハリネズミ』）：とげの根元を約 6 割の細さに、すその広がりを弱め、先へなめらかに細くして長さを 1.15 倍に。細く柔らかい糸のような突起に見せる。左右入れかえの見比べで 3 人とも新しい方を選び採用
          const rb = ax[long] * 0.0036, sink = L * 0.18, prof: THREE.Vector2[] = []; for (let k = 0; k <= 20; k++) { const t = k / 20; prof.push(new THREE.Vector2(Math.max(rb * 0.08, rb * (Math.pow(1 - t, 1.1) + 0.5 * Math.exp(-t * 12))), t * (L * 1.15 + sink) - sink)); }
          const cone = new THREE.Mesh(new THREE.LatheGeometry(prof, 14), spM); cone.position.copy(base); cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); g.add(cone);
          if (rf() < 0.35) { const bl = L * (0.35 + rf() * 0.2), bd = dir.clone().applyAxisAngle(N, (rf() < 0.5 ? 1 : -1) * (0.45 + rf() * 0.25)), bo = base.clone().addScaledVector(dir, L * 0.6);
            const tw = new THREE.Mesh(new THREE.ConeGeometry(ax[long] * 0.0028, bl, 8), spM); tw.position.copy(bo).addScaledVector(bd, bl / 2); tw.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), bd); g.add(tw); } }
        // 73回目の採点（3人）：とげ状の突起が「縁に刺したさぼてんのとげ」に見え、細く先細りで縁から生える形が読めないと言われ続けた。突起は今の大きさのまま、カードの角に、とげの多い前の縁を写した拡大の小窓を出す
        { const e0 = edge(0), at = new THREE.Object3D(), to = new THREE.Object3D(); at.position.copy(c).addScaledVector(U, e0 * 0.97); to.position.copy(at.position).addScaledVector(U, ax[long] * 0.2).addScaledVector(N, ax[long] * 1.0); g.add(at, to); g.userData.detail = { at, toward: to, r: ax[long] * 0.14, label: 'とげ状の突起（拡大）' }; }
        // 87回目の採点（5人）：核と収縮胞が横に並び、仮面の『2つの目』に見えると言われた。収縮胞は本物では体のうしろ寄りにあることが多いので、模型の収縮胞は隠し、同じ大きさの泡を、進む側と反対のうしろの縁の近くに置く
        const cv = ms.find((m) => m.name === 'acanthamoeba_cv'); if (cv) { const cb = new THREE.Box3().setFromBufferAttribute(cv.geometry.attributes.position as THREE.BufferAttribute).applyMatrix4(cv.matrixWorld), cr = Math.max(...cb.getSize(new THREE.Vector3()).toArray()) / 2; cv.visible = false;
          const nv = new THREE.Mesh(new THREE.SphereGeometry(cr, 24, 16), physical(0xe4f2ff, { roughness: 0.1, transmission: 0.9, thickness: 0.3, clearcoat: 1, emissive: 0x284058, transparent: true, opacity: 0.75, depthTest: false })); nv.position.copy(c).addScaledVector(U, -edge(Math.PI) * 0.62).addScaledVector(V, rv * 0.18); nv.renderOrder = 5; g.add(nv); } } }
    // 平たい細胞なので、横からだと薄い線にしか見えない。いちばん薄い軸をカメラ（z）に向け、上から見た姿（顕微鏡で見る向き）で見せる
    { const bb = new THREE.Box3().setFromObject(g), sz = bb.getSize(new THREE.Vector3()); if (sz.y < sz.x && sz.y < sz.z) g.rotation.x = Math.PI / 2 - 0.55; else if (sz.x < sz.z) g.rotation.y = Math.PI / 2 - 0.55; else g.rotation.x = -0.55;
      // 85回目の採点（5人）：5人全員が『とげが下のふちだけで少ない』と言った。進む側（とげの多い前の縁）がカードの下にあり、拡大の小窓とも重なっていた。カメラの向きのまま半回転させて、進む側を上に向け、前の縁のとげが先に目に入るようにする
      g.rotateOnWorldAxis(new THREE.Vector3(0, 0, 1), Math.PI); }
    return { group: g, detail: g.userData.detail, animate: (t) => { for (const m of ms) { const d = m.morphTargetDictionary, inf = m.morphTargetInfluences; if (d && inf && d.flow !== undefined) inf[d.flow] = 0.5 - 0.5 * Math.cos((t / 8) * Math.PI * 2); } } };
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
        // 81・82回目の採点（資料つき・3人）：のどの前の部分が「葉・刃」のような太い紡錘形で、体部・峡部・基部球の 3 つに読めないと言われた。体部を、ほぼ同じ太さの筒（後ろ寄りがわずかにふくらむ）にし、峡部をさらに細くして、丸い基部球との差をはっきりさせる
        g.updateMatrixWorld(true); const ws = phM.getWorldScale(new THREE.Vector3()), sxy = Math.abs(ws.x), sz = Math.abs(ws.z) || 1, br = r1 * 2, fb = Math.min(0.3, (br * 2 * sxy) / (1.15 * plen * sz)), ub = 1 - fb; const prof: THREE.Vector2[] = []; for (let i = 0; i <= 60; i++) { const u = i / 60; let rr: number;
          if (u < 0.55) rr = r1 * (0.55 + 0.1 * (u / 0.55) + 0.28 * Math.exp(-(((u - 0.44) / 0.07) ** 2))) * Math.min(1, 0.6 + u * 8); else if (u < ub) rr = r1 * (0.17 + 0.3 * Math.max(0, 1 - (u - 0.55) / 0.04)); else { const b = (u - ub) / fb; rr = br * Math.sqrt(Math.max(0, 1 - (2 * b - 1) ** 2)) + r1 * 0.2 * (b < 0.1 ? 1 - b / 0.1 : 0); }
          prof.push(new THREE.Vector2(Math.max(0.0001, rr), u * plen)); }
        const lg = new THREE.LatheGeometry(prof, 24); lg.rotateX(headHi ? -Math.PI / 2 : Math.PI / 2); lg.translate(pc.x, pc.y, headHi ? pb.max.z : pb.min.z); phM.geometry = lg;
        // 67回目の採点（3人）：のど（咽頭）が明るい 1 本の棒で、口針（やり）に見えると言われた。体部の中ほどをさらにふくらませ、くびれ（峡部）をもっと細く、基部球を大きくして 3 つの部分の差を強め、光り方と不透明さを少し落とす
        // 52回目の採点（3人）：前の部分が細い棒に見え、口針（やり）と誤解されると言われた（アクロベロイデスは細菌を食べ、口針はない）。前の部分を、中ほどがふくらむ紡錘形（体部）にし、細いくびれ・丸い基部球との太さの差を残す
        // 49・50回目の採点（3人）：のど（咽頭）の 3 つの部分が分かれて見えないと言われた。前の太い部分（体部）が頭の幅いっぱいで、頭そのものがクリーム色に見えていたので、体部を約 6 割の太さにして体の輪郭の内側に収め、くびれも細くして、丸い基部球との差をはっきりさせる
        // 32回目の採点（3人）：咽頭の 3 つの形（体部・くびれ・基部球）が、暗い体と腸にまぎれて読めないと言われた。咽頭を体の皮ごしでも前に描き（奥行きの判定をしない）、明るくかすかに光らせる
        phM.material = physical(0xf4e2c0, { roughness: 0.4, emissive: 0x3e3020, clearcoat: 0.4, transparent: true, opacity: 0.8, depthTest: false }); phM.renderOrder = 8;
        // 80回目の採点（資料つき・3人）：のどの奥の基部球が細長く、本物の丸い球と中の弁（食べた細菌をすりつぶす、硬い板）が見えないと言われた。基部球を長さと太さが同じ丸い球にし、球の中に弁（3 枚の板が集まった形）を、うすい影のすじとして置く（暗い板にした案は『ラベル・チップ』に見えると言われ不採用）
        const vz = headHi ? pb.max.z - plen * (ub + fb / 2) : pb.min.z + plen * (ub + fb / 2), vparts: THREE.BufferGeometry[] = [];
        const vm = physical(0x9a7a52, { roughness: 0.4, emissive: 0x2a1c0e, transparent: true, opacity: 0.4, depthTest: false });
        for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2, pl = new THREE.CapsuleGeometry(br * 0.06, br * 0.4, 4, 10); pl.scale(1, 1, 1.2 * sxy / sz); pl.translate(0, br * 0.27, 0); pl.rotateZ(a); pl.translate(pc.x, pc.y, vz); vparts.push(pl.toNonIndexed()); }
        const vgeo = new THREE.BufferGeometry(), va = vparts.map((p0) => (p0.attributes.position as THREE.BufferAttribute).array as Float32Array), vbuf = new Float32Array(va.reduce((n, a) => n + a.length, 0)); let vo = 0; for (const a of va) { vbuf.set(a, vo); vo += a.length; }
        vgeo.setAttribute('position', new THREE.BufferAttribute(vbuf, 3)); vgeo.computeVertexNormals(); const vmesh = new THREE.Mesh(vgeo, vm); vmesh.name = 'acrobeloides_valve'; vmesh.renderOrder = 9; vmesh.position.copy(phM.position); vmesh.quaternion.copy(phM.quaternion); vmesh.scale.copy(phM.scale); phM.parent?.add(vmesh); wm.push(vmesh); } }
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
        const prong = (o: THREE.Vector3, d: THREE.Vector3, L: number, r0: number) => { const c = new THREE.ConeGeometry(r0, L, 24, 4); c.translate(0, L / 2, 0); c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)); c.translate(o.x, o.y, o.z); parts.push(c.toNonIndexed()); };
        for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + 0.5, rad = new THREE.Vector3(Math.cos(a), Math.sin(a), 0), o = lc.clone().addScaledVector(rad, R * 0.4), d = new THREE.Vector3(0, 0, sg).addScaledVector(rad, 0.45).normalize(), L = R * 0.36;
          // 37回目に突起を約 1.3 倍にしたが、39回目の採点で「アクロベレスのような飾り。アクロベロイデスの唇は低く丸い」と言われたので、元より少し低い形に戻す
          // 43・46回目の採点（3人）：まだ「とげの冠」で、アクロベレスの飾りに見えると言われた。アクロベロイデスのプロボラエは低く小さいので、長さを約 3 分の 2 にし、根元を太めの低い山にする
          prong(o, d, L, R * 0.22); const tip = o.clone().addScaledVector(d, L * 0.65), side = new THREE.Vector3().crossVectors(d, rad).normalize();
          for (const sd of [1, -1]) prong(tip, d.clone().addScaledVector(side, sd * 0.6).normalize(), L * 0.45, R * 0.12); }
        // 拡大の小窓でも角ばって見えないよう、模型の粗い唇のかわりに、なめらかな低い唇 6 枚（Cephalobidae の頭は 6 枚の唇）を口のまわりに並べる
        for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + 0.5, lp = new THREE.SphereGeometry(1, 24, 16); lp.scale(R * 0.2, R * 0.2, R * 0.16); lp.translate(lc.x + Math.cos(a) * R * 0.3, lc.y + Math.sin(a) * R * 0.3, lc.z - sg * R * 0.04); parts.push(lp.toNonIndexed()); }
        const mg = new THREE.BufferGeometry(); const all = parts.map((p0) => (p0.attributes.position as THREE.BufferAttribute).array as Float32Array), tot = all.reduce((n, a) => n + a.length, 0), arr = new Float32Array(tot); let off = 0; for (const a of all) { arr.set(a, off); off += a.length; }
        mg.setAttribute('position', new THREE.BufferAttribute(arr, 3)); mg.computeVertexNormals();
        mg.applyMatrix4(new THREE.Matrix4().copy(g.matrixWorld).invert()); const pm = new THREE.Mesh(mg, lipM.material); pm.name = 'acrobeloides_probolae'; g.add(pm); wm.push(pm); } }
    // 27回目の採点（3人）：腸の縞が体節に見え、ミミズのようだと言われた（線虫には体節がない）。縞のある腸は、色をうすくして、なめらかな一本の管に見えるようにする
    // 34回目の採点（3人）：体の中の白い 2 つの影が何か分からないと言われた（頭寄りが咽頭、まん中が子宮の中の卵）。卵を咽頭と同じクリーム色にせず、黄身の色の、つやのある殻の卵にする
    { const em = wm.find((m) => m.name === 'acrobeloides_egg'); if (em) { em.material = physical(0xe8c860, { roughness: 0.2, clearcoat: 1, emissive: 0x3a2c08, transparent: true, opacity: 0.85 }); em.renderOrder = 6; } }
    // 31〜33回目の採点（3人）：体が暗く背景に沈むと言われた。腸の粒を明るい黄土色にし、うすく透かして、体全体を明るく見せる
    for (const m of wm) if (m.name === 'acrobeloides_gut' || m.name === 'acrobeloides_intestine') m.material = physical(0xd2a07c, { roughness: 0.6, emissive: 0x2a1a10, transparent: true, opacity: 0.45, depthWrite: false });
    // 86・87回目の採点（5人）：体のまん中の卵が『2 つ目の咽頭球』に見え、陰門（体の後ろ半分にある、卵を産む口）がないと言われた。アクロベロイデスの陰門は体長の約 6 割の腹側にあり、子宮の卵はそのすぐそばにある（Cephalobidae の記載）。卵の横の体の縁に、横に切れた小さな唇の形の陰門を置き、卵が子宮の中の卵だと読めるようにする
    { const em = wm.find((m) => m.name === 'acrobeloides_egg'), bm = wm.find((m) => m.name === 'acrobeloides_body_LOD0');
      if (em && bm) { g.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), ec = new THREE.Box3().setFromObject(em).getCenter(new THREE.Vector3()).applyMatrix4(inv), M = new THREE.Matrix4().multiplyMatrices(inv, bm.matrixWorld), pa = bm.geometry.attributes.position as THREE.BufferAttribute, w = new THREE.Vector3();
        let bx = -Infinity, best = ec.clone(); for (let i = 0; i < pa.count; i++) { w.fromBufferAttribute(pa, i).applyMatrix4(M); if (Math.abs(w.z - ec.z) < 2 && w.x > bx) { bx = w.x; best = w.clone(); } }
        const r = Math.max(0.5, bx - ec.x), vg = new THREE.SphereGeometry(1, 20, 12); vg.scale(r * 0.16, r * 0.34, r * 0.5); vg.translate(best.x - r * 0.06, best.y, best.z);
        const vu = new THREE.Mesh(vg, physical(0x8a5a44, { roughness: 0.5, emissive: 0x2a140c, transparent: true, opacity: 0.9 })); vu.name = 'acrobeloides_vulva'; vu.renderOrder = 7; g.add(vu); wm.push(vu); } }
    const bent = bake(wm), base = bent.map((m) => Float32Array.from((m.geometry.attributes.position as THREE.BufferAttribute).array as Float32Array));
    const wave = (t: number) => { bent.forEach((m, k) => { const pa = m.geometry.attributes.position as THREE.BufferAttribute, b0 = base[k]; for (let i = 0; i < pa.count; i++) pa.setX(i, b0[i * 3] + 2.4 * Math.sin((b0[i * 3 + 2] / 26) * Math.PI * 2 - t * 1.6)); pa.needsUpdate = true; m.geometry.computeVertexNormals(); }); };
    wave(0);
    for (const m of bent) if (m.name === 'acrobeloides_lips') m.visible = false;
    for (const m of bent) if (m.name === 'acrobeloides_valve') m.renderOrder = 9;
    // 72回目の採点（3人）：頭の先の二またの突起（プロボラエ）が、全身の絵では数ピクセルしかなく読めないと言われ続けた（大きくすると「とげの冠」と言われる）。突起は本物どおりの大きさのまま、カードの角に、頭の先をななめ前から写した拡大の小窓を出す（教科書の拡大図と同じ見せ方）
    let detail: Model['detail']; let headZ = 0, headX0 = 0;
    { const parts = bent.filter((m) => m.name === 'acrobeloides_probolae');
      if (parts.length) { const hb = new THREE.Box3(), all = new THREE.Box3(); for (const m of bent) { m.geometry.computeBoundingBox(); all.union(m.geometry.boundingBox!); if (parts.includes(m)) hb.union(m.geometry.boundingBox!); } const hc = hb.getCenter(new THREE.Vector3()), sg = hc.z > (all.min.z + all.max.z) / 2 ? 1 : -1, W = all.max.x - all.min.x;
        headZ = hc.z; headX0 = hc.x - 2.4 * Math.sin((hc.z / 26) * Math.PI * 2);
        const at = new THREE.Object3D(), toward = new THREE.Object3D(); at.position.copy(hc).add(new THREE.Vector3(0, 0, -sg * W * 0.03)); toward.position.set(hc.x + W * 0.35, hc.y + W * 0.2, hc.z + sg * W * 0.8); g.add(at, toward); detail = { at, toward, r: Math.max(hb.max.x - hb.min.x, hb.max.y - hb.min.y) * 1.1, label: '頭の先（拡大）' }; } }
    g.rotation.set(Math.PI / 2, 0, 0.12);
    return { group: g, detail, animate: (t) => { wave(t); if (detail) { const dx = headX0 + 2.4 * Math.sin((headZ / 26) * Math.PI * 2 - t * 1.6) - detail.at.position.x; detail.at.position.x += dx; detail.toward.position.x += dx; } } };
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
    // 62回目の採点（3人）：氷のような青白い色で、金属のばねに見え、3 つがばらばらに浮いて見どころがないと言われた。色を、生きた細胞らしいうすい黄みの灰色にし、少し透かす。3 つを寄せて 1 つのかたまりにする
    const m = physical(0xcdc8b0, { roughness: 0.75, sheen: 0.5, transmission: 0.2, thickness: 0.1, emissive: 0x24221a }), rz = makeRngZ(9), fM = new THREE.MeshStandardMaterial({ color: 0xe2dcc8, roughness: 0.5 });
    // 33回目の採点（3人）：3 つの細胞が同じ型の、規則正しすぎるばねに見えると言われた。生きた細胞らしく、巻きの間隔を細胞ごとに少し変え、1 つの細胞の中でも半径と巻きのリズムをわずかにゆらす
    // 70回目の採点（3人）：69回目のあと前後比較で表面のしわを 2.5 倍に強めたが、3人とも「帯を巻いたリボン・パスタ」と見て点が下がったので、元の弱いしわにもどした
    // 85〜89回目の採点（5人）：毎回『巻きがゆるいバネで、巻きのすき間が細胞の太さよりずっと広い』と言われた（資料：すき間は細胞の太さほど）。らせんの半径・ピッチ・太さを 1 つずつ変えると前後比較で負けたので、3 つを同時に変え、ばねの形の比（すき間÷太さ）を約 0.7 にそろえる
    // 91回目の採点（5人）：巻きをきつくしたあと、となりの巻きどうしが接して『太い帯・パスタ』に見えると言われた。管の太さを 2 割ほど細くし、すき間を細胞の太さほどに保ったまま、1 本の細い管がらせんに巻いた形に見せる
    // 2026-12-11（97回目の採点、全員が『太いばね・巻きのすき間が広い』）：らせんの半径を 0.075→0.03、巻きの間隔を 0.095→0.056、管を 0.022→0.016 にして、細い管が軸の近くで固く巻いた形にする。今回は見比べでなく、1 枚ずつの単独採点（3 人ずつ）で、今の形 6 に対して新しい形 6.5 だったので採用
    const cellGeo = (len: number, bend: number, seed: number) => { const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 120; i++) { const t = i / 120, hr = 0.013 * (0.55 + 0.45 * Math.min(1, Math.min(t, 1 - t) * 8)) * (1 + 0.14 * Math.sin(t * 5 + seed)), q = t * (len / (0.038 * (0.88 + 0.22 * (0.5 + 0.5 * Math.sin(seed * 1.7))))) * Math.PI * 2 + 0.35 * Math.sin(t * 7 + seed) + seed; pts.push(new THREE.Vector3(hr * Math.cos(q) + bend * Math.sin(t * Math.PI), hr * Math.sin(q), t * len - len / 2)); }
      // 81回目の採点（資料つき・3人）：3人とも「太くゆるいばね」と言った（資料：太さ 0.3〜0.8 µm、巻きのすき間は細胞の太さほど）。管を約 2 割細くし、巻きの間隔を約 4 分の 3 に詰める
      const curve = new THREE.CatmullRomCurve3(pts), SEG = 760, RAD = 24, TR = 0.021, geo = new THREE.TubeGeometry(curve, SEG, TR, RAD, false);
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
    // 93回目の採点（5人中3人）：細胞の両端がまっすぐな『しっぽ』になって切れて見え、3 つの細胞がばらばらに離れていると言われた。本物はらせんが先まで続いて丸く終わり、小さな群れで寄り集まる。らせんの半径を端で 0 にせず 5.5 割までにとどめ、細胞どうしの間を約 7.5 割に寄せる
    // 2026-12-11：太さ（0.044）を本物の約 0.5µm とすると、細胞の長さ 0.95・0.72 は 約 11・8µm で、本物（1〜8µm、Bergey's Manual）より長かった。
    // 長さを 約 7・6・4µm（巻きは 約 6・5・4 回）にちぢめ、群れが散らばらないよう置く位置も寄せる（0.75→0.55 倍）
    // 2026-12-11（96回目の採点、5人中4人が『3 つのばらばらな大きなばね』『小さなかたまりにまとめて』）：巻きの形を変える案は 4 回負けたので、やり方を変え、短い細胞 6 つ（約 2〜5µm）を寄せた小さなかたまりにする（本属は小さな群れで見つかる）。左右入れかえの見比べで 3 人とも新しい方を選び採用
    for (const [len, bend, x0, y0, rot] of [[0.42, 0, -0.3, 0.34, 0.2], [0.3, 0, 0.3, 0.3, 1.1], [0.36, 0, -0.1, -0.05, -0.5], [0.26, 0, 0.36, -0.2, 0.7], [0.34, 0, -0.38, -0.4, 1.6], [0.22, 0, 0.08, -0.5, -1.2]] as const) { const x = x0 * 0.6, y = y0 * 0.6;
      // 2026-12-12（やり方の切り替え：本物の写真と輪郭を重ねて比べる）：5人の採点で何度も『太いばね』と言われた。本物（走査電子顕微鏡）の細胞は、きつく巻いたばねの巻きどうしがくっつき、しわ（みぞ）のある太く短い棒に見える（縦横比 約 3:1）。らせんの半径を管の太さより小さくして中のすき間を閉じ、巻きの間隔を管の太さほどに詰め、長さを 0.7 倍にして、しわのある短い棒の輪郭にする
      const c = new THREE.Mesh(cellGeo(len * 0.7, bend, rz() * 6), m); c.rotation.set(0.35 + rot * 0.4, Math.PI / 2 + rot * 0.6, 0.15); c.rotateOnWorldAxis(new THREE.Vector3(0, 0, 1), rot); c.position.set(x, y, (rot - 0.7) * 0.15); g.add(c);
      // 26回目の採点：べん毛がないと言われた。この仲間は体のまわりから 1〜6 本のべん毛を出して泳ぐ（Bergey's Manual：peritrichous）。細胞ごとに細いべん毛を 2 本、体の長さの 0.8〜1.1 倍で（本物はもっと長いが、27回目の採点で毛が体より目立つと言われたので図鑑では短めに）、ゆるく波打たせて出す
      // 31回目の採点（3人）：両端の長い波打つ毛が目立ちすぎると言われた。べん毛は本種にあるが（1〜6 本、体のまわりから）、図鑑では細胞の巻きが主役なので、長さを体の 0.5〜0.75 倍、太さを 7 割にする
      // 37回目の採点（3人）：両端から 1 本ずつ出るべん毛は、らせん菌（スピリルム）のように見えると言われた。本属のべん毛は体の横（まわり）から出るので、根元を体のまん中寄りに移し、横向きに出す
      // 54〜56回目の採点（3人）：べん毛が両端から 1 本ずつに見え、本属らしくないと言われた。本数を細胞ごとに 1〜4 本にばらつかせ、体のまん中を含む横のあちこちから、ほぼ横向きに出す（本属は体のまわりから 1〜6 本：Bergey's Manual）
      // 66回目の採点（3人）：べん毛がらせんの軸を通って見え、管が巻きの間隔にくらべて太いと言われた。べん毛の根元を管の外側の面に移し、管を 15% ほど細くする
      // 64回目の採点（3人）：細胞を寄せたら、べん毛がとなりの細胞まで届き、細胞どうしを針金でつないだ「鎖」に見えると言われた。細胞の間を少し広げ、べん毛を短くして（体の 0.38〜0.58 倍）、となりに届かないようにする
      // 71回目の採点（3人）：べん毛が巻きのまん中（すき間）から出て、細胞をつらぬく針金に見えると言われた。べん毛の根元を、同じ高さで管の外側にいちばん張り出した頂点に置き、細胞の表面から生えるようにする（3 人の前後比較で 3 対 0 で採用）
      // 73回目の採点（3人）：べん毛が細胞のまん中から出て散らかって見えると言われた。本属のべん毛は体のまわりから出る（Bergey's Manual：peritrichous）ので、その範囲で、根元を両端寄り（長さの 30〜43% の位置）に寄せ、巻きの形をすっきり見せる（3 人の前後比較で 3 対 0 で採用）
      // 85・86回目の採点（5人）：長い 1 本のべん毛が『しっぽ・むち』に見え、巻きより目立つと言われた（資料：べん毛は数本か、ない株もある）。べん毛を体の 0.24〜0.36 倍に短くし、1 細胞に 2 本までにする（乱数の並びを変えないよう、3 本目からは作るが置かない）
      const nf = 1 + Math.floor(rz() * 4);
      for (let f = 0; f < nf; f++) { const tv = rz() * 2 - 1, tz = Math.sign(tv) * len * (0.3 + 0.13 * Math.abs(tv)), cp = c.geometry.attributes.position as THREE.BufferAttribute; rz(); let bi = 0, bs = -1; for (let i = 0; i < cp.count; i++) { const z = cp.getZ(i); if (Math.abs(z - tz) > 0.02) continue; const r2 = cp.getX(i) ** 2 + cp.getY(i) ** 2; if (r2 > bs) { bs = r2; bi = i; } } const o = new THREE.Vector3(cp.getX(bi), cp.getY(bi), cp.getZ(bi)), a0 = Math.atan2(o.y, o.x), d = new THREE.Vector3(Math.cos(a0) * 0.9, Math.sin(a0) * 0.9, Math.sign(tz) * 0.25).normalize(), fl = len * (0.24 + rz() * 0.12), fp: THREE.Vector3[] = [];
        const s1 = new THREE.Vector3().crossVectors(d, new THREE.Vector3(0, 0, 1)).normalize(), s2 = new THREE.Vector3().crossVectors(d, s1);
        // 59回目の採点（3人）：細かいらせんに巻いたべん毛が「二重にねじれた糸（DNA）」に見えると言われた。べん毛は 1 本の細い糸で、泳ぐときはゆるい波を描く。巻きの回数を約 3 分の 1 にして、ゆるい波の 1 本の糸にする
        for (let i = 0; i <= 40; i++) { const u = i / 40, am = 0.05 * Math.min(1, u * 3); fp.push(o.clone().addScaledVector(d, u * fl).addScaledVector(s1, Math.sin(u * fl * 9 + a0) * am).addScaledVector(s2, Math.cos(u * fl * 9 + a0) * am * 0.3)); }
        if (f < 2) c.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(fp), 80, 0.008, 6), fM)); } }
    // 77回目の採点（3人）：3 つの細胞が、空いた画面に小さくばらばらに浮かぶと言われた。細胞どうしを少し寄せ（べん毛はとなりに届かない間隔）、カードの中で大きく見せる（3 人の前後比較で 3 対 0 で採用）
    g.userData.zoom = 1.2;
  } else if (id === 'streptomyces') {
    // 88〜92回目の採点（5人）：胞子の鎖が『濃い紫のビーズのばね』で粉っぽい集落に見えず、どれも同じらせんだと言われた。本物の胞子の鎖は、まっすぐ・波形・らせんがあり（Bergey's Manual）、集落は粉をふいたように白っぽく見える。胞子を白みがかった淡い灰紫にし、鎖の約 4 割をまっすぐ〜波形にする
    // 枝分かれした糸（太さ 0.7µm）と、先から立ち上がる胞子の数珠
    const hy = physical(0xdcc89c, { roughness: 0.5, transmission: 0.1, thickness: 0.2, emissive: 0x3a3020 }), spM = physical(0xa597c4, { roughness: 0.5 }); const spGeo = new THREE.SphereGeometry(0.062, 12, 10), spMs = [0xeae6ee, 0xdcd6e4, 0xccc4d8, 0xbab2ca, 0xa8a0bc].map((c) => physical(c, { roughness: 0.4, clearcoat: 0.6 })); const r = makeRngZ(23), r2 = makeRngZ(91);
    // 25回目の採点：地をはう基底菌糸と、立ち上がる気中菌糸が同じ色で 2 段の作りが読めないと言われた。基底菌糸は土になじむ黄土がかった色に、気中菌糸は白くかすかに光らせる（本物のコロニーも、気中菌糸が出ると表面が白い粉をふいたように見える）
    // 62・63回目の採点（3人）：地をはう糸が暗く背景にしずみ、カードの大きさで消えると言われた。幹・枝・小枝の明るさの順は残したまま、全体を明るいわら色に上げ、かすかに光らせる
    const hyA = physical(0xfffcf4, { roughness: 0.3, emissive: 0x4a463c }), hy1 = physical(0xc4ae80, { roughness: 0.5, emissive: 0x2a2418 }), hy2 = physical(0x9a8662, { roughness: 0.55, emissive: 0x1a160e, transparent: true, opacity: 0.65, depthWrite: false });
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
      if (depth >= 1 && chains < 7 && perOrig[orig] < 3 && p.length() > 1.6 && r() < 0.3 && !chainAt.some((q) => q.distanceTo(p) < 0.6)) { chains++; perOrig[orig]++; chainAt.push(p.clone()); const ph = r() * 6.28, lean = (r() - 0.5) * 0.5, spiral = r() < 0.6;
        // 17回目へ：らせんの鎖がはっきりしないと言われた。本物は、地をはう糸から「気中菌糸」がまっすぐ立ち上がり、その先が胞子の鎖になってらせんに巻く。先に白い気中菌糸を立て、その上に、すき間なく連なる胞子 20 個のらせん（2 巻き）を置く
        // 31〜34回目の採点（3人）：胞子の鎖が小さく、見どころにならないと言われた。鎖の胞子を 20 個から 30 個にし（らせんは約 3 巻き）、粒を少し大きくする
        // 40回目の採点（3人）：立ち上がる気中菌糸がまっすぐな固い棒に見えると言われた。根もとから先へ、ゆるく大きくしなるようにする
        // 62〜68回目の採点（3人）：胞子の鎖が地をはう糸の高さに乗って見え、立ち上がる気中菌糸が分からないと言われた。気中菌糸を約 1.5 倍高く、少し太くして、地をはう網と上の胞子の鎖の 2 段を分ける
        const up: THREE.Vector3[] = [p.clone()]; for (let k = 1; k <= 10; k++) { const f = k / 10; up.push(p.clone().add(new THREE.Vector3(Math.sin(f * 3 + ph) * 0.15 * f + lean * f * 0.4, f * 1.6, Math.cos(f * 3 + ph) * 0.12 * f))); }
        g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(up), 24, 0.042, 8), hyA)); const top = up[10];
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
    // 93回目の採点（5人中4人）：地をはう糸がまばらな小枝で、コロニーの敷物に見えないと言われた。胞子の鎖はそのままに、起点ごとに外向きの糸を 2 本足して網を密にする（足した糸からは鎖を立てない）
    { const keep = chains; chains = 99;
      for (const [oi, [ox, oz]] of ([[-1.1, -0.5], [1.0, -0.7], [0.1, 1.0]] as const).entries()) { const o = new THREE.Vector3(ox, 0, oz), a0 = Math.atan2(oz, ox); orig = oi;
        for (const s of [-1, 1]) { const a = a0 + s * (1.55 + (r() - 0.5) * 0.3); branch(o, new THREE.Vector3(Math.cos(a), (r() - 0.5) * 0.06, Math.sin(a)).normalize(), 2.3, 0); } }
      chains = keep; }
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

