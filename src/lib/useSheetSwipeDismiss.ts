import { useEffect, useRef, type RefObject } from 'react';
import { haptic } from './haptics';

const INTERACTIVE_SELECTOR =
  '[role="slider"], input, textarea, select, [contenteditable=""], [contenteditable="true"], .drag-handle';

const DISMISS_DISTANCE_PX = 88;
const DISMISS_VELOCITY_PX_MS = 0.42;
const DISMISS_ANIMATION_MS = 280;
const SNAP_BACK_MS = 240;
const DRAG_DEADZONE_PX = 6;

function isReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function hasScrolledAncestor(target: EventTarget | null, boundary: HTMLElement): boolean {
  let el = target instanceof HTMLElement ? target : null;
  while (el && el !== boundary) {
    if (el.scrollTop > 0) {
      return true;
    }
    el = el.parentElement;
  }
  return boundary.scrollTop > 0;
}

function applyRubberBand(dy: number): number {
  if (dy >= 0) return dy;
  return -Math.min(24, Math.pow(Math.abs(dy), 0.62));
}

export interface UseSheetSwipeDismissOptions {
  sheetRef: RefObject<HTMLDivElement | null>;
  backdropRef?: RefObject<HTMLDivElement | null>;
  onDismiss: (() => void) | null;
  enabled?: boolean;
}

/**
 * Native bottom-sheet swipe-to-dismiss physics:
 * - Native `{ passive: false }` `touchmove` listener so inner scrolling works
 *   normally while pulling down from `scrollTop === 0` or the grabber drags the sheet.
 * - Excludes interactive controls and scrolled ancestors.
 * - Rubber-band resistance when pulling upward.
 * - Proportional backdrop dimming during drag.
 * - Dismisses on distance (>= 88px) OR flick velocity (>= 0.42 px/ms),
 *   animates out (~280ms) before unmounting, and suppresses click-through.
 */
