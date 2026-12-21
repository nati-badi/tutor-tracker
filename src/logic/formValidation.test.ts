import { describe, expect, it } from 'vitest';
import {
  validateBackupDaysInput,
  validateHoursPerWeekInput,
  validatePhoneInput,
  validatePositiveBirr,
  validateRequiredText,
} from './formValidation';

describe('formValidation', () => {
  it('validates required text', () => {
    expect(validateRequiredText('')).toBe('required');
    expect(validateRequiredText('   ')).toBe('required');
    expect(validateRequiredText('Student A')).toBeNull();
  });

  it('validates Ethiopian phone numbers (09, 07, +251) for required and optional fields', () => {
    expect(validatePhoneInput('', true)).toBe('required');
    expect(validatePhoneInput('', false)).toBeNull();
    expect(validatePhoneInput('0911000001', true)).toBeNull();
    expect(validatePhoneInput('0711000001', true)).toBeNull();
    expect(validatePhoneInput('+251911000001', true)).toBeNull();
    expect(validatePhoneInput('12345', true)).toBe('invalid_phone');
    expect(validatePhoneInput('12345', false)).toBe('invalid_phone');
  });

  it('validates positive Birr amounts', () => {
    expect(validatePositiveBirr('', true)).toBe('required');
    expect(validatePositiveBirr('', false)).toBeNull();
    expect(validatePositiveBirr('0', true)).toBe('must_be_positive');
    expect(validatePositiveBirr('-50', false)).toBe('must_be_positive');
    expect(validatePositiveBirr('4000', true)).toBeNull();
    expect(validatePositiveBirr('475.5', true)).toBeNull();
  });

  it('validates hours per week', () => {
    expect(validateHoursPerWeekInput('')).toBe('required');
    expect(validateHoursPerWeekInput('0')).toBe('invalid_hours');
    expect(validateHoursPerWeekInput('0.2')).toBe('invalid_hours');
    expect(validateHoursPerWeekInput('3')).toBeNull();
    expect(validateHoursPerWeekInput('2.5')).toBeNull();
  });

  it('validates backup reminder days', () => {
    expect(validateBackupDaysInput('')).toBe('invalid_days');
    expect(validateBackupDaysInput('-1')).toBe('invalid_days');
    expect(validateBackupDaysInput('2.5')).toBe('invalid_days');
    expect(validateBackupDaysInput('0')).toBeNull();
    expect(validateBackupDaysInput('7')).toBeNull();
  });
});
