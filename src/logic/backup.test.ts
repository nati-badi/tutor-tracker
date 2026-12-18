import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../db/database';
import {
  BACKUP_APP_ID,
  BACKUP_SCHEMA_VERSION,
  createBackupPayload,
  getBackupFileName,
  getBackupReminderState,
  parseAndValidateBackup,
} from './backup';

describe('backup logic', () => {
  const sampleInput = {
    families: [
      {
        id: 'fam-1',
        name: 'Demo Family',
        parentPhone: '0911000000',
        dueRule: 'all' as const,
        active: true,
      },
    ],
    students: [
      {
        id: 'stu-1',
        familyId: 'fam-1',
        name: 'Student A',
        monthStart: '2026-11-26',
        cycleHours: 12,
        monthDays: 30,
        expectedHours: 12,
        active: true,
      },
    ],
    studentGrades: [
      { id: 'sg-1', studentId: 'stu-1', grade: 11, fromDate: '2026-01-01' },
    ],
    gradePrices: [
      { id: 'gp-1', grade: 11, fromDate: '2026-01-01', pricePerHour: 47500 },
    ],
    subjects: [{ id: 'sub-1', name: 'Maths', active: true }],
    sessions: [
      {
        id: 'ses-1',
        studentId: 'stu-1',
        date: '2026-12-01',
        subjectId: 'sub-1',
        hours: 2,
        pricePerHour: 47500,
        createdAt: '2026-12-01T10:00:00.000Z',
      },
    ],
    payments: [],
    monthResults: [],
    settings: {
      ...DEFAULT_SETTINGS,
      pinHash: 'secret-hash',
      pinSalt: 'secret-salt',
      securityQuestion: 'Secret question',
      securityAnswerHash: 'answer-hash',
      securityAnswerSalt: 'answer-salt',
    },
  };

  it('builds a backup payload without PIN or security question fields', () => {
    const payload = createBackupPayload(sampleInput, '2026-12-18T08:00:00.000Z');
    expect(payload.appId).toBe(BACKUP_APP_ID);
    expect(payload.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
    const json = JSON.stringify(payload);
    expect(json).not.toContain('secret-hash');
    expect(json).not.toContain('secret-salt');
    expect(json).not.toContain('answer-hash');
    expect(json).not.toContain('Secret question');
  });

  it('parses and validates a valid backup file', () => {
    const payload = createBackupPayload(sampleInput, '2026-12-18T08:00:00.000Z');
    const result = parseAndValidateBackup(JSON.stringify(payload));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.summary.families).toBe(1);
      expect(result.summary.students).toBe(1);
      expect(result.summary.sessions).toBe(1);
      expect(result.summary.payments).toBe(0);
    }
  });

  it('rejects wrong appId, bad JSON, or malformed records', () => {
    expect(parseAndValidateBackup('not json').ok).toBe(false);
    expect(
      parseAndValidateBackup(JSON.stringify({ appId: 'other', schemaVersion: 1 }))
        .ok,
    ).toBe(false);
    const badPayload = createBackupPayload(sampleInput);
    // @ts-expect-error testing invalid record shape
    badPayload.data.sessions[0].hours = 'two';
    expect(parseAndValidateBackup(JSON.stringify(badPayload)).ok).toBe(false);
  });

  it('formats backup file name with .txt extension', () => {
    expect(getBackupFileName('2026-12-17')).toBe(
      'tutor-tracker-backup-2026-12-17.txt',
    );
  });

  it('computes backup reminder state', () => {
    expect(
      getBackupReminderState({
        backupEveryDays: 0,
        hasData: true,
        todayGregorian: '2026-12-18',
      }),
    ).toEqual({ show: false });

    expect(
      getBackupReminderState({
        backupEveryDays: 7,
        hasData: false,
        todayGregorian: '2026-12-18',
      }),
    ).toEqual({ show: false });

    expect(
      getBackupReminderState({
        backupEveryDays: 7,
        hasData: true,
        todayGregorian: '2026-12-18',
      }),
    ).toEqual({ show: true, neverBackedUp: true, daysSinceBackup: null });

    expect(
      getBackupReminderState({
        lastBackupAt: '2026-12-10T09:00:00.000Z',
        backupEveryDays: 7,
        hasData: true,
        todayGregorian: '2026-12-18',
      }),
    ).toEqual({ show: true, neverBackedUp: false, daysSinceBackup: 8 });

    expect(
      getBackupReminderState({
        lastBackupAt: '2026-12-10T09:00:00.000Z',
        backupEveryDays: 7,
        backupReminderDismissedUntil: '2026-12-19',
        hasData: true,
        todayGregorian: '2026-12-18',
      }),
    ).toEqual({ show: false });
  });
});
