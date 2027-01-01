export type HapticPattern = 'light' | 'medium' | 'success';

const PATTERNS: Record<HapticPattern, number | number[]> = {
  light: 6,
  medium: 12,
  success: [8, 35, 12],
};

function canVibrate(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return false;
  }
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return false;
  }
  return true;
}

export function haptic(pattern: HapticPattern = 'light'): void {
  if (!canVibrate()) return;
  try {
    navigator.vibrate(PATTERNS[pattern]);
  } catch {
    // Ignore vibration errors in restricted contexts
  }
}

export function hapticSelection(): void {
  haptic('light');
}

export function hapticLight(): void {
  haptic('light');
}

export function hapticMedium(): void {
  haptic('medium');
}

export function hapticSuccess(): void {
  haptic('success');
}
