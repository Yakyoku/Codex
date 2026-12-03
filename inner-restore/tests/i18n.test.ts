import { describe, it, expect } from 'vitest';
import { detectLang, translate, setDict } from '../src/core/i18n';
import EN from '../src/data/en.json';
setDict(EN as never);
describe('i18n', () => {
  it('detects language', () => {
    expect(detectLang(null, 'ja-JP')).toBe('ja');
    expect(detectLang(null, 'en-US')).toBe('ja');
    expect(detectLang('ja', 'en-US')).toBe('ja');
    expect(detectLang('en', 'ja')).toBe('en');
  });
  it('translates exact text and keeps spaces', () => { expect(translate('  閉じる ')).toBe('  Close '); });
  it('translates patterns with nested parts', () => {
    expect(translate('実際の体では 0.05秒')).toBe('0.05 s in the real body');
    expect(translate('走る：いまは 左Shift。押して変える')).toBe('Run: now Left Shift. Press to change');
    expect(translate('目の区域を すべて治す（1 / 3）')).toBe('Heal every Eye zone (1 / 3)');
  });
  it('leaves unknown text as is', () => { expect(translate('まだ訳のない文')).toBe('まだ訳のない文'); });
});
