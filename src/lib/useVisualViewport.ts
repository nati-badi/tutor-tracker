import { useEffect } from 'react';

/**
 * Syncs mobile virtual keyboard height to `--keyboard-inset` on :root using
 * `window.visualViewport`, so full-screen editors and bottom sheets never have
 * inputs or action bars covered by the on-screen keyboard.
 */
export function useVisualViewport(): void {
  useEffect(() => {
    const vv = window.visualViewport;
    const root = document.documentElement;
    if (!vv) {
      root.style.setProperty('--keyboard-inset', '0px');
      return;
    }

    function update() {
      if (!vv) return;
      const keyboardHeight = Math.max(
        0,
        Math.round(window.innerHeight - vv.height - vv.offsetTop),
      );
      root.style.setProperty('--keyboard-inset', `${keyboardHeight}px`);
    }

    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
      root.style.setProperty('--keyboard-inset', '0px');
    };
  }, []);
}
