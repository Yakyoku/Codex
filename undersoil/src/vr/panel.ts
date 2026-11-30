// VR の中の板（M3「画面版と VR 版の両方で」）：紹介カード、道しるべ、結果、図鑑を、目の前に浮かぶ 1 枚の板に描く。
//   ・板は、頭の正面の少し下（約 0.9 m 先）に、ゆっくり追いかけて浮かぶ（頭にぴったり付けると酔いやすい）
//   ・文字はキャンバスに描いて、テクスチャとして貼る。文字は大きめ（Quest 3 で読みやすく）
import * as THREE from 'three/webgpu';

export type PanelContent = { tag?: string; title: string; sub?: string; size?: string; body?: string; ask?: string; foot?: string; img?: HTMLImageElement | null; credit?: string; accent?: string };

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

export function makePanel(parent0: THREE.Object3D) {
  const W = 1024, H = 680; const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d')!;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9 * H / W), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false }));
  mesh.renderOrder = 997; mesh.visible = false; mesh.frustumCulled = false; parent0.add(mesh);
  let want = 0, holdT = 0, onClose: (() => void) | null = null, cur: PanelContent | null = null;
  const draw = (c: PanelContent) => {
    g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(16,13,10,.93)'; g.beginPath(); g.roundRect(4, 4, W - 8, H - 8, 28); g.fill();
    g.strokeStyle = c.accent ?? 'rgba(217,164,65,.7)'; g.lineWidth = 3; g.stroke();
    let y = 64; const x = 48, tw = c.img ? 560 : W - 96;
    if (c.tag) { g.fillStyle = c.accent ?? '#d9a441'; g.font = 'bold 28px sans-serif'; g.fillText(c.tag, x, y); y += 52; }
    g.fillStyle = '#f3ead9'; g.font = 'bold 50px sans-serif'; for (const l of wrap(g, c.title, tw)) { g.fillText(l, x, y); y += 60; }
    if (c.sub) { g.fillStyle = '#bfb3a0'; g.font = 'italic 28px serif'; g.fillText(c.sub, x, y); y += 44; }
    if (c.size) { g.fillStyle = '#a8d08a'; g.font = '28px sans-serif'; for (const l of wrap(g, c.size, tw)) { g.fillText(l, x, y); y += 38; } y += 8; }
    if (c.body) { g.fillStyle = '#ebe2d2'; g.font = '30px sans-serif'; const maxY = H - (c.ask ? 175 : 80); const ls = wrap(g, c.body, tw);
      for (let k = 0; k < ls.length; k++) { if (y + 44 > maxY && k < ls.length - 1) { g.fillText(ls[k].slice(0, -1) + '…', x, y); y += 44; break; } g.fillText(ls[k], x, y); y += 44; } }
    if (c.ask) { y = H - 130; g.fillStyle = 'rgba(255,214,120,.12)'; g.fillRect(x - 12, y - 36, W - 96 + 24, 96); g.fillStyle = '#ffd678'; g.font = 'bold 24px sans-serif'; g.fillText('考えてみよう', x, y - 6); g.fillStyle = '#fff0cc'; g.font = '30px sans-serif'; g.fillText(wrap(g, c.ask, W - 96)[0], x, y + 38); }
    if (c.img && c.img.complete && c.img.naturalWidth) { const iw = 352, ih = Math.min(420, iw * c.img.naturalHeight / c.img.naturalWidth); g.drawImage(c.img, W - 48 - iw, 110, iw, ih);
      if (c.credit) { g.fillStyle = '#9d9282'; g.font = '18px sans-serif'; wrap(g, '出典：' + c.credit, iw).slice(0, 3).forEach((l, k) => g.fillText(l, W - 48 - iw, 110 + ih + 26 + k * 24)); } }
    if (c.foot) { g.fillStyle = '#9d9282'; g.font = '24px sans-serif'; g.fillText(c.foot, x, H - 34); }
    tex.needsUpdate = true;
  };
  const head = new THREE.Vector3(), fwd = new THREE.Vector3(), target = new THREE.Vector3(), q = new THREE.Quaternion(), inv = new THREE.Matrix4();
  return {
    mesh,
    get open() { return want > 0; },
    get content() { return cur; },
    /** 板を出す。sec 秒たつと自動で閉じる（0 なら閉じない） */
    show(c: PanelContent, sec = 0, done?: () => void) { cur = c; draw(c); try { const cap = document.getElementById('vrCaption'); if (cap) cap.innerHTML = `<b>${c.tag ?? ''}</b> ${c.title}${c.body ? `<br><span>${c.body}</span>` : ''}`; } catch { /* noop */ } want = 1; holdT = sec; onClose = done ?? null; if (c.img && !c.img.complete) c.img.onload = () => { if (cur === c) draw(c); }; },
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
