import { describe, expect, it } from 'vitest';
import type { Session, Student } from '../db/types';
import { computeSessionEarned } from './money';
import { getCurrentMonthSummaries } from './monthSummary';
import { getCurrentTeachingMonth } from './teachingMonth';

describe('getCurrentMonthSummaries', () => {
  const students: Student[] = [
    {
      id: 'stu-a',
      familyId: 'fam-1',
      name: 'Student A',
      monthStart: '2026-11-26',
      cycleHours: 12,
      monthDays: 30,
      expectedHours: 12,
      active: true,
    },
    {
      id: 'stu-b',
      familyId: 'fam-1',
      name: 'Student B',
      monthStart: '2026-11-26',
      cycleHours: 12,
      monthDays: 30,
      expectedHours: 12,
      active: true,
    },
  ];

  const sessions: Session[] = [
    // Student A: 10 hours in current month (2026-11-26..2026-12-25) -> 2 hrs late
    {
      id: 'ses-a1',
      studentId: 'stu-a',
      date: '2026-12-01',
      subjectId: 'sub-math',
      hours: 6,
      pricePerHour: 47500,
      createdAt: '2026-12-01T10:00:00.000Z',
    },
    {
      id: 'ses-a2',
      studentId: 'stu-a',
      date: '2026-12-10',
      subjectId: 'sub-math',
      hours: 4,
      pricePerHour: 47500,
      createdAt: '2026-12-10T10:00:00.000Z',
    },
    // Deleted session for Student A -> must be ignored
    {
      id: 'ses-a-del',
      studentId: 'stu-a',
      date: '2026-12-12',
      subjectId: 'sub-math',
      hours: 2,
      pricePerHour: 47500,
      createdAt: '2026-12-12T10:00:00.000Z',
      deletedAt: '2026-12-13T10:00:00.000Z',
    },
    // Session before month start for Student A -> must be ignored in current month
    {
      id: 'ses-a-old',
      studentId: 'stu-a',
      date: '2026-11-20',
      subjectId: 'sub-math',
      hours: 2,
      pricePerHour: 47500,
      createdAt: '2026-11-20T10:00:00.000Z',
    },
    // Student B: 14 hours in current month -> 2 hrs early
    {
      id: 'ses-b1',
      studentId: 'stu-b',
      date: '2026-12-05',
      subjectId: 'sub-chem',
      hours: 14,
      pricePerHour: 45000,
      createdAt: '2026-12-05T10:00:00.000Z',
    },
  ];

  it('matches the existing teaching month and money logic for Student A and Student B', () => {
    const today = '2026-12-18';
    const summaries = getCurrentMonthSummaries({ students, sessions, today });

    expect(summaries).toHaveLength(2);

    const expectedMonthA = getCurrentTeachingMonth(students[0], sessions, today);
    const expectedEarnedA =
      computeSessionEarned(6, 47500) + computeSessionEarned(4, 47500);

    expect(summaries[0]).toEqual({
      studentId: 'stu-a',
      studentName: 'Student A',
      monthStart: expectedMonthA.monthStart,
      monthEnd: expectedMonthA.monthEnd,
      doneHours: expectedMonthA.doneHours,
      expectedHours: expectedMonthA.expectedHours,
      earnedSantim: expectedEarnedA,
      status: expectedMonthA.status,
      lateHours: expectedMonthA.lateHours,
      earlyHours: expectedMonthA.earlyHours,
    });
    expect(summaries[0].status).toBe('late');
    expect(summaries[0].lateHours).toBe(2);

    const expectedMonthB = getCurrentTeachingMonth(students[1], sessions, today);
    const expectedEarnedB = computeSessionEarned(14, 45000);

    expect(summaries[1]).toEqual({
      studentId: 'stu-b',
      studentName: 'Student B',
      monthStart: expectedMonthB.monthStart,
      monthEnd: expectedMonthB.monthEnd,
      doneHours: expectedMonthB.doneHours,
      expectedHours: expectedMonthB.expectedHours,
      earnedSantim: expectedEarnedB,
      status: expectedMonthB.status,
      lateHours: expectedMonthB.lateHours,
      earlyHours: expectedMonthB.earlyHours,
    });
    expect(summaries[1].status).toBe('early');
    expect(summaries[1].earlyHours).toBe(2);
  });
});
