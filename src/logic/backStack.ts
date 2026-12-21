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

function makeHistoryState(baseState: unknown, depth: number): Record<string, unknown> {
  const base =
    baseState != null && typeof baseState === 'object'
      ? { ...(baseState as Record<string, unknown>) }
      : {};
  return {
    ...base,
    [BACK_DEPTH_KEY]: depth,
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
 * Manages a stack of open UI layers (sheets, expanded cards, stepper steps)
 * synchronized with `window.history` so Android's Back button closes the top
 * layer or steps back without leaving the app.
 *
 * When nothing is open (depth 0), no history entry is held so Back behaves normally.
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

  function schedulePopSync() {
    if (syncScheduled || !win) return;
    syncScheduled = true;
    queueMicrotask(() => {
      syncScheduled = false;
      if (stack.length < pushedDepth) {
        const delta = stack.length - pushedDepth;
        pushedDepth = stack.length;
        try {
          win.history.go(delta);
        } catch {
          // Ignore history navigation errors in restricted environments
        }
      }
    });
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

      if (win) {
        const targetDepth = stack.length;
        try {
          if (pushedDepth < targetDepth) {
            win.history.pushState(
              makeHistoryState(win.history.state, targetDepth),
              '',
            );
            pushedDepth = targetDepth;
          } else {
            win.history.replaceState(
              makeHistoryState(win.history.state, targetDepth),
              '',
            );
          }
        } catch {
          // Ignore history errors in restricted environments
        }
      }

      return id;
    },

    remove(id: number): void {
      const index = stack.findIndex((entry) => entry.id === id);
      if (index === -1) return;
      stack.splice(index, 1);
      if (stack.length < pushedDepth) {
        schedulePopSync();
      }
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
    },

    destroy(): void {
      if (win) {
        win.removeEventListener('popstate', handlePopState);
      }
      stack = [];
      pushedDepth = 0;
      syncScheduled = false;
    },
  };
}

export const appBackStack = createBackStackManager();
