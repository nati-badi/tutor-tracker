import { describe, expect, it } from 'vitest';
import {
  birrToSantim,
  resolveSessionPrice,
  type MoneyPayment,
  type MoneySession,
  type MoneyStudent,
  type MoneyStudentGrade,
} from './money';
import {
  canDeleteGradePrice,
  groupGradePrices,
  isFamilyUsed,
  isStudentUsed,
  type GradePriceEntry,
} from './settingsRules';

describe('settingsRules', () => {
  const studentA: MoneyStudent = {
    id: 'student-a',
    familyId: 'fam-1',
    cycleHours: 12,
    active: true,
  };

  const studentGrades: MoneyStudentGrade[] = [
    { id: 'sg-1', studentId: 'student-a', grade: 11, fromDate: '2026-01-01' },
  ];

  const gradePrices: GradePriceEntry[] = [
    {
      id: 'gp-11-old',
      grade: 11,
      fromDate: '2026-01-01',
      pricePerHour: birrToSantim(475),
    },
    {
      id: 'gp-12-only',
      grade: 12,
      fromDate: '2026-01-01',
      pricePerHour: birrToSantim(500),
    },
  ];

  const sessions: MoneySession[] = [
    {
      id: 's1',
      studentId: 'student-a',
      date: '2026-12-10',
      hours: 1,
      pricePerHour: birrToSantim(475),
      createdAt: '2026-12-10T10:00:00.000Z',
    },
  ];

  const payments: MoneyPayment[] = [
    {
      id: 'p1',
      familyId: 'fam-1',
      date: '2026-12-11',
      amount: birrToSantim(475),
      createdAt: '2026-12-11T10:00:00.000Z',
    },
  ];

  it('prevents deleting the last price of a grade used by students or sessions', () => {
    expect(
      canDeleteGradePrice('gp-11-old', gradePrices, studentGrades, sessions),
    ).toBe(false);
    // Grade 12 is not used by any student or session
    expect(
      canDeleteGradePrice('gp-12-only', gradePrices, studentGrades, sessions),
    ).toBe(true);
  });

  it('allows deleting a grade price when another price exists for the same grade', () => {
    const withUpdatedPrice: GradePriceEntry[] = [
      ...gradePrices,
      {
        id: 'gp-11-new',
        grade: 11,
        fromDate: '2026-12-14',
        pricePerHour: birrToSantim(500),
      },
    ];

    expect(
      canDeleteGradePrice('gp-11-new', withUpdatedPrice, studentGrades, sessions),
    ).toBe(true);
  });

  it('adding a new grade price from a later date does not change old sessions', () => {
    const updatedPrices: GradePriceEntry[] = [
      ...gradePrices,
      {
        id: 'gp-11-new',
        grade: 11,
        fromDate: '2026-12-14',
        pricePerHour: birrToSantim(500),
      },
    ];

    // Old session keeps its saved pricePerHour
    expect(sessions[0].pricePerHour).toBe(47500);

    // Date before change resolves to 475 Birr
    expect(
      resolveSessionPrice({
        student: studentA,
        studentGrades,
        gradePrices: updatedPrices,
        date: '2026-12-13',
      }),
    ).toBe(47500);

    // Date on/after change resolves to 500 Birr
    expect(
      resolveSessionPrice({
        student: studentA,
        studentGrades,
        gradePrices: updatedPrices,
        date: '2026-12-14',
      }),
    ).toBe(50000);
  });

  it('detects whether a student or family is used by sessions or payments', () => {
    expect(isStudentUsed('student-a', sessions)).toBe(true);
    expect(isStudentUsed('student-b', sessions)).toBe(false);

    expect(isFamilyUsed('fam-1', [studentA], sessions, [])).toBe(true);
    expect(isFamilyUsed('fam-1', [], [], payments)).toBe(true);
    expect(isFamilyUsed('fam-2', [studentA], sessions, payments)).toBe(false);
  });

  it('groups grade prices by grade with current price as of date', () => {
    const prices: GradePriceEntry[] = [
      { id: '1', grade: 11, fromDate: '2026-01-01', pricePerHour: 47500 },
      { id: '2', grade: 11, fromDate: '2026-12-14', pricePerHour: 50000 },
      { id: '3', grade: 10, fromDate: '2026-01-01', pricePerHour: 45000 },
    ];

    const groups = groupGradePrices(prices, '2026-12-15');
    expect(groups.map((g) => g.grade)).toEqual([10, 11]);
    expect(groups[1].currentPrice?.pricePerHour).toBe(50000);
    expect(groups[1].history.map((h) => h.id)).toEqual(['2', '1']);
  });
});
