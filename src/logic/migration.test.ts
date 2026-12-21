import { describe, expect, it } from 'vitest';
import {
  deriveHoursPerWeekFromExpected,
  gradeIdFromLegacyNumber,
  migrateGradeToV5,
  migrateLegacySettingsToV4,
  migrateLegacyStudentToV4,
  migrateLegacySubject,
  migrateSettingsToV5,
  migrateSubjectToV5,
  migrateV1DataToV2,
} from './migration';
import { resolveSessionPrice } from './money';

describe('v1 to v2 migration', () => {
  it('converts legacy grade numbers to Grade rows and updates studentGrades and gradePrices to gradeId', () => {
    const result = migrateV1DataToV2({
      studentGrades: [
        { id: 'sg-a', studentId: 'student-a', grade: 11, fromDate: '2026-01-01' },
        { id: 'sg-b', studentId: 'student-b', grade: 10, fromDate: '2026-01-01' },
      ],
      gradePrices: [
        { id: 'gp-9', grade: 9, fromDate: '2026-01-01', pricePerHour: 42500 },
        { id: 'gp-10', grade: 10, fromDate: '2026-01-01', pricePerHour: 45000 },
        { id: 'gp-11', grade: 11, fromDate: '2026-01-01', pricePerHour: 47500 },
        { id: 'gp-12', grade: 12, fromDate: '2026-01-01', pricePerHour: 50000 },
      ],
      subjects: [],
    });

    expect(result.grades).toEqual([
      { id: 'grade-9', name: null, nameAm: 'ክፍል 9', nameEn: 'Grade 9', active: true },
      { id: 'grade-10', name: null, nameAm: 'ክፍል 10', nameEn: 'Grade 10', active: true },
      { id: 'grade-11', name: null, nameAm: 'ክፍል 11', nameEn: 'Grade 11', active: true },
      { id: 'grade-12', name: null, nameAm: 'ክፍል 12', nameEn: 'Grade 12', active: true },
    ]);

    expect(result.studentGrades).toEqual([
      { id: 'sg-a', studentId: 'student-a', gradeId: gradeIdFromLegacyNumber(11), fromDate: '2026-01-01' },
      { id: 'sg-b', studentId: 'student-b', gradeId: gradeIdFromLegacyNumber(10), fromDate: '2026-01-01' },
    ]);

    expect(result.gradePrices).toEqual([
      { id: 'gp-9', gradeId: 'grade-9', fromDate: '2026-01-01', pricePerHour: 42500 },
      { id: 'gp-10', gradeId: 'grade-10', fromDate: '2026-01-01', pricePerHour: 45000 },
      { id: 'gp-11', gradeId: 'grade-11', fromDate: '2026-01-01', pricePerHour: 47500 },
      { id: 'gp-12', gradeId: 'grade-12', fromDate: '2026-01-01', pricePerHour: 50000 },
    ]);

    // Price lookup continues working seamlessly after migration
    const price = resolveSessionPrice({
      student: { id: 'student-a', familyId: 'fam-1', hoursPerWeek: 3, active: true },
      studentGrades: result.studentGrades,
      gradePrices: result.gradePrices,
      date: '2026-12-13',
    });
    expect(price).toBe(47500);
  });

  it('migrates old English subject names to nameEn and fills nameAm from BRD seed where matched', () => {
    expect(
      migrateLegacySubject({ id: 's1', name: 'Math', active: true }),
    ).toEqual({
      id: 's1',
      name: null,
      nameAm: 'ማትስ',
      nameEn: 'Math',
      active: true,
    });

    expect(
      migrateLegacySubject({ id: 's2', name: 'Chemistry', active: false }),
    ).toEqual({
      id: 's2',
      name: null,
      nameAm: 'ኬሚስትሪ',
      nameEn: 'Chemistry',
      active: false,
    });

    expect(
      migrateLegacySubject({ id: 's3', name: 'Economics', active: true }),
    ).toEqual({
      id: 's3',
      name: null,
      nameAm: 'ኢኮኖሚክስ',
      nameEn: 'Economics',
      active: true,
    });
  });

  it('migrates old Amharic BRD subject names and custom subject names without losing data', () => {
    expect(
      migrateLegacySubject({ id: 's4', name: 'ፊዚክስ', active: true }),
    ).toEqual({
      id: 's4',
      name: null,
      nameAm: 'ፊዚክስ',
      nameEn: 'Physics',
      active: true,
    });

    expect(
      migrateLegacySubject({ id: 's5', name: 'History', active: true }),
    ).toEqual({
      id: 's5',
      name: 'History',
      active: true,
    });
  });
});

