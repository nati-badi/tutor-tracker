import { describe, expect, it } from 'vitest';
import {
  gradeIdFromLegacyNumber,
  migrateLegacySubject,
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
      { id: 'grade-9', nameAm: 'ክፍል 9', nameEn: 'Grade 9', sortOrder: 1, active: true },
      { id: 'grade-10', nameAm: 'ክፍል 10', nameEn: 'Grade 10', sortOrder: 2, active: true },
      { id: 'grade-11', nameAm: 'ክፍል 11', nameEn: 'Grade 11', sortOrder: 3, active: true },
      { id: 'grade-12', nameAm: 'ክፍል 12', nameEn: 'Grade 12', sortOrder: 4, active: true },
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
      student: { id: 'student-a', familyId: 'fam-1', cycleHours: 12, active: true },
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
      nameAm: 'ማትስ',
      nameEn: 'Math',
      active: true,
    });

    expect(
      migrateLegacySubject({ id: 's2', name: 'Chemistry', active: false }),
    ).toEqual({
      id: 's2',
      nameAm: 'ኬሚስትሪ',
      nameEn: 'Chemistry',
      active: false,
    });

    expect(
      migrateLegacySubject({ id: 's3', name: 'Economics', active: true }),
    ).toEqual({
      id: 's3',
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
      nameAm: 'ፊዚክስ',
      nameEn: 'Physics',
      active: true,
    });

    expect(
      migrateLegacySubject({ id: 's5', name: 'History', active: true }),
    ).toEqual({
      id: 's5',
      nameAm: 'History',
      nameEn: 'History',
      active: true,
    });
  });
});
