import { describe, expect, it, vi } from 'vitest';
import { ensurePersistentStorage } from './storage';

describe('ensurePersistentStorage', () => {
  it('returns "unsupported" when navigator.storage is missing or lacks persist()', async () => {
    expect(await ensurePersistentStorage(null)).toBe('unsupported');
    expect(await ensurePersistentStorage({})).toBe('unsupported');
  });

  it('returns "protected" without calling persist() when already persisted', async () => {
    const persisted = vi.fn().mockResolvedValue(true);
    const persist = vi.fn().mockResolvedValue(true);

    const status = await ensurePersistentStorage({ persisted, persist });

    expect(status).toBe('protected');
    expect(persisted).toHaveBeenCalledTimes(1);
    expect(persist).not.toHaveBeenCalled();
  });

  it('calls persist() when not yet persisted and returns "protected" when granted', async () => {
    const persisted = vi.fn().mockResolvedValue(false);
    const persist = vi.fn().mockResolvedValue(true);

    const status = await ensurePersistentStorage({ persisted, persist });

    expect(status).toBe('protected');
    expect(persisted).toHaveBeenCalledTimes(1);
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it('calls persist() and returns "not_protected" when denied or when persist() throws', async () => {
    const persisted = vi.fn().mockResolvedValue(false);
    const persistDenied = vi.fn().mockResolvedValue(false);

    expect(
      await ensurePersistentStorage({ persisted, persist: persistDenied }),
    ).toBe('not_protected');
    expect(persistDenied).toHaveBeenCalledTimes(1);

    const persistError = vi.fn().mockRejectedValue(new Error('denied'));
    expect(
      await ensurePersistentStorage({
        persisted: vi.fn().mockResolvedValue(false),
        persist: persistError,
      }),
    ).toBe('not_protected');
  });
});
