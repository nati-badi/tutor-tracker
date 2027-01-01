import { describe, expect, it } from 'vitest';
import { getDateSectionHeader, getWordSectionHeader } from './scrollIndex';

describe('section headers', () => {
  it('extracts Amharic Fidel, uppercase Latin, and # for digits', () => {
    expect(getWordSectionHeader('ሀሌ ሉያ')).toEqual({ key: 'ሀ', label: 'ሀ' });
    expect(getWordSectionHeader('student a')).toEqual({ key: 'S', label: 'S' });
    expect(getWordSectionHeader('123')).toEqual({ key: '#', label: '#' });
    expect(getWordSectionHeader('   ')).toEqual({ key: '#', label: '#' });
  });

  it('builds Ethiopian month and year date section headers', () => {
    const feb15 = getDateSectionHeader('2026-02-15', 'en');
    const feb10 = getDateSectionHeader('2026-02-10', 'en');
    const nov12 = getDateSectionHeader('2025-11-12', 'en');

    expect(feb15.key).toBe(feb10.key);
    expect(feb15.label).toContain('2018');
    expect(nov12.key).not.toBe(feb15.key);
  });
});
