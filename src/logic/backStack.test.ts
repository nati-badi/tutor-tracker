import { describe, expect, it, vi } from 'vitest';
import {
  createBackStackManager,
  type BackStackWindow,
} from './backStack';

function createFakeWindow(): {
  win: BackStackWindow;
  entries: unknown[];
  goCalls: number[];
  replaceCount: () => number;
  getIndex: () => number;
  pressBack: () => boolean;
} {
  const entries: unknown[] = [null];
  const goCalls: number[] = [];
  let replaces = 0;
  let index = 0;
  const listeners = new Set<(event: PopStateEvent) => void>();

  const win: BackStackWindow = {
    history: {
      get state() {
        return entries[index];
      },
      pushState(data: unknown) {
        entries.splice(index + 1);
        entries.push(data);
        index = entries.length - 1;
      },
      replaceState(data: unknown) {
        replaces += 1;
        entries[index] = data;
      },
      go(delta = 0) {
        goCalls.push(delta);
        const nextIndex = Math.max(0, Math.min(entries.length - 1, index + delta));
        if (nextIndex === index) return;
        index = nextIndex;
        const event = { state: entries[index] } as PopStateEvent;
        for (const listener of listeners) {
          listener(event);
        }
      },
    },
    addEventListener(_type, listener) {
      listeners.add(listener);
    },
    removeEventListener(_type, listener) {
      listeners.delete(listener);
    },
  };

  return {
    win,
    entries,
    goCalls,
    replaceCount: () => replaces,
    getIndex: () => index,
    pressBack() {
      if (index === 0) {
        return false; // Left the app / navigated away
      }
      index -= 1;
      const event = { state: entries[index] } as PopStateEvent;
      for (const listener of listeners) {
        listener(event);
      }
      return true;
    },
  };
}

describe('backStack', () => {
  it('pushes a history entry on open and closes on Back without leaving the app', async () => {
    const fake = createFakeWindow();
    const manager = createBackStackManager(fake.win);
    const onBack = vi.fn();

    manager.push(onBack);
    await Promise.resolve();
    expect(fake.getIndex()).toBe(1);
    expect(manager.getDepth()).toBe(1);

    const stayedInApp = fake.pressBack();
    expect(stayedInApp).toBe(true);
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(manager.getDepth()).toBe(0);
    expect(fake.getIndex()).toBe(0);

    // With nothing open, Back leaves normally
    expect(fake.pressBack()).toBe(false);
    manager.destroy();
  });

  it('steps back one layer at a time for nested overlays or Stepper steps', async () => {
    const fake = createFakeWindow();
    const manager = createBackStackManager(fake.win);
    const step1Back = vi.fn();
    const step2Back = vi.fn();

    manager.push(step1Back);
    manager.push(step2Back);
    await Promise.resolve();
    expect(fake.getIndex()).toBe(2);

    expect(fake.pressBack()).toBe(true);
    expect(step2Back).toHaveBeenCalledTimes(1);
    expect(step1Back).not.toHaveBeenCalled();
    expect(fake.getIndex()).toBe(1);

    expect(fake.pressBack()).toBe(true);
    expect(step1Back).toHaveBeenCalledTimes(1);
    expect(fake.getIndex()).toBe(0);
    manager.destroy();
  });

  it('cleans up history without firing onBack when closed via UI button', async () => {
    const fake = createFakeWindow();
    const manager = createBackStackManager(fake.win);
    const onBack = vi.fn();

    const id = manager.push(onBack);
    await Promise.resolve();
    expect(fake.getIndex()).toBe(1);

    manager.remove(id);
    await Promise.resolve();

    expect(fake.getIndex()).toBe(0);
    expect(onBack).not.toHaveBeenCalled();
    expect(manager.getDepth()).toBe(0);
    manager.destroy();
  });

  it('reuses history slot via replaceState when one layer closes and another opens in the same tick (either order)', async () => {
    const fake = createFakeWindow();
    const manager = createBackStackManager(fake.win);
    const sheetBack = vi.fn();
    const modalBack = vi.fn();
    const detailBack = vi.fn();

    const sheetId = manager.push(sheetBack);
    await Promise.resolve();
    expect(fake.getIndex()).toBe(1);

    // Order A: close then open in same tick
    manager.remove(sheetId);
    const modalId = manager.push(modalBack);
    await Promise.resolve();

    expect(fake.getIndex()).toBe(1);
    expect(fake.goCalls).toEqual([]);
    expect(fake.replaceCount()).toBe(1);
    expect(manager.getDepth()).toBe(1);

    // Order B: open then close in same tick (child effect mounts before parent cleanup)
    manager.push(detailBack);
    manager.remove(modalId);
    await Promise.resolve();

    expect(fake.getIndex()).toBe(1);
    expect(fake.goCalls).toEqual([]);
    expect(fake.replaceCount()).toBe(2);
    expect(manager.getDepth()).toBe(1);
    expect(sheetBack).not.toHaveBeenCalled();
    expect(modalBack).not.toHaveBeenCalled();

    expect(fake.pressBack()).toBe(true);
    expect(detailBack).toHaveBeenCalledTimes(1);
    expect(fake.getIndex()).toBe(0);
    manager.destroy();
  });

  it('pops multiple closing overlays in a single history.go(-N) call', async () => {
    const fake = createFakeWindow();
    const manager = createBackStackManager(fake.win);

    const id1 = manager.push(vi.fn());
    const id2 = manager.push(vi.fn());
    const id3 = manager.push(vi.fn());
    await Promise.resolve();
    expect(fake.getIndex()).toBe(3);

    manager.remove(id3);
    manager.remove(id2);
    manager.remove(id1);
    await Promise.resolve();

    expect(fake.goCalls).toEqual([-3]);
    expect(fake.getIndex()).toBe(0);
    expect(manager.getDepth()).toBe(0);
    manager.destroy();
  });
});
