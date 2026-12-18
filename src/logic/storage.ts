export type StorageProtectionStatus =
  | 'protected'
  | 'not_protected'
  | 'unsupported';

export interface StorageManagerLike {
  persisted?: () => Promise<boolean>;
  persist?: () => Promise<boolean>;
}

/**
 * Checks whether persistent storage is already granted, and if not, requests it.
 * - If storage or persist() is unavailable: returns 'unsupported'.
 * - If persisted() is available and already returns true: returns 'protected'
 *   without calling persist() again.
 * - Otherwise calls persist(): returns 'protected' when granted, else 'not_protected'.
 */
export async function ensurePersistentStorage(
  storage?: StorageManagerLike | null,
): Promise<StorageProtectionStatus> {
  const manager =
    storage !== undefined
      ? storage
      : typeof navigator !== 'undefined'
        ? navigator.storage
        : undefined;

  if (!manager || typeof manager.persist !== 'function') {
    return 'unsupported';
  }

  try {
    if (typeof manager.persisted === 'function') {
      const alreadyPersisted = await manager.persisted();
      if (alreadyPersisted) {
        return 'protected';
      }
    }

    const granted = await manager.persist();
    return granted ? 'protected' : 'not_protected';
  } catch {
    return 'not_protected';
  }
}
