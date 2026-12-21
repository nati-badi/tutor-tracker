export type SaveErrorKind =
  | 'storage_full'
  | 'permission_denied'
  | 'storage_failed';

/**
 * Classifies a storage/database save error so the UI can show a plain-language
 * explanation of what went wrong and how to fix it (never a bare "Something went wrong").
 */
export function classifySaveError(err: unknown): SaveErrorKind {
  if (err && typeof err === 'object') {
    const name = 'name' in err && typeof err.name === 'string' ? err.name : '';
    const message =
      'message' in err && typeof err.message === 'string' ? err.message : '';

    if (
      name === 'QuotaExceededError' ||
      /quota|storage full|disk full/i.test(message)
    ) {
      return 'storage_full';
    }

    if (
      name === 'SecurityError' ||
      name === 'NotAllowedError' ||
      /permission|blocked|private mode|denied/i.test(message)
    ) {
      return 'permission_denied';
    }
  }

  return 'storage_failed';
}
