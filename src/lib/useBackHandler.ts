import { useEffect, useRef } from 'react';
import { appBackStack } from '@/logic/backStack';

/**
 * Registers a single LIFO history entry while `active` is true.
 * When the user presses Android/browser Back or iOS edge-swipe Back,
 * `onBack` is called instead of leaving the app.
 */
export function useBackButton(active: boolean, onBack: () => void): void {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    if (!active) return;
    let poppedByHistory = false;
    const id = appBackStack.push(() => {
      poppedByHistory = true;
      onBackRef.current();
    });
    return () => {
      if (!poppedByHistory) {
        appBackStack.remove(id);
      }
    };
  }, [active]);
}

/** Alias kept for existing callers */
export const useBackHandler = useBackButton;

/**
 * Maintains `depth` history entries (e.g. `stepIndex + 1` for a Stepper or
 * sub-screen depth). Each increase pushes a history entry; each Back press
 * pops one entry and calls `onBack`.
 */
export function useDepthBackHandler(depth: number, onBack: () => void): void {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;
  const idsRef = useRef<number[]>([]);

  useEffect(() => {
    const targetDepth = Math.max(0, Math.floor(depth));

    while (idsRef.current.length < targetDepth) {
      let entryId = 0;
      entryId = appBackStack.push(() => {
        const idx = idsRef.current.lastIndexOf(entryId);
        if (idx !== -1) {
          idsRef.current.splice(idx, 1);
        }
        onBackRef.current();
      });
      idsRef.current.push(entryId);
    }

    while (idsRef.current.length > targetDepth) {
      const removedId = idsRef.current.pop();
      if (removedId != null) {
        appBackStack.remove(removedId);
      }
    }
  }, [depth]);

  useEffect(() => {
    return () => {
      const remaining = idsRef.current.splice(0, idsRef.current.length);
      for (let i = remaining.length - 1; i >= 0; i -= 1) {
        appBackStack.remove(remaining[i]);
      }
    };
  }, []);
}
