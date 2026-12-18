import { describe, expect, it } from 'vitest';
import {
  evaluateTeachingMonth,
  getCurrentTeachingMonth,
  getFinishedTeachingMonths,
  getMissingMonthResults,
  getTeachingMonthEnd,
  getTeachingMonthPeriod,
  type TeachingMonthSession,
  type TeachingMonthStudent,
} from './teachingMonth';

const STUDENT_A: TeachingMonthStudent = {
  id: 'student-a',
  monthStart: '2026-11-26',
  monthDays: 30,
  expectedHours: 12,
};

describe('teachingMonth evaluation (late, on track, early)', () => {
  it('marks 10 hours as 2 hours late', () => {
    const result = evaluateTeachingMonth({
      monthStart: '2026-11-26',
      monthEnd: '2026-12-25',
      expectedHours: 12,
      doneHours: 10,
    });

    expect(result.status).toBe('late');
    expect(result.lateHours).toBe(2);
    expect(result.earlyHours).toBe(0);
    expect(result.diffHours).toBe(-2);
  });

  it('marks 12 hours as on track', () => {
    const result = evaluateTeachingMonth({
      monthStart: '2026-11-26',
      monthEnd: '2026-12-25',
      expectedHours: 12,
      doneHours: 12,
    });

    expect(result.status).toBe('on_track');
    expect(result.lateHours).toBe(0);
    expect(result.earlyHours).toBe(0);
    expect(result.diffHours).toBe(0);
  });

  it('marks 14 hours as 2 hours early', () => {
    const result = evaluateTeachingMonth({
      monthStart: '2026-11-26',
      monthEnd: '2026-12-25',
      expectedHours: 12,
      doneHours: 14,
    });

    expect(result.status).toBe('early');
    expect(result.earlyHours).toBe(2);
    expect(result.lateHours).toBe(0);
    expect(result.diffHours).toBe(2);
  });
});

describe('30-day teaching month rollover', () => {
  it('runs from 2026-11-26 to 2026-12-25 inclusive and rolls over on 2026-12-26', () => {
    expect(getTeachingMonthEnd('2026-11-26', 30)).toBe('2026-12-25');

    const month0 = getTeachingMonthPeriod('2026-11-26', 30, 0);
    expect(month0).toEqual({ monthStart: '2026-11-26', monthEnd: '2026-12-25' });

    const month1 = getTeachingMonthPeriod('2026-11-26', 30, 1);
    expect(month1).toEqual({ monthStart: '2026-12-26', monthEnd: '2027-01-24' });
  });

  it('counts only sessions inside the active 30-day window and computes days left', () => {
    const sessions: TeachingMonthSession[] = [
      { studentId: 'student-a', date: '2026-11-25', hours: 2 }, // before first monthStart -> ignored
      { studentId: 'student-a', date: '2026-11-26', hours: 3 }, // day 1 of month 0
      { studentId: 'student-a', date: '2026-12-10', hours: 5 }, // inside month 0
      { studentId: 'student-a', date: '2026-12-26', hours: 1 }, // day 1 of month 1
      { studentId: 'student-b', date: '2026-12-10', hours: 4 }, // different student -> ignored
    ];

    const duringMonth0 = getCurrentTeachingMonth(STUDENT_A, sessions, '2026-12-17');
    expect(duringMonth0.monthStart).toBe('2026-11-26');
    expect(duringMonth0.monthEnd).toBe('2026-12-25');
    expect(duringMonth0.doneHours).toBe(8);
    expect(duringMonth0.daysLeft).toBe(9);

    const onDay30 = getCurrentTeachingMonth(STUDENT_A, sessions, '2026-12-25');
    expect(onDay30.monthStart).toBe('2026-11-26');
    expect(onDay30.daysLeft).toBe(1);

    const onDay1OfNextMonth = getCurrentTeachingMonth(STUDENT_A, sessions, '2026-12-26');
    expect(onDay1OfNextMonth.monthStart).toBe('2026-12-26');
    expect(onDay1OfNextMonth.monthEnd).toBe('2027-01-24');
    expect(onDay1OfNextMonth.doneHours).toBe(1);
    expect(onDay1OfNextMonth.daysLeft).toBe(30);
  });

  it('finds all finished months and creates only missing MonthResult records', () => {
    const sessions: TeachingMonthSession[] = [
      { studentId: 'student-a', date: '2026-11-28', hours: 10 },
      { studentId: 'student-a', date: '2027-01-05', hours: 14 },
    ];

    // On 2027-01-25, both month 0 (ends 2026-12-25) and month 1 (ends 2027-01-24) are finished
    const finished = getFinishedTeachingMonths('2026-11-26', 30, '2027-01-25');
    expect(finished).toEqual([
      { monthStart: '2026-11-26', monthEnd: '2026-12-25' },
      { monthStart: '2026-12-26', monthEnd: '2027-01-24' },
    ]);

    const missing = getMissingMonthResults({
      student: STUDENT_A,
      sessions,
      existingMonthStarts: new Set(['2026-11-26']),
      today: '2027-01-25',
    });

    expect(missing).toEqual([
      {
        studentId: 'student-a',
        monthStart: '2026-12-26',
        monthEnd: '2027-01-24',
        expectedHours: 12,
        doneHours: 14,
        dismissed: false,
      },
    ]);
  });
});
