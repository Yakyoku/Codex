// 光の粒（点の集まり）を、どの描き方でも同じ大きさ・同じ丸い形で出す。
//   THREE.Points（GPU の「点」）は、WebGPU では丸い形の座標（pointUV＝gl_PointCoord）が使えずシェーダーが作れない
//   （2026-12-04 MacBook の本物の GPU で見つかった）。WebGL 2 でも点の大きさが常に1画素になる（three.js r187 の WebGL 用の仕組み）。
//   板を並べる方式（Sprite＋インスタンス）はこの環境で絵が出なかったため、ただよう粒（realism.ts）と同じ
//   「小さな球をまとめて描く」方式にする。丸くやわらかな縁は、球の面の向き（画面に向いているほど中心）から作る（dotR）。
import * as THREE from 'three/webgpu';
import { normalView, float, saturate, sqrt } from 'three/tsl';

/** 粒の中心 0 → 縁 1（以前の length(pointUV - 0.5) * 2 の代わり） */
export const dotR = sqrt(saturate(float(1).sub(normalView.z.mul(normalView.z))));

const geo = new THREE.IcosahedronGeometry(0.5, 1);
export type Dots = THREE.InstancedMesh & { sync: () => void };

/** g の position（粒の位置の配列）と、色・透明度の材質から、粒の集まりを作る。size は粒の直径。
 *  位置の配列を書きかえたら sync() を呼ぶ。 */
export function makeDots(g: THREE.BufferGeometry, src: { colorNode?: unknown; opacityNode?: unknown; transparent?: boolean; depthWrite?: boolean; blending?: THREE.Blending }, size: number): Dots {
  const attr = g.getAttribute('position') as THREE.BufferAttribute;
  const m = new THREE.MeshBasicNodeMaterial({ transparent: src.transparent ?? true, depthWrite: src.depthWrite ?? false, blending: src.blending ?? THREE.NormalBlending });
  if (src.colorNode) m.colorNode = src.colorNode as never;
  if (src.opacityNode) m.opacityNode = src.opacityNode as never;
  const d = new THREE.InstancedMesh(geo, m, attr.count) as unknown as Dots;
  d.frustumCulled = false; d.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const mx = new THREE.Matrix4();
  d.sync = () => { const a = attr.array as Float32Array; for (let i = 0; i < attr.count; i++) { mx.makeScale(size, size, size).setPosition(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]); d.setMatrixAt(i, mx); } d.instanceMatrix.needsUpdate = true; };
  d.sync();
  return d;
}
