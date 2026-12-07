// VR の中の板（M3「画面版と VR 版の両方で」）：紹介カード、道しるべ、結果、図鑑を、目の前に浮かぶ 1 枚の板に描く。
//   ・板は、頭の正面の少し下（約 0.9 m 先）に、ゆっくり追いかけて浮かぶ（頭にぴったり付けると酔いやすい）
//   ・文字はキャンバスに描いて、テクスチャとして貼る。文字は大きめ（Quest 3 で読みやすく）
import * as THREE from 'three/webgpu';
import { rubyParts } from '../ui/ruby';

// 2026-12-05：文字の大きさと色を、画面版（src/ui/base.css の --fs-* と色の変数）と同じ段・同じ色にまとめた。
// 板は幅 1024 px を約 0.95 m 先に 0.9 m で出すので、1 px は約 0.9 mm。いちばん小さい段（22 px、約 2 cm）でも Quest 3 で読める大きさにする
const FS = { xs: 22, s: 28, m: 30, xl: 50 };
const FONT = '"Hiragino Sans", "Noto Sans JP", "Yu Gothic UI", "Meiryo", system-ui, sans-serif';
const C = { bg: 'rgba(16,13,10,.93)', ink: '#efe6d8', dim: '#a39683', sub: '#bfb3a0', accent: '#d9a45b', line: 'rgba(217,164,91,.7)', leaf: '#9ccf7a', ask: '#ffd27a', askInk: '#fff0cc', askBg: 'rgba(255,214,120,.12)' };
const font = (px: number, style = '') => `${style ? style + ' ' : ''}${px}px ${FONT}`;

export type PanelContent = { tag?: string; title: string; sub?: string; size?: string; body?: string; ask?: string; /** 予想の選択肢（右手で指して引き金で選ぶ。no はまちがえて消したもの） */ picks?: { t: string; no?: boolean }[]; foot?: string; img?: HTMLImageElement | null; credit?: string; accent?: string };

/** 日本語の文を、幅に合わせて 1 文字ずつ折り返す（行頭に句読点が来ないようにする） */
function wrap(g: CanvasRenderingContext2D, text: string, w: number): string[] {
  const out: string[] = []; let line = '';
  for (const ch of text) {
    if (g.measureText(line + ch).width > w && line) { if ('、。）」'.includes(ch)) { line += ch; out.push(line); line = ''; continue; } out.push(line); line = ''; }
    line += ch;
  }
  if (line) out.push(line);
  return out;
}

// 2026-12-07：「漢字（よみ）」は、画面版と同じく、漢字の上に小さな読み（ルビ）をのせて描く。読みのある漢字のまとまりは途中で折り返さない
type Unit = { k: string; r?: string; w: number };
const hasRuby = (t: string) => rubyParts(t).some((p) => p.r);
function wrapR(g: CanvasRenderingContext2D, text: string, w: number, fs: number): Unit[][] {
  const units: Unit[] = [];
  for (const p of rubyParts(text)) {
    if (p.r) { const bw = g.measureText(p.k).width; const f0 = g.font; g.font = f0.replace(/\d+px/, Math.round(fs * 0.45) + 'px'); const rw = g.measureText(p.r).width; g.font = f0; units.push({ k: p.k, r: p.r, w: Math.max(bw, rw) }); }
    else for (const ch of p.k) units.push({ k: ch, w: g.measureText(ch).width });
  }
  const out: Unit[][] = []; let line: Unit[] = [], lw = 0;
  for (const u of units) {
    if (lw + u.w > w && line.length) { if (!u.r && '、。）」'.includes(u.k)) { line.push(u); out.push(line); line = []; lw = 0; continue; } out.push(line); line = []; lw = 0; }
    line.push(u); lw += u.w;
  }
  if (line.length) out.push(line);
  return out;
}
function drawR(g: CanvasRenderingContext2D, line: Unit[], x: number, y: number, fs: number, tail = '') {
  const f0 = g.font, small = f0.replace(/\d+px/, Math.round(fs * 0.45) + 'px');
  let run = '';
  const flush = () => { if (run) { g.fillText(run, x, y); x += g.measureText(run).width; run = ''; } };
  for (const u of line) {
    if (!u.r) { run += u.k; continue; }
    flush();
    const bw = g.measureText(u.k).width; g.fillText(u.k, x + (u.w - bw) / 2, y);
    g.font = small; g.textAlign = 'center'; g.fillText(u.r, x + u.w / 2, y - fs * 0.92); g.textAlign = 'left'; g.font = f0; x += u.w;
  }
  flush(); if (tail) g.fillText(tail, x, y);
}

