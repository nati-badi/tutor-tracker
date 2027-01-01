export interface BackStackEntry {
  id: number;
  onBack: () => void;
}

export interface HistoryLike {
  readonly state: unknown;
  pushState(data: unknown, unused: string, url?: string | URL | null): void;
  replaceState(data: unknown, unused: string, url?: string | URL | null): void;
  go(delta?: number): void;
}

export interface BackStackWindow {
  history: HistoryLike;
  addEventListener(type: 'popstate', listener: (event: PopStateEvent) => void): void;
  removeEventListener(
    type: 'popstate',
    listener: (event: PopStateEvent) => void,
  ): void;
}

const BACK_DEPTH_KEY = '__ttBackDepth';
const BACK_TOP_ID_KEY = '__ttBackTopId';

function readBackDepth(state: unknown): number {
  if (
    state != null &&
    typeof state === 'object' &&
    BACK_DEPTH_KEY in state &&
    typeof (state as Record<string, unknown>)[BACK_DEPTH_KEY] === 'number'
  ) {
    return (state as Record<string, number>)[BACK_DEPTH_KEY];
  }
  return 0;
}

function makeHistoryState(
  baseState: unknown,
  depth: number,
  topId: number | null,
): Record<string, unknown> {
  const base =
    baseState != null && typeof baseState === 'object'
      ? { ...(baseState as Record<string, unknown>) }
      : {};
  return {
    ...base,
    [BACK_DEPTH_KEY]: depth,
    [BACK_TOP_ID_KEY]: topId,
  };
}

export interface BackStackManager {
  push(onBack: () => void): number;
  remove(id: number): void;
  getDepth(): number;
  getPushedDepth(): number;
  reset(): void;
  destroy(): void;
}

/**
 * Single global LIFO overlay stack synchronized with `window.history` so Android
 * hardware Back, browser Back, and iOS edge-swipe Back close the top layer.
 *
 * Both overlay opens and closes are batched into a single `queueMicrotask` flush:
 * - When one overlay closes and another opens in the same render, the existing
 *   history slot is reused via `history.replaceState` (preventing `history.go(-1)`
 *   from racing and popping the newly opened view).
 * - When multiple overlays close together, they are popped in one `history.go(-N)`.
 * - When nothing is open (depth 0), no history entry is held so Back behaves normally.
 */
export function createBackStackManager(
  win: BackStackWindow | undefined = typeof window !== 'undefined'
    ? window
    : undefined,
): BackStackManager {
  let nextId = 1;
  let stack: BackStackEntry[] = [];
  let pushedDepth = 0;
  let syncScheduled = false;
  let dirtyTop = false;

  function flushSync() {
    syncScheduled = false;
    if (!win) return;

    const targetDepth = stack.length;
    const topId = targetDepth > 0 ? stack[targetDepth - 1].id : null;

    try {
      if (targetDepth > pushedDepth) {
        for (let depth = pushedDepth + 1; depth <= targetDepth; depth += 1) {
          const entryId = stack[depth - 1]?.id ?? null;
          win.history.pushState(
            makeHistoryState(win.history.state, depth, entryId),
            '',
          );
        }
        pushedDepth = targetDepth;
      } else if (targetDepth < pushedDepth) {
        const delta = targetDepth - pushedDepth;
        pushedDepth = targetDepth;
        win.history.go(delta);
      } else if (dirtyTop && targetDepth > 0) {
        // Same depth after a close + open swap in the same tick: reuse the history slot.
        win.history.replaceState(
          makeHistoryState(win.history.state, targetDepth, topId),
          '',
        );
      }
    } catch {
      // Ignore history navigation errors in restricted environments
    } finally {
      dirtyTop = false;
    }
  }

  function scheduleSync() {
    if (syncScheduled || !win) return;
    syncScheduled = true;
    queueMicrotask(flushSync);
  }

  function handlePopState(event: PopStateEvent) {
    if (stack.length === 0) {
      pushedDepth = 0;
      return;
    }

    const stateDepth = readBackDepth(event.state);
    if (stateDepth < stack.length) {
      const top = stack.pop();
      pushedDepth = Math.max(0, Math.min(pushedDepth - 1, stack.length));
      top?.onBack();
    }
  }

  if (win) {
    win.addEventListener('popstate', handlePopState);
  }

  return {
    push(onBack: () => void): number {
      const id = nextId++;
      stack.push({ id, onBack });
      dirtyTop = true;
      scheduleSync();
      return id;
    },

    remove(id: number): void {
      const index = stack.findIndex((entry) => entry.id === id);
      if (index === -1) return;
      stack.splice(index, 1);
      dirtyTop = true;
      scheduleSync();
    },

    getDepth(): number {
      return stack.length;
    },

    getPushedDepth(): number {
      return pushedDepth;
    },

    reset(): void {
      stack = [];
      pushedDepth = 0;
      syncScheduled = false;
      dirtyTop = false;
    },

    destroy(): void {
      if (win) {
        win.removeEventListener('popstate', handlePopState);
      }
      stack = [];
      pushedDepth = 0;
      syncScheduled = false;
      dirtyTop = false;
    },
  };
}

export const appBackStack = createBackStackManager();
