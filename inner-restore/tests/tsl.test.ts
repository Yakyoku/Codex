import { describe, it, expect } from 'vitest';
import { tsl } from '../src/core/tsl';
// @ts-expect-error 型のない .mjs
import { usedTslNames } from '../scripts/tsl-names.mjs';
describe('tsl', () => {
  it('src で使う TSL の名前は、すべて src/core/tsl.ts で読み込んである', () => {
    const missing = (usedTslNames() as string[]).filter((n) => tsl[n] === undefined);
    expect(missing).toEqual([]);
  });
});
