import { describe, it, expect } from 'vitest';
import { loadKeys, assign, keyLabel, DEFAULT_KEYS } from '../src/core/keymap';
describe('キーの割り当て', () => {
  it('壊れた保存や使えないキーは初期値に戻す', () => {
    expect(loadKeys('{oops')).toEqual(DEFAULT_KEYS);
    expect(loadKeys(JSON.stringify({ fire: 'Escape', scan: 'KeyG' })).fire).toBe('KeyF');
    expect(loadKeys(JSON.stringify({ scan: 'KeyG' })).scan).toBe('KeyG');
  });
  it('同じキーを選ぶと入れ替える', () => {
    const k = { ...DEFAULT_KEYS }; expect(assign(k, 'fire', 'KeyQ')).toBe('scan');
    expect(k.fire).toBe('KeyQ'); expect(k.scan).toBe('KeyF');
    expect(new Set(Object.values(k)).size).toBe(Object.values(k).length);
  });
  it('キーの名前', () => { expect(keyLabel('KeyW')).toBe('W'); expect(keyLabel('Space')).toBe('スペース'); expect(keyLabel('Digit3')).toBe('3'); });
});
