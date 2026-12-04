// TSL（Three.js のノード式シェーダー）の型定義は厳しすぎて式の合成に向かないため、
// シェーダー記述の中だけ型を緩めて使う。
// 使う名前だけを読み込む（読み込み 第2ラウンド㉝）。以前は `import * as` で全部をまとめて持ち出していたため、使わない
// 約1000個のノードの部品までプログラムに残っていた。名前を足したら、ここにも足す（tests/tsl.test.ts が漏れを見つける。
// 一覧は node scripts/tsl-names.mjs で出せる）
/* eslint-disable @typescript-eslint/no-explicit-any */
import { Fn, PI, abs, atan, attribute, bumpMap, cameraFar, cameraNear, cameraPosition, color, cos, dot, exp, float, floor, fract, instancedDynamicBufferAttribute, length, max, min, mix, mx_fractal_noise_float, mx_worley_noise_float, normalLocal, normalView, normalize, pass, pointUV, positionLocal, positionView, positionViewDirection, positionWorld, pow, renderOutput, saturate, screenCoordinate, screenUV, sin, smoothstep, step, texture, time, transformNormalToView, uniform, uv, vec2, vec3, vec4, vertexColor, viewZToPerspectiveDepth } from 'three/tsl';
export const tsl: any = { Fn, PI, abs, atan, attribute, bumpMap, cameraFar, cameraNear, cameraPosition, color, cos, dot, exp, float, floor, fract, instancedDynamicBufferAttribute, length, max, min, mix, mx_fractal_noise_float, mx_worley_noise_float, normalLocal, normalView, normalize, pass, pointUV, positionLocal, positionView, positionViewDirection, positionWorld, pow, renderOutput, saturate, screenCoordinate, screenUV, sin, smoothstep, step, texture, time, transformNormalToView, uniform, uv, vec2, vec3, vec4, vertexColor, viewZToPerspectiveDepth };
export type N = any;
