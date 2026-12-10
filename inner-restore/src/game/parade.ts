// 体の住人のお祝い（キャラクター⑬）：閉塞点がほぐれると、話しかけた住人（src/data/residents.ts）の仲間が数ひき、
// ほぐれた場所から現れ、潜行士のほうへ集まり、輪になってお祝いしてから、ふっと消える。
// 形は図鑑の3D模型（src/game/viewer.ts と同じもの）を、実際の大きさのまま使う。第2版（キャラクター㉓）：大きさで集まり方を変える。長さ 9µm までは潜行士のまわりの輪、9〜30µm は 2〜3 体が1列で左から進んできて、潜行士の前で止まってこちらを向き（数えられる）、帰りは右へ去る。30µm をこえる大きな住人は1体だけが、ほぐした場所の床からゆっくり顔を出してあいさつする。大きな細胞は組織に埋まった姿で、上の部分だけを床から出す（画面に収まるように）。
// 改善（2026-12-05）：住人ごとに本物の動き方でお祝いする（細菌＝くねくね泳ぐ・赤血球や血小板＝ころがる・白血球やミクログリア＝はう・ほか＝はねる）。
//   大きさは潜行士とくらべた倍率で知らせる（sizeInfo）。集まった数は数あてクイズ（main.ts）に使う。
import * as THREE from 'three/webgpu';
import { loadGLB } from '../core/assets';
import { modelSrc } from './viewer';
import { repSize } from './loadquiz';

export type Motion = 'swim' | 'roll' | 'crawl' | 'hop';
const SWIM = new Set(['bifidobacterium', 'bacteroides', 'akkermansia', 'enterobacteria']);
const ROLL = new Set(['rbc', 'platelet']);
const CRAWL = new Set(['neutrophil', 'alveolar_macrophage', 'monocyte', 'microglia']);
/** 住人の動き方（本物の動きに合わせる） */
export const motionOf = (id: string): Motion => (SWIM.has(id) ? 'swim' : ROLL.has(id) ? 'roll' : CRAWL.has(id) ? 'crawl' : 'hop');
/** 動き方の言葉（数あてクイズの答えのあとに見せる） */
export const MOTION_JA: Record<Motion, string> = { swim: 'くねくね泳いで集まった', roll: 'ころころ転がって集まった', crawl: '体をのばして、はって集まった', hop: 'ぴょんぴょんはねて集まった' };

type Tier = 'ring' | 'arc' | 'giant';
type Info = { geo: THREE.BufferGeometry | null; raw: THREE.BufferGeometry; diam: number; tier: Tier };
const cache = new Map<string, Promise<Info | null>>();
function infoOf(id: string): Promise<Info | null> {
  const src = modelSrc(id); if (!src) return Promise.resolve(null);
  if (!cache.has(id)) cache.set(id, loadGLB(src.url, false, true).then((g) => {
    let geo: THREE.BufferGeometry | null = null;
    g.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.name === src.mesh) { m.updateWorldMatrix(true, false); geo = m.geometry.clone().applyMatrix4(m.matrixWorld); } });
    if (!geo) return null; const g2 = geo as THREE.BufferGeometry; g2.computeBoundingBox(); const c = g2.boundingBox!.getCenter(new THREE.Vector3()); g2.translate(-c.x, -c.y, -c.z); g2.computeBoundingSphere();
    const size = g2.boundingBox!.getSize(new THREE.Vector3()), diam = Math.max(size.x, size.y, size.z);
    const real = !src.scale && !/拡大|縮小/.test(src.noBar ?? '');   // 実物の大きさの模型か（図鑑の3Dビューアと同じ決まり）。そうでない模型は、大きさくらべもお祝いもしない
    return { raw: g2, geo: real ? g2 : null, diam: real ? diam : 0, tier: (diam <= 9 ? 'ring' : diam <= 30 ? 'arc' : 'giant') as Tier };   // 大きさ（いちばん長い向き）で集まり方を変える
  }).catch(() => null));
  return cache.get(id)!;
}
/** 区域の住人の模型を前もって読む（ほぐした瞬間に間に合うように） */
export const preloadParade = (ids: string[]) => { for (const id of ids) void infoOf(id); };
/** 模型の形（大きさは問わない。VR の手のひらに乗せる小さな住人に使う） */
export const residentGeo = async (id: string) => (await infoOf(id))?.raw ?? null;
/** 潜行士（身長 2µm）とくらべた大きさの言葉。r = 住人の長さ ÷ 2µm */
export function sizeWord(diam: number) {
  const r = diam / 2;
  if (r >= 1.5) return `大きさ：潜行士の約${r < 10 ? Math.round(r) : Math.round(r / 5) * 5}倍`;
  if (r <= 0.67) return `大きさ：潜行士の約${Math.round(1 / r)}分の1`;
  return '大きさ：潜行士と同じくらい';
}
/** 住人の大きさ（µm）と、潜行士とならべた小さな図（SVG）。大きすぎる住人は図をはみださないよう、長さを対数で縮める */
export async function sizeInfo(id: string) {
  const inf = await infoOf(id); const diam = repSize(id) ?? inf?.diam; if (!inf || !diam) return null;   // 枝や突起の広がりで大きく出すぎないよう、手で選んだ代表の長さを先に使う
  const r = diam / 2, H = 34, dh = r > 1 ? Math.max(6, H / Math.max(1, 1 + Math.log2(r) * 0.9)) : H * 0.6, rh = Math.min(H, dh * r);
  const svg = `<svg viewBox="0 0 60 ${H + 4}" width="60" height="${H + 4}" aria-hidden="true"><rect x="8" y="${H + 2 - dh}" width="${Math.max(3, dh * 0.38)}" height="${dh}" rx="${Math.max(1.5, dh * 0.19)}" fill="#c9a8ff"/><ellipse cx="40" cy="${H + 2 - rh / 2}" rx="${Math.max(1.5, Math.min(18, rh / 2))}" ry="${Math.max(1.5, rh / 2)}" fill="#7fe0d2" opacity=".9"/></svg>`;
  return { diam, word: sizeWord(diam), svg, parade: !!inf.geo, tier: inf.tier };
}

