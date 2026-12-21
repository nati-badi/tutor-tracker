import { describe, expect, it } from 'vitest';
import type { Grade, Subject } from '../db/types';
import {
  birrToSantim,
  resolveSessionPrice,
  type MoneyPayment,
  type MoneySession,
  type MoneyStudent,
  type MoneyStudentGrade,
} from './money';
import {
  INITIAL_PRICE_FROM_DATE,
  buildGradePriceSave,
  buildStudentGradeChange,
  canDeleteGrade,
  canDeleteGradePrice,
  getItemDisplayName,
  groupGradePrices,
  isFamilyUsed,
  isGradeUsed,
  isStudentUsed,
  sortGrades,
  sortSubjects,
  validateItemName,
  type GradePriceEntry,
} from './settingsRules';

describe('settingsRules', () => {
  const studentA: MoneyStudent = {
    id: 'student-a',
    familyId: 'fam-1',
    hoursPerWeek: 3,
    active: true,
  };

  const studentGrades: MoneyStudentGrade[] = [
    { id: 'sg-1', studentId: 'student-a', gradeId: 'grade-11', fromDate: INITIAL_PRICE_FROM_DATE },
  ];

  const gradePrices: GradePriceEntry[] = [
    {
      id: 'gp-11-old',
      gradeId: 'grade-11',
      fromDate: INITIAL_PRICE_FROM_DATE,
      pricePerHour: birrToSantim(475),
    },
    {
      id: 'gp-12-only',
      gradeId: 'grade-12',
      fromDate: INITIAL_PRICE_FROM_DATE,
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

  it('prevents deleting a grade used by any student, session, or price (must hide instead)', () => {
    // Used by student, session, and price -> cannot delete
    expect(
      isGradeUsed('grade-11', studentGrades, sessions, gradePrices),
    ).toBe(true);
    expect(
      canDeleteGrade('grade-11', studentGrades, sessions, gradePrices),
    ).toBe(false);

    // Used only by a price -> cannot delete
    expect(
      isGradeUsed('grade-12', studentGrades, sessions, gradePrices),
    ).toBe(true);
    expect(
      canDeleteGrade('grade-12', studentGrades, sessions, gradePrices),
    ).toBe(false);

    // Brand-new grade with no student, session, or price -> can delete
    expect(
      canDeleteGrade('grade-unused', studentGrades, sessions, gradePrices),
    ).toBe(true);
  });

  it('hiding a grade in use still allows old sessions and price lookups to work', () => {
    const hiddenGrade: Grade = {
      id: 'grade-11',
      name: null,
      nameAm: 'ክፍል 11',
      nameEn: 'Grade 11',
      active: false,
    };

    expect(hiddenGrade.active).toBe(false);
    expect(
      canDeleteGrade(hiddenGrade.id, studentGrades, sessions, gradePrices),
    ).toBe(false);

    // Price lookup for the student in the hidden grade still resolves properly
    expect(
      resolveSessionPrice({
        student: studentA,
        studentGrades,
        gradePrices,
        date: '2026-12-10',
      }),
    ).toBe(47500);
  });

  it('prevents deleting the last price of a grade used by students or sessions', () => {
    expect(
      canDeleteGradePrice('gp-11-old', gradePrices, studentGrades, sessions),
    ).toBe(false);
    expect(
      canDeleteGradePrice('gp-12-only', gradePrices, studentGrades, sessions),
    ).toBe(true);
  });

  it('uses 2000-01-01 for the first price of a grade and today for subsequent price changes; old sessions keep their price', () => {
    // First price for a new grade uses 2000-01-01 so any past session finds a price
    const firstPrice = buildGradePriceSave({
      gradeId: 'grade-8',
      pricePerHourSantim: birrToSantim(400),
      existingGradePrices: gradePrices,
      todayGregorian: '2026-12-18',
      createId: () => 'gp-8-first',
    });
    expect(firstPrice.fromDate).toBe('2000-01-01');
    expect(firstPrice.pricePerHour).toBe(40000);

    // Changing an existing grade price uses today's local date
    const updatedPrice = buildGradePriceSave({
      gradeId: 'grade-11',
      pricePerHourSantim: birrToSantim(525),
      existingGradePrices: gradePrices,
      todayGregorian: '2026-12-18',
      createId: () => 'gp-11-new',
    });
    expect(updatedPrice.fromDate).toBe('2026-12-18');
    expect(updatedPrice.pricePerHour).toBe(52500);

    const allPrices = [...gradePrices, updatedPrice];

    // Old saved session keeps its saved pricePerHour
    expect(sessions[0].pricePerHour).toBe(47500);

    // Lookup before today still gets old price (475 Birr)
    expect(
      resolveSessionPrice({
        student: studentA,
        studentGrades,
        gradePrices: allPrices,
        date: '2026-12-17',
      }),
    ).toBe(47500);

    // Lookup on/after today gets new price (525 Birr)
    expect(
      resolveSessionPrice({
        student: studentA,
        studentGrades,
        gradePrices: allPrices,
        date: '2026-12-18',
      }),
    ).toBe(52500);

    // Changing price again on the same day updates that day's row cleanly
    const secondChangeSameDay = buildGradePriceSave({
      gradeId: 'grade-11',
      pricePerHourSantim: birrToSantim(550),
      existingGradePrices: allPrices,
      todayGregorian: '2026-12-18',
      createId: () => 'should-not-be-used',
    });
    expect(secondChangeSameDay.id).toBe('gp-11-new');
    expect(secondChangeSameDay.pricePerHour).toBe(55000);
  });

  it('saves student grade change with today as fromDate', () => {
    const change = buildStudentGradeChange({
      studentId: 'student-a',
      gradeId: 'grade-12',
      existingStudentGrades: studentGrades,
      todayGregorian: '2026-12-18',
      createId: () => 'sg-2',
    });
    expect(change).toEqual({
      id: 'sg-2',
      studentId: 'student-a',
      gradeId: 'grade-12',
      fromDate: '2026-12-18',
    });
  });

  it('sorts grades automatically: non-numbered alphabetically first (KG), then numerically (8, 9, 10, 11, 12), including hidden grades', () => {
    const grades: Grade[] = [
      { id: 'grade-12', name: null, nameAm: 'ክፍል 12', nameEn: 'Grade 12', active: true },
      { id: 'grade-10', name: null, nameAm: 'ክፍል 10', nameEn: 'Grade 10', active: true },
      { id: 'grade-kg', name: 'KG', active: true },
      { id: 'grade-9', name: null, nameAm: 'ክፍል 9', nameEn: 'Grade 9', active: true },
      { id: 'grade-11', name: null, nameAm: 'ክፍል 11', nameEn: 'Grade 11', active: false },
    ];

    expect(sortGrades(grades, 'en').map((g) => getItemDisplayName(g, 'en'))).toEqual([
      'KG',
      'Grade 9',
      'Grade 10',
      'Grade 11',
      'Grade 12',
    ]);
    expect(sortGrades(grades, 'am').map((g) => getItemDisplayName(g, 'am'))).toEqual([
      'KG',
      'ክፍል 9',
      'ክፍል 10',
      'ክፍል 11',
      'ክፍል 12',
    ]);

    // Inserting Grade 8 puts it before Grade 9 (and after KG)
    const withGrade8: Grade[] = [
      ...grades,
      { id: 'grade-8', name: 'Grade 8', active: true },
    ];
    expect(sortGrades(withGrade8, 'en').map((g) => getItemDisplayName(g, 'en'))).toEqual([
      'KG',
      'Grade 8',
      'Grade 9',
      'Grade 10',
      'Grade 11',
      'Grade 12',
    ]);
  });

  it('sorts subjects alphabetically by shown name in both English and Amharic, including hidden subjects', () => {
    const subjects: Subject[] = [
      { id: 'subj-phys', name: null, nameAm: 'ፊዚክስ', nameEn: 'Physics', active: true },
      { id: 'subj-math', name: null, nameAm: 'ማትስ', nameEn: 'Math', active: true },
      { id: 'subj-bio', name: null, nameAm: 'ባዮሎጂ', nameEn: 'Biology', active: false },
      { id: 'subj-chem', name: null, nameAm: 'ኬሚስትሪ', nameEn: 'Chemistry', active: true },
      { id: 'subj-custom', name: 'Art', active: true },
    ];

    expect(
      sortSubjects(subjects, 'en').map((s) => getItemDisplayName(s, 'en')),
    ).toEqual(['Art', 'Biology', 'Chemistry', 'Math', 'Physics']);

    const amNames = sortSubjects(subjects, 'am').map((s) =>
      getItemDisplayName(s, 'am'),
    );
    const expectedAm = [...amNames].sort((a, b) =>
      a.localeCompare(b, 'am', { sensitivity: 'base' }),
    );
    expect(amNames).toEqual(expectedAm);
  });

  it('shows built-in names in both languages and custom/edited names as typed in both languages', () => {
    const builtIn: Subject = {
      id: 'subj-math',
      name: null,
      nameAm: 'ማትስ',
      nameEn: 'Math',
      active: true,
    };
    expect(getItemDisplayName(builtIn, 'am')).toBe('ማትስ');
    expect(getItemDisplayName(builtIn, 'en')).toBe('Math');

    const editedBuiltIn: Subject = {
      ...builtIn,
      name: 'Applied Math',
    };
    expect(getItemDisplayName(editedBuiltIn, 'am')).toBe('Applied Math');
    expect(getItemDisplayName(editedBuiltIn, 'en')).toBe('Applied Math');

    const custom: Grade = {
      id: 'grade-custom',
      name: 'KG',
      active: true,
    };
    expect(getItemDisplayName(custom, 'am')).toBe('KG');
    expect(getItemDisplayName(custom, 'en')).toBe('KG');
  });

  it('rejects empty names and duplicate active names (ignoring case and extra spaces)', () => {
    const subjects: Subject[] = [
      { id: 'subj-math', name: null, nameAm: 'ማትስ', nameEn: 'Math', active: true },
      { id: 'subj-hidden', name: 'History', active: false },
      { id: 'subj-custom', name: 'Civics Class', active: true },
    ];

    expect(
      validateItemName({ value: '   ', existingItems: subjects, lang: 'en' }),
    ).toBe('empty');
    expect(
      validateItemName({ value: '  math ', existingItems: subjects, lang: 'en' }),
    ).toBe('duplicate');
    expect(
      validateItemName({ value: 'civics   class', existingItems: subjects, lang: 'en' }),
    ).toBe('duplicate');
    // Hidden item does not block creating an active item with the same name
    expect(
      validateItemName({ value: 'History', existingItems: subjects, lang: 'en' }),
    ).toBeNull();
    // Editing an item with its own name is allowed
    expect(
      validateItemName({
        value: 'Math',
        existingItems: subjects,
        lang: 'en',
        excludeId: 'subj-math',
      }),
    ).toBeNull();
  });

  it('detects whether a student or family is used by sessions or payments', () => {
    expect(isStudentUsed('student-a', sessions)).toBe(true);
    expect(isStudentUsed('student-b', sessions)).toBe(false);

    expect(isFamilyUsed('fam-1', [studentA], sessions, [])).toBe(true);
    expect(isFamilyUsed('fam-1', [], [], payments)).toBe(true);
    expect(isFamilyUsed('fam-2', [studentA], sessions, payments)).toBe(false);
  });

  it('groups grade prices by gradeId with current price as of date', () => {
    const prices: GradePriceEntry[] = [
      { id: '1', gradeId: 'grade-11', fromDate: '2000-01-01', pricePerHour: 47500 },
      { id: '2', gradeId: 'grade-11', fromDate: '2026-12-14', pricePerHour: 50000 },
      { id: '3', gradeId: 'grade-10', fromDate: '2000-01-01', pricePerHour: 45000 },
    ];

    const groups = groupGradePrices(prices, '2026-12-15');
    expect(groups.map((g) => g.gradeId)).toEqual(['grade-10', 'grade-11']);
    expect(groups[1].currentPrice?.pricePerHour).toBe(50000);
    expect(groups[1].history.map((h) => h.id)).toEqual(['2', '1']);
  });
});
