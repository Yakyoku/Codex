// 目線くらべ（2026-12-07）に出す、土の上の大きな生き物 2 つ。形は手続きで作る（長さの単位は µm）
//   ・オカダンゴムシ（Armadillidium vulgare）：大人で長さ 約 10 mm・はば 約 5 mm（大きいもので 18 mm）。
//     出典：Animal Diversity Web / BioKIDS（長さ 10 mm・はば 5 mm）、UF/IFAS IN1099（成体 8.5〜18 mm）。
//     背中は灰色でつやがあり、頭・胸の 7 節・腹の 5 節・尾の板が重なる。触角は 1 対（もう 1 対はとても小さく、外からはほぼ見えない）、脚は 7 対
//   ・フトミミズの仲間（フトミミズ科）：体長 10 cm 前後。体は 100 前後の体節の輪。頭に近い所に、輪のように太い環帯（かんたい）がある。
//     背中は紫がかった茶色、おなかは淡い色。体の表面は粘液でぬれて光る
import * as THREE from 'three/webgpu';

export function makePillbug(): THREE.Group {
  const g = new THREE.Group(), L = 10000, W = 5000, H = 2900;
  const shell = new THREE.MeshPhysicalMaterial({ color: 0x55565c, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.3 });
  const rimM = new THREE.MeshPhysicalMaterial({ color: 0x7a7a80, roughness: 0.45, clearcoat: 0.5 });
  const legM = new THREE.MeshStandardMaterial({ color: 0x8d8478, roughness: 0.6 });
  const dome = new THREE.SphereGeometry(1, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2);
  // 前（+x）から：頭、胸の 7 節（大きい）、腹の 5 節（小さい）、尾の板
  const segs: number[] = [0.07, 0.11, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.045, 0.045, 0.04, 0.035, 0.035];
  const sum = segs.reduce((a, b) => a + b, 0); let x = L / 2;
  const prof = (u: number) => Math.sqrt(Math.max(0.02, 1 - u * u));
  segs.forEach((s, i) => {
    const len = (s / sum) * L, cx = x - len / 2, u = cx / (L / 2), p = prof(u);
    const m = new THREE.Mesh(dome, i === 0 ? rimM : shell);
    m.scale.set(len * 1.3, H * (i === 0 ? 0.62 : 1) * p, (W / 2) * (i === 0 ? 0.8 : 1) * p * 1.04); m.position.set(cx, 0, 0); m.rotation.z = -0.12; g.add(m);
    if (i > 0) { const r = new THREE.Mesh(dome, rimM); r.scale.set(len * 0.22, H * p * 0.99, (W / 2) * p * 1.06); r.position.set(cx - len * 0.55, 0, 0); g.add(r); }
    x -= len;
  });
  // 目（頭の左右の黒い点）と触角
  const eyeM = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.3 });
  for (const sd of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(180, 12, 8), eyeM); e.position.set(L / 2 - 420, 650, sd * 1150); g.add(e);
    const pts = [new THREE.Vector3(L / 2 - 200, 300, sd * 600), new THREE.Vector3(L / 2 + 700, 500, sd * 1200), new THREE.Vector3(L / 2 + 1500, 300, sd * 1900), new THREE.Vector3(L / 2 + 2100, -100, sd * 2300)];
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 110, 6), legM));
  }
  // 脚 7 対（胸の節の下から、横に少しのぞく）
  for (let k = 0; k < 7; k++) for (const sd of [-1, 1]) {
    const lx = L / 2 - 1300 - k * 1000, p = prof(lx / (L / 2));
    const pts = [new THREE.Vector3(lx, 150, sd * W * 0.3 * p), new THREE.Vector3(lx - 150, -350, sd * W * 0.5 * p), new THREE.Vector3(lx - 300, -800, sd * W * 0.56 * p)];
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, 90, 5), legM));
  }
  g.position.y = 600;
  const holder = new THREE.Group(); holder.add(g); return holder;
}

export function makeEarthworm(): THREE.Group {
  const L = 100000, R = 2200, N = 110, TS = 900, RS = 18;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 12; i++) { const s = i / 12; pts.push(new THREE.Vector3((s - 0.5) * L * 0.96, Math.sin(s * Math.PI * 1.6) * 2600, Math.sin(s * Math.PI * 2.2 + 0.6) * 5000)); }
  const path = new THREE.CatmullRomCurve3(pts), geo = new THREE.TubeGeometry(path, TS, R, RS, false);
  const pos = geo.attributes.position as THREE.BufferAttribute, col = new Float32Array(pos.count * 3), c = new THREE.Vector3(), v = new THREE.Vector3();
  const back = new THREE.Color(0x6a3c3e), belly = new THREE.Color(0xc79a8c), band = new THREE.Color(0x8c5a46), tmp = new THREE.Color();
  for (let i = 0; i <= TS; i++) {
    const s = i / TS; path.getPointAt(s, c);
    // 太さ：しっぽ（s=0）は少し平たく細く、頭（s=1）は丸くとがる。体節ごとに浅いみぞ。環帯（頭から 14〜16 節目あたり）は太く、色がちがう
    const seg = s * N, groove = 1 - 0.07 * Math.pow(0.5 + 0.5 * Math.cos(seg * Math.PI * 2), 6);
    const ends = s < 0.06 ? Math.sqrt(1 - ((0.06 - s) / 0.06) ** 2) * 0.85 + 0.1 : s > 0.95 ? Math.sqrt(Math.max(0, 1 - ((s - 0.95) / 0.05) ** 2)) : 1;
    const clit = s > 0.83 && s < 0.865;
    const r = Math.max(0.12, ends) * groove * (clit ? 1.12 : 1);
    for (let j = 0; j <= RS; j++) {
      const k = i * (RS + 1) + j; v.fromBufferAttribute(pos, k).sub(c);
      const up = v.y / R; v.multiplyScalar(r); pos.setXYZ(k, c.x + v.x, c.y + v.y, c.z + v.z);
      tmp.copy(belly).lerp(back, Math.min(1, Math.max(0, 0.5 + up * 0.8))); if (clit) tmp.lerp(band, 0.75);
      col[k * 3] = tmp.r; col[k * 3 + 1] = tmp.g; col[k * 3 + 2] = tmp.b;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.15 }));
  const g = new THREE.Group(); g.add(m); return g;
}