export class Parade {
  group = new THREE.Group();
  private items: { m: THREE.Mesh; ph: number; a: number; sp: number; u: number; qT: number; qD: number; rm: number; lk: number; lkW: number; lag: number; gw: number; gp: number }[] = [];
  // 種ごとの癖（動き㉔ 第2版、2026-12-10）：泳ぐ住人は ときどき急に速く泳ぐ（ダッシュ）、はう住人は ときどき止まってためらう、
  //   跳ねる住人は種ごとに「ためらう」か「きょろきょろ見回す」。ころがる赤血球は流れのまま（癖なし）。数秒ごとに1体ずつばらばらに起こる
  quirk: 'steady' | 'pause' | 'burst' | 'look' = 'steady';
  /** 試験用：癖が起きた回数 */
  quirks = 0;
  /** 顔を見合わせた回数（動き⑬ 2026-12-10、測定用） */ glances = 0;
  private glT = 2.5; private glD = 0;
  /** 見合わせ：となりの住人の方へ顔を向ける（gw の分だけ）。yaw は今の向き */
  /** 見合わせの間は、相手の方へ少し寄る（左右対称の住人でも、向き合ったのが分かるように）。k：寄る距離（大きさに合わせる） */
  private glanceShift(it: Parade['items'][number], k: number) {
    if (it.gw < 0.001 || it.gp < 0) return; const o = this.items[it.gp]; if (!o) return;
    const dx = o.m.position.x - it.m.position.x, dz = o.m.position.z - it.m.position.z, d = Math.hypot(dx, dz) || 1, m = Math.min(k, d * 0.2) * it.gw;
    it.m.position.x += (dx / d) * m; it.m.position.z += (dz / d) * m;
  }
  private glance(it: Parade['items'][number], yaw: number) {
    if (it.gw < 0.001 || it.gp < 0) return yaw; const o = this.items[it.gp]; if (!o) return yaw;
    const to = Math.atan2(o.m.position.x - it.m.position.x, o.m.position.z - it.m.position.z); let d = to - yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); return yaw + d * it.gw;
  }
  private tempo = 1;   // 個性（動き㉔）：大きい住人ほどゆっくり、小さい住人ほどせかせか（身長の何倍の大きさかで決める）
  private mat: THREE.MeshPhysicalNodeMaterial | null = null;
  private t = 0; private life = 0; private size = 1; private kind: Motion = 'hop'; private tier: Tier = 'ring'; private half = 1;
  private at = new THREE.Vector3(); private ctr = new THREE.Vector3();
  /** 数あてクイズの答えを待つ間は、消えずに回り続ける（最長 25 秒） */
  hold = false;
  private off: number | null = null; private nmul = 1; private tmp = new THREE.Vector3(); private tmp2 = new THREE.Vector3();
  constructor(private floor: (x: number, z: number) => number) {}
  /** お祝いを始める。出せたら仲間の数と動き方を返す */
  async play(id: string, at: THREE.Vector3, delay = 0.6): Promise<{ n: number; kind: Motion; quiz: boolean } | null> {
    const inf = await infoOf(id); const geo = inf?.geo; if (!geo || !inf) return null;
    this.clear();
    const src = modelSrc(id)!; this.size = geo.boundingSphere!.radius; this.kind = motionOf(id); this.tier = inf.tier; this.half = inf.diam / 2;
    // 場面はノードの材質で描く（後処理の出力に合わせる）ので、図鑑と同じ色をノードの材質で
    this.mat = new THREE.MeshPhysicalNodeMaterial({ color: src.col ?? (id === 'rbc' ? 0x9a1c18 : id === 'rpe' ? 0x4a2a1c : id === 'rod' ? 0xd8c0cc : 0xe4e0dc), roughness: 0.35, clearcoat: 0.4, transparent: true, opacity: 0,
      emissive: new THREE.Color(0x3fa894), emissiveIntensity: 0.3 });   // ほのかな青緑の光：まわりの同じ住人と見分けて数えられるように
    // 数は毎回少し変える（数あてクイズの答えを覚えないように）
    const base = this.size < 1.5 ? 6 : this.size < 4 ? 5 : 4, n = this.tier === 'giant' ? 1 : this.tier === 'arc' ? 2 + Math.floor(Math.random() * 2) : base - 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) { const m = new THREE.Mesh(geo, this.mat); m.frustumCulled = false; m.renderOrder = 7; this.group.add(m); this.items.push({ m, ph: i * 1.7, a: (i / n) * Math.PI * 2, sp: 0.86 + Math.random() * 0.28, u: 0, qT: 1.2 + Math.random() * 3, qD: 0, rm: 1, lk: 0, lkW: 0, lag: 0, gw: 0, gp: -1 }); }   // sp：1体ごとのテンポの違い（±14%）
    { let hsh = 0; for (const ch of id) hsh = (hsh * 31 + ch.charCodeAt(0)) >>> 0; const K = this.kind; this.quirk = K === 'swim' ? 'burst' : K === 'crawl' ? 'pause' : K === 'roll' ? 'steady' : hsh % 2 ? 'pause' : 'look';
      this.reaction = K === 'swim' ? 'scatter' : K === 'roll' ? 'sway' : K === 'crawl' ? 'reach' : this.quirk === 'pause' ? 'flinch' : 'spin'; }
    this.tempo = Math.min(1.45, Math.max(0.55, Math.pow(2 / Math.max(0.2, this.size), 0.3)));
    this.at.copy(at); this.ctr.copy(at); this.t = -delay; this.life = this.tier === 'giant' ? 8 : 7; this.hold = false; this.off = null;
    return { n, kind: this.kind, quiz: n >= 2 };   // 1体だけのあいさつは、数あてにしない
  }
  // 動き⑬（2026-12-09）：住人は潜行士が何をしても同じ動きのままだった。潜行士が床をけって跳ぶ・着地する・拍手すると、
  //   集まった住人もいっしょに跳ねる。1体ずつ少し遅れて、輪（列）を波のように伝わる（隣を見てまねするように見える）
  private reactT = 9; private reactK = 1;
  // 種ごとの反応（動き㉔ 2026-12-10）：みんな同じに跳ねていたのを、動き方と癖で変える。
  //   scatter（泳ぐ細菌）＝驚いて輪の外へぱっと散り、くねりながら戻る／sway（ころがる赤血球・血小板）＝押されたように少し転がり戻ってぐらぐらゆれる／
  //   reach（はう免疫細胞）＝気になって潜行士の方へ体をのばしてのぞきこむ／flinch（ためらう癖の跳ねる住人）＝びくっと縮こまって半歩下がる／
  //   spin（見回す癖の跳ねる住人）＝跳びあがって くるっと1回転。大きい住人の列・1体のあいさつは今までどおり跳ねる
  reaction: 'scatter' | 'sway' | 'reach' | 'flinch' | 'spin' = 'spin';
  /** 反応の強さの山（0→1→0）。len 秒、1体ずつ WAVE ずつ遅れる */
  private renv(i: number, len: number) { const rt = this.reactT - i * Parade.WAVE; return rt >= 0 && rt < len ? this.reactK * Math.sin(Math.PI * rt / len) ** 2 : 0; }
  /** 反応の進み（0〜1、山の外は -1） */
  private rph(i: number, len: number) { const rt = this.reactT - i * Parade.WAVE; return rt >= 0 && rt < len ? rt / len : -1; }
  static RLEN = { scatter: 1.1, sway: 1.0, reach: 1.3, flinch: 0.7, spin: 0.6 } as const;
  /** 潜行士の動きに合わせて跳ねる（k：大きさ 0〜1）。集まりきる前（出てくる途中）は跳ねない */
  react(k = 1) { if (this.items.length && this.t > 0.8 && this.reactT > 0.25) { this.reactT = 0; this.reactK = k; this.reacts++; } }
  /** 試験用：跳ねた回数 */
  reacts = 0;
  private bump(i: number, amp: number) { const rt = this.reactT - i * Parade.WAVE; return rt >= 0 && rt < Parade.JUMP ? amp * this.reactK * Math.sin(Math.PI * rt / Parade.JUMP) : 0; }
  static WAVE = 0.07; static JUMP = 0.42;
  /** クイズが終わったら、少しして消える */
  release(after = 1.6) { this.hold = false; this.life = Math.min(this.life, this.t + after); }
  get active() { return this.items.length > 0; }
  /** 潜行士が近づくと、ぶつからないよう外へよける（体の半径＋0.9µm まで。よけた分はなめらかに戻る：位置は毎コマ計算し直すので、離れれば元の場所） */
  private avoid(x: number, z: number, diver: THREE.Vector3, r: number): [number, number] {
    const ex = x - diver.x, ez = z - diver.z, ed = Math.hypot(ex, ez) || 1e-3, need = r + 0.9;
    if (ed >= need) return [x, z]; const k = need - ed; return [x + (ex / ed) * k, z + (ez / ed) * k];
  }
  /** 体の動きの時計を進める（テンポ×1体ごとの違い×癖）。癖の間は ためらう＝ほぼ止まる／ダッシュ＝2倍／見回す＝首を左右へ */
  private body(it: Parade['items'][number], dt: number, rest: boolean) {
    const Q = this.quirk;
    if (Q !== 'steady' && this.t > 1.2) {
      it.qT -= dt;
      if (it.qT <= 0 && it.qD <= 0 && (Q !== 'pause' || rest)) { it.qD = Q === 'pause' ? 0.45 + Math.random() * 0.5 : Q === 'burst' ? 0.5 + Math.random() * 0.4 : 0.9 + Math.random() * 0.6; it.qT = 2.2 + Math.random() * 3.5; it.lkW = Math.random() < 0.5 ? -0.75 : 0.75; this.quirks++; }
      if (it.qD > 0) it.qD -= dt;
    }
    const on = it.qD > 0, want = on && Q === 'pause' ? 0.04 : on && Q === 'burst' ? 2.1 : 1;
    it.rm += (want - it.rm) * Math.min(1, dt * (want < it.rm ? 14 : 6));   // 止まるときはすばやく、動き出しは少しゆっくり
    it.lk += ((on && Q === 'look' ? it.lkW * (it.qD > 0.5 ? 1 : -0.6) : 0) - it.lk) * Math.min(1, dt * 7);   // 片方を見て、反対を少し見て、戻る
    if (on && Q === 'pause') it.lag = Math.min(0.12, it.lag + dt * 0.25); else it.lag = Math.max(0, it.lag - dt * 0.15);   // ためらう間は輪の上でも少し遅れ、あとで追いつく
    it.u += dt * this.tempo * it.sp * it.rm; return it.u;
  }
  private clear() { for (const it of this.items) this.group.remove(it.m); this.items = []; this.mat?.dispose(); this.mat = null; }
  /** fwd：カメラの向き（水平）。輪は見ている向きの、潜行士のすぐ先に集まる（坂の上や横に行って見えなくならないように） */
  update(dt: number, diver: THREE.Vector3, fwd?: THREE.Vector3, cam?: THREE.Camera) {
    if (!this.items.length) return;
    this.t += dt; const t = this.t;
    this.reactT += dt;
    if (this.hold && t > this.life - 1.2 && t < 25) this.life = t + 1.2;
    if (t < 0) { for (const it of this.items) it.m.visible = false; return; }
    if (t > this.life) { this.clear(); return; }
    // 集まる先：潜行士のすぐ前（ほぐれた場所の側）。遠くでほぐしても、潜行士のまわりへやってくる
    // 群衆（動き⑬）：輪は、隣どうしが重ならない半径にする（大きい住人が5〜7体のとき重なっていた）。列は、住人の大きさ（突起も含む）に合わせて間をあける
    const n = this.items.length, h = this.half, s = this.size, K = this.kind;
    // 見合わせ（動き⑬ 2026-12-10）：3.5〜6.5 秒ごとに、となり合う2体が 1.2 秒だけ顔を見合わせ、また前を向く（泳ぐ・ころがる・はう住人は顔の向きが無いので除く）
    if (n >= 2 && t > 2 && (this.tier !== 'ring' || K === 'hop')) {
      this.glT -= dt; this.glD -= dt;
      if (this.glD <= 0) for (const it of this.items) it.gp = -1;
      if (this.glT <= 0 && this.glD <= 0 && (this.hold || t < this.life - 2)) { const i = Math.floor(Math.random() * (n - 1)); this.items[i].gp = i + 1; this.items[i + 1].gp = i; this.glD = 1.2; this.glT = 3.5 + Math.random() * 3; this.glances++; }
      for (const it of this.items) it.gw += ((it.gp >= 0 ? 1 : 0) - it.gw) * Math.min(1, dt * 6);
    }
    const R = Math.max(s * 1.4 + 1.1, n > 1 ? (1.15 * s) / Math.sin(Math.PI / n) : 0);
    let dx = this.at.x - diver.x, dz = this.at.z - diver.z; const d = Math.hypot(dx, dz) || 1;
    const gap = Math.max(2.3 * h, 1.9 * s), rowW = (n - 1) * gap + 2 * h;
    const near = this.tier === 'giant' ? h * 0.9 + 6 : this.tier === 'arc' ? Math.max(h * 1.4 + 4, rowW / 1.8 - 2) : Math.max(R + 1.5 + this.size * (K === 'roll' ? 1.5 : 0.5), R + s + 1.1);   // 輪の内側のふちが潜行士にかからない（大きな住人の輪が潜行士の上を通っていた）   // 立てた円盤（赤血球）は背が高いので、少し遠くで。大きな住人ほど遠くに
    if (fwd && Math.hypot(fwd.x, fwd.z) > 0.1) {
      const f = Math.hypot(fwd.x, fwd.z), fx = fwd.x / f, fz = fwd.z / f;
      // 坂では、見ている向きの左右 25° までで、いちばん平らな向きに輪を作る（坂の上に行って画面からはみださないように）。向きは最初に一度だけ決める
      // 第2版（キャラクター㉕）：輪の上の 8 点で選ぶ。カメラがあれば画面に写した位置で、画面の外（上は吹き出し・左上は計器の下）と、潜行士の姿に重なる所を嫌う。
      //   なければ床の高さで（坂の上・深い谷を嫌う）。向きは左右 40° まで、距離は 1〜2 倍から。最初に一度だけ決める（絨毛の丸い山で、3 か所中 2 か所がはみだしていた）
      if (this.off === null) {
        let best = Infinity; this.off = 0; this.nmul = 1; const p = this.tmp, dvp = this.tmp2.set(diver.x, diver.y + 1, diver.z);
        if (cam) { cam.updateMatrixWorld(); dvp.project(cam); }
        for (const m of [1, 1.3, 1.6, 2]) for (const o of [0, -0.25, 0.25, -0.45, 0.45, -0.7, 0.7]) {
          const c = Math.cos(o), sn = Math.sin(o), ux = fx * c - fz * sn, uz = fx * sn + fz * c, cx = diver.x + ux * near * m, cz = diver.z + uz * near * m;
          let sc = Math.abs(o) * 0.8 + (m - 1) * 1.5;
          for (let q = 0; q < 8; q++) {
            const a = (q / 8) * Math.PI * 2, x = cx + Math.cos(a) * R, z = cz + Math.sin(a) * R, y = this.floor(x, z), dy = y - diver.y;
            if (cam) {
              p.set(x, y + s * 0.8, z).project(cam);
              const ox = Math.max(0, Math.abs(p.x) - 0.82), oy = Math.max(0, p.y - 0.55, -0.85 - p.y), hit = Math.max(0, 0.2 - Math.abs(p.x - dvp.x)) * Math.max(0, 0.6 - Math.abs(p.y - dvp.y));
              const hud = Math.max(0, -0.28 - p.x) * Math.max(0, p.y - 0.3);   // 左上の計器（区域名・倍率）の下
              sc += (ox + oy) * 12 + (p.z > 1 ? 20 : 0) + hit * 220 + hud * 40;
              p.set(x, y + s * 2, z).project(cam); sc += Math.max(0, p.y - 0.9) * 6;   // 背の高い住人（立てた赤血球）の頭が画面の上で切れないように
            } else sc += dy > 0 ? dy * 1.6 : dy < -1.2 ? (-dy - 1.2) * 1.2 : 0;
          }
          if (sc < best) { best = sc; this.off = o; this.nmul = m; }
        }
      }
      const c = Math.cos(this.off), sn = Math.sin(this.off); dx = (fx * c - fz * sn) * d; dz = (fx * sn + fz * c) * d;
    }   // 輪の手前のふちが、潜行士の 1.5〜2µm 先（カメラの前はふさがない）   // 輪がカメラの前をふさがず、吹き出しより下（画面の中ほど）に収まって、全部数えられる距離
    const k = THREE.MathUtils.smoothstep(t, 0.6, 3.4);
    const nr = near * (this.tier === 'ring' ? this.nmul : 1); this.ctr.set(THREE.MathUtils.lerp(this.at.x, diver.x + (dx / d) * nr, k), 0, THREE.MathUtils.lerp(this.at.z, diver.z + (dz / d) * nr, k));
    const rise = THREE.MathUtils.smoothstep(t, 0, this.tier === 'giant' ? 2.2 : 0.6);   // 床から、ぽんと出てくる（大きな住人は、ゆっくり立ちあがる）
    if (this.tier !== 'ring') {
      // 列（9〜30µm）：見ている向きの前方 near に、横一列。左から歩いて入り、まん中で止まってこちらを向く。帰りは右へ歩いて去る
      // 大きな住人（30µm 超）：1体だけ、前方の床からゆっくり立ちあがり、その場でゆらゆらあいさつ
      const fx = dx / d, fz = dz / d, lx = -fz, lz = fx, halfW = near + 6, far = halfW + h + (n - 1) * gap;
      const enter = this.tier === 'giant' ? 1 : THREE.MathUtils.smoothstep(t, 0, 3.4), leave = this.tier === 'giant' || this.hold ? 0 : THREE.MathUtils.smoothstep(t, this.life - 2.4, this.life);   // 数あての答えを待つ間は、止まったまま
      const sOff = -far * (1 - enter) + far * leave, moving = this.tier === 'giant' ? 0 : Math.max(1 - enter, leave > 0 && leave < 1 ? 1 : 0, Math.abs(enter - THREE.MathUtils.smoothstep(t - 0.2, 0, 3.4)) > 0.002 ? 1 : 0);
      const giant = this.tier === 'giant', cx = giant ? this.at.x : diver.x + fx * near, cz = giant ? this.at.z : diver.z + fz * near;   // 大きな住人は、ほぐした場所（狙っていた、開けた所）から顔を出す。遠くに出すと、まわりの組織に隠れた（視細胞の層の桿体）
      for (const [i, it] of this.items.entries()) {
        it.m.visible = true; const u = this.body(it, dt, Math.abs(Math.sin(it.u * 2.2 + it.ph)) < 0.2 || K !== 'hop');
        const lat = sOff + ((n - 1) / 2 - i) * gap; let x = cx + lx * lat, z = cz + lz * lat; if (this.tier !== 'giant') [x, z] = this.avoid(x, z, diver, h);
        const RC = giant ? 'none' : this.reaction, re = RC === 'none' ? 0 : this.renv(i, Parade.RLEN[RC]), rp = RC === 'none' ? -1 : this.rph(i, Parade.RLEN[RC]);   // 種ごとの反応（動き㉔）：列の住人も（1体の大きな住人は今までどおり）
        if (re > 0 && (RC === 'reach' || RC === 'flinch')) { const ex = diver.x - x, ez = diver.z - z, ed = Math.hypot(ex, ez) || 1, m = (RC === 'reach' ? 0.35 : -0.25) * h * re; x += (ex / ed) * m; z += (ez / ed) * m; }
        const fy = this.floor(x, z);
        const face = moving ? Math.atan2(lx, lz) : Math.atan2(diver.x - x, diver.z - z);
        const walk = moving ? Math.abs(Math.sin(u * 5 + it.ph)) * h * 0.08 : 0;
        const bob = (K === 'hop' ? Math.abs(Math.sin(u * 2.2 + it.ph)) * h * 0.1 * Math.min(1, it.rm * 1.6) : Math.sin(u * 1.4 + it.ph) * h * 0.04) * rise + walk;
        const st = (K === 'crawl' ? 1 + 0.12 * Math.sin(u * 2.4 + it.ph) : 1 + 0.05 * Math.sin(u * 2.6 + it.ph)) + (RC === 'reach' ? 0.35 * re : 0);   // のびちぢみ（はう細胞は大きく。のぞきこむ間は長くのびる）
        it.m.position.set(x, THREE.MathUtils.lerp(fy - h * 1.1, fy - h * (this.tier === 'giant' ? 0.5 : 0.3), rise) + bob, z);   // 大きな細胞は組織に埋まった姿で、上の部分だけが床から顔を出す（画面に収まるように）
        it.m.scale.set(st, (1 / Math.sqrt(st)) * (RC === 'flinch' ? 1 - 0.25 * re : 1), 1 / Math.sqrt(st));
        it.m.rotation.set(Math.sin(u * 0.9 + it.ph) * 0.1 + (RC === 'flinch' ? -0.2 * re : 0), this.glance(it, face + it.lk + Math.sin(u * 0.6 + it.ph) * 0.25 * (1 - it.gw)) + (RC === 'spin' && rp >= 0 ? Math.PI * 2 * (rp * rp * (3 - 2 * rp)) : 0), Math.sin(u * (moving ? 5 : 1.1) + it.ph) * (moving ? 0.12 : 0.08), 'YXZ');
        this.glanceShift(it, h * 0.35);
        it.m.position.y += this.bump(i, this.tier === 'giant' ? 0.4 : Math.min(1.0, h * 0.22)) * (RC === 'reach' || RC === 'flinch' ? 0 : RC === 'spin' ? 1.2 : 1);   // いっしょに跳ねる（動き⑬）。大きな住人は少しだけ。のぞく・縮こまる住人は跳ねない
      }
      this.mat!.opacity = Math.min(1, t / 0.6) * Math.min(1, (this.life - t) / (this.tier === 'giant' ? 1.2 : 0.5));
      this.mat!.emissiveIntensity = 0.7 + 0.25 * (0.5 + 0.5 * Math.sin(t * 2));   // 遠くても仲間とわかるよう、輪より強く光る
      return;
    }
    const spin = K === 'crawl' ? 0.45 : K === 'roll' ? 0.7 : 0.9;   // 輪を回る速さ（はう細胞はゆっくり）
    for (const [i, it] of this.items.entries()) {
      it.m.visible = true; const u = this.body(it, dt, Math.abs(Math.sin(it.u * 4.2 + it.ph)) < 0.15 || K !== 'hop');   // 輪を回る位置は全員そろえ（等間隔のまま）、体の動きだけテンポを変える。跳ねる住人は床に着いた瞬間にだけためらい始める（宙で止まらない）
      let a = it.a + t * spin - it.lag, rr = R;
      if (K === 'swim') rr = R * (1 + 0.16 * Math.sin(u * 5 + it.ph * 2));   // くねくねと、輪の内と外をゆれながら泳ぐ
      const RC = this.reaction, re = this.renv(i, Parade.RLEN[RC]), rp = this.rph(i, Parade.RLEN[RC]);
      if (RC === 'scatter') rr += (s * 1.6 + 1.2) * (rp < 0 ? 0 : rp < 0.18 ? Math.sin(rp / 0.18 * Math.PI / 2) : 0.5 + 0.5 * Math.cos((rp - 0.18) / 0.82 * Math.PI)) * this.reactK;   // ぱっと散って（0.2秒）、ゆっくり戻る
      if (RC === 'sway') a -= 0.18 * re;   // 押されたように少し転がり戻る
      if (RC === 'flinch') rr += s * 0.5 * re;   // 半歩下がる
      let x = this.ctr.x + Math.cos(a) * rr, z = this.ctr.z + Math.sin(a) * rr;
      if (RC === 'reach') { const ex = diver.x - x, ez = diver.z - z, ed = Math.hypot(ex, ez) || 1; x += (ex / ed) * s * 0.45 * re; z += (ez / ed) * s * 0.45 * re; }   // 潜行士の方へ寄って、のぞきこむ
      [x, z] = this.avoid(x, z, diver, s); const fy = this.floor(x, z);
      const head = -a;   // 進む向き（輪の接線）
      if (K === 'swim') {
        const y = fy + (s * 0.35 + 0.35) * rise + 0.2 * Math.sin(u * 2.4 + it.ph);   // 床の少し上を泳ぐ
        it.m.position.set(x, y, z); it.m.scale.setScalar(0.35 + 0.65 * rise);
        it.m.rotation.set(Math.sin(u * 9 + it.ph) * 0.2, head + Math.sin(u * 9 + it.ph) * 0.45 + (rp >= 0 ? Math.sin(rp * 30 + it.ph) * 0.5 * re : 0), 0, 'YXZ');   // 体を横にして、くねらせながら泳ぐ（驚いた間は激しく）
      } else if (K === 'roll') {
        // 円盤を立てて、輪の接線の向きにころがる（ころがった距離 ÷ 半径 だけ回る）
        it.m.position.set(x, fy + s * rise + 0.05, z); it.m.scale.setScalar(0.35 + 0.65 * rise);
        it.m.rotation.set(Math.PI / 2 + (rp >= 0 ? Math.sin(rp * Math.PI * 4) * 0.35 * re : 0), head, -(a * rr) / Math.max(0.3, s), 'YXZ');   // 押された間は、ぐらぐら左右へゆれる
      } else if (K === 'crawl') {
        // アメーバのように、前へのびては縮む（はう）。床にぺたりとつく
        const st = 1 + 0.22 * Math.sin(u * 3 + it.ph) + 0.45 * re;   // のぞきこむ間は、潜行士の方へ長くのびる
        it.m.position.set(x, fy + s * 0.75 * rise + s * 0.15 * re, z);
        it.m.scale.set(st, 1 / Math.sqrt(st), 1 / Math.sqrt(st)).multiplyScalar(0.35 + 0.65 * rise);
        { let yw = head + Math.PI / 2; if (re > 0) { const to = Math.atan2(diver.x - x, diver.z - z) + Math.PI / 2; let d = to - yw; d = Math.atan2(Math.sin(d), Math.cos(d)); yw += d * Math.min(1, re * 1.6); } it.m.rotation.set(0, yw, 0); }
      } else {
        const hop = Math.abs(Math.sin(u * 4.2 + it.ph)) * (0.5 + Math.min(s, 2) * 0.3) * (t < 0.5 ? t / 0.5 : 1) * Math.min(1, it.rm * 1.6);   // ためらう間は床に降りて止まる
        const squash = (1 + 0.14 * Math.cos(u * 8.4 + it.ph * 2)) * (RC === 'flinch' ? 1 - 0.32 * re : 1);   // 跳ねるたびに、つぶれて伸びる（びくっと縮こまる間は低く）
        it.m.position.set(x, fy + s * 0.9 * rise + hop, z);
        it.m.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash)).multiplyScalar(0.35 + 0.65 * rise);
        it.m.rotation.set(Math.sin(u * 1.3 + it.ph) * 0.4 + (RC === 'flinch' ? -0.3 * re : 0), this.glance(it, Math.atan2(diver.x - x, diver.z - z) + it.lk + Math.sin(u * 1.3 + it.ph * 2) * 0.6 * (1 - it.gw)) + (RC === 'spin' && rp >= 0 ? Math.PI * 2 * (rp * rp * (3 - 2 * rp)) : 0), 0);   // くるっと1回転   // 跳ねながら、潜行士の方を見る（左右に少しゆれる）
      }
      if (K === 'hop') this.glanceShift(it, s * 0.35);
      it.m.position.y += this.bump(i, Math.max(0.35, Math.min(1.2, s * 0.4))) * (RC === 'spin' ? 1.2 : RC === 'sway' ? 0.25 : 0);   // いっしょに跳ねる（動き⑬）。跳ねるのは回る住人（少し高く）と、押されて浮く赤血球だけ
    }
    this.mat!.opacity = Math.min(1, t / 0.4) * Math.min(1, (this.life - t) / 0.9);
    this.mat!.emissiveIntensity = 0.22 + 0.16 * (0.5 + 0.5 * Math.sin(t * 3));   // ゆっくり明滅
  }
}
