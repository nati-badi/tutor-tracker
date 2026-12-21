import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LOCK_AFTER_MINUTES,
  generateSalt,
  getPinLockoutSeconds,
  getRemainingLockoutSeconds,
  hashSecret,
  isValidLockAfterMinutes,
  isValidPin,
  normalizeSecurityAnswer,
  parseLastActiveAt,
  shouldLockAfterBackground,
  shouldLockByInactivity,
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

  it('locks after 60 seconds in the background when explicit timeout is passed', () => {
    expect(shouldLockAfterBackground(null, 100_000, 60_000)).toBe(false);
    expect(shouldLockAfterBackground(10_000, 69_999, 60_000)).toBe(false);
    expect(shouldLockAfterBackground(10_000, 70_000, 60_000)).toBe(true);
  });

  it('defaults lock timeout to 5 minutes and validates options', () => {
    expect(DEFAULT_LOCK_AFTER_MINUTES).toBe(5);
    expect(isValidLockAfterMinutes(1)).toBe(true);
    expect(isValidLockAfterMinutes(5)).toBe(true);
    expect(isValidLockAfterMinutes(15)).toBe(true);
    expect(isValidLockAfterMinutes(0)).toBe(true);
    expect(isValidLockAfterMinutes(10)).toBe(false);
    expect(isValidLockAfterMinutes(undefined)).toBe(false);
  });

  it('parses lastActiveAt safely from localStorage strings', () => {
    expect(parseLastActiveAt('1700000000000')).toBe(1700000000000);
    expect(parseLastActiveAt(null)).toBeNull();
    expect(parseLastActiveAt('')).toBeNull();
    expect(parseLastActiveAt('not-a-number')).toBeNull();
    expect(parseLastActiveAt('-5')).toBeNull();
  });

  it('locks on open/resume only if more time than chosen limit has passed', () => {
    const start = 1_000_000;

    // No PIN -> never locks
    expect(
      shouldLockByInactivity({
        hasPin: false,
        lockAfterMinutes: 5,
        lastActiveAtMs: null,
        nowMs: start,
      }),
    ).toBe(false);

    // Never (0) -> never locks even with missing or very old lastActiveAt
    expect(
      shouldLockByInactivity({
        hasPin: true,
        lockAfterMinutes: 0,
        lastActiveAtMs: null,
        nowMs: start + 999_999_999,
      }),
    ).toBe(false);

    // Missing lastActiveAt with a positive limit -> locks
    expect(
      shouldLockByInactivity({
        hasPin: true,
        lockAfterMinutes: 5,
        lastActiveAtMs: null,
        nowMs: start,
      }),
    ).toBe(true);

    // Within 5 minutes (e.g. refresh or close & reopen inside 5m) -> does not lock
    expect(
      shouldLockByInactivity({
        hasPin: true,
        lockAfterMinutes: 5,
        lastActiveAtMs: start,
        nowMs: start + 5 * 60_000,
      }),
    ).toBe(false);

    // More than 5 minutes -> locks
    expect(
      shouldLockByInactivity({
        hasPin: true,
        lockAfterMinutes: 5,
        lastActiveAtMs: start,
        nowMs: start + 5 * 60_000 + 1,
      }),
    ).toBe(true);

    // 1 minute and 15 minute options
    expect(
      shouldLockByInactivity({
        hasPin: true,
        lockAfterMinutes: 1,
        lastActiveAtMs: start,
        nowMs: start + 60_001,
      }),
    ).toBe(true);
    expect(
      shouldLockByInactivity({
        hasPin: true,
        lockAfterMinutes: 15,
        lastActiveAtMs: start,
        nowMs: start + 14 * 60_000,
      }),
    ).toBe(false);
  });
});