export function useSheetSwipeDismiss({
  sheetRef,
  backdropRef,
  onDismiss,
  enabled = true,
}: UseSheetSwipeDismissOptions): {
  onClickCapture: (e: React.MouseEvent) => void;
} {
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;
  const suppressClickUntilRef = useRef(0);

  useEffect(() => {
    const sheet = sheetRef.current;
    if (!enabled || !sheet) return;

    let tracking = false;
    let dragging = false;
    let fromGrabber = false;
    let startX = 0;
    let startY = 0;
    let lastY = 0;
    let lastTime = 0;
    let velocity = 0;
    let dismissTimer: number | null = null;
    let snapTimer: number | null = null;

    function resetStyles() {
      if (!sheet) return;
      sheet.style.transform = '';
      sheet.style.transition = '';
      sheet.style.willChange = '';
      const backdrop = backdropRef?.current;
      if (backdrop) {
        backdrop.style.opacity = '';
        backdrop.style.transition = '';
      }
    }

    function updateBackdropDimming(dy: number) {
      const backdrop = backdropRef?.current;
      if (!backdrop || !sheet) return;
      const height = Math.max(260, sheet.offsetHeight || 400);
      const progress = Math.max(0, Math.min(1, dy / height));
      backdrop.style.transition = 'none';
      backdrop.style.opacity = String(Math.max(0, 1 - progress * 0.9));
    }

    function handleTouchStart(e: TouchEvent) {
      if (!sheet || e.touches.length !== 1) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;

      fromGrabber = Boolean(target.closest('[data-sheet-grabber="true"]'));
      if (!fromGrabber) {
        if (target.closest(INTERACTIVE_SELECTOR)) return;
        if (hasScrolledAncestor(target, sheet)) return;
      }

      const touch = e.touches[0];
      tracking = true;
      dragging = false;
      startX = touch.clientX;
      startY = touch.clientY;
      lastY = touch.clientY;
      lastTime = performance.now();
      velocity = 0;
    }

    function handleTouchMove(e: TouchEvent) {
      if (!tracking || !sheet || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;

      if (!dragging) {
        if (Math.abs(dy) < DRAG_DEADZONE_PX && Math.abs(dx) < DRAG_DEADZONE_PX) {
          return;
        }
        // Horizontal gesture or upward scroll inside content -> release to browser
        if (!fromGrabber && (Math.abs(dx) > Math.abs(dy) || dy < 0)) {
          tracking = false;
          return;
        }
        if (!fromGrabber && hasScrolledAncestor(e.target, sheet)) {
          tracking = false;
          return;
        }
        dragging = true;
        sheet.style.transition = 'none';
        sheet.style.willChange = 'transform';
      }

      if (e.cancelable) {
        e.preventDefault();
      }

      const now = performance.now();
      const dt = Math.max(1, now - lastTime);
      velocity = (touch.clientY - lastY) / dt;
      lastY = touch.clientY;
      lastTime = now;

      const offsetY = applyRubberBand(dy);
      sheet.style.transform = `translate3d(0, ${offsetY}px, 0)`;
      if (dy > 0) {
        updateBackdropDimming(dy);
      }
    }

    function handleTouchEnd(cancelled: boolean) {
      if (!tracking) return;
      const wasDragging = dragging;
      tracking = false;
      dragging = false;

      if (!wasDragging || !sheet) return;

      suppressClickUntilRef.current = performance.now() + 360;

      const totalDy = Math.max(0, lastY - startY);
      const shouldDismiss =
        !cancelled &&
        Boolean(onDismissRef.current) &&
        (totalDy >= DISMISS_DISTANCE_PX ||
          (totalDy > 20 && velocity >= DISMISS_VELOCITY_PX_MS));

      const reduced = isReducedMotion();
      const backdrop = backdropRef?.current;

      if (shouldDismiss) {
        haptic('light');
        if (reduced) {
          resetStyles();
          onDismissRef.current?.();
          return;
        }
        sheet.style.transition = `transform ${DISMISS_ANIMATION_MS}ms cubic-bezier(0.32, 0.72, 0, 1)`;
        sheet.style.transform = 'translate3d(0, 100%, 0)';
        if (backdrop) {
          backdrop.style.transition = `opacity ${DISMISS_ANIMATION_MS}ms ease-out`;
          backdrop.style.opacity = '0';
        }
        dismissTimer = window.setTimeout(() => {
          resetStyles();
          onDismissRef.current?.();
        }, DISMISS_ANIMATION_MS);
      } else {
        if (reduced) {
          resetStyles();
          return;
        }
        sheet.style.transition = `transform ${SNAP_BACK_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;
        sheet.style.transform = '';
        if (backdrop) {
          backdrop.style.transition = `opacity ${SNAP_BACK_MS}ms ease-out`;
          backdrop.style.opacity = '';
        }
        snapTimer = window.setTimeout(() => {
          resetStyles();
        }, SNAP_BACK_MS);
      }
    }

    function onTouchEnd() {
      handleTouchEnd(false);
    }
    function onTouchCancel() {
      handleTouchEnd(true);
    }

    sheet.addEventListener('touchstart', handleTouchStart, { passive: true });
    sheet.addEventListener('touchmove', handleTouchMove, { passive: false });
    sheet.addEventListener('touchend', onTouchEnd, { passive: true });
    sheet.addEventListener('touchcancel', onTouchCancel, { passive: true });

    return () => {
      if (dismissTimer != null) window.clearTimeout(dismissTimer);
      if (snapTimer != null) window.clearTimeout(snapTimer);
      sheet.removeEventListener('touchstart', handleTouchStart);
      sheet.removeEventListener('touchmove', handleTouchMove);
      sheet.removeEventListener('touchend', onTouchEnd);
      sheet.removeEventListener('touchcancel', onTouchCancel);
      resetStyles();
    };
  }, [enabled, sheetRef, backdropRef]);

  function onClickCapture(e: React.MouseEvent) {
    if (performance.now() < suppressClickUntilRef.current) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  return { onClickCapture };
}
