import { toInternationalPhone } from './phone';

export function validateRequiredText(value: string): 'required' | null {
  return value.trim().length > 0 ? null : 'required';
}

export function validatePhoneInput(
  value: string,
  required: boolean,
): 'required' | 'invalid_phone' | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return required ? 'required' : null;
  }
  return toInternationalPhone(trimmed) ? null : 'invalid_phone';
}

export function validatePositiveBirr(
  value: string,
  required: boolean,
): 'required' | 'must_be_positive' | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return required ? 'required' : null;
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return 'must_be_positive';
  }
  return null;
}

export function validateHoursPerWeekInput(
  value: string,
): 'required' | 'invalid_hours' | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return 'required';
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0.5) {
    return 'invalid_hours';
  }
  return null;
}

export function validateBackupDaysInput(value: string): 'invalid_days' | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return 'invalid_days';
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0 || !Number.isInteger(parsed)) {
    return 'invalid_days';
  }
  return null;
}
