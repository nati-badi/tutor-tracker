import { describe, expect, it } from 'vitest';
import { classifySaveError } from './errorMessage';

describe('classifySaveError', () => {
  it('detects QuotaExceededError as storage_full', () => {
    const err = new Error('Storage quota exceeded');
    err.name = 'QuotaExceededError';
    expect(classifySaveError(err)).toBe('storage_full');
  });

  it('detects disk/storage full message as storage_full', () => {
    expect(classifySaveError(new Error('The disk full error occurred'))).toBe(
      'storage_full',
    );
  });

  it('detects SecurityError / permission errors as permission_denied', () => {
    const err = new Error('Blocked');
    err.name = 'SecurityError';
    expect(classifySaveError(err)).toBe('permission_denied');
    expect(classifySaveError(new Error('Storage denied in private mode'))).toBe(
      'permission_denied',
    );
  });

  it('falls back to storage_failed for unknown errors', () => {
    expect(classifySaveError(new Error('Transaction aborted'))).toBe(
      'storage_failed',
    );
    expect(classifySaveError(null)).toBe('storage_failed');
  });
});
