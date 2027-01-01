import { describe, expect, it } from 'vitest';
import {
  THEME_MODES,
  getThemeMetaColor,
  isDarkResolvedTheme,
  isValidThemeMode,
  resolveTheme,
} from './theme';

describe('theme logic', () => {
  it('resolves auto mode using system preference', () => {
    expect(resolveTheme('auto', false)).toBe('light');
    expect(resolveTheme('auto', true)).toBe('dark');
    expect(resolveTheme(undefined, true)).toBe('dark');
  });

  it('resolves explicit and curated themes directly', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('sage', false)).toBe('sage');
    expect(resolveTheme('indigo', false)).toBe('indigo');
  });

  it('maps legacy theme names gracefully', () => {
    expect(resolveTheme('warm-gold', false)).toBe('dark');
    expect(resolveTheme('midnight', false)).toBe('indigo');
    expect(resolveTheme('soft-rose', true)).toBe('sage');
  });

  it('identifies dark resolved themes accurately', () => {
    expect(isDarkResolvedTheme('light')).toBe(false);
    expect(isDarkResolvedTheme('sage')).toBe(false);
    expect(isDarkResolvedTheme('dark')).toBe(true);
    expect(isDarkResolvedTheme('indigo')).toBe(true);
  });

  it('validates theme modes and returns non-empty meta theme colors', () => {
    for (const mode of THEME_MODES) {
      expect(isValidThemeMode(mode)).toBe(true);
    }
    expect(isValidThemeMode('neon-purple')).toBe(false);
    expect(getThemeMetaColor('sage')).toMatch(/^#[0-9A-Fa-f]{6}$/);
    expect(getThemeMetaColor('indigo')).toMatch(/^#[0-9A-Fa-f]{6}$/);
  });
});
