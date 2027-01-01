import { useEffect, useRef, useState } from 'react';
import { haptic } from './haptics';

const IGNORED_SELECTOR =
  '[role="dialog"], [role="slider"], input, textarea, select, [contenteditable=""], [contenteditable="true"]';

const PULL_THRESHOLD_PX = 56;
const MAX_PULL_PX = 96;
const DAMPING = 0.45;
const MIN_SPINNER_MS = 420;
const AXIS_LOCK_RATIO = 1.4;
const DEADZONE_PX = 8;

function hasScrolledAncestor(target: EventTarget | null): boolean {
  if (typeof window !== 'undefined' && window.scrollY > 0) {
    return true;
  }
  let el = target instanceof HTMLElement ? target : null;
  while (el && el !== document.body && el !== document.documentElement) {
    if (el.scrollTop > 0) {
      return true;
    }
    el = el.parentElement;
  }
  return false;
}

export interface PullToRefreshState {
  pullDistance: number;
  refreshing: boolean;
  thresholdReached: boolean;
}

/**
 * Native pull-to-refresh gesture:
 * - Ignores touches starting inside modals, sliders, inputs, or scrolled containers.
 * - Axis-locks downward pulls (`dy > Math.abs(dx) * 1.4`).
 * - Dampens pull distance (`dy * 0.45`).
 * - Triggers `haptic('medium')` exactly when crossing the threshold.
 * - Enforces a minimum spinner duration (~420ms) and finishes with `haptic('success')`.
 */
export function usePullToRefresh(
  onRefresh: () => Promise<void> | void,
  enabled = true,
): PullToRefreshState {
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [thresholdReached, setThresholdReached] = useState(false);

  const refreshingRef = useRef(false);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    let tracking = false;
    let lockedY = false;
    let crossedThreshold = false;
    let startX = 0;
    let startY = 0;
    let currentDamped = 0;

    function handleTouchStart(e: TouchEvent) {
      if (refreshingRef.current || e.touches.length !== 1) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest(IGNORED_SELECTOR)) return;
      if (hasScrolledAncestor(target)) return;

      const touch = e.touches[0];
      tracking = true;
      lockedY = false;
      crossedThreshold = false;
      startX = touch.clientX;
      startY = touch.clientY;
      currentDamped = 0;
    }

    function handleTouchMove(e: TouchEvent) {
      if (!tracking || refreshingRef.current || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;

      if (!lockedY) {
        if (Math.abs(dx) < DEADZONE_PX && Math.abs(dy) < DEADZONE_PX) return;
        if (dy > 0 && dy > Math.abs(dx) * AXIS_LOCK_RATIO && !hasScrolledAncestor(e.target)) {
          lockedY = true;
        } else {
          tracking = false;
          return;
        }
      }

      if (dy <= 0) {
        currentDamped = 0;
        setPullDistance(0);
        setThresholdReached(false);
        return;
      }

      if (e.cancelable) {
        e.preventDefault();
      }

      const damped = Math.min(MAX_PULL_PX, dy * DAMPING);
      currentDamped = damped;
      setPullDistance(damped);

      const nowCrossed = damped >= PULL_THRESHOLD_PX;
      if (nowCrossed && !crossedThreshold) {
        crossedThreshold = true;
        setThresholdReached(true);
        haptic('medium');
      } else if (!nowCrossed && crossedThreshold) {
        crossedThreshold = false;
        setThresholdReached(false);
      }
    }

    async function handleTouchEnd() {
      if (!tracking) return;
      const shouldRefresh = lockedY && currentDamped >= PULL_THRESHOLD_PX;
      tracking = false;
      lockedY = false;
      crossedThreshold = false;

      if (!shouldRefresh) {
        setPullDistance(0);
        setThresholdReached(false);
        return;
      }

      refreshingRef.current = true;
      setRefreshing(true);
      setPullDistance(PULL_THRESHOLD_PX);
      const startedAt = performance.now();

      try {
        await onRefreshRef.current();
      } finally {
        const elapsed = performance.now() - startedAt;
        const remaining = Math.max(0, MIN_SPINNER_MS - elapsed);
        if (remaining > 0) {
          await new Promise((resolve) => window.setTimeout(resolve, remaining));
        }
        haptic('success');
        refreshingRef.current = false;
        setRefreshing(false);
        setPullDistance(0);
        setThresholdReached(false);
      }
    }

    function handleTouchCancel() {
      tracking = false;
      lockedY = false;
      crossedThreshold = false;
      currentDamped = 0;
      if (!refreshingRef.current) {
        setPullDistance(0);
        setThresholdReached(false);
      }
    }

    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('touchcancel', handleTouchCancel, { passive: true });

    return () => {
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchcancel', handleTouchCancel);
    };
  }, [enabled]);

  return { pullDistance, refreshing, thresholdReached };
}
