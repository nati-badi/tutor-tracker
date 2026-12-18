import { describe, expect, it } from 'vitest';
import {
  generateSalt,
  getPinLockoutSeconds,
  getRemainingLockoutSeconds,
  hashSecret,
  isValidPin,
  normalizeSecurityAnswer,
  shouldLockAfterBackground,
  verifySecret,
} from './security';

describe('security logic', () => {
  it('validates 4-digit PINs', () => {
    expect(isValidPin('1234')).toBe(true);
    expect(isValidPin('0000')).toBe(true);
    expect(isValidPin('123')).toBe(false);
    expect(isValidPin('12345')).toBe(false);
    expect(isValidPin('12ab')).toBe(false);
  });

  it('normalizes security answers ignoring case and extra spaces', () => {
    expect(normalizeSecurityAnswer('  Addis   Ababa  ')).toBe('addis ababa');
    expect(normalizeSecurityAnswer('SCHOOL')).toBe('school');
  });

  it('hashes and verifies secrets with PBKDF2 and random salt', async () => {
    const salt = generateSalt();
    const hash = await hashSecret('2580', salt);
    expect(hash).toHaveLength(64);
    expect(await verifySecret('2580', salt, hash)).toBe(true);
    expect(await verifySecret('0852', salt, hash)).toBe(false);
  });

  it('applies escalating lockout starting at 5 failed attempts', () => {
    expect(getPinLockoutSeconds(0)).toBe(0);
    expect(getPinLockoutSeconds(4)).toBe(0);
    expect(getPinLockoutSeconds(5)).toBe(30);
    expect(getPinLockoutSeconds(6)).toBe(60);
    expect(getPinLockoutSeconds(7)).toBe(120);
  });

  it('computes remaining lockout seconds from ISO timestamp', () => {
    const now = Date.parse('2026-12-18T10:00:00.000Z');
    const until = '2026-12-18T10:00:25.000Z';
    expect(getRemainingLockoutSeconds(until, now)).toBe(25);
    expect(getRemainingLockoutSeconds('2026-12-18T09:59:59.000Z', now)).toBe(0);
    expect(getRemainingLockoutSeconds(undefined, now)).toBe(0);
  });

  it('locks after 60 seconds in the background', () => {
    expect(shouldLockAfterBackground(null, 100_000)).toBe(false);
    expect(shouldLockAfterBackground(10_000, 69_999)).toBe(false);
    expect(shouldLockAfterBackground(10_000, 70_000)).toBe(true);
  });
});
