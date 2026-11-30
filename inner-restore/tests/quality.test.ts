// 2026-11-30 の品質の見直しで足した、純粋な計算の確かめ（保存の修復・スティックの曲線）
import { describe, it, expect } from 'vitest';
import { normalizeSave } from '../src/core/save';
import { lookCurve, stickCurve } from '../src/core/input';

describe('保存の修復', () => {
  const zones = new Set(['retina', 'lens', 'villi']);
  it('壊れた値・知らない区域・重複を取り除く', () => {
    const s = normalizeSave({ zone: 'nowhere', done: ['retina', 'retina', 3, 'xx', 'lens'], arrived: 'yes', known: ['rbc', 1, 'rbc'] }, zones)!;
    expect(s.zone).toBeUndefined(); expect(s.done).toEqual(['retina', 'lens']); expect(s.arrived).toBeUndefined(); expect(s.known).toEqual(['rbc']); expect(s.v).toBe(2);
  });
  it('形がちがうものは読めないとみなす', () => { expect(normalizeSave(null)).toBeNull(); expect(normalizeSave([1, 2])).toBeNull(); expect(normalizeSave('x')).toBeNull(); });
  it('正しい保存はそのまま残る', () => { expect(normalizeSave({ zone: 'villi', done: ['retina'], arrived: true }, zones)).toEqual({ v: 2, zone: 'villi', done: ['retina'], arrived: true }); });
});
describe('スティックの曲線', () => {
  it('視点：0 と端は変わらず、途中は小さめ（細かく狙える）', () => { expect(lookCurve(0)).toBe(0); expect(lookCurve(1)).toBeCloseTo(1); expect(lookCurve(-1)).toBeCloseTo(-1); expect(lookCurve(0.3)).toBeLessThan(0.3); });
  it('移動：向きは保ち、中心の近くは小さく、端まで倒すと 1', () => {
    const [x, y] = stickCurve(0.3, 0.4); expect(Math.hypot(x, y)).toBeCloseTo(Math.pow(0.5, 1.5)); expect(x / y).toBeCloseTo(0.75);
    const [a, b] = stickCurve(0, 1); expect(Math.hypot(a, b)).toBeCloseTo(1); expect(stickCurve(0, 0)).toEqual([0, 0]);
  });
});
