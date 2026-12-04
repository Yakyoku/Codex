import { describe, it, expect } from 'vitest';
import { pickPair, sizeOf } from '../src/game/loadquiz';
describe('loadquiz', () => {
  it('every stage gives a pair at least 2x apart, both sides vary', () => {
    for (const st of ['eye', 'nose', 'lung', 'gut', 'vessel', 'heart', 'brain']) {
      const left = new Set<string>();
      for (let i = 0; i < 200; i++) {
        const p = pickPair(st)!; expect(p).not.toBeNull();
        const a = sizeOf(st, p[0])![0], b = sizeOf(st, p[1])![0];
        expect(Math.max(a, b) / Math.min(a, b)).toBeGreaterThanOrEqual(2);
        left.add(p[0]);
      }
      expect(left.size).toBeGreaterThan(1);
    }
  });
  it('every size has an English text without Japanese', () => {
    for (const st of ['eye', 'nose', 'lung', 'gut', 'vessel', 'heart', 'brain']) for (let i = 0; i < 50; i++) {
      const p = pickPair(st)!; for (const id of p) { const s = sizeOf(st, id)!; expect(s[2]).toBeTruthy(); expect(/[ぁ-んァ-ン一-龥]/.test(s[2])).toBe(false); }
    }
  });
});
