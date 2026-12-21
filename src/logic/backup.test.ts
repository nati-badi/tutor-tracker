import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { restoreBackupInTransaction } from '../db/backupDb';
import { DEFAULT_SETTINGS, TutorTrackerDB } from '../db/database';
import {
  BACKUP_APP_ID,
  BACKUP_SCHEMA_VERSION,
  createBackupPayload,
  getBackupFileName,
  getBackupReminderState,
  parseAndValidateBackup,
} from './backup';

describe('backup logic', () => {
  const dbNamesToDelete: string[] = [];

  afterEach(async () => {
    for (const name of dbNamesToDelete.splice(0)) {
      await Dexie.delete(name);
    }
  });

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
        hoursPerWeek: 3,
        active: true,
      },
    ],
    grades: [
      {
        id: 'grade-11',
        name: null,
        nameAm: 'ክፍል 11',
        nameEn: 'Grade 11',
        active: true,
      },
    ],
    studentGrades: [
      { id: 'sg-1', studentId: 'stu-1', gradeId: 'grade-11', fromDate: '2000-01-01' },
    ],
    gradePrices: [
      { id: 'gp-1', gradeId: 'grade-11', fromDate: '2000-01-01', pricePerHour: 47500 },
    ],
    subjects: [{ id: 'sub-1', name: null, nameAm: 'ማትስ', nameEn: 'Math', active: true }],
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
    payments: [
      {
        id: 'pay-1',
        familyId: 'fam-1',
        date: '2026-12-05',
        amount: 50000,
        createdAt: '2026-12-05T10:00:00.000Z',
      },
    ],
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

  it('builds a schemaVersion 4 backup payload without PIN, security question, or defaultHoursPerWeek', () => {
    const payload = createBackupPayload(sampleInput, '2026-12-18T08:00:00.000Z');
    expect(payload.appId).toBe(BACKUP_APP_ID);
    expect(payload.schemaVersion).toBe(4);
    expect(payload.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
    const json = JSON.stringify(payload);
    expect(json).not.toContain('secret-hash');
    expect(json).not.toContain('secret-salt');
    expect(json).not.toContain('answer-hash');
    expect(json).not.toContain('Secret question');
    expect(json).not.toContain('defaultHoursPerWeek');
  });

  it('completes a full backup and restore round trip preserving all v2 records', () => {
    const exported = createBackupPayload(sampleInput, '2026-12-18T08:00:00.000Z');
    const serialized = JSON.stringify(exported);
    const parsed = parseAndValidateBackup(serialized);

    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.payload).toEqual(exported);
      expect(parsed.summary).toEqual({
        families: 1,
        students: 1,
        sessions: 1,
        payments: 1,
        exportedAt: '2026-12-18T08:00:00.000Z',
      });
    }
  });

  it('keeps deleted records inside 30 days across backup and restore, and drops expired ones', () => {
    const exportedAt = '2026-12-18T08:00:00.000Z';
    const inputWithDeleted = {
      ...sampleInput,
      sessions: [
        ...sampleInput.sessions,
        {
          id: 'ses-del-recent',
          studentId: 'stu-1',
          date: '2026-12-02',
          subjectId: 'sub-1',
          hours: 1,
          pricePerHour: 47500,
          createdAt: '2026-12-02T10:00:00.000Z',
          deletedAt: '2026-12-10T10:00:00.000Z', // 8 days ago -> kept
        },
        {
          id: 'ses-del-expired',
          studentId: 'stu-1',
          date: '2026-11-01',
          subjectId: 'sub-1',
          hours: 1,
          pricePerHour: 47500,
          createdAt: '2026-11-01T10:00:00.000Z',
          deletedAt: '2026-11-10T10:00:00.000Z', // > 30 days ago -> dropped
        },
      ],
      payments: [
        ...sampleInput.payments,
        {
          id: 'pay-del-recent',
          familyId: 'fam-1',
          date: '2026-12-06',
          amount: 20000,
          createdAt: '2026-12-06T10:00:00.000Z',
          deletedAt: '2026-12-12T10:00:00.000Z', // 6 days ago -> kept
        },
      ],
    };

    const exported = createBackupPayload(inputWithDeleted, exportedAt);
    expect(exported.data.sessions.map((s) => s.id)).toEqual([
      'ses-1',
      'ses-del-recent',
    ]);
    expect(exported.data.payments.map((p) => p.id)).toEqual([
      'pay-1',
      'pay-del-recent',
    ]);

    const parsed = parseAndValidateBackup(JSON.stringify(exported));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.payload.data.sessions).toEqual(exported.data.sessions);
      expect(parsed.payload.data.payments).toEqual(exported.data.payments);
      expect(parsed.payload.data.sessions[1].deletedAt).toBe(
        '2026-12-10T10:00:00.000Z',
      );
      expect(parsed.payload.data.payments[1].deletedAt).toBe(
        '2026-12-12T10:00:00.000Z',
      );
    }
  });

  it('accepts a schemaVersion 1 backup file and converts it to schemaVersion 3', () => {
    const v1Backup = {
      appId: BACKUP_APP_ID,
      schemaVersion: 1,
      exportedAt: '2026-12-17T08:00:00.000Z',
      data: {
        families: sampleInput.families,
        students: [
          {
            id: 'stu-1',
            familyId: 'fam-1',
            name: 'Student A',
            monthStart: '2026-11-26',
            cycleHours: 10,
            monthDays: 30,
            expectedHours: 10,
            active: true,
          },
        ],
        studentGrades: [
          { id: 'sg-1', studentId: 'stu-1', grade: 11, fromDate: '2026-01-01' },
        ],
        gradePrices: [
          { id: 'gp-1', grade: 11, fromDate: '2026-01-01', pricePerHour: 47500 },
        ],
        subjects: [
          { id: 'sub-1', name: 'Math', active: true },
          { id: 'sub-2', name: 'History', active: false },
        ],
        sessions: sampleInput.sessions,
        payments: sampleInput.payments,
        monthResults: [],
      },
    };

    const result = parseAndValidateBackup(JSON.stringify(v1Backup));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.payload.schemaVersion).toBe(4);
      expect(result.payload.data.students[0].hoursPerWeek).toBe(2.5);
      expect(result.payload.data.grades).toEqual([
        {
          id: 'grade-11',
          name: null,
          nameAm: 'ክፍል 11',
          nameEn: 'Grade 11',
          active: true,
        },
      ]);
      expect(result.payload.data.studentGrades).toEqual([
        {
          id: 'sg-1',
          studentId: 'stu-1',
          gradeId: 'grade-11',
          fromDate: '2026-01-01',
        },
      ]);
      expect(result.payload.data.gradePrices).toEqual([
        {
          id: 'gp-1',
          gradeId: 'grade-11',
          fromDate: '2026-01-01',
          pricePerHour: 47500,
        },
      ]);
      expect(result.payload.data.subjects).toEqual([
        { id: 'sub-1', name: null, nameAm: 'ማትስ', nameEn: 'Math', active: true },
        { id: 'sub-2', name: 'History', active: false },
      ]);
    }
  });

  it('completes a backup and restore round trip with an older schemaVersion 3 file, ignoring sortOrder and defaultHoursPerWeek', async () => {
    const dbName = `TutorTrackerBackupRoundTrip_${crypto.randomUUID()}`;
    dbNamesToDelete.push(dbName);
    const testDb = new TutorTrackerDB(dbName);
    await testDb.open();

    const oldV3File = {
      appId: BACKUP_APP_ID,
      schemaVersion: 3,
      exportedAt: '2026-12-18T08:00:00.000Z',
      data: {
        families: sampleInput.families,
        students: [
          {
            id: 'stu-a',
            familyId: 'fam-1',
            name: 'Student A',
            monthStart: '2026-11-26',
            hoursPerWeek: 3,
            active: true,
          },
          {
            id: 'stu-b',
            familyId: 'fam-1',
            name: 'Student B',
            monthStart: '2026-11-28',
            hoursPerWeek: 2.5,
            active: true,
          },
        ],
        grades: [
          {
            id: 'grade-11',
            nameAm: 'ክፍል 11',
            nameEn: 'Grade 11',
            sortOrder: 3,
            active: true,
          },
        ],
        studentGrades: [
          { id: 'sg-a', studentId: 'stu-a', gradeId: 'grade-11', fromDate: '2000-01-01' },
        ],
        gradePrices: sampleInput.gradePrices,
        subjects: [
          { id: 'sub-1', nameAm: 'ማትስ', nameEn: 'Math', active: true },
        ],
        sessions: [
          {
            id: 'ses-1',
            studentId: 'stu-a',
            date: '2026-12-01',
            subjectId: 'sub-1',
            hours: 2,
            pricePerHour: 47500,
            createdAt: '2026-12-01T10:00:00.000Z',
          },
        ],
        payments: sampleInput.payments,
        monthResults: [],
        settings: {
          theme: 'dark',
          language: 'en',
          backupEveryDays: 5,
          defaultHoursPerWeek: 4,
          defaultDueRule: 'all',
        },
      },
    };

    const parsed = parseAndValidateBackup(JSON.stringify(oldV3File));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.payload.schemaVersion).toBe(4);
    expect('sortOrder' in (parsed.payload.data.grades[0] as unknown as Record<string, unknown>)).toBe(false);
    expect(
      'defaultHoursPerWeek' in
        ((parsed.payload.data.settings ?? {}) as Record<string, unknown>),
    ).toBe(false);

    await restoreBackupInTransaction(parsed.payload, testDb);

    // Restored into IndexedDB cleanly
    expect((await testDb.students.get('stu-a'))?.hoursPerWeek).toBe(3);
    expect((await testDb.students.get('stu-b'))?.hoursPerWeek).toBe(2.5);
    const restoredGrade = await testDb.grades.get('grade-11');
    expect(restoredGrade).toEqual({
      id: 'grade-11',
      name: null,
      nameAm: 'ክፍል 11',
      nameEn: 'Grade 11',
      active: true,
    });
    const restoredSettings = await testDb.settings.get('default');
    expect(restoredSettings?.theme).toBe('dark');
    expect(restoredSettings?.backupEveryDays).toBe(5);
    expect(
      'defaultHoursPerWeek' in
        ((restoredSettings ?? {}) as unknown as Record<string, unknown>),
    ).toBe(false);

    testDb.close();
  });

  it('rejects wrong appId, unsupported schemaVersion, bad JSON, or malformed records', () => {
    expect(parseAndValidateBackup('not json').ok).toBe(false);
    expect(
      parseAndValidateBackup(JSON.stringify({ appId: 'other', schemaVersion: 2 }))
        .ok,
    ).toBe(false);
    expect(
      parseAndValidateBackup(
        JSON.stringify({ appId: BACKUP_APP_ID, schemaVersion: 99 }),
      ).ok,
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