describe('v3 to v4 hoursPerWeek migration', () => {
  it('derives hoursPerWeek from old expectedHours / 4 rounded to nearest 0.5, or 3 if empty', () => {
    expect(deriveHoursPerWeekFromExpected(12)).toBe(3);
    expect(deriveHoursPerWeekFromExpected(10)).toBe(2.5);
    expect(deriveHoursPerWeekFromExpected(11)).toBe(3); // 2.75 -> 3
    expect(deriveHoursPerWeekFromExpected(9)).toBe(2.5); // 2.25 -> 2.5
    expect(deriveHoursPerWeekFromExpected(14)).toBe(3.5);
    expect(deriveHoursPerWeekFromExpected(6)).toBe(1.5);
    expect(deriveHoursPerWeekFromExpected(1)).toBe(0.5); // min 0.5
    expect(deriveHoursPerWeekFromExpected(undefined)).toBe(3);
    expect(deriveHoursPerWeekFromExpected(null)).toBe(3);
    expect(deriveHoursPerWeekFromExpected(0)).toBe(3);
  });

  it('migrates legacy student records to hoursPerWeek and removes old cycleHours/monthDays/expectedHours', () => {
    const migrated = migrateLegacyStudentToV4({
      id: 'stu-1',
      familyId: 'fam-1',
      name: 'Student A',
      monthStart: '2026-11-26',
      cycleHours: 10,
      monthDays: 30,
      expectedHours: 10,
      active: true,
    });

    expect(migrated).toEqual({
      id: 'stu-1',
      familyId: 'fam-1',
      name: 'Student A',
      monthStart: '2026-11-26',
      hoursPerWeek: 2.5,
      active: true,
    });
    expect('cycleHours' in migrated).toBe(false);
    expect('monthDays' in migrated).toBe(false);
    expect('expectedHours' in migrated).toBe(false);
  });

  it('strips defaultHoursPerWeek and legacy default fields from settings', () => {
    const migrated = migrateLegacySettingsToV4({
      id: 'default',
      failedPinAttempts: 0,
      lockAfterMinutes: 5,
      theme: 'auto',
      language: 'am',
      backupEveryDays: 7,
      defaultCycleHours: 14,
      defaultMonthDays: 30,
      defaultExpectedHours: 14,
      defaultHoursPerWeek: 3.5,
      defaultDueRule: 'all',
    });

    expect('defaultHoursPerWeek' in migrated).toBe(false);
    expect('defaultCycleHours' in migrated).toBe(false);
    expect('defaultMonthDays' in migrated).toBe(false);
    expect('defaultExpectedHours' in migrated).toBe(false);
    expect(migrated.backupEveryDays).toBe(7);
  });

  it('migrates v4 grades, subjects, and settings to v5 keeping all data', () => {
    const grade = migrateGradeToV5({
      id: 'grade-10',
      nameAm: 'ክፍል 10',
      nameEn: 'Grade 10',
      sortOrder: 2,
      active: true,
    });
    expect(grade).toEqual({
      id: 'grade-10',
      name: null,
      nameAm: 'ክፍል 10',
      nameEn: 'Grade 10',
      active: true,
    });
    expect('sortOrder' in grade).toBe(false);

    const subject = migrateSubjectToV5({
      id: 'subj-math',
      nameAm: 'ማትስ',
      nameEn: 'Math',
      active: true,
    });
    expect(subject).toEqual({
      id: 'subj-math',
      name: null,
      nameAm: 'ማትስ',
      nameEn: 'Math',
      active: true,
    });

    const settings = migrateSettingsToV5({
      id: 'default',
      failedPinAttempts: 0,
      lockAfterMinutes: 5,
      theme: 'dark',
      language: 'en',
      backupEveryDays: 7,
      defaultHoursPerWeek: 3,
      defaultDueRule: 'all',
    });
    expect('defaultHoursPerWeek' in settings).toBe(false);
    expect(settings.theme).toBe('dark');
  });
});
