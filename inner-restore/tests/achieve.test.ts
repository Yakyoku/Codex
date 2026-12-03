import { describe, it, expect } from 'vitest';
import { makeBadges, newBadges } from '../src/game/achieve';
const Z = [{ id: 'retina', stage: 'eye' }, { id: 'lens', stage: 'eye' }, { id: 'villi', stage: 'gut' }];
describe('実績', () => {
  const B = makeBadges(Z);
  it('はじめは何もない', () => { expect(B.filter((b) => b.test({ done: new Set(), known: new Set() }))).toHaveLength(0); });
  it('器官の区域をすべて治すと、その器官の実績', () => {
    const s = { done: new Set(['retina', 'lens']), known: new Set<string>() };
    const ids = B.filter((b) => b.test(s)).map((b) => b.id);
    expect(ids).toContain('first'); expect(ids).toContain('stage-eye'); expect(ids).not.toContain('body');
    expect(newBadges(B, s, new Set(['first'])).map((b) => b.id)).toEqual(['stage-eye']);
  });
  it('進み具合', () => { const b = B.find((x) => x.id === 'body')!; expect(b.progress!({ done: new Set(['villi']), known: new Set() })).toEqual([1, 3]); });
});
