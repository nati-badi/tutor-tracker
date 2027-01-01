import type { ThemeMode } from '../db/types';

export type ResolvedTheme =
  | 'light'
  | 'dark'
  | 'sage'
  | 'indigo';

export const THEME_MODES: readonly ThemeMode[] = [
  'auto',
  'light',
  'dark',
  'sage',
  'indigo',
] as const;

const DARK_THEMES: ReadonlySet<ResolvedTheme> = new Set([
  'dark',
  'indigo',
]);

const THEME_META_COLORS: Record<ResolvedTheme, string> = {
  light: '#F2F5F4',
  dark: '#0E1416',
  sage: '#F3F6F1',
  indigo: '#10111A',
};

const LEGACY_THEME_MAP: Record<string, ThemeMode> = {
  'warm-gold': 'dark',
  midnight: 'indigo',
  'soft-rose': 'sage',
};

export function isValidThemeMode(value: unknown): value is ThemeMode {
  return (
    typeof value === 'string' &&
    (THEME_MODES as readonly string[]).includes(value)
  );
}

export function resolveTheme(
  mode: ThemeMode | string | undefined,
  systemPrefersDark: boolean,
): ResolvedTheme {
  const mapped =
    typeof mode === 'string' && mode in LEGACY_THEME_MAP
      ? LEGACY_THEME_MAP[mode]
      : mode;
  const safeMode: ThemeMode = isValidThemeMode(mapped) ? mapped : 'auto';
  if (safeMode === 'auto') {
    return systemPrefersDark ? 'dark' : 'light';
  }
  return safeMode;
}

export function isDarkResolvedTheme(resolved: ResolvedTheme): boolean {
  return DARK_THEMES.has(resolved);
}

export function getThemeMetaColor(resolved: ResolvedTheme): string {
  return THEME_META_COLORS[resolved];
}
