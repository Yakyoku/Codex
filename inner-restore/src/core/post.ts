// 映像の仕上げ（実写の生体顕微鏡の映像に近づける）
//   浅いピント（主人公に合わせ、手前と奥はぼける）／強い光のにじみ／暖かく低いコントラストの色調／
//   周辺の減光／細かな粒子感。重さは端末の段階で切り替える。
import * as THREE from 'three/webgpu';
import { tsl } from './tsl';
import { dof } from 'three/examples/jsm/tsl/display/DepthOfFieldNode.js';
import { bloom } from 'three/examples/jsm/tsl/display/BloomNode.js';
import { gaussianBlur } from 'three/examples/jsm/tsl/display/GaussianBlurNode.js';
import { ao } from 'three/examples/jsm/tsl/display/GTAONode.js';
import { fxaa } from 'three/examples/jsm/tsl/display/FXAANode.js';
import { sharpen } from 'three/examples/jsm/tsl/display/SharpenNode.js';
const { pass, uniform, uv, vec2, vec3, vec4, float, mix, smoothstep, length, dot, fract, sin, time, screenUV, renderOutput, screenCoordinate } = tsl;

export type Tier = 'pc-high' | 'mobile-high' | 'compat' | 'mobile' | string;

export function createPost(renderer: THREE.WebGPURenderer, scene: THREE.Scene, camera: THREE.Camera, tier: Tier, opts: { ao?: boolean } = {}) {
  const pipe = new THREE.RenderPipeline(renderer);
  const sp = pass(scene, camera);
  const src = sp.getTextureNode('output');
  let col = src;
  // レンズの色のにじみ：画面の縁ほど、赤と青がわずかにずれる（本物のレンズの映像の癖）
  if (tier === 'pc-high' || tier === 'mobile-high') {
    const off = screenUV.sub(0.5), k = dot(off, off).mul(0.012);
    col = vec4(src.sample(screenUV.sub(off.mul(k))).r, src.g, src.sample(screenUV.add(off.mul(k))).b, 1);
  }
  // すき間の陰（GTAO）：細胞どうしが接する所、くぼみ、柱の根元が自然に暗くなる。高画質のみ
  let aoPass: { radius: { value: number }; resolutionScale: number; getTextureNode(): { r: unknown } } | null = null;
  if (opts.ao) {
    aoPass = (ao as unknown as (d: unknown, n: unknown, c: THREE.Camera) => typeof aoPass)(sp.getTextureNode('depth'), null, camera); aoPass!.radius.value = 3.2; aoPass!.resolutionScale = 0.5;
    col = col.mul(mix(float(1), gaussianBlur(aoPass!.getTextureNode() as never, 2, 3).r, float(0.8)));   // ざらつきが出ないよう、陰はぼかしてから掛ける
  }
  // 明瞭度（局所コントラスト）：大きくぼかした絵との差だけを強める。白っぽく平板な区域でも、ひだ・膜・管の立体感が出る。
  //   色は変えず、明るさの差だけに掛ける。強さは区域ごと（clarity）
  const clarity = uniform(0.3);
  //   探照灯の照り返しのような、ごく明るい点（HDR）のまわりが真っ黒な楕円に沈んでいた（嗅上皮の粘液の上。後処理を切ると消える）。
  //   ぼかす絵は明るさ 1.5 で頭打ちにし、暗くする量はその画素の明るさの 4 割までにする（ふつうの明るさの所はこれまでと同じ）
  { const lw = vec3(0.2126, 0.7152, 0.0722);
    const bl = gaussianBlur(vec4(col.rgb.min(vec3(1.5)), 1), null, 8, { resolutionScale: 0.25 });
    const l = dot(col.rgb, lw), d = l.min(1.5).sub(dot(bl.rgb, lw)).mul(clarity).max(l.mul(-0.4));
    col = vec4(col.rgb.add(d).max(0), 1); }
  const focus = uniform(5.5);
  const exposure = uniform(1);   // 露出のゆらぎ（顕微鏡のカメラが明るさを追いかける感じ）
  const useDof = tier === 'pc-high';
  const useBloom = tier === 'pc-high' || tier === 'mobile-high';
  if (useDof) col = dof(col, sp.getViewZNode(), focus, float(12), float(0.55));
  if (useBloom) col = col.add(bloom(col, 0.32, 0.7, 0.55));
  // 区域の回復の度合い（0＝病・1＝健康）と、一区切り回復したときの光の脈（1→0）
  const health = uniform(0), pulse = uniform(0), vig = uniform(0);
  // 色調：黒を暖かく持ち上げ、彩度とコントラストを少し下げる（顕微鏡の映像は、暗部も光に満ちている）
  const c = col.rgb.mul(exposure.add(pulse.mul(0.35)));
  const lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // 病のあいだは、色が抜けて少し青く冷たい。治るほど、本来の暖かい色が戻る（物語の手応えを、色でも見せる）
  let g = mix(vec3(lum, lum, lum), c, mix(float(0.72), float(1.06), health));
  g = g.mul(mix(vec3(0.93, 0.97, 1.04), vec3(1.03, 1.0, 0.96), health)).add(vec3(0.05, 0.035, 0.02).mul(pulse));
  // 黒は持ち上げすぎない（白っぽく眠い絵になる）。中間をわずかに締めて、明暗の幅を出す
  g = g.mul(g.mul(0.22).add(0.86)).add(vec3(0.006, 0.003, 0.002));
  // 周辺の減光（顕微鏡の視野のように、縁がやわらかく暗く暖かい）。病のあいだは視野がせまく、治るほど開ける
  const r = length(screenUV.sub(0.5).mul(vec2(1.25, 1)));
  g = g.mul(mix(float(1), float(0.62), smoothstep(mix(float(0.26), float(0.38), health), 0.85, r)));
  // 紹介カードで住人に寄っている間は、周りを少し暗くして目を引く
  g = g.mul(mix(float(1), float(0.7), smoothstep(0.25, 0.8, r).mul(vig)));
  // 細かな粒子感
  const n = fract(sin(dot(uv().add(fract(time.mul(0.37))), vec2(12.9898, 78.233))).mul(43758.5453));
  g = g.add(n.sub(0.5).mul(0.022));
  // 仕上げの順番：色の変換（トーンマップ・sRGB）→ 縁のギザギザを消す（FXAA）→ 輪郭をわずかに立てる（解像度を下げて描いたときのぼけを補う）
  //   → 8ビットの段差（暗い霧や周辺減光の縞）を消す、ごく小さなディザー
  pipe.outputColorTransform = false;
  let out = renderOutput(vec4(g, 1));
  out = fxaa(out);
  if (tier !== 'compat') out = sharpen(out, float(0.55));
  const dith = fract(sin(dot(screenCoordinate.xy, vec2(12.9898, 78.233))).mul(43758.5453)).add(fract(sin(dot(screenCoordinate.xy.add(17.3), vec2(39.346, 11.135))).mul(24634.6345))).sub(1).div(255);
  pipe.outputNode = vec4(out.rgb.add(dith), 1);
  return {
    pipe, focus, exposure, useDof, health, pulse, vig, clarity,
    render() { pipe.render(); },
  };
}