export function makePanel(parent0: THREE.Object3D) {
  const W = 1024, H = 680; const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d')!;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9 * H / W), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false }));
  mesh.renderOrder = 997; mesh.visible = false; mesh.frustumCulled = false; parent0.add(mesh);
  let want = 0, holdT = 0, onClose: (() => void) | null = null, cur: PanelContent | null = null; let pickRects: [number, number, number, number][] = [];
  const draw = (c: PanelContent) => {
    g.clearRect(0, 0, W, H);
    g.fillStyle = C.bg; g.beginPath(); g.roundRect(4, 4, W - 8, H - 8, 28); g.fill();
    g.strokeStyle = c.accent ?? C.line; g.lineWidth = 3; g.stroke();
    let y = 64; const x = 48, tw = c.img ? 560 : W - 96;
    if (c.tag) { g.fillStyle = c.accent ?? C.accent; g.font = font(FS.s, 'bold'); g.fillText(c.tag, x, y); y += 52; }
    g.fillStyle = C.ink; g.font = font(FS.xl, 'bold'); if (hasRuby(c.title)) y += 20; for (const l of wrapR(g, c.title, tw, FS.xl)) { drawR(g, l, x, y, FS.xl); y += 60; }
    if (c.sub) { g.fillStyle = C.sub; g.font = `italic ${FS.s}px serif`; g.fillText(c.sub, x, y); y += 44; }
    if (c.size) { g.fillStyle = C.leaf; g.font = font(FS.s); const rs = hasRuby(c.size), lh = rs ? 44 : 38; if (rs) y += 6; for (const l of wrapR(g, c.size, tw, FS.s)) { drawR(g, l, x, y, FS.s); y += lh; } y += 8; }
    if (c.body) { g.fillStyle = C.ink; g.font = font(FS.m); const maxY = H - (c.picks ? 250 : c.ask ? 175 : 80); const ls = wrapR(g, c.body, tw, FS.m), lh = hasRuby(c.body) ? 48 : 44; if (lh > 44) y += 4;
      for (let k = 0; k < ls.length; k++) { if (y + lh > maxY && k < ls.length - 1) { drawR(g, ls[k].slice(0, -1), x, y, FS.m, '…'); y += lh; break; } drawR(g, ls[k], x, y, FS.m); y += lh; } }
    pickRects = [];
    if (c.ask && c.picks) { y = H - 205; g.fillStyle = C.askBg; g.fillRect(x - 12, y - 36, W - 96 + 24, 168); g.fillStyle = C.ask; g.font = font(FS.xs, 'bold'); g.fillText('考えてみよう　右手で指して、引き金で選ぶ', x, y - 6); g.fillStyle = C.askInk; g.font = font(FS.m); drawR(g, wrapR(g, c.ask, W - 96, FS.m)[0], x, y + 38, FS.m);
      let fs = FS.s; g.font = font(fs, 'bold'); const pad = 40, gap = 16; const pw = (t: string) => wrapR(g, t, 1e9, fs)[0]?.reduce((q, u) => q + u.w, 0) ?? 0; let tot = c.picks.reduce((a, p) => a + pw(p.t) + pad + gap, -gap); if (tot > W - 96) { fs = Math.max(FS.xs, Math.floor(fs * (W - 96) / tot)); g.font = font(fs, 'bold'); }
      let bx = x; const by = y + 60, bh = 54;
      for (const p of c.picks) { const bw = pw(p.t) + pad; g.fillStyle = p.no ? 'rgba(255,255,255,.04)' : 'rgba(255,214,120,.18)'; g.beginPath(); g.roundRect(bx, by, bw, bh, 27); g.fill(); g.strokeStyle = p.no ? 'rgba(255,255,255,.15)' : C.ask; g.lineWidth = 2; g.stroke();
        g.fillStyle = p.no ? C.dim : C.askInk; drawR(g, wrapR(g, p.no ? '✕ ' + p.t : p.t, 1e9, fs)[0], bx + pad / 2 - (p.no ? 14 : 0), by + bh / 2 + fs * (hasRuby(p.t) ? 0.52 : 0.36), fs); pickRects.push([bx / W, by / H, (bx + bw) / W, (by + bh) / H]); bx += bw + gap; } }
    else if (c.ask) { y = H - 130; g.fillStyle = C.askBg; g.fillRect(x - 12, y - 36, W - 96 + 24, 96); g.fillStyle = C.ask; g.font = font(FS.xs, 'bold'); g.fillText('考えてみよう', x, y - 6); g.fillStyle = C.askInk; g.font = font(FS.m); drawR(g, wrapR(g, c.ask, W - 96, FS.m)[0], x, y + 40, FS.m); }
    if (c.img && c.img.complete && c.img.naturalWidth) { const iw = 352, ih = Math.min(420, iw * c.img.naturalHeight / c.img.naturalWidth); g.drawImage(c.img, W - 48 - iw, 110, iw, ih);
      if (c.credit) { g.fillStyle = C.dim; g.font = font(FS.xs); wrap(g, '出典：' + c.credit, iw).slice(0, 3).forEach((l, k) => g.fillText(l, W - 48 - iw, 110 + ih + 30 + k * 28)); } }
    if (c.foot) { g.fillStyle = C.dim; g.font = font(FS.xs); g.fillText(c.foot, x, H - 34); }
    tex.needsUpdate = true;
  };
  const head = new THREE.Vector3(), fwd = new THREE.Vector3(), target = new THREE.Vector3(), q = new THREE.Quaternion(), inv = new THREE.Matrix4();
  return {
    mesh,
    get open() { return want > 0; },
    get content() { return cur; },
    /** 板の上の点（uv）が、何番目の選択肢か（なければ -1） */
    pickAt(uv: { x: number; y: number }) { const u = uv.x, v = 1 - uv.y; return pickRects.findIndex(([a, b, c2, d]) => u >= a && u <= c2 && v >= b && v <= d); },
    /** 板を出す。sec 秒たつと自動で閉じる（0 なら閉じない） */
    show(c: PanelContent, sec = 0, done?: () => void) { cur = c; draw(c); try { const cap = document.getElementById('vrCaption'); if (cap) cap.innerHTML = `<b>${c.tag ?? ''}</b> ${c.title}${c.body ? `<br><span>${c.body}</span>` : ''}`; } catch { /* noop */ } want = 1; holdT = sec; onClose = done ?? null; if (c.img && !c.img.complete) c.img.onload = () => { if (cur === c) draw(c); }; },
    /** 中身だけ描き直す（閉じたときの知らせはそのまま）。sec を渡すと、閉じるまでの時間を延ばす */
    refresh(c: PanelContent, sec = 0) { cur = c; draw(c); if (sec) holdT = sec; },
    hide() { if (!want) return; want = 0; cur = null; try { const cap = document.getElementById('vrCaption'); if (cap) cap.textContent = ''; } catch { /* noop */ } const d = onClose; onClose = null; d?.(); },
    /** 毎コマ：頭の正面の少し下へ、ゆっくり追いかける */
    update(dt: number, camera: THREE.Camera) {
      const m = mesh.material as THREE.MeshBasicMaterial; m.opacity += (want - m.opacity) * (1 - Math.exp(-dt * 6)); mesh.visible = m.opacity > 0.02;
      if (want && holdT > 0) { holdT -= dt; if (holdT <= 0) this.hide(); }
      if (!mesh.visible) return;
      camera.getWorldPosition(head); camera.getWorldQuaternion(q); fwd.set(0, -0.32, -1).applyQuaternion(q).normalize();
      const parent = mesh.parent ?? parent0; const s = parent.getWorldScale(new THREE.Vector3()).x; target.copy(head).addScaledVector(fwd, 0.95 * s);
      inv.copy(parent.matrixWorld).invert(); const local = target.clone().applyMatrix4(inv), headL = head.clone().applyMatrix4(inv);
      if (mesh.position.lengthSq() === 0) mesh.position.copy(local); else mesh.position.lerp(local, 1 - Math.exp(-dt * 2.2));
      void headL; mesh.lookAt(head);
    },
  };
}
