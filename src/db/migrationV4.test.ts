import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { TutorTrackerDB } from './database';
import { getCurrentTeachingMonth, getMissingMonthResults } from '../logic/teachingMonth';

describe('Dexie v3 to v4 migration (hoursPerWeek & unchanged MonthResults)', () => {
  const dbNamesToDelete: string[] = [];

  afterEach(async () => {
    for (const name of dbNamesToDelete.splice(0)) {
      await Dexie.delete(name);
    }
  });

  it('migrates student hoursPerWeek from old expectedHours / 4 (nearest 0.5, or 3 if empty), migrates settings, and keeps old MonthResults intact', async () => {
    const dbName = `TutorTrackerMigV4_${crypto.randomUUID()}`;
    dbNamesToDelete.push(dbName);

    // 1. Seed a legacy v3 database
    const legacyDb = new Dexie(dbName);
    legacyDb.version(3).stores({
      families: 'id, name, active',
      students: 'id, familyId, name, active',
      grades: 'id, sortOrder, active',
      studentGrades: 'id, studentId, gradeId, [studentId+fromDate]',
      gradePrices: 'id, gradeId, [gradeId+fromDate]',
      subjects: 'id, nameAm, active',
      sessions: 'id, studentId, date, subjectId, [studentId+date], deletedAt',
      payments: 'id, familyId, date, [familyId+date], deletedAt',
      settings: 'id',
      monthResults: 'id, studentId, &[studentId+monthStart]',
    });

    await legacyDb.open();

    await legacyDb.table('students').bulkPut([
      {
        id: 'stu-a',
        familyId: 'fam-1',
        name: 'Student A',
        monthStart: '2026-11-26',
        cycleHours: 12,
        monthDays: 30,
        expectedHours: 12, // 12 / 4 = 3
        active: true,
      },
      {
        id: 'stu-b',
        familyId: 'fam-1',
        name: 'Student B',
        monthStart: '2026-11-26',
        cycleHours: 11,
        monthDays: 30,
        expectedHours: 11, // 11 / 4 = 2.75 -> 3
        active: true,
      },
      {
        id: 'stu-c',
        familyId: 'fam-1',
        name: 'Student C',
        monthStart: '2026-11-26',
        cycleHours: 10,
        monthDays: 30,
        expectedHours: 10, // 10 / 4 = 2.5
        active: true,
      },
      {
        id: 'stu-empty',
        familyId: 'fam-1',
        name: 'Student D',
        monthStart: '2026-11-26',
        active: true, // empty expectedHours -> 3
      },
    ]);

    await legacyDb.table('settings').put({
      id: 'default',
      failedPinAttempts: 0,
      lockAfterMinutes: 5,
      theme: 'auto',
      language: 'am',
      backupEveryDays: 7,
      defaultCycleHours: 14,
      defaultMonthDays: 30,
      defaultExpectedHours: 14, // 14 / 4 = 3.5
      defaultDueRule: 'all',
    });

    const oldMonthResult = {
      id: 'stu-a:2026-11-26',
      studentId: 'stu-a',
      monthStart: '2026-11-26',
      monthEnd: '2026-12-25', // old 30-day end date
      expectedHours: 15, // old frozen expected hours
      doneHours: 10,
      dismissed: false,
    };
    await legacyDb.table('monthResults').put(oldMonthResult);

    legacyDb.close();

    // 2. Open with current TutorTrackerDB (v4) to trigger migration
    const upgradedDb = new TutorTrackerDB(dbName);
    await upgradedDb.open();

    const stuA = await upgradedDb.students.get('stu-a');
    const stuB = await upgradedDb.students.get('stu-b');
    const stuC = await upgradedDb.students.get('stu-c');
    const stuEmpty = await upgradedDb.students.get('stu-empty');

    expect(stuA?.hoursPerWeek).toBe(3);
    expect(stuB?.hoursPerWeek).toBe(3);
    expect(stuC?.hoursPerWeek).toBe(2.5);
    expect(stuEmpty?.hoursPerWeek).toBe(3);

    // Old fields are stripped from migrated student records
    expect('cycleHours' in (stuA as unknown as Record<string, unknown>)).toBe(false);
    expect('monthDays' in (stuA as unknown as Record<string, unknown>)).toBe(false);
    expect('expectedHours' in (stuA as unknown as Record<string, unknown>)).toBe(false);

    // Settings migrated to v5: defaultHoursPerWeek and old default fields removed
    const settings = await upgradedDb.settings.get('default');
    expect('defaultHoursPerWeek' in (settings as unknown as Record<string, unknown>)).toBe(false);
    expect('defaultCycleHours' in (settings as unknown as Record<string, unknown>)).toBe(false);
    expect('defaultMonthDays' in (settings as unknown as Record<string, unknown>)).toBe(false);
    expect('defaultExpectedHours' in (settings as unknown as Record<string, unknown>)).toBe(false);

    // Saved MonthResults keep their exact old dates and numbers
    const savedResult = await upgradedDb.monthResults.get('stu-a:2026-11-26');
    expect(savedResult).toEqual(oldMonthResult);

    // Only unfinished months after the saved 30-day MonthResult use the new 28-day length
    const current = getCurrentTeachingMonth(stuA!, [], '2027-01-05', [savedResult!]);
    expect(current.monthStart).toBe('2026-12-26');
    expect(current.monthEnd).toBe('2027-01-22'); // 28 days
    expect(current.expectedHours).toBe(12);

    const missing = getMissingMonthResults({
      student: stuA!,
      sessions: [],
      savedMonthResults: [savedResult!],
      today: '2027-01-23',
    });
    expect(missing).toEqual([
      {
        studentId: 'stu-a',
        monthStart: '2026-12-26',
        monthEnd: '2027-01-22',
        expectedHours: 12,
        doneHours: 0,
        dismissed: false,
      },
    ]);

    upgradedDb.close();
  });

  it('migrates v4 database to v5 keeping all Student A and Student B data while removing sortOrder and defaultHoursPerWeek', async () => {
    const dbName = `TutorTrackerMigV5_${crypto.randomUUID()}`;
    dbNamesToDelete.push(dbName);

    const v4Db = new Dexie(dbName);
    v4Db.version(4).stores({
      families: 'id, name, active',
      students: 'id, familyId, name, active',
      grades: 'id, sortOrder, active',
      studentGrades: 'id, studentId, gradeId, [studentId+fromDate]',
      gradePrices: 'id, gradeId, [gradeId+fromDate]',
      subjects: 'id, nameAm, active',
      sessions: 'id, studentId, date, subjectId, [studentId+date], deletedAt',
      payments: 'id, familyId, date, [familyId+date], deletedAt',
      settings: 'id',
      monthResults: 'id, studentId, &[studentId+monthStart]',
    });
    await v4Db.open();

    await v4Db.table('families').put({
      id: 'fam-1',
      name: 'Demo Family',
      parentPhone: '0911000001',
      dueRule: 'all',
      active: true,
    });
    await v4Db.table('students').bulkPut([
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
    ]);
    await v4Db.table('grades').bulkPut([
      { id: 'grade-10', nameAm: 'ክፍል 10', nameEn: 'Grade 10', sortOrder: 1, active: true },
      { id: 'grade-11', nameAm: 'ክፍል 11', nameEn: 'Grade 11', sortOrder: 2, active: true },
    ]);
    await v4Db.table('subjects').put({
      id: 'subj-math',
      nameAm: 'ማትስ',
      nameEn: 'Math',
      active: true,
    });
    await v4Db.table('settings').put({
      id: 'default',
      failedPinAttempts: 0,
      lockAfterMinutes: 5,
      theme: 'light',
      language: 'en',
      backupEveryDays: 7,
      defaultHoursPerWeek: 3,
      defaultDueRule: 'all',
    });

    v4Db.close();

    const upgradedDb = new TutorTrackerDB(dbName);
    await upgradedDb.open();

    // Students keep their own hoursPerWeek values
    expect((await upgradedDb.students.get('stu-a'))?.hoursPerWeek).toBe(3);
    expect((await upgradedDb.students.get('stu-b'))?.hoursPerWeek).toBe(2.5);

    // Grades keep built-in translations, gain nullable name, and lose sortOrder
    const g10 = await upgradedDb.grades.get('grade-10');
    expect(g10).toEqual({
      id: 'grade-10',
      name: null,
      nameAm: 'ክፍል 10',
      nameEn: 'Grade 10',
      active: true,
    });
    expect('sortOrder' in (g10 as unknown as Record<string, unknown>)).toBe(false);

    // Subjects keep built-in translations and gain nullable name
    const math = await upgradedDb.subjects.get('subj-math');
    expect(math).toEqual({
      id: 'subj-math',
      name: null,
      nameAm: 'ማትስ',
      nameEn: 'Math',
      active: true,
    });

    // Settings drops defaultHoursPerWeek and keeps other fields
    const settings = await upgradedDb.settings.get('default');
    expect(settings?.theme).toBe('light');
    expect(settings?.language).toBe('en');
    expect('defaultHoursPerWeek' in (settings as unknown as Record<string, unknown>)).toBe(false);

    upgradedDb.close();
  });
});
