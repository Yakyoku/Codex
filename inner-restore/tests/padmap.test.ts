import { describe, it, expect } from 'vitest';
import { loadPad, assignPad, PAD_ACTS, padLabels } from '../src/core/keymap';
describe('pad map', () => {
  it('loads defaults and ignores bad data', () => {
    expect(loadPad(null).fire).toEqual([7, 5]);
    expect(loadPad('{"fire":["x"],"scan":[4]}').fire).toEqual([7, 5]);
    expect(loadPad('{"scan":[4]}').scan).toEqual([4]);
    expect(loadPad('not json').pause).toEqual([9]);
  });
  it('assigns and swaps so every action keeps a button', () => {
    const p = loadPad(null);
    expect(assignPad(p, 'fire', 0)).toBe('up');
    expect(p.fire).toEqual([0]); expect(p.up).toEqual([7, 5]);
    expect(assignPad(p, 'scan', 2)).toBe(null); expect(p.scan).toEqual([2]);
    expect(assignPad(p, 'pause', 7)).toBe('up'); expect(p.up).toEqual([5]); expect(p.pause).toEqual([7]);
    for (const a of PAD_ACTS) expect(p[a].length).toBeGreaterThan(0);
    const all = PAD_ACTS.flatMap((a) => p[a]); expect(new Set(all).size).toBe(all.length);
    expect(padLabels([7, 5])).toBe('RT／RB');
  });
});
